import { applyCondition, createConditionState } from '../rules/conditions';
import { ADVENTURE_BOARD_SCENES } from './board-scenes';
import { HOLLOW_BELL_ADVENTURE } from './adventure-content';
import { createAdventureExplorationState } from './exploration';
import { createAdventureRuntimeState } from './runtime';
import { AdventureCampaignSaveV1, campaignIdForCharacter, validateAdventureCampaignSave } from './campaign-save';

describe('adventure campaign save', () => {
  const characterId = 'character-1';
  const scene = ADVENTURE_BOARD_SCENES[0];
  const runtime = createAdventureRuntimeState(`adventure:${characterId}`, scene,
    [{ id: 'player', conditions: createConditionState('player') }]);
  const save: AdventureCampaignSaveV1 = {
    schemaVersion: 1, campaignId: campaignIdForCharacter(characterId), adventureId: HOLLOW_BELL_ADVENTURE.id,
    characterId, characterUpdatedAt: '2026-12-10T12:00:00.000Z', savedAt: '2026-12-10T12:01:00.000Z',
    currentSceneId: scene.id, selectedCreatureId: 'monsters.skeleton',
    runtimeByScene: { [scene.id]: runtime }, explorationByScene: { [scene.id]: createAdventureExplorationState(scene) },
    selectedHypotheses: { identity: '', motive: '', location: '' },
  };

  it('round-trips the complete adventure state as JSON and validates account-bound identity', () => {
    const restored = JSON.parse(JSON.stringify(save));
    expect(validateAdventureCampaignSave(restored, characterId, ADVENTURE_BOARD_SCENES)).toBe(true);
    expect(validateAdventureCampaignSave(restored, 'other-character', ADVENTURE_BOARD_SCENES)).toBe(false);
  });

  it('preserves concentration and a time-limited effect through a saved runtime snapshot', () => {
    const activeRuntime = structuredClone(runtime);
    activeRuntime.actors['player'].conditions = applyCondition(activeRuntime.actors['player'].conditions, {
      id: 'effect:temporary-prone', condition: 'prone',
      source: { id: 'test:temporary-effect', name: 'Efeito temporário' }, duration: { kind: 'time', expiresAt: 42 },
    });
    activeRuntime.actors['player'].concentration = {
      spellId: 'spells.hunters-mark', source: { id: 'spell:hunters-mark', name: "Hunter's Mark" },
      targetId: 'skeleton', expiresAtMinute: 42,
    };
    const snapshot = { ...save, runtimeByScene: { [scene.id]: activeRuntime } };
    const restored = JSON.parse(JSON.stringify(snapshot));

    expect(validateAdventureCampaignSave(restored, characterId, ADVENTURE_BOARD_SCENES)).toBe(true);
    expect(restored.runtimeByScene[scene.id].actors.player.concentration).toMatchObject({
      spellId: 'spells.hunters-mark', targetId: 'skeleton', expiresAtMinute: 42,
    });
    expect(restored.runtimeByScene[scene.id].actors.player.conditions.applications[0].duration).toEqual({ kind: 'time', expiresAt: 42 });
  });

  it('rejects unknown scene/runtime references, incompatible schemas, and unsupported creatures', () => {
    expect(validateAdventureCampaignSave({ ...save, schemaVersion: 2 }, characterId, ADVENTURE_BOARD_SCENES)).toBe(false);
    expect(validateAdventureCampaignSave({ ...save, currentSceneId: 'scene.missing' }, characterId, ADVENTURE_BOARD_SCENES)).toBe(false);
    expect(validateAdventureCampaignSave({ ...save, selectedCreatureId: 'monsters.unimplemented' }, characterId, ADVENTURE_BOARD_SCENES)).toBe(false);
    expect(validateAdventureCampaignSave({ ...save, runtimeByScene: { 'scene.missing': runtime } }, characterId, ADVENTURE_BOARD_SCENES)).toBe(false);
  });

  it('rejects a save when the current scene definition has changed', () => {
    const changed = ADVENTURE_BOARD_SCENES.map((item) => item.id === scene.id
      ? { ...item, obstacles: [...item.obstacles, { column: 0, row: 0 }] } : item);
    expect(validateAdventureCampaignSave(save, characterId, changed)).toBe(false);
  });
});
