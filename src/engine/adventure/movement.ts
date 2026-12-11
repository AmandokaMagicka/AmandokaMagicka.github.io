import { getTacticalCellFootprint, TacticalGridCoordinate } from '../characters/miniature-tactical';
import { deriveConditionMovementEffects, ConditionState } from '../rules/conditions';
import { AdventureBoardScene, BoardEntity, isAdventureBoardSceneValid } from './board';

export interface BoardMovementPath {
  actorId: string;
  path: TacticalGridCoordinate[];
  geometricDistanceFeet: number;
  distanceTravelledFeet: number;
  movementCostFeet: number;
  remainingMovementFeet: number;
}

export interface BoardMovementOptions {
  speedFeet: number;
  /** 2024 condition effects are accepted as a domain contract, not inferred by the renderer. */
  conditionState?: ConditionState;
  cannotApproachEntityIds?: readonly string[];
}

export interface ReachMeasurement {
  distanceFeet: number;
  distanceSquares: number;
  adjacent: boolean;
}

export class BoardMovementError extends Error {
  constructor(message: string) { super(message); this.name = 'BoardMovementError'; }
}

const DIRECTIONS = [
  [-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1],
] as const;

/** Finds every reachable footprint using Dijkstra costs; all coordinates remain plain serializable data. */
export function findReachableBoardPositions(scene: AdventureBoardScene, actorId: string,
  options: BoardMovementOptions): BoardMovementPath[] {
  validateMovementInput(scene, actorId, options);
  const actor = scene.entities.find((entity) => entity.id === actorId)!;
  const effects = options.conditionState ? deriveConditionMovementEffects(options.conditionState) : undefined;
  const available = effects?.speedIsZero ? 0 : Math.max(0, options.speedFeet - (effects?.speedReductionFeet ?? 0));
  if (available <= 0) return [];

  const start = actor.position;
  const startKey = coordinateKey(start);
  const standingCost = effects?.standCostFraction ? Math.ceil(available * effects.standCostFraction) : 0;
  const availableForSteps = Math.max(0, available - standingCost);
  const costs = new Map<string, number>([[startKey, 0]]);
  const paths = new Map<string, TacticalGridCoordinate[]>([[startKey, [start]]]);
  const coordinates = new Map<string, TacticalGridCoordinate>([[startKey, start]]);
  const pending = new Set([startKey]);

  while (pending.size) {
    let currentKey = '';
    let currentCost = Infinity;
    for (const key of pending) {
      const cost = costs.get(key)!;
      if (cost < currentCost) { currentKey = key; currentCost = cost; }
    }
    pending.delete(currentKey);
    const current = coordinates.get(currentKey)!;
    for (const [dx, dy] of DIRECTIONS) {
      const next = { column: roundCoordinate(current.column + dx), row: roundCoordinate(current.row + dy) };
      const nextKey = coordinateKey(next);
      if (!footprintIsValid(scene, actor, next) || !diagonalIsClear(scene, actor, current, next)) continue;
      const fearedIds = new Set([...(effects?.cannotApproachSourceIds ?? []), ...(options.cannotApproachEntityIds ?? [])]);
      if (scene.entities.some((target) => fearedIds.has(target.id)
        && gridDistanceFeet(next, target.position, scene.feetPerCell) < gridDistanceFeet(current, target.position, scene.feetPerCell))) continue;
      const stepCost = movementCostForStep(scene, actor, current, next, Boolean(effects?.mustCrawl));
      const total = currentCost + stepCost;
      if (total > availableForSteps || total >= (costs.get(nextKey) ?? Infinity)) continue;
      costs.set(nextKey, total);
      coordinates.set(nextKey, next);
      paths.set(nextKey, [...paths.get(currentKey)!, next]);
      pending.add(nextKey);
    }
  }

  return [...costs.entries()].filter(([key, cost]) => key !== startKey && cost <= available)
    .map(([key, cost]) => {
      const path = paths.get(key)!;
      const destination = coordinates.get(key)!;
      const distanceTravelledFeet = (path.length - 1) * scene.feetPerCell;
      return { actorId, path, geometricDistanceFeet: gridDistanceFeet(start, destination, scene.feetPerCell),
        distanceTravelledFeet, movementCostFeet: cost + standingCost, remainingMovementFeet: available - cost - standingCost };
    }).sort((a, b) => a.movementCostFeet - b.movementCostFeet || a.distanceTravelledFeet - b.distanceTravelledFeet
      || a.path.at(-1)!.row - b.path.at(-1)!.row || a.path.at(-1)!.column - b.path.at(-1)!.column);
}

