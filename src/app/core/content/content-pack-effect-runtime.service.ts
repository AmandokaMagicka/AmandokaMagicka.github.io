import { Injectable, inject } from '@angular/core';
import { CharacterCatalogIndex, CharacterRecord } from '../../../engine/characters/character';
import { CharacterSheetCheck } from '../../../engine/characters/character-sheet';
import { AdventureRuntimeState, resolveRuntimeRest } from '../../../engine/adventure/runtime';
import { RandomSource } from '../../../engine/dice/dice-engine';
import { CheckResolution, D20TestRequest } from '../../../engine/rules/checks';
import { RestRequest, RestResult } from '../../../engine/rules/rests';
import {
  ActiveContentPackEffect, ContentPackEffectRuntimeError, ContentPackEffectRuntimeState, EffectRuntimeClock,
  EffectRuntimeDiagnostic, EffectRuntimeOwner, EffectRuntimeSource,
  activateContentPackEffect, adventureEffectSnapshot, advanceContentPackEffectClock, assessContentPackEffectCapability,
  characterEffectSnapshot, contentPackEffectSourceKey, createContentPackEffectRuntimeState,
  expireContentPackEffectsOnRest, removeContentPackEffect, resolveCharacterCheckWithContentPackEffects,
  resolveAdventureCheckWithContentPackEffects,
  validateContentPackEffectRuntimeState,
} from '../../../engine/catalog/content-pack-effect-runtime';
import { ContentPackEffectDsl, EffectPreconditionSnapshot, validateContentPackEffectDsl } from '../../../engine/catalog/content-pack-effects';
import { ContentPackIdentity } from '../../../engine/catalog/content-pack-resolver';
import { ContentUsageBindingV1 } from '../../../engine/catalog/content-usage-bindings';
import { ActiveContentSetService } from './active-content-set.service';
import { ContentUsageBindingService, BindingReadResult } from './content-usage-binding.service';
import { LocalContentPackService } from './local-content-pack.service';
import { LocalAccountService } from '../profile/local-account.service';
import { LocalStorageService } from '../storage/local-storage.service';
import { EXCLUSIVE_DATA_LOCK_PROVIDER } from '../storage/exclusive-data-lock';
import { contentAccountScope } from './content-storage-keys';

export interface ContentPackEffectCandidate {
  source: EffectRuntimeSource;
  recordName?: string;
  effect?: ContentPackEffectDsl;
  mechanicallyExecutable: boolean;
  diagnostics: readonly EffectRuntimeDiagnostic[];
}

export interface ContentPackEffectResolution {
  status: 'ready' | 'blocked';
  owner: EffectRuntimeOwner;
  effects: readonly ContentPackEffectCandidate[];
  diagnostics: readonly EffectRuntimeDiagnostic[];
  mechanicallyExecutable: boolean;
}

export interface ContentPackEffectRuntimeOperation<T = undefined> {
  status: 'applied' | 'blocked';
  result?: T;
  state?: ContentPackEffectRuntimeState;
  replayed?: boolean;
  diagnostics: readonly EffectRuntimeDiagnostic[];
}

type OwnerSubject = { kind: 'character'; character: CharacterRecord } | { kind: 'campaign'; id: string };
interface RuntimeLoad { scope: string; key: string; state: ContentPackEffectRuntimeState; }
interface CandidateLoad { resolution: ContentPackEffectResolution; binding?: ContentUsageBindingV1; }

/**
 * Resolves only owner-pinned records from exact releases in the active set. Runtime state is a
 * separate account-scoped sidecar; CharacterRecord and campaign v1 saves are never rewritten.
 */
@Injectable({ providedIn: 'root' })
export class ContentPackEffectRuntimeService {
  private readonly activeContent = inject(ActiveContentSetService);
  private readonly bindings = inject(ContentUsageBindingService);
  private readonly localPacks = inject(LocalContentPackService);
  private readonly accounts = inject(LocalAccountService);
  private readonly storage = inject(LocalStorageService);
  private readonly locks = inject(EXCLUSIVE_DATA_LOCK_PROVIDER);

  async resolveAvailableEffects(subject: OwnerSubject): Promise<ContentPackEffectResolution> {
    return (await this.loadCandidates(subject)).resolution;
  }

