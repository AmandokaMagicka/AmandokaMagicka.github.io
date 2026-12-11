import { HOLLOW_BELL_ADVENTURE } from './adventure-content';

export type AdventureCampaignSignal = 'scene-grove' | 'scene-crypt' | 'dialogue' | 'clue' | 'deduction-wrong'
  | 'deduction-correct' | 'combat-victory' | 'combat-defeat' | 'combat-fled' | 'reward' | 'level-up';
export interface AdventureCampaignEvent { id: string; signal: AdventureCampaignSignal; }
export interface AdventureCampaignState {
  schemaVersion: 1;
  adventureId: string;
  status: 'active' | 'success' | 'failure';
  completedObjectiveIds: string[];
  eventIds: string[];
  wrongDeductionCount: number;
  ending?: 'success' | 'failure';
}

export function createAdventureCampaignState(): AdventureCampaignState {
  return { schemaVersion: 1, adventureId: HOLLOW_BELL_ADVENTURE.id, status: 'active',
    completedObjectiveIds: [], eventIds: [], wrongDeductionCount: 0 };
}

export function validateAdventureCampaignState(state: AdventureCampaignState): void {
  const objectiveIds = new Set(HOLLOW_BELL_ADVENTURE.objectives.map((item) => item.id));
  if (!state || state.schemaVersion !== 1 || state.adventureId !== HOLLOW_BELL_ADVENTURE.id
    || !['active', 'success', 'failure'].includes(state.status) || !Array.isArray(state.completedObjectiveIds)
    || state.completedObjectiveIds.some((id) => !objectiveIds.has(id))
    || new Set(state.completedObjectiveIds).size !== state.completedObjectiveIds.length
    || !Array.isArray(state.eventIds) || state.eventIds.some((id) => typeof id !== 'string' || !id.trim())
    || new Set(state.eventIds).size !== state.eventIds.length || !Number.isSafeInteger(state.wrongDeductionCount)
    || state.wrongDeductionCount < 0 || (state.status === 'active') !== (state.ending === undefined)
    || state.ending !== undefined && state.ending !== state.status) throw new Error('Estado da aventura inválido.');
}

/** Idempotent story progression; failed hypotheses remain recoverable, defeat/flee are explicit endings. */
export function applyAdventureCampaignSignal(state: AdventureCampaignState, event: AdventureCampaignEvent): AdventureCampaignState {
  validateAdventureCampaignState(state);
  if (!event || !/^[a-z0-9][a-z0-9._:-]*$/i.test(event.id) || !['scene-grove', 'scene-crypt', 'dialogue', 'clue',
    'deduction-wrong', 'deduction-correct', 'combat-victory', 'combat-defeat', 'combat-fled', 'reward', 'level-up'].includes(event.signal)) {
    throw new Error('Evento da aventura inválido.');
  }
  if (state.eventIds.includes(event.id) || state.status !== 'active') return structuredClone(state);
  const next = structuredClone(state);
  next.eventIds.push(event.id);
  const done = (id: string) => { if (!next.completedObjectiveIds.includes(id)) next.completedObjectiveIds.push(id); };
  if (event.signal === 'dialogue') done('meet-guide');
  if (event.signal === 'clue') { done('meet-guide'); done('gather-evidence'); }
  if (event.signal === 'deduction-wrong') next.wrongDeductionCount++;
  if (event.signal === 'scene-crypt') done('reach-crypt');
  if (event.signal === 'deduction-correct') {
    done('identify-echo');
    if (next.eventIds.some((id) => id.startsWith('combat-victory:'))) {
      done('survive-warden'); done('resolve-adventure'); next.status = 'success'; next.ending = 'success';
    }
  }
  if (event.signal === 'reward') done('claim-reward');
  if (event.signal === 'level-up') done('claim-reward');
  if (event.signal === 'combat-defeat' || event.signal === 'combat-fled') {
    next.status = 'failure'; next.ending = 'failure';
  } else if (event.signal === 'combat-victory') {
    done('survive-warden');
    if (next.completedObjectiveIds.includes('identify-echo')) {
      done('resolve-adventure'); next.status = 'success'; next.ending = 'success';
    }
  }
  validateAdventureCampaignState(next);
  return next;
}
