import { Injectable, inject } from '@angular/core';
import { ADVENTURE_BOARD_SCENES } from '../../../engine/adventure/board-scenes';
import { ADVENTURE_EXPORT_FORMAT, AuthoredAdventure, AuthoredAdventureExport, AuthoredMap, AuthoredMapExport,
  createBlankAuthoredAdventure, createBlankAuthoredMap, inspectAuthoredAdventure, inspectAuthoredMap, isRecord,
  isStableAuthoringId } from '../../../engine/adventure/authoring-content';
import { HOLLOW_BELL_ADVENTURE } from '../../../engine/adventure/adventure-content';
import { ADVENTURE_DIALOGUES } from '../../../engine/adventure/dialogue';
import { INVESTIGATION_CLUES } from '../../../engine/adventure/investigation';
import { LocalAccountService } from '../profile/local-account.service';
import { normalizeNickname } from '../profile/reserved-nickname';
import { LocalStorageService } from '../storage/local-storage.service';

const AUTHORING_KEY = 'amandoka-magicka.authoring';

interface AuthoringStoreV1 {
  formatVersion: 1;
  maps: AuthoredMap[];
  adventures: AuthoredAdventure[];
}

export interface ListedMap extends AuthoredMap { readOnly: boolean; }

export class AdventureAuthoringError extends Error {
  constructor(message: string, readonly code: 'not-signed-in' | 'account-changed' | 'invalid-store' | 'invalid-content' | 'not-found' | 'map-in-use' | 'storage' | 'invalid-import') {
    super(message); this.name = 'AdventureAuthoringError';
  }
}

@Injectable({ providedIn: 'root' })
export class AdventureAuthoringService {
  private readonly storage = inject(LocalStorageService);
  private readonly accounts = inject(LocalAccountService);

  activeScope(): string | null {
    const account = this.accounts.account;
    return account ? `${encodeURIComponent(normalizeNickname(account.nickname))}.${encodeURIComponent(account.createdAt)}` : null;
  }

  listMaps(expectedScope?: string): ListedMap[] {
    const store = this.readStore(expectedScope);
    return [...ADVENTURE_BOARD_SCENES.map((scene) => ({ ...officialMap(scene), readOnly: true })),
      ...store.maps.map((map) => ({ ...clone(map), readOnly: false }))];
  }

  listAdventures(expectedScope?: string): AuthoredAdventure[] { return clone(this.readStore(expectedScope).adventures); }

  getMap(id: string, expectedScope?: string): ListedMap | null {
    const official = officialMapForId(id);
    if (official) return { ...official, readOnly: true };
    const map = this.readStore(expectedScope).maps.find((item) => item.id === id);
    return map ? { ...clone(map), readOnly: false } : null;
  }

  getAdventure(id: string, expectedScope?: string): AuthoredAdventure | null {
    const item = this.readStore(expectedScope).adventures.find((adventure) => adventure.id === id);
    return item ? clone(item) : null;
  }

  createMap(title = 'Novo mapa', expectedScope?: string): AuthoredMap {
    const store = this.readStore(expectedScope);
    const now = new Date().toISOString();
    const map = createBlankAuthoredMap(this.uniqueId('map', store), this.uniqueId('scene', store), now, title);
    store.maps.push(map);
    this.writeStore(store, expectedScope);
    return clone(map);
  }

  createAdventure(title = 'Nova aventura', expectedScope?: string): AuthoredAdventure {
    const store = this.readStore(expectedScope);
    const now = new Date().toISOString();
    const adventure = createBlankAuthoredAdventure(this.uniqueId('adventure', store), this.uniqueId('chapter', store), now, title);
    store.adventures.push(adventure);
    this.writeStore(store, expectedScope);
    return clone(adventure);
  }

