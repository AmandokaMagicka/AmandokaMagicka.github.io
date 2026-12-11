import { AdventureBoardScene } from './board';

export interface DialogueConsequence {
  type: 'set-flag';
  flag: string;
  text: string;
}

export interface DialogueChoiceDefinition {
  id: string;
  label: string;
  response: string;
  requiresFlags?: string[];
  excludesFlags?: string[];
  nextNodeId?: string;
  consequence: DialogueConsequence;
}

export interface DialogueNodeDefinition {
  id: string;
  text: string;
  choices: DialogueChoiceDefinition[];
}

export interface AdventureDialogueDefinition {
  id: string;
  sceneId: string;
  npcId: string;
  speakerName: string;
  startNodeId: string;
  nodes: DialogueNodeDefinition[];
}

export interface DialogueConversationProgress {
  nodeId: string;
  completed: boolean;
  visitedNodeIds: string[];
  chosenOptionIds: string[];
}

/** Plain data so conversations and their consequences can be stored by F18-A. */
export interface AdventureDialogueProgress {
  activeNpcId: string | null;
  flags: string[];
  conversations: Record<string, DialogueConversationProgress>;
}

export interface DialogueTransition {
  progress: AdventureDialogueProgress;
  node: DialogueNodeDefinition;
  choice: DialogueChoiceDefinition;
}

export class AdventureDialogueError extends Error {
  constructor(message: string) { super(message); this.name = 'AdventureDialogueError'; }
}

/** First-pass NPC conversations for the two static scenes; mystery deduction remains F14-B. */
export const ADVENTURE_DIALOGUES: readonly AdventureDialogueDefinition[] = [
  {
    id: 'dialogue.grove-guide', sceneId: 'scene.moonlit-grove', npcId: 'grove-guide',
    speakerName: 'Guia da Clareira', startNodeId: 'arrival',
    nodes: [
      { id: 'arrival', text: 'A guia mantém uma lanterna azul coberta. “A mata repete vozes que ainda não foram ditas. O que veio procurar?”', choices: [
        { id: 'ask-whispers', label: 'Perguntar sobre as vozes sob a pedra', response: '“Ouvi um sino vindo debaixo das raízes. Desde então, a lua aparece onde o céu está fechado.”',
          nextNodeId: 'whispers', consequence: { type: 'set-flag', flag: 'grove.heard-whispers', text: 'A guia relatou vozes e um sino sob as raízes.' } },
        { id: 'offer-help', label: 'Oferecer ajuda para vigiar a clareira', response: 'A guia apaga a lanterna. “Então confiarei a você o que não confio aos vivos.”',
          nextNodeId: 'trust', consequence: { type: 'set-flag', flag: 'grove.guide-trust', text: 'A guia aceitou a ajuda do personagem.' } },
        { id: 'leave-guide', label: 'Agradecer e encerrar a conversa', response: 'A guia inclina a cabeça e volta a observar as árvores.',
          consequence: { type: 'set-flag', flag: 'grove.met-guide', text: 'O personagem conversou com a guia da clareira.' } },
      ] },
      { id: 'whispers', text: 'A guia aproxima a voz. “Se ouvir seu próprio nome vindo do altar, não responda.”', choices: [
        { id: 'ask-why', label: 'Perguntar por que não se deve responder', response: '“A última pessoa que respondeu voltou sem sombra.”',
          consequence: { type: 'set-flag', flag: 'grove.knows-warning', text: 'O personagem recebeu o aviso sobre as vozes do altar.' } },
        { id: 'thank-guide', label: 'Guardar o aviso e se despedir', response: 'A guia apaga a lanterna. A luz azul permanece por um instante no ar.',
          consequence: { type: 'set-flag', flag: 'grove.kept-warning', text: 'O personagem guardou o aviso da guia.' } },
      ] },
      { id: 'trust', text: 'A guia examina o rosto do personagem. “A pedra lembra promessas. Não prometa levianamente.”', choices: [
        { id: 'accept-watch', label: 'Aceitar a vigília', response: 'A guia entrega um cordão de cobre frio. “Ele vai vibrar se algo atravessar a pedra.”',
          consequence: { type: 'set-flag', flag: 'grove.watch-promised', text: 'O personagem prometeu vigiar a clareira.' } },
        { id: 'decline-watch', label: 'Recusar a promessa com respeito', response: '“Ao menos não mentiu”, diz a guia, sem guardar rancor.',
          consequence: { type: 'set-flag', flag: 'grove.watch-declined', text: 'O personagem recusou a vigília sem quebrar a confiança.' } },
      ] },
    ],
  },
  {
    id: 'dialogue.crypt-warden', sceneId: 'scene.sunken-crypt', npcId: 'crypt-warden',
    speakerName: 'Guardião da Cripta', startNodeId: 'threshold',
    nodes: [{ id: 'threshold', text: 'O guardião ergue uma mão translúcida. “Os mortos descansam. Diga por que devo abrir a passagem aos vivos.”', choices: [
      { id: 'ask-last-vigil', label: 'Perguntar quem mantém a vigília', response: '“Meu nome foi apagado da pedra. Ainda lembro apenas a última vigília.”',
        consequence: { type: 'set-flag', flag: 'crypt.last-vigil', text: 'O guardião contou que sua memória termina na última vigília.' } },
      { id: 'ask-silence', label: 'Perguntar sobre o silêncio da cripta', response: '“O silêncio protege os nomes. O que ecoa aqui não pertence aos túmulos.”',
        consequence: { type: 'set-flag', flag: 'crypt.heard-warning', text: 'O guardião avisou que algo estranho ecoa na cripta.' } },
      { id: 'appeal-to-guide', label: 'Dizer que a guia da clareira confiou em você', response: 'O guardião baixa a mão. “A vigília ainda é lembrada. Você poderá passar sem profanar os nomes.”',
        requiresFlags: ['grove.guide-trust'],
        consequence: { type: 'set-flag', flag: 'crypt.trusted-by-warden', text: 'A confiança da guia convenceu o guardião a permitir passagem segura.' } },
    ] }],
  },
];

