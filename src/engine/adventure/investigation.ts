import { AdventureBoardScene } from './board';

export type InvestigationCategory = 'identity' | 'motive' | 'location';
export type InvestigationEvidenceSource =
  | { type: 'dialogue'; flag: string }
  | { type: 'exploration'; sceneId: string; objectId: string; actionId: string }
  | { type: 'check'; sceneId: string; targetId: string; skill: string };

export interface InvestigationClueDefinition {
  id: string;
  title: string;
  text: string;
  categories: InvestigationCategory[];
  sources: InvestigationEvidenceSource[];
}

export interface InvestigationHypothesisOption {
  id: string;
  label: string;
  requiresAnyClueIds: string[];
}

export interface InvestigationHypotheses {
  identity: string;
  motive: string;
  location: string;
}

export interface InvestigationEvidenceRecord {
  clueId: string;
  source: InvestigationEvidenceSource;
  sourceCommandId: string;
}

export interface InvestigationDeductionAttempt {
  commandId: string;
  hypotheses: InvestigationHypotheses;
  correct: boolean;
}

/** JSON-safe investigation state; campaign persistence and account isolation belong to F18-A. */
export interface AdventureInvestigationProgress {
  mysteryId: string;
  clueIds: string[];
  evidence: InvestigationEvidenceRecord[];
  attempts: InvestigationDeductionAttempt[];
  consequence: 'none' | 'echo-alerted' | 'echo-dispersed';
  resolved: boolean;
}

export interface InvestigationCheckDefinition {
  targetId: string;
  skill: 'insight' | 'arcana' | 'investigation';
  difficultyClass: number;
  label: string;
}

export class AdventureInvestigationError extends Error {
  constructor(message: string) { super(message); this.name = 'AdventureInvestigationError'; }
}

export const INVESTIGATION_MYSTERY_ID = 'mystery.hollow-bell';

/** Clues are deliberately acquired through a logged game action before appearing in the journal. */
export const INVESTIGATION_CLUES: readonly InvestigationClueDefinition[] = [
  { id: 'witness-without-shadow', title: 'A testemunha sem sombra',
    text: 'A última pessoa que respondeu ao sino voltou sem sombra. Não era um vivo disfarçado: algo atravessou a noite usando uma voz emprestada.',
    categories: ['identity'], sources: [
      { type: 'dialogue', flag: 'grove.knows-warning' },
      { type: 'exploration', sceneId: 'scene.moonlit-grove', objectId: 'moon-altar', actionId: 'investigate' },
      { type: 'check', sceneId: 'scene.moonlit-grove', targetId: 'grove-guide', skill: 'insight' },
    ] },
  { id: 'name-erased-at-vigil', title: 'O nome apagado na vigília',
    text: 'A inscrição do sarcófago foi raspada de dentro para fora. O Guardião recorda apenas a última vigília, quando ainda havia um nome para proteger.',
    categories: ['identity', 'motive'], sources: [
      { type: 'dialogue', flag: 'crypt.last-vigil' },
      { type: 'exploration', sceneId: 'scene.sunken-crypt', objectId: 'crypt-sarcophagus', actionId: 'open' },
      { type: 'check', sceneId: 'scene.sunken-crypt', targetId: 'crypt-sarcophagus', skill: 'investigation' },
    ] },
  { id: 'names-kept-in-silence', title: 'Nomes guardados no silêncio',
    text: 'O Guardião não teme que os mortos despertem; teme que a coisa que imita suas vozes roube o último nome que ainda os mantém em repouso.',
    categories: ['motive'], sources: [
      { type: 'dialogue', flag: 'crypt.heard-warning' },
      { type: 'check', sceneId: 'scene.sunken-crypt', targetId: 'crypt-warden', skill: 'insight' },
    ] },
  { id: 'bell-below-roots', title: 'O sino sob as raízes',
    text: 'O som não vem da clareira. A vibração sobe de baixo da pedra e percorre as raízes em direção à cripta afundada.',
    categories: ['location'], sources: [
      { type: 'dialogue', flag: 'grove.heard-whispers' },
      { type: 'check', sceneId: 'scene.moonlit-grove', targetId: 'moon-altar', skill: 'arcana' },
    ] },
  { id: 'resonance-toward-coffin', title: 'A ressonância aponta para a pedra selada',
    text: 'O sinal lunar responde a uma vibração abafada sob a cripta. A fonte está junto ao sarcófago, não no altar que a revela.',
    categories: ['location'], sources: [
      { type: 'exploration', sceneId: 'scene.moonlit-grove', objectId: 'moon-altar', actionId: 'activate' },
      { type: 'check', sceneId: 'scene.moonlit-grove', targetId: 'moon-altar', skill: 'arcana' },
    ] },
  { id: 'guide-at-the-clearing', title: 'A Guia estava na clareira',
    text: 'A Guia conhece o sino e permaneceu perto do altar, mas nenhuma evidência a liga ao desaparecimento das sombras.',
    categories: ['identity'], sources: [
      { type: 'dialogue', flag: 'grove.heard-whispers' },
      { type: 'dialogue', flag: 'grove.guide-trust' },
      { type: 'dialogue', flag: 'grove.met-guide' },
    ] },
];

