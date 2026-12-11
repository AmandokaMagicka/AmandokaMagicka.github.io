import { createAbilityScoreSet } from '../rules/abilities';
import { ProficiencyGrant } from '../rules/proficiencies';
import { CatalogCategory, CatalogRecord } from '../catalog/catalog-types';
import { CharacterCatalogIndex, CharacterCatalogReference, createCharacterDraft, CharacterRecord } from './character';
import { clearCharacterEquipmentSlot, getCharacterEquipmentEffects, getCharacterInventorySummary,
  getCharacterStartingEquipmentOptions, reconcileCharacterStartingEquipment, selectCharacterStartingEquipment,
  setCharacterEquipmentSlot, StartingEquipmentError, auditEquipmentCatalogs } from './starting-equipment';
import { acquireCharacterItem, purchaseCharacterItem, removeCharacterItem, transactCharacterCurrency } from './inventory-economy';

const ref = (category: CharacterCatalogReference['category'], id: string): CharacterCatalogReference => ({ category, id });
const record = (id: string, category: CatalogCategory, mechanics: Record<string, unknown> = {}, name = id): CatalogRecord => ({
  id, name, category, mechanics, source: { documentId: 'srd-5.2.1', reference: 'official' }, relationships: [], execution: 'pending',
});
const background = record('backgrounds.acolyte', 'backgrounds', { creation: {
  abilityScores: ['intelligence', 'wisdom', 'charisma'], skills: ['insight', 'religion'], tools: [ref('tools', 'tools.calligraphers-supplies')],
  feat: { id: 'feats.magic-initiate', choices: { spellList: 'Cleric' } }, equipmentOptions: [
    { id: 'A', items: [{ item: ref('tools', 'tools.calligraphers-supplies'), quantity: 1 }, { item: ref('equipment', 'equipment.book'), quantity: 1, notes: 'Prayers' },
      { options: [ref('equipment', 'equipment.holy-symbol-amulet'), ref('equipment', 'equipment.holy-symbol-emblem')], quantity: 1 },
      { item: ref('equipment', 'equipment.parchment'), quantity: 10 }, { item: ref('equipment', 'equipment.robe'), quantity: 1 }], gold: 8 },
    { id: 'B', items: [], gold: 50 },
  ],
}, benefits: [
  { type: 'ability_score', desc: 'Intelligence, Wisdom, Charisma' }, { type: 'skill_proficiency', desc: 'Insight and Religion' },
  { type: 'tool_proficiency', desc: "Calligrapher's Supplies" }, { type: 'feat', desc: 'Magic Initiate (Cleric)' },
  { type: 'equipment', desc: 'Choose A or B: (A) Book, Holy Symbol, Robe, 8 GP; or (B) 50 GP' },
] });
const classRecord = (id: string, name: string, packageItems: unknown[], gold = 4) => record(id, 'classes', {
  startingEquipment: [{ id: 'A', items: packageItems, gold }, { id: 'B', items: [], gold: 50 }],
});
const index: CharacterCatalogIndex = { manifest: { formatVersion: 1, sourceVersion: 'SRD 5.2.1', catalogs: {} }, catalogs: new Map([
  ['species', { formatVersion: 1, category: 'species', records: [record('species.human', 'species', { size: { name: 'Medium' } }, 'Human')] }],
  ['classes', { formatVersion: 1, category: 'classes', records: [
    classRecord('classes.fighter', 'Fighter', [
      { item: ref('armor', 'armor.chain-mail'), quantity: 1 }, { item: ref('shields', 'shields.shield'), quantity: 1 },
      { item: ref('weapons', 'weapons.greataxe'), quantity: 1 },
    ]), classRecord('classes.barbarian', 'Barbarian', [{ item: ref('weapons', 'weapons.handaxe'), quantity: 2 }], 15),
  ] }],
  ['backgrounds', { formatVersion: 1, category: 'backgrounds', records: [background,
    record('backgrounds.sage', 'backgrounds', { ...background.mechanics, creation: { ...background.mechanics['creation'] as object,
      equipmentOptions: [{ id: 'A', items: [], gold: 8 }, { id: 'B', items: [], gold: 50 }] } })] }],
  ['feats', { formatVersion: 1, category: 'feats', records: [record('feats.magic-initiate', 'feats', { type: 'Origin' }, 'Magic Initiate')] }],
  ['tools', { formatVersion: 1, category: 'tools', records: [
    record('tools.calligraphers-supplies', 'tools', { weight: '3.000', cost: '10.00' }, "Calligrapher's Supplies"),
    record('tools.musical-instrument-lute', 'tools', { weight: '2.000', cost: '35.00' }, 'Musical Instrument, Lute'),
  ] }],
  ['equipment', { formatVersion: 1, category: 'equipment', records: [
    record('equipment.book', 'equipment', { weight: '5.000', cost: '25.00' }, 'Book'),
    record('equipment.holy-symbol-amulet', 'equipment', { weight: '1.000', cost: '5.00' }, 'Holy Symbol, Amulet'),
    record('equipment.holy-symbol-emblem', 'equipment', { weight: '0.000', cost: '5.00' }, 'Holy Symbol, Emblem'),
    record('equipment.parchment', 'equipment', { weight: '0.000', cost: '0.10' }, 'Parchment'),
    record('equipment.robe', 'equipment', { weight: '4.000', cost: '1.00' }, 'Robe'),
    record('equipment.backpack', 'equipment', { weight: '5.000', cost: '2.00' }, 'Backpack'),
  ] }],
  ['armor', { formatVersion: 1, category: 'armor', records: [record('armor.chain-mail', 'armor', {
    category: 'heavy', ac_base: 16, ac_add_dexmod: false, strength_score_required: 13, grants_stealth_disadvantage: true,
    weightMilliPounds: 55000, costCopper: 7500,
  }, 'Chain Mail')] }],
  ['shields', { formatVersion: 1, category: 'shields', records: [record('shields.shield', 'shields', {
    ac_base: 2, weightMilliPounds: 6000, costCopper: 1000,
  }, 'Shield')] }],
  ['weapons', { formatVersion: 1, category: 'weapons', records: [record('weapons.greataxe', 'weapons', {
    properties: [{ property: { name: 'Heavy' } }, { property: { name: 'Two-Handed' } }], damage_dice: '1d12', is_simple: false,
    range: 0, weight: 7, costCopper: 3000,
  }, 'Greataxe'), record('weapons.handaxe', 'weapons', { properties: [{ property: { name: 'Light' } }], damage_dice: '1d6',
    is_simple: true, range: 20, weight: 2, costCopper: 500 }, 'Handaxe')] }],
]) };

