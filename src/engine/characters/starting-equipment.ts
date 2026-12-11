import { effectiveAbilityScore } from '../rules/abilities';
import { ArmorClassResult, ArmorProfile, calculateArmorClass } from '../rules/hit-points-armor';
import { hasArmorTraining, hasToolProficiency, hasWeaponProficiency } from '../rules/proficiencies';
import { ARTISAN_TOOL_CATALOG_IDS } from './proficiencies';
import { CatalogCategory, CatalogRecord } from '../catalog/catalog-types';
import { getCreatureSizeCategory } from '../rules/creature-size';
import { CharacterCatalogIndex, CharacterCatalogReference, CharacterCurrency, CharacterInventoryItem, CharacterRecord,
  CharacterStartingEquipment } from './character';
import { getBackgroundGrant } from './origins';

export type StartingEquipmentSourceKind = 'class' | 'background';
export interface EquipmentPackageItem {
  item?: CharacterCatalogReference;
  options?: CharacterCatalogReference[];
  choice?: 'musical-instrument' | 'artisan-tool-or-musical-instrument' | 'proficient-tool';
  quantity: number;
  notes?: string;
}
export interface EquipmentPackage { id: string; items: EquipmentPackageItem[]; gold: number }
export interface StartingEquipmentOptions {
  classSourceId: string | null;
  classPackages: readonly EquipmentPackage[];
  backgroundSourceId: string | null;
  backgroundPackages: readonly EquipmentPackage[];
}
export interface StartingEquipmentSelection {
  classPackageId: string;
  backgroundPackageId: string;
  classItemChoices?: Readonly<Record<string, CharacterCatalogReference>>;
  backgroundItemChoices?: Readonly<Record<string, CharacterCatalogReference>>;
}
export interface CharacterInventorySummary {
  items: Array<{ item: CharacterCatalogReference; name: string; quantity: number; unitWeight: number; totalWeight: number;
    equipped: boolean; equippedSlots: readonly string[]; properties: readonly string[]; proficient: boolean | null }>;
  carriedWeight: number;
  coinWeight: number;
  totalWeight: number;
  carryingCapacity: number | null;
  dragLiftPush: number | null;
  overCapacity: boolean | null;
}
export interface CharacterEquipmentEffects {
  armorClass: ArmorClassResult | null;
  armorTrainingImpediment: boolean;
  strengthDexterityD20Disadvantage: boolean;
  spellcastingBlocked: boolean;
  speedPenalty: number;
  stealthDisadvantage: boolean;
  weapons: Array<{ item: CharacterCatalogReference; properties: readonly string[]; proficient: boolean; attackDisadvantage: boolean }>;
}

export class StartingEquipmentError extends Error {
  constructor(message: string, readonly code: 'invalid-choice' | 'incomplete' | 'missing-reference' | 'already-awarded' | 'invalid-loadout') {
    super(message); this.name = 'StartingEquipmentError';
  }
}

const BACKGROUND_SOURCE = (id: string) => `starting-equipment:background:${id}`;
const CLASS_SOURCE = (id: string) => `starting-equipment:class:${id}`;
const CATEGORIES: readonly CatalogCategory[] = ['equipment', 'weapons', 'armor', 'shields', 'tools'];

export function getCharacterStartingEquipmentOptions(character: CharacterRecord, index: CharacterCatalogIndex): StartingEquipmentOptions {
  const firstClass = character.classProgression[0]?.classId;
  const classRecord = firstClass ? index.catalogs.get('classes')?.records.find((record) => record.id === firstClass) : undefined;
  const classPackages = classRecord ? readClassPackages(classRecord, index, character) : [];
  const backgroundId = character.background?.id;
  let backgroundPackages: EquipmentPackage[] = [];
  if (backgroundId) {
    const grant = getBackgroundGrant(backgroundId, index);
    backgroundPackages = grant.equipmentOptions.map((option) => ({ id: option.id, gold: option.gold,
      items: option.items.map((entry) => ({ ...(entry.item ? { item: { ...entry.item } } : {}),
        ...(entry.options ? { options: entry.options.map((ref) => ({ ...ref })) } : {}), quantity: entry.quantity,
        ...(entry.notes ? { notes: entry.notes } : {}) })) }));
  }
  return { classSourceId: classRecord ? CLASS_SOURCE(classRecord.id) : null, classPackages,
    backgroundSourceId: backgroundId ? BACKGROUND_SOURCE(backgroundId) : null, backgroundPackages };
}

