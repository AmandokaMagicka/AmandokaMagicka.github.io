import { CatalogRecord } from '../catalog/catalog-types';
import { CharacterCatalogIndex, CharacterCatalogReference, CharacterCurrency, CharacterInventoryItem, CharacterRecord } from './character';
import { clearCharacterEquipmentSlot, setCharacterEquipmentSlot, StartingEquipmentError } from './starting-equipment';

export type CharacterEquipmentSlot = 'armor' | 'shield' | 'mainHand' | 'offHand';
const COIN_VALUES: Record<keyof CharacterCurrency, number> = { cp: 1, sp: 10, ep: 50, gp: 100, pp: 1000 };
const EQUIPMENT_CATEGORIES = ['equipment', 'weapons', 'armor', 'shields', 'tools'] as const;

/** Adds a catalog item once per event. A repeated reward/purchase ID is a no-op. */
export function acquireCharacterItem(character: CharacterRecord, index: CharacterCatalogIndex, item: CharacterCatalogReference,
  quantity: number, eventId: string): CharacterRecord {
  assertEvent(eventId);
  assertQuantity(quantity);
  const record = findCatalogItem(index, item);
  if (!record) throw new StartingEquipmentError('Item ausente do catálogo.', 'missing-reference');
  if ((character.inventoryEventIds ?? []).includes(eventId)) return character;
  const inventory: CharacterInventoryItem[] = character.inventory.map((entry) => ({ ...entry,
    ...(entry.equippedSlots ? { equippedSlots: [...entry.equippedSlots] } : {}) }));
  const existingIndex = inventory.findIndex((entry) => entry.item.id === record.id && entry.item.category === record.category
    && entry.source === undefined && entry.notes === undefined);
  if (existingIndex >= 0) {
    const combined = inventory[existingIndex].quantity + quantity;
    if (!Number.isSafeInteger(combined) || combined > 1_000_000) throw new StartingEquipmentError('Quantidade total do item fora dos limites.', 'invalid-choice');
    inventory[existingIndex] = { ...inventory[existingIndex], quantity: combined };
  } else inventory.push({ item: { id: record.id, category: record.category as CharacterCatalogReference['category'] }, quantity });
  return { ...character, inventory,
    inventoryEventIds: [...(character.inventoryEventIds ?? []), eventId] };
}

/** Removes/consumes units from a row, preserving equipped units and keeping slots in sync. */
export function removeCharacterItem(character: CharacterRecord, rowIndex: number, quantity: number): CharacterRecord {
  assertQuantity(quantity);
  const row = character.inventory[rowIndex];
  if (!row || !Number.isSafeInteger(rowIndex) || rowIndex < 0) throw new StartingEquipmentError('Item de inventário inexistente.', 'invalid-choice');
  const equippedCount = row.equippedSlots?.length ?? 0;
  if (quantity > row.quantity - equippedCount) throw new StartingEquipmentError('Não é possível consumir ou remover unidades equipadas ou inexistentes.', 'invalid-loadout');
  const inventory = character.inventory.map((entry, index) => index !== rowIndex ? entry : { ...entry, quantity: entry.quantity - quantity });
  const equipment = { ...character.equipment };
  for (const slot of ['armor', 'shield', 'mainHand', 'offHand'] as const) {
    if (row.equippedSlots?.includes(slot) && equipment[slot]?.id === row.item.id) delete equipment[slot];
  }
  return { ...character, inventory: inventory.filter((entry) => entry.quantity > 0), equipment };
}

