import { AdventureBoardScene } from './board';
import { findReachableBoardPositions, measureBoardReach, resolveBoardMovement } from './movement';

function scene(size: AdventureBoardScene['entities'][number]['size'] = 'Medium'): AdventureBoardScene {
  return { formatVersion: 1, id: 'test', name: 'Teste', description: '', columns: 8, rows: 8, feetPerCell: 5,
    terrain: [], obstacles: [], entities: [
      { id: 'player', name: 'Pessoa', kind: 'character', size, position: { column: 1.5, row: 1.5 } },
      { id: 'blocker', name: 'Bloqueio vivo', kind: 'creature', size: 'Medium', position: { column: 3.5, row: 1.5 } },
    ], objects: [] };
}
function pathTo(result: ReturnType<typeof findReachableBoardPositions>, column: number, row: number) {
  return result.find((entry) => entry.path.at(-1)?.column === column && entry.path.at(-1)?.row === row);
}

describe('board movement rules', () => {
  it('routes around an occupied square and distinguishes direct distance, travel, and movement cost', () => {
    const board = scene();
    board.entities = [board.entities[0]];
    board.entities[0].position = { column: 1.5, row: 3.5 };
    board.obstacles = [1, 2, 3, 4, 5].map((row) => ({ column: 2, row }));
    const result = findReachableBoardPositions(board, 'player', { speedFeet: 40 });
    const alternate = pathTo(result, 4.5, 3.5)!;
    expect(alternate.distanceTravelledFeet).toBeGreaterThan(alternate.geometricDistanceFeet);
    expect(alternate.movementCostFeet).toBe(alternate.distanceTravelledFeet);
    expect(alternate.path.some((point) => point.row !== 1.5)).toBe(true);
    expect(resolveBoardMovement(board, 'player', alternate.path, { speedFeet: 40 }).scene.entities[0].position)
      .toEqual({ column: 4.5, row: 3.5 });
  });

  it('does not return or accept routes above the available movement', () => {
    const board = scene();
    const result = findReachableBoardPositions(board, 'player', { speedFeet: 5 });
    expect(pathTo(result, 3.5, 5.5)).toBeUndefined();
    expect(() => resolveBoardMovement(board, 'player', [board.entities[0].position, { column: 3.5, row: 5.5 }], { speedFeet: 5 }))
      .toThrow(/Percurso inválido/);
  });

  it('charges twice for difficult terrain and may prefer a longer clear path', () => {
    const board = scene();
    board.entities = [board.entities[0]];
    board.rows = 4;
    board.obstacles = [{ column: 2, row: 0 }, { column: 2, row: 2 }];
    board.terrain = [{ column: 2, row: 1, kind: 'shallow-water', difficult: true }];
    const direct = pathTo(findReachableBoardPositions(board, 'player', { speedFeet: 20 }), 3.5, 1.5)!;
    expect(direct.distanceTravelledFeet).toBe(10);
    expect(direct.movementCostFeet).toBeGreaterThan(direct.distanceTravelledFeet);
    expect(direct.movementCostFeet).toBe(20);
  });

  it('prevents diagonal corner cutting around a wall', () => {
    const board = scene();
    board.entities = [board.entities[0]];
    board.obstacles = [{ column: 2, row: 1 }];
    const oneStep = findReachableBoardPositions(board, 'player', { speedFeet: 5 });
    expect(pathTo(oneStep, 2.5, 1.5)).toBeUndefined();
    expect(pathTo(oneStep, 2.5, 2.5)).toBeDefined();
  });

  it('treats a wall terrain tile as solid and keeps charging difficult terrain under a Large footprint', () => {
    const board = scene('Large');
    board.entities = [board.entities[0]];
    board.entities[0].position = { column: 2, row: 2 };
    board.terrain = [{ column: 2, row: 1, kind: 'shallow-water', difficult: true }];
    const result = findReachableBoardPositions(board, 'player', { speedFeet: 10 });
    expect(pathTo(result, 3, 2)?.movementCostFeet).toBe(10);
    board.terrain = [{ column: 2, row: 1, kind: 'wall' }];
    expect(pathTo(findReachableBoardPositions(board, 'player', { speedFeet: 5 }), 3, 2)).toBeUndefined();
  });

  it.each([
    ['Tiny', { column: 1.25, row: 1.25 }], ['Small', { column: 1.5, row: 1.5 }],
    ['Medium', { column: 1.5, row: 1.5 }], ['Large', { column: 2, row: 2 }],
    ['Huge', { column: 2.5, row: 2.5 }], ['Gargantuan', { column: 3, row: 3 }],
  ] as const)('honors the %s footprint and the board boundary', (size, position) => {
    const board = scene(size);
    board.entities = [board.entities[0]];
    board.entities[0].position = position;
    const result = findReachableBoardPositions(board, 'player', { speedFeet: 40 });
    expect(result.every((entry) => entry.path.at(-1)!.column < 8 && entry.path.at(-1)!.row < 8)).toBe(true);
    expect(result.length).toBeGreaterThan(0);
  });

  it('measures reach by spaces occupied using the grid range convention', () => {
    const board = scene('Large');
    const large = board.entities[0];
    const medium = board.entities[1];
    large.position = { column: 2, row: 1.5 };
    medium.position = { column: 3.5, row: 1.5 };
    expect(measureBoardReach(board, large, medium)).toEqual({ distanceFeet: 5, distanceSquares: 1, adjacent: true });
    medium.position = { column: 4.5, row: 1.5 };
    expect(measureBoardReach(board, large, medium).distanceFeet).toBe(10);
  });
});
