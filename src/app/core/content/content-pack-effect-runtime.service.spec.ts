import { TestBed } from '@angular/core/testing';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createAbilityScoreSet } from '../../../engine/rules/abilities';
import { createConditionState } from '../../../engine/rules/conditions';
import { createHitPointTrack } from '../../../engine/rules/hit-points-armor';
import { createRestState } from '../../../engine/rules/rests';
import { ADVENTURE_BOARD_SCENES } from '../../../engine/adventure/board-scenes';
import { createAdventureRuntimeState } from '../../../engine/adventure/runtime';
import { CharacterCatalogIndex, CharacterRecord, createCharacterDraft } from '../../../engine/characters/character';
import { ContentPack, ContentPackAddress, ContentPackCategory, SafeJsonObject, validateContentPack } from '../../../engine/catalog/content-pack-schema';
import { ContentPackEffectDsl } from '../../../engine/catalog/content-pack-effects';
import { SRD_CONTENT_PACKAGE_ID } from '../../../engine/catalog/legacy-id-aliases';
import { SRD_CONTENT_PACKAGE_DESCRIPTOR, SrdCatalogAdapter } from '../../../engine/catalog/srd-content-pack';
import { normalizeNickname } from '../profile/reserved-nickname';
import { LocalAccountService } from '../profile/local-account.service';
import { LocalStorageService } from '../storage/local-storage.service';
import { CatalogDataService } from '../services/catalog-data.service';
import { ActiveContentSetService } from './active-content-set.service';
import { ContentUsageBindingService } from './content-usage-binding.service';
import { LocalContentPackService } from './local-content-pack.service';
import { ContentPackEffectRuntimeService, contentPackEffectRuntimeStorageKey } from './content-pack-effect-runtime.service';

const FIXTURE = join(process.cwd(), 'src', 'engine', 'catalog', 'fixtures', 'content-packs', 'valid', 'minimal.json');
const PACKAGE = 'urn:amandoka:content-pack:10000000-0000-4000-8000-000000000001';
const HERO_ID = 'hero-1';
const CREATED_AT = '2026-12-14T10:00:00.000Z';
const MANIFEST = { formatVersion: 1, sourceVersion: 'SRD 5.2.1', catalogs: {} };

