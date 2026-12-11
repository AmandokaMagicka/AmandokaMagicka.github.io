import { createAbilityScoreSet } from '../rules/abilities';
import { createConditionState } from '../rules/conditions';
import { createHitPointTrack } from '../rules/hit-points-armor';
import { resolveBoardObjectAction, createAdventureExplorationState } from './exploration';
import { ADVENTURE_BOARD_SCENES } from './board-scenes';
import { chooseRuntimeDialogueOption, createAdventureRuntimeState, recordRuntimeExplorationEvidence,
  resolveRuntimeInvestigationCheck, resolveRuntimeInvestigationDeduction, startRuntimeDialogue, validateAdventureRuntimeState } from './runtime';
import { InvestigationHypotheses } from './investigation';

const scores = createAbilityScoreSet({ strength: 10, dexterity: 10, constitution: 10, intelligence: 10, wisdom: 10, charisma: 10 });
const makeRuntime = (sceneId: string, playerPosition: { column: number; row: number }) => {
  const scene = structuredClone(ADVENTURE_BOARD_SCENES.find((item) => item.id === sceneId)!);
  scene.entities.find((entity) => entity.id === 'player')!.position = playerPosition;
  return createAdventureRuntimeState('adventure.investigation-test', scene,
    [{ id: 'player', conditions: createConditionState('player'), hitPoints: createHitPointTrack('fighter', 0) }]);
};
const dialogueChoice = (state: ReturnType<typeof makeRuntime>, npc: string, choice: string, command: string) => {
  const opened = startRuntimeDialogue(state, 'player', npc, `${command}.open`);
  return chooseRuntimeDialogueOption(opened.state, 'player', npc, choice, command);
};

describe('F14-B runtime investigation', () => {
  it('joins dialogue evidence across scenes and resolves the paranormal mystery from serialized progress', () => {
    let state = makeRuntime('scene.moonlit-grove', { column: 6.5, row: 4.5 });
    const whisper = dialogueChoice(state, 'grove-guide', 'ask-whispers', 'guide.whispers');
    state = whisper.state;
    expect(whisper.result.clueIds).toContain('bell-below-roots');
    state = chooseRuntimeDialogueOption(state, 'player', 'grove-guide', 'ask-why', 'guide.warning').state;
    expect(state.investigation.clueIds).toContain('witness-without-shadow');

    const cryptScene = ADVENTURE_BOARD_SCENES.find((item) => item.id === 'scene.sunken-crypt')!;
    const switched = makeRuntime(cryptScene.id, { column: 6.5, row: 3.5 });
    state = { ...switched, dialogue: state.dialogue, investigation: state.investigation };
    state = dialogueChoice(state, 'crypt-warden', 'ask-silence', 'warden.silence').state;
    expect(state.investigation.clueIds).toContain('names-kept-in-silence');
    const restored = JSON.parse(JSON.stringify(state));
    expect(() => validateAdventureRuntimeState(restored)).not.toThrow();

    const wrong: InvestigationHypotheses = { identity: 'grove-guide', motive: 'revenge', location: 'grove-gate' };
    const falseTheory = resolveRuntimeInvestigationDeduction(restored, 'player', wrong, 'deduction.false');
    expect(falseTheory.result).toMatchObject({ correct: false, resolved: false, consequence: 'echo-alerted' });
    const correct: InvestigationHypotheses = { identity: 'nameless-echo', motive: 'reclaim-name', location: 'crypt-sarcophagus' };
    const conclusion = resolveRuntimeInvestigationDeduction(falseTheory.state, 'player', correct, 'deduction.true');
    expect(conclusion.result).toMatchObject({ correct: true, resolved: true, consequence: 'echo-dispersed' });
    expect(conclusion.state.events.filter((event) => event.kind === 'investigation-deduction')).toHaveLength(2);
    expect(() => validateAdventureRuntimeState(JSON.parse(JSON.stringify(conclusion.state)))).not.toThrow();
  });

  it('uses the shared skill-check engine, records failure, and allows a fresh retry without losing access', () => {
    const state = makeRuntime('scene.moonlit-grove', { column: 6.5, row: 4.5 });
    const failed = resolveRuntimeInvestigationCheck(state, 'player', 'grove-guide', scores, 2, [], 'check.failed', () => 0);
    expect(failed.result.passed).toBe(false);
    expect(failed.result.clueIds).toEqual([]);
    expect(resolveRuntimeInvestigationCheck(failed.state, 'player', 'grove-guide', scores, 2, [], 'check.failed', () => .99).replayed).toBe(true);
    const passed = resolveRuntimeInvestigationCheck(failed.state, 'player', 'grove-guide', scores, 2, [], 'check.retry', () => .99);
    expect(passed.result.passed).toBe(true);
    expect(passed.result.clueIds).toContain('witness-without-shadow');
    expect(passed.state.investigation.clueIds).toHaveLength(1);
  });

  it('accepts evidence only from a successful, validated exploration event and rejects a forged event', () => {
    const state = makeRuntime('scene.sunken-crypt', { column: 7.5, row: 7.5 });
    const scene = state.scene;
    const exploration = createAdventureExplorationState(scene);
    const interaction = resolveBoardObjectAction(scene, exploration, 'player', 'crypt-sarcophagus', 'open', 'sarcophagus.open',
      { scores, proficiencyBonus: 2, proficiencyGrants: [] }, () => .99);
    expect(interaction.event.success).toBe(true);
    const recorded = recordRuntimeExplorationEvidence(state, scene, interaction.state, interaction.event, 'evidence.sarcophagus');
    expect(recorded.result.clueIds).toContain('name-erased-at-vigil');
    expect(recorded.state.investigation.evidence[0].source.type).toBe('exploration');
    expect(recordRuntimeExplorationEvidence(recorded.state, scene, interaction.state, interaction.event,
      'evidence.sarcophagus').replayed).toBe(true);
    expect(() => recordRuntimeExplorationEvidence(state, scene, interaction.state,
      { ...interaction.event, success: false, outcomeApplied: false }, 'evidence.forged')).toThrow('não pode revelar');
  });

  it('rejects deductions whose options have not been unlocked by discovered clues', () => {
    const state = makeRuntime('scene.moonlit-grove', { column: 6.5, row: 4.5 });
    expect(() => resolveRuntimeInvestigationDeduction(state, 'player',
      { identity: 'nameless-echo', motive: 'reclaim-name', location: 'crypt-sarcophagus' }, 'premature')).toThrow('Reúna evidências');
    expect(state.investigation.clueIds).toEqual([]);
    expect(state.events).toHaveLength(0);
  });
});
