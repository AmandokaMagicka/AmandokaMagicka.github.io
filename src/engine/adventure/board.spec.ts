import { ADVENTURE_BOARD_SCENES } from './board-scenes';
import { AdventureBoardScene, inspectAdventureBoardScene, isAdventureBoardSceneValid } from './board';

describe('adventure board scene model', () => {
  it('provides two serializable scenes with different sizes, terrain and entities', () => {
    expect(ADVENTURE_BOARD_SCENES).toHaveLength(2);
    expect(new Set(ADVENTURE_BOARD_SCENES.map((scene) => `${scene.columns}x${scene.rows}`)).size).toBe(2);
    for (const scene of ADVENTURE_BOARD_SCENES) {
      expect(isAdventureBoardSceneValid(scene)).toBe(true);
      expect(JSON.parse(JSON.stringify(scene))).toEqual(scene);
      expect(scene.entities.map((entity) => entity.kind)).toEqual(expect.arrayContaining(['character', 'npc', 'creature']));
      expect(scene.terrain.length).toBeGreaterThan(0);
      expect(scene.objects.length).toBeGreaterThan(0);
    }
  });

  it('uses the existing size footprints to reject out-of-bounds and overlapping entities', () => {
    const scene = structuredClone(ADVENTURE_BOARD_SCENES[0]);
    scene.entities[0].position = { column: 0.25, row: 0.25 };
    expect(inspectAdventureBoardScene(scene).some((issue) => issue.code === 'out-of-bounds')).toBe(true);

    scene.entities[0].position = { column: 3, row: 3 };
    scene.entities[1].position = { column: 3.5, row: 3 };
    expect(inspectAdventureBoardScene(scene).some((issue) => issue.code === 'overlap')).toBe(true);
  });

  it('allows Tiny creatures to occupy separate quarter-cell spaces and detects obstacle occupancy', () => {
    const scene = structuredClone(ADVENTURE_BOARD_SCENES[1]);
    scene.entities = [
      { id: 'tiny-a', name: 'A', kind: 'creature', size: 'Tiny', position: { column: 0.25, row: 0.25 } },
      { id: 'tiny-b', name: 'B', kind: 'creature', size: 'Tiny', position: { column: 0.75, row: 0.25 } },
    ];
    expect(isAdventureBoardSceneValid(scene)).toBe(true);
    scene.entities[1].position = { column: 0.25, row: 0.25 };
    expect(inspectAdventureBoardScene(scene).some((issue) => issue.code === 'overlap')).toBe(true);

    const blocked = structuredClone(ADVENTURE_BOARD_SCENES[0]);
    blocked.entities[0].position = { column: 8.5, row: 8.5 };
    expect(inspectAdventureBoardScene(blocked).some((issue) => issue.code === 'obstacle-overlap')).toBe(true);
  });

  it('rejects duplicate IDs, duplicate terrain cells and invalid dimensions', () => {
    const duplicate = structuredClone(ADVENTURE_BOARD_SCENES[0]);
    duplicate.objects[0].id = duplicate.entities[0].id;
    duplicate.terrain.push({ ...duplicate.terrain[0] });
    expect(inspectAdventureBoardScene(duplicate).map((issue) => issue.code)).toEqual(expect.arrayContaining(['duplicate-id', 'invalid-position']));

    const invalid = { ...ADVENTURE_BOARD_SCENES[0], columns: 3 } as AdventureBoardScene;
    expect(inspectAdventureBoardScene(invalid)[0].code).toBe('invalid-scene');
  });
});