/** Rechecks a submitted route inside the rules engine and returns a new scene only on success. */
export function resolveBoardMovement(scene: AdventureBoardScene, actorId: string, path: readonly TacticalGridCoordinate[],
  options: BoardMovementOptions): { scene: AdventureBoardScene; movement: BoardMovementPath } {
  validateMovementInput(scene, actorId, options);
  if (!Array.isArray(path) || path.length < 2) throw new BoardMovementError('O percurso precisa conter uma origem e um destino.');
  const actor = scene.entities.find((entity) => entity.id === actorId)!;
  if (!sameCoordinate(path[0], actor.position)) throw new BoardMovementError('A origem do percurso não corresponde à posição atual.');
  const reachable = findReachableBoardPositions(scene, actorId, options)
    .find((candidate) => sameCoordinate(candidate.path.at(-1)!, path.at(-1)!));
  if (!reachable || path.length !== reachable.path.length || path.some((point, index) => !sameCoordinate(point, reachable.path[index]))) {
    throw new BoardMovementError('Percurso inválido, bloqueado ou acima do deslocamento disponível.');
  }
  const nextScene: AdventureBoardScene = { ...scene, entities: scene.entities.map((entity) => entity.id === actorId
    ? { ...entity, position: { ...reachable.path.at(-1)! } } : entity) };
  return { scene: nextScene, movement: reachable };
}

/** SRD grid range: count from a square adjacent to the first space and stop in the target space. */
export function measureBoardReach(scene: AdventureBoardScene, first: BoardEntity, second: BoardEntity): ReachMeasurement {
  const a = rectangle(scene, first, first.position), b = rectangle(scene, second, second.position);
  const horizontalGap = Math.max(0, a.left - b.right, b.left - a.right);
  const verticalGap = Math.max(0, a.top - b.bottom, b.top - a.bottom);
  const gap = Math.max(horizontalGap, verticalGap);
  const squares = gap === 0 && rectanglesOverlap(a, b) ? 0 : Math.ceil(gap) + 1;
  return { distanceFeet: squares * scene.feetPerCell, distanceSquares: squares, adjacent: squares <= 1 };
}

/** Walls and blocking cells stop ranged attacks and opportunity attacks between occupied spaces. */
export function hasClearBoardLineOfSight(scene: AdventureBoardScene, first: BoardEntity, second: BoardEntity): boolean {
  const dx = second.position.column - first.position.column;
  const dy = second.position.row - first.position.row;
  const distance = Math.max(Math.abs(dx), Math.abs(dy));
  if (distance === 0) return true;
  const steps = Math.ceil(distance * 8);
  for (let step = 1; step < steps; step++) {
    const column = Math.floor(first.position.column + dx * step / steps);
    const row = Math.floor(first.position.row + dy * step / steps);
    if (column < 0 || row < 0 || column >= scene.columns || row >= scene.rows) return false;
    if (scene.obstacles.some((cell) => cell.column === column && cell.row === row)
      || scene.terrain.some((tile) => tile.column === column && tile.row === row && tile.kind === 'wall')) return false;
  }
  return true;
}

function validateMovementInput(scene: AdventureBoardScene, actorId: string, options: BoardMovementOptions): void {
  if (!scene || !Array.isArray(scene.entities) || !Number.isSafeInteger(scene.feetPerCell) || scene.feetPerCell <= 0)
    throw new BoardMovementError('Cena de tabuleiro inválida.');
  if (!isAdventureBoardSceneValid(scene)) throw new BoardMovementError('Cena de tabuleiro inválida ou com ocupação inconsistente.');
  if (!actorId || scene.entities.filter((entity) => entity.id === actorId).length !== 1)
    throw new BoardMovementError('Entidade móvel não encontrada na cena.');
  if (!options || !Number.isSafeInteger(options.speedFeet) || options.speedFeet < 0)
    throw new BoardMovementError('Deslocamento disponível inválido.');
  if (options.conditionState) deriveConditionMovementEffects(options.conditionState);
}