/** Awards both official starting packages once. Later source changes remove their old grants and never auto-award again. */
export function selectCharacterStartingEquipment(
  character: CharacterRecord, index: CharacterCatalogIndex, selection: StartingEquipmentSelection,
): CharacterRecord {
  if (character.startingEquipment?.awarded && character.status !== 'draft') throw new StartingEquipmentError('O equipamento inicial desta personagem já foi concedido.', 'already-awarded');
  const options = getCharacterStartingEquipmentOptions(character, index);
  if (!options.classSourceId || !options.backgroundSourceId) throw new StartingEquipmentError('Escolha a classe inicial e o antecedente antes do equipamento.', 'incomplete');
  const classPackage = options.classPackages.find((item) => item.id === selection?.classPackageId);
  const backgroundPackage = options.backgroundPackages.find((item) => item.id === selection?.backgroundPackageId);
  if (!classPackage || !backgroundPackage) throw new StartingEquipmentError('Pacote de classe ou antecedente inválido.', 'invalid-choice');
  const classItems = resolvePackage(classPackage, selection.classItemChoices ?? {}, index, character);
  const backgroundItems = resolvePackage(backgroundPackage, selection.backgroundItemChoices ?? {}, index, character);
  const classRecord = index.catalogs.get('classes')?.records.find((record) => CLASS_SOURCE(record.id) === options.classSourceId)!;
  const backgroundRecord = index.catalogs.get('backgrounds')?.records.find((record) => BACKGROUND_SOURCE(record.id) === options.backgroundSourceId)!;
  const classSource = { id: options.classSourceId, name: classRecord.name };
  const backgroundSource = { id: options.backgroundSourceId, name: backgroundRecord.name };
  const preservedInventory = character.inventory.filter((item) => !item.source?.id.startsWith('starting-equipment:'));
  const preservedCurrency = (character.currencyGrants ?? []).filter((grant) => !grant.source.id.startsWith('starting-equipment:'));
  const inventory = [...preservedInventory, ...classItems.map((item) => ({ ...item, source: classSource })),
    ...backgroundItems.map((item) => ({ ...item, source: backgroundSource }))];
  const currencyGrants = [...preservedCurrency,
    { source: classSource, currency: gp(classPackage.gold) }, { source: backgroundSource, currency: gp(backgroundPackage.gold) }];
  const startingEquipment: CharacterStartingEquipment = { awarded: true, classSourceId: options.classSourceId,
    classPackageId: classPackage.id, classItemChoices: cloneChoices(selection.classItemChoices),
    backgroundSourceId: options.backgroundSourceId, backgroundPackageId: backgroundPackage.id,
    backgroundItemChoices: cloneChoices(selection.backgroundItemChoices) };
  return reconcileCharacterStartingEquipment({ ...character, inventory, currencyGrants, currency: sumCurrency(currencyGrants), startingEquipment }, index);
}

/** Removes stale initial grants when class/background changes; it does not recreate equipment from a changed source. */
export function reconcileCharacterStartingEquipment(character: CharacterRecord, index: CharacterCatalogIndex): CharacterRecord {
  const state = character.startingEquipment;
  if (state === undefined) return { ...character, currency: character.currency ?? zeroCurrency(), currencyGrants: character.currencyGrants ?? [] };
  if (!state.awarded) return { ...character, currency: sumWallet(character.currencyGrants ?? [], character.currencyTransactions ?? []), currencyGrants: character.currencyGrants ?? [] };
  const activeClass = character.classProgression[0]?.classId;
  const activeBackground = character.background?.id;
  const activeSources = new Set([...(activeClass ? [CLASS_SOURCE(activeClass)] : []), ...(activeBackground ? [BACKGROUND_SOURCE(activeBackground)] : [])]);
  if (character.status === 'draft'
    && (state.classSourceId !== (activeClass ? CLASS_SOURCE(activeClass) : undefined)
      || state.backgroundSourceId !== (activeBackground ? BACKGROUND_SOURCE(activeBackground) : undefined))) {
    const inventory = character.inventory.filter((item) => !item.source?.id.startsWith('starting-equipment:'));
    const currencyGrants = (character.currencyGrants ?? []).filter((grant) => !grant.source.id.startsWith('starting-equipment:'));
    return { ...character, inventory, currencyGrants, currency: sumWallet(currencyGrants, character.currencyTransactions ?? []),
      equipment: removeUnequippedSlots(character.equipment, inventory), startingEquipment: { awarded: false } };
  }
  for (const ref of [...character.inventory.map((item) => item.item), ...Object.values(character.equipment).filter(isRef)]) {
    if (!findItem(ref, index)) throw new StartingEquipmentError(`Referência de equipamento inexistente: ${ref.id}.`, 'missing-reference');
  }
  const inventory = character.inventory.filter((item) => !item.source?.id.startsWith('starting-equipment:') || activeSources.has(item.source.id));
  const currencyGrants = (character.currencyGrants ?? []).filter((grant) => !grant.source.id.startsWith('starting-equipment:') || activeSources.has(grant.source.id));
  return { ...character, inventory, currencyGrants, currency: sumWallet(currencyGrants, character.currencyTransactions ?? []),
    equipment: removeUnequippedSlots(character.equipment, inventory),
    // Keep the original claim marker; a later class/background change cannot award a second package.
    startingEquipment: { ...state } };
}

