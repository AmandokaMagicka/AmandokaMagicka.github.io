import { CreatureSizeCategory } from '../rules/creature-size';
import { getTacticalCellFootprint, TacticalGridCoordinate } from '../characters/miniature-tactical';
import { AbilityName } from '../rules/abilities';
import { DifficultyClass } from '../rules/checks';
import { SkillName } from '../rules/proficiencies';

export type BoardTerrainKind = 'moss' | 'shallow-water' | 'stone' | 'wall';
export type BoardEntityKind = 'character' | 'npc' | 'creature';
export type BoardObjectKind = 'door' | 'altar' | 'chest' | 'marker';

export interface BoardTerrainTile {
  column: number;
  row: number;
  kind: BoardTerrainKind;
  /** Explicit movement rule; terrain appearance alone never implies a mechanical cost. */
  difficult?: boolean;
}

export interface BoardEntity {
  id: string;
  name: string;
  kind: BoardEntityKind;
  size: CreatureSizeCategory;
  /** Center of the footprint, in 5-foot cell units; half-cell coordinates support Tiny spaces. */
  position: TacticalGridCoordinate;
}

export interface BoardObject {
  id: string;
  name: string;
  kind: BoardObjectKind;
  position: { column: number; row: number };
  /** Hidden objects start unknown; visibility is logical state, not a rendering inference. */
  hidden?: boolean;
  actions?: BoardObjectActionDefinition[];
}

export type BoardObjectOutcome = 'discover' | 'investigate' | 'open' | 'activate';
export type BoardObjectCheck =
  | { type: 'skill'; skill: SkillName; ability?: AbilityName; difficultyClass: DifficultyClass; sensoryRequirement?: 'sight' | 'hearing' }
  | { type: 'ability'; ability: AbilityName; difficultyClass: DifficultyClass; sensoryRequirement?: 'sight' | 'hearing' };
export interface BoardObjectActionDefinition {
  id: string;
  label: string;
  rangeFeet: number;
  requires?: 'discovered' | 'investigated';
  check?: BoardObjectCheck;
  outcome: BoardObjectOutcome;
}

/** Static, JSON-serializable scene data. It deliberately contains no movement or interaction state. */
export interface AdventureBoardScene {
  formatVersion: 1;
  id: string;
  name: string;
  description: string;
  columns: number;
  rows: number;
  feetPerCell: 5;
  terrain: BoardTerrainTile[];
  obstacles: Array<{ column: number; row: number }>;
  entities: BoardEntity[];
  objects: BoardObject[];
}

export type BoardSceneIssueCode = 'invalid-scene' | 'duplicate-id' | 'invalid-position' | 'out-of-bounds'
  | 'overlap' | 'obstacle-overlap';

export interface BoardSceneIssue {
  code: BoardSceneIssueCode;
  message: string;
  entityId?: string;
}

