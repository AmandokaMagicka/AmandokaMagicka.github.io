import { TestBed } from '@angular/core/testing';
import { CharacterCatalogIndex, CharacterRecord, isCharacterPlayable } from '../../../engine/characters/character';
import { createAbilityScoreSet } from '../../../engine/rules/abilities';
import { createHitPointTrack } from '../../../engine/rules/hit-points-armor';
import { CatalogDataService } from '../services/catalog-data.service';
import { LocalStorageService } from '../storage/local-storage.service';
import { EXCLUSIVE_DATA_LOCK_PROVIDER } from '../storage/exclusive-data-lock';
import { LocalAccountService } from '../profile/local-account.service';
import { localAccountScope } from '../profile/local-account-scope';
import { CHARACTER_CLOCK, CHARACTER_ID_GENERATOR, CharacterService, CharacterServiceError, characterStoreKeyForAccount } from './character.service';
import { rollCharacterAbilityScores, selectCharacterAbilityDistributionMethod } from '../../../engine/characters/ability-distribution';
import { MINIATURE_COMPONENT_TYPES } from '../../../engine/characters/miniature-appearance';
import { MINIATURE_CATALOG_FORMAT_VERSION, MINIATURE_CANVAS_SIZE, MiniatureCatalog, MiniatureCatalogComponent } from '../../../engine/characters/miniature-catalog';
import { MiniatureCatalogService } from './miniature-catalog.service';
import { restoreDefaultMiniatureAppearance, selectMiniatureComponent } from '../../../engine/characters/miniature-personalization';
import { setCharacterEquipmentSlot, clearCharacterEquipmentSlot } from '../../../engine/characters/starting-equipment';
import { RecoverableMigrationJournal } from '../../../engine/storage/recoverable-migration-journal';

const manifest = { formatVersion: 1, sourceVersion: 'SRD 5.2.1', catalogs: {} };
const catalog = (category: string, ids: string[]) => ({ formatVersion: 1, category: category as never,
  records: ids.map((id) => ({ id, name: ({'classes.wizard':'Wizard','classes.warlock':'Warlock','classes.druid':'Druid','classes.bard':'Bard','classes.ranger':'Ranger'} as Record<string,string>)[id] ?? id, category: category as never,
    mechanics: category === 'classes' ? { saving_throws: id === 'classes.fighter'
      ? [{ name: 'Strength' }, { name: 'Constitution' }] : [{ name: 'Strength' }, { name: 'Dexterity' }] }
      : category === 'feats' ? { type: 'Origin' }
        : category === 'languages' ? { languageCategory: 'standard' } : {},
    source: { documentId: 'srd-2024', reference: 'official' }, relationships: [], execution: 'pending' as const })) });
const catalogIndex: CharacterCatalogIndex = { manifest, catalogs: new Map([
  ['species', catalog('species', ['species.human'])], ['classes', catalog('classes', ['classes.fighter','classes.wizard','classes.warlock','classes.druid','classes.bard','classes.ranger'])],
  ['backgrounds', catalog('backgrounds', ['backgrounds.acolyte'])], ['feats', catalog('feats', ['feats.alert','feats.magic-initiate'])],
  ['equipment', catalog('equipment', ['equipment.adventurers-pack'])],
  ['weapons', catalog('weapons', ['weapons.shortsword'])], ['armor', catalog('armor', ['armor.leather-armor'])],
  ['shields', catalog('shields', ['shields.shield'])],
  ['languages', catalog('languages', ['languages.common', 'languages.elvish', 'languages.dwarvish'])],
  ['spells', { ...catalog('spells', ['spells.light', 'spells.mage-hand', 'spells.shield','spells.mastery-low','spells.mastery-high','spells.circle-of-death','spells.contact-other-plane','spells.speak-with-animals','spells.find-familiar','spells.hunters-mark','spells.power-word-heal','spells.power-word-kill']), records: [
    { id:'spells.light', name:'Light', category:'spells', mechanics:{ level:0, classes:[{name:'Wizard'}] }, source:{documentId:'srd',reference:'srd'}, relationships:[], execution:'supported' },
    { id:'spells.mage-hand', name:'Mage Hand', category:'spells', mechanics:{ level:0, classes:[{name:'Wizard'}] }, source:{documentId:'srd',reference:'srd'}, relationships:[], execution:'supported' },
    { id:'spells.shield', name:'Shield', category:'spells', mechanics:{ level:1, classes:[{name:'Wizard'}] }, source:{documentId:'srd',reference:'srd'}, relationships:[], execution:'supported' },
    { id:'spells.mastery-low', name:'Shield', category:'spells', mechanics:{ level:1, casting_time:'action', classes:[{name:'Wizard'}] }, source:{documentId:'srd',reference:'srd'}, relationships:[], execution:'supported' },
    { id:'spells.mastery-high', name:'Invisibility', category:'spells', mechanics:{ level:2, casting_time:'action', classes:[{name:'Wizard'}] }, source:{documentId:'srd',reference:'srd'}, relationships:[], execution:'supported' },
    { id:'spells.circle-of-death', name:'Circle of Death', category:'spells', mechanics:{ level:6, classes:[{name:'Warlock'}] }, source:{documentId:'srd',reference:'srd'}, relationships:[], execution:'supported' },
    { id:'spells.contact-other-plane', name:'Contact Other Plane', category:'spells', mechanics:{ level:5, classes:[{name:'Warlock'}] }, source:{documentId:'srd',reference:'srd'}, relationships:[], execution:'supported' },
    { id:'spells.speak-with-animals', name:'Speak with Animals', category:'spells', mechanics:{ level:1, classes:[{name:'Druid'}] }, source:{documentId:'srd',reference:'srd'}, relationships:[], execution:'supported' },
    { id:'spells.find-familiar', name:'Find Familiar', category:'spells', mechanics:{ level:1, classes:[{name:'Wizard'}] }, source:{documentId:'srd',reference:'srd'}, relationships:[], execution:'supported' },
    { id:'spells.hunters-mark', name:'Hunter’s Mark', category:'spells', mechanics:{ level:1, classes:[{name:'Ranger'}] }, source:{documentId:'srd',reference:'srd'}, relationships:[], execution:'supported' },
    { id:'spells.power-word-heal', name:'Power Word Heal', category:'spells', mechanics:{ level:9, classes:[{name:'Bard'}] }, source:{documentId:'srd',reference:'srd'}, relationships:[], execution:'supported' },
    { id:'spells.power-word-kill', name:'Power Word Kill', category:'spells', mechanics:{ level:9, classes:[{name:'Bard'}] }, source:{documentId:'srd',reference:'srd'}, relationships:[], execution:'supported' },
  ] } as unknown as ReturnType<typeof catalog>],
]) };