export function validateCharacterStartingEquipment(character: CharacterRecord, index: CharacterCatalogIndex, requireComplete: boolean): void {
  const state = character.startingEquipment;
  if (state === undefined) return; // Legacy v1 record.
  if (typeof state !== 'object' || state === null || typeof state.awarded !== 'boolean') throw new StartingEquipmentError('Estado do equipamento inicial inválido.', 'invalid-choice');
  for (const item of character.inventory) validateInventoryItem(item, index);
  for (const grant of character.currencyGrants ?? []) validateCurrencyGrant(grant);
  validateWallet(character);
  if (!state.awarded) {
    if (state.classSourceId || state.backgroundSourceId || state.classPackageId || state.backgroundPackageId
      || character.inventory.some((item) => item.source?.id.startsWith('starting-equipment:'))
      || (character.currencyGrants ?? []).some((grant) => grant.source.id.startsWith('starting-equipment:'))) {
      throw new StartingEquipmentError('Pacotes de equipamento não podem existir antes da concessão inicial.', 'invalid-choice');
    }
    if (requireComplete) throw new StartingEquipmentError('Escolha os pacotes de equipamento da classe e do antecedente.', 'incomplete');
    validateEquippedLoadout(character, index);
    return;
  }
  if (requireComplete && (!state.classSourceId || !state.backgroundSourceId || !state.classPackageId || !state.backgroundPackageId)) {
    throw new StartingEquipmentError('As escolhas de equipamento da classe inicial e do antecedente estão incompletas.', 'incomplete');
  }
  const currentClass = character.classProgression[0]?.classId;
  const currentBackground = character.background?.id;
  // Changing either origin during creation clears the package choices so the draft can be selected again cleanly.
  const activeSourceIds = new Set([...(currentClass ? [CLASS_SOURCE(currentClass)] : []), ...(currentBackground ? [BACKGROUND_SOURCE(currentBackground)] : [])]);
  const currentClassSource = currentClass ? CLASS_SOURCE(currentClass) : undefined;
  const currentBackgroundSource = currentBackground ? BACKGROUND_SOURCE(currentBackground) : undefined;
  for (const item of character.inventory) {
    validateInventoryItem(item, index);
    if (item.source?.id.startsWith('starting-equipment:') && !activeSourceIds.has(item.source.id)) {
      throw new StartingEquipmentError('Concessão inicial permanece vinculada a uma origem substituída.', 'invalid-choice');
    }
  }
  const knownSources = new Set(character.inventory.flatMap((item) => item.source ? [item.source.id] : []));
  for (const grant of character.currencyGrants ?? []) {
    validateCurrencyGrant(grant);
    if (grant.source.id.startsWith('starting-equipment:') && !activeSourceIds.has(grant.source.id)) throw new StartingEquipmentError('Moedas iniciais permanecem vinculadas a uma origem substituída.', 'invalid-choice');
    knownSources.add(grant.source.id);
  }
  if (state.classSourceId === currentClassSource && currentClassSource) {
    const classRecord = index.catalogs.get('classes')?.records.find((record) => record.id === currentClass);
    const pack = classRecord ? readClassPackages(classRecord, index, character).find((item) => item.id === state.classPackageId) : undefined;
    if (!pack) throw new StartingEquipmentError('Pacote da classe inicial não corresponde ao catálogo atual.', 'invalid-choice');
    validatePackageGrant(character, index, currentClassSource, pack, state.classItemChoices ?? {});
  }
  if (state.backgroundSourceId === currentBackgroundSource && currentBackgroundSource && currentBackground) {
    const pack = getCharacterStartingEquipmentOptions(character, index).backgroundPackages.find((item) => item.id === state.backgroundPackageId);
    if (!pack) throw new StartingEquipmentError('Pacote do antecedente inicial não corresponde ao catálogo atual.', 'invalid-choice');
    validatePackageGrant(character, index, currentBackgroundSource, pack, state.backgroundItemChoices ?? {});
  }
  if (requireComplete && (state.classSourceId !== undefined && state.classSourceId === currentClassSource && !knownSources.has(state.classSourceId)
    || state.backgroundSourceId !== undefined && state.backgroundSourceId === currentBackgroundSource && !knownSources.has(state.backgroundSourceId))) {
    throw new StartingEquipmentError('Concessões iniciais de ambos os pacotes não foram preservadas.', 'incomplete');
  }
  validateEquippedLoadout(character, index);
}

export function setCharacterEquipmentSlot(
  character: CharacterRecord, index: CharacterCatalogIndex, inventoryIndex: number, slot: 'armor' | 'shield' | 'mainHand' | 'offHand',
): CharacterRecord {
  const item = character.inventory[inventoryIndex];
  if (!item || !Number.isSafeInteger(inventoryIndex) || item.quantity < 1) throw new StartingEquipmentError('Item de inventário inexistente.', 'invalid-choice');
  const record = findItem(item.item, index);
  if (!record) throw new StartingEquipmentError('Item ausente do catálogo.', 'missing-reference');
  const expected: Record<string, string> = { armor: 'armor', shield: 'shields', mainHand: 'weapons', offHand: 'weapons' };
  if (slot === 'mainHand' || slot === 'offHand' ? !getAssociatedWeapon(record, index)
    : record.category !== expected[slot]) throw new StartingEquipmentError('Categoria incompatível com o espaço de equipamento.', 'invalid-loadout');
  const inventory = character.inventory.map((entry) => ({ ...entry, equippedSlots: (entry.equippedSlots ?? []).filter((existing) => existing !== slot) }));
  const assigned = [...(inventory[inventoryIndex].equippedSlots ?? []), slot];
  if (assigned.length > inventory[inventoryIndex].quantity) throw new StartingEquipmentError('Quantidade insuficiente para equipar o item.', 'invalid-loadout');
  inventory[inventoryIndex] = { ...inventory[inventoryIndex], equippedSlots: assigned };
  const equipment = { ...character.equipment, [slot]: { ...item.item } };
  const next = { ...character, inventory, equipment };
  validateEquippedLoadout(next, index);
  return next;
}

