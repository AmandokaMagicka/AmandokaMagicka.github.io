import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ABILITY_NAMES, AbilityName } from '../../../engine/rules/abilities';
import { CONDITION_IDS, ConditionId } from '../../../engine/rules/conditions';
import { DAMAGE_TYPES } from '../../../engine/rules/hit-points-armor';
import {
  CONTENT_PACK_EFFECT_DSL_FORMAT, CONTENT_PACK_EFFECT_DSL_VERSION, CONTENT_PACK_EFFECT_DSL_LIMITS,
  EFFECT_TARGETS, EFFECT_TRIGGERS, ContentPackEffectDsl, EffectDuration, EffectPrecondition, EffectTarget,
  EffectTrigger, validateContentPackEffectDsl,
} from '../../../engine/catalog/content-pack-effects';
import { ContentPack, ContentPackRecord, ContentPackReference, SafeJsonObject, SafeJsonValue } from '../../../engine/catalog/content-pack-schema';
import { EffectSimulatorComponent } from './effect-simulator.component';

type OperationDraft = Record<string, unknown> & { op: string };
interface EffectDraft {
  effect: ContentPackEffectDsl;
  originalIndex: number | null;
  recordId: string;
}
interface EffectReferenceOption { key: string; label: string; reference: ContentPackReference; }
interface EffectEntry {
  index: number;
  raw: unknown;
  effect?: ContentPackEffectDsl;
  diagnostics: readonly { code: string; path: string; message: string }[];
  summary: string;
}
type EffectPreconditionKind = 'has-condition' | 'level-at-least' | 'ability-score-at-least' | 'resource-at-least' | 'test-outcome';
export interface HomebrewEffectPackDiagnostic {
  recordId: string;
  recordName: string;
  effectId?: string;
  path: string;
  code: string;
  message: string;
}

const TRIGGER_LABELS: Record<EffectTrigger, string> = {
  passive: 'Passivo', 'd20-test': 'Teste de d20', attack: 'Ataque', damage: 'Dano',
  'short-rest': 'Descanso curto', 'long-rest': 'Descanso longo', 'turn-start': 'Início do turno',
  'turn-end': 'Fim do turno', 'condition-applied': 'Condição aplicada',
};
const TARGET_LABELS: Record<EffectTarget, string> = {
  self: 'a própria criatura', 'chosen-creature': 'uma criatura escolhida', 'attacked-creature': 'a criatura atacada',
};
const ABILITY_LABELS: Record<AbilityName, string> = {
  strength: 'Força', dexterity: 'Destreza', constitution: 'Constituição', intelligence: 'Inteligência', wisdom: 'Sabedoria', charisma: 'Carisma',
};
const CONDITION_LABELS: Record<ConditionId, string> = {
  blinded: 'Cego', charmed: 'Enfeitiçado', deafened: 'Surdo', exhaustion: 'Exaustão', frightened: 'Amedrontado',
  grappled: 'Agarrado', incapacitated: 'Incapacitado', invisible: 'Invisível', paralyzed: 'Paralisado',
  petrified: 'Petrificado', poisoned: 'Envenenado', prone: 'Caído', restrained: 'Contido', stunned: 'Atordoado',
  unconscious: 'Inconsciente',
};
const OPERATION_LABELS: Record<string, string> = {
  modifier: 'Modificador numérico', proficiency: 'Proficiência', test: 'Teste', damage: 'Dano', healing: 'Cura',
  resource: 'Recurso', recovery: 'Recuperação', condition: 'Condição', requirement: 'Requisito', choice: 'Escolha',
  progression: 'Progressão', action: 'Ação declarada',
};
const ALLOWED_OPERATIONS: Readonly<Record<EffectTrigger, readonly string[]>> = {
  passive: ['modifier', 'proficiency', 'requirement', 'choice', 'progression', 'resource', 'action'],
  'd20-test': ['modifier', 'proficiency', 'test', 'requirement', 'action'],
  attack: ['modifier', 'test', 'damage', 'condition', 'action'],
  damage: ['modifier', 'damage', 'healing', 'condition'],
  'short-rest': ['modifier', 'resource', 'recovery', 'healing', 'condition'],
  'long-rest': ['modifier', 'resource', 'recovery', 'healing', 'condition'],
  'turn-start': ['modifier', 'resource', 'recovery', 'condition', 'action'],
  'turn-end': ['modifier', 'resource', 'recovery', 'condition', 'action'],
  'condition-applied': ['modifier', 'condition', 'action'],
};
const EMPTY_REFERENCE: ContentPackReference = {
  packageId: '', category: 'skills', recordId: '', revision: 1, relation: 'related',
};

@Component({
  selector: 'app-effect-editor',
  standalone: true,
  imports: [FormsModule, EffectSimulatorComponent],
  templateUrl: './effect-editor.component.html',
  styleUrl: './effect-editor.component.css',
})
export class EffectEditorComponent {
  @Input({ required: true }) pack!: ContentPack;
  @Input() referencePacks: readonly ContentPack[] = [];
  @Input() advanced = false;
  @Output() recordsChange = new EventEmitter<ContentPackRecord[]>();