  async applyEffect(subject: OwnerSubject, source: EffectRuntimeSource, applicationId: string, actorId: string,
    clock: EffectRuntimeClock): Promise<ContentPackEffectRuntimeOperation<ActiveContentPackEffect | null>> {
    if (subject.kind === 'character' && actorId !== subject.character.id) return blocked([issue('effect.actor-owner-mismatch',
      'Uma aplicação de personagem só pode pertencer ao próprio personagem.',
      'Use o ID do personagem proprietário para criar a aplicação.')]);
    const loaded = await this.loadCandidates(subject);
    const candidate = loaded.resolution.effects.find((item) => contentPackEffectSourceKey(item.source) === contentPackEffectSourceKey(source));
    if (!candidate) return blocked(loaded.resolution.diagnostics.concat(issue('effect.source-not-bound',
      'O efeito não pertence a um registro/revisão fixados pelo vínculo deste proprietário.',
      'Vincule explicitamente o pacote e o registro à personagem/campanha antes de ativar o efeito.', source)));
    if (!candidate.mechanicallyExecutable || !candidate.effect || !candidate.recordName || loaded.resolution.status !== 'ready') {
      return blocked([...candidate.diagnostics, ...loaded.resolution.diagnostics]);
    }
    return this.mutate(subject, applicationId, (state) => activateContentPackEffect(state,
      { source: candidate.source, recordName: candidate.recordName!, effect: candidate.effect! }, applicationId, actorId, clock));
  }

  async removeEffect(subject: OwnerSubject, applicationId: string, commandId: string): Promise<ContentPackEffectRuntimeOperation<{ removed: boolean }>> {
    return this.mutate(subject, commandId, (state) => removeContentPackEffect(state, applicationId, commandId));
  }

  async advanceClock(subject: OwnerSubject, clock: EffectRuntimeClock, commandId: string): Promise<ContentPackEffectRuntimeOperation<{ expiredApplicationIds: string[] }>> {
    return this.mutate(subject, commandId, (state) => advanceContentPackEffectClock(state, clock, commandId));
  }

  async expireOnRest(subject: OwnerSubject, rest: 'short' | 'long', commandId: string): Promise<ContentPackEffectRuntimeOperation<{ expiredApplicationIds: string[] }>> {
    return this.mutate(subject, commandId, (state) => expireContentPackEffectsOnRest(state, rest, commandId));
  }

  async resolveCharacterCheck(character: CharacterRecord, index: CharacterCatalogIndex, action: CharacterSheetCheck,
    commandId: string, clock: EffectRuntimeClock, random: RandomSource): Promise<ContentPackEffectRuntimeOperation<ReturnType<typeof resolveCharacterCheckWithContentPackEffects>['result']>> {
    const loaded = await this.loadCandidates({ kind: 'character', character });
    if (loaded.resolution.status !== 'ready') return blocked(loaded.resolution.diagnostics);
    return this.mutate({ kind: 'character', character }, commandId, (state) => {
      const candidates = new Map(loaded.resolution.effects.filter((item) => item.mechanicallyExecutable && item.effect)
        .map((item) => [contentPackEffectSourceKey(item.source), item]));
      const staleApplications = state.activeEffects.filter((application) => {
        const candidate = candidates.get(contentPackEffectSourceKey(application.source));
        return !candidate || JSON.stringify(candidate.effect) !== JSON.stringify(application.effect);
      });
      if (staleApplications.length) throw new ContentPackEffectRuntimeError(
        `A execução foi bloqueada porque ${staleApplications.length} aplicação(ões) não corresponde(m) ao conteúdo ativo e fixado.`,
        'runtime.application-source-blocked');
      return resolveCharacterCheckWithContentPackEffects(state, character, index, action,
        characterEffectSnapshot(character), clock, commandId, random);
    }, loaded.resolution.diagnostics);
  }