export function clearCharacterEquipmentSlot(character: CharacterRecord, slot: 'armor' | 'shield' | 'mainHand' | 'offHand'): CharacterRecord {
  const inventory = character.inventory.map((item) => ({ ...item, equippedSlots: (item.equippedSlots ?? []).filter((assigned) => assigned !== slot) }));
  const equipment = { ...character.equipment }; delete equipment[slot];
  return { ...character, inventory, equipment };
}

export function getCharacterInventorySummary(character: CharacterRecord, index: CharacterCatalogIndex): CharacterInventorySummary {
  const items = character.inventory.map((entry) => {
    const record = findItem(entry.item, index);
    const weight = record ? getWeight(record) : null;
    if (weight === null) throw new StartingEquipmentError(`Peso não auditado para ${entry.item.id}.`, 'missing-reference');
    const weaponRecord = record ? getAssociatedWeapon(record, index) : undefined;
    const properties = weaponRecord ? getWeaponPropertyNames(weaponRecord) : [];
    return { item: { ...entry.item }, name: record?.name ?? entry.item.id, quantity: entry.quantity, unitWeight: weight,
      totalWeight: weight * entry.quantity, equipped: (entry.equippedSlots?.length ?? 0) > 0,
      equippedSlots: [...(entry.equippedSlots ?? [])], properties,
      proficient: weaponRecord ? hasWeaponProficiency(character.proficiencies, weaponRecord.name)
        : record?.category === 'tools' ? hasToolProficiency(character.proficiencies, record.name) : null };
  });
  const carriedWeight = items.reduce((sum, item) => sum + item.totalWeight, 0);
  const currency = sumWallet(character.currencyGrants ?? [], character.currencyTransactions ?? []);
  const coinWeight = Math.floor(Object.values(currency).reduce((sum, count) => sum + count, 0) / 50 * 1000) / 1000;
  const totalWeight = carriedWeight + coinWeight;
  const strength = character.abilities ? effectiveAbilityScore(character.abilities.strength) : null;
  const species = character.species ? index.catalogs.get('species')?.records.find((record) => record.id === character.species!.id) : undefined;
  const sizeName = getCreatureSizeCategory(species?.mechanics);
  const multiplier = sizeName === 'Tiny' ? 7.5 : sizeName === 'Large' ? 30 : sizeName === 'Huge' ? 60 : sizeName === 'Gargantuan' ? 120 : sizeName === 'Small' || sizeName === 'Medium' ? 15 : null;
  const capacity = strength !== null && multiplier !== null ? strength * multiplier : null;
  return { items, carriedWeight, coinWeight, totalWeight, carryingCapacity: capacity,
    dragLiftPush: capacity === null ? null : capacity * 2, overCapacity: capacity === null ? null : totalWeight > capacity };
}