export const INVESTIGATION_HYPOTHESES: Readonly<Record<InvestigationCategory, readonly InvestigationHypothesisOption[]>> = {
  identity: [
    { id: 'nameless-echo', label: 'O Eco Sem Nome, uma presença espiritual presa à vigília', requiresAnyClueIds: ['witness-without-shadow', 'name-erased-at-vigil'] },
    { id: 'grove-guide', label: 'A Guia da Clareira', requiresAnyClueIds: ['guide-at-the-clearing'] },
    { id: 'crypt-warden', label: 'O Guardião da Cripta', requiresAnyClueIds: ['name-erased-at-vigil'] },
  ],
  motive: [
    { id: 'reclaim-name', label: 'Recuperar o nome apagado que o prendia ao mundo', requiresAnyClueIds: ['name-erased-at-vigil', 'names-kept-in-silence'] },
    { id: 'revenge', label: 'Vingar-se dos vivos que profanaram a clareira', requiresAnyClueIds: ['names-kept-in-silence'] },
    { id: 'guard-the-dead', label: 'Manter os mortos dentro dos túmulos', requiresAnyClueIds: ['names-kept-in-silence'] },
  ],
  location: [
    { id: 'crypt-sarcophagus', label: 'No sarcófago selado da Cripta Afundada', requiresAnyClueIds: ['bell-below-roots', 'resonance-toward-coffin', 'name-erased-at-vigil'] },
    { id: 'moon-altar', label: 'No altar lunar do Bosque do Luar', requiresAnyClueIds: ['resonance-toward-coffin'] },
    { id: 'grove-gate', label: 'Atrás do portão em ruínas', requiresAnyClueIds: ['bell-below-roots'] },
  ],
};

export const INVESTIGATION_CHECKS: Readonly<Record<string, InvestigationCheckDefinition>> = {
  'grove-guide': { targetId: 'grove-guide', skill: 'insight', difficultyClass: 12, label: 'Ler o receio da Guia' },
  'moon-altar': { targetId: 'moon-altar', skill: 'arcana', difficultyClass: 12, label: 'Rastrear a ressonância lunar' },
  'crypt-warden': { targetId: 'crypt-warden', skill: 'insight', difficultyClass: 12, label: 'Interpretar o silêncio do Guardião' },
  'crypt-sarcophagus': { targetId: 'crypt-sarcophagus', skill: 'investigation', difficultyClass: 12, label: 'Examinar as marcas do sarcófago' },
};

const CORRECT_HYPOTHESES: InvestigationHypotheses = {
  identity: 'nameless-echo', motive: 'reclaim-name', location: 'crypt-sarcophagus',
};

export function createAdventureInvestigationProgress(): AdventureInvestigationProgress {
  return { mysteryId: INVESTIGATION_MYSTERY_ID, clueIds: [], evidence: [], attempts: [], consequence: 'none', resolved: false };
}

