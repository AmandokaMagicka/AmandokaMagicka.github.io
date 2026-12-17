import { describe, expect, it } from 'vitest';
import { createBlankAuthoredAdventure, createBlankAuthoredMap } from './authoring-content';
import { resolveAdventureTestContent } from './adventure-test-session';

describe('local adventure test content', () => {
  it('resolves chapter scenes, map objects, dialogue speakers and objectives without creating mechanics', () => {
    const map = createBlankAuthoredMap('map:grove', 'scene:grove', '2026-12-15T12:00:00.000Z', 'Clareira');
    map.scene.entities.push({ id: 'npc:guide', name: 'Guia', kind: 'npc', size: 'Medium', position: { column: 2, row: 2 } });
    map.scene.objects.push({ id: 'object:altar', name: 'Altar', kind: 'altar', position: { column: 4, row: 4 } });
    const adventure = createBlankAuthoredAdventure('adventure:test', 'chapter:arrival', '2026-12-15T12:00:00.000Z');
    adventure.title = 'A vigília';
    adventure.chapters[0].mapId = map.id;
    adventure.dialogues.push({ id: 'dialogue:guide', title: 'A guardiã', description: '', speaker: 'Guia', lines: 'A lua está baixa.',
      chapterId: adventure.chapters[0].id, speakerId: 'npc:guide' });
    adventure.objectives.push({ id: 'objective:altar', title: 'Examinar o altar', description: 'Observe a inscrição.', chapterId: adventure.chapters[0].id });

    const content = resolveAdventureTestContent(adventure, new Map([[map.id, map]]));

    expect(content.chapters[0].map?.scene.objects[0].name).toBe('Altar');
    expect(content.chapters[0].dialogues[0].speakerId).toBe('npc:guide');
    expect(content.chapters[0].objectives[0].id).toBe('objective:altar');
  });

  it('rejects unresolved map references before opening a local test session', () => {
    const adventure = createBlankAuthoredAdventure('adventure:test', 'chapter:arrival', '2026-12-15T12:00:00.000Z');
    adventure.chapters[0].mapId = 'map:missing';
    expect(() => resolveAdventureTestContent(adventure, new Map())).toThrow(/mapa indisponível/i);
  });
});