  duplicateOfficialAdventure(expectedScope?: string): AuthoredAdventure {
    const store = this.readStore(expectedScope);
    const now = new Date().toISOString();
    const chapterIds = new Map<string, string>();
    const chapterBySceneId = new Map<string, string>();
    const chapters = HOLLOW_BELL_ADVENTURE.chapters.map((chapter) => {
      const id = this.uniqueId('chapter', store);
      chapterIds.set(chapter.id, id);
      chapterBySceneId.set(chapter.sceneId, id);
      return { id, title: chapter.title, introduction: chapter.introduction,
        mapId: `official:${chapter.sceneId}` };
    });
    const adventure: AuthoredAdventure = {
      kind: 'amandoka-adventure', schemaVersion: 1, id: this.uniqueId('adventure', store), createdAt: now, updatedAt: now,
      title: `${HOLLOW_BELL_ADVENTURE.title} (cópia)`, description: HOLLOW_BELL_ADVENTURE.premise,
      introduction: HOLLOW_BELL_ADVENTURE.chapters[0]?.introduction ?? '', chapters,
      npcs: [
        { id: this.uniqueId('npc', store), title: 'Guia da Clareira', description: 'NPC do Bosque do Luar.', size: 'Medium' },
        { id: this.uniqueId('npc', store), title: 'Guardião da Cripta', description: 'NPC da Cripta Afundada.', size: 'Small' },
      ],
      enemies: [{ id: this.uniqueId('enemy', store), title: 'Vigia do sarcófago', description: 'Perfil de combate Skeleton do catálogo suportado.', size: 'Medium', creatureId: HOLLOW_BELL_ADVENTURE.supportedClimaxCreatureId }],
      dialogues: ADVENTURE_DIALOGUES.map((dialogue) => ({ id: this.uniqueId('dialogue', store), title: dialogue.speakerName,
        description: `Conversa original associada ao NPC ${dialogue.npcId}. Condições e consequências foram convertidas em texto descritivo.`,
        speaker: dialogue.speakerName, lines: dialogue.nodes.map((node) => [node.text, ...node.choices.map((choice) => `${choice.label} — ${choice.response}`)].join('\n')).join('\n\n'),
        chapterId: chapterBySceneId.get(dialogue.sceneId) ?? null, speakerId: dialogue.npcId })),
      objectives: HOLLOW_BELL_ADVENTURE.objectives.map((objective) => ({ id: this.uniqueId('objective', store), title: objective.title, description: objective.description })),
      clues: INVESTIGATION_CLUES.map((clue) => ({ id: this.uniqueId('clue', store), title: clue.title, description: clue.text })),
      events: [], encounters: [{ id: this.uniqueId('encounter', store), title: 'O vigia do sarcófago',
        description: 'Encontro final do exemplo oficial.', mapId: 'official:scene.sunken-crypt', creatureId: HOLLOW_BELL_ADVENTURE.supportedClimaxCreatureId,
        rewards: 'Experiência do perfil do catálogo e recompensa narrativa do clímax; os valores originais são referências descritivas.' }],
      transitions: chapters.slice(1).map((chapter, index) => ({
        id: this.uniqueId('transition', store), fromChapterId: chapters[index].id, toChapterId: chapter.id, condition: 'Transição narrativa a definir.',
      })), victoryConditions: [HOLLOW_BELL_ADVENTURE.endings.success], defeatConditions: [HOLLOW_BELL_ADVENTURE.endings.failure],
    };
    store.adventures.push(adventure);
    this.writeStore(store, expectedScope);
    return clone(adventure);
  }

  saveMap(value: AuthoredMap, expectedScope?: string): AuthoredMap {
    const store = this.readStore(expectedScope);
    const index = store.maps.findIndex((map) => map.id === value?.id);
    if (index < 0) throw new AdventureAuthoringError('O mapa não existe nesta conta.', 'not-found');
    if (value.createdAt !== store.maps[index].createdAt) throw new AdventureAuthoringError('A identidade original do mapa não pode ser alterada.', 'invalid-content');
    const candidate = { ...clone(value), updatedAt: new Date().toISOString() };
    const issues = inspectAuthoredMap(candidate);
    if (issues.length) throw new AdventureAuthoringError(issues.join(' '), 'invalid-content');
    store.maps[index] = candidate;
    this.writeStore(store, expectedScope);
    return clone(candidate);
  }

  saveAdventure(value: AuthoredAdventure, expectedScope?: string): AuthoredAdventure {
    const store = this.readStore(expectedScope);
    const index = store.adventures.findIndex((item) => item.id === value?.id);
    if (index < 0) throw new AdventureAuthoringError('A aventura não existe nesta conta.', 'not-found');
    if (value.createdAt !== store.adventures[index].createdAt) throw new AdventureAuthoringError('A identidade original da aventura não pode ser alterada.', 'invalid-content');
    const candidate = { ...clone(value), updatedAt: new Date().toISOString() };
    const issues = inspectAuthoredAdventure(candidate, this.mapLookup(store));
    if (issues.length) throw new AdventureAuthoringError(issues.join(' '), 'invalid-content');
    store.adventures[index] = candidate;
    this.writeStore(store, expectedScope);
    return clone(candidate);
  }

