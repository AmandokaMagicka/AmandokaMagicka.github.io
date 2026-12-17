import { AuthoredAdventure, AuthoredDialogue, AuthoredMap, AuthoredObjective, inspectAuthoredAdventure } from './authoring-content';

export interface AdventureTestChapter {
  chapterId: string;
  title: string;
  introduction: string;
  map: AuthoredMap | null;
  dialogues: AuthoredDialogue[];
  objectives: AuthoredObjective[];
}

/** A read-only local test projection. It does not create a campaign save or enable unsupported mechanics. */
export interface AdventureTestContent {
  adventureId: string;
  title: string;
  description: string;
  introduction: string;
  chapters: AdventureTestChapter[];
}

export class AdventureTestContentError extends Error {
  constructor(readonly issues: string[]) {
    super(issues.join(' '));
    this.name = 'AdventureTestContentError';
  }
}

export function resolveAdventureTestContent(adventure: AuthoredAdventure, maps: ReadonlyMap<string, AuthoredMap>): AdventureTestContent {
  const issues = inspectAuthoredAdventure(adventure, maps);
  if (issues.length) throw new AdventureTestContentError(issues);
  const chapters = adventure.chapters.map((chapter, index): AdventureTestChapter => ({
    chapterId: chapter.id,
    title: chapter.title,
    introduction: chapter.introduction,
    map: chapter.mapId ? structuredClone(maps.get(chapter.mapId)!) : null,
    dialogues: structuredClone(adventure.dialogues.filter((dialogue) => dialogue.chapterId === chapter.id
      || (dialogue.chapterId == null && index === 0))),
    objectives: structuredClone(adventure.objectives.filter((objective) => objective.chapterId === chapter.id
      || (objective.chapterId == null && index === 0))),
  }));
  return { adventureId: adventure.id, title: adventure.title, description: adventure.description,
    introduction: adventure.introduction, chapters };
}