/** Applies an idempotent currency gain/loss. Amounts are copper pieces and can never overdraw the wallet. */
export function transactCharacterCurrency(character: CharacterRecord, copperDelta: number, eventId: string): CharacterRecord {
  assertEvent(eventId);
  if (!Number.isSafeInteger(copperDelta) || copperDelta === 0) throw new StartingEquipmentError('Informe uma alteração monetária inteira diferente de zero.', 'invalid-choice');
  if ((character.currencyTransactions ?? []).some((entry) => entry.id === eventId)) return character;
  const currentCurrency = character.currency ?? { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
  const openingGrant = (character.currencyGrants?.length ?? 0) === 0 && (character.currencyTransactions?.length ?? 0) === 0
    && Object.values(currentCurrency).some((amount) => amount > 0)
    ? [{ source: { id: 'wallet:opening-balance', name: 'Saldo inicial da carteira' }, currency: { ...currentCurrency } }]
    : [];
  const currencyGrants = [...(character.currencyGrants ?? []), ...openingGrant];
  const currency = adjustCurrency(currentCurrency, copperDelta);
  const transactions = [...(character.currencyTransactions ?? []), { id: eventId, copperDelta }];
  return { ...character, currencyGrants, currencyTransactions: transactions, currency };
}

/** Purchases use the audited catalog price and debit the wallet atomically with item acquisition. */
export function purchaseCharacterItem(character: CharacterRecord, index: CharacterCatalogIndex, item: CharacterCatalogReference,
  quantity: number, eventId: string): CharacterRecord {
  assertQuantity(quantity);
  assertEvent(eventId);
  if ((character.inventoryEventIds ?? []).includes(eventId) || (character.currencyTransactions ?? []).some((entry) => entry.id === eventId)) return character;
  const record = findCatalogItem(index, item);
  if (!record) throw new StartingEquipmentError('Item ausente do catálogo.', 'missing-reference');
  const unitPrice = catalogPriceCopper(record);
  if (unitPrice === null) throw new StartingEquipmentError('Preço deste item não foi auditado.', 'invalid-choice');
  const cost = unitPrice * quantity;
  if (!Number.isSafeInteger(cost)) throw new StartingEquipmentError('Custo fora dos limites válidos.', 'invalid-choice');
  const acquired = acquireCharacterItem(character, index, item, quantity, eventId);
  return cost === 0 ? acquired : transactCharacterCurrency(acquired, -cost, eventId);
}

export function equipCharacterItem(character: CharacterRecord, index: CharacterCatalogIndex, rowIndex: number, slot: CharacterEquipmentSlot): CharacterRecord {
  return setCharacterEquipmentSlot(character, index, rowIndex, slot);
}
export function unequipCharacterItem(character: CharacterRecord, slot: CharacterEquipmentSlot): CharacterRecord {
  return clearCharacterEquipmentSlot(character, slot);
}

export function inventoryCatalogItems(index: CharacterCatalogIndex): Array<{ item: CharacterCatalogReference; name: string; priceCopper: number }> {
  return EQUIPMENT_CATEGORIES.flatMap((category) => index.catalogs.get(category)?.records ?? [])
    .map((record) => ({ item: { id: record.id, category: record.category as CharacterCatalogReference['category'] },
      name: record.name, priceCopper: catalogPriceCopper(record) ?? -1 }))
    .filter((item) => item.priceCopper >= 0)
    .sort((left, right) => left.name.localeCompare(right.name));
}

export function formatCharacterCurrency(currency: CharacterCurrency): string {
  return (['pp', 'gp', 'ep', 'sp', 'cp'] as const).filter((coin) => currency[coin] > 0).map((coin) => `${currency[coin]} ${coin.toUpperCase()}`).join(' · ') || '0 CP';
}

function findCatalogItem(index: CharacterCatalogIndex, item: CharacterCatalogReference): CatalogRecord | undefined {
  if (!EQUIPMENT_CATEGORIES.includes(item?.category as typeof EQUIPMENT_CATEGORIES[number])) return undefined;
  return index.catalogs.get(item.category)?.records.find((record) => record.id === item.id);
}
function catalogPriceCopper(record: CatalogRecord): number | null {
  const value = record.mechanics['costCopper'];
  if (Number.isSafeInteger(value) && (value as number) >= 0) return value as number;
  const cost = record.mechanics['cost'];
  if (typeof cost !== 'number' && (typeof cost !== 'string' || !cost.trim())) return null;
  const parsed = Number(cost);
  return Number.isFinite(parsed) && parsed >= 0 && Number.isSafeInteger(Math.round(parsed * 100)) ? Math.round(parsed * 100) : null;
}
function assertQuantity(value: number): void {
  if (!Number.isSafeInteger(value) || value < 1 || value > 1_000_000) throw new StartingEquipmentError('Quantidade deve ser um inteiro entre 1 e 1.000.000.', 'invalid-choice');
}
function assertEvent(value: string): void {
  if (typeof value !== 'string' || !value.trim() || value.length > 160) throw new StartingEquipmentError('Identificador da operação inválido.', 'invalid-choice');
}
function adjustCurrency(wallet: CharacterCurrency, delta: number): CharacterCurrency {
  const next = { ...wallet };
  if (delta > 0) { next.cp += delta; return next; }
  let due = -delta;
  const fromCopper = Math.min(next.cp, due); next.cp -= fromCopper; due -= fromCopper;
  for (const coin of ['pp', 'gp', 'ep', 'sp'] as const) {
    if (!due) break;
    const count = Math.min(next[coin], Math.ceil(due / COIN_VALUES[coin]));
    next[coin] -= count;
    const value = count * COIN_VALUES[coin];
    const paid = Math.min(due, value);
    due -= paid;
    let change = value - paid;
    const lower = coin === 'pp' ? ['gp', 'ep', 'sp', 'cp'] as const : coin === 'gp' ? ['ep', 'sp', 'cp'] as const
      : coin === 'ep' ? ['sp', 'cp'] as const : ['cp'] as const;
    for (const denomination of lower) { const added = Math.floor(change / COIN_VALUES[denomination]); next[denomination] += added; change %= COIN_VALUES[denomination]; }
  }
  if (due > 0) throw new StartingEquipmentError('Saldo insuficiente para esta operação.', 'invalid-choice');
  return next;
}