/** Derived effects reuse F03-D/F03-B calculations and SRD catalog weapon properties. */
export function getCharacterEquipmentEffects(character: CharacterRecord, index: CharacterCatalogIndex): CharacterEquipmentEffects {
  const armorRef = character.equipment.armor;
  const armorRecord = armorRef ? findItem(armorRef, index) : undefined;
  const armorMechanics = armorRecord?.mechanics;
  const profile: ArmorProfile | null = armorRecord?.category === 'armor' && isRecord(armorMechanics)
    && typeof armorMechanics['category'] === 'string' && typeof armorMechanics['ac_base'] === 'number'
    ? { id: armorRecord.id, name: armorRecord.name, category: armorMechanics['category'] as ArmorProfile['category'],
      baseAC: armorMechanics['ac_base'] as number,
      dexterity: armorMechanics['category'] === 'light' ? 'unlimited' : armorMechanics['category'] === 'medium' ? { maximum: 2 } : 'none' }
    : null;
  const shieldRef = character.equipment.shield;
  const shieldRecord = shieldRef ? findItem(shieldRef, index) : undefined;
  const shield = shieldRecord ? { id: shieldRecord.id, name: shieldRecord.name,
    bonus: isRecord(shieldRecord.mechanics) && typeof shieldRecord.mechanics['ac_base'] === 'number' ? shieldRecord.mechanics['ac_base'] as number : 2 } : undefined;
  const classFormula = character.armorClassSetup?.base;
  const base = profile ? { kind: 'armor' as const, armor: profile }
    : classFormula ?? { kind: 'unarmored' as const };
  const armorClass = character.abilities ? calculateArmorClass({ scores: character.abilities, base,
    proficiencyGrants: character.proficiencies, ...(shield ? { shield } : {}), modifiers: character.armorClassSetup?.modifiers }) : null;
  const armorTrainingImpediment = !!profile && !hasArmorTraining(character.proficiencies, profile.category);
  const abilityScores = character.abilities ? { strength: effectiveAbilityScore(character.abilities.strength), dexterity: effectiveAbilityScore(character.abilities.dexterity) } : null;
  const strengthRequired = isRecord(armorMechanics) && typeof armorMechanics['strength_score_required'] === 'number' ? armorMechanics['strength_score_required'] as number : null;
  const speedPenalty = !!profile && strengthRequired !== null && abilityScores && abilityScores.strength < strengthRequired ? 10 : 0;
  const stealthDisadvantage = !!profile && isRecord(armorMechanics) && armorMechanics['grants_stealth_disadvantage'] === true;
  const weapons = (['mainHand', 'offHand'] as const).flatMap((slot) => {
    const ref = character.equipment[slot]; const equipped = ref ? findItem(ref, index) : undefined;
    const record = equipped ? getAssociatedWeapon(equipped, index) : undefined;
    if (!record || !equipped) return [];
    const properties = getWeaponPropertyNames(record);
    const heavyDisadvantage = properties.includes('Heavy') && abilityScores !== null
      && abilityScores[record.mechanics['range'] === 0 ? 'strength' : 'dexterity'] < 13;
    return [{ item: { ...recordRef(equipped) }, properties, proficient: hasWeaponProficiency(character.proficiencies, record.name), attackDisadvantage: heavyDisadvantage }];
  });
  return { armorClass, armorTrainingImpediment, strengthDexterityD20Disadvantage: armorTrainingImpediment,
    spellcastingBlocked: armorTrainingImpediment, speedPenalty, stealthDisadvantage, weapons };
}

/** Validates the price, weight, mechanics and references of every equipment-like catalog record. */
export function auditEquipmentCatalogs(index: CharacterCatalogIndex): string[] {
  const errors: string[] = [];
  for (const category of CATEGORIES) for (const record of index.catalogs.get(category)?.records ?? []) {
    if (category === 'armor' || category === 'shields') {
      if (!Number.isSafeInteger(record.mechanics['weightMilliPounds']) || !Number.isSafeInteger(record.mechanics['costCopper'])) errors.push(`${record.id}: missing weight/cost metadata`);
    } else if (getWeight(record) === null || getCostCopper(record) === null) errors.push(`${record.id}: invalid weight/cost`);
    if (category === 'weapons' && (!Array.isArray(record.mechanics['properties']) || typeof record.mechanics['damage_dice'] !== 'string')) errors.push(`${record.id}: invalid weapon properties`);
    if (record.mechanics['weaponReference'] !== undefined && (typeof record.mechanics['weaponReference'] !== 'string'
      || !index.catalogs.get('weapons')?.records.some((weapon) => weapon.id === record.mechanics['weaponReference']))) {
      errors.push(`${record.id}: invalid linked weapon reference`);
    }
  }
  for (const record of index.catalogs.get('classes')?.records ?? []) {
    try { readClassPackages(record, index); } catch (error) { errors.push(`${record.id}: ${error instanceof Error ? error.message : 'invalid class equipment'}`); }
  }
  for (const record of index.catalogs.get('backgrounds')?.records ?? []) {
    try { getBackgroundGrant(record.id, index); } catch (error) { errors.push(`${record.id}: ${error instanceof Error ? error.message : 'invalid background equipment'}`); }
  }
  return errors;
}

function readClassPackages(record: CatalogRecord, index: CharacterCatalogIndex, character?: CharacterRecord): EquipmentPackage[] {
  const raw = record.mechanics['startingEquipment'];
  if (!Array.isArray(raw)) throw new StartingEquipmentError(`Pacotes iniciais ausentes no registro ${record.id}.`, 'invalid-choice');
  const packages = raw.map((value) => {
    if (!isRecord(value) || typeof value['id'] !== 'string' || !Array.isArray(value['items']) || !Number.isSafeInteger(value['gold']) || (value['gold'] as number) < 0) {
      throw new StartingEquipmentError(`Pacote de classe inválido: ${record.id}.`, 'invalid-choice');
    }
    const items = value['items'].map((entry) => {
      if (!isRecord(entry) || !Number.isSafeInteger(entry['quantity']) || (entry['quantity'] as number) < 1) throw new StartingEquipmentError(`Item de pacote inválido: ${record.id}.`, 'invalid-choice');
      const item = isRef(entry['item']) ? entry['item'] : undefined;
      const options = Array.isArray(entry['options']) && entry['options'].every(isRef) ? entry['options'] as CharacterCatalogReference[] : undefined;
      const choice = entry['choice'] === 'musical-instrument' || entry['choice'] === 'artisan-tool-or-musical-instrument'
        || entry['choice'] === 'proficient-tool' ? entry['choice'] : undefined;
      if ((!item && !options && !choice) || (item && !findItem(item, index)) || (options && options.some((ref) => !findItem(ref, index)))) {
        throw new StartingEquipmentError(`Referência de pacote ausente: ${record.id}.`, 'missing-reference');
      }
      return { ...(item ? { item } : {}), ...(options ? { options } : {}), ...(choice ? { choice,
        options: resolveDynamicChoice(choice, index, character) } : {}), quantity: entry['quantity'] as number,
        ...(typeof entry['notes'] === 'string' ? { notes: entry['notes'] } : {}) };
    });
    return { id: value['id'], items, gold: value['gold'] as number };
  });
  if (packages.length < 2 || new Set(packages.map((item) => item.id)).size !== packages.length) throw new StartingEquipmentError(`Opções de pacote incompletas: ${record.id}.`, 'invalid-choice');
  return packages;
}