export function inspectAdventureBoardScene(scene: AdventureBoardScene): BoardSceneIssue[] {
  const issues: BoardSceneIssue[] = [];
  if (scene.formatVersion !== 1 || !Number.isInteger(scene.columns) || !Number.isInteger(scene.rows)
    || scene.columns < 4 || scene.rows < 4 || scene.columns * scene.rows > 2500 || scene.feetPerCell !== 5
    || !scene.id.trim() || !scene.name.trim()) {
    return [{ code: 'invalid-scene', message: 'A cena deve ter versão, escala e dimensões válidas.' }];
  }

  const ids = new Set<string>();
  for (const id of [scene.id, ...scene.entities.map((item) => item.id), ...scene.objects.map((item) => item.id)]) {
    if (!id.trim() || ids.has(id)) issues.push({ code: 'duplicate-id', message: `Identificador ausente ou repetido: ${id || '(vazio)'}.` });
    ids.add(id);
  }

  const terrainPositions = new Set<string>();
  for (const tile of scene.terrain) {
    const key = cellKey(tile.column, tile.row);
    if (!isCellInside(scene, tile.column, tile.row) || terrainPositions.has(key)
      || tile.difficult !== undefined && typeof tile.difficult !== 'boolean') {
      issues.push({ code: 'invalid-position', message: 'Terreno contém uma célula inválida ou repetida.' });
    }
    terrainPositions.add(key);
  }

  const obstaclePositions = new Set<string>();
  for (const cell of scene.obstacles) {
    const key = cellKey(cell.column, cell.row);
    if (!isCellInside(scene, cell.column, cell.row) || obstaclePositions.has(key)) {
      issues.push({ code: 'invalid-position', message: 'Obstáculo contém uma célula inválida ou repetida.' });
    }
    obstaclePositions.add(key);
  }

  const footprints: Array<{ entity: BoardEntity; left: number; top: number; right: number; bottom: number }> = [];
  for (const entity of scene.entities) {
    if (!Number.isFinite(entity.position.column) || !Number.isFinite(entity.position.row)) {
      issues.push({ code: 'invalid-position', message: 'Entidade tem uma posição não finita.', entityId: entity.id });
      continue;
    }
    const footprint = getTacticalCellFootprint(entity.size, scene.feetPerCell);
    const bounds = { left: entity.position.column - footprint.widthCells / 2,
      top: entity.position.row - footprint.heightCells / 2,
      right: entity.position.column + footprint.widthCells / 2,
      bottom: entity.position.row + footprint.heightCells / 2 };
    if (bounds.left < 0 || bounds.top < 0 || bounds.right > scene.columns || bounds.bottom > scene.rows) {
      issues.push({ code: 'out-of-bounds', message: `${entity.name} ultrapassa os limites da cena.`, entityId: entity.id });
    }
    if ([...obstaclePositions].some((key) => rectangleOverlapsCell(bounds, key))) {
      issues.push({ code: 'obstacle-overlap', message: `${entity.name} ocupa uma célula reservada a obstáculo.`, entityId: entity.id });
    }
    for (const placed of footprints) {
      if (rectanglesOverlap(bounds, placed)) {
        issues.push({ code: 'overlap', message: `${entity.name} sobrepõe ${placed.entity.name}.`, entityId: entity.id });
      }
    }
    footprints.push({ entity, ...bounds });
  }

  for (const object of scene.objects) {
    if (!isCellInside(scene, object.position.column, object.position.row)) {
      issues.push({ code: 'invalid-position', message: `${object.name} está fora da cena.` });
    }
    if (obstaclePositions.has(cellKey(object.position.column, object.position.row))
      || scene.terrain.some((tile) => tile.column === object.position.column && tile.row === object.position.row && tile.kind === 'wall')) {
      issues.push({ code: 'obstacle-overlap', message: `${object.name} está inacessível dentro de um obstáculo.` });
    }
    if (object.hidden !== undefined && typeof object.hidden !== 'boolean') {
      issues.push({ code: 'invalid-position', message: `${object.name} tem regra de descoberta inválida.` });
    }
    if (object.actions !== undefined && !Array.isArray(object.actions)) {
      issues.push({ code: 'invalid-position', message: `${object.name} tem uma lista de ações inválida.` });
      continue;
    }
    const actionIds = new Set<string>();
    for (const action of object.actions ?? []) {
      if (!action || typeof action.id !== 'string' || !action.id.trim() || typeof action.label !== 'string' || !action.label.trim()
        || actionIds.has(action.id)
        || !Number.isSafeInteger(action.rangeFeet) || action.rangeFeet < 0
        || action.requires !== undefined && !['discovered', 'investigated'].includes(action.requires)
        || !['discover', 'investigate', 'open', 'activate'].includes(action.outcome)
        || action.outcome === 'discover' && object.hidden !== true) {
        issues.push({ code: 'invalid-position', message: `${object.name} tem uma ação de interação inválida.` });
        continue;
      }
      actionIds.add(action.id);
      if (action.check && (!action.check.difficultyClass || !['skill', 'ability'].includes(action.check.type)
        || action.check.type === 'skill' && typeof action.check.skill !== 'string'
        || action.check.type === 'ability' && typeof action.check.ability !== 'string')) {
        issues.push({ code: 'invalid-position', message: `${object.name} tem um teste de interação inválido.` });
      }
    }
    if (object.hidden === true && !(object.actions ?? []).some((action) => action?.outcome === 'discover')) {
      issues.push({ code: 'invalid-position', message: `${object.name} está oculto sem uma ação de descoberta.` });
    }
  }
  return issues;
}

export function isAdventureBoardSceneValid(scene: AdventureBoardScene): boolean {
  return inspectAdventureBoardScene(scene).length === 0;
}

function cellKey(column: number, row: number): string { return `${column},${row}`; }
function isCellInside(scene: AdventureBoardScene, column: number, row: number): boolean {
  return Number.isInteger(column) && Number.isInteger(row) && column >= 0 && row >= 0
    && column < scene.columns && row < scene.rows;
}
function rectanglesOverlap(a: { left: number; top: number; right: number; bottom: number },
  b: { left: number; top: number; right: number; bottom: number }): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}
function rectangleOverlapsCell(rectangle: { left: number; top: number; right: number; bottom: number }, key: string): boolean {
  const [column, row] = key.split(',').map(Number);
  return rectanglesOverlap(rectangle, { left: column, top: row, right: column + 1, bottom: row + 1 });
}