  selectedRecordId = '';
  reuseChoice = '';
  draft: EffectDraft | null = null;
  error = '';
  message = '';

  readonly triggers = EFFECT_TRIGGERS;
  readonly targets = EFFECT_TARGETS;
  readonly abilities = ABILITY_NAMES;
  readonly conditions = CONDITION_IDS;
  readonly damageTypes = DAMAGE_TYPES;
  readonly durations = ['instant', 'turns', 'minutes', 'hours', 'until-rest', 'indefinite'] as const;
  readonly stackingPolicies = ['replace', 'refresh', 'independent', 'highest'] as const;
  readonly preconditionKinds = ['has-condition', 'level-at-least', 'ability-score-at-least', 'resource-at-least', 'test-outcome'] as const;
  readonly durationUnits = ['rounds', 'minutes', 'hours'] as const;
  readonly recoveryPeriods = ['short-rest', 'long-rest'] as const;

  get records(): readonly ContentPackRecord[] { return this.pack?.records ?? []; }
  get selectedRecord(): ContentPackRecord | undefined { return this.records.find((record) => record.id === this.selectedRecordId); }
  get effectEntries(): EffectEntry[] {
    return this.effectValues(this.selectedRecord).map((raw, index) => this.toEntry(raw, index));
  }
  get packDiagnostics(): HomebrewEffectPackDiagnostic[] { return inspectHomebrewEffects(this.pack); }
  get referenceOptions(): EffectReferenceOption[] {
    if (!this.pack) return [];
    const candidates = [this.pack, ...this.allowedDependencyPacks()];
    const unique = new Map<string, EffectReferenceOption>();
    for (const candidate of candidates) for (const record of candidate.records) {
      const reference: ContentPackReference = {
        packageId: candidate.id, category: record.category, recordId: record.id, revision: record.revision, relation: 'related',
      };
      const key = this.referenceKey(reference);
      const owner = candidate.id === this.pack.id ? 'Este pacote' : candidate.name + ' · ' + candidate.version;
      unique.set(key, { key, reference, label: `${owner} / ${record.name} · ${record.category} · revisão ${record.revision}` });
    }
    return [...unique.values()].sort((left, right) => left.label.localeCompare(right.label, 'pt-BR'));
  }
  get reusableEffects(): Array<{ key: string; label: string; effect: ContentPackEffectDsl }> {
    const values: Array<{ key: string; label: string; effect: ContentPackEffectDsl }> = [];
    for (const record of this.records) this.effectValues(record).forEach((raw, index) => {
      const entry = this.toEntry(raw, index);
      if (entry.effect) values.push({ key: `${record.id}::${index}`, label: `${record.name} · ${entry.effect.id}`, effect: entry.effect });
    });
    return values;
  }
  get allowedOperationChoices(): string[] {
    const trigger = this.draft?.effect.trigger ?? 'passive';
    const allowed = ALLOWED_OPERATIONS[trigger];
    const current = this.draft?.effect.operations.map((item) => item.op) ?? [];
    return [...new Set([...allowed, ...current])];
  }
  get selectedRecordLabel(): string { return this.selectedRecord ? this.recordLabel(this.selectedRecord) : ''; }

  triggerLabel(value: EffectTrigger): string { return TRIGGER_LABELS[value]; }
  targetLabel(value: EffectTarget): string { return TARGET_LABELS[value]; }
  abilityLabel(value: string): string { return ABILITY_LABELS[value as AbilityName] ?? value; }
  conditionLabel(value: string): string { return CONDITION_LABELS[value as ConditionId] ?? value; }
  operationLabel(value: string): string { return OPERATION_LABELS[value] ?? value; }
  recordLabel(record: ContentPackRecord): string { return `${record.name} · ${record.category} · revisão ${record.revision}`; }
  entryStatus(entry: EffectEntry): string { return entry.effect ? 'Válido estruturalmente' : 'Precisa de correção'; }
  get collectionIsMalformed(): boolean {
    const value = this.selectedRecord?.mechanics['homebrewEffects'];
    return value !== undefined && !Array.isArray(value);
  }

  createEffect(): void {
    if (!this.selectedRecord) { this.error = 'Escolha primeiro um registro personalizado para guardar o efeito.'; return; }
    this.error = '';
    this.message = '';
    this.draft = { effect: createDefaultEffect('novo-efeito'), originalIndex: null, recordId: this.selectedRecord.id };
  }

  editEffect(entry: EffectEntry): void {
    if (!entry.effect || !this.selectedRecord) return;
    this.error = '';
    this.message = '';
    this.draft = { effect: clone(entry.effect), originalIndex: entry.index, recordId: this.selectedRecord.id };
  }

  duplicateEffect(entry: EffectEntry): void {
    if (!entry.effect || !this.selectedRecord) return;
    this.startReusableCopy(entry.effect, entry.effect.id);
  }

  reuseSelectedEffect(): void {
    const source = this.reusableEffects.find((item) => item.key === this.reuseChoice);
    if (!source || !this.selectedRecord) return;
    this.startReusableCopy(source.effect, source.effect.id);
  }

