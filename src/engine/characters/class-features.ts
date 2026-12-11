import { CharacterRecord } from './character';
import { RecoverableResource } from '../rules/rests';

export interface ClassFeatureContract {
  classId: string;
  feature: string;
  level: number;
  status: 'supported' | 'partial' | 'unavailable';
  reason: string;
}

/** F17-B execution boundary for catalog features through class level 2. */
export const F17B_CLASS_FEATURES: readonly ClassFeatureContract[] = [
  { classId: 'classes.barbarian', feature: 'Rage', level: 1, status: 'unavailable', reason: 'O combate não consome usos de Fúria nem aplica seus bônus defensivos/ofensivos.' },
  { classId: 'classes.barbarian', feature: 'Unarmored Defense', level: 1, status: 'partial', reason: 'A fórmula de CA desarmada é calculável quando selecionada na ficha; a característica não seleciona a fórmula automaticamente.' },
  { classId: 'classes.barbarian', feature: 'Weapon Mastery', level: 1, status: 'unavailable', reason: 'Propriedades mastery não são aplicadas pelos ataques do MVP.' },
  { classId: 'classes.bard', feature: 'Bardic Inspiration', level: 1, status: 'unavailable', reason: 'Inspiração não tem dado/recurso de classe nem reação de aplicação no runtime.' },
  { classId: 'classes.bard', feature: 'Spellcasting', level: 1, status: 'partial', reason: 'Seleção e espaços são persistidos; somente cinco magias pertencem à allowlist de execução da aventura.' },
  { classId: 'classes.cleric', feature: 'Divine Order', level: 1, status: 'unavailable', reason: 'A escolha entre Protector e Thaumaturge não está vinculada a efeitos de ficha/combate.' },
  { classId: 'classes.cleric', feature: 'Spellcasting', level: 1, status: 'partial', reason: 'Seleção e espaços são persistidos; somente cinco magias pertencem à allowlist de execução da aventura.' },
  { classId: 'classes.druid', feature: 'Druidic', level: 1, status: 'unavailable', reason: 'O idioma Druídico não é concedido automaticamente pela classe.' },
  { classId: 'classes.druid', feature: 'Primal Order', level: 1, status: 'unavailable', reason: 'A escolha entre Magician e Warden e seus efeitos não são reconciliados.' },
  { classId: 'classes.druid', feature: 'Spellcasting', level: 1, status: 'partial', reason: 'Seleção e espaços são persistidos; somente cinco magias pertencem à allowlist de execução da aventura.' },
  { classId: 'classes.fighter', feature: 'Fighting Style', level: 1, status: 'unavailable', reason: 'A escolha inicial de talento de estilo e seu efeito não são aplicados em combate.' },
  { classId: 'classes.fighter', feature: 'Second Wind', level: 1, status: 'supported', reason: 'Cura, ação bônus, recurso recuperável, persistência e idempotência são executados no combate.' },
  { classId: 'classes.fighter', feature: 'Weapon Mastery', level: 1, status: 'unavailable', reason: 'Propriedades mastery não são aplicadas pelos ataques do MVP.' },
  { classId: 'classes.monk', feature: 'Martial Arts', level: 1, status: 'unavailable', reason: 'Dado de artes marciais, ataque baseado em Destreza e ataque bônus sem armas não são executados.' },
  { classId: 'classes.monk', feature: "Monk's Focus", level: 2, status: 'unavailable', reason: 'Focus Points são persistidos; Flurry of Blows, Patient Defense e Step of the Wind não são executáveis.' },
  { classId: 'classes.monk', feature: 'Unarmored Defense', level: 1, status: 'partial', reason: 'A fórmula de CA desarmada é calculável quando selecionada na ficha; a característica não seleciona a fórmula automaticamente.' },
  { classId: 'classes.paladin', feature: 'Lay On Hands', level: 1, status: 'unavailable', reason: 'A reserva de cura não é reconciliada nem executada.' },
  { classId: 'classes.paladin', feature: 'Spellcasting', level: 1, status: 'partial', reason: 'Seleção e espaços são persistidos; somente cinco magias pertencem à allowlist de execução da aventura.' },
  { classId: 'classes.paladin', feature: "Paladin's Smite", level: 2, status: 'unavailable', reason: 'As magias concedidas de Smite não pertencem à allowlist executável da aventura.' },
  { classId: 'classes.paladin', feature: 'Weapon Mastery', level: 1, status: 'unavailable', reason: 'Propriedades mastery não são aplicadas pelos ataques do MVP.' },
  { classId: 'classes.ranger', feature: 'Favored Enemy', level: 1, status: 'partial', reason: 'Hunter’s Mark e seus usos gratuitos são concedidos e executáveis; demais efeitos não estão implementados.' },
  { classId: 'classes.ranger', feature: 'Spellcasting', level: 1, status: 'partial', reason: 'Duas magias preparadas e espaços são persistidos; somente cinco magias pertencem à allowlist de execução da aventura.' },
  { classId: 'classes.ranger', feature: 'Weapon Mastery', level: 1, status: 'unavailable', reason: 'Propriedades mastery não são aplicadas pelos ataques do MVP.' },
  { classId: 'classes.rogue', feature: 'Expertise', level: 1, status: 'supported', reason: 'O fluxo de origem admite duas escolhas de perícia proficiente e o motor aplica o dobro do bônus.' },
  { classId: 'classes.rogue', feature: "Thieves' Cant", level: 1, status: 'unavailable', reason: 'A proficiência de idioma não é concedida automaticamente pela classe.' },
  { classId: 'classes.rogue', feature: 'Sneak Attack', level: 1, status: 'unavailable', reason: 'Requisitos de vantagem/aliado, limite de turno e dano adicional não são avaliados pelo combate.' },
  { classId: 'classes.rogue', feature: 'Weapon Mastery', level: 1, status: 'unavailable', reason: 'Propriedades mastery não são aplicadas pelos ataques do MVP.' },
  { classId: 'classes.sorcerer', feature: 'Innate Sorcery', level: 1, status: 'unavailable', reason: 'Usos, duração e modificadores de magia não são aplicados pelo runtime.' },
  { classId: 'classes.sorcerer', feature: 'Spellcasting', level: 1, status: 'partial', reason: 'Seleção e espaços são persistidos; somente cinco magias pertencem à allowlist de execução da aventura.' },
  { classId: 'classes.warlock', feature: 'Eldritch Invocations', level: 1, status: 'partial', reason: 'Escolhas de invocação são catalogadas; requisitos e efeitos não são validados/executados na campanha.' },
  { classId: 'classes.warlock', feature: 'Pact Magic', level: 1, status: 'partial', reason: 'Espaços de pacto e recuperação são persistidos; somente cinco magias pertencem à allowlist da aventura.' },
  { classId: 'classes.wizard', feature: 'Arcane Recovery', level: 1, status: 'unavailable', reason: 'A escolha de espaços recuperados e o uso por descanso longo não estão implementados.' },
  { classId: 'classes.wizard', feature: 'Ritual Adept', level: 1, status: 'unavailable', reason: 'Conjuração ritual sem espaço não é executável.' },
  { classId: 'classes.wizard', feature: 'Spellcasting', level: 1, status: 'partial', reason: 'Seleção e espaços são persistidos; somente cinco magias pertencem à allowlist de execução da aventura.' },
  { classId: 'classes.barbarian', feature: 'Danger Sense', level: 2, status: 'unavailable', reason: 'Salvaguardas contra efeitos visíveis não são encaminhadas pelo combate.' },
  { classId: 'classes.barbarian', feature: 'Reckless Attack', level: 2, status: 'unavailable', reason: 'O combate não mantém a escolha de ataques imprudentes nem a vantagem concedida até o próximo turno.' },
  { classId: 'classes.bard', feature: 'Expertise', level: 2, status: 'unavailable', reason: 'A escolha obrigatória de duas perícias proficientes ainda não é oferecida no avanço de nível.' },
  { classId: 'classes.bard', feature: 'Jack of All Trades', level: 2, status: 'unavailable', reason: 'O motor de testes não recebe o nível de classe para distinguir testes sem proficiência.' },
  { classId: 'classes.cleric', feature: 'Channel Divinity', level: 2, status: 'unavailable', reason: 'O recurso é persistido, mas Divine Spark e Turn Undead ainda não têm efeito executável.' },
  { classId: 'classes.druid', feature: 'Wild Companion', level: 2, status: 'unavailable', reason: 'Find Familiar e invocação de aliados não são efeitos executáveis.' },
  { classId: 'classes.druid', feature: 'Wild Shape', level: 2, status: 'unavailable', reason: 'O recurso é persistido, mas faltam formas de besta e substituição/restauração de estatísticas.' },
  { classId: 'classes.fighter', feature: 'Action Surge', level: 2, status: 'supported', reason: 'Concede uma ação adicional no turno, exceto uma ação Magic; uso recuperável em descanso curto ou longo.' },
  { classId: 'classes.fighter', feature: 'Tactical Mind', level: 2, status: 'unavailable', reason: 'A repetição/aditivo d10 em teste malsucedido e o gasto condicional de Second Wind não estão integrados.' },
  { classId: 'classes.monk', feature: 'Unarmored Movement', level: 2, status: 'unavailable', reason: 'A velocidade de combate ainda não aplica o bônus da característica.' },
  { classId: 'classes.monk', feature: 'Uncanny Metabolism', level: 2, status: 'unavailable', reason: 'Iniciativa não aciona restauração idempotente de Focus e PV uma vez por descanso longo.' },
  { classId: 'classes.paladin', feature: 'Fighting Style', level: 2, status: 'unavailable', reason: 'A escolha de estilo não é solicitada no avanço e os efeitos dos estilos não são consumidos em combate.' },
  { classId: 'classes.ranger', feature: 'Deft Explorer', level: 2, status: 'unavailable', reason: 'A escolha de Expertise obrigatória ainda não é solicitada no avanço de nível.' },
  { classId: 'classes.ranger', feature: 'Fighting Style', level: 2, status: 'unavailable', reason: 'A escolha de estilo não é solicitada no avanço e os efeitos dos estilos não são consumidos em combate.' },
  { classId: 'classes.rogue', feature: 'Cunning Action', level: 2, status: 'partial', reason: 'Dash e Disengage são ações bônus executáveis; Hide permanece indisponível sem estado de esconderijo.' },
  { classId: 'classes.sorcerer', feature: 'Font of Magic', level: 2, status: 'partial', reason: 'Sorcery Points são persistidos; conversão entre pontos e espaços ainda não é oferecida.' },
  { classId: 'classes.sorcerer', feature: 'Metamagic', level: 2, status: 'unavailable', reason: 'As duas opções obrigatórias e suas alterações de conjuração não são executáveis.' },
  { classId: 'classes.warlock', feature: 'Magical Cunning', level: 2, status: 'unavailable', reason: 'O ritual de um minuto e seu uso por descanso longo não têm comando de runtime.' },
  { classId: 'classes.wizard', feature: 'Scholar', level: 2, status: 'unavailable', reason: 'A escolha obrigatória de perícia com Expertise ainda não é solicitada no avanço.' },
] as const;