function draft(): CharacterRecord {
  const character = createCharacterDraft('f04f-character', 'Rhea', '2026-12-04T12:00:00.000Z', index.manifest);
  character.classProgression = [{ classId: 'classes.fighter', levels: 1 }];
  character.background = ref('backgrounds', 'backgrounds.acolyte');
  character.species = ref('species', 'species.human');
  character.abilities = createAbilityScoreSet({ strength: 11, dexterity: 12, constitution: 10, intelligence: 10, wisdom: 10, charisma: 10 });
  return character;
}

describe('starting equipment engine (F04-F)', () => {
  it('resolves the monk proficient-tool package choice from catalog IDs and legacy names', () => {
    const classCatalog = index.catalogs.get('classes')!;
    const monk = classRecord('classes.monk', 'Monk', [{ choice: 'proficient-tool', quantity: 1 }], 11);
    const catalogs = new Map(index.catalogs);
    catalogs.set('classes', { ...classCatalog, records: [...classCatalog.records, monk] });
    const monkIndex: CharacterCatalogIndex = { ...index, catalogs };
    for (const target of ['tools.calligraphers-supplies', "Calligrapher's Supplies"]) {
      const character = { ...draft(), classProgression: [{ classId: 'classes.monk', levels: 1 }],
        proficiencyChoices: [{ sourceId: 'class:classes.monk:tools', selections: [{ kind: 'tool' as const, target }] }] };
      const options = getCharacterStartingEquipmentOptions(character, monkIndex);
      expect(options.classPackages[0].items[0].options).toContainEqual(ref('tools', 'tools.calligraphers-supplies'));
      const awarded = selectCharacterStartingEquipment(character, monkIndex, { classPackageId: 'A', backgroundPackageId: 'B',
        classItemChoices: { '0': ref('tools', 'tools.calligraphers-supplies') } });
      expect(awarded.inventory).toContainEqual(expect.objectContaining({ item: ref('tools', 'tools.calligraphers-supplies'), quantity: 1 }));
    }
  });

  it('offers level-one packages for the initial class and background but no multiclass equipment', () => {
    const character = draft(); character.classProgression.push({ classId: 'classes.barbarian', levels: 1 });
    const options = getCharacterStartingEquipmentOptions(character, index);
    expect(options.classPackages.map((item) => item.id)).toEqual(['A', 'B']);
    expect(options.classPackages[0].items.map((item) => item.item?.id)).toEqual(['armor.chain-mail', 'shields.shield', 'weapons.greataxe']);
    expect(options.backgroundPackages.map((item) => item.id)).toEqual(['A', 'B']);
  });

  it('resolves required choices, records item and coin provenance, and can be awarded only once', () => {
    const awarded = selectCharacterStartingEquipment(draft(), index, { classPackageId: 'A', backgroundPackageId: 'A',
      backgroundItemChoices: { '2': ref('equipment', 'equipment.holy-symbol-amulet') } });
    expect(awarded.inventory).toHaveLength(8);
    expect(awarded.inventory.find((item) => item.item.id === 'equipment.holy-symbol-amulet')).toMatchObject({ quantity: 1,
      source: { id: 'starting-equipment:background:backgrounds.acolyte' } });
    expect(awarded.currency).toEqual({ cp: 0, sp: 0, ep: 0, gp: 12, pp: 0 });
    expect(awarded.currencyGrants?.map((grant) => grant.source.id)).toEqual([
      'starting-equipment:class:classes.fighter', 'starting-equipment:background:backgrounds.acolyte',
    ]);
    expect(() => selectCharacterStartingEquipment({ ...awarded, status: 'complete' }, index, { classPackageId: 'B', backgroundPackageId: 'B' }))
      .toThrow(StartingEquipmentError);
  });

  it('rejects missing package choices and keeps package quantities fixed', () => {
    expect(() => selectCharacterStartingEquipment(draft(), index, { classPackageId: 'invalid', backgroundPackageId: 'A' }))
      .toThrow(StartingEquipmentError);
    expect(() => selectCharacterStartingEquipment(draft(), index, { classPackageId: 'A', backgroundPackageId: 'A' }))
      .toThrow(/Escolha um item válido/);
    expect(() => selectCharacterStartingEquipment(draft(), index, { classPackageId: 'A', backgroundPackageId: 'A',
      backgroundItemChoices: { '2': ref('equipment', 'equipment.holy-symbol-amulet'), extra: ref('equipment', 'equipment.robe') } }))
      .toThrow(/Escolhas extras/);
  });

  it('prunes only the changed origin grant without granting the new class package', () => {
    const awarded = selectCharacterStartingEquipment(draft(), index, { classPackageId: 'A', backgroundPackageId: 'B' });
    const withIndependentItem = { ...awarded, inventory: [...awarded.inventory, { item: ref('equipment', 'equipment.backpack'), quantity: 1,
      source: { id: 'quest:reward', name: 'Recompensa' } }] };
    const changed = { ...withIndependentItem, classProgression: [{ classId: 'classes.barbarian', levels: 1 }] };
    const reconciled = reconcileCharacterStartingEquipment(changed, index);
    expect(reconciled.inventory.some((item) => item.source?.id === 'starting-equipment:class:classes.fighter')).toBe(false);
    expect(reconciled.inventory.some((item) => item.source?.id === 'quest:reward')).toBe(true);
    expect(reconciled.inventory.some((item) => item.item.id === 'weapons.handaxe')).toBe(false);
    expect(reconciled.startingEquipment?.awarded).toBe(false);
    expect(reconciled.currency?.gp).toBe(0);
  });

  it('does not award a second initial package when a completed character gains another class', () => {
    const awarded = selectCharacterStartingEquipment(draft(), index, { classPackageId: 'A', backgroundPackageId: 'B' });
    const completed = reconcileCharacterStartingEquipment({ ...awarded, status: 'complete' }, index);
    const leveled = reconcileCharacterStartingEquipment({ ...completed,
      classProgression: [{ classId: 'classes.fighter', levels: 1 }, { classId: 'classes.barbarian', levels: 1 }] }, index);
    expect(leveled.inventory.some((item) => item.item.id === 'armor.chain-mail')).toBe(true);
    expect(leveled.inventory.some((item) => item.item.id === 'weapons.handaxe')).toBe(false);
    expect(leveled.currency?.gp).toBe(54);
    expect(() => selectCharacterStartingEquipment(leveled, index, { classPackageId: 'A', backgroundPackageId: 'B' }))
      .toThrow(StartingEquipmentError);
  });

  it('derives load, carried capacity, class-based weapon penalties and armor training effects from catalogs', () => {
    const grants: ProficiencyGrant[] = [
      { id: 'heavy-training', kind: 'armor-training', target: 'heavy', rank: 'trained', source: { id: 'class:fighter', name: 'Fighter' } },
      { id: 'shield-training', kind: 'armor-training', target: 'shields', rank: 'trained', source: { id: 'class:fighter', name: 'Fighter' } },
      { id: 'greataxe-training', kind: 'weapon', target: 'Greataxe', rank: 'proficient', source: { id: 'class:fighter', name: 'Fighter' } },
    ];
    const awarded = selectCharacterStartingEquipment({ ...draft(), proficiencies: grants }, index, { classPackageId: 'A', backgroundPackageId: 'B' });
    const armorIndex = awarded.inventory.findIndex((item) => item.item.id === 'armor.chain-mail');
    const shieldIndex = awarded.inventory.findIndex((item) => item.item.id === 'shields.shield');
    const weaponIndex = awarded.inventory.findIndex((item) => item.item.id === 'weapons.greataxe');
    const equipped = setCharacterEquipmentSlot(setCharacterEquipmentSlot(setCharacterEquipmentSlot(awarded, index, armorIndex, 'armor'), index,
      shieldIndex, 'shield'), index, weaponIndex, 'mainHand');
    const effects = getCharacterEquipmentEffects(equipped, index);
    expect(effects.armorClass?.total).toBe(18);
    expect(effects.armorTrainingImpediment).toBe(false);
    expect(effects.speedPenalty).toBe(10);
    expect(effects.stealthDisadvantage).toBe(true);
    expect(effects.weapons[0]).toMatchObject({ proficient: true, attackDisadvantage: true, properties: ['Heavy', 'Two-Handed'] });
    const summary = getCharacterInventorySummary(equipped, index);
    expect(summary.items.find((item) => item.item.id === 'armor.chain-mail')).toMatchObject({ unitWeight: 55, equipped: true });
    expect(summary.items.find((item) => item.item.id === 'weapons.greataxe')?.properties).toEqual(['Heavy', 'Two-Handed']);
    expect(summary.carryingCapacity).toBe(165);
    expect(summary.overCapacity).toBe(false);
  });

  it('separates armor training impediments from wieldability and refuses conflicting loadouts', () => {
    const awarded = selectCharacterStartingEquipment(draft(), index, { classPackageId: 'A', backgroundPackageId: 'B' });
    const armorIndex = awarded.inventory.findIndex((item) => item.item.id === 'armor.chain-mail');
    const equipped = setCharacterEquipmentSlot(awarded, index, armorIndex, 'armor');
    const effects = getCharacterEquipmentEffects(equipped, index);
    expect(effects.armorTrainingImpediment).toBe(true);
    expect(effects.strengthDexterityD20Disadvantage).toBe(true);
    expect(effects.spellcastingBlocked).toBe(true);
    expect(effects.weapons).toEqual([]);
    expect(() => setCharacterEquipmentSlot(equipped, index, armorIndex, 'offHand')).toThrow(StartingEquipmentError);
    expect(clearCharacterEquipmentSlot(equipped, 'armor').equipment.armor).toBeUndefined();
  });

  it('audits the catalog mechanics used to calculate prices, weight, weapon properties and references', () => {
    expect(auditEquipmentCatalogs(index)).toEqual([]);
    const broken = structuredClone(index);
    const weapon = broken.catalogs.get('weapons')!.records[0]; delete weapon.mechanics['weight'];
    expect(auditEquipmentCatalogs(broken)).toContain('weapons.greataxe: invalid weight/cost');
  });

  it('records idempotent loot and purchases, debits audited prices, and rejects an overdraft', () => {
    const awarded = selectCharacterStartingEquipment(draft(), index, { classPackageId: 'A', backgroundPackageId: 'B' });
    const item = ref('equipment', 'equipment.backpack');
    const loot = acquireCharacterItem(awarded, index, item, 2, 'scene:chest:reward-1');
    expect(acquireCharacterItem(loot, index, item, 2, 'scene:chest:reward-1')).toBe(loot);
    const purchased = purchaseCharacterItem(loot, index, item, 2, 'shop:purchase-1');
    expect(purchased.inventory.filter((entry) => entry.item.id === item.id)).toHaveLength(1);
    expect(purchased.inventory.find((entry) => entry.item.id === item.id)?.quantity).toBe(4);
    expect(purchased.currency).toEqual({ cp: 0, sp: 0, ep: 0, gp: 50, pp: 0 });
    expect(purchaseCharacterItem(purchased, index, item, 2, 'shop:purchase-1')).toBe(purchased);
    expect(() => purchaseCharacterItem({ ...purchased, currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
      currencyTransactions: [{ id: 'drained', copperDelta: -5400 }] }, index, item, 1, 'shop:purchase-2')).toThrow(StartingEquipmentError);
  });

  it('keeps currency balances nonnegative and consumes only unequipped inventory units', () => {
    const awarded = selectCharacterStartingEquipment(draft(), index, { classPackageId: 'A', backgroundPackageId: 'B' });
    const spent = transactCharacterCurrency(awarded, -15, 'purchase:small');
    expect(spent.currency).toEqual({ cp: 5, sp: 3, ep: 1, gp: 53, pp: 0 });
    expect(transactCharacterCurrency(spent, -15, 'purchase:small')).toBe(spent);
    expect(() => transactCharacterCurrency(spent, -6000, 'purchase:too-much')).toThrow(StartingEquipmentError);
    const backpack = acquireCharacterItem(spent, index, ref('equipment', 'equipment.backpack'), 3, 'loot:satchel');
    expect(removeCharacterItem(backpack, backpack.inventory.length - 1, 2).inventory.at(-1)?.quantity).toBe(1);
    const armorIndex = spent.inventory.findIndex((item) => item.item.id === 'armor.chain-mail');
    const equipped = setCharacterEquipmentSlot(spent, index, armorIndex, 'armor');
    expect(() => removeCharacterItem(equipped, armorIndex, 1)).toThrow(StartingEquipmentError);
  });

  it('anchors legacy wallet balances before recording the first transaction', () => {
    const legacy = { ...draft(), startingEquipment: undefined, currency: { cp: 0, sp: 0, ep: 0, gp: 5, pp: 0 }, currencyGrants: [] };
    const spent = transactCharacterCurrency(legacy, -100, 'legacy:purchase:1');
    expect(spent.currency).toEqual({ cp: 0, sp: 0, ep: 0, gp: 4, pp: 0 });
    expect(spent.currencyGrants).toMatchObject([{ source: { id: 'wallet:opening-balance' }, currency: { gp: 5 } }]);
    expect(getCharacterInventorySummary(spent, index).coinWeight).toBe(0.08);
  });
});