const visualCategories = Object.fromEntries(MINIATURE_COMPONENT_TYPES.map((category) => [category, [] as MiniatureCatalogComponent[]])) as MiniatureCatalog['categories'];
const visualBase: MiniatureCatalogComponent['compatibility'] = { speciesIds: ['*'], bodyTypeIds: ['humanoid-standard'], requiresComponentIds: [] };
function visualComponent(id: string, category: MiniatureCatalogComponent['category'], compatibility = visualBase,
  colorSlots?: Record<string, string>, colorVariants?: MiniatureCatalogComponent['colorVariants'],
  equipmentRefs?: MiniatureCatalogComponent['equipmentRefs']): MiniatureCatalogComponent {
  return { id, name: id, category, asset: { path: `assets/miniatures/components/${category}/${id.split('.').at(-1)}.png`, format: 'png', transparency: 'alpha' },
    order: (MINIATURE_COMPONENT_TYPES.indexOf(category) + 1) * 10, availability: 'available', artworkStatus: 'available',
    dimensions: { width: MINIATURE_CANVAS_SIZE, height: MINIATURE_CANVAS_SIZE }, position: { x: 0, y: 0 }, anchors: { neck: { x: 0.5, y: 0.23 } }, compatibility,
    ...(colorSlots ? { colorSlots } : {}), ...(colorVariants ? { colorVariants } : {}), ...(equipmentRefs ? { equipmentRefs } : {}) };
}
const visualRecords = [
  visualComponent('visual.body.standard', 'body'),
  visualComponent('visual.skin.base', 'skin-tone', { ...visualBase, requiresComponentIds: ['visual.body.standard'] }, { skin: '#ff00ff' }, [
    { id: 'visual.color.skin.warm', name: 'Quente', colors: { skin: '#b9875c' } },
  ]),
  visualComponent('visual.face.default', 'face', { ...visualBase, requiresComponentIds: ['visual.body.standard'] }),
  visualComponent('visual.trait.human', 'species-trait', { speciesIds: ['species.human'], bodyTypeIds: ['humanoid-standard'], requiresComponentIds: ['visual.body.standard'] }),
  visualComponent('visual.armor.leather', 'armor', { ...visualBase, requiresComponentIds: ['visual.body.standard'] }, undefined, undefined,
    [{ category: 'armor', id: 'armor.leather-armor' }]),
  visualComponent('visual.weapon.short', 'weapon', { ...visualBase, requiresComponentIds: ['visual.body.standard'] }, undefined, undefined,
    [{ category: 'weapons', id: 'weapons.shortsword' }]),
  visualComponent('visual.shield.round', 'shield', { ...visualBase, requiresComponentIds: ['visual.body.standard'] }, undefined, undefined,
    [{ category: 'shields', id: 'shields.shield' }]),
  visualComponent('visual.accessory.pendant', 'accessory'),
];
for (const component of visualRecords) visualCategories[component.category].push(component);
const visualCatalog: MiniatureCatalog = { formatVersion: MINIATURE_CATALOG_FORMAT_VERSION,
  coordinateSystem: { canvasWidth: MINIATURE_CANVAS_SIZE, canvasHeight: MINIATURE_CANVAS_SIZE, unit: 'px', anchorUnit: 'normalized', origin: 'top-left' },
  standardAnchors: ['neck'], availableImagePaths: visualRecords.map((component) => component.asset.path),
  bodyTypes: [{ id: 'humanoid-standard', name: 'Padrão' }], categories: visualCategories, incompatibilities: [] };