function resolvePackage(pack: EquipmentPackage, selections: Readonly<Record<string, CharacterCatalogReference>>, index: CharacterCatalogIndex,
  character?: CharacterRecord): CharacterInventoryItem[] {
  const expectedKeys = new Set<string>(); const items: CharacterInventoryItem[] = [];
  pack.items.forEach((entry, itemIndex) => {
    let ref = entry.item;
    if (entry.options || entry.choice) {
      const key = String(itemIndex); expectedKeys.add(key); const selected = selections[key];
      const choices = entry.options ?? resolveDynamicChoice(entry.choice!, index, character);
      if (!selected || !choices.some((candidate) => candidate.category === selected.category && candidate.id === selected.id)) {
        throw new StartingEquipmentError(`Escolha um item válido para a opção ${key} do pacote ${pack.id}.`, 'incomplete');
      }
      ref = selected;
    }
    if (!ref || !findItem(ref, index)) throw new StartingEquipmentError(`Referência de item inexistente no pacote ${pack.id}.`, 'missing-reference');
    items.push({ item: { ...ref }, quantity: entry.quantity, notes: entry.notes, equippedSlots: [] });
  });
  if (Object.keys(selections).some((key) => !expectedKeys.has(key))) throw new StartingEquipmentError(`Escolhas extras não são permitidas no pacote ${pack.id}.`, 'invalid-choice');
  return items;
}

function validatePackageGrant(character: CharacterRecord, index: CharacterCatalogIndex, sourceId: string, pack: EquipmentPackage,
  selections: Readonly<Record<string, CharacterCatalogReference>>): void {
  const sourceItems = character.inventory.filter((item) => item.source?.id === sourceId);
  const expected = resolvePackage(pack, selections, index, character);
  const itemKey = (item: CharacterInventoryItem) => `${item.item.category}:${item.item.id}:${item.quantity}:${item.notes ?? ''}`;
  const actualKeys = sourceItems.map(itemKey).sort();
  const expectedKeys = expected.map(itemKey).sort();
  if (JSON.stringify(actualKeys) !== JSON.stringify(expectedKeys)) throw new StartingEquipmentError(`Itens concedidos por ${sourceId} divergem do pacote escolhido.`, 'invalid-choice');
  const money = (character.currencyGrants ?? []).filter((grant) => grant.source.id === sourceId);
  if (money.length !== 1 || !equalCurrency(money[0].currency, gp(pack.gold))) {
    throw new StartingEquipmentError(`Moedas concedidas por ${sourceId} divergem do pacote escolhido.`, 'invalid-choice');
  }
}

function resolveDynamicChoice(choice: NonNullable<EquipmentPackageItem['choice']>, index: CharacterCatalogIndex, character?: CharacterRecord): CharacterCatalogReference[] {
  const records = index.catalogs.get('tools')?.records ?? [];
  const musical = (record: CatalogRecord) => record.id.startsWith('tools.musical-instrument-');
  const allowed = choice === 'musical-instrument' ? records.filter(musical)
    : choice === 'artisan-tool-or-musical-instrument' ? records.filter((record) => musical(record) || ARTISAN_TOOL_CATALOG_IDS.has(record.id))
      : records.filter((record) => character?.proficiencyChoices?.some((item) => item.sourceId === `class:${character.classProgression[0]?.classId}:tools`
        && item.selections.some((selection) => selection.kind === 'tool'
          && (selection.target === record.id || selection.target === record.name))));
  return allowed.map(recordRef);
}

function validateInventoryItem(item: CharacterInventoryItem, index: CharacterCatalogIndex): void {
  if (!item || !Number.isSafeInteger(item.quantity) || item.quantity < 1 || !findItem(item.item, index)
    || item.source !== undefined && (!validText(item.source.id) || !validText(item.source.name))
    || item.equippedSlots !== undefined && (!Array.isArray(item.equippedSlots) || new Set(item.equippedSlots).size !== item.equippedSlots.length
      || item.equippedSlots.some((slot) => !['armor', 'shield', 'mainHand', 'offHand'].includes(slot)))) {
    throw new StartingEquipmentError('Item de inventário, quantidade, fonte ou espaços equipados inválidos.', 'invalid-choice');
  }
}

