import { ADVENTURE_REWARDS } from '../characters/progression';
import { ADVENTURE_EXECUTABLE_SPELLS } from './magic';
import { ADVENTURE_BOARD_SCENES } from './board-scenes';
import { ADVENTURE_DIALOGUES } from './dialogue';
import { INVESTIGATION_CLUES } from './investigation';
import { isSupportedCreatureId } from './combat-participants';
import { AdventureDefinition, HOLLOW_BELL_ADVENTURE } from './adventure-content';

/** Cross-check authored IDs against the executable domains this adventure is allowed to use. */
export function inspectAdventureContent(adventure: AdventureDefinition = HOLLOW_BELL_ADVENTURE): string[] {
  const issues: string[] = [];
  const unique = (values: readonly string[]) => new Set(values).size === values.length;
  if (adventure.version !== 1 || !adventure.title.trim() || !adventure.premise.trim()) issues.push('Cabeçalho ou versão da aventura inválida.');
  if (!adventure.chapters.length || !unique(adventure.chapters.map((item) => item.id))) issues.push('Capítulos ausentes ou IDs duplicados.');
  for (const chapter of adventure.chapters) {
    if (!chapter.title.trim() || !chapter.introduction.trim() || !ADVENTURE_BOARD_SCENES.some((scene) => scene.id === chapter.sceneId)) {
      issues.push(`Capítulo ${chapter.id} sem texto ou referência de cena válida.`);
    }
  }
  if (!adventure.objectives.length || !unique(adventure.objectives.map((item) => item.id))) issues.push('Objetivos ausentes ou IDs duplicados.');
  if (adventure.dialogueIds.some((id) => !ADVENTURE_DIALOGUES.some((dialogue) => dialogue.id === id))
    || !unique(adventure.dialogueIds)) issues.push('Aventura referencia conversa inexistente ou duplicada.');
  if (adventure.clueIds.some((id) => !INVESTIGATION_CLUES.some((clue) => clue.id === id)) || !unique(adventure.clueIds)) {
    issues.push('Aventura referencia pista inexistente ou duplicada.');
  }
  const rewardIds = Object.values(ADVENTURE_REWARDS).map((reward) => reward.id);
  if (adventure.rewardIds.some((id) => !rewardIds.includes(id)) || !unique(adventure.rewardIds)) issues.push('Aventura referencia recompensa inexistente ou duplicada.');
  if (adventure.supportedMagicIds.some((id) => !(ADVENTURE_EXECUTABLE_SPELLS as readonly string[]).includes(id))
    || !unique(adventure.supportedMagicIds)) issues.push('Aventura libera magia fora da lista executável.');
  if (adventure.supportedClassFeatureIds.some((id) => id !== 'second-wind') || !unique(adventure.supportedClassFeatureIds)) {
    issues.push('Aventura libera característica de classe fora da lista executável.');
  }
  if (!isSupportedCreatureId(adventure.supportedClimaxCreatureId)) issues.push('A criatura do clímax não tem perfil executável.');
  if (!adventure.endings.success.trim() || !adventure.endings.failure.trim()) issues.push('Desfechos de sucesso e falha são obrigatórios.');
  return issues;
}