  private startReusableCopy(source: ContentPackEffectDsl, baseId: string): void {
    if (!this.selectedRecord) return;
    const id = this.uniqueEffectId(baseId, this.selectedRecord, null);
    this.error = '';
    this.message = '';
    this.draft = { effect: { ...clone(source), id }, originalIndex: null, recordId: this.selectedRecord.id };
  }

  setEffectId(value: string): void { this.patchEffect({ id: value }); }

  setTrigger(value: EffectTrigger): void { this.patchEffect({ trigger: value }); }

  setTarget(value: EffectTarget): void {
    if (!this.draft) return;
    const operations = this.draft.effect.operations.map((operation) => {
      const item = operation as unknown as Record<string, unknown>;
      return typeof item['target'] === 'string' && (EFFECT_TARGETS as readonly string[]).includes(item['target'])
        ? { ...item, target: value } as unknown as typeof operation : operation;
    });
    const preconditions = this.draft.effect.preconditions.map((condition) => 'target' in condition && condition.target !== 'self'
      ? { ...condition, target: value } as EffectPrecondition : condition);
    this.patchEffect({ target: value, operations, preconditions });
  }

  addPrecondition(): void {
    if (!this.draft || this.draft.effect.preconditions.length >= CONTENT_PACK_EFFECT_DSL_LIMITS.preconditions) return;
    this.patchEffect({ preconditions: [...this.draft.effect.preconditions, defaultPrecondition('has-condition')] });
  }

  removePrecondition(index: number): void {
    if (!this.draft) return;
    this.patchEffect({ preconditions: this.draft.effect.preconditions.filter((_item, itemIndex) => itemIndex !== index) });
  }

  setPreconditionKind(index: number, kind: EffectPreconditionKind): void {
    if (!this.draft) return;
    const updated = [...this.draft.effect.preconditions];
    updated[index] = defaultPrecondition(kind, this.draft.effect.target);
    this.patchEffect({ preconditions: updated });
  }

  setPreconditionField(index: number, field: string, value: string | number): void {
    if (!this.draft) return;
    const updated = [...this.draft.effect.preconditions];
    const current = updated[index] as unknown as Record<string, unknown>;
    updated[index] = { ...current, [field]: value } as unknown as EffectPrecondition;
    this.patchEffect({ preconditions: updated });
  }

  setPreconditionTarget(index: number, value: EffectTarget): void { this.setPreconditionField(index, 'target', value); }
  preconditionField(index: number, field: string): unknown { return (this.draft?.effect.preconditions[index] as unknown as Record<string, unknown> | undefined)?.[field]; }

  addOperation(): void {
    if (!this.draft || this.draft.effect.operations.length >= CONTENT_PACK_EFFECT_DSL_LIMITS.operations) return;
    const kind = ALLOWED_OPERATIONS[this.draft.effect.trigger][0];
    const operations = [...this.draft.effect.operations, createDefaultOperation(kind, this.draft.effect.target) as unknown as ContentPackEffectDsl['operations'][number]];
    this.patchEffect({ operations });
  }

  removeOperation(index: number): void {
    if (!this.draft) return;
    this.patchEffect({ operations: this.draft.effect.operations.filter((_item, itemIndex) => itemIndex !== index) });
  }

  setOperationKind(index: number, kind: string): void {
    if (!this.draft) return;
    const operations = [...this.draft.effect.operations];
    operations[index] = createDefaultOperation(kind, this.draft.effect.target) as unknown as typeof operations[number];
    this.patchEffect({ operations });
  }

  setOperationField(index: number, field: string, value: unknown): void {
    if (!this.draft) return;
    const operations = [...this.draft.effect.operations];
    const current = operations[index] as unknown as OperationDraft;
    const updated: OperationDraft = { ...current, [field]: value };
    if (field === 'kind') this.cleanOperationVariant(updated, value);
    if (field === 'target' && updated.op === 'modifier') {
      if (value === 'ability-score' && !this.abilities.includes(String(updated['ability']) as AbilityName)) {
        updated['ability'] = 'strength';
      } else if (value !== 'ability-score') {
        delete updated['ability'];
      }
    }
    operations[index] = updated as unknown as typeof operations[number];
    this.patchEffect({ operations });
  }

  operation(index: number): OperationDraft { return (this.draft?.effect.operations[index] as unknown as OperationDraft) ?? { op: 'modifier' }; }
  operationField(index: number, field: string): unknown { return this.operation(index)[field]; }
  operationTargetOptions(): readonly EffectTarget[] { return EFFECT_TARGETS; }
  operationChoices(index: number): string[] {
    const op = this.operation(index).op;
    return [...new Set([...ALLOWED_OPERATIONS[this.draft?.effect.trigger ?? 'passive'], op])];
  }

  setNestedOperationField(index: number, objectField: string, field: string, value: unknown): void {
    const existing = this.operationField(index, objectField);
    const nested = isObject(existing) ? existing : {};
    this.setOperationField(index, objectField, { ...nested, [field]: value });
  }
  nestedOperationField(index: number, objectField: string, field: string): unknown {
    const nested = this.operationField(index, objectField);
    return isObject(nested) ? nested[field] : undefined;
  }

  preconditionTargetOptions(): EffectTarget[] {
    if (!this.draft || this.draft.effect.target === 'self') return ['self'];
    return ['self', this.draft.effect.target];
  }