  duplicateMap(id: string, expectedScope?: string): AuthoredMap {
    const store = this.readStore(expectedScope);
    const source = this.resolveMap(id, store);
    if (!source) throw new AdventureAuthoringError('O mapa não foi encontrado.', 'not-found');
    const now = new Date().toISOString();
    const copy = reidentifyMap(source, this.uniqueId('map', store), () => this.uniqueId('element', store), now);
    copy.scene.name = `${copy.scene.name} (cópia)`;
    store.maps.push(copy);
    this.writeStore(store, expectedScope);
    return clone(copy);
  }

  duplicateAdventure(id: string, expectedScope?: string): AuthoredAdventure {
    const store = this.readStore(expectedScope);
    const source = store.adventures.find((item) => item.id === id);
    if (!source) throw new AdventureAuthoringError('A aventura não foi encontrada.', 'not-found');
    const copy = reidentifyAdventure(source, this.uniqueId('adventure', store), () => this.uniqueId('item', store));
    copy.title = `${copy.title} (cópia)`;
    const issues = inspectAuthoredAdventure(copy, this.mapLookup(store));
    if (issues.length) throw new AdventureAuthoringError(issues.join(' '), 'invalid-content');
    store.adventures.push(copy);
    this.writeStore(store, expectedScope);
    return clone(copy);
  }

  deleteAdventure(id: string, expectedScope?: string): void {
    const store = this.readStore(expectedScope);
    const next = store.adventures.filter((item) => item.id !== id);
    if (next.length === store.adventures.length) throw new AdventureAuthoringError('A aventura não foi encontrada.', 'not-found');
    store.adventures = next;
    this.writeStore(store, expectedScope);
  }

  mapUsage(id: string, expectedScope?: string): string[] {
    return this.readStore(expectedScope).adventures.filter((adventure) => adventure.chapters.some((chapter) => chapter.mapId === id)
      || adventure.encounters.some((encounter) => encounter.mapId === id)).map((adventure) => adventure.title);
  }

  deleteMap(id: string, expectedScope?: string): void {
    const store = this.readStore(expectedScope);
    const usedBy = store.adventures.filter((adventure) => adventure.chapters.some((chapter) => chapter.mapId === id)
      || adventure.encounters.some((encounter) => encounter.mapId === id));
    if (usedBy.length) throw new AdventureAuthoringError(`Este mapa está associado a: ${usedBy.map((item) => item.title).join(', ')}.`, 'map-in-use');
    const next = store.maps.filter((map) => map.id !== id);
    if (next.length === store.maps.length) throw new AdventureAuthoringError('O mapa não foi encontrado.', 'not-found');
    store.maps = next;
    this.writeStore(store, expectedScope);
  }

  exportMapJson(id: string, expectedScope?: string): string {
    const map = this.resolveMap(id, this.readStore(expectedScope));
    if (!map) throw new AdventureAuthoringError('O mapa não foi encontrado.', 'not-found');
    const value: AuthoredMapExport = { format: 'amandoka-map-export', schemaVersion: 1, exportedAt: new Date().toISOString(), map };
    return JSON.stringify(value, null, 2);
  }

  exportAdventureJson(id: string, expectedScope?: string): string {
    const store = this.readStore(expectedScope);
    const adventure = store.adventures.find((item) => item.id === id);
    if (!adventure) throw new AdventureAuthoringError('A aventura não foi encontrada.', 'not-found');
    const mapIds = [...new Set([...adventure.chapters.map((item) => item.mapId), ...adventure.encounters.map((item) => item.mapId)]
      .filter((mapId): mapId is string => !!mapId))];
    const maps = mapIds.map((mapId) => this.resolveMap(mapId, store)).filter((map): map is AuthoredMap => !!map);
    if (maps.length !== mapIds.length) throw new AdventureAuthoringError('A aventura referencia um mapa indisponível; o arquivo não foi exportado.', 'invalid-content');
    const value: AuthoredAdventureExport = { format: ADVENTURE_EXPORT_FORMAT, schemaVersion: 1,
      exportedAt: new Date().toISOString(), adventure: clone(adventure), maps };
    return JSON.stringify(value, null, 2);
  }