class FakeAccounts {
  current: { nickname: string; createdAt: string } | null = null;
  private listeners = new Set<(nickname: string | null) => void>();
  get account() { return this.current; }
  get activeNickname() { return this.current?.nickname ?? null; }
  get signedIn() { return this.current !== null; }
  onSessionChange(listener: (nickname: string | null) => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  use(nickname: string): void { this.current = { nickname, createdAt: CREATED_AT }; this.listeners.forEach((listener) => listener(nickname)); }
}

function dsl(overrides: Partial<ContentPackEffectDsl> = {}): ContentPackEffectDsl {
  return { format: 'amandoka-magicka.effect-dsl', schemaVersion: 1, id: 'steady-hand', trigger: 'passive', target: 'self',
    preconditions: [], operations: [{ op: 'modifier', target: 'test-roll', amount: 5 }], duration: { kind: 'indefinite' },
    cost: { action: 'free', resources: [] }, stacking: { policy: 'replace', maxStacks: 1 }, ...overrides };
}

function record(category: ContentPackCategory, id: string, mechanics: Record<string, unknown> = {}, revision = 2) {
  return { category, id, revision, name: 'Mão firme', mechanics: mechanics as SafeJsonObject,
    references: [], behavior: 'descriptive' as const, effects: [] } as ContentPack['records'][number];
}

function makePack(id: string, version: string, records: ContentPack['records']): ContentPack {
  const base = JSON.parse(readFileSync(FIXTURE, 'utf8')) as Record<string, unknown>;
  return validateContentPack({ ...base, id, version, records, dependencies: [], conflicts: [] });
}

function makeCharacter(): CharacterRecord {
  return { ...createCharacterDraft(HERO_ID, 'Mira', CREATED_AT, MANIFEST), status: 'complete',
    species: { category: 'species', id: 'species.human' }, classProgression: [{ classId: 'classes.fighter', levels: 1 }],
    abilities: createAbilityScoreSet({ strength: 10, dexterity: 10, constitution: 10, intelligence: 10, wisdom: 10, charisma: 10 }) };
}

function makeIndex(): CharacterCatalogIndex { return { manifest: MANIFEST, catalogs: new Map() }; }
function address(packageId: string, category: ContentPackCategory, recordId: string, revision = 2): ContentPackAddress {
  return { packageId, category, recordId, revision };
}
function effectSource() {
  return { packageId: PACKAGE, packageVersion: '1.0.0', category: 'feats' as const, recordId: 'steady-feat', recordRevision: 2, effectId: 'steady-hand' };
}
function clock(turn = 0, elapsedMinutes = 0) { return { actorTurns: { [HERO_ID]: turn }, elapsedMinutes }; }
function accountScope(nickname: string): string { return `${encodeURIComponent(normalizeNickname(nickname))}.${encodeURIComponent(CREATED_AT)}`; }

describe('ContentPackEffectRuntimeService', () => {
  let storage: LocalStorageService;
  let accounts: FakeAccounts;
  let active: ActiveContentSetService;
  let bindings: ContentUsageBindingService;
  let localPacks: LocalContentPackService;
  let runtime: ContentPackEffectRuntimeService;
  let character: CharacterRecord;
  const index = makeIndex();

  beforeEach(async () => {
    localStorage.clear();
    storage = new LocalStorageService();
    accounts = new FakeAccounts();
    character = makeCharacter();
    const officialRecords = [record('species', 'species.human', {}, 1), record('classes', 'classes.fighter', {}, 1)];
    const builtin = makePack(SRD_CONTENT_PACKAGE_ID, SRD_CONTENT_PACKAGE_DESCRIPTOR.version, officialRecords as ContentPack['records']);
    const adapter = {
      contentPack: builtin,
      legacyIdResolver: undefined,
      resolveLegacyId: (id: string, category?: string) => {
        const found = officialRecords.find((item) => item.id === id && item.category === category);
        return found ? { status: 'resolved', legacyId: id, target: address(SRD_CONTENT_PACKAGE_ID, found.category, found.id, found.revision), namespace: 'srd', chain: [id] }
          : { status: 'unknown', legacyId: id, preservedId: id, message: 'ID oficial desconhecido; valor preservado.' };
      },
    } as unknown as SrdCatalogAdapter;
    TestBed.configureTestingModule({ providers: [
      { provide: LocalStorageService, useValue: storage },
      { provide: LocalAccountService, useValue: accounts },
      { provide: CatalogDataService, useValue: { loadSrdAdapter: async () => adapter } },
    ] });
    active = TestBed.inject(ActiveContentSetService);
    await active.refresh();
    bindings = TestBed.inject(ContentUsageBindingService);
    runtime = TestBed.inject(ContentPackEffectRuntimeService);
    accounts.use('Morgana');
    localPacks = TestBed.inject(LocalContentPackService);
    await active.refresh();
  });

  afterEach(() => TestBed.resetTestingModule());

  async function install(effectDeclaration: unknown = dsl(), revision = 2): Promise<void> {
    const pack = makePack(PACKAGE, '1.0.0', [record('feats', 'steady-feat', { homebrewEffects: [effectDeclaration] }, revision)]);
    expect((await localPacks.saveRelease(pack)).status).toBe('applied');
    expect((await active.updateAvailablePackages([pack])).status).toBe('applied');
    expect((await active.activate(PACKAGE, '1.0.0')).status).toBe('applied');
    const linked = await bindings.bindCharacter(character, { packagePins: [{ packageId: PACKAGE, version: '1.0.0' }],
      records: [address(PACKAGE, 'feats', 'steady-feat', revision)] });
    expect(linked.status).toBe('applied');
  }

  it('resolves only active, exact-version, owner-pinned DSL and keeps the global executable flag disabled', async () => {
    await install();
    const resolved = await runtime.resolveAvailableEffects({ kind: 'character', character });
    expect(resolved).toMatchObject({ status: 'ready', mechanicallyExecutable: true, effects: [
      { source: effectSource(), mechanicallyExecutable: true, effect: { id: 'steady-hand' } },
    ] });
    expect(active.state().mechanicallyExecutable).toBe(false);

    await active.deactivate({ packageId: PACKAGE, version: '1.0.0' });
    const inactive = await runtime.resolveAvailableEffects({ kind: 'character', character });
    expect(inactive.mechanicallyExecutable).toBe(false);
    expect(inactive.diagnostics.map(({ code }) => code)).toContain('effect.package-inactive');
  });

  it('leaves effects from a package conflict unavailable and preserves the previous active selection', async () => {
    const conflicted = validateContentPack({ ...makePack('urn:amandoka:content-pack:20000000-0000-4000-8000-000000000002', '1.0.0', [
      record('feats', 'conflicted-feat', { homebrewEffects: [dsl()] }),
    ]), conflicts: [{ packageId: SRD_CONTENT_PACKAGE_ID, reason: 'fixture conflict' }] });
    expect((await active.updateAvailablePackages([conflicted])).status).toBe('applied');
    const activation = await active.activate(conflicted.id, conflicted.version);
    expect(activation.status).toBe('rejected');
    expect(active.state().activePackages.map(({ packageId }) => packageId)).toEqual([SRD_CONTENT_PACKAGE_ID]);
    expect(active.state().mechanicallyExecutable).toBe(false);
  });

  it('does not reinterpret the legacy V0.2 record.effects operations as Homebrew DSL', async () => {
    const legacyOperation = { op: 'modifier', target: 'test-roll', amount: 7 };
    const oldRecord = { ...record('feats', 'legacy-operation'), behavior: 'declarative' as const,
      effects: [legacyOperation] as never };
    const pack = makePack(PACKAGE, '1.0.0', [oldRecord]);
    expect((await localPacks.saveRelease(pack)).status).toBe('applied');
    expect((await active.updateAvailablePackages([pack])).status).toBe('applied');
    expect((await active.activate(PACKAGE, '1.0.0')).status).toBe('applied');
    await bindings.bindCharacter(character, { packagePins: [{ packageId: PACKAGE, version: '1.0.0' }],
      records: [address(PACKAGE, 'feats', 'legacy-operation', 2)] });
    const resolution = await runtime.resolveAvailableEffects({ kind: 'character', character });
    expect(resolution.effects).toEqual([]);
    expect(resolution.mechanicallyExecutable).toBe(false);
    expect(active.state().mechanicallyExecutable).toBe(false);
  });

  it('blocks duplicate DSL IDs within one pinned record so origin and replay keys stay unique', async () => {
    const first = dsl();
    const duplicate = dsl({ operations: [{ op: 'modifier', target: 'test-roll', amount: 3 }] });
    const pack = makePack(PACKAGE, '1.0.0', [record('feats', 'steady-feat', { homebrewEffects: [first, duplicate] })]);
    expect((await localPacks.saveRelease(pack)).status).toBe('applied');
    expect((await active.updateAvailablePackages([pack])).status).toBe('applied');
    expect((await active.activate(PACKAGE, '1.0.0')).status).toBe('applied');
    await bindings.bindCharacter(character, { packagePins: [{ packageId: PACKAGE, version: '1.0.0' }],
      records: [address(PACKAGE, 'feats', 'steady-feat', 2)] });
    const result = await runtime.resolveAvailableEffects({ kind: 'character', character });
    expect(result.effects).toHaveLength(2);
    expect(result.effects.every((item) => !item.mechanicallyExecutable)).toBe(true);
    expect(result.diagnostics.map(({ code }) => code)).toContain('effect.identity-duplicate');
  });

  it('applies a validated Homebrew bonus through a character check, persists it, reloads and replays without duplication', async () => {
    await install();
    const beforeCharacter = JSON.stringify(character);
    const resolved = await runtime.resolveAvailableEffects({ kind: 'character', character });
    const source = resolved.effects[0].source;
    expect((await runtime.applyEffect({ kind: 'character', character }, source, 'apply-homebrew-1', HERO_ID, clock())).status).toBe('applied');
    const first = await runtime.resolveCharacterCheck(character, index,
      { type: 'ability', ability: 'strength', difficultyClass: { kind: 'custom', value: 20 } }, 'check-homebrew-1', clock(), () => 0.8);
    expect(first).toMatchObject({ status: 'applied', result: { total: 22, success: true }, replayed: false });
    expect(JSON.stringify(character)).toBe(beforeCharacter);

    const key = contentPackEffectRuntimeStorageKey(accountScope('Morgana'), { kind: 'character', id: HERO_ID });
    expect(storage.inspect<unknown>(key).status).toBe('valid');
    const reloadedRuntime = TestBed.runInInjectionContext(() => new ContentPackEffectRuntimeService());
    const replay = await reloadedRuntime.resolveCharacterCheck(character, index,
      { type: 'ability', ability: 'strength', difficultyClass: { kind: 'custom', value: 20 } }, 'check-homebrew-1', clock(), () => 0.1);
    expect(replay).toMatchObject({ status: 'applied', result: first.result, replayed: true });
    const state = storage.inspect<{ activeEffects: unknown[]; commands: unknown[] }>(key);
    expect(state.status).toBe('valid');
    if (state.status === 'valid') expect(state.payload.activeEffects).toHaveLength(1);
  });

  it('rejects applying a character-owned effect to a different actor ID', async () => {
    await install();
    const owner = { kind: 'character' as const, character };
    const source = (await runtime.resolveAvailableEffects(owner)).effects[0].source;
    const result = await runtime.applyEffect(owner, source, 'wrong-character-actor', 'someone-else', clock());
    expect(result).toMatchObject({ status: 'blocked', diagnostics: [{ code: 'effect.actor-owner-mismatch' }] });
    const key = contentPackEffectRuntimeStorageKey(accountScope('Morgana'), { kind: 'character', id: HERO_ID });
    expect(storage.inspect<unknown>(key).status).toBe('missing');
  });

  it('removes and expires persistent applications through the versioned sidecar', async () => {
    await install(dsl({ duration: { kind: 'turns', value: 2 } }));
    const owner = { kind: 'character' as const, character };
    const source = (await runtime.resolveAvailableEffects(owner)).effects[0].source;
    await runtime.applyEffect(owner, source, 'apply-turn-effect', HERO_ID, clock(3));
    const afterRemove = await runtime.removeEffect(owner, 'apply-turn-effect', 'remove-turn-effect');
    expect(afterRemove).toMatchObject({ status: 'applied', result: { removed: true } });
    await runtime.applyEffect(owner, source, 'apply-turn-effect-2', HERO_ID, clock(3));
    const expired = await runtime.advanceClock(owner, clock(5), 'advance-to-expiry');
    expect(expired).toMatchObject({ status: 'applied', result: { expiredApplicationIds: ['apply-turn-effect-2'] } });
    const check = await runtime.resolveCharacterCheck(character, index,
      { type: 'ability', ability: 'strength', difficultyClass: { kind: 'custom', value: 20 } }, 'after-expiry', clock(5), () => 0.8);
    expect(check).toMatchObject({ status: 'applied', result: { total: 17, success: false } });
  });

  it('uses the adventure runtime check command and replay engine for a pinned campaign effect', async () => {
    await install();
    const linked = await bindings.bindCampaign('adventure.effect-test', {
      packagePins: [{ packageId: PACKAGE, version: '1.0.0' }], records: [address(PACKAGE, 'feats', 'steady-feat', 2)],
    });
    expect(linked.status).toBe('applied');
    const owner = { kind: 'campaign' as const, id: 'adventure.effect-test' };
    const available = await runtime.resolveAvailableEffects(owner);
    expect(available.mechanicallyExecutable).toBe(true);
    const state = createAdventureRuntimeState('adventure.effect-test', structuredClone(ADVENTURE_BOARD_SCENES[0]), [
      { id: 'player', conditions: createConditionState('player') },
    ]);
    await runtime.applyEffect(owner, available.effects[0].source, 'campaign-effect-1', 'player', { actorTurns: { player: 0 }, elapsedMinutes: 0 });
    const first = await runtime.resolveAdventureCheck(state, 'player', { type: 'ability', ability: 'strength',
      scores: createAbilityScoreSet({ strength: 10, dexterity: 10, constitution: 10, intelligence: 10, wisdom: 10, charisma: 10 }),
      proficiencyBonus: 2, proficiencyGrants: [], difficultyClass: { kind: 'custom', value: 20 } }, 'campaign-check-1', () => 0.8);
    expect(first).toMatchObject({ status: 'applied', result: { resolution: { total: 22, success: true },
      adventureState: { events: [{ kind: 'test-resolved', commandId: 'campaign-check-1' }] } }, replayed: false });
    if (first.status !== 'applied' || !first.result) return;
    const replay = await runtime.resolveAdventureCheck(first.result.adventureState, 'player', { type: 'ability', ability: 'strength',
      scores: createAbilityScoreSet({ strength: 10, dexterity: 10, constitution: 10, intelligence: 10, wisdom: 10, charisma: 10 }),
      proficiencyBonus: 2, proficiencyGrants: [], difficultyClass: { kind: 'custom', value: 20 } }, 'campaign-check-1', () => 0.1);
    expect(replay).toMatchObject({ status: 'applied', replayed: true, result: { resolution: first.result.resolution,
      adventureState: { events: [{ kind: 'test-resolved', commandId: 'campaign-check-1' }] } } });
  });

  it('expires an until-short-rest effect only when the adventure rest engine completes the rest', async () => {
    await install(dsl({ duration: { kind: 'until-rest', rest: 'short' } }));
    const linked = await bindings.bindCampaign('adventure.rest-test', {
      packagePins: [{ packageId: PACKAGE, version: '1.0.0' }], records: [address(PACKAGE, 'feats', 'steady-feat', 2)],
    });
    expect(linked.status).toBe('applied');
    const owner = { kind: 'campaign' as const, id: 'adventure.rest-test' };
    const available = await runtime.resolveAvailableEffects(owner);
    const conditions = createConditionState('player');
    const hitPoints = createHitPointTrack('fighter', 0);
    const rest = createRestState({ hitPoints, abilities: createAbilityScoreSet({ strength: 10, dexterity: 10, constitution: 10,
      intelligence: 10, wisdom: 10, charisma: 10 }), conditions, resources: [], abilityReductions: [], hitPointMaximumReductions: [] });
    const { hitPoints: _hitPoints, conditions: _conditions, ...restProfile } = rest;
    let adventure = createAdventureRuntimeState('adventure.rest-test', structuredClone(ADVENTURE_BOARD_SCENES[0]), [
      { id: 'player', conditions, hitPoints, restProfile },
    ]);
    await runtime.applyEffect(owner, available.effects[0].source, 'campaign-rest-effect', 'player', { actorTurns: { player: 0 }, elapsedMinutes: 0 });
    const before = storage.inspect<{ activeEffects: unknown[] }>(contentPackEffectRuntimeStorageKey(accountScope('Morgana'), owner));
    expect(before.status).toBe('valid');
    if (before.status === 'valid') expect(before.payload.activeEffects).toHaveLength(1);
    const completed = await runtime.resolveAdventureRest(adventure, 'player', { type: 'short', restId: 'short-rest-1',
      startedAt: 0, endedAt: 60, activities: ['eating'] }, 'campaign-rest-1', () => 0.8);
    expect(completed).toMatchObject({ status: 'applied', result: { rest: { type: 'short' },
      adventureState: { elapsedMinutes: 60, events: [{ kind: 'rest-resolved', commandId: 'campaign-rest-1' }] } } });
    if (completed.status === 'applied' && completed.result) adventure = completed.result.adventureState;
    const after = storage.inspect<{ activeEffects: unknown[] }>(contentPackEffectRuntimeStorageKey(accountScope('Morgana'), owner));
    expect(after.status).toBe('valid');
    if (after.status === 'valid') expect(after.payload.activeEffects).toHaveLength(0);
    expect(adventure.elapsedMinutes).toBe(60);
    const replay = await runtime.resolveAdventureRest(adventure, 'player', { type: 'short', restId: 'short-rest-1',
      startedAt: 0, endedAt: 60, activities: ['eating'] }, 'campaign-rest-1', () => 0.1);
    expect(replay).toMatchObject({ status: 'applied', replayed: true,
      result: { adventureState: { events: [{ kind: 'rest-resolved', commandId: 'campaign-rest-1' }] } } });
  });

  it('blocks unsupported operations, non-free costs, invalid DSL and unpinned record references with diagnostics', async () => {
    await install(dsl({ operations: [{ op: 'modifier', target: 'armor-class', amount: 1 }] }));
    const unsupported = await runtime.resolveAvailableEffects({ kind: 'character', character });
    expect(unsupported.effects[0].mechanicallyExecutable).toBe(false);
    expect(unsupported.effects[0].diagnostics.map(({ code }) => code)).toContain('capability.modifier-target');
    expect((await runtime.applyEffect({ kind: 'character', character }, unsupported.effects[0].source, 'blocked-op', HERO_ID, clock()))
      .status).toBe('blocked');

    const badPack = makePack('urn:amandoka:content-pack:20000000-0000-4000-8000-000000000002', '1.0.0', [
      record('feats', 'bad-feat', { homebrewEffects: [{ ...dsl(), unexpected: true }] }),
    ]);
    expect((await localPacks.saveRelease(badPack)).status).toBe('applied');
    const savedPackages = localPacks.load().packages.map((entry) => entry.pack);
    expect((await active.updateAvailablePackages(savedPackages)).status).toBe('applied');
    expect((await active.activate(badPack.id, badPack.version)).status).toBe('applied');
    const badBinding = await bindings.bindCharacter(character, { packagePins: [{ packageId: badPack.id, version: badPack.version }],
      records: [address(badPack.id, 'feats', 'bad-feat')] });
    expect(badBinding.status).toBe('applied');
    const invalid = await runtime.resolveAvailableEffects({ kind: 'character', character });
    expect(invalid.effects.some((item) => item.source.recordId === 'bad-feat' && !item.mechanicallyExecutable)).toBe(true);

    const wrongPin = await bindings.bindCharacter(character, { packagePins: [{ packageId: badPack.id, version: badPack.version }],
      records: [address(badPack.id, 'feats', 'bad-feat', 99)] });
    expect(wrongPin.status).toBe('applied');
    const invalidReference = await runtime.resolveAvailableEffects({ kind: 'character', character });
    expect(invalidReference.status).toBe('blocked');
    expect(invalidReference.diagnostics.some(({ code }) => code.includes('reference'))).toBe(true);
  });

  it('isolates the runtime sidecar by local account and preserves malformed data instead of replacing it', async () => {
    await install();
    const key = contentPackEffectRuntimeStorageKey(accountScope('Morgana'), { kind: 'character', id: HERO_ID });
    localStorage.setItem(key, '{broken');
    const blocked = await runtime.applyEffect({ kind: 'character', character }, effectSource(), 'after-corruption', HERO_ID, clock());
    expect(blocked.status).toBe('blocked');
    expect(localStorage.getItem(key)).toBe('{broken');

    accounts.use('Morgana II');
    await active.refresh();
    const other = await runtime.resolveAvailableEffects({ kind: 'character', character });
    expect(other.status).toBe('ready');
    expect(storage.inspect(contentPackEffectRuntimeStorageKey(accountScope('Morgana II'), { kind: 'character', id: HERO_ID })).status)
      .toBe('missing');
  });
});