  addOperationReference(index: number, field: 'options' | 'grants'): void {
    const existing = this.operationField(index, field);
    const references = Array.isArray(existing) ? [...existing] : [];
    references.push({ ...EMPTY_REFERENCE });
    this.setOperationField(index, field, references);
  }

  removeOperationReference(index: number, field: 'options' | 'grants', referenceIndex: number): void {
    const existing = this.operationField(index, field);
    if (!Array.isArray(existing)) return;
    this.setOperationField(index, field, existing.filter((_item, itemIndex) => itemIndex !== referenceIndex));
  }

  operationReferences(index: number, field: 'options' | 'grants'): unknown[] {
    const value = this.operationField(index, field);
    return Array.isArray(value) ? value : [];
  }

  referenceOptionsForOperation(index: number, field: string): EffectReferenceOption[] {
    const op = this.operation(index);
    const kind = String(op['kind'] ?? '');
    let categories: readonly string[] | undefined;
    if (field === 'skill') categories = ['skills'];
    if (field === 'reference' && op.op === 'proficiency') {
      const categoryByKind: Record<string, string> = { skill: 'skills', tool: 'tools', weapon: 'weapons', armor: 'armor' };
      if (categoryByKind[kind]) categories = [categoryByKind[kind]];
    }
    if (field === 'reference' && op.op === 'requirement') {
      if (kind === 'class') categories = ['classes'];
      if (kind === 'proficiency') categories = ['skills', 'tools', 'weapons', 'armor'];
    }
    return categories ? this.referenceOptions.filter((item) => categories!.includes(item.reference.category)) : this.referenceOptions;
  }

  hasReferenceOption(index: number, field: string): boolean {
    const key = this.referenceKey(this.operationField(index, field));
    return !!key && this.referenceOptionsForOperation(index, field).some((item) => item.key === key);
  }

  hasReferenceKey(value: unknown): boolean { return !!this.referenceKey(value); }

  hasReferenceOptionValue(value: unknown): boolean {
    const key = this.referenceKey(value);
    return !!key && this.referenceOptions.some((item) => item.key === key);
  }

  referenceDisplay(value: unknown): string {
    const key = this.referenceKey(value);
    const option = this.referenceOptions.find((item) => item.key === key);
    if (option) return option.label;
    if (isObject(value)) return `${String(value['packageId'] ?? 'pacote indisponível')} / ${String(value['category'] ?? 'categoria')} / ${String(value['recordId'] ?? 'registro indisponível')} · revisão ${String(value['revision'] ?? '?')}`;
    return 'referência indisponível';
  }

  effectReferenceDescriptions(effect: ContentPackEffectDsl): string[] {
    const found: string[] = [];
    const visit = (value: unknown): void => {
      if (Array.isArray(value)) { value.forEach(visit); return; }
      if (!isObject(value)) return;
      if (typeof value['packageId'] === 'string' && typeof value['recordId'] === 'string') {
        found.push(this.referenceDisplay(value));
        return;
      }
      Object.values(value).forEach(visit);
    };
    visit(effect.operations);
    return [...new Set(found)];
  }

  indexOfOperation(operation: OperationDraft): number {
    return this.draft?.effect.operations.findIndex((item) => item === operation as unknown) ?? -1;
  }

  resourceRecovers(index: number, period: string): boolean {
    const recovery = this.operationField(index, 'recovery');
    return Array.isArray(recovery) && recovery.includes(period);
  }

  toggleResourceRecovery(index: number, period: 'short-rest' | 'long-rest', checked: boolean): void {
    const value = this.operationField(index, 'recovery');
    const current = Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
    const recovery = checked ? [...new Set([...current, period])] : current.filter((item) => item !== period);
    this.setOperationField(index, 'recovery', recovery);
  }

  referenceKey(value: unknown): string {
    if (!isObject(value)) return '';
    const { packageId, category, recordId, revision } = value;
    if (typeof packageId !== 'string' || typeof category !== 'string' || typeof recordId !== 'string' || typeof revision !== 'number') return '';
    return JSON.stringify([packageId, category, recordId, revision]);
  }

  setOperationReference(index: number, field: string, value: string): void {
    const current = this.operationField(index, field);
    const options = this.referenceOptionsForOperation(index, field);
    const selected = options.find((item) => item.key === value)?.reference;
    if (!selected && value && value === this.referenceKey(current)) return;
    const relation = isObject(current) && typeof current['relation'] === 'string' ? current['relation'] : 'related';
    this.setOperationField(index, field, selected ? { ...selected, relation } : { ...EMPTY_REFERENCE });
  }

  setOperationReferenceAt(index: number, field: 'options' | 'grants', referenceIndex: number, value: string): void {
    const references = this.operationReferences(index, field).map((item) => isObject(item) ? { ...item } : { ...EMPTY_REFERENCE });
    const selected = this.referenceOptions.find((item) => item.key === value)?.reference;
    const existing = references[referenceIndex];
    if (!selected && value && value === this.referenceKey(existing)) return;
    const relation = isObject(existing) && typeof existing['relation'] === 'string' ? existing['relation'] : 'related';
    references[referenceIndex] = selected ? { ...selected, relation } : { ...EMPTY_REFERENCE };
    this.setOperationField(index, field, references);
  }