  importMapJson(value: unknown, expectedScope?: string): AuthoredMap {
    const store = this.readStore(expectedScope);
    if (!isRecord(value) || !hasOnlyKeys(value, ['format', 'schemaVersion', 'exportedAt', 'map'])
      || value['format'] !== 'amandoka-map-export' || value['schemaVersion'] !== 1 || !validTimestamp(value['exportedAt']) || !isRecord(value['map'])) {
      throw new AdventureAuthoringError('O arquivo não é uma exportação de mapa compatível.', 'invalid-import');
    }
    const issues = inspectAuthoredMap(value['map']);
    if (issues.length) throw new AdventureAuthoringError(issues.join(' '), 'invalid-import');
    const source = value['map'] as unknown as AuthoredMap;
    const map = reidentifyMap(source, this.uniqueId('map', store), () => this.uniqueId('element', store), new Date().toISOString());
    store.maps.push(map);
    this.writeStore(store, expectedScope);
    return clone(map);
  }

  importAdventureJson(value: unknown, expectedScope?: string): AuthoredAdventure {
    const store = this.readStore(expectedScope);
    if (!isRecord(value) || !hasOnlyKeys(value, ['format', 'schemaVersion', 'exportedAt', 'adventure', 'maps'])
      || value['format'] !== ADVENTURE_EXPORT_FORMAT || value['schemaVersion'] !== 1 || !validTimestamp(value['exportedAt'])
      || !isRecord(value['adventure']) || !Array.isArray(value['maps'])) {
      throw new AdventureAuthoringError('O arquivo não é uma exportação de aventura compatível.', 'invalid-import');
    }
    const source = value['adventure'] as unknown as AuthoredAdventure;
    const sourceMaps = value['maps'] as unknown[];
    if (sourceMaps.length > 100 || new Set(sourceMaps.map((map) => isRecord(map) ? map['id'] : undefined)).size !== sourceMaps.length) {
      throw new AdventureAuthoringError('O arquivo contém mapas repetidos ou excede o limite de 100 mapas.', 'invalid-import');
    }
    if (!sourceMaps.every((map) => inspectAuthoredMap(map).length === 0)) {
      throw new AdventureAuthoringError('O arquivo contém um mapa inválido; nenhum item foi importado.', 'invalid-import');
    }
    const importMapLookup = new Map<string, AuthoredMap>(sourceMaps.map((map) => [String((map as AuthoredMap).id), clone(map as AuthoredMap)]));
    const mapIssues = inspectAuthoredAdventure(source, importMapLookup);
    if (mapIssues.length) throw new AdventureAuthoringError(mapIssues.join(' '), 'invalid-import');
    const mapRemap = new Map<string, string>();
    const entityRemap = new Map<string, string>();
    const importedMaps = sourceMaps.map((item) => {
      const original = item as AuthoredMap;
      const id = this.uniqueId('map', store);
      mapRemap.set(original.id, id);
      return reidentifyMap(original, id, () => this.uniqueId('element', store), new Date().toISOString(), entityRemap);
    });
    const chapterRemap = new Map<string, string>();
    const adventureId = this.uniqueId('adventure', store);
    const adventure = reidentifyAdventure(source, adventureId, () => this.uniqueId('item', store), mapRemap, chapterRemap, entityRemap);
    adventure.createdAt = new Date().toISOString();
    adventure.updatedAt = adventure.createdAt;
    const issues = inspectAuthoredAdventure(adventure, this.mapLookup(store, importedMaps));
    if (issues.length) throw new AdventureAuthoringError(issues.join(' '), 'invalid-import');
    store.maps.push(...importedMaps);
    store.adventures.push(adventure);
    this.writeStore(store, expectedScope);
    return clone(adventure);
  }

