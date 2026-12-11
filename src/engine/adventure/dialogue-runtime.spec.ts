import { ADVENTURE_BOARD_SCENES } from './board-scenes';
import { applyCondition, createConditionState } from '../rules/conditions';
import { createHitPointTrack } from '../rules/hit-points-armor';
import { AdventureRuntimeState, chooseRuntimeDialogueOption, closeRuntimeDialogue, createAdventureRuntimeState,
  startRuntimeDialogue, validateAdventureRuntimeState } from './runtime';

const origin = { id: 'test.dialogue', name: 'Teste de diálogo' };
const runtime = (sceneId = 'scene.moonlit-grove', position = { column: 6.5, row: 4.5 }) => {
  const scene = structuredClone(ADVENTURE_BOARD_SCENES.find((item) => item.id === sceneId)!);
  scene.entities.find((entity) => entity.id === 'player')!.position = position;
  return createAdventureRuntimeState('adventure.dialogue-test', scene,
    [{ id: 'player', conditions: createConditionState('player'), hitPoints: createHitPointTrack('fighter', 0) }]);
};

describe('F14-A runtime dialogue commands', () => {
  it('requires a nearby, visible NPC and rejects creatures or distant characters', () => {
    const initial = runtime('scene.moonlit-grove', { column: 2.5, row: 2.5 });
    expect(() => startRuntimeDialogue(initial, 'player', 'grove-guide', 'far')).toThrow('Aproxime-se');
    expect(() => startRuntimeDialogue(initial, 'player', 'goblin-minion', 'creature')).toThrow('diálogo disponível');
    expect(initial.events).toHaveLength(0);
    expect(JSON.stringify(initial)).not.toContain('grove.heard-whispers');
  });

  it('records a multi-node conversation and its consequences once in the runtime event ledger', () => {
    const initial = runtime();
    const started = startRuntimeDialogue(initial, 'player', 'grove-guide', 'guide.open');
    expect(startRuntimeDialogue(started.state, 'player', 'grove-guide', 'guide.open').replayed).toBe(true);
    const first = chooseRuntimeDialogueOption(started.state, 'player', 'grove-guide', 'ask-whispers', 'guide.whispers');
    expect(first.state.dialogue.activeNpcId).toBe('grove-guide');
    expect(first.state.dialogue.flags).toContain('grove.heard-whispers');
    expect(first.result.nextNodeId).toBe('whispers');
    expect(chooseRuntimeDialogueOption(first.state, 'player', 'grove-guide', 'ask-why', 'guide.warning').result.completed).toBe(true);
    const selected = chooseRuntimeDialogueOption(first.state, 'player', 'grove-guide', 'ask-whispers', 'guide.whispers');
    expect(selected.replayed).toBe(true);
    expect(selected.state.events.filter((event) => event.kind === 'dialogue-choice')).toHaveLength(1);
    const json = JSON.parse(JSON.stringify(selected.state)) as AdventureRuntimeState;
    expect(() => validateAdventureRuntimeState(json)).not.toThrow();
  });

  it('preserves a paused graph and makes the crypt branch available after the guide trust consequence', () => {
    let state = runtime();
    state = startRuntimeDialogue(state, 'player', 'grove-guide', 'open').state;
    state = chooseRuntimeDialogueOption(state, 'player', 'grove-guide', 'offer-help', 'trust').state;
    const paused = closeRuntimeDialogue(state, 'player', 'pause');
    expect(closeRuntimeDialogue(paused.state, 'player', 'pause').replayed).toBe(true);
    state = paused.state;
    expect(state.dialogue.activeNpcId).toBeNull();
    state = startRuntimeDialogue(state, 'player', 'grove-guide', 'resume').state;
    expect(state.dialogue.conversations['grove-guide'].nodeId).toBe('trust');
    state = chooseRuntimeDialogueOption(state, 'player', 'grove-guide', 'accept-watch', 'accept').state;
    const crypt = runtime('scene.sunken-crypt', { column: 6.5, row: 3.5 });
    state = { ...crypt, dialogue: state.dialogue };
    state = startRuntimeDialogue(state, 'player', 'crypt-warden', 'crypt.open').state;
    const passage = chooseRuntimeDialogueOption(state, 'player', 'crypt-warden', 'appeal-to-guide', 'crypt.trust');
    expect(passage.result).toMatchObject({ consequenceFlag: 'crypt.trusted-by-warden', completed: true });
    expect(passage.state.dialogue.flags).toContain('crypt.trusted-by-warden');
    expect(() => validateAdventureRuntimeState(JSON.parse(JSON.stringify(passage.state)))).not.toThrow();
  });

  it('leaves unavailable choices untouched and blocks talking while incapacitated', () => {
    const initial = runtime('scene.sunken-crypt', { column: 6.5, row: 3.5 });
    const opened = startRuntimeDialogue(initial, 'player', 'crypt-warden', 'crypt.open');
    const eventsBefore = opened.state.events.length;
    expect(() => chooseRuntimeDialogueOption(opened.state, 'player', 'crypt-warden', 'appeal-to-guide', 'invalid')).toThrow('indisponível');
    expect(opened.state.events).toHaveLength(eventsBefore);
    expect(opened.state.dialogue.conversations['crypt-warden'].completed).toBe(false);

    const incapacitated = { ...initial, actors: { ...initial.actors,
      player: { ...initial.actors['player'], conditions: applyCondition(initial.actors['player'].conditions,
        { id: 'stun', condition: 'stunned', source: origin, duration: { kind: 'indefinite' } }) } } };
    expect(() => startRuntimeDialogue(incapacitated, 'player', 'crypt-warden', 'stunned')).toThrow('Incapacitado');
  });
});