const validId = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9][a-z0-9._-]*$/i.test(value);
const flagUniverse = new Set(ADVENTURE_DIALOGUES.flatMap((dialogue) => dialogue.nodes.flatMap((node) => node.choices.map((choice) => choice.consequence.flag))));

export function createAdventureDialogueProgress(): AdventureDialogueProgress {
  return { activeNpcId: null, flags: [], conversations: Object.create(null) as Record<string, DialogueConversationProgress> };
}

export function findAdventureDialogue(scene: AdventureBoardScene, npcId: string): AdventureDialogueDefinition | undefined {
  return ADVENTURE_DIALOGUES.find((dialogue) => dialogue.sceneId === scene.id && dialogue.npcId === npcId);
}

export function inspectAdventureDialogues(dialogues: readonly AdventureDialogueDefinition[] = ADVENTURE_DIALOGUES): string[] {
  const issues: string[] = [];
  const dialogueIds = new Set<string>(), npcIds = new Set<string>();
  const flags = new Set<string>();
  for (const dialogue of dialogues) {
    if (!dialogue || !validId(dialogue.id) || dialogueIds.has(dialogue.id) || !validId(dialogue.sceneId)
      || !validId(dialogue.npcId) || npcIds.has(dialogue.npcId) || !validId(dialogue.startNodeId)
      || !dialogue.speakerName?.trim() || !Array.isArray(dialogue.nodes) || !dialogue.nodes.length) {
      issues.push('Definição de diálogo inválida ou duplicada.');
      continue;
    }
    dialogueIds.add(dialogue.id); npcIds.add(dialogue.npcId);
    const nodes = new Map<string, DialogueNodeDefinition>();
    const allChoiceIds = new Set<string>();
    for (const node of dialogue.nodes) {
      if (!node || !validId(node.id) || nodes.has(node.id) || !node.text?.trim() || !Array.isArray(node.choices)) {
        issues.push(`${dialogue.id}: nó inválido ou duplicado.`); continue;
      }
      nodes.set(node.id, node);
    }
    if (!nodes.has(dialogue.startNodeId)) issues.push(`${dialogue.id}: nó inicial inexistente.`);
    for (const node of nodes.values()) {
      const choiceIds = new Set<string>();
      if (!node.choices.length || !node.choices.some((choice) => !!choice && !(choice.requiresFlags?.length) && !(choice.excludesFlags?.length))) {
        issues.push(`${dialogue.id}/${node.id}: nó sem escolha padrão disponível.`);
      }
      for (const choice of node.choices) {
        if (!choice || !validId(choice.id) || choiceIds.has(choice.id) || allChoiceIds.has(choice.id) || !choice.label?.trim() || !choice.response?.trim()
          || choice.nextNodeId !== undefined && !nodes.has(choice.nextNodeId)
          || !choice.consequence || choice.consequence.type !== 'set-flag' || !validId(choice.consequence.flag)
          || !choice.consequence.text?.trim()) {
          issues.push(`${dialogue.id}/${node.id}: escolha inválida ou referência quebrada.`); continue;
        }
        choiceIds.add(choice.id); allChoiceIds.add(choice.id); flags.add(choice.consequence.flag);
        if ([...(choice.requiresFlags ?? []), ...(choice.excludesFlags ?? [])].some((flag) => !validId(flag))) {
          issues.push(`${dialogue.id}/${node.id}/${choice.id}: condição de escolha inválida.`);
        }
      }
    }
    const visiting = new Set<string>(), visited = new Set<string>();
    const visit = (nodeId: string): void => {
      if (visiting.has(nodeId)) { issues.push(`${dialogue.id}: o grafo contém um ciclo sem saída.`); return; }
      if (visited.has(nodeId)) return;
      const node = nodes.get(nodeId);
      if (!node) return;
      visiting.add(nodeId);
      for (const choice of node.choices) if (choice?.nextNodeId) visit(choice.nextNodeId);
      visiting.delete(nodeId); visited.add(nodeId);
    };
    if (nodes.has(dialogue.startNodeId)) visit(dialogue.startNodeId);
    if (visited.size !== nodes.size) issues.push(`${dialogue.id}: há nós inacessíveis a partir do início.`);
  }
  for (const dialogue of dialogues) for (const node of dialogue.nodes) for (const choice of node.choices) {
    if (!choice) continue;
    if ([...(choice.requiresFlags ?? [])].some((flag) => !flags.has(flag))
      || [...(choice.excludesFlags ?? [])].some((flag) => !flags.has(flag))) issues.push(`${dialogue.id}/${node.id}: condição referencia consequência inexistente.`);
  }
  return issues;
}