  private readStore(expectedScope?: string): AuthoringStoreV1 {
    const scope = this.requireScope(expectedScope);
    const inspected = this.storage.inspect<unknown>(this.storageKey(scope));
    if (inspected.status === 'missing') return { formatVersion: 1, maps: [], adventures: [] };
    if (inspected.status !== 'valid') throw new AdventureAuthoringError('A biblioteca de autoria está indisponível, inválida ou usa uma versão mais recente; os dados foram preservados.', 'invalid-store');
    const value = inspected.payload;
    if (!isRecord(value) || !hasOnlyKeys(value, ['formatVersion', 'maps', 'adventures']) || value['formatVersion'] !== 1) {
      throw new AdventureAuthoringError('A biblioteca de autoria contém dados inválidos e foi preservada sem sobrescrita.', 'invalid-store');
    }
    const maps = value['maps'];
    const adventures = value['adventures'];
    if (!Array.isArray(maps) || !Array.isArray(adventures)) {
      throw new AdventureAuthoringError('A biblioteca de autoria contém dados inválidos e foi preservada sem sobrescrita.', 'invalid-store');
    }
    const knownMapLookup = this.mapLookupFromRaw(maps);
    if (!maps.every((map) => inspectAuthoredMap(map).length === 0)
      || !adventures.every((adventure) => isRecord(adventure) && inspectAuthoredAdventure(adventure, knownMapLookup).length === 0)
      || new Set(maps.map((map) => (map as unknown as AuthoredMap).id)).size !== maps.length
      || maps.some((map) => ADVENTURE_BOARD_SCENES.some((scene) => isRecord(map) && map['id'] === `official:${scene.id}`))
      || new Set(adventures.map((adventure) => (adventure as unknown as AuthoredAdventure).id)).size !== adventures.length) {
      throw new AdventureAuthoringError('A biblioteca de autoria contém dados inválidos e foi preservada sem sobrescrita.', 'invalid-store');
    }
    return clone(value as unknown as AuthoringStoreV1);
  }

  private writeStore(store: AuthoringStoreV1, expectedScope?: string): void {
    const scope = this.requireScope(expectedScope);
    try { this.storage.set(this.storageKey(scope), clone(store)); }
    catch { throw new AdventureAuthoringError('Não foi possível salvar a biblioteca. Verifique o espaço disponível no navegador.', 'storage'); }
  }

  private requireScope(expectedScope?: string): string {
    const current = this.activeScope();
    if (!current) throw new AdventureAuthoringError('Entre em uma conta para usar as bibliotecas de aventuras e mapas.', 'not-signed-in');
    if (expectedScope !== undefined && expectedScope !== current) throw new AdventureAuthoringError('A conta ativa mudou. Reabra a biblioteca antes de salvar.', 'account-changed');
    return current;
  }

  private storageKey(scope: string): string { return `${AUTHORING_KEY}.${scope}`; }
  private mapLookup(store: AuthoringStoreV1, additions: readonly AuthoredMap[] = []): Map<string, AuthoredMap> {
    const maps = new Map<string, AuthoredMap>(ADVENTURE_BOARD_SCENES.map((scene) => [`official:${scene.id}`, officialMap(scene)]));
    for (const map of [...store.maps, ...additions]) maps.set(map.id, clone(map));
    return maps;
  }
  private mapLookupFromRaw(maps: unknown[]): Map<string, AuthoredMap> {
    const lookup = new Map<string, AuthoredMap>(ADVENTURE_BOARD_SCENES.map((scene) => [`official:${scene.id}`, officialMap(scene)]));
    for (const map of maps) if (isRecord(map) && typeof map['id'] === 'string') lookup.set(map['id'], map as unknown as AuthoredMap);
    return lookup;
  }
  private resolveMap(id: string, store: AuthoringStoreV1): AuthoredMap | null {
    const official = officialMapForId(id);
    if (official) return official;
    const found = store.maps.find((map) => map.id === id);
    return found ? clone(found) : null;
  }
  private uniqueId(prefix: string, store: AuthoringStoreV1): string {
    const occupied = new Set([...store.maps.map((map) => map.id), ...store.adventures.map((item) => item.id)]);
    let id = '';
    do { id = `${prefix}:${crypto.randomUUID()}`; } while (occupied.has(id));
    return id;
  }
}