  durationKind(): string { return this.draft?.effect.duration.kind ?? 'instant'; }
  durationValue(): number | undefined {
    const duration = this.draft?.effect.duration;
    return duration && 'value' in duration ? duration.value : undefined;
  }
  durationRest(): string { const duration = this.draft?.effect.duration; return duration?.kind === 'until-rest' ? duration.rest : 'short'; }
  setDurationKind(kind: string): void {
    if (!this.draft) return;
    let duration: EffectDuration;
    if (kind === 'turns' || kind === 'minutes' || kind === 'hours') duration = { kind, value: 1 };
    else if (kind === 'until-rest') duration = { kind, rest: 'short' };
    else duration = { kind: kind === 'indefinite' ? 'indefinite' : 'instant' };
    this.patchEffect({ duration });
  }
  setDurationValue(value: number): void {
    const duration = this.draft?.effect.duration;
    if (duration && 'value' in duration) this.patchEffect({ duration: { ...duration, value } });
  }
  setDurationRest(value: 'short' | 'long'): void { this.patchEffect({ duration: { kind: 'until-rest', rest: value } }); }

  setCostAction(value: ContentPackEffectDsl['cost']['action']): void {
    if (!this.draft) return;
    this.patchEffect({ cost: { ...this.draft.effect.cost, action: value } });
  }
  addResourceCost(): void {
    if (!this.draft || this.draft.effect.cost.resources.length >= CONTENT_PACK_EFFECT_DSL_LIMITS.resourceCosts) return;
    this.patchEffect({ cost: { ...this.draft.effect.cost, resources: [...this.draft.effect.cost.resources, { resourceId: '', amount: 1 }] } });
  }
  setResourceCost(index: number, field: 'resourceId' | 'amount', value: string | number): void {
    if (!this.draft) return;
    const resources = this.draft.effect.cost.resources.map((resource, itemIndex) => itemIndex === index ? { ...resource, [field]: value } : resource);
    this.patchEffect({ cost: { ...this.draft.effect.cost, resources } });
  }
  removeResourceCost(index: number): void {
    if (!this.draft) return;
    this.patchEffect({ cost: { ...this.draft.effect.cost, resources: this.draft.effect.cost.resources.filter((_item, itemIndex) => itemIndex !== index) } });
  }
  setStackingPolicy(policy: EffectDraft['effect']['stacking']['policy']): void {
    if (!this.draft) return;
    this.patchEffect({ stacking: { policy, maxStacks: policy === 'independent' ? Math.max(2, this.draft.effect.stacking.maxStacks) : 1 } });
  }
  setMaxStacks(value: number): void {
    if (!this.draft || this.draft.effect.stacking.policy !== 'independent') return;
    this.patchEffect({ stacking: { ...this.draft.effect.stacking, maxStacks: value } });
  }

  validateDraft(): ReturnType<typeof validateContentPackEffectDsl> {
    return this.draft ? validateContentPackEffectDsl(this.draft.effect) : { valid: false, diagnostics: [] };
  }
  summary(effect: ContentPackEffectDsl): string {
    const operations = effect.operations.map((operation) => this.operationSummary(operation as unknown as OperationDraft)).join('; ');
    const conditions = effect.preconditions.length ? ` quando ${effect.preconditions.length} pré-condição(ões) for(em) atendida(s)` : '';
    return `Ao ${this.triggerLabel(effect.trigger).toLocaleLowerCase('pt-BR')}, afeta ${this.targetLabel(effect.target)}${conditions}: ${operations}.`;
  }
  operationSummary(operation: OperationDraft): string {
    if (operation.op === 'modifier') return `aplica modificador ${String(operation['amount'] ?? '?')} em ${this.modifierTargetLabel(String(operation['target'] ?? ''))}${operation['ability'] ? ` (${this.abilityLabel(String(operation['ability']))})` : ''}`;
    if (operation.op === 'damage' || operation.op === 'healing') {
      const dice = isObject(operation['dice']) ? operation['dice'] : {};
      const roll = `${String(dice['count'] ?? '?')}d${String(dice['faces'] ?? '?')}${Number(dice['bonus'] ?? 0) >= 0 ? '+' : ''}${String(dice['bonus'] ?? 0)}`;
      return operation.op === 'damage' ? `causa ${roll} de dano ${String(operation['damageType'] ?? '')}` : `restaura ${roll} pontos de vida`;
    }
    if (operation.op === 'condition') return `aplica ${this.conditionLabel(String(operation['conditionId'] ?? 'uma condição'))}`;
    if (operation.op === 'resource') return `declara o recurso ${String(operation['resourceId'] ?? '')}`;
    if (operation.op === 'recovery') return `recupera ${String(operation['amount'] ?? '?')} de ${String(operation['resourceId'] ?? '')}`;
    if (operation.op === 'test') return `declara um teste de ${String(operation['kind'] ?? 'habilidade')} (CD ${String(operation['dc'] ?? '?')})`;
    if (operation.op === 'proficiency') return `declara proficiência: ${String(operation['kind'] ?? '')}`;
    if (operation.op === 'requirement') return `exige ${this.requirementSummary(operation)}`;
    if (operation.op === 'choice') return `oferece uma escolha entre ${Array.isArray(operation['options']) ? operation['options'].length : 0} opção(ões)`;
    if (operation.op === 'progression') return `declara ${Array.isArray(operation['grants']) ? operation['grants'].length : 0} concessão(ões) no nível ${String(operation['level'] ?? '?')}`;
    if (operation.op === 'action') return `declara uma ação de ${String(operation['actionCost'] ?? 'custo não definido')}`;
    return this.operationLabel(operation.op).toLocaleLowerCase('pt-BR');
  }