  /** Resolves a campaign check through AdventureRuntime's command/replay path and persists effect state separately. */
  async resolveAdventureCheck(adventureState: AdventureRuntimeState, actorId: string, request: D20TestRequest,
    commandId: string, random: RandomSource): Promise<ContentPackEffectRuntimeOperation<{ resolution: CheckResolution; adventureState: AdventureRuntimeState }>> {
    const subject: OwnerSubject = { kind: 'campaign', id: adventureState.adventureId };
    const loaded = await this.loadCandidates(subject);
    if (loaded.resolution.status !== 'ready') return blocked(loaded.resolution.diagnostics);
    const clock: EffectRuntimeClock = { actorTurns: { [actorId]: adventureState.turnNumbers[actorId] ?? 0 },
      elapsedMinutes: adventureState.elapsedMinutes };
    let snapshot: EffectPreconditionSnapshot;
    try { snapshot = adventureEffectSnapshot(adventureState, actorId); }
    catch (error) { return blocked([issue('effect.adventure-actor-invalid', error instanceof Error ? error.message
      : 'O ator não está disponível no runtime da aventura.', 'Recarregue o runtime da campanha antes de resolver o teste.')]); }
    return this.mutate(subject, commandId, (state) => {
      const candidates = new Map(loaded.resolution.effects.filter((item) => item.mechanicallyExecutable && item.effect)
        .map((item) => [contentPackEffectSourceKey(item.source), item]));
      const staleApplications = state.activeEffects.filter((application) => {
        const candidate = candidates.get(contentPackEffectSourceKey(application.source));
        return !candidate || JSON.stringify(candidate.effect) !== JSON.stringify(application.effect);
      });
      if (staleApplications.length) throw new ContentPackEffectRuntimeError(
        `A execução foi bloqueada porque ${staleApplications.length} aplicação(ões) não corresponde(m) ao conteúdo ativo e fixado.`,
        'runtime.application-source-blocked');
      const transition = resolveAdventureCheckWithContentPackEffects(state, adventureState, actorId, request,
        snapshot, clock, commandId, random);
      return { state: transition.state, result: { resolution: transition.result, adventureState: transition.adventureState },
        replayed: transition.replayed, diagnostics: transition.diagnostics };
    }, loaded.resolution.diagnostics);
  }

  /** Expires until-rest applications only after the existing adventure rest engine accepts a completed rest. */
  async resolveAdventureRest(adventureState: AdventureRuntimeState, actorId: string, request: RestRequest,
    commandId: string, random: RandomSource): Promise<ContentPackEffectRuntimeOperation<{ rest: RestResult; adventureState: AdventureRuntimeState }>> {
    const subject: OwnerSubject = { kind: 'campaign', id: adventureState.adventureId };
    const loaded = await this.loadCandidates(subject);
    if (loaded.resolution.status !== 'ready') return blocked(loaded.resolution.diagnostics);
    return this.mutate(subject, commandId, (state) => {
      const candidates = new Map(loaded.resolution.effects.filter((item) => item.mechanicallyExecutable && item.effect)
        .map((item) => [contentPackEffectSourceKey(item.source), item]));
      const staleApplications = state.activeEffects.filter((application) => {
        const candidate = candidates.get(contentPackEffectSourceKey(application.source));
        return !candidate || JSON.stringify(candidate.effect) !== JSON.stringify(application.effect);
      });
      if (staleApplications.length) throw new ContentPackEffectRuntimeError(
        `O descanso foi bloqueado porque ${staleApplications.length} aplicação(ões) não corresponde(m) ao conteúdo ativo e fixado.`,
        'runtime.application-source-blocked');
      const rest = resolveRuntimeRest(adventureState, actorId, request, commandId, random);
      const effectState = rest.result.completed
        ? expireContentPackEffectsOnRest(state, rest.result.type, commandId)
        : undefined;
      return { state: effectState?.state ?? state, result: { rest: rest.result, adventureState: rest.state },
        replayed: rest.replayed && (!effectState || effectState.replayed), diagnostics: effectState?.diagnostics ?? [] };
    }, loaded.resolution.diagnostics);
  }