function validateEquippedLoadout(character: CharacterRecord, index: CharacterCatalogIndex): void {
  const slots = character.equipment;
  for (const [slot, ref] of Object.entries(slots)) {
    if (!ref) continue;
    const record = findItem(ref, index);
    const expected = slot === 'armor' ? 'armor' : slot === 'shield' ? 'shields' : 'weapons';
    if (!record || (slot === 'mainHand' || slot === 'offHand' ? !getAssociatedWeapon(record, index) : record.category !== expected)) {
      throw new StartingEquipmentError(`Item inválido no espaço ${slot}.`, 'invalid-loadout');
    }
    const assignments = character.inventory.flatMap((item) => (item.equippedSlots ?? []).includes(slot as never)
      && item.item.id === ref.id && item.item.category === ref.category ? [item] : []);
    if (assignments.length !== 1) throw new StartingEquipmentError(`O item equipado em ${slot} não corresponde ao inventário.`, 'invalid-loadout');
  }
  for (const item of character.inventory) {
    validateInventoryItem(item, index);
    if ((item.equippedSlots?.length ?? 0) > item.quantity) throw new StartingEquipmentError('Quantidade equipada supera o inventário.', 'invalid-loadout');
    for (const slot of item.equippedSlots ?? []) if (slots[slot] && (slots[slot]!.id !== item.item.id || slots[slot]!.category !== item.item.category)) {
      throw new StartingEquipmentError(`O inventário não corresponde ao espaço ${slot}.`, 'invalid-loadout');
    }
  }
  const mainItem = slots.mainHand ? findItem(slots.mainHand, index) : undefined;
  const offItem = slots.offHand ? findItem(slots.offHand, index) : undefined;
  const main = mainItem ? getAssociatedWeapon(mainItem, index) : undefined;
  const off = offItem ? getAssociatedWeapon(offItem, index) : undefined;
  if (main && getWeaponPropertyNames(main).includes('Two-Handed') && off) throw new StartingEquipmentError('Uma arma de duas mãos ocupa ambas as mãos.', 'invalid-loadout');
  if (off && getWeaponPropertyNames(off).includes('Two-Handed')) throw new StartingEquipmentError('Arma de duas mãos não pode ocupar somente a mão secundária.', 'invalid-loadout');
}

