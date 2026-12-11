import { DiceHistoryService, DICE_HISTORY_STORAGE_KEY } from './dice-history.service';
import { LocalStorageService } from '../storage/local-storage.service';
import { rollDiceExpression } from '../../../engine/dice/dice-engine';
import { LocalAccountService } from '../profile/local-account.service';

describe('DiceHistoryService', () => {
  let storage: LocalStorageService;
  let service: DiceHistoryService;

  beforeEach(() => {
    localStorage.clear();
    storage = new LocalStorageService();
    service = new DiceHistoryService(storage);
  });

  it('persists results and restores them through LocalStorageService', () => {
    const result = rollDiceExpression('2d6+3', 'normal', () => 0.5);
    service.add(result);
    expect(new DiceHistoryService(storage).history[0]?.result).toEqual(result);
  });

  it('preserves valid free-roll set selections in history', () => {
    const result = rollDiceExpression('2d6-2', 'disadvantage', () => 0.5);
    service.add(result);
    expect(service.history[0]?.result).toEqual(result);
  });

  it('keeps no more than 100 recent rolls and clears the history', () => {
    for (let index = 0; index < 105; index += 1) {
      service.add(rollDiceExpression('1d4', 'normal', () => index / 105));
    }
    expect(service.history).toHaveLength(100);
    service.clear();
    expect(service.history).toEqual([]);
  });

  it('ignores invalid persisted history entries', () => {
    storage.set(DICE_HISTORY_STORAGE_KEY, [{
      createdAt: new Date().toISOString(),
      result: {
        expression: '1d6', count: 1, sides: 6, modifier: 0, mode: 'normal',
        rolls: [2], kept: [2], naturalResult: null, total: 42,
      },
    }]);
    expect(service.history).toEqual([]);
  });

  it('isolates roll histories between local accounts while preserving each account on return', async () => {
    const accounts = new LocalAccountService(storage);
    await accounts.register('Morgana', 'a long test passphrase');
    const morganaHistory = new DiceHistoryService(storage, accounts);
    morganaHistory.add(rollDiceExpression('1d20+4', 'normal', () => 0.5), 'check');
    accounts.signOut();

    await accounts.register('Selene', 'another long passphrase');
    const seleneHistory = new DiceHistoryService(storage, accounts);
    expect(seleneHistory.history).toEqual([]);
    seleneHistory.add(rollDiceExpression('1d20+1', 'normal', () => 0.1), 'save');
    accounts.signOut();

    await accounts.login('Morgana', 'a long test passphrase');
    expect(new DiceHistoryService(storage, accounts).history).toHaveLength(1);
    expect(new DiceHistoryService(storage).history).toEqual([]);
  });
});