function officialMap(scene: AuthoredMap['scene']): AuthoredMap {
  return { kind: 'amandoka-map', schemaVersion: 1, id: `official:${scene.id}`, createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z', scene: clone(scene), entryPoints: [], exitPoints: [], areas: [] };
}
function officialMapForId(id: string): AuthoredMap | null {
  const scene = ADVENTURE_BOARD_SCENES.find((item) => `official:${item.id}` === id);
  return scene ? officialMap(scene) : null;
}
function reidentifyMap(source: AuthoredMap, id: string, nextId: () => string, now: string, entityRemap?: Map<string, string>): AuthoredMap {
  const map = clone(source);
  const oldMapId = map.id;
  map.id = id;
  map.createdAt = now;
  map.updatedAt = now;
  map.scene.id = nextId();
  map.scene.name ||= 'Mapa importado';
  map.scene.entities = map.scene.entities.map((entity) => {
    const nextEntityId = nextId();
    entityRemap?.set(`${oldMapId}:${entity.id}`, nextEntityId);
    return { ...entity, id: nextEntityId };
  });
  map.scene.objects = map.scene.objects.map((object) => ({ ...object, id: nextId(),
    actions: object.actions?.map((action) => ({ ...action, id: nextId() })) }));
  map.entryPoints = map.entryPoints.map((pin) => ({ ...pin, id: nextId() }));
  map.exitPoints = map.exitPoints.map((pin) => ({ ...pin, id: nextId() }));
  map.areas = map.areas.map((area) => ({ ...area, id: nextId() }));
  return map;
}
function reidentifyAdventure(source: AuthoredAdventure, id: string, nextId: () => string,
  mapRemap = new Map<string, string>(), suppliedChapterRemap?: Map<string, string>, entityRemap?: Map<string, string>): AuthoredAdventure {
  const adventure = clone(source);
  const chapters = suppliedChapterRemap ?? new Map<string, string>();
  for (const chapter of adventure.chapters) if (!chapters.has(chapter.id)) chapters.set(chapter.id, nextId());
  const entries = [...adventure.npcs, ...adventure.enemies, ...adventure.dialogues, ...adventure.objectives,
    ...adventure.clues, ...adventure.events, ...adventure.encounters, ...adventure.transitions];
  const ids = new Map(entries.map((item) => [item.id, nextId()]));
  adventure.id = id;
  adventure.createdAt = new Date().toISOString();
  adventure.updatedAt = adventure.createdAt;
  const chapterMaps = new Map(adventure.chapters.map((chapter) => [chapter.id, chapter.mapId]));
  adventure.chapters = adventure.chapters.map((chapter) => ({ ...chapter, id: chapters.get(chapter.id)!, mapId: chapter.mapId ? mapRemap.get(chapter.mapId) ?? chapter.mapId : null }));
  for (const key of ['npcs', 'enemies', 'dialogues', 'objectives', 'clues', 'events', 'encounters'] as const) {
    adventure[key] = adventure[key].map((item) => ({ ...item, id: ids.get(item.id)! })) as never;
  }
  adventure.events = adventure.events.map((event) => ({ ...event, chapterId: event.chapterId ? chapters.get(event.chapterId) ?? null : null }));
  adventure.dialogues = adventure.dialogues.map((dialogue) => {
    const oldMapId = dialogue.chapterId ? chapterMaps.get(dialogue.chapterId) : undefined;
    const remappedSpeaker = dialogue.speakerId && oldMapId ? entityRemap?.get(`${oldMapId}:${dialogue.speakerId}`) : undefined;
    return { ...dialogue, chapterId: dialogue.chapterId ? chapters.get(dialogue.chapterId) ?? null : dialogue.chapterId,
      speakerId: remappedSpeaker ?? dialogue.speakerId };
  });
  adventure.objectives = adventure.objectives.map((objective) => ({ ...objective,
    chapterId: objective.chapterId ? chapters.get(objective.chapterId) ?? null : objective.chapterId }));
  adventure.encounters = adventure.encounters.map((encounter) => ({ ...encounter, mapId: encounter.mapId ? mapRemap.get(encounter.mapId) ?? encounter.mapId : null }));
  adventure.transitions = adventure.transitions.map((transition) => ({ ...transition, id: ids.get(transition.id)!,
    fromChapterId: chapters.get(transition.fromChapterId) ?? transition.fromChapterId,
    toChapterId: chapters.get(transition.toChapterId) ?? transition.toChapterId }));
  return adventure;
}
function clone<T>(value: T): T { return structuredClone(value); }
function hasOnlyKeys(value: Record<string, unknown>, required: readonly string[], optional: readonly string[] = []): boolean {
  const allowed = new Set([...required, ...optional]);
  return required.every((key) => Object.hasOwn(value, key)) && Object.keys(value).every((key) => allowed.has(key));
}
function validTimestamp(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  try { return new Date(value).toISOString() === value; } catch { return false; }
}