  private async loadCandidates(subject: OwnerSubject): Promise<CandidateLoad> {
    const owner: EffectRuntimeOwner = subject.kind === 'character'
      ? { kind: 'character', id: subject.character.id } : { kind: 'campaign', id: subject.id };
    const scope = this.activeScope();
    if (!scope) return { resolution: blockedResolution(owner, [issue('effect.sign-in-required',
      'Entre na conta local que possui os pins e pacotes Homebrew.', 'Entre na conta proprietária e tente novamente.')]) };
    const library = this.localPacks.load();
    if (library.status !== 'ready') return { resolution: blockedResolution(owner, library.diagnostics.map((item) =>
      issue(item.code, item.message, item.remedy))) };
    const inventory = await this.activeContent.updateAvailablePackages(library.packages.map((entry) => entry.pack));
    if (inventory.status !== 'applied') return { resolution: blockedResolution(owner, inventory.diagnostics.map((item) =>
      issue(item.code, item.message, item.remedy))) };
    const active = await this.activeContent.refresh();
    if (scope !== this.activeScope()) return { resolution: blockedResolution(owner, [issue('effect.account-changed',
      'A conta ativa mudou durante a resolução dos efeitos.', 'Atualize os vínculos na conta atual antes de continuar.')]) };
    if (active.status !== 'ready' || !active.activePlan?.ready) return { resolution: blockedResolution(owner,
      active.diagnostics.map((item) => issue(item.code, item.message, item.remedy))) };

    const read = subject.kind === 'character'
      ? await this.bindings.readCharacter(subject.character)
      : this.bindings.readCampaign(subject.id);
    if (read.status !== 'valid') return { resolution: blockedResolution(owner, bindingDiagnostics(read)) };
    const binding = read.binding;
    const resolved = await this.bindings.resolveBinding(binding);
    if (scope !== this.activeScope()) return { resolution: blockedResolution(owner, [issue('effect.account-changed',
      'A conta ativa mudou durante a validação dos pins.', 'Recarregue os vínculos e repita a operação.')]) };
    if (resolved.status !== 'resolved' || !resolved.plan.ready) return { resolution: blockedResolution(owner,
      resolved.diagnostics.map((item) => issue(item.code, item.message, item.remedy)), binding) };

    const activeKeys = new Set(active.activePackages.map(identityKey));
    const pinnedKeys = new Set(binding.packages.map(identityKey));
    const effects: ContentPackEffectCandidate[] = [];
    const diagnostics: EffectRuntimeDiagnostic[] = [];
    for (const address of binding.records) {
      const pin = binding.packages.find((item) => item.packageId === address.packageId);
      if (!pin) {
        diagnostics.push(issue('effect.record-package-unpinned', `O registro ${address.recordId} não tem pin de release.`,
          'Revise o vínculo versionado; nenhuma versão será inferida.'));
        continue;
      }
      const identity = { packageId: address.packageId, version: pin.version };
      const sourceBase = { packageId: identity.packageId, packageVersion: identity.version,
        category: address.category, recordId: address.recordId, recordRevision: address.revision };
      if (!pinnedKeys.has(identityKey(identity))) continue;
      if (!activeKeys.has(identityKey(identity))) {
        diagnostics.push(issue('effect.package-inactive', `O pacote fixado ${identity.packageId}@${identity.version} não está no conjunto ativo.`,
          'Ative explicitamente a release compatível e resolva novamente seus vínculos.', { ...sourceBase, effectId: 'unresolved' }));
        continue;
      }
      const pack = this.activeContent.getAvailablePackageRelease(identity);
      const record = pack?.records.find((item) => item.category === address.category && item.id === address.recordId && item.revision === address.revision);
      if (!pack || !record) {
        diagnostics.push(issue('effect.record-unavailable', `O registro ${address.recordId}@${address.revision} não está disponível na release fixada.`,
          'Restaure a release exata ou aplique uma prévia explícita de atualização; nenhum pin foi alterado.', { ...sourceBase, effectId: 'unresolved' }));
        continue;
      }
      const mechanics = record.mechanics as Record<string, unknown>;
      const declarations = mechanics['homebrewEffects'];
      if (declarations === undefined) continue;
      if (!Array.isArray(declarations)) {
        diagnostics.push(issue('effect.declarations-invalid', `mechanics.homebrewEffects do registro ${record.id} precisa ser uma lista.`,
          'Reabra o registro no editor V04-04, corrija a lista DSL e valide antes de ativar.', { ...sourceBase, effectId: 'invalid-list' }));
        continue;
      }
      const effectIdCounts = new Map<string, number>();
      declarations.forEach((declaration, index) => {
        const id = isRecord(declaration) && typeof declaration['id'] === 'string' && declaration['id'].length > 0
          ? declaration['id'] : `invalid-${index + 1}`;
        effectIdCounts.set(id, (effectIdCounts.get(id) ?? 0) + 1);
      });
      declarations.forEach((declaration, index) => {
        const id = isRecord(declaration) && typeof declaration['id'] === 'string' && declaration['id'].length > 0
          ? declaration['id'] : `invalid-${index + 1}`;
        const source: EffectRuntimeSource = { ...sourceBase, effectId: id };
        const identityDiagnostics = (effectIdCounts.get(id) ?? 0) > 1 ? [issue('effect.identity-duplicate',
          `O ID ${id} aparece mais de uma vez no registro ${record.id}; a origem não é única.`,
          'Atribua um ID distinto a cada declaração e valide o registro novamente.', source)] : [];
        const checked = validateContentPackEffectDsl(declaration);
        if (!checked.valid || !checked.effect) {
          const capability = assessContentPackEffectCapability(declaration, source);
          const item = { source, recordName: record.name, mechanicallyExecutable: false,
            diagnostics: [...capability.diagnostics, ...identityDiagnostics] } satisfies ContentPackEffectCandidate;
          effects.push(item);
          diagnostics.push(...capability.diagnostics, ...identityDiagnostics);
          return;
        }
        const capability = assessContentPackEffectCapability(checked.effect, source);
        const contextDiagnostics = subject.kind === 'campaign'
          ? checked.effect.preconditions.filter((condition) => condition.kind !== 'has-condition').map(() => issue(
            'capability.adventure-snapshot', 'O runtime de aventura atual fornece condições do ator, mas não nível, atributos ou recursos para esta pré-condição.',
            'Use uma pré-condição has-condition ou mantenha o efeito bloqueado até que o runtime forneça o snapshot tipado completo.', source))
          : [];
        const item: ContentPackEffectCandidate = { source, recordName: record.name, effect: checked.effect,
          mechanicallyExecutable: capability.mechanicallyExecutable && contextDiagnostics.length === 0 && identityDiagnostics.length === 0,
          diagnostics: [...capability.diagnostics, ...contextDiagnostics, ...identityDiagnostics] };
        effects.push(item);
        diagnostics.push(...capability.diagnostics, ...contextDiagnostics, ...identityDiagnostics);
      });
    }
    return { binding, resolution: { status: 'ready', owner, effects: Object.freeze(effects),
      diagnostics: Object.freeze(uniqueDiagnostics(diagnostics)), mechanicallyExecutable: effects.some((item) => item.mechanicallyExecutable) } };
  }

