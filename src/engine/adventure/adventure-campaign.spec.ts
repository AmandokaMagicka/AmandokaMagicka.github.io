import { ADVENTURE_BOARD_SCENES } from './board-scenes';
import { applyAdventureCampaignSignal, createAdventureCampaignState, validateAdventureCampaignState } from './adventure-campaign';
import { HOLLOW_BELL_ADVENTURE } from './adventure-content';
import { inspectAdventureContent } from './adventure-validation';

describe('F16-A aventura O Eco Sem Nome', () => {
  it('has versioned chapters, objectives and supported scene references', () => {
    expect(inspectAdventureContent()).toEqual([]);
    expect(HOLLOW_BELL_ADVENTURE.chapters.every((chapter) => ADVENTURE_BOARD_SCENES.some((scene) => scene.id === chapter.sceneId))).toBe(true);
    expect(new Set(HOLLOW_BELL_ADVENTURE.objectives.map((objective) => objective.id)).size).toBe(HOLLOW_BELL_ADVENTURE.objectives.length);
    expect(HOLLOW_BELL_ADVENTURE.supportedClimaxCreatureId).toBe('monsters.skeleton');
    expect(HOLLOW_BELL_ADVENTURE.chapters.map((chapter) => chapter.id)).toEqual(['arrival', 'investigation', 'climax']);
  });

  it('rejects authored links to unsupported spells, creatures, or missing dialogue', () => {
    const invalid = { ...HOLLOW_BELL_ADVENTURE, dialogueIds: ['dialogue.unknown'],
      supportedMagicIds: ['spells.meteor-swarm'], supportedClimaxCreatureId: 'monsters.unknown' };
    expect(inspectAdventureContent(invalid)).toEqual(expect.arrayContaining([
      'Aventura referencia conversa inexistente ou duplicada.', 'Aventura libera magia fora da lista executável.',
      'A criatura do clímax não tem perfil executável.',
    ]));
  });

  it('carries a wrong theory forward, completes a full success and round-trips as JSON', () => {
    let state = createAdventureCampaignState();
    state = applyAdventureCampaignSignal(state, { id: 'scene:grove', signal: 'scene-grove' });
    state = applyAdventureCampaignSignal(state, { id: 'dialogue:guide', signal: 'dialogue' });
    state = applyAdventureCampaignSignal(state, { id: 'deduction:wrong', signal: 'deduction-wrong' });
    expect(state.wrongDeductionCount).toBe(1);
    state = applyAdventureCampaignSignal(state, { id: 'clue:bell', signal: 'clue' });
    state = applyAdventureCampaignSignal(state, { id: 'scene:crypt', signal: 'scene-crypt' });
    state = applyAdventureCampaignSignal(state, { id: 'deduction:right', signal: 'deduction-correct' });
    state = applyAdventureCampaignSignal(state, { id: 'reward:mission', signal: 'reward' });
    state = applyAdventureCampaignSignal(state, { id: 'combat-victory:crypt:skeleton', signal: 'combat-victory' });
    expect(state).toMatchObject({ status: 'success', ending: 'success', wrongDeductionCount: 1 });
    expect(state.completedObjectiveIds).toEqual(expect.arrayContaining(HOLLOW_BELL_ADVENTURE.objectives.map((objective) => objective.id)));
    expect(applyAdventureCampaignSignal(state, { id: 'combat-victory:crypt:skeleton', signal: 'combat-victory' })).toEqual(state);
    expect(() => validateAdventureCampaignState(JSON.parse(JSON.stringify(state)))).not.toThrow();
  });

  it('ends in a readable failure on defeat or retreat without awarding completion', () => {
    for (const [signal, id] of [['combat-defeat', 'defeat'], ['combat-fled', 'fled']] as const) {
      const state = applyAdventureCampaignSignal(createAdventureCampaignState(), { id, signal });
      expect(state).toMatchObject({ status: 'failure', ending: 'failure' });
      expect(state.completedObjectiveIds).not.toContain('resolve-adventure');
      expect(applyAdventureCampaignSignal(state, { id: 'late-victory', signal: 'combat-victory' })).toEqual(state);
    }
  });

  it('does not let a combat victory before the deduction skip investigation', () => {
    let state = applyAdventureCampaignSignal(createAdventureCampaignState(), { id: 'combat-victory:early', signal: 'combat-victory' });
    expect(state.status).toBe('active');
    state = applyAdventureCampaignSignal(state, { id: 'deduction:right', signal: 'deduction-correct' });
    expect(state.status).toBe('success');
  });
});
