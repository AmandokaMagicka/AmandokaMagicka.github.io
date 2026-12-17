import { TestBed } from '@angular/core/testing';
import { AdventureAuthoringService, AdventureAuthoringError } from './adventure-authoring.service';
import { LocalAccountService } from '../profile/local-account.service';
import { LocalStorageService } from '../storage/local-storage.service';

describe('AdventureAuthoringService', () => {
  let service: AdventureAuthoringService;
  let account = { nickname: 'Ada', createdAt: '2026-12-10T10:00:00.000Z' };

  beforeEach(() => {
    localStorage.clear();
    account = { nickname: 'Ada', createdAt: '2026-12-10T10:00:00.000Z' };
    TestBed.configureTestingModule({ providers: [LocalStorageService,
      { provide: LocalAccountService, useValue: { get account() { return account; } } },
      AdventureAuthoringService,
    ] });
    service = TestBed.inject(AdventureAuthoringService);
  });
  afterEach(() => TestBed.resetTestingModule());

  it('keeps authoring content account-scoped and rejects writes after an account switch', () => {
    const scope = service.activeScope()!;
    const map = service.createMap('Bosque', scope);
    expect(service.getMap(map.id, scope)?.scene.name).toBe('Bosque');
    account = { nickname: 'Bea', createdAt: '2026-12-10T10:00:00.000Z' };
    expect(service.getMap(map.id)).toBeNull();
    expect(() => service.deleteMap(map.id, scope)).toThrowError(AdventureAuthoringError);
    expect(service.listAdventures()).toEqual([]);
  });

  it('keeps the official adventure and maps immutable while creating an editable duplicate', () => {
    const before = service.listMaps().filter((item) => item.readOnly).map((item) => item.scene.name);
    const duplicate = service.duplicateOfficialAdventure();
    expect(duplicate.title).toContain('cópia');
    expect(duplicate.chapters).toHaveLength(3);
    expect(duplicate.npcs).toHaveLength(2);
    expect(duplicate.dialogues).toHaveLength(2);
    expect(duplicate.clues.length).toBeGreaterThan(0);
    expect(service.listAdventures()).toEqual([duplicate]);
    expect(service.listMaps().filter((item) => item.readOnly).map((item) => item.scene.name)).toEqual(before);
  });

  it('prevents deleting a map associated with an adventure and allows deletion after unlinking', () => {
    const map = service.createMap('Ruínas');
    const adventure = service.createAdventure('Expedição');
    adventure.chapters[0].mapId = map.id;
    service.saveAdventure(adventure);
    expect(service.mapUsage(map.id)).toEqual(['Expedição']);
    expect(() => service.deleteMap(map.id)).toThrowError(/associado/);
    const updated = service.getAdventure(adventure.id)!;
    updated.chapters[0].mapId = null;
    service.saveAdventure(updated);
    service.deleteMap(map.id);
    expect(service.getMap(map.id)).toBeNull();
  });

  it('exports and imports adventures with their maps using fresh IDs and valid references', () => {
    const map = service.createMap('Ponte antiga');
    const adventure = service.createAdventure('Travessia');
    adventure.chapters[0].mapId = map.id;
    adventure.objectives.push({ id: 'objective:cross', title: 'Cruzar', description: 'Encontre uma passagem.' });
    service.saveAdventure(adventure);
    const exported = service.exportAdventureJson(adventure.id);
    const originalScope = service.activeScope();
    account = { nickname: 'Bea', createdAt: '2026-12-11T10:00:00.000Z' };
    const imported = service.importAdventureJson(JSON.parse(exported));
    expect(imported.id).not.toBe(adventure.id);
    expect(imported.chapters[0].mapId).not.toBe(map.id);
    expect(service.getMap(imported.chapters[0].mapId!)?.scene.name).toBe('Ponte antiga');
    expect(service.getAdventure(adventure.id)).toBeNull();
    account = { nickname: 'Ada', createdAt: '2026-12-10T10:00:00.000Z' };
    expect(service.activeScope()).toBe(originalScope);
    expect(service.getAdventure(adventure.id)?.title).toBe('Travessia');
  });

  it('remaps NPC speaker references when a dialogue adventure and its map are imported as copies', () => {
    const map = service.createMap('Clareira');
    map.scene.entities.push({ id: 'npc:guide', name: 'Guia', kind: 'npc', size: 'Medium', position: { column: 2.5, row: 2.5 } });
    service.saveMap(map);
    const adventure = service.createAdventure('Vigília');
    adventure.chapters[0].mapId = map.id;
    adventure.dialogues.push({ id: 'dialogue:guide', title: 'A conversa', description: '', speaker: 'Guia', lines: 'A noite chegou.',
      chapterId: adventure.chapters[0].id, speakerId: 'npc:guide' });
    service.saveAdventure(adventure);

    const imported = service.importAdventureJson(JSON.parse(service.exportAdventureJson(adventure.id)));
    const importedMap = service.getMap(imported.chapters[0].mapId!)!;

    expect(imported.chapters[0].mapId).not.toBe(map.id);
    expect(imported.dialogues[0].chapterId).toBe(imported.chapters[0].id);
    expect(imported.dialogues[0].speakerId).toBe(importedMap.scene.entities[0].id);
    expect(imported.dialogues[0].speakerId).not.toBe('npc:guide');
  });

  it('imports maps as new independent records and refuses malformed or future stored libraries without overwriting them', () => {
    const original = service.createMap('Sala');
    const json = service.exportMapJson(original.id);
    const imported = service.importMapJson(JSON.parse(json));
    expect(imported.id).not.toBe(original.id);
    expect(service.listMaps().filter((item) => !item.readOnly)).toHaveLength(2);
    const key = `amandoka-magicka.authoring.${service.activeScope()}`;
    localStorage.setItem(key, '{invalid');
    expect(() => service.createAdventure()).toThrowError(/dados foram preservados/);
    expect(localStorage.getItem(key)).toBe('{invalid');
    localStorage.setItem(key, JSON.stringify({ schemaVersion: 2, payload: {} }));
    expect(() => service.createMap()).toThrowError(/versão mais recente/);
  });
});