  deleteMalformedCollection(): void {
    const record = this.selectedRecord;
    if (!record || !this.collectionIsMalformed) return;
    const mechanics = { ...record.mechanics };
    delete mechanics['homebrewEffects'];
    if (!this.updateSelectedRecord({ ...record, mechanics })) return;
    this.message = 'O valor incompatível foi removido do rascunho do pacote. Os demais campos do registro foram preservados.';
  }

  removeEffect(index: number): void {
    const record = this.selectedRecord;
    if (!record) return;
    const values = this.effectValues(record).filter((_item, itemIndex) => itemIndex !== index);
    if (!this.setEffects(record, values)) return;
    this.message = 'Efeito removido do rascunho do pacote.';
    this.error = '';
  }

  saveEffect(): void {
    if (!this.draft) return;
    const result = this.validateDraft();
    if (!result.valid || !result.effect) {
      this.error = 'Corrija os campos indicados antes de guardar o efeito.';
      return;
    }
    const record = this.records.find((item) => item.id === this.draft!.recordId);
    if (!record) { this.error = 'O registro de destino não está mais neste rascunho.'; return; }
    const values = this.effectValues(record);
    const duplicateId = values.some((raw, index) => index !== this.draft!.originalIndex
      && isObject(raw) && raw['id'] === result.effect!.id);
    if (duplicateId) { this.error = 'Este registro já possui um efeito com esse identificador. Escolha outro ID local.'; return; }
    const next = [...values];
    if (this.draft.originalIndex === null) next.push(clone(result.effect));
    else next[this.draft.originalIndex] = clone(result.effect);
    if (!this.setEffects(record, next)) return;
    this.selectedRecordId = record.id;
    this.draft = null;
    this.error = '';
    this.message = 'Efeito salvo no registro. Salve o pacote para criar uma nova versão.';
  }

  cancelDraft(): void { this.draft = null; this.error = ''; }
  operationCountLabel(): string { return `${this.draft?.effect.operations.length ?? 0} de ${CONTENT_PACK_EFFECT_DSL_LIMITS.operations} operações`; }
  preconditionCountLabel(): string { return `${this.draft?.effect.preconditions.length ?? 0} de ${CONTENT_PACK_EFFECT_DSL_LIMITS.preconditions} pré-condições`; }
  canAddResourceCost(): boolean { return (this.draft?.effect.cost.resources.length ?? 0) < CONTENT_PACK_EFFECT_DSL_LIMITS.resourceCosts; }

  private patchEffect(patch: Partial<ContentPackEffectDsl>): void {
    if (!this.draft) return;
    this.draft = { ...this.draft, effect: { ...this.draft.effect, ...patch } };
    this.error = '';
  }

  private setEffects(record: ContentPackRecord, effects: unknown[]): boolean {
    const mechanics: SafeJsonObject = { ...record.mechanics };
    if (effects.length) mechanics['homebrewEffects'] = effects as SafeJsonValue;
    else delete mechanics['homebrewEffects'];
    // The versioned package schema validates legacy record.effects against behavior.
    // DSL declarations remain isolated in mechanics.homebrewEffects and must not
    // silently change that legacy behavior field.
    return this.updateSelectedRecord({ ...record, mechanics });
  }

  private updateSelectedRecord(updated: ContentPackRecord): boolean {
    const original = this.records.find((record) => record.id === updated.id);
    if (!original) return false;
    if (original.revision >= 1_000_000) {
      this.error = 'O registro atingiu o limite de revisões permitido pelo schema v1. Nenhuma alteração foi aplicada.';
      return false;
    }
    const saved = { ...updated, revision: original.revision + 1 };
    let records = this.records.map((record) => record.id === saved.id ? saved : record);
    try { records = updateInternalEffectPins(records, this.pack.id, original.id, original.revision, saved); }
    catch {
      this.error = 'Não foi possível atualizar as revisões referenciadas com segurança. Nenhuma alteração foi aplicada.';
      return false;
    }
    this.recordsChange.emit(records);
    return true;
  }

  private effectValues(record: ContentPackRecord | undefined): unknown[] {
    if (!record) return [];
    const value = record.mechanics['homebrewEffects'];
    return Array.isArray(value) ? value : [];
  }

  private toEntry(raw: unknown, index: number): EffectEntry {
    const validation = validateContentPackEffectDsl(raw);
    const id = isObject(raw) && typeof raw['id'] === 'string' ? raw['id'] : 'sem identificador';
    return { index, raw, ...(validation.effect ? { effect: validation.effect } : {}), diagnostics: validation.diagnostics,
      summary: validation.effect ? this.summary(validation.effect) : `A declaração “${id}” não pode ser resumida até ser corrigida.` };
  }