export function classFeatureContracts(character: Pick<CharacterRecord, 'classProgression'>): ClassFeatureContract[] {
  return F17B_CLASS_FEATURES.filter(feature => (character.classProgression.find(item => item.classId === feature.classId)?.levels ?? 0) >= feature.level)
    .map(feature => ({ ...feature }));
}

/** Adds only resources backed by an executable F17-B effect and preserves spent uses across edits/reloads. */
export function reconcileClassFeatureResources(character: CharacterRecord): CharacterRecord {
  const desired: RecoverableResource[] = [];
  const fighterLevel = level(character, 'fighter');
  if (fighterLevel >= 2) desired.push(resource('classes.fighter:action-surge', 'Action Surge', 1, { shortRest: 1, longRest: 'all' }));
  const clericLevel = level(character, 'cleric');
  if (clericLevel >= 2) desired.push(resource('classes.cleric:channel-divinity', 'Channel Divinity', 2, { shortRest: 1, longRest: 'all' }));
  const monkLevel = level(character, 'monk');
  if (monkLevel >= 2) desired.push(resource('classes.monk:focus-points', "Monk's Focus", monkLevel, { shortRest: 'all', longRest: 'all' }));
  const sorcererLevel = level(character, 'sorcerer');
  if (sorcererLevel >= 2) desired.push(resource('classes.sorcerer:sorcery-points', 'Sorcery Points', sorcererLevel, { longRest: 'all' }));
  const resources = character.resources.filter(item => !item.id.startsWith('class-resource:f17b:'));
  for (const next of desired) {
    const previous = character.resources.find(item => item.id === next.id);
    resources.push(previous ? { ...next, current: remaining(next.maximum, previous.maximum, previous.current) } : next);
  }
  return { ...character, resources };
}

function level(character: Pick<CharacterRecord, 'classProgression'>, cls: string): number {
  return character.classProgression.find(item => item.classId === `classes.${cls}`)?.levels ?? 0;
}
function resource(suffix: string, name: string, maximum: number,
  recovery: { shortRest?: number | 'all'; longRest?: number | 'all' }): RecoverableResource {
  const source = { id: `class:${suffix}`, name };
  return { id: `class-resource:f17b:${suffix}`, name, source, current: maximum, maximum, recovery: { ...recovery, source } };
}
function remaining(maximum: number, previousMaximum: number, previousCurrent: number): number {
  return Math.max(0, Math.min(maximum, maximum - Math.max(0, previousMaximum - previousCurrent)));
}
