import { describe, expect, it } from 'vitest';
import { createBlankAuthoredAdventure, createBlankAuthoredMap, inspectAuthoredAdventure, inspectAuthoredMap, isAuthoredAdventureReadyForTest } from './authoring-content';

const mapId = 'map:test';
const sceneId = 'scene:test';
const map = () => createBlankAuthoredMap(mapId, sceneId, '2026-12-14T12:00:00.000Z');
const adventure = () => createBlankAuthoredAdventure('adventure:test', 'chapter:intro', '2026-12-14T12:00:00.000Z');

describe('authoring content contracts', () => {
  it('accepts a valid map that follows the board engine scene contract', () => {
    const value = map();
    value.scene.terrain.push({ column: 2, row: 3, kind: 'shallow-water', difficult: true });
    value.scene.obstacles.push({ column: 5, row: 5 });
    value.scene.objects.push({ id: 'door:1', name: 'Porta', kind: 'door', position: { column: 4, row: 4 } });
    value.entryPoints.push({ id: 'entry:1', label: 'Entrada', column: 1, row: 1 });
    value.areas.push({ id: 'area:1', label: 'Clareira', description: 'Área inicial', column: 2, row: 2, columns: 3, rows: 3 });
    expect(inspectAuthoredMap(value)).toEqual([]);
  });

  it('rejects invalid scenes, positions, duplicate pins and out of bounds areas', () => {
    const value = map();
    value.scene.columns = 2;
    value.entryPoints = [{ id: 'entry:1', label: 'Entrada', column: 0, row: 0 }, { id: 'entry:1', label: 'Outra', column: 1, row: 1 }];
    value.areas = [{ id: 'area:1', label: 'Área', description: '', column: 14, row: 0, columns: 4, rows: 1 }];
    expect(inspectAuthoredMap(value).join(' ')).toContain('dimensões válidas');
    expect(inspectAuthoredMap(value).join(' ')).toContain('ponto de entrada');
    expect(inspectAuthoredMap(value).join(' ')).toContain('área de interação');
  });

  it('does not throw when imported scene collections contain malformed records', () => {
    const value = map() as unknown as Record<string, unknown>;
    value['scene'] = { formatVersion: 1, id: sceneId, name: 'Quebrado', description: '', columns: 10, rows: 10,
      feetPerCell: 5, terrain: [null], obstacles: [], entities: [], objects: [] };
    expect(inspectAuthoredMap(value).join(' ')).toContain('elementos malformados');
  });

  it('validates chapter map references against the caller supplied map library', () => {
    const value = adventure();
    value.title = 'A trilha';
    value.chapters[0].mapId = mapId;
    expect(inspectAuthoredAdventure(value, new Set([mapId]))).toEqual([]);
    expect(inspectAuthoredAdventure(value, new Set()).join(' ')).toContain('mapa indisponível');
  });

  it('validates narrative lists and chapter connections while allowing draft-only descriptions', () => {
    const value = adventure();
    value.title = 'A trilha';
    value.chapters.push({ id: 'chapter:second', title: 'A travessia', introduction: '', mapId: null });
    value.transitions.push({ id: 'transition:1', fromChapterId: value.chapters[0].id, toChapterId: 'chapter:missing', condition: 'Encontrar a chave.' });
    value.dialogues.push({ id: 'dialogue:1', title: 'Conversa', description: '', speaker: '', lines: '' });
    const issues = inspectAuthoredAdventure(value, new Set());
    expect(issues.join(' ')).toContain('transição referencia um capítulo inválido');
    expect(issues.join(' ')).toContain('Revise o diálogo');
  });

  it('never claims custom descriptive content is executable by the fixed campaign runtime', () => {
    expect(isAuthoredAdventureReadyForTest(adventure(), new Map())).toBe(true);
  });

  it('rejects fields outside the closed adventure and map schemas', () => {
    const authored = adventure() as unknown as Record<string, unknown>;
    authored['script'] = 'return fetch("https://example.invalid")';
    const malformedMap = map() as unknown as Record<string, unknown>;
    (malformedMap['scene'] as Record<string, unknown>)['onEnter'] = 'code';
    expect(inspectAuthoredAdventure(authored, new Map())).toContain('A aventura não segue o formato versionado esperado.');
    expect(inspectAuthoredMap(malformedMap)).toContain('O mapa não segue o formato versionado esperado.');
  });

  it('requires dialogue speaker references to resolve to an NPC in the selected map', () => {
    const value = adventure();
    value.title = 'A trilha';
    value.chapters[0].mapId = mapId;
    value.dialogues.push({ id: 'dialogue:guide', title: 'A guia', description: '', speaker: 'Guia', lines: 'Olá.',
      chapterId: value.chapters[0].id, speakerId: 'npc:missing' });
    expect(inspectAuthoredAdventure(value, new Map([[mapId, map()]] )).join(' ')).toContain('NPC indisponível');
  });
});