export function validateAdventureInvestigationProgress(progress: AdventureInvestigationProgress): void {
  if (!progress || progress.mysteryId !== INVESTIGATION_MYSTERY_ID || !Array.isArray(progress.clueIds)
    || progress.clueIds.some((id) => !INVESTIGATION_CLUES.some((clue) => clue.id === id))
    || new Set(progress.clueIds).size !== progress.clueIds.length || !Array.isArray(progress.evidence)
    || !Array.isArray(progress.attempts) || !['none', 'echo-alerted', 'echo-dispersed'].includes(progress.consequence)
    || typeof progress.resolved !== 'boolean') throw new AdventureInvestigationError('Estado do diário de investigação inválido.');
  const evidenceIds = new Set<string>();
  for (const evidence of progress.evidence) {
    if (!evidence || !progress.clueIds.includes(evidence.clueId) || evidenceIds.has(evidence.clueId)
      || !validId(evidence.sourceCommandId) || !isAllowedSource(evidence.clueId, evidence.source)) {
      throw new AdventureInvestigationError('Registro de evidência inconsistente.');
    }
    evidenceIds.add(evidence.clueId);
  }
  if (evidenceIds.size !== progress.clueIds.length) throw new AdventureInvestigationError('Uma pista não possui origem registrada.');
  const commandIds = new Set<string>();
  let hasCorrectResolution = false;
  for (const attempt of progress.attempts) {
    if (!attempt || !validId(attempt.commandId) || commandIds.has(attempt.commandId) || typeof attempt.correct !== 'boolean'
      || !attempt.hypotheses || !isRevealedHypothesis(progress, 'identity', attempt.hypotheses.identity)
      || !isRevealedHypothesis(progress, 'motive', attempt.hypotheses.motive)
      || !isRevealedHypothesis(progress, 'location', attempt.hypotheses.location)
      || attempt.correct !== hypothesesMatchTruth(attempt.hypotheses)) {
      throw new AdventureInvestigationError('Histórico de dedução inválido.');
    }
    if (attempt.correct) hasCorrectResolution = true;
    commandIds.add(attempt.commandId);
  }
  if (progress.resolved !== hasCorrectResolution || (progress.resolved ? progress.consequence !== 'echo-dispersed'
    : progress.consequence === 'echo-dispersed')) throw new AdventureInvestigationError('Consequência final não corresponde à solução registrada.');
  if (!progress.resolved && progress.attempts.some((attempt) => !attempt.correct) !== (progress.consequence === 'echo-alerted')) {
    throw new AdventureInvestigationError('Consequência da dedução incorreta está inconsistente.');
  }
}

export function recordInvestigationEvidence(progress: AdventureInvestigationProgress, clueId: string,
  source: InvestigationEvidenceSource, sourceCommandId: string): AdventureInvestigationProgress {
  validateAdventureInvestigationProgress(progress);
  if (progress.resolved) throw new AdventureInvestigationError('O mistério já foi resolvido.');
  if (!validId(sourceCommandId) || !isAllowedSource(clueId, source)) throw new AdventureInvestigationError('A origem não pode revelar esta pista.');
  if (progress.clueIds.includes(clueId)) return structuredClone(progress);
  const next = structuredClone(progress);
  next.clueIds.push(clueId);
  next.evidence.push({ clueId, source: structuredClone(source), sourceCommandId });
  validateAdventureInvestigationProgress(next);
  return next;
}

export function cluesForDialogueFlag(flag: string): InvestigationClueDefinition[] {
  const source: InvestigationEvidenceSource = { type: 'dialogue', flag };
  return INVESTIGATION_CLUES.filter((clue) => clue.sources.some((candidate) => sameSource(candidate, source)));
}

export function cluesForExplorationAction(sceneId: string, objectId: string, actionId: string): InvestigationClueDefinition[] {
  const source: InvestigationEvidenceSource = { type: 'exploration', sceneId, objectId, actionId };
  return INVESTIGATION_CLUES.filter((clue) => clue.sources.some((candidate) => sameSource(candidate, source)));
}

export function checkDefinitionForTarget(targetId: string): InvestigationCheckDefinition | undefined {
  const check = INVESTIGATION_CHECKS[targetId];
  return check ? { ...check } : undefined;
}

export function cluesForInvestigationCheck(scene: AdventureBoardScene, targetId: string,
  skill: string): InvestigationClueDefinition[] {
  const source: InvestigationEvidenceSource = { type: 'check', sceneId: scene.id, targetId, skill };
  return INVESTIGATION_CLUES.filter((clue) => clue.sources.some((candidate) => sameSource(candidate, source)));
}