  private async mutate<T>(subject: OwnerSubject, commandId: string,
    update: (state: ContentPackEffectRuntimeState) => { state: ContentPackEffectRuntimeState; result: T; replayed: boolean; diagnostics: EffectRuntimeDiagnostic[] },
    priorDiagnostics: readonly EffectRuntimeDiagnostic[] = []): Promise<ContentPackEffectRuntimeOperation<T>> {
    const owner: EffectRuntimeOwner = subject.kind === 'character'
      ? { kind: 'character', id: subject.character.id } : { kind: 'campaign', id: subject.id };
    const scope = this.activeScope();
    if (!scope) return blocked([issue('effect.sign-in-required', 'Entre na conta local para persistir efeitos Homebrew.',
      'Entre na conta proprietária e repita a operação.')]);
    const key = runtimeStorageKey(scope, owner);
    try {
      return await this.locks.request(`amandoka-magicka.effect-runtime.${key}`, async () => {
        if (scope !== this.activeScope()) return blocked([issue('effect.account-changed',
          'A conta ativa mudou antes de persistir o resultado.', 'Recarregue a sessão e repita o comando.')]);
        const stored = this.storage.inspect<unknown>(key);
        if (stored.status === 'invalid' || stored.status === 'incompatible' || stored.status === 'unavailable') {
          return blocked([issue(`effect.storage-${stored.status}`, 'O sidecar de efeitos não pôde ser lido; os dados originais foram preservados.',
            'Recupere o armazenamento local antes de executar outro comando.')]);
        }
        let state: ContentPackEffectRuntimeState;
        try { state = stored.status === 'missing' ? createContentPackEffectRuntimeState(owner) : validateContentPackEffectRuntimeState(stored.payload); }
        catch (error) { return blocked([issue(error instanceof ContentPackEffectRuntimeError ? error.code : 'effect.state-invalid',
          error instanceof Error ? error.message : 'O sidecar de efeitos está inválido e foi preservado.',
          'Revise ou restaure o sidecar explicitamente; ele não será substituído em silêncio.')]); }
        if (state.owner.kind !== owner.kind || state.owner.id !== owner.id) return blocked([issue('effect.owner-mismatch',
          'O sidecar persistido pertence a outro proprietário.', 'Preserve os bytes e corrija o endereço da operação.')]);
        let transition: ReturnType<typeof update>;
        try { transition = update(state); }
        catch (error) { return blocked([...priorDiagnostics, issue(error instanceof ContentPackEffectRuntimeError ? error.code : 'effect.operation-blocked',
          error instanceof Error ? error.message : 'A operação de efeito foi bloqueada.',
          'Revise o diagnóstico e mantenha a aplicação inativa.')]); }
        if (scope !== this.activeScope()) return blocked([issue('effect.account-changed',
          'A conta ativa mudou durante a operação; nenhum estado foi gravado na conta nova.', 'Retorne à conta proprietária e repita o comando.')]);
        try { this.storage.set(key, transition.state); }
        catch { return blocked([issue('effect.storage-write-failed', 'O resultado não foi persistido; o estado anterior foi preservado.',
          'Libere espaço ou restaure o armazenamento local antes de repetir o comando.')]); }
        return { status: 'applied', result: transition.result, state: transition.state, replayed: transition.replayed,
          diagnostics: Object.freeze(uniqueDiagnostics([...priorDiagnostics, ...transition.diagnostics])) };
      });
    } catch (error) {
      return blocked([issue('effect.lock-failed', error instanceof Error ? error.message : 'Não foi possível serializar o comando de efeito.',
        'Repita a operação quando o bloqueio local estiver disponível.')]);
    }
  }