  private allowedDependencyPacks(): ContentPack[] {
    const dependencies = new Map(this.pack.dependencies.map((dependency) => [dependency.packageId, dependency.version]));
    return this.referencePacks.filter((candidate) => candidate.id !== this.pack.id && dependencies.get(candidate.id) === candidate.version);
  }

  private uniqueEffectId(base: string, record: ContentPackRecord, excludeIndex: number | null): string {
    const normalized = slug(base) || 'efeito';
    const current = this.effectValues(record);
    let candidate = `${normalized}-copia`.slice(0, 64);
    let suffix = 2;
    while (current.some((raw, index) => index !== excludeIndex && isObject(raw) && raw['id'] === candidate)) {
      candidate = `${normalized}-copia-${suffix++}`.slice(0, 64);
    }
    return candidate;
  }

  private cleanOperationVariant(operation: OperationDraft, kind: unknown): void {
    if (operation.op === 'proficiency') {
      if (kind === 'saving-throw') {
        operation['ability'] ??= 'strength';
        delete operation['reference'];
      } else {
        const categoryByKind: Record<string, string> = { skill: 'skills', tool: 'tools', weapon: 'weapons', armor: 'armor' };
        operation['reference'] ??= { ...EMPTY_REFERENCE, category: categoryByKind[String(kind)] ?? 'skills' };
        delete operation['ability'];
      }
    }
    if (operation.op === 'test') {
      if (kind === 'skill-check' && !operation['skill']) operation['skill'] = { ...EMPTY_REFERENCE, category: 'skills' };
      if (kind !== 'skill-check') delete operation['skill'];
    }
    if (operation.op === 'requirement') {
      if (kind === 'ability-score') { operation['ability'] ??= 'strength'; delete operation['reference']; }
      else if (kind === 'class' || kind === 'proficiency') { operation['reference'] ??= { ...EMPTY_REFERENCE }; delete operation['ability']; }
      else { delete operation['reference']; delete operation['ability']; }
    }
  }

  private modifierTargetLabel(value: string): string {
    const labels: Record<string, string> = {
      'ability-score': 'atributo', 'armor-class': 'Classe de Armadura',
      'hit-points-maximum': 'pontos de vida máximos', speed: 'deslocamento', 'test-roll': 'rolagem de teste',
    };
    return labels[value] ?? value;
  }

  private requirementSummary(operation: OperationDraft): string {
    if (operation['kind'] === 'ability-score') return `${this.abilityLabel(String(operation['ability'] ?? ''))} ${String(operation['minimum'] ?? '')}`;
    if (operation['kind'] === 'level') return `nível ${String(operation['minimum'] ?? '')}`;
    return `${String(operation['kind'] ?? '')} com mínimo ${String(operation['minimum'] ?? '')}`;
  }

}

export function inspectHomebrewEffects(pack: ContentPack | null | undefined): HomebrewEffectPackDiagnostic[] {
  if (!pack || !Array.isArray(pack.records)) return [];
  const diagnostics: HomebrewEffectPackDiagnostic[] = [];
  pack.records.forEach((record, recordIndex) => {
    if (!isObject(record.mechanics) || !Object.prototype.hasOwnProperty.call(record.mechanics, 'homebrewEffects')) return;
    const collection = record.mechanics['homebrewEffects'];
    const basePath = `$.records[${recordIndex}].mechanics.homebrewEffects`;
    if (!Array.isArray(collection)) {
      diagnostics.push({ recordId: record.id, recordName: record.name, path: basePath, code: 'effects.type', message: 'Os efeitos deste registro precisam estar em uma lista DSL v1.' });
      return;
    }
    collection.forEach((raw, effectIndex) => {
      const result = validateContentPackEffectDsl(raw);
      if (result.valid) return;
      const effectId = isObject(raw) && typeof raw['id'] === 'string' ? raw['id'] : undefined;
      for (const issue of result.diagnostics) diagnostics.push({
        recordId: record.id, recordName: record.name, ...(effectId ? { effectId } : {}),
        path: `${basePath}[${effectIndex}]${issue.path === '$' ? '' : issue.path.slice(1)}`,
        code: issue.code, message: issue.message,
      });
    });
  });
  return diagnostics;
}

function updateInternalEffectPins(
  records: ContentPackRecord[], packageId: string, changedId: string, oldRevision: number, saved: ContentPackRecord,
): ContentPackRecord[] {
  const revisions = new Map([[changedId, { previous: oldRevision, next: saved.revision }]]);
  const revised = new Set([changedId]);
  let next = records;
  let discoveredRevisionChange = true;
  while (discoveredRevisionChange) {
    discoveredRevisionChange = false;
    next = next.map((record) => {
      const replaced = replaceRecordPins(record, packageId, revisions);
      if (!replaced.changed) return record;
      if (revised.has(record.id)) return replaced.record;
      if (record.revision >= 1_000_000) throw new Error('record.revision-limit');
      const updated = { ...replaced.record, revision: record.revision + 1 };
      revised.add(record.id);
      revisions.set(record.id, { previous: record.revision, next: updated.revision });
      discoveredRevisionChange = true;
      return updated;
    });
  }
  return next;
}

