import { createAbilityScoreSet } from '../rules/abilities';
import { createConditionState } from '../rules/conditions';
import { ADVENTURE_BOARD_SCENES } from './board-scenes';
import { AdventureInteractionActor, AdventureInteractionError, createAdventureExplorationState,
  isBoardObjectAccessible, measureBoardObjectReach, resolveBoardObjectAction } from './exploration';

const grove = () => structuredClone(ADVENTURE_BOARD_SCENES[0]);
const actorFor = (id = 'player'): AdventureInteractionActor => ({
  scores: createAbilityScoreSet({ strength: 10, dexterity: 10, constitution: 10, intelligence: 10, wisdom: 10, charisma: 10 }),
  proficiencyBonus: 2, proficiencyGrants: [], conditionState: createConditionState(id),
});
const fixedFaces = (...faces: number[]) => {
  const pending = [...faces];
  return () => (pending.shift()! - 0.5) / 20;
};

describe('adventure exploration and object interactions', () => {
  it('starts visible elements discovered and concealed elements unknown in serializable scene state', () => {
    const scene = grove();
    const state = createAdventureExplorationState(scene);
    expect(state.objects['moon-altar']).toMatchObject({ discovery: 'unknown', investigated: false, open: false, activated: false });
    expect(state.objects['grove-gate'].discovery).toBe('discovered');
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });

  it('measures interaction distance from the creature footprint and requires configured proximity', () => {
    const scene = grove();
    const player = scene.entities.find((entity) => entity.id === 'player')!;
    const altar = scene.objects.find((object) => object.id === 'moon-altar')!;
    expect(measureBoardObjectReach(scene, player, altar)).toEqual({ distanceFeet: 15, adjacent: false });
    expect(() => resolveBoardObjectAction(scene, createAdventureExplorationState(scene), 'player', altar.id, 'investigate',
      'too-far', actorFor(), fixedFaces(20))).toThrowError(AdventureInteractionError);
  });

  it('requires a clear accessible route within the interaction range', () => {
    const scene = grove();
    scene.terrain = scene.terrain.filter((tile) => tile.column !== 3);
    scene.terrain.push(...Array.from({ length: scene.rows }, (_, row) => ({ column: 3, row, kind: 'wall' as const })));
    scene.obstacles.push(...Array.from({ length: scene.rows }, (_, row) => ({ column: 3, row })));
    const player = scene.entities.find((entity) => entity.id === 'player')!;
    const altar = scene.objects.find((object) => object.id === 'moon-altar')!;
    expect(isBoardObjectAccessible(scene, player, altar, 30)).toBe(false);
    expect(() => resolveBoardObjectAction(scene, createAdventureExplorationState(scene), 'player', altar.id, 'perceive',
      'blocked-search', actorFor(), fixedFaces(20))).toThrowError(/fora de alcance/i);
  });

  it('uses the F03 perception test to discover a hidden object and records a failed check without revealing it', () => {
    const scene = grove();
    const failed = resolveBoardObjectAction(scene, createAdventureExplorationState(scene), 'player', 'moon-altar', 'perceive',
      'failed-search', actorFor(), fixedFaces(1));
    expect(failed.event).toMatchObject({ success: false, outcomeApplied: false, check: { skill: 'perception', success: false } });
    expect(failed.state.objects['moon-altar'].discovery).toBe('unknown');

    const found = resolveBoardObjectAction(scene, failed.state, 'player', 'moon-altar', 'perceive',
      'successful-search', actorFor(), fixedFaces(20));
    expect(found.event).toMatchObject({ success: true, outcomeApplied: true, check: { type: 'skill', skill: 'perception', success: true } });
    expect(found.state.objects['moon-altar'].discovery).toBe('discovered');
  });

  it('enforces discovery/investigation prerequisites and applies the F03 skill tests', () => {
    const scene = grove();
    scene.entities.find((entity) => entity.id === 'player')!.position = { column: 3.5, row: 4.5 };
    const state = resolveBoardObjectAction(scene, createAdventureExplorationState(scene), 'player', 'moon-altar', 'perceive',
      'find-before-investigate', actorFor(), fixedFaces(20)).state;
    expect(() => resolveBoardObjectAction(scene, state, 'player', 'moon-altar', 'activate', 'early-activation', actorFor(), fixedFaces(20)))
      .toThrowError(/ainda não foi investigado/i);

    const investigated = resolveBoardObjectAction(scene, state, 'player', 'moon-altar', 'investigate', 'investigate-altar', actorFor(), fixedFaces(20));
    expect(investigated.event).toMatchObject({ success: true, check: { skill: 'investigation', success: true } });
    expect(investigated.state.objects['moon-altar'].investigated).toBe(true);
    const activated = resolveBoardObjectAction(scene, investigated.state, 'player', 'moon-altar', 'activate', 'activate-altar', actorFor(), fixedFaces(20));
    expect(activated.event).toMatchObject({ success: true, check: { skill: 'arcana', success: true } });
    expect(activated.state.objects['moon-altar'].activated).toBe(true);
    expect(() => resolveBoardObjectAction(scene, activated.state, 'player', 'moon-altar', 'activate', 'activate-again', actorFor()))
      .toThrowError(/já foi ativado/i);
  });

  it('opens an accessible door once and rejects distant, invalid, and incapacitated interactions', () => {
    const scene = grove();
    const state = createAdventureExplorationState(scene);
    expect(() => resolveBoardObjectAction(scene, state, 'player', 'grove-gate', 'open', 'far-gate', actorFor(), fixedFaces(20)))
      .toThrowError(/fora de alcance/i);
    scene.entities.find((entity) => entity.id === 'player')!.position = { column: 8.5, row: 4.5 };
    const near = resolveBoardObjectAction(scene, state, 'player', 'grove-gate', 'open', 'open-gate', actorFor(), fixedFaces(20));
    expect(near.event).toMatchObject({ success: true, outcomeApplied: true, check: { skill: 'athletics', ability: 'strength' } });
    expect(near.state.objects['grove-gate'].open).toBe(true);
    expect(() => resolveBoardObjectAction(scene, near.state, 'player', 'grove-gate', 'open', 'open-again', actorFor()))
      .toThrowError(/já está aberto/i);

    const incapacitated = actorFor();
    incapacitated.conditionState!.applications.push({ id: 'unconscious', condition: 'unconscious',
      source: { id: 'fall', name: 'Queda' }, duration: { kind: 'indefinite' } });
    const closed = createAdventureExplorationState(scene);
    expect(() => resolveBoardObjectAction(scene, closed, 'player', 'grove-gate', 'open', 'blocked-gate', incapacitated, fixedFaces(20)))
      .toThrowError(/Incapacitado/i);
  });

  it('applies an action without a check when its authored contract allows direct interaction', () => {
    const scene = structuredClone(ADVENTURE_BOARD_SCENES[1]);
    scene.entities.find((entity) => entity.id === 'player')!.position = { column: 3.5, row: 2.5 };
    const result = resolveBoardObjectAction(scene, createAdventureExplorationState(scene), 'player', 'crypt-door', 'open',
      'open-crypt-door', actorFor());
    expect(result.event).toMatchObject({ success: true, outcomeApplied: true });
    expect(result.event.check).toBeUndefined();
    expect(result.state.objects['crypt-door'].open).toBe(true);
  });

  it('replays an idempotent command without rolling or duplicating state and rejects key reuse', () => {
    const scene = grove();
    let randomCalls = 0;
    const first = resolveBoardObjectAction(scene, createAdventureExplorationState(scene), 'player', 'moon-altar', 'perceive',
      'command-1', actorFor(), () => { randomCalls++; return 0.99; });
    const replay = resolveBoardObjectAction(scene, first.state, 'player', 'moon-altar', 'perceive', 'command-1', actorFor(),
      () => { randomCalls++; return 0; });
    expect(replay.replayed).toBe(true);
    expect(replay.state.events).toHaveLength(1);
    expect(replay.event).toEqual(first.event);
    expect(randomCalls).toBe(1);
    expect(() => resolveBoardObjectAction(scene, first.state, 'player', 'grove-gate', 'open', 'command-1', actorFor()))
      .toThrowError(/já foi usada/i);
  });

  it('rejects malformed exploration states and scene mismatches', () => {
    const scene = grove();
    const state = createAdventureExplorationState(scene);
    const other = structuredClone(ADVENTURE_BOARD_SCENES[1]);
    expect(() => resolveBoardObjectAction(other, state, 'player', 'crypt-door', 'open', 'wrong-scene', actorFor())).toThrowError(AdventureInteractionError);
    const malformed = { ...state, objects: { ...state.objects, 'moon-altar': { ...state.objects['moon-altar'], open: 'yes' } } } as never;
    expect(() => resolveBoardObjectAction(scene, malformed, 'player', 'moon-altar', 'perceive', 'malformed-state', actorFor())).toThrowError(AdventureInteractionError);
  });
});
