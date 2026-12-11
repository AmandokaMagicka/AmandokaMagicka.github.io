/** Authored adventure data. Rule engines consume IDs; they do not contain this prose. */
export interface AdventureObjectiveDefinition {
  id: string;
  title: string;
  description: string;
}

export interface AdventureChapterDefinition {
  id: string;
  title: string;
  sceneId: string;
  introduction: string;
}

export interface AdventureDefinition {
  id: string;
  version: 1;
  title: string;
  premise: string;
  chapters: readonly AdventureChapterDefinition[];
  objectives: readonly AdventureObjectiveDefinition[];
  dialogueIds: readonly string[];
  clueIds: readonly string[];
  rewardIds: readonly string[];
  supportedMagicIds: readonly string[];
  supportedClassFeatureIds: readonly string[];
  supportedClimaxCreatureId: string;
  endings: { success: string; failure: string };
}

export const HOLLOW_BELL_ADVENTURE: AdventureDefinition = {
  id: 'adventure.hollow-bell', version: 1, title: 'O Eco Sem Nome',
  premise: 'Uma vigília interrompida faz vozes atravessarem o Bosque do Luar. Investigue sem profanar os mortos: a identidade, a motivação e o esconderijo do Eco só aparecem quando as evidências sustentam cada hipótese.',
  chapters: [
    { id: 'arrival', title: 'A vigília sob a lua', sceneId: 'scene.moonlit-grove',
      introduction: 'A Guia da Clareira procura investigadores: um sino toca sob raízes sem que exista torre alguma. A lanterna azul dela projeta uma sombra que não acompanha seus movimentos.' },
    { id: 'investigation', title: 'Nomes guardados', sceneId: 'scene.sunken-crypt',
      introduction: 'O Guardião da Cripta protege lápides apagadas. Vozes emprestam nomes aos vivos; diálogo, observação e perícia podem revelar o que um teste isolado não revelar.' },
    { id: 'climax', title: 'O vigia do sarcófago', sceneId: 'scene.sunken-crypt',
      introduction: 'Sob a pedra, o Eco prende uma vigília antiga. Um Skeleton, cujos valores vêm do perfil SRD auditado, guarda a passagem enquanto a dedução desfaz o vínculo espiritual.' },
  ],
  objectives: [
    { id: 'meet-guide', title: 'Ouvir a Guia da Clareira', description: 'Encontre uma testemunha ou examine os sinais do Altar Lunar.' },
    { id: 'gather-evidence', title: 'Reunir evidências', description: 'Registre pistas sobre identidade, motivação e localização no diário.' },
    { id: 'identify-echo', title: 'Deduzir quem chama e por quê', description: 'Relacione as pistas sem perder evidências numa hipótese incorreta.' },
    { id: 'reach-crypt', title: 'Seguir o eco até a Cripta', description: 'Explore a segunda cena e descubra o sarcófago.' },
    { id: 'survive-warden', title: 'Vencer o vigia', description: 'Conclua o encontro usando ações e criatura suportadas.' },
    { id: 'claim-reward', title: 'Receber a recompensa', description: 'A dedução e o objetivo aplicam XP, moedas e equipamento uma única vez.' },
    { id: 'resolve-adventure', title: 'Concluir a vigília', description: 'Feche a aventura e leia seu desfecho.' },
  ],
  dialogueIds: ['dialogue.grove-guide', 'dialogue.crypt-warden'],
  clueIds: ['witness-without-shadow', 'name-erased-at-vigil', 'names-kept-in-silence', 'bell-below-roots',
    'resonance-toward-coffin', 'guide-at-the-clearing'],
  rewardIds: ['exploration:moon-altar:activated', 'investigation:mystery.hollow-bell:resolved',
    'objective:mystery.hollow-bell:completed', 'objective:mystery.hollow-bell:guardian-defeated'],
  supportedMagicIds: ['spells.fire-bolt', 'spells.sacred-flame', 'spells.cure-wounds', 'spells.healing-word', 'spells.hunters-mark'],
  supportedClassFeatureIds: ['second-wind'],
  supportedClimaxCreatureId: 'monsters.skeleton',
  endings: {
    success: 'O Skeleton cai; o nome lembrado deixa de ecoar como uma prisão. O Guardião retoma a vigília por escolha própria, e a Guia apaga a lanterna azul. A aventura termina em sucesso.',
    failure: 'A vigília não se sustenta: o personagem cai ou abandona o combate. O Eco permanece preso, mas as pistas e o registro de derrota deixam claro o que ocorreu; não há recompensa de conclusão.',
  },
};
