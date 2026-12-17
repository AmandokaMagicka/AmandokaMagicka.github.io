import { AdventureBoardScene, inspectAdventureBoardScene } from './board';
import { isSupportedCreatureId } from './combat-participants';

export const AUTHORING_SCHEMA_VERSION = 1 as const;
export const ADVENTURE_EXPORT_FORMAT = 'amandoka-adventure-export' as const;
export const MAP_EXPORT_FORMAT = 'amandoka-map-export' as const;

export interface MapPin {
  id: string;
  label: string;
  column: number;
  row: number;
}

export interface MapArea {
  id: string;
  label: string;
  description: string;
  column: number;
  row: number;
  columns: number;
  rows: number;
}

/** Authored-map metadata stays separate from the executable board-scene contract. */
export interface AuthoredMap {
  kind: 'amandoka-map';
  schemaVersion: typeof AUTHORING_SCHEMA_VERSION;
  id: string;
  createdAt: string;
  updatedAt: string;
  scene: AdventureBoardScene;
  backgroundImage?: string;
  entryPoints: MapPin[];
  exitPoints: MapPin[];
  areas: MapArea[];
}

export interface AdventureChapterDraft {
  id: string;
  title: string;
  introduction: string;
  mapId: string | null;
}

export interface AuthoredEntry {
  id: string;
  title: string;
  description: string;
}

export interface AuthoredActor extends AuthoredEntry {
  size: 'Tiny' | 'Small' | 'Medium' | 'Large' | 'Huge' | 'Gargantuan';
  creatureId?: string;
}

export interface AuthoredDialogue extends AuthoredEntry {
  speaker: string;
  lines: string;
  /** Optional for older local records; new authored dialogue resolves to a chapter and map NPC. */
  chapterId?: string | null;
  speakerId?: string | null;
}

export interface AuthoredObjective extends AuthoredEntry {
  /** An objective without a chapter applies to the whole adventure. */
  chapterId?: string | null;
}

export interface AuthoredEvent extends AuthoredEntry {
  trigger: string;
  chapterId: string | null;
}

export interface AuthoredEncounter extends AuthoredEntry {
  mapId: string | null;
  creatureId: string;
  rewards: string;
}

export interface AuthoredTransition {
  id: string;
  fromChapterId: string;
  toChapterId: string;
  condition: string;
}

/** Descriptive authoring data; it does not execute as campaign rules. */
export interface AuthoredAdventure {
  kind: 'amandoka-adventure';
  schemaVersion: typeof AUTHORING_SCHEMA_VERSION;
  id: string;
  createdAt: string;
  updatedAt: string;
  title: string;
  description: string;
  coverImage?: string;
  introduction: string;
  chapters: AdventureChapterDraft[];
  npcs: AuthoredActor[];
  enemies: AuthoredActor[];
  dialogues: AuthoredDialogue[];
  objectives: AuthoredObjective[];
  clues: AuthoredEntry[];
  events: AuthoredEvent[];
  encounters: AuthoredEncounter[];
  transitions: AuthoredTransition[];
  victoryConditions: string[];
  defeatConditions: string[];
}

export interface AuthoredMapExport {
  format: typeof MAP_EXPORT_FORMAT;
  schemaVersion: typeof AUTHORING_SCHEMA_VERSION;
  exportedAt: string;
  map: AuthoredMap;
}

export interface AuthoredAdventureExport {
  format: typeof ADVENTURE_EXPORT_FORMAT;
  schemaVersion: typeof AUTHORING_SCHEMA_VERSION;
  exportedAt: string;
  adventure: AuthoredAdventure;
  maps: AuthoredMap[];
}

export function createBlankAuthoredMap(id: string, sceneId: string, now: string, title = 'Novo mapa'): AuthoredMap {
  return {
    kind: 'amandoka-map', schemaVersion: AUTHORING_SCHEMA_VERSION, id, createdAt: now, updatedAt: now,
    scene: { formatVersion: 1, id: sceneId, name: title, description: '', columns: 16, rows: 12, feetPerCell: 5,
      terrain: [], obstacles: [], entities: [], objects: [] },
    entryPoints: [], exitPoints: [], areas: [],
  };
}