describe('CharacterService (F04-A)', () => {
  let service: CharacterService;
  let storage: LocalStorageService;
  let id = 0;
  let time = 0;
  let signedIn = true;
  let account = { nickname: 'Ada', createdAt: '2026-12-01T10:00:00.000Z' };
  let loadCatalogBundle: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    id = 0;
    time = 0;
    signedIn = true;
    account = { nickname: 'Ada', createdAt: '2026-12-01T10:00:00.000Z' };
    loadCatalogBundle = vi.fn().mockResolvedValue(catalogIndex);
    TestBed.configureTestingModule({ providers: [
      LocalStorageService,
      { provide: EXCLUSIVE_DATA_LOCK_PROVIDER, useValue: { supportsCrossContext: true, request: async (_name: string, task: () => unknown) => task() } },
      { provide: LocalAccountService, useValue: { get signedIn() { return signedIn; }, get account() { return signedIn ? account : null; } } },
      { provide: CatalogDataService, useValue: { loadBundle: loadCatalogBundle } },
      { provide: MiniatureCatalogService, useValue: { load: async () => visualCatalog } },
      { provide: CHARACTER_ID_GENERATOR, useValue: () => `character-${++id}` },
      { provide: CHARACTER_CLOCK, useValue: () => new Date(Date.UTC(2026, 11, 2, 12, 0, time++)).toISOString() },
    ] });
    service = TestBed.inject(CharacterService);
    storage = TestBed.inject(LocalStorageService);
  });
  afterEach(() => TestBed.resetTestingModule());

  it('persists independent drafts for multiple characters with unique permanent IDs', async () => {
    const first = await service.createDraft('Mira');
    const second = await service.createDraft('Tarin');
    expect(first.id).not.toBe(second.id);
    expect((await service.list()).map((record) => record.name)).toEqual(['Mira', 'Tarin']);
    expect(storage.get<{ formatVersion: number; records: CharacterRecord[] }>(characterStoreKeyForAccount(account.nickname, account.createdAt))?.formatVersion).toBe(1);
  });

  it('retries catalog loading after a transient network failure', async () => {
    loadCatalogBundle.mockRejectedValueOnce(new Error('Network unavailable'));
    await expect(service.createDraft('Tentativa interrompida')).rejects.toThrow('Network unavailable');

    loadCatalogBundle.mockResolvedValueOnce(catalogIndex);
    const recovered = await service.createDraft('Retomado após a rede');

    expect(recovered.name).toBe('Retomado após a rede');
    expect(loadCatalogBundle).toHaveBeenCalledTimes(2);
  });

  it('saves an incomplete draft with rule warnings and reopens it under the same character ID', async () => {
    const draft = await service.createDraft('Rascunho aberto');
    const saved = await service.save({ ...draft, name: 'Ficha incompleta' });
    expect(saved.id).toBe(draft.id);
    expect(saved.name).toBe('Ficha incompleta');
    expect(await service.getById(draft.id)).toMatchObject({ id: draft.id, name: 'Ficha incompleta', status: 'draft' });
  });

  it('refuses to autosave a stale creator snapshot over a newer draft version', async () => {
    const draft = await service.createDraft('Mira');
    const newer = await service.updateProgress(draft.id, { name: 'Mira · versão recente' });
    await expect(service.saveDraftProgressIfCurrent({ ...draft, name: 'Mira · versão antiga' }, draft.updatedAt, localAccountScope(account)!))
      .rejects.toMatchObject({ code: 'concurrent-change' });
    expect(await service.getById(draft.id)).toMatchObject({ id: draft.id, name: newer.name, updatedAt: newer.updatedAt });
  });

  it('exports a character as JSON and imports it as a separate validated record for the active account', async () => {
    const draft = await service.createDraft('Mira');
    const exported = await service.exportJson(draft.id);
    const imported = await service.importJson(exported);
    expect(imported.name).toBe('Mira');
    expect(imported.id).not.toBe(draft.id);
    expect(imported.status).toBe('draft');
    expect(imported.conditions.creatureId).toBe(imported.id);
    expect((await service.list()).map(record => record.id)).toEqual([draft.id, imported.id]);
  });

  it('imports a JSON character into only the currently signed-in account store', async () => {
    const ada = await service.createDraft('Mira');
    const exported = await service.exportJson(ada.id);
    account = { nickname: 'Bea', createdAt: '2026-12-03T10:00:00.000Z' };
    const beaCopy = await service.importJson(exported);
    expect((await service.list()).map(record => record.id)).toEqual([beaCopy.id]);
    account = { nickname: 'Ada', createdAt: '2026-12-01T10:00:00.000Z' };
    expect((await service.list()).map(record => record.id)).toEqual([ada.id]);
  });

  it('rejects unknown JSON imports', async () => {
    await expect(service.importJson('{bad')).rejects.toMatchObject({ code: 'invalid-import' });
  });

  it('isolates characters by local account and requires an active session', async () => {
    const adaCharacter = await service.createDraft('Personagem de Ada');
    account = { nickname: 'Bea', createdAt: '2026-12-02T10:00:00.000Z' };
    expect(await service.list()).toEqual([]);
    await service.createDraft('Personagem de Bea');
    account = { nickname: 'Ada', createdAt: '2026-12-01T10:00:00.000Z' };
    expect((await service.list()).map((record) => record.id)).toEqual([adaCharacter.id]);
    signedIn = false;
    await expect(service.list()).rejects.toThrow('conta local');
    await expect(service.createDraft('Sem conta')).rejects.toThrow('conta local');
  });

  it('updates without changing identity, restores after service reload, and deletes by ID', async () => {
    const created = await service.createDraft('Mira');
    const saved = await service.update(created.id, { narrative: { ...created.narrative, backstory: 'A história preservada.' } });
    expect(saved.id).toBe(created.id);
    expect(saved.createdAt).toBe(created.createdAt);
    expect(saved.updatedAt).not.toBe(created.updatedAt);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [
      LocalStorageService, { provide: LocalAccountService, useValue: { get signedIn() { return signedIn; }, get account() { return signedIn ? account : null; } } },
      { provide: CatalogDataService, useValue: { loadBundle: async () => catalogIndex } },
      { provide: MiniatureCatalogService, useValue: { load: async () => visualCatalog } },
      { provide: CHARACTER_ID_GENERATOR, useValue: () => 'unused' }, { provide: CHARACTER_CLOCK, useValue: () => '2026-12-02T12:01:00.000Z' },
    ] });
    service = TestBed.inject(CharacterService);
    expect((await service.getById(created.id))?.narrative.backstory).toBe('A história preservada.');
    expect(await service.delete(created.id)).toBe(true);
    expect(await service.getById(created.id)).toBeNull();
    expect(storage.get<{ reservedIds: string[] }>(characterStoreKeyForAccount(account.nickname, account.createdAt))?.reservedIds).toContain(created.id);
    expect((await service.createDraft('Tarin')).id).not.toBe(created.id);
  });

  it('edits and persists narrative identity on a draft without conflating it with the account nickname', async () => {
    const draft = await service.createDraft('Amandoka');
    const saved = await service.update(draft.id, {
      identity: { nickname: 'Faísca', age: 31, height: 168, weight: 62, appearance: 'Capa azul e cicatriz no queixo.', alignment: 'neutral-good' },
      narrative: { ...draft.narrative, backstory: 'Cresceu entre navegantes.', personality: 'Observadora.', ideals: 'Lealdade.',
        bonds: 'A tripulação.', flaws: 'Desconfia de nobres.', objectives: 'Reencontrar a irmã.', motivations: 'Reparar uma antiga injustiça.' },
    });
    expect(saved.name).toBe('Amandoka');
    expect(saved.identity).toMatchObject({ nickname: 'Faísca', age: 31, height: 168, weight: 62 });
    expect((await service.getById(draft.id))?.narrative.objectives).toBe('Reencontrar a irmã.');
    expect(account.nickname).toBe('Ada');
    await expect(service.update(draft.id, { identity: undefined })).rejects.toThrow('identidade narrativa');
  });

  it('persists visual miniature layers per character and keeps them isolated by account', async () => {
    const draft = await service.createDraft('Mira');
    const appearance = {
      formatVersion: 1 as const,
      bodyTypeId: 'humanoid-standard',
      layers: [
        { id: 'layer:body', component: 'body' as const, order: 10,
          asset: { id: 'visual.body.standard', path: visualRecords[0].asset.path, format: 'png' as const, transparency: 'alpha' as const } },
        { id: 'layer:skin', component: 'skin-tone' as const, order: 20,
          asset: { id: 'visual.skin.base', path: visualRecords[1].asset.path, format: 'png' as const, transparency: 'alpha' as const },
          colors: { skin: '#b9875c' } },
      ],
    };
    await service.update(draft.id, { miniatureAppearance: appearance });
    expect((await service.getById(draft.id))?.miniatureAppearance).toEqual(appearance);

    account = { nickname: 'Bea', createdAt: '2026-12-03T10:00:00.000Z' };
    expect(await service.list()).toEqual([]);
    const bea = await service.createDraft('Tarin');
    expect(bea.miniatureAppearance).toEqual({ formatVersion: 1, layers: [] });
    await service.update(bea.id, { miniatureAppearance: { formatVersion: 1, bodyTypeId: 'humanoid-standard', layers: [] } });
    expect((await service.getById(bea.id))?.miniatureAppearance).toMatchObject({ bodyTypeId: 'humanoid-standard', layers: [] });

    account = { nickname: 'Ada', createdAt: '2026-12-01T10:00:00.000Z' };
    expect((await service.getById(draft.id))?.miniatureAppearance).toEqual(appearance);
    expect((await service.list()).map((character) => character.id)).toEqual([draft.id]);
  });

  it('persists aesthetic choices and reconciles species-specific layers without changing mechanics', async () => {
    const draft = await service.createDraft('Mira');
    const beforeMechanics = { abilities: draft.abilities, hitPoints: draft.hitPoints, resources: draft.resources };
    let appearance = restoreDefaultMiniatureAppearance(visualCatalog, 'species.human');
    appearance = selectMiniatureComponent(appearance, visualCatalog, 'visual.face.default', 'species.human');
    appearance = selectMiniatureComponent(appearance, visualCatalog, 'visual.trait.human', 'species.human');
    const human = await service.update(draft.id, {
      species: { id: 'species.human', category: 'species' }, miniatureAppearance: appearance,
    });
    expect(human.miniatureAppearance?.layers.map((layer) => layer.asset.id)).toContain('visual.trait.human');
    const withoutSpecies = await service.update(draft.id, { species: undefined });
    expect(withoutSpecies.miniatureAppearance?.layers.map((layer) => layer.asset.id)).toEqual([
      'visual.body.standard', 'visual.skin.base', 'visual.face.default', 'visual.trait.human',
    ]);
    expect({ abilities: withoutSpecies.abilities, hitPoints: withoutSpecies.hitPoints, resources: withoutSpecies.resources }).toEqual(beforeMechanics);
  });

  it('mirrors equipped mechanical items into visual layers and removes them when unequipped', async () => {
    const draft = await service.createDraft('Mira');
    const weaponRef = { category: 'weapons' as const, id: 'weapons.shortsword' };
    const withInventory = { ...draft, inventory: [{ item: weaponRef, quantity: 1 }] };
    const equipped = setCharacterEquipmentSlot(withInventory, catalogIndex, 0, 'mainHand');
    const appearance = restoreDefaultMiniatureAppearance(visualCatalog, 'species.human');
    const persisted = await service.update(draft.id, {
      inventory: equipped.inventory, equipment: equipped.equipment, miniatureAppearance: appearance,
    });
    expect(persisted.equipment.mainHand).toEqual(weaponRef);
    expect(persisted.miniatureAppearance?.layers.map((layer) => layer.asset.id)).toContain('visual.weapon.short');

    const visualOnly = selectMiniatureComponent(persisted.miniatureAppearance, visualCatalog, 'visual.accessory.pendant', 'species.human');
    const styled = await service.update(draft.id, { miniatureAppearance: visualOnly });
    expect(styled.inventory).toEqual(persisted.inventory);
    expect(styled.equipment).toEqual(persisted.equipment);
    expect(styled.miniatureAppearance?.layers.map((layer) => layer.asset.id)).toContain('visual.accessory.pendant');

    const unequipped = clearCharacterEquipmentSlot(styled, 'mainHand');
    const removed = await service.update(draft.id, { inventory: unequipped.inventory, equipment: unequipped.equipment });
    expect(removed.equipment.mainHand).toBeUndefined();
    expect(removed.miniatureAppearance?.layers.map((layer) => layer.asset.id)).not.toContain('visual.weapon.short');
    expect(removed.miniatureAppearance?.layers.map((layer) => layer.asset.id)).toContain('visual.body.standard');
    expect(removed.inventory).toEqual(unequipped.inventory);
  });

  it('persists a random ability pool and restores the same results without rerolling', async () => {
    const draft = await service.createDraft('Mira');
    const selected = selectCharacterAbilityDistributionMethod(draft, 'random-generation');
    let calls = 0;
    const rolled = rollCharacterAbilityScores(selected, () => { calls++; return 0.5; });
    await service.update(draft.id, { abilityDistribution: rolled.abilityDistribution });
    expect(calls).toBe(24);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [
      LocalStorageService, { provide: LocalAccountService, useValue: { get signedIn() { return signedIn; }, get account() { return signedIn ? account : null; } } },
      { provide: CatalogDataService, useValue: { loadBundle: async () => catalogIndex } },
      { provide: MiniatureCatalogService, useValue: { load: async () => visualCatalog } },
      { provide: CHARACTER_ID_GENERATOR, useValue: () => 'unused' }, { provide: CHARACTER_CLOCK, useValue: () => '2026-12-02T12:01:00.000Z' },
    ] });
    service = TestBed.inject(CharacterService);
    const restored = await service.getById(draft.id);
    expect(restored?.abilityDistribution).toEqual({ method: 'random-generation', generatedScores: [12, 12, 12, 12, 12, 12] });
    expect(calls).toBe(24);
  });

  it('rejects malformed stores and dangling catalog references without deleting saved data', async () => {
    const draft = await service.createDraft('Mira');
    const invalidRef = { ...draft, species: { category: 'species' as const, id: 'species.missing' } };
    await expect(service.save(invalidRef)).rejects.toThrow('Referência inexistente');
    expect((await service.getById(draft.id))?.species).toBeUndefined();
    storage.set(characterStoreKeyForAccount(account.nickname, account.createdAt), { formatVersion: 77, records: [] });
    await expect(service.list()).rejects.toThrow(CharacterServiceError);
    expect(storage.get(characterStoreKeyForAccount(account.nickname, account.createdAt))).toEqual({ formatVersion: 77, records: [] });
  });

  it('preserves malformed character JSON and blocks writes until the data is restored', async () => {
    const key = characterStoreKeyForAccount(account.nickname, account.createdAt);
    localStorage.setItem(key, '{broken');
    await expect(service.list()).rejects.toMatchObject({ code: 'invalid-store' });
    expect(localStorage.getItem(key)).toBe('{broken');
    await expect(service.createDraft('Mira')).rejects.toMatchObject({ code: 'invalid-store' });
    expect(localStorage.getItem(key)).toBe('{broken');
  });

  it('reports unavailable character storage instead of presenting an empty library', async () => {
    const key = characterStoreKeyForAccount(account.nickname, account.createdAt);
    const original = Storage.prototype.getItem;
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, requestedKey: string) {
      if (requestedKey === key) throw new Error('storage unavailable');
      return original.call(this, requestedKey);
    });
    await expect(service.list()).rejects.toMatchObject({ code: 'invalid-store' });
    vi.restoreAllMocks();
  });

  it('requires an explicit reviewed journal migration for an older store', async () => {
    const key = characterStoreKeyForAccount(account.nickname, account.createdAt);
    storage.set(key, { records: [{ id: 'legacy', name: 'Legacy', note: 'preserved' }] });
    const originalBytes = localStorage.getItem(key);
    expect(await service.list()).toMatchObject([{ id: 'legacy', status: 'draft', note: 'preserved' }]);
    expect(localStorage.getItem(key)).toBe(originalBytes);
    await expect(service.createDraft('Novo rascunho')).rejects.toMatchObject({ code: 'migration-required' });
    expect(localStorage.getItem(key)).toBe(originalBytes);

    const preview = await service.previewLegacyStoreMigration();
    expect(preview.status).toBe('ready');
    if (preview.status !== 'ready') return;
    expect(preview.sourceFormat).toBe('legacy-unversioned');
    expect(preview.characterCount).toBe(1);
    expect(preview.originalBytes).toBe(originalBytes);
    expect(localStorage.getItem(key)).toBe(originalBytes);
    expect((await service.applyLegacyStoreMigration(preview.previewId)).status).toBe('rejected');
    expect(localStorage.getItem(key)).toBe(originalBytes);

    expect((await service.applyLegacyStoreMigration(preview.previewId, { acknowledgeCharacterChanges: true })).status).toBe('committed');
    const [record] = await service.list();
    expect(record).toMatchObject({ id: 'legacy', status: 'draft', note: 'preserved' });
    expect(storage.get<{ formatVersion: number }>(key)?.formatVersion).toBe(1);
    const journalEntry = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index))
      .find((candidate) => candidate?.startsWith('amandoka-magicka.migration-journal.'));
    expect(JSON.parse(localStorage.getItem(journalEntry ?? '') ?? '{}').operations[0].beforeRaw).toBe(originalBytes);
  });

  it('discovers and resumes an interrupted character-store migration after reload', async () => {
    const key = characterStoreKeyForAccount(account.nickname, account.createdAt);
    storage.set(key, { records: [{ id: 'legacy-resume', name: 'Legacy', note: 'preserved' }] });
    const preview = await service.previewLegacyStoreMigration();
    expect(preview.status).toBe('ready');
    if (preview.status !== 'ready') return;
    const journal = new RecoverableMigrationJournal(localStorage);
    expect(journal.begin(preview.plan).status).toBe('prepared');
    const journalKey = `amandoka-magicka.migration-journal.${preview.accountScope.length}.${preview.accountScope}.${preview.transactionId}`;
    const originalSetItem = Storage.prototype.setItem;
    const interruption = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, storageKey: string, value: string) {
      if (storageKey === journalKey && JSON.parse(value).status === 'applying') throw new Error('interrupted-before-checkpoint');
      originalSetItem.call(this, storageKey, value);
    });
    expect(journal.step(preview.accountScope, preview.transactionId).status).toBe('storage-failed');
    interruption.mockRestore();
    expect(localStorage.getItem(key)).not.toBe(preview.originalBytes);
    expect(service.inspectLegacyStoreMigrations().journals).toMatchObject([{ transactionId: preview.transactionId, status: 'prepared' }]);

    expect((await service.recoverLegacyStoreMigration(preview.transactionId, 'resume')).status).toBe('committed');
    expect((await service.list()).map(({ id }) => id)).toEqual(['legacy-resume']);
    expect(storage.get<{ formatVersion: number }>(key)?.formatVersion).toBe(1);
  });

  it('persists background, feat, and language catalog references with grant provenance', async () => {
    const draft = await service.createDraft('Mira');
    const saved = await service.update(draft.id, {
      background: { id: 'backgrounds.acolyte', category: 'backgrounds' },
      feats: [{ id: 'feats.alert', category: 'feats', sources: [{ id: 'background:backgrounds.acolyte', name: 'Acolyte' }] }],
      languages: ['common', 'elvish', 'dwarvish'].map((id) => ({ id: `languages.${id}`, category: 'languages' as const,
        initialChoice: true, sources: [{ id: 'origin:initial-languages', name: 'Idiomas iniciais' }] })),
    });
    expect((await service.getById(draft.id))?.feats).toEqual(saved.feats);
    expect((await service.getById(draft.id))?.languages).toEqual(saved.languages);
  });

  it('persists spell grants and slot resources, preserves spent counts, and removes grants when their feat is removed', async () => {
    const draft = await service.createDraft('Mira');
    const saved = await service.update(draft.id, {
      classProgression: [{ classId:'classes.wizard', levels:1 }],
      feats: [{ id:'feats.magic-initiate', category:'feats', choices:{ spellList:'Wizard' } }],
      spellSelections: [
        { spell:{id:'spells.light',category:'spells'}, kind:'feature', source:{id:'grant:feat:magic-initiate',name:'Magic Initiate'}, ability:'intelligence', spellList:'Wizard' },
        { spell:{id:'spells.mage-hand',category:'spells'}, kind:'feature', source:{id:'grant:feat:magic-initiate',name:'Magic Initiate'}, ability:'intelligence', spellList:'Wizard' },
        { spell:{id:'spells.shield',category:'spells'}, kind:'feature', source:{id:'grant:feat:magic-initiate',name:'Magic Initiate'}, ability:'intelligence', spellList:'Wizard', alwaysPrepared:true,
          freeCasting:{maximum:1,current:1,recovery:'longRest',canUseSpellSlots:true} },
      ],
    });
    expect(saved.resources.find(resource=>resource.id==='spell-slot:standard:1')).toMatchObject({ maximum:2,current:2 });
    const free = saved.resources.find(resource=>resource.id.startsWith('spell-free:'))!;
    const spent = await service.update(draft.id, { resources:saved.resources.map(resource=>resource.id===free.id ? {...resource,current:0}:resource) });
    expect((await service.getById(draft.id))?.spellSelections?.find(item=>item.spell.id==='spells.shield')?.freeCasting?.current).toBe(0);
    expect(spent.resources.find(resource=>resource.id===free.id)?.current).toBe(0);
    const changed = await service.update(draft.id, { feats:[] });
    expect(changed.spellSelections).toEqual([]);
    expect(changed.resources.some(resource=>resource.id.startsWith('spell-free:'))).toBe(false);
    expect(changed.resources.find(resource=>resource.id==='spell-slot:standard:1')?.current).toBe(2);
  });

  it('persists incomplete Magic Initiate choices in drafts and reconciles them into grants when completed', async () => {
    const draft = await service.createDraft('Mira');
    const source = { id:'choice:feat:magic-initiate:Wizard', name:'Magic Initiate (Wizard)' };
    const partial = await service.update(draft.id, { feats:[{id:'feats.magic-initiate',category:'feats',choices:{spellList:'Wizard'}}], spellSelections:[
      {spell:{id:'spells.light',category:'spells'},kind:'cantrip',source,ability:'intelligence',spellList:'Wizard'},
      {spell:{id:'spells.mage-hand',category:'spells'},kind:'cantrip',source,ability:'intelligence',spellList:'Wizard'},
    ] });
    expect(partial.spellSelections?.map(item=>item.source.id)).toEqual([source.id,source.id]);
    const complete = await service.update(draft.id, { spellSelections:[...(partial.spellSelections??[]),
      {spell:{id:'spells.shield',category:'spells'},kind:'feature',source,ability:'intelligence',spellList:'Wizard'}] });
    expect(complete.spellSelections?.filter(item=>item.source.id==='grant:feat:magic-initiate:Wizard')).toHaveLength(3);
    expect(complete.spellSelections?.find(item=>item.spell.id==='spells.shield')).toMatchObject({alwaysPrepared:true,freeCasting:{maximum:1,current:1}});
  });

  it('integrates Wizard Spell Mastery choices and removes the grant when the Wizard level drops below 18', async () => {
    const draft = await service.createDraft('Mira');
    const updated = await service.update(draft.id, { classProgression:[{classId:'classes.wizard',levels:18}], spellSelections:[
      {spell:{id:'spells.mastery-low',category:'spells'},kind:'spellbook',source:{id:'class:classes.wizard',name:'Wizard'},ability:'intelligence',classFeatureChoice:'spell-mastery'},
      {spell:{id:'spells.mastery-high',category:'spells'},kind:'spellbook',source:{id:'class:classes.wizard',name:'Wizard'},ability:'intelligence',classFeatureChoice:'spell-mastery'},
    ] });
    expect(updated.spellSelections?.filter(item=>item.source.id==='grant:class:classes.wizard:spell-mastery')).toHaveLength(2);
    expect(updated.resources.some(resource=>resource.id.startsWith('spell-free:grant:class:classes.wizard:spell-mastery'))).toBe(false);
    const lowered=await service.update(draft.id,{classProgression:[{classId:'classes.wizard',levels:17}]});
    expect(lowered.spellSelections?.some(item=>item.source.id==='grant:class:classes.wizard:spell-mastery')).toBe(false);
    expect(lowered.spellSelections?.some(item=>item.classFeatureChoice==='spell-mastery')).toBe(false);
  });

  it('integrates Mystic Arcanum grants and free-use resources, then reconciles them when Warlock levels drop', async () => {
    const draft=await service.createDraft('Mira');
    const updated=await service.update(draft.id,{classProgression:[{classId:'classes.warlock',levels:11}],spellSelections:[
      {spell:{id:'spells.circle-of-death',category:'spells'},kind:'feature',source:{id:'class:classes.warlock',name:'Warlock'},ability:'charisma',classFeatureChoice:'mystic-arcanum-6'},
    ]});
    expect(updated.spellSelections?.some(item=>item.source.id==='grant:class:classes.warlock:mystic-arcanum-6')).toBe(true);
    expect(updated.resources.find(item=>item.id==='spell-free:grant:class:classes.warlock:mystic-arcanum-6:spells.circle-of-death')).toMatchObject({maximum:1,current:1,recovery:{longRest:'all'}});
    expect(updated.spellSelections?.find(item=>item.source.id==='grant:class:classes.warlock:contact-patron')).toMatchObject({
      spell:{id:'spells.contact-other-plane'},alwaysPrepared:true,freeCasting:{maximum:1,current:1,recovery:'longRest',canUseSpellSlots:true},
    });
    expect(updated.resources.some(item=>item.id==='spell-free:grant:class:classes.warlock:contact-patron:spells.contact-other-plane')).toBe(true);
    const lowered=await service.update(draft.id,{classProgression:[{classId:'classes.warlock',levels:10}]});
    expect(lowered.spellSelections?.some(item=>item.classFeatureChoice==='mystic-arcanum-6')).toBe(false);
    expect(lowered.spellSelections?.some(item=>item.source.id==='grant:class:classes.warlock:mystic-arcanum-6')).toBe(false);
  });

  it('reconciles automatic Druidic and Words of Creation grants through the character service', async () => {
    const draft=await service.createDraft('Mira');
    const druid=await service.update(draft.id,{classProgression:[{classId:'classes.druid',levels:2}]});
    expect(druid.spellSelections?.find(item=>item.source.id==='grant:class:classes.druid:druidic')).toMatchObject({
      spell:{id:'spells.speak-with-animals'},ability:'wisdom',alwaysPrepared:true,
    });
    expect(druid.spellSelections?.find(item=>item.source.id==='grant:class:classes.druid:wild-companion')).toMatchObject({
      spell:{id:'spells.find-familiar'},freeCasting:{maximum:2,current:2,recovery:'shared',canUseSpellSlots:true,resourceId:'class-resource:classes.druid:wild-shape'},
    });
    expect(druid.resources.find(item=>item.id==='class-resource:classes.druid:wild-shape')).toMatchObject({maximum:2,current:2,recovery:{shortRest:1,longRest:'all'}});
    expect(druid.resources.some(item=>item.id.startsWith('spell-free:grant:class:classes.druid:wild-companion'))).toBe(false);
    const bard=await service.update(draft.id,{classProgression:[{classId:'classes.bard',levels:20}]});
    expect(bard.spellSelections?.filter(item=>item.source.id==='grant:class:classes.bard:words-of-creation').map(item=>item.spell.id))
      .toEqual(['spells.power-word-heal','spells.power-word-kill']);
    expect(bard.spellSelections?.some(item=>item.source.id==='grant:class:classes.druid:druidic')).toBe(false);
    expect(bard.resources.some(item=>item.id==='class-resource:classes.druid:wild-shape')).toBe(false);
  });

  it('preserves spent shared Wild Shape uses while increasing the maximum from level gains', async () => {
    const draft=await service.createDraft('Mira');
    const initial=await service.update(draft.id,{classProgression:[{classId:'classes.druid',levels:2}]});
    const spent=await service.update(draft.id,{resources:initial.resources.map(item=>item.id==='class-resource:classes.druid:wild-shape'?{...item,current:1}:item)});
    const advanced=await service.update(draft.id,{classProgression:[{classId:'classes.druid',levels:6}]});
    expect(advanced.resources.find(item=>item.id==='class-resource:classes.druid:wild-shape')).toMatchObject({maximum:3,current:2});
    expect(advanced.spellSelections?.find(item=>item.source.id==='grant:class:classes.druid:wild-companion')?.freeCasting).toMatchObject({maximum:3,current:2});
    expect(spent.resources.find(item=>item.id==='class-resource:classes.druid:wild-shape')?.current).toBe(1);
  });

  it('preserves spent class resources and reward state through an edit and persisted reload', async () => {
    const draft = await service.createDraft('Mira');
    const progressed = await service.update(draft.id, {
      classProgression: [{ classId: 'classes.fighter', levels: 2 }],
      experience: 300,
      experienceEventIds: ['adventure:objective:completed'],
      inventory: [{ item: { category: 'equipment', id: 'equipment.adventurers-pack' }, quantity: 1 }],
      inventoryEventIds: ['adventure:reward:equipment'],
    });
    const spent = await service.updateProgress(draft.id, {
      resources: progressed.resources.map((resource) => resource.id === 'class-resource:f17b:classes.fighter:action-surge'
        ? { ...resource, current: 0 } : resource),
    });
    expect(spent.resources.find((resource) => resource.id === 'class-resource:f17b:classes.fighter:action-surge')?.current).toBe(0);

    await service.save({ ...spent, name: 'Mira — editada' });
    const reloaded = (await service.list()).find((record) => record.id === draft.id)!;

    expect(reloaded).toMatchObject({
      name: 'Mira — editada', experience: 300,
      experienceEventIds: ['adventure:objective:completed'],
      inventory: [{ item: { category: 'equipment', id: 'equipment.adventurers-pack' }, quantity: 1 }],
      inventoryEventIds: ['adventure:reward:equipment'],
      classProgression: [{ classId: 'classes.fighter', levels: 2 }],
    });
    expect(reloaded.resources.find((resource) => resource.id === 'class-resource:f17b:classes.fighter:action-surge'))
      .toMatchObject({ current: 0, maximum: 1 });
  });

  it('does not let an incomplete draft become playable without explicit validation', async () => {
    const draft = await service.createDraft('Mira');
    await expect(service.complete(draft.id)).rejects.toThrow('Rascunho incompleto');
    expect((await service.getById(draft.id))?.status).toBe('draft');
    await expect(service.update(draft.id, { status: 'complete' })).rejects.toThrow('Transição inválida');
  });

  it('completes only a record that satisfies the composed F02/F03 model contracts', async () => {
    const draft = await service.createDraft('Mira');
    const ready: CharacterRecord = {
      ...draft,
      species: { category: 'species', id: 'species.human' },
      classProgression: [{ classId: 'classes.fighter', levels: 1 }],
      background: { category: 'backgrounds', id: 'backgrounds.acolyte' },
      abilityDistribution: { method: 'standard-array' },
      abilities: createAbilityScoreSet({ strength: 15, dexterity: 14, constitution: 13, intelligence: 12, wisdom: 10, charisma: 8 }),
      selectedSkills: ['athletics', 'perception'],
      proficiencyChoices: [
        { sourceId: 'class:classes.fighter:skills', selections: [{ kind: 'skill', target: 'athletics' }, { kind: 'skill', target: 'perception' }] },
        { sourceId: 'species:species.human:skillful', selections: [{ kind: 'skill', target: 'history' }] },
      ],
      proficiencies: [
        { id: 'athletics', kind: 'skill', target: 'athletics', rank: 'proficient', source: { id: 'background', name: 'Antecedente' } },
        { id: 'perception', kind: 'skill', target: 'perception', rank: 'proficient', source: { id: 'background', name: 'Antecedente' } },
        { id: 'strength-save', kind: 'saving-throw', target: 'strength', rank: 'proficient', source: { id: 'fighter', name: 'Classe' } },
        { id: 'constitution-save', kind: 'saving-throw', target: 'constitution', rank: 'proficient', source: { id: 'fighter', name: 'Classe' } },
      ],
      feats: [{ category: 'feats', id: 'feats.alert' }],
      languages: ['languages.common', 'languages.elvish', 'languages.dwarvish'].map((id) => ({ category: 'languages' as const, id })),
      // This fixture represents an already persisted character from before F04-F.
      startingEquipment: undefined,
      inventory: [{ item: { category: 'equipment', id: 'equipment.adventurers-pack' }, quantity: 1 }],
      hitPoints: createHitPointTrack('fighter', 1),
      armorClassSetup: { base: { kind: 'unarmored' }, modifiers: [] },
      movement: { walk: 30 },
      identity: { age: 28, height: 170, weight: 70, appearance: 'Uma pessoa de olhar atento.', alignment: 'true-neutral' },
      narrative: { ...draft.narrative, backstory: 'Nasceu numa vila costeira.', personality: 'Reservada.', ideals: 'Equilíbrio.',
        bonds: 'Sua família.', flaws: 'Teimosa.', objectives: 'Proteger a vila.', motivations: 'Honrar uma promessa.' },
    };
    await service.save(ready);
    const completed = await service.complete(draft.id);
    expect(completed.status).toBe('complete');
    await expect(service.update(draft.id, { abilities: undefined })).rejects.toThrow('Rascunho incompleto');
    expect(await service.updateProgress(draft.id, { abilities: undefined })).toMatchObject({ id: draft.id, status: 'complete', abilities: undefined });
    await service.updateProgress(draft.id, { abilities: completed.abilities });

    const linked = await service.beginAdventure(draft.id, 'campaign-hollow-bell');
    expect(linked).toMatchObject({ status: 'in-adventure', campaignId: 'campaign-hollow-bell' });
    await expect(service.update(draft.id, { name: 'Edição durante sessão' })).rejects.toThrow('não pode ser editada durante a aventura');
    expect(await service.beginAdventure(draft.id, 'campaign-hollow-bell')).toMatchObject({ campaignId: 'campaign-hollow-bell' });
    await expect(service.beginAdventure(draft.id, 'other-campaign')).rejects.toThrow('vinculado a outra campanha');
    const finished = await service.finishAdventure(draft.id, 'campaign-hollow-bell');
    expect(finished.status).toBe('complete');
    expect(finished.campaignId).toBeUndefined();
    expect(await service.finishAdventure(draft.id, 'campaign-hollow-bell')).toMatchObject({ status: 'complete' });

    const exported = JSON.parse(await service.exportJson(draft.id));
    exported.character.status = 'in-adventure'; exported.character.campaignId = 'campaign-external';
    const importedCopy = await service.importJson(exported);
    expect(importedCopy.status).toBe('complete');
    expect(importedCopy.campaignId).toBeUndefined();

    const downed = await service.update(draft.id, { hitPoints: { ...completed.hitPoints!, current: 0 } });
    expect(downed.hitPoints?.current).toBe(0);
    expect((await service.getById(draft.id))?.hitPoints?.current).toBe(0);
    expect(isCharacterPlayable(downed, catalogIndex)).toBe(false);
  });
});