export function validateAdventureDialogueProgress(progress: AdventureDialogueProgress,
  dialogues: readonly AdventureDialogueDefinition[] = ADVENTURE_DIALOGUES): void {
  if (!progress || (progress.activeNpcId !== null && !validId(progress.activeNpcId)) || !Array.isArray(progress.flags)
    || progress.flags.some((flag) => !validId(flag) || !flagUniverse.has(flag)) || new Set(progress.flags).size !== progress.flags.length
    || !progress.conversations || typeof progress.conversations !== 'object' || Array.isArray(progress.conversations)) {
    throw new AdventureDialogueError('Estado serializado de diálogo inválido.');
  }
  const byNpc = new Map(dialogues.map((dialogue) => [dialogue.npcId, dialogue]));
  for (const [npcId, conversation] of Object.entries(progress.conversations)) {
    const dialogue = byNpc.get(npcId);
    if (!dialogue || !conversation || typeof conversation.completed !== 'boolean' || !Array.isArray(conversation.visitedNodeIds)
      || !conversation.visitedNodeIds.length || conversation.visitedNodeIds.some((id) => !dialogue.nodes.some((node) => node.id === id))
      || new Set(conversation.visitedNodeIds).size !== conversation.visitedNodeIds.length
      || !conversation.visitedNodeIds.includes(conversation.nodeId) || !Array.isArray(conversation.chosenOptionIds)
      || conversation.chosenOptionIds.some((id) => !dialogue.nodes.some((node) => node.choices.some((choice) => choice.id === id)))) {
      throw new AdventureDialogueError('Progresso de conversa inválido.');
    }
    if (new Set(conversation.chosenOptionIds).size !== conversation.chosenOptionIds.length) throw new AdventureDialogueError('Uma escolha foi aplicada mais de uma vez.');
  }
  if (progress.activeNpcId && (!byNpc.has(progress.activeNpcId) || !progress.conversations[progress.activeNpcId]
    || progress.conversations[progress.activeNpcId].completed)) throw new AdventureDialogueError('Conversa ativa inconsistente.');
}