function replaceRecordPins(
  record: ContentPackRecord, packageId: string, revisions: ReadonlyMap<string, { previous: number; next: number }>,
): { record: ContentPackRecord; changed: boolean } {
  let changed = false;
  const update = (value: unknown): unknown => {
    const result = replacePinInValue(value, packageId, revisions);
    changed ||= result.changed;
    return result.value;
  };
  const references = record.references.map((reference) => update(reference) as ContentPackRecord['references'][number]);
  const derivedFrom = record.derivedFrom ? update(record.derivedFrom) as ContentPackRecord['derivedFrom'] : undefined;
  const effects = record.effects.map((effect) => update(effect) as ContentPackRecord['effects'][number]);
  const mechanics = { ...record.mechanics };
  if (Array.isArray(mechanics['homebrewEffects'])) {
    mechanics['homebrewEffects'] = update(mechanics['homebrewEffects']) as SafeJsonValue;
  }
  if (!changed) return { record, changed: false };
  return { record: { ...record, references, ...(derivedFrom ? { derivedFrom } : {}), effects, mechanics }, changed: true };
}

function replacePinInValue(
  value: unknown, packageId: string, revisions: ReadonlyMap<string, { previous: number; next: number }>,
): { value: unknown; changed: boolean } {
  if (Array.isArray(value)) {
    let changed = false;
    const next = value.map((item) => {
      const result = replacePinInValue(item, packageId, revisions);
      changed ||= result.changed;
      return result.value;
    });
    return changed ? { value: next, changed: true } : { value, changed: false };
  }
  if (!isObject(value)) return { value, changed: false };
  const target = revisions.get(String(value['recordId'] ?? ''));
  if (value['packageId'] === packageId && target && value['revision'] === target.previous) {
    return { value: { ...value, revision: target.next }, changed: true };
  }
  let changed = false;
  const next: Record<string, unknown> = { ...value };
  for (const [key, child] of Object.entries(value)) {
    const result = replacePinInValue(child, packageId, revisions);
    if (result.changed) { next[key] = result.value; changed = true; }
  }
  return changed ? { value: next, changed: true } : { value, changed: false };
}

export function createDefaultEffect(id: string): ContentPackEffectDsl {
  return {
    format: CONTENT_PACK_EFFECT_DSL_FORMAT, schemaVersion: CONTENT_PACK_EFFECT_DSL_VERSION,
    id: slug(id) || 'novo-efeito', trigger: 'passive', target: 'self', preconditions: [],
    operations: [createDefaultOperation('modifier', 'self') as unknown as ContentPackEffectDsl['operations'][number]],
    duration: { kind: 'instant' }, cost: { action: 'free', resources: [] }, stacking: { policy: 'replace', maxStacks: 1 },
  };
}

function defaultPrecondition(kind: EffectPreconditionKind, target: EffectTarget = 'self'): EffectPrecondition {
  if (kind === 'has-condition') return { kind, target, conditionId: 'blinded' };
  if (kind === 'level-at-least') return { kind, target, value: 1 };
  if (kind === 'ability-score-at-least') return { kind, target, ability: 'strength', value: 10 };
  if (kind === 'resource-at-least') return { kind, target, resourceId: 'recurso', value: 0 };
  return { kind: 'test-outcome', outcome: 'success' };
}

function createDefaultOperation(kind: string, target: EffectTarget): OperationDraft {
  switch (kind) {
    case 'proficiency': return { op: kind, kind: 'skill', reference: { ...EMPTY_REFERENCE }, degree: 'proficient' };
    case 'test': return { op: kind, kind: 'ability-check', ability: 'strength', dc: 10, target };
    case 'damage': return { op: kind, dice: { count: 1, faces: 6, bonus: 0 }, damageType: 'force', target };
    case 'healing': return { op: kind, dice: { count: 1, faces: 6, bonus: 0 }, target };
    case 'resource': return { op: kind, resourceId: 'recurso', maximum: 1, recovery: [] };
    case 'recovery': return { op: kind, resourceId: 'recurso', amount: 1, rest: 'short-rest' };
    case 'condition': return { op: kind, conditionId: 'blinded', target, duration: { unit: 'rounds', value: 1 } };
    case 'requirement': return { op: kind, kind: 'level', minimum: 1 };
    case 'choice': return { op: kind, choiceId: 'escolha', minimum: 0, maximum: 1, options: [] };
    case 'progression': return { op: kind, level: 1, grants: [] };
    case 'action': return { op: kind, actionCost: 'free', target, description: '' };
    default: return { op: 'modifier', target: 'ability-score', ability: 'wisdom', amount: 1 };
  }
}

function clone<T>(value: T): T { return JSON.parse(JSON.stringify(value)) as T; }
function isObject(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function slug(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('en-US')
    .replace(/[^a-z0-9._-]+/g, '-').replace(/^[^a-z0-9]+|[^a-z0-9._-]+$/g, '').slice(0, 64);
}
