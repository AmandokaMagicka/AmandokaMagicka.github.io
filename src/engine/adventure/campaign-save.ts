import { isSupportedCreatureId } from './combat-participants';
import { AdventureBoardScene, BoardEntity } from './board';
import { AdventureExplorationState, validateAdventureExplorationState } from './exploration';
import { AdventureRuntimeState, validateAdventureRuntimeState } from './runtime';
import { HOLLOW_BELL_ADVENTURE } from './adventure-content';
import { InvestigationHypotheses } from './investigation';

export const ADVENTURE_CAMPAIGN_SAVE_SCHEMA_VERSION = 1;

/** Account-owned, versioned snapshot. Character mechanics remain authoritative in CharacterService. */
export interface AdventureCampaignSaveV1 {
  schemaVersion: 1;
  campaignId: string;
  adventureId: string;
  characterId: string;
  characterUpdatedAt: string;
  savedAt: string;
  currentSceneId: string;
  selectedCreatureId: string;
  runtimeByScene: Record<string, AdventureRuntimeState>;
  explorationByScene: Record<string, AdventureExplorationState>;
  selectedHypotheses: InvestigationHypotheses;
}

export function campaignIdForCharacter(characterId: string): string {
  return `campaign:${characterId}:hollow-bell`;
}

/** Validates the complete save against the current static scene definitions before restore or overwrite. */
export function validateAdventureCampaignSave(value: unknown, characterId: string,
  sceneDefinitions: readonly AdventureBoardScene[], now = Date.now()): value is AdventureCampaignSaveV1 {
  try {
    if (!plainRecord(value) || value['schemaVersion'] !== ADVENTURE_CAMPAIGN_SAVE_SCHEMA_VERSION
      || value['campaignId'] !== campaignIdForCharacter(characterId) || value['characterId'] !== characterId
      || value['adventureId'] !== HOLLOW_BELL_ADVENTURE.id || !isoDate(value['characterUpdatedAt']) || !isoDate(value['savedAt'])
      || Date.parse(value['savedAt'] as string) > now + 60_000 || typeof value['currentSceneId'] !== 'string'
      || typeof value['selectedCreatureId'] !== 'string' || !isSupportedCreatureId(value['selectedCreatureId']) || !plainRecord(value['runtimeByScene'])
      || !plainRecord(value['explorationByScene']) || !validHypotheses(value['selectedHypotheses'])) return false;

    const runtimes = value['runtimeByScene'] as Record<string, unknown>;
    const explorations = value['explorationByScene'] as Record<string, unknown>;
    const definitions = new Map(sceneDefinitions.map((scene) => [scene.id, scene]));
    if (!Object.keys(runtimes).length || !Object.hasOwn(runtimes, value['currentSceneId'] as string)
      || Object.keys(runtimes).some((id) => !definitions.has(id))
      || Object.keys(explorations).length !== Object.keys(runtimes).length
      || Object.keys(runtimes).some((id) => !Object.hasOwn(explorations, id))) return false;

    let activeCombats = 0;
    for (const [sceneId, rawRuntime] of Object.entries(runtimes)) {
      const definition = definitions.get(sceneId)!;
      if (!plainRecord(rawRuntime)) return false;
      const runtime = rawRuntime as unknown as AdventureRuntimeState;
      validateAdventureRuntimeState(runtime);
      if (runtime.adventureId !== `adventure:${characterId}` || runtime.scene.id !== sceneId
        || runtime.campaign?.adventureId !== HOLLOW_BELL_ADVENTURE.id
        || !sameStaticScene(runtime.scene, definition)) return false;
      if (runtime.combat?.status === 'active') activeCombats++;
      if (!validateAdventureExplorationState(definition, explorations[sceneId] as AdventureExplorationState)) return false;
    }
    return activeCombats <= 1 && serializable(value);
  } catch { return false; }
}

function sameStaticScene(saved: AdventureBoardScene, definition: AdventureBoardScene): boolean {
  return saved.formatVersion === definition.formatVersion && saved.id === definition.id && saved.name === definition.name
    && saved.description === definition.description && saved.columns === definition.columns && saved.rows === definition.rows
    && saved.feetPerCell === definition.feetPerCell && JSON.stringify(saved.terrain) === JSON.stringify(definition.terrain)
    && JSON.stringify(saved.obstacles) === JSON.stringify(definition.obstacles)
    && JSON.stringify(saved.objects) === JSON.stringify(definition.objects)
    && sameEntityDefinitions(saved.entities, definition.entities);
}

function sameEntityDefinitions(saved: readonly BoardEntity[], definition: readonly BoardEntity[]): boolean {
  return saved.length === definition.length && saved.every((entity) => {
    const expected = definition.find((candidate) => candidate.id === entity.id);
    return !!expected && entity.kind === expected.kind;
  });
}

function validHypotheses(value: unknown): value is InvestigationHypotheses {
  return plainRecord(value) && ['identity', 'motive', 'location'].every((key) =>
    typeof value[key] === 'string' && (value[key] as string).length <= 100);
}
function isoDate(value: unknown): value is string { return typeof value === 'string' && Number.isFinite(Date.parse(value)); }
function plainRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}
function serializable(value: unknown): boolean { try { return JSON.stringify(value) !== undefined; } catch { return false; } }