export function createBlankAuthoredAdventure(id: string, chapterId: string, now: string, title = 'Nova aventura'): AuthoredAdventure {
  return {
    kind: 'amandoka-adventure', schemaVersion: AUTHORING_SCHEMA_VERSION, id, createdAt: now, updatedAt: now,
    title, description: '', introduction: '', chapters: [{ id: chapterId, title: 'Capítulo 1', introduction: '', mapId: null }],
    npcs: [], enemies: [], dialogues: [], objectives: [], clues: [], events: [], encounters: [], transitions: [],
    victoryConditions: [], defeatConditions: [],
  };
}

const ID_PATTERN = /^[a-z0-9][a-z0-9._:-]{0,127}$/;
const IMAGE_PATTERN = /^data:image\/(?:jpeg|webp|png);base64,[a-z0-9+/]+=*$/i;
const MAX_IMAGE_DATA_URL_LENGTH = 1_200_000;

export function isStableAuthoringId(value: unknown): value is string {
  return typeof value === 'string' && ID_PATTERN.test(value);
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function inspectAuthoredMap(value: unknown): string[] {
  if (!isRecord(value) || value['kind'] !== 'amandoka-map' || value['schemaVersion'] !== AUTHORING_SCHEMA_VERSION
    || !isStableAuthoringId(value['id']) || !validTimestamp(value['createdAt']) || !validTimestamp(value['updatedAt'])
    || !hasOnlyKeys(value, ['kind', 'schemaVersion', 'id', 'createdAt', 'updatedAt', 'scene', 'entryPoints', 'exitPoints', 'areas'], ['backgroundImage'])
    || !Array.isArray(value['entryPoints']) || !Array.isArray(value['exitPoints']) || !Array.isArray(value['areas'])
    || !isRecord(value['scene']) || !hasOnlyKeys(value['scene'], ['formatVersion', 'id', 'name', 'description', 'columns', 'rows', 'feetPerCell', 'terrain', 'obstacles', 'entities', 'objects'])) {
    return ['O mapa não segue o formato versionado esperado.'];
  }

  const scene = value['scene'];
  if (scene['formatVersion'] !== 1 || !isStableAuthoringId(scene['id']) || !nonEmpty(scene['name'], 120) || !text(scene['description'], 4000)
    || !Number.isInteger(scene['columns']) || !Number.isInteger(scene['rows']) || scene['feetPerCell'] !== 5
    || !Array.isArray(scene['terrain']) || !Array.isArray(scene['obstacles'])
    || !Array.isArray(scene['entities']) || !Array.isArray(scene['objects'])
    || scene['terrain'].length > 2500 || scene['obstacles'].length > 2500 || scene['entities'].length > 500 || scene['objects'].length > 500
    || !scene['terrain'].every((item) => isRecord(item) && hasOnlyKeys(item, ['column', 'row', 'kind'], ['difficult'])
      && Number.isInteger(item['column']) && Number.isInteger(item['row']) && ['moss', 'shallow-water', 'stone', 'wall'].includes(String(item['kind']))
      && (item['difficult'] === undefined || typeof item['difficult'] === 'boolean'))
    || !scene['obstacles'].every((item) => isRecord(item) && hasOnlyKeys(item, ['column', 'row'])
      && Number.isInteger(item['column']) && Number.isInteger(item['row']))
    || !scene['entities'].every((item) => isRecord(item) && hasOnlyKeys(item, ['id', 'name', 'kind', 'size', 'position'])
      && isStableAuthoringId(item['id']) && nonEmpty(item['name'], 120)
      && ['character', 'npc', 'creature'].includes(String(item['kind']))
      && ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'].includes(String(item['size']))
      && isRecord(item['position']) && hasOnlyKeys(item['position'], ['column', 'row'])
      && typeof item['position']['column'] === 'number' && Number.isFinite(item['position']['column'])
      && typeof item['position']['row'] === 'number' && Number.isFinite(item['position']['row']))
    || !scene['objects'].every((item) => isRecord(item) && hasOnlyKeys(item, ['id', 'name', 'kind', 'position'], ['hidden', 'actions'])
      && isStableAuthoringId(item['id']) && nonEmpty(item['name'], 120)
      && ['door', 'altar', 'chest', 'marker'].includes(String(item['kind']))
      && isRecord(item['position']) && hasOnlyKeys(item['position'], ['column', 'row'])
      && Number.isInteger(item['position']['column']) && Number.isInteger(item['position']['row'])
      && (item['hidden'] === undefined || typeof item['hidden'] === 'boolean')
      && (item['actions'] === undefined || Array.isArray(item['actions']) && item['actions'].length <= 50 && item['actions'].every(inspectBoardObjectAction)))) {
    return ['A cena do mapa está incompleta ou contém elementos malformados.'];
  }

  const issues = inspectAdventureBoardScene(scene as unknown as AdventureBoardScene).map((issue) => issue.message);
  const mapElements = [...scene['entities'], ...scene['objects'], ...(value['entryPoints'] as unknown[]),
    ...(value['exitPoints'] as unknown[]), ...(value['areas'] as unknown[])];
  const mapElementIds = mapElements.filter(isRecord).map((item) => item['id']).filter((id): id is string => typeof id === 'string');
  if (mapElementIds.length !== new Set(mapElementIds).size) issues.push('O mapa contém identificadores repetidos entre entidades, objetos e referências.');
  if (value['backgroundImage'] !== undefined && !validImage(value['backgroundImage'])) issues.push('A imagem de fundo não é um arquivo de imagem aceito.');
  issues.push(...inspectPins(value['entryPoints'], 'entrada', scene));
  issues.push(...inspectPins(value['exitPoints'], 'saída', scene));
  issues.push(...inspectAreas(value['areas'], scene));
  return issues;
}

export function inspectAuthoredAdventure(value: unknown, availableMaps: ReadonlySet<string> | ReadonlyMap<string, AuthoredMap>): string[] {
  if (!isRecord(value) || value['kind'] !== 'amandoka-adventure' || value['schemaVersion'] !== AUTHORING_SCHEMA_VERSION
    || !isStableAuthoringId(value['id']) || !validTimestamp(value['createdAt']) || !validTimestamp(value['updatedAt'])
    || !hasOnlyKeys(value, ['kind', 'schemaVersion', 'id', 'createdAt', 'updatedAt', 'title', 'description', 'introduction', 'chapters',
      'npcs', 'enemies', 'dialogues', 'objectives', 'clues', 'events', 'encounters', 'transitions', 'victoryConditions', 'defeatConditions'], ['coverImage'])) {
    return ['A aventura não segue o formato versionado esperado.'];
  }
  const availableMapIds = availableMaps instanceof Map ? new Set(availableMaps.keys()) : availableMaps;
  const getMap = (id: string): AuthoredMap | undefined => availableMaps instanceof Map ? availableMaps.get(id) : undefined;
  const issues: string[] = [];
  if (!nonEmpty(value['title'], 120)) issues.push('Informe um título de até 120 caracteres.');
  if (!text(value['description'], 4000) || !text(value['introduction'], 12000)) issues.push('A descrição ou introdução excede o limite permitido.');
  if (value['coverImage'] !== undefined && !validImage(value['coverImage'])) issues.push('A capa não é uma imagem aceita.');

  const chapters = entries(value['chapters']);
  if (!chapters || chapters.length === 0 || chapters.length > 100) issues.push('A aventura precisa ter de 1 a 100 capítulos válidos.');
  const chapterIds = new Set(chapters?.map((chapter) => chapter['id']) ?? []);
  if (chapterIds.size !== (chapters?.length ?? 0)) issues.push('Os identificadores dos capítulos devem ser únicos.');
  for (const chapter of chapters ?? []) {
    if (!hasOnlyKeys(chapter, ['id', 'title', 'introduction', 'mapId'])) issues.push(`O capítulo ${chapter['id']} contém campos não permitidos.`);
    if (!nonEmpty(chapter['title'], 120) || !text(chapter['introduction'], 12000)) issues.push(`Revise o capítulo ${chapter['id']}: título e introdução têm limites de texto.`);
    if (chapter['mapId'] !== null && (!isStableAuthoringId(chapter['mapId']) || !availableMapIds.has(chapter['mapId']))) {
      issues.push(`O capítulo ${chapter['title'] || chapter['id']} referencia um mapa indisponível.`);
    }
  }

  for (const field of ['npcs', 'enemies', 'dialogues', 'objectives', 'clues', 'events', 'encounters'] as const) {
    const list = entries(value[field]);
    if (!list || list.length > 300) { issues.push(`A seção ${field} precisa ser uma lista válida de até 300 itens.`); continue; }
    if (new Set(list.map((entry) => entry['id'])).size !== list.length) issues.push(`A seção ${field} contém identificadores repetidos.`);
    for (const item of list) {
      const required = field === 'npcs' || field === 'enemies' ? ['id', 'title', 'description', 'size']
        : field === 'dialogues' ? ['id', 'title', 'description', 'speaker', 'lines']
          : field === 'objectives' ? ['id', 'title', 'description']
            : field === 'events' ? ['id', 'title', 'description', 'trigger', 'chapterId']
              : field === 'encounters' ? ['id', 'title', 'description', 'mapId', 'creatureId', 'rewards'] : ['id', 'title', 'description'];
      const optional = field === 'dialogues' ? ['chapterId', 'speakerId'] : field === 'objectives' ? ['chapterId'] : field === 'enemies' ? ['creatureId'] : [];
      if (!hasOnlyKeys(item, required, optional)) issues.push(`Um item da seção ${field} contém campos ausentes ou não permitidos.`);
      if (!nonEmpty(item['title'], 160) || !text(item['description'], 8000)) issues.push(`Revise um item da seção ${field}: título e descrição têm limites de texto.`);
    }
  }

  for (const actor of [...(entries(value['npcs']) ?? []), ...(entries(value['enemies']) ?? [])]) {
    if (!['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'].includes(String(actor['size']))) {
      issues.push(`A entidade ${actor['title'] || actor['id']} tem uma categoria de tamanho inválida.`);
    }
  }
  for (const actor of entries(value['enemies']) ?? []) {
    if (actor['creatureId'] !== undefined && actor['creatureId'] !== ''
      && (typeof actor['creatureId'] !== 'string' || !isSupportedCreatureId(actor['creatureId']))) {
      issues.push(`A entidade ${actor['title'] || actor['id']} referencia uma criatura sem suporte de combate.`);
    }
  }
  for (const dialogue of entries(value['dialogues']) ?? []) {
    if (!nonEmpty(dialogue['speaker'], 120) || !text(dialogue['lines'], 12000)) issues.push(`Revise o diálogo ${dialogue['title'] || dialogue['id']}.`);
    if (dialogue['chapterId'] !== undefined && dialogue['chapterId'] !== null && !chapterIds.has(String(dialogue['chapterId']))) {
      issues.push(`O diálogo ${dialogue['title'] || dialogue['id']} referencia uma cena indisponível.`);
    }
    if (dialogue['speakerId'] !== undefined && dialogue['speakerId'] !== null) {
      const chapter = chapters?.find((item) => item['id'] === dialogue['chapterId']);
      const mapId = chapter && typeof chapter['mapId'] === 'string' ? chapter['mapId'] : undefined;
      const speaker = mapId ? getMap(mapId)?.scene.entities.find((entity) => entity.id === dialogue['speakerId']) : undefined;
      if (!isStableAuthoringId(dialogue['speakerId']) || !chapter || !speaker || speaker.kind !== 'npc' || speaker.name !== dialogue['speaker']) {
        issues.push(`O diálogo ${dialogue['title'] || dialogue['id']} referencia um NPC indisponível na cena escolhida.`);
      }
    }
  }
  for (const objective of entries(value['objectives']) ?? []) {
    if (objective['chapterId'] !== undefined && objective['chapterId'] !== null && !chapterIds.has(String(objective['chapterId']))) {
      issues.push(`O objetivo ${objective['title'] || objective['id']} referencia uma cena indisponível.`);
    }
  }
  for (const event of entries(value['events']) ?? []) {
    if (!nonEmpty(event['trigger'], 1000) || event['chapterId'] !== null && !chapterIds.has(String(event['chapterId']))) {
      issues.push(`O evento ${event['title'] || event['id']} precisa de gatilho e capítulo válidos.`);
    }
  }
  for (const encounter of entries(value['encounters']) ?? []) {
    if (typeof encounter['creatureId'] !== 'string' || !isSupportedCreatureId(encounter['creatureId']) || !text(encounter['rewards'], 2000)
      || encounter['mapId'] !== null && (!isStableAuthoringId(encounter['mapId']) || !availableMapIds.has(encounter['mapId']))) {
      issues.push(`O encontro ${encounter['title'] || encounter['id']} referencia dados ausentes ou inválidos.`);
    }
  }
  const transitions = value['transitions'];
  if (!Array.isArray(transitions) || transitions.length > 300) issues.push('As transições precisam ser uma lista válida.');
  else {
    if (new Set(transitions.map((item) => isRecord(item) ? item['id'] : '')).size !== transitions.length) issues.push('As transições contêm identificadores repetidos.');
    for (const transition of transitions) {
      if (!isRecord(transition) || !isStableAuthoringId(transition['id']) || !chapterIds.has(String(transition['fromChapterId']))
        || !chapterIds.has(String(transition['toChapterId'])) || !text(transition['condition'], 1000)) {
        issues.push('Uma transição referencia um capítulo inválido ou condição longa demais.');
      }
    }
  }
  const allItemIds = [
    ...(chapters?.map((item) => item['id']) ?? []),
    ...(['npcs', 'enemies', 'dialogues', 'objectives', 'clues', 'events', 'encounters'] as const)
      .flatMap((field) => entries(value[field])?.map((item) => item['id']) ?? []),
    ...(Array.isArray(transitions) ? transitions.filter(isRecord).map((item) => item['id']) : []),
  ];
  if (new Set(allItemIds).size !== allItemIds.length) issues.push('Os identificadores dos itens da aventura devem ser únicos.');
  for (const itemId of allItemIds) if (!isStableAuthoringId(itemId)) issues.push('Há um identificador de item inválido na aventura.');
  for (const transition of Array.isArray(transitions) ? transitions : []) {
    if (!isRecord(transition) || !hasOnlyKeys(transition, ['id', 'fromChapterId', 'toChapterId', 'condition'])) {
      issues.push('Uma transição contém campos não permitidos.');
    }
  }
  for (const field of ['victoryConditions', 'defeatConditions'] as const) {
    const conditions = value[field];
    if (!Array.isArray(conditions) || conditions.length > 100 || conditions.some((condition) => !nonEmpty(condition, 1000))) {
      issues.push(`A seção de ${field === 'victoryConditions' ? 'vitória' : 'derrota'} deve conter condições válidas.`);
    }
  }
  return [...new Set(issues)];
}

/** A valid authored adventure can be opened in the local narrative/map test view; this does not imply RPG mechanics. */
export function isAuthoredAdventureReadyForTest(adventure: AuthoredAdventure, maps: ReadonlyMap<string, AuthoredMap>): boolean {
  return inspectAuthoredAdventure(adventure, maps).length === 0;
}

function inspectPins(value: unknown, label: string, scene: Record<string, unknown>): string[] {
  if (!Array.isArray(value) || value.length > 100) return [`A lista de pontos de ${label} é inválida.`];
  const seen = new Set<string>();
  const issues: string[] = [];
  for (const pin of value) {
    if (!isRecord(pin) || !hasOnlyKeys(pin, ['id', 'label', 'column', 'row']) || !isStableAuthoringId(pin['id'])
      || seen.has(String(pin['id'])) || !nonEmpty(pin['label'], 120)
      || !inside(pin['column'], pin['row'], scene)) issues.push(`Há um ponto de ${label} inválido ou fora da grade.`);
    else seen.add(pin['id']);
  }
  return issues;
}

function inspectAreas(value: unknown, scene: Record<string, unknown>): string[] {
  if (!Array.isArray(value) || value.length > 100) return ['A lista de áreas de interação é inválida.'];
  const seen = new Set<string>();
  const issues: string[] = [];
  for (const area of value) {
    if (!isRecord(area) || !hasOnlyKeys(area, ['id', 'label', 'description', 'column', 'row', 'columns', 'rows'])
      || !isStableAuthoringId(area['id']) || seen.has(String(area['id'])) || !nonEmpty(area['label'], 120)
      || !text(area['description'], 2000) || !Number.isInteger(area['column']) || !Number.isInteger(area['row'])
      || !Number.isInteger(area['columns']) || !Number.isInteger(area['rows']) || Number(area['columns']) < 1 || Number(area['rows']) < 1
      || Number(area['column']) < 0 || Number(area['row']) < 0 || Number(area['column']) + Number(area['columns']) > Number(scene['columns'])
      || Number(area['row']) + Number(area['rows']) > Number(scene['rows'])) issues.push('Há uma área de interação inválida ou fora da grade.');
    else seen.add(area['id']);
  }
  return issues;
}

function inside(column: unknown, row: unknown, scene: Record<string, unknown>): boolean {
  return Number.isInteger(column) && Number.isInteger(row) && Number(column) >= 0 && Number(row) >= 0
    && Number(column) < Number(scene['columns']) && Number(row) < Number(scene['rows']);
}

function inspectBoardObjectAction(value: unknown): boolean {
  if (!isRecord(value) || !hasOnlyKeys(value, ['id', 'label', 'rangeFeet', 'outcome'], ['requires', 'check'])
    || !isStableAuthoringId(value['id']) || !nonEmpty(value['label'], 120)
    || !Number.isSafeInteger(value['rangeFeet']) || Number(value['rangeFeet']) < 0
    || !['discover', 'investigate', 'open', 'activate'].includes(String(value['outcome']))
    || value['requires'] !== undefined && !['discovered', 'investigated'].includes(String(value['requires']))) return false;
  const check = value['check'];
  if (check === undefined) return true;
  if (!isRecord(check) || !hasOnlyKeys(check, ['type', 'difficultyClass'], ['skill', 'ability', 'sensoryRequirement'])) return false;
  const dc = check['difficultyClass'];
  if (!isRecord(dc) || !['category', 'custom'].includes(String(dc['kind']))) return false;
  if (dc['kind'] === 'category') {
    if (!hasOnlyKeys(dc, ['kind', 'category']) || !['very-easy', 'easy', 'medium', 'hard', 'very-hard', 'nearly-impossible'].includes(String(dc['category']))) return false;
  } else if (!hasOnlyKeys(dc, ['kind', 'value'], ['label']) || !Number.isInteger(dc['value']) || Number(dc['value']) < 1 || Number(dc['value']) > 40
    || dc['label'] !== undefined && !nonEmpty(dc['label'], 80)) return false;
  if (check['sensoryRequirement'] !== undefined && !['sight', 'hearing'].includes(String(check['sensoryRequirement']))) return false;
  if (check['type'] === 'skill') {
    if (!hasOnlyKeys(check, ['type', 'skill', 'difficultyClass'], ['ability', 'sensoryRequirement'])
      || !['acrobatics', 'animalHandling', 'arcana', 'athletics', 'deception', 'history', 'insight', 'intimidation', 'investigation', 'medicine',
        'nature', 'perception', 'performance', 'persuasion', 'religion', 'sleightOfHand', 'stealth', 'survival'].includes(String(check['skill']))) return false;
    if (check['ability'] !== undefined && !['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'].includes(String(check['ability']))) return false;
    return true;
  }
  return check['type'] === 'ability' && hasOnlyKeys(check, ['type', 'ability', 'difficultyClass'], ['sensoryRequirement'])
    && ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'].includes(String(check['ability']));
}

function hasOnlyKeys(value: Record<string, unknown>, required: readonly string[], optional: readonly string[] = []): boolean {
  const allowed = new Set([...required, ...optional]);
  return required.every((key) => Object.hasOwn(value, key)) && Object.keys(value).every((key) => allowed.has(key));
}

function entries(value: unknown): Array<Record<string, unknown>> | null {
  return Array.isArray(value) && value.every((item) => isRecord(item) && isStableAuthoringId(item['id'])) ? value : null;
}
function nonEmpty(value: unknown, maxLength: number): boolean { return typeof value === 'string' && !!value.trim() && value.length <= maxLength; }
function text(value: unknown, maxLength: number): boolean { return typeof value === 'string' && value.length <= maxLength; }
function validTimestamp(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  try { return new Date(value).toISOString() === value; } catch { return false; }
}
function validImage(value: unknown): boolean { return typeof value === 'string' && value.length <= MAX_IMAGE_DATA_URL_LENGTH && IMAGE_PATTERN.test(value); }