export function availableInvestigationHypotheses(progress: AdventureInvestigationProgress,
  category: InvestigationCategory): InvestigationHypothesisOption[] {
  validateAdventureInvestigationProgress(progress);
  return INVESTIGATION_HYPOTHESES[category].filter((option) => isRevealedHypothesis(progress, category, option.id))
    .map((option) => ({ ...option, requiresAnyClueIds: [...option.requiresAnyClueIds] }));
}

export function resolveInvestigationDeduction(progress: AdventureInvestigationProgress, hypotheses: InvestigationHypotheses,
  commandId: string): { progress: AdventureInvestigationProgress; correct: boolean; replayed: boolean } {
  validateAdventureInvestigationProgress(progress);
  if (!validId(commandId)) throw new AdventureInvestigationError('A dedução precisa de um identificador de comando.');
  const previous = progress.attempts.find((attempt) => attempt.commandId === commandId);
  if (previous) {
    if (JSON.stringify(previous.hypotheses) !== JSON.stringify(hypotheses)) throw new AdventureInvestigationError('A chave de dedução já foi usada para outra hipótese.');
    return { progress: structuredClone(progress), correct: previous.correct, replayed: true };
  }
  if (progress.resolved) throw new AdventureInvestigationError('O mistério já foi resolvido.');
  if (!hypotheses || !isRevealedHypothesis(progress, 'identity', hypotheses.identity)
    || !isRevealedHypothesis(progress, 'motive', hypotheses.motive)
    || !isRevealedHypothesis(progress, 'location', hypotheses.location)) {
    throw new AdventureInvestigationError('Reúna evidências das três perguntas antes de formular essa dedução.');
  }
  const correct = hypothesesMatchTruth(hypotheses);
  const next = structuredClone(progress);
  next.attempts.push({ commandId, hypotheses: { ...hypotheses }, correct });
  if (correct) { next.resolved = true; next.consequence = 'echo-dispersed'; }
  else next.consequence = 'echo-alerted';
  validateAdventureInvestigationProgress(next);
  return { progress: next, correct, replayed: false };
}

export function clueDefinition(clueId: string): InvestigationClueDefinition | undefined {
  const clue = INVESTIGATION_CLUES.find((item) => item.id === clueId);
  return clue ? { ...clue, categories: [...clue.categories], sources: clue.sources.map((source) => ({ ...source })) } : undefined;
}

function isRevealedHypothesis(progress: AdventureInvestigationProgress, category: InvestigationCategory, id: string): boolean {
  const option = INVESTIGATION_HYPOTHESES[category].find((item) => item.id === id);
  return !!option && option.requiresAnyClueIds.some((clueId) => progress.clueIds.includes(clueId));
}
function hypothesesMatchTruth(hypotheses: InvestigationHypotheses): boolean {
  return hypotheses.identity === CORRECT_HYPOTHESES.identity && hypotheses.motive === CORRECT_HYPOTHESES.motive
    && hypotheses.location === CORRECT_HYPOTHESES.location;
}
function isAllowedSource(clueId: string, source: InvestigationEvidenceSource): boolean {
  const clue = INVESTIGATION_CLUES.find((item) => item.id === clueId);
  return !!clue && validSource(source) && clue.sources.some((candidate) => sameSource(candidate, source));
}
function sameSource(first: InvestigationEvidenceSource, second: InvestigationEvidenceSource): boolean {
  return first.type === second.type && JSON.stringify(first) === JSON.stringify(second);
}
function validSource(source: InvestigationEvidenceSource): boolean {
  if (!source || !['dialogue', 'exploration', 'check'].includes(source.type)) return false;
  if (source.type === 'dialogue') return validId(source.flag);
  if (source.type === 'exploration') return validId(source.sceneId) && validId(source.objectId) && validId(source.actionId);
  return validId(source.sceneId) && validId(source.targetId) && ['insight', 'arcana', 'investigation'].includes(source.skill);
}
function validId(value: unknown): value is string { return typeof value === 'string' && /^[a-z0-9][a-z0-9._:-]*$/i.test(value); }