function removeUnequippedSlots(equipment: CharacterRecord['equipment'], inventory: readonly CharacterInventoryItem[]): CharacterRecord['equipment'] {
  const next = { ...equipment };
  for (const [slot, ref] of Object.entries(next)) if (ref && !inventory.some((item) => item.item.id === ref.id
    && item.item.category === ref.category && item.equippedSlots?.includes(slot as never))) delete next[slot as keyof typeof next];
  return next;
}
function findItem(ref: CharacterCatalogReference, index: CharacterCatalogIndex): CatalogRecord | undefined {
  return index.catalogs.get(ref.category)?.records.find((record) => record.id === ref.id);
}
function getWeight(record: CatalogRecord): number | null {
  if (record.category === 'armor' || record.category === 'shields') return Number.isSafeInteger(record.mechanics['weightMilliPounds']) ? (record.mechanics['weightMilliPounds'] as number) / 1000 : null;
  const raw = record.mechanics['weight'];
  const weight = typeof raw === 'number' || typeof raw === 'string' && raw.trim() ? Number(raw) : NaN;
  return Number.isFinite(weight) && weight >= 0 ? weight : null;
}
function getCostCopper(record: CatalogRecord): number | null {
  if (Number.isSafeInteger(record.mechanics['costCopper'])) return record.mechanics['costCopper'] as number;
  if (record.category === 'armor' || record.category === 'shields') return null;
  const raw = record.mechanics['cost']; const cost = typeof raw === 'number' || typeof raw === 'string' && raw.trim() ? Number(raw) : NaN;
  return Number.isFinite(cost) && cost >= 0 ? Math.round(cost * 100) : null;
}
function getWeaponPropertyNames(record: CatalogRecord): string[] {
  const properties = record.mechanics['properties'];
  return Array.isArray(properties) ? properties.flatMap((entry) => isRecord(entry) && isRecord(entry['property']) && typeof entry['property']['name'] === 'string' ? [entry['property']['name']] : []) : [];
}
function getAssociatedWeapon(record: CatalogRecord, index: CharacterCatalogIndex): CatalogRecord | undefined {
  if (record.category === 'weapons') return record;
  const ref = record.mechanics['weaponReference'];
  return typeof ref === 'string' ? index.catalogs.get('weapons')?.records.find((weapon) => weapon.id === ref) : undefined;
}
function recordRef(record: CatalogRecord): CharacterCatalogReference { return { id: record.id, category: record.category as CharacterCatalogReference['category'] }; }
function isRef(value: unknown): value is CharacterCatalogReference {
  return isRecord(value) && typeof value['id'] === 'string' && CATEGORIES.includes(value['category'] as CatalogCategory);
}
function gp(amount: number): CharacterCurrency { return { cp: 0, sp: 0, ep: 0, gp: amount, pp: 0 }; }
function zeroCurrency(): CharacterCurrency { return { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }; }
function sumCurrency(grants: readonly { currency: CharacterCurrency }[]): CharacterCurrency {
  return grants.reduce((sum, grant) => ({ cp: sum.cp + grant.currency.cp, sp: sum.sp + grant.currency.sp,
    ep: sum.ep + grant.currency.ep, gp: sum.gp + grant.currency.gp, pp: sum.pp + grant.currency.pp }), zeroCurrency());
}
const COIN_VALUE = { cp: 1, sp: 10, ep: 50, gp: 100, pp: 1000 } as const;
function sumWallet(grants: readonly { currency: CharacterCurrency }[], transactions: readonly { copperDelta: number }[]): CharacterCurrency {
  const granted = grants.reduce((sum, grant) => ({ cp: sum.cp + grant.currency.cp, sp: sum.sp + grant.currency.sp,
    ep: sum.ep + grant.currency.ep, gp: sum.gp + grant.currency.gp, pp: sum.pp + grant.currency.pp }), zeroCurrency());
  if (Object.values(granted).some((amount) => !Number.isSafeInteger(amount) || amount < 0)) throw new StartingEquipmentError('Concessões produzem saldo monetário inválido.', 'invalid-choice');
  return transactions.reduce((wallet, transaction) => adjustWallet(wallet, transaction.copperDelta), granted);
}
function validateWallet(character: CharacterRecord): void {
  const grants = character.currencyGrants ?? [];
  const transactions = character.currencyTransactions ?? [];
  const ids = new Set<string>();
  let wallet = grants.reduce((sum, grant) => ({ cp: sum.cp + grant.currency.cp, sp: sum.sp + grant.currency.sp,
    ep: sum.ep + grant.currency.ep, gp: sum.gp + grant.currency.gp, pp: sum.pp + grant.currency.pp }), zeroCurrency());
  for (const entry of transactions) {
    if (!entry || !validText(entry.id) || !Number.isSafeInteger(entry.copperDelta) || ids.has(entry.id)) {
      throw new StartingEquipmentError('Transação monetária inválida ou duplicada.', 'invalid-choice');
    }
    ids.add(entry.id); wallet = adjustWallet(wallet, entry.copperDelta);
  }
  const expected = sumWallet(grants, transactions);
  if (character.currency && !equalCurrency(character.currency, expected)
    || !character.currency && (grants.length > 0 || transactions.length > 0)) {
    throw new StartingEquipmentError('Carteira não corresponde às concessões e transações registradas.', 'invalid-choice');
  }
}
function adjustWallet(wallet: CharacterCurrency, delta: number): CharacterCurrency {
  if (!Number.isSafeInteger(delta)) throw new StartingEquipmentError('Transação monetária inválida.', 'invalid-choice');
  const next = { ...wallet };
  if (delta >= 0) {
    next.cp += delta;
    if (Object.values(next).some((amount) => !Number.isSafeInteger(amount) || amount < 0)) throw new StartingEquipmentError('Saldo monetário fora dos limites.', 'invalid-choice');
    return next;
  }
  let due = -delta;
  const fromCopper = Math.min(next.cp, due); next.cp -= fromCopper; due -= fromCopper;
  for (const coin of ['pp', 'gp', 'ep', 'sp'] as const) {
    if (due === 0) break;
    const count = Math.min(next[coin], Math.ceil(due / COIN_VALUE[coin]));
    next[coin] -= count;
    const value = count * COIN_VALUE[coin];
    const paid = Math.min(due, value);
    due -= paid;
    let change = value - paid;
    const lowerCoins = coin === 'pp' ? ['gp', 'ep', 'sp', 'cp'] as const : coin === 'gp' ? ['ep', 'sp', 'cp'] as const
      : coin === 'ep' ? ['sp', 'cp'] as const : ['cp'] as const;
    for (const lower of lowerCoins) { const added = Math.floor(change / COIN_VALUE[lower]); next[lower] += added; change %= COIN_VALUE[lower]; }
  }
  if (due > 0 || Object.values(next).some((amount) => !Number.isSafeInteger(amount) || amount < 0)) {
    throw new StartingEquipmentError('Saldo insuficiente para esta operação.', 'invalid-choice');
  }
  return next;
}
function equalCurrency(a: CharacterCurrency, b: CharacterCurrency): boolean { return (['cp','sp','ep','gp','pp'] as const).every((key) => a[key] === b[key]); }
function validateCurrencyGrant(grant: { source: { id: string; name: string }; currency: CharacterCurrency }): void {
  if (!grant || !validText(grant.source?.id) || !validText(grant.source?.name) || !grant.currency
    || !(['cp','sp','ep','gp','pp'] as const).every((key) => Number.isSafeInteger(grant.currency[key]) && grant.currency[key] >= 0)) {
    throw new StartingEquipmentError('Concessão de moeda inválida.', 'invalid-choice');
  }
}
function cloneChoices(value: Readonly<Record<string, CharacterCatalogReference>> | undefined): Record<string, CharacterCatalogReference> {
  return Object.fromEntries(Object.entries(value ?? {}).map(([key, ref]) => [key, { ...ref }]));
}
function isRecord(value: unknown): value is Record<string, any> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function validText(value: unknown): value is string { return typeof value === 'string' && !!value.trim(); }
