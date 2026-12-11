import { TestBed } from '@angular/core/testing';
import { createConditionState } from '../../../engine/rules/conditions';
import { ADVENTURE_BOARD_SCENES } from '../../../engine/adventure/board-scenes';
import { HOLLOW_BELL_ADVENTURE } from '../../../engine/adventure/adventure-content';
import { campaignIdForCharacter } from '../../../engine/adventure/campaign-save';
import { createAdventureExplorationState } from '../../../engine/adventure/exploration';
import { createAdventureRuntimeState } from '../../../engine/adventure/runtime';
import { LocalAccountService } from '../profile/local-account.service';
import { LocalStorageService } from '../storage/local-storage.service';
import { AdventureCampaignStorageError, AdventureCampaignStorageService } from './adventure-campaign-storage.service';

describe('AdventureCampaignStorageService', () => {
  let service: AdventureCampaignStorageService;
  let account = { nickname: 'Ada', createdAt: '2026-12-10T10:00:00.000Z' };
  const characterId = 'character-1';
  const scene = ADVENTURE_BOARD_SCENES[0];

  beforeEach(() => {
    localStorage.clear();
    account = { nickname: 'Ada', createdAt: '2026-12-10T10:00:00.000Z' };
    TestBed.configureTestingModule({ providers: [LocalStorageService,
      { provide: LocalAccountService, useValue: { get account() { return account; } } },
      AdventureCampaignStorageService,
    ] });
    service = TestBed.inject(AdventureCampaignStorageService);
  });
  afterEach(() => TestBed.resetTestingModule());

  function makeSave() {
    const runtime = createAdventureRuntimeState(`adventure:${characterId}`, scene,
      [{ id: 'player', conditions: createConditionState('player') }]);
    return {
      schemaVersion: 1 as const, campaignId: campaignIdForCharacter(characterId), adventureId: HOLLOW_BELL_ADVENTURE.id,
      characterId, characterUpdatedAt: '2026-12-10T12:00:00.000Z', savedAt: '2026-12-10T12:01:00.000Z',
      currentSceneId: scene.id, selectedCreatureId: 'monsters.skeleton', runtimeByScene: { [scene.id]: runtime },
      explorationByScene: { [scene.id]: createAdventureExplorationState(scene) },
      selectedHypotheses: { identity: '', motive: '', location: '' },
    };
  }

  it('saves and restores a validated snapshot only within its owning local account', () => {
    const scope = service.activeScope()!;
    service.save(scope, makeSave(), ADVENTURE_BOARD_SCENES);
    expect(service.load(characterId, HOLLOW_BELL_ADVENTURE.id, ADVENTURE_BOARD_SCENES).status).toBe('valid');
    account = { nickname: 'Bea', createdAt: '2026-12-10T10:00:00.000Z' };
    expect(service.load(characterId, HOLLOW_BELL_ADVENTURE.id, ADVENTURE_BOARD_SCENES)).toEqual({ status: 'missing' });
    expect(() => service.save(scope, makeSave(), ADVENTURE_BOARD_SCENES)).toThrowError(AdventureCampaignStorageError);
  });

  it('preserves malformed or future saves and refuses to overwrite them', () => {
    const key = service.keyForActiveAccount(characterId, HOLLOW_BELL_ADVENTURE.id);
    localStorage.setItem(key, '{broken');
    expect(service.load(characterId, HOLLOW_BELL_ADVENTURE.id, ADVENTURE_BOARD_SCENES).status).toBe('invalid');
    expect(localStorage.getItem(key)).toBe('{broken');
    expect(() => service.save(service.activeScope()!, makeSave(), ADVENTURE_BOARD_SCENES)).toThrowError(/não será sobrescrito/);
  });

  it('refuses a checkpoint if the signed-in account changes after the session was opened', () => {
    const scope = service.activeScope()!;
    account = { nickname: 'Bea', createdAt: '2026-12-10T10:00:00.000Z' };
    expect(() => service.save(scope, makeSave(), ADVENTURE_BOARD_SCENES)).toThrowError(/conta ativa mudou/);
  });
});