  private activeScope(): string | null { return contentAccountScope(this.accounts.account); }
}

export function contentPackEffectRuntimeStorageKey(scope: string, owner: EffectRuntimeOwner): string {
  return `amandoka-magicka.content-pack-effect-runtime.${scope}.${owner.kind}.${encodeURIComponent(owner.id)}`;
}

function runtimeStorageKey(scope: string, owner: EffectRuntimeOwner): string { return contentPackEffectRuntimeStorageKey(scope, owner); }
function identityKey(identity: ContentPackIdentity): string { return `${identity.packageId}\u0000${identity.version}`; }
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }

function bindingDiagnostics(read: BindingReadResult): EffectRuntimeDiagnostic[] {
  if (read.status === 'valid') return [];
  if (read.status === 'missing') return [issue('effect.binding-missing', 'O proprietário não possui vínculo de conteúdo resolvido.',
    'Crie um vínculo versionado antes de ativar efeitos.')];
  return read.diagnostics.map((item) => issue(item.code, item.message, item.remedy));
}

function issue(code: string, message: string, remedy: string, source?: EffectRuntimeSource): EffectRuntimeDiagnostic {
  return { code, message, remedy, ...(source ? { source } : {}) };
}

function blocked<T = undefined>(diagnostics: readonly EffectRuntimeDiagnostic[]): ContentPackEffectRuntimeOperation<T> {
  return { status: 'blocked', diagnostics: Object.freeze(uniqueDiagnostics(diagnostics)) };
}

function blockedResolution(owner: EffectRuntimeOwner, diagnostics: readonly EffectRuntimeDiagnostic[], _binding?: ContentUsageBindingV1): ContentPackEffectResolution {
  return { status: 'blocked', owner, effects: [], diagnostics: Object.freeze(uniqueDiagnostics(diagnostics)), mechanicallyExecutable: false };
}

function uniqueDiagnostics(items: readonly EffectRuntimeDiagnostic[]): EffectRuntimeDiagnostic[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = `${item.code}\u0000${item.message}\u0000${item.source ? contentPackEffectSourceKey(item.source) : ''}`;
    if (seen.has(key)) return false;
    seen.add(key); return true;
  });
}
