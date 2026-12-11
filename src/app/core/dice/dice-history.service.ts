import { Inject, Injectable, Optional } from '@angular/core';
import { DiceRollResult, DIE_SIDES } from '../../../engine/dice/dice-engine';
import { normalizeNickname } from '../profile/reserved-nickname';
import { LocalAccountService } from '../profile/local-account.service';
import { LocalStorageService } from '../storage/local-storage.service';

export interface DiceHistoryEntry {
  createdAt: string;
  result: DiceRollResult;
  context?: 'free' | 'check' | 'save' | 'attack';
  target?: number | null;
}

export const DICE_HISTORY_STORAGE_KEY = 'amandoka-magicka.dice-history';
export const MAX_DICE_HISTORY_ENTRIES = 100;

@Injectable({ providedIn: 'root' })
export class DiceHistoryService {
  constructor(private readonly storage: LocalStorageService, @Optional() @Inject(LocalAccountService) private readonly accounts: LocalAccountService | null = null) {}

  get history(): DiceHistoryEntry[] {
    const stored = this.storage.get<unknown>(this.storageKey());
    if (!Array.isArray(stored)) return [];
    return stored.filter(isHistoryEntry).slice(0, MAX_DICE_HISTORY_ENTRIES);
  }

  add(result: DiceRollResult, context: DiceHistoryEntry['context'] = 'free', target: number | null = null): DiceHistoryEntry[] {
    const next = [{ createdAt: new Date().toISOString(), result, context, target }, ...this.history]
      .slice(0, MAX_DICE_HISTORY_ENTRIES);
    this.storage.set(this.storageKey(), next);
    return next;
  }

  clear(): void {
    this.storage.remove(this.storageKey());
  }

  private storageKey(): string {
    const account = this.accounts?.account;
    return account ? `${DICE_HISTORY_STORAGE_KEY}.${encodeURIComponent(normalizeNickname(account.nickname))}.${encodeURIComponent(account.createdAt)}` : DICE_HISTORY_STORAGE_KEY;
  }
}

function isHistoryEntry(value: unknown): value is DiceHistoryEntry {
  if (!isRecord(value) || typeof value['createdAt'] !== 'string' || Number.isNaN(Date.parse(value['createdAt']))) return false;
  const result = value['result'];
  if (!isRecord(result)) return false;
  const sides = result['sides'];
  const count = result['count'];
  const modifier = result['modifier'];
  const mode = result['mode'];
  const rolls = result['rolls'];
  const kept = result['kept'];
  const validRollGroups = typeof count === 'number' && Array.isArray(rolls) && Array.isArray(kept)
    && (mode === 'normal'
      ? rolls.length === count && sameFaces(rolls, kept)
      : rolls.length === count * 2
        && kept.length === count
        && sameFaces(kept, selectKeptSet(rolls, count, mode)));
  const validContext = value['context'] === undefined || value['context'] === 'free' || value['context'] === 'check' || value['context'] === 'save' || value['context'] === 'attack';
  const validTarget = value['target'] === undefined || value['target'] === null || (typeof value['target'] === 'number' && Number.isSafeInteger(value['target']));
  return validContext && validTarget && typeof result['expression'] === 'string'
    && typeof count === 'number'
    && Number.isInteger(count)
    && count >= 1
    && count <= 100
    && typeof sides === 'number'
    && DIE_SIDES.includes(sides as typeof DIE_SIDES[number])
    && typeof modifier === 'number'
    && Number.isSafeInteger(modifier)
    && Math.abs(modifier) <= 1_000_000
    && (mode === 'normal' || mode === 'advantage' || mode === 'disadvantage')
    && Array.isArray(rolls)
    && rolls.every((face) => Number.isInteger(face) && face >= 1 && face <= sides)
    && Array.isArray(kept)
    && kept.every((face) => Number.isInteger(face) && face >= 1 && face <= sides)
    && validRollGroups
    && kept.every((face) => rolls.includes(face))
    && (result['naturalResult'] === null || result['naturalResult'] === 1 || result['naturalResult'] === 20)
    && Number.isSafeInteger(result['total'])
    && result['total'] === kept.reduce<number>((sum, face) => sum + face, modifier);
}

function selectKeptSet(rolls: number[], count: number, mode: unknown): number[] {
  const first = rolls.slice(0, count);
  const second = rolls.slice(count);
  const firstSum = first.reduce((sum, face) => sum + face, 0);
  const secondSum = second.reduce((sum, face) => sum + face, 0);
  const chooseFirst = mode === 'advantage' ? firstSum >= secondSum : firstSum <= secondSum;
  return chooseFirst ? first : second;
}

function sameFaces(left: number[], right: number[]): boolean {
  return left.length === right.length && left.every((face, index) => face === right[index]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