export function currentAdventureDialogueNode(progress: AdventureDialogueProgress, dialogue: AdventureDialogueDefinition): DialogueNodeDefinition | undefined {
  const nodeId = progress.conversations[dialogue.npcId]?.nodeId ?? dialogue.startNodeId;
  return dialogue.nodes.find((node) => node.id === nodeId);
}

export function availableAdventureDialogueChoices(progress: AdventureDialogueProgress,
  dialogue: AdventureDialogueDefinition): DialogueChoiceDefinition[] {
  if (progress.conversations[dialogue.npcId]?.completed) return [];
  const flags = new Set(progress.flags);
  return (currentAdventureDialogueNode(progress, dialogue)?.choices ?? []).filter((choice) =>
    (choice.requiresFlags ?? []).every((flag) => flags.has(flag)) && (choice.excludesFlags ?? []).every((flag) => !flags.has(flag)));
}

export function openAdventureDialogue(progress: AdventureDialogueProgress,
  dialogue: AdventureDialogueDefinition): AdventureDialogueProgress {
  validateAdventureDialogueProgress(progress);
  if (progress.activeNpcId) throw new AdventureDialogueError('Feche a conversa atual antes de abordar outra pessoa.');
  if (progress.conversations[dialogue.npcId]?.completed) throw new AdventureDialogueError('Esta conversa já foi concluída.');
  if (!currentAdventureDialogueNode(progress, dialogue)) throw new AdventureDialogueError('A conversa não possui um nó válido.');
  const next = structuredClone(progress);
  const existing = next.conversations[dialogue.npcId];
  if (!existing) next.conversations[dialogue.npcId] = { nodeId: dialogue.startNodeId, completed: false,
    visitedNodeIds: [dialogue.startNodeId], chosenOptionIds: [] };
  next.activeNpcId = dialogue.npcId;
  validateAdventureDialogueProgress(next);
  return next;
}

export function chooseAdventureDialogueOption(progress: AdventureDialogueProgress,
  dialogue: AdventureDialogueDefinition, choiceId: string): DialogueTransition {
  validateAdventureDialogueProgress(progress);
  if (progress.activeNpcId !== dialogue.npcId) throw new AdventureDialogueError('Esta conversa não está ativa.');
  const choice = availableAdventureDialogueChoices(progress, dialogue).find((option) => option.id === choiceId);
  if (!choice) throw new AdventureDialogueError('Escolha indisponível nesta conversa.');
  const next = structuredClone(progress);
  const conversation = next.conversations[dialogue.npcId];
  conversation.chosenOptionIds.push(choice.id);
  if (!next.flags.includes(choice.consequence.flag)) next.flags.push(choice.consequence.flag);
  if (choice.nextNodeId) {
    conversation.nodeId = choice.nextNodeId;
    conversation.visitedNodeIds.push(choice.nextNodeId);
  } else {
    conversation.completed = true;
    next.activeNpcId = null;
  }
  validateAdventureDialogueProgress(next);
  const node = dialogue.nodes.find((item) => item.id === conversation.nodeId);
  if (!node) throw new AdventureDialogueError('A escolha aponta para um nó inexistente.');
  return { progress: next, node, choice: structuredClone(choice) };
}

export function closeAdventureDialogue(progress: AdventureDialogueProgress): AdventureDialogueProgress {
  validateAdventureDialogueProgress(progress);
  if (!progress.activeNpcId) throw new AdventureDialogueError('Não há conversa ativa para fechar.');
  const next = structuredClone(progress);
  next.activeNpcId = null;
  return next;
}

export function isDialogueNpcInScene(scene: AdventureBoardScene, dialogue: AdventureDialogueDefinition): boolean {
  return scene.id === dialogue.sceneId && scene.entities.some((entity) => entity.id === dialogue.npcId && entity.kind === 'npc');
}