function movementCostForStep(scene: AdventureBoardScene, actor: BoardEntity, from: TacticalGridCoordinate,
  to: TacticalGridCoordinate, crawling: boolean): number {
  const before = occupiedCells(scene, actor, from), after = occupiedCells(scene, actor, to);
  const traversed = new Set([...before, ...after]);
  const difficult = scene.terrain.some((tile) => tile.difficult && traversed.has(cellKey(tile.column, tile.row)));
  // Difficult terrain and crawling each double the cost, but their extra foot does not stack.
  return scene.feetPerCell * (difficult || crawling ? 2 : 1);
}

function footprintIsValid(scene: AdventureBoardScene, actor: BoardEntity, position: TacticalGridCoordinate): boolean {
  const bounds = rectangle(scene, actor, position);
  if (bounds.left < 0 || bounds.top < 0 || bounds.right > scene.columns || bounds.bottom > scene.rows) return false;
  if (scene.terrain.some((tile) => tile.kind === 'wall' && rectanglesOverlap(bounds, { left: tile.column, top: tile.row,
    right: tile.column + 1, bottom: tile.row + 1 }))) return false;
  if (scene.obstacles.some((cell) => rectanglesOverlap(bounds, { left: cell.column, top: cell.row,
    right: cell.column + 1, bottom: cell.row + 1 }))) return false;
  return scene.entities.filter((other) => other.id !== actor.id).every((other) =>
    !rectanglesOverlap(bounds, rectangle(scene, other, other.position)));
}

function diagonalIsClear(scene: AdventureBoardScene, actor: BoardEntity, from: TacticalGridCoordinate,
  to: TacticalGridCoordinate): boolean {
  if (from.column === to.column || from.row === to.row) return true;
  const horizontal = { column: to.column, row: from.row }, vertical = { column: from.column, row: to.row };
  return footprintIsValid(scene, actor, horizontal) || footprintIsValid(scene, actor, vertical);
}

function occupiedCells(scene: AdventureBoardScene, actor: BoardEntity, position: TacticalGridCoordinate): Set<string> {
  const bounds = rectangle(scene, actor, position);
  const cells = new Set<string>();
  const left = Math.max(0, Math.floor(bounds.left)), top = Math.max(0, Math.floor(bounds.top));
  const right = Math.min(scene.columns, Math.ceil(bounds.right)), bottom = Math.min(scene.rows, Math.ceil(bounds.bottom));
  for (let row = top; row < bottom; row++) for (let column = left; column < right; column++) {
    if (rectanglesOverlap(bounds, { left: column, top: row, right: column + 1, bottom: row + 1 })) cells.add(cellKey(column, row));
  }
  return cells;
}

function rectangle(scene: AdventureBoardScene, entity: BoardEntity, position: TacticalGridCoordinate) {
  const footprint = getTacticalCellFootprint(entity.size, scene.feetPerCell);
  return { left: position.column - footprint.widthCells / 2, top: position.row - footprint.heightCells / 2,
    right: position.column + footprint.widthCells / 2, bottom: position.row + footprint.heightCells / 2 };
}
function rectanglesOverlap(a: ReturnType<typeof rectangle>, b: ReturnType<typeof rectangle>): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}
function gridDistanceFeet(a: TacticalGridCoordinate, b: TacticalGridCoordinate, feetPerCell: number): number {
  return Math.max(Math.abs(a.column - b.column), Math.abs(a.row - b.row)) * feetPerCell;
}
function coordinateKey(value: TacticalGridCoordinate): string { return `${value.column},${value.row}`; }
function cellKey(column: number, row: number): string { return `${column},${row}`; }
function roundCoordinate(value: number): number { return Math.round(value * 4) / 4; }
function sameCoordinate(a: TacticalGridCoordinate, b: TacticalGridCoordinate): boolean {
  return Math.abs(a.column - b.column) < 0.001 && Math.abs(a.row - b.row) < 0.001;
}
