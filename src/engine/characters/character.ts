import {
  AbilityName, AbilityScoreSet, BackgroundAbilityIncrease, ABILITY_NAMES, calculateAbilityModifier, effectiveAbilityScore,
} from '../rules/abilities';
import {
  ArmorClassRequest, ArmorClassResult, calculateArmorClass, recalculateHitPointsForConstitution,
  HitPointTrack, getHitDicePool,
} from '../rules/hit-points-armor';
import { ConditionState, createConditionState, validateConditionState } from '../rules/conditions';
import { characterProficiencyBonus, ProficiencyGrant, SkillName, validateProficiencyGrants } from '../rules/proficiencies';
import { RecoverableResource, RestState, createRestState } from '../rules/rests';
import { CatalogCategory, CatalogFile, CatalogManifest } from '../catalog/catalog-types';
import { toEngineClassReference } from '../catalog/catalog-adapters';
import { validateClassSpeciesChoices } from './class-species';
import { CharacterOriginError, getAvailableClassFeatureNames, validateFeatSelection, validateLanguageSelections } from './origins';
import { CharacterAbilityDistributionError, validateCharacterAbilityDistribution } from './ability-distribution';
import { CharacterProficiencyError, validateCharacterProficiencyChoices } from './proficiencies';
import { StartingEquipmentError, validateCharacterStartingEquipment } from './starting-equipment';
import { SpellSelectionError, validateSpellSelectionRules } from './spell-selection';
import { CharacterMiniatureAppearance, createCharacterMiniatureAppearance, validateCharacterMiniatureAppearance } from './miniature-appearance';

export const CHARACTER_FORMAT_VERSION = 1;
export const CHARACTER_STORE_KEY = 'amandoka-magicka.characters';

export type CharacterStatus = 'draft' | 'complete' | 'in-adventure';
export type CharacterAbilityDistributionMethod = 'standard-array' | 'point-buy' | 'random-generation';
export type CharacterCatalogCategory = Extract<CatalogCategory,
  'species' | 'classes' | 'subclasses' | 'backgrounds' | 'feats' | 'languages' | 'equipment' | 'weapons' | 'armor' | 'shields' | 'tools' | 'spells'>;

export interface CharacterCatalogReference {
  id: string;
  category: CharacterCatalogCategory;
  /** Optional grant provenance for feat and language choices; IDs remain catalog references. */
  sources?: Array<{ id: string; name: string }>;
  initialChoice?: boolean;
  choices?: { spellList?: 'Cleric' | 'Druid' | 'Wizard'; lineage?: string; spellAbility?: AbilityName };
}

export interface CharacterCatalogSnapshot {
  formatVersion: number;
  sourceVersion: string;
}

/** Rest-only bookkeeping; current HP, abilities, conditions, and resources stay on CharacterRecord. */
export interface CharacterRestProgress extends Omit<RestState, 'hitPoints' | 'abilities' | 'conditions' | 'resources'> {
  elapsedMinutes: number;
}

export interface CharacterAbilityDistribution {
  method: CharacterAbilityDistributionMethod;
  /** The once-generated 4d6-drop-lowest results; absent until explicitly rolled. */
  generatedScores?: number[];
}

/** Player selections made to satisfy source-specific proficiency choice rules. */
export interface CharacterProficiencyChoice {
  sourceId: string;
  selections: Array<{ kind: 'skill' | 'tool'; target: string; expertise?: boolean }>;
}

export interface ClassProgression {
  classId: string;
  levels: number;
  subclassId?: string;
}

/** A persisted spell known by a character, with its rules source and casting ability. */
export interface CharacterSpell {
  spell: CharacterCatalogReference;
  kind: 'cantrip' | 'prepared' | 'spellbook' | 'feature';
  classFeatureChoice?: 'spell-mastery' | 'signature-spell' | 'mystic-arcanum-6' | 'mystic-arcanum-7' | 'mystic-arcanum-8' | 'mystic-arcanum-9'
    | 'magical-secrets' | 'magical-discovery' | 'blessed-warrior' | 'druidic-warrior'
    | 'divine-order-thaumaturge' | 'primal-order-magician';
  source: { id: string; name: string };
  ability: AbilityName;
  spellList?: string;
  alwaysPrepared?: boolean;
  freeCasting?: { maximum: number; current: number; recovery: 'shortRest' | 'longRest' | 'shortOrLongRest' | 'never' | 'shared'; canUseSpellSlots: boolean; unlimited?: boolean; resourceId?: string };
}

export interface CharacterInventoryItem {
  item: CharacterCatalogReference;
  quantity: number;
  notes?: string;
  source?: { id: string; name: string };
  /** Inventory row units occupying these equipment slots; omitted on legacy records. */
  equippedSlots?: Array<'armor' | 'shield' | 'mainHand' | 'offHand'>;
}

export interface CharacterCurrency { cp: number; sp: number; ep: number; gp: number; pp: number }
export interface CharacterCurrencyGrant { source: { id: string; name: string }; currency: CharacterCurrency }
/** Idempotent campaign wallet changes, expressed in copper pieces. */
export interface CharacterCurrencyTransaction { id: string; copperDelta: number }
export interface CharacterStartingEquipment {
  awarded: boolean;
  classSourceId?: string;
  classPackageId?: string;
  classItemChoices?: Record<string, CharacterCatalogReference>;
  backgroundSourceId?: string;
  backgroundPackageId?: string;
  backgroundItemChoices?: Record<string, CharacterCatalogReference>;
}

export interface CharacterNarrative {
  backstory: string;
  personality: string;
  ideals: string;
  bonds: string;
  flaws: string;
  objectives?: string;
  motivations?: string;
  notes: string;
}

export type CharacterAlignment = 'lawful-good' | 'neutral-good' | 'chaotic-good'
  | 'lawful-neutral' | 'true-neutral' | 'chaotic-neutral'
  | 'lawful-evil' | 'neutral-evil' | 'chaotic-evil' | 'unaligned';

/** Biographical identity is separate from the local account that owns the character. */
export interface CharacterIdentity {
  nickname?: string;
  age?: number;
  gender?: string;
  /** Centimeters. */
  height?: number;
  /** Kilograms. */
  weight?: number;
  appearance?: string;
  alignment?: CharacterAlignment;
}

/** Setup inputs for the F03-D CA calculator. The resulting AC is never persisted. */
export type CharacterArmorClassSetup = Omit<ArmorClassRequest, 'scores' | 'proficiencyGrants'>;

/** A versioned local character record. Missing mechanical choices are valid only while status is draft. */
export interface CharacterRecord {
  id: string;
  name: string;
  status: CharacterStatus;
  experience: number;
  /** Stable IDs of adventure XP rewards already applied; omitted on legacy records. */
  experienceEventIds?: string[];
  species?: CharacterCatalogReference;
  classProgression: ClassProgression[];
  background?: CharacterCatalogReference;
  abilityDistribution?: CharacterAbilityDistribution;
  backgroundAbilityIncrease?: BackgroundAbilityIncrease;
  abilities?: AbilityScoreSet;
  selectedSkills: SkillName[];
  proficiencies: ProficiencyGrant[];
  /** Optional for v1 backwards compatibility; F04-E validates selections and derives source grants. */
  proficiencyChoices?: CharacterProficiencyChoice[];
  /** Expertise/specialization is derived from the existing proficiency grants. */
  feats: CharacterCatalogReference[];
  languages: CharacterCatalogReference[];
  hitPoints?: HitPointTrack;
  armorClassSetup?: CharacterArmorClassSetup;
  movement?: { walk: number; climb?: number; fly?: number; swim?: number; burrow?: number };
  conditions: ConditionState;
  inventory: CharacterInventoryItem[];
  /** Wallet and its source grants are optional for v1 backwards compatibility. */
  currency?: CharacterCurrency;
  currencyGrants?: CharacterCurrencyGrant[];
  currencyTransactions?: CharacterCurrencyTransaction[];
  /** Idempotency keys for loot and other non-currency inventory acquisitions. */
  inventoryEventIds?: string[];
  /** Present on newly created drafts; undefined identifies pre-F04-F records. */
  startingEquipment?: CharacterStartingEquipment;
  equipment: Partial<Record<'armor' | 'shield' | 'mainHand' | 'offHand', CharacterCatalogReference>>;
  spells: CharacterCatalogReference[];
  /** Optional for v1 compatibility; legacy spell references remain readable. */
  spellSelections?: CharacterSpell[];
  resources: RecoverableResource[];
  /** Optional so legacy character JSON remains readable. */
  restProgress?: CharacterRestProgress;
  narrative: CharacterNarrative;
  /** Optional for records predating F04-H. New drafts start with an editable identity block. */
  identity?: CharacterIdentity;
  /** Optional for records predating F05-A; presentation-only and never affects game rules. */
  miniatureAppearance?: CharacterMiniatureAppearance;
  appearanceRef?: string;
  campaignId?: string;
  catalogSnapshot: CharacterCatalogSnapshot;
  createdAt: string;
  updatedAt: string;
}

export interface CharacterStoreV1 {
  formatVersion: 1;
  /** Retained after deletion to prevent an identifier from being reused. */
  reservedIds: string[];
  records: CharacterRecord[];
}

export interface CharacterCatalogIndex {
  manifest: CatalogManifest;
  catalogs: ReadonlyMap<CatalogCategory, CatalogFile>;
}

export class CharacterValidationError extends Error {
  constructor(message: string, readonly code: 'invalid-record' | 'incomplete' | 'missing-reference' | 'incompatible-catalog') {
    super(message);
    this.name = 'CharacterValidationError';
  }
}

export function createCharacterDraft(id: string, name: string, now: string, manifest: CatalogManifest): CharacterRecord {
  if (!validId(id) || !validText(name) || !validDate(now)) throw invalid('Identificador, nome e datas do rascunho são obrigatórios.');
  return {
    id, name: name.trim(), status: 'draft', experience: 0, classProgression: [], selectedSkills: [], proficiencies: [], proficiencyChoices: [],
    feats: [], languages: [], conditions: createConditionState(id), inventory: [], currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
    currencyGrants: [], startingEquipment: { awarded: false }, equipment: {}, spells: [], spellSelections: [], resources: [],
    narrative: { backstory: '', personality: '', ideals: '', bonds: '', flaws: '', objectives: '', motivations: '', notes: '' },
    identity: {},
    miniatureAppearance: createCharacterMiniatureAppearance(),
    catalogSnapshot: { formatVersion: manifest.formatVersion, sourceVersion: manifest.sourceVersion }, createdAt: now, updatedAt: now,
  };
}

export function getCharacterLevel(character: Pick<CharacterRecord, 'classProgression'>): number {
  if (!Array.isArray(character.classProgression)) return 0;
  return character.classProgression.reduce((total, item) => total + (Number.isInteger(item?.levels) ? item.levels : 0), 0);
}

export function getCharacterProficiencyBonus(character: Pick<CharacterRecord, 'classProgression'>): number | null {
  const level = getCharacterLevel(character);
  return level > 0 && level <= 20 ? characterProficiencyBonus(level) : null;
}

export interface CharacterSpellcastingStats {
  source: { id: string; name: string };
  ability: AbilityName;
  abilityModifier: number;
  saveDC: number;
  attackBonus: number;
}

/** Derived per source so racial/feat/class magic may use different casting abilities. */
export function getCharacterSpellcastingStats(character: Pick<CharacterRecord, 'classProgression' | 'abilities' | 'spellSelections'>): CharacterSpellcastingStats[] {
  if (!character.abilities) return [];
  const proficiencyBonus = getCharacterProficiencyBonus(character);
  if (proficiencyBonus === null) return [];
  const sources = new Map<string, CharacterSpell>();
  for (const spell of character.spellSelections ?? []) {
    const existing = sources.get(spell.source.id);
    if (existing && existing.ability !== spell.ability) {
      throw new CharacterValidationError(`A fonte ${spell.source.name} possui atributos de conjuração conflitantes.`, 'invalid-record');
    }
    sources.set(spell.source.id, spell);
  }
  return [...sources.values()].map(({ source, ability }) => {
    const abilityModifier = calculateAbilityModifier(effectiveAbilityScore(character.abilities![ability]));
    return { source: { ...source }, ability, abilityModifier, saveDC: 8 + proficiencyBonus + abilityModifier,
      attackBonus: proficiencyBonus + abilityModifier };
  });
}

export function getCharacterHitDice(character: Pick<CharacterRecord, 'hitPoints'>) {
  if (!character.hitPoints) return [];
  return getHitDicePool(character.hitPoints);
}

export function getCharacterSpecializations(character: Pick<CharacterRecord, 'proficiencies'>): SkillName[] {
  return [...new Set(character.proficiencies.flatMap((grant) => grant.kind === 'skill' && grant.rank === 'expertise' ? [grant.target] : []))];
}

export function getCharacterArmorClass(character: CharacterRecord): ArmorClassResult | null {
  if (!character.abilities || !character.armorClassSetup) return null;
  return calculateArmorClass({ ...character.armorClassSetup, scores: character.abilities, proficiencyGrants: character.proficiencies });
}

export function isCatalogSnapshotCompatible(character: Pick<CharacterRecord, 'catalogSnapshot'>, manifest: CatalogManifest): boolean {
  return character.catalogSnapshot.formatVersion === manifest.formatVersion
    && character.catalogSnapshot.sourceVersion === manifest.sourceVersion;
}

export function validateCharacter(value: unknown, index: CharacterCatalogIndex, requireComplete = false, allowRuleWarnings = false): CharacterRecord {
  if (!isRecord(value) || !validId(value['id']) || !validText(value['name']) || !['draft', 'complete', 'in-adventure'].includes(value['status'] as string)
      || !Number.isSafeInteger(value['experience']) || (value['experience'] as number) < 0
      || !Array.isArray(value['classProgression']) || !Array.isArray(value['selectedSkills']) || !Array.isArray(value['proficiencies'])
      || !Array.isArray(value['feats']) || !Array.isArray(value['languages']) || !Array.isArray(value['inventory'])
      || !isRecord(value['equipment']) || !Array.isArray(value['spells']) || !Array.isArray(value['resources'])
      || !isRecord(value['conditions']) || !isRecord(value['narrative']) || !isRecord(value['catalogSnapshot'])
      || value['identity'] !== undefined && !isRecord(value['identity'])
      || value['miniatureAppearance'] !== undefined && !isRecord(value['miniatureAppearance'])
      || !Number.isInteger(value['catalogSnapshot']['formatVersion']) || !validText(value['catalogSnapshot']['sourceVersion'])
      || !validDate(value['createdAt']) || !validDate(value['updatedAt']) || Date.parse(value['updatedAt'] as string) < Date.parse(value['createdAt'] as string)) {
    throw invalid('Registro de personagem inválido.');
  }

  const character = value as unknown as CharacterRecord;
  if (character.experienceEventIds !== undefined && (!Array.isArray(character.experienceEventIds)
    || character.experienceEventIds.some((id) => !validId(id))
    || new Set(character.experienceEventIds).size !== character.experienceEventIds.length)) {
    throw invalid('Histórico de recompensas de experiência inválido.');
  }
  validateCharacterIdentity(character, false);
  if (character.miniatureAppearance !== undefined) {
    try { validateCharacterMiniatureAppearance(character.miniatureAppearance); }
    catch { throw invalid('Configuração visual da miniatura inválida.'); }
  }
  if (character.classProgression.some((entry) => !isRecord(entry) || !validText(entry['classId']) || !Number.isSafeInteger(entry['levels'])
      || (entry['levels'] as number) < 1 || (entry['levels'] as number) > 20
      || (entry['subclassId'] !== undefined && !validText(entry['subclassId'])))
      || new Set(character.classProgression.map((entry) => entry.classId)).size !== character.classProgression.length) throw invalid('Progressão por classe inválida ou duplicada.');
  if (!isStringList(character.selectedSkills) || !character.feats.every((ref) => validCatalogRef(ref) && ref.category === 'feats')
    || !character.languages.every((ref) => validCatalogRef(ref) && ref.category === 'languages')
    || !character.spells.every((ref) => validCatalogRef(ref) && ref.category === 'spells')
    || character.species !== undefined && (!validCatalogRef(character.species) || character.species.category !== 'species')
    || character.background !== undefined && (!validCatalogRef(character.background) || character.background.category !== 'backgrounds')
    || new Set(character.selectedSkills).size !== character.selectedSkills.length) throw invalid('Escolhas de catálogo inválidas.');
  if (character.species?.choices && (character.species.choices.lineage !== undefined && !validText(character.species.choices.lineage)
    || character.species.choices.spellAbility !== undefined && !(ABILITY_NAMES as readonly string[]).includes(character.species.choices.spellAbility))) throw invalid('Escolhas mágicas de espécie inválidas.');
  if (character.spellSelections !== undefined && (!Array.isArray(character.spellSelections)
    || character.spellSelections.some((selection) => !isRecord(selection) || !validCatalogRef(selection['spell'])
      || selection['spell']['category'] !== 'spells' || !['cantrip', 'prepared', 'spellbook', 'feature'].includes(selection['kind'] as string)
      || !isRecord(selection['source']) || !validText(selection['source']['id']) || !validText(selection['source']['name'])
      || !(ABILITY_NAMES as readonly unknown[]).includes(selection['ability'])
      || selection['classFeatureChoice'] !== undefined && !['spell-mastery','signature-spell','mystic-arcanum-6','mystic-arcanum-7','mystic-arcanum-8','mystic-arcanum-9','magical-secrets','magical-discovery','blessed-warrior','druidic-warrior','divine-order-thaumaturge','primal-order-magician'].includes(selection['classFeatureChoice'] as string)
      || selection['alwaysPrepared'] !== undefined && typeof selection['alwaysPrepared'] !== 'boolean'
      || selection['spellList'] !== undefined && !validText(selection['spellList'])
      || selection['freeCasting'] !== undefined && (!isRecord(selection['freeCasting'])
        || !Number.isSafeInteger(selection['freeCasting']['maximum']) || (selection['freeCasting']['maximum'] as number) < 0
        || !Number.isSafeInteger(selection['freeCasting']['current']) || (selection['freeCasting']['current'] as number) < 0
        || (selection['freeCasting']['current'] as number) > (selection['freeCasting']['maximum'] as number)
        || !['shortRest','longRest','shortOrLongRest','never','shared'].includes(selection['freeCasting']['recovery'] as string)
        || selection['freeCasting']['resourceId'] !== undefined && (!validText(selection['freeCasting']['resourceId']) || selection['freeCasting']['recovery'] !== 'shared')
        || selection['freeCasting']['recovery'] === 'shared' && selection['freeCasting']['resourceId'] === undefined
        || selection['freeCasting']['unlimited'] !== undefined && typeof selection['freeCasting']['unlimited'] !== 'boolean'
        || selection['freeCasting']['unlimited'] === true && ((selection['freeCasting']['maximum'] as number) !== 0 || (selection['freeCasting']['current'] as number) !== 0)
        || selection['freeCasting']['unlimited'] !== true && (selection['freeCasting']['maximum'] as number) < 1
        || typeof selection['freeCasting']['canUseSpellSlots'] !== 'boolean'))
    || new Set(character.spellSelections.map((selection) => `${selection.spell.id}|${selection.source.id}|${selection.kind}`)).size !== character.spellSelections.length)) {
    throw invalid('Seleções de magia inválidas.');
  }
  for (const reference of [...character.feats, ...character.languages]) {
    if (reference.sources !== undefined && (!Array.isArray(reference.sources) || reference.sources.some((source) =>
      !isRecord(source) || !validText(source['id']) || !validText(source['name']))
      || new Set(reference.sources.map((source) => source.id)).size !== reference.sources.length)) {
      throw invalid('Fontes de talentos ou idiomas inválidas.');
    }
    if (reference.initialChoice !== undefined && typeof reference.initialChoice !== 'boolean') throw invalid('Origem da seleção de idioma inválida.');
    if (reference.choices !== undefined && (!isRecord(reference.choices)
      || reference.choices['spellList'] !== undefined && !['Cleric', 'Druid', 'Wizard'].includes(reference.choices['spellList'] as string))) {
      throw invalid('Escolhas associadas ao talento inválidas.');
    }
  }
  if (new Set(character.languages.map((reference) => reference.id)).size !== character.languages.length) throw invalid('Idiomas duplicados.');
  if (new Set(character.feats.map((reference) => reference.id)).size !== character.feats.length
    && character.feats.some((reference) => !['feats.magic-initiate', 'feats.skilled', 'feats.ability-score-improvement'].includes(reference.id))) {
    throw invalid('Talento não repetível duplicado.');
  }
  if (character.status === 'in-adventure' && !validId(character.campaignId)) throw invalid('Personagem em aventura exige uma campanha vinculada.');
  if (character.status !== 'in-adventure' && character.campaignId !== undefined) throw invalid('Campanha só pode ser vinculada ao estado em aventura.');
  validateReferences(character, index);
  if (character.spellSelections?.length && !allowRuleWarnings) {
    try { validateSpellSelectionRules(character.spellSelections, character.classProgression,
      index.catalogs.get('spells')?.records ?? [], requireComplete || character.status !== 'draft', index.catalogs.get('classes')?.records ?? []); }
    catch (error) {
      if (error instanceof SpellSelectionError) throw new CharacterValidationError(error.message, error.code === 'incomplete' ? 'incomplete' : 'invalid-record');
      throw error;
    }
  }
  validateCharacterState(character);
  try {
    validateCharacterAbilityDistribution(character, index, requireComplete || character.status !== 'draft');
  } catch (error) {
    if (!allowRuleWarnings) {
      if (error instanceof CharacterAbilityDistributionError) {
        throw new CharacterValidationError(error.message, error.code === 'incomplete' ? 'incomplete' : 'invalid-record');
      }
      if (error instanceof Error) throw new CharacterValidationError(error.message, 'invalid-record');
      throw new CharacterValidationError('Distribuição de atributos inválida.', 'invalid-record');
    }
  }
  if (!allowRuleWarnings) {
    validateCharacterFeatChoices(character, index, !requireComplete && character.status === 'draft');
    validateCharacterLanguageChoices(character, index);
  }
  {
    try { if (!allowRuleWarnings) validateCharacterProficiencyChoices(character, index, requireComplete || character.status !== 'draft'); }
    catch (error) {
      if (error instanceof CharacterProficiencyError) throw new CharacterValidationError(error.message, error.code === 'incomplete' ? 'incomplete' : 'invalid-record');
      throw error;
    }
  }
  try { if (!allowRuleWarnings) validateCharacterStartingEquipment(character, index, requireComplete || character.status !== 'draft'); }
  catch (error) {
    if (error instanceof StartingEquipmentError) throw new CharacterValidationError(error.message,
      error.code === 'incomplete' ? 'incomplete' : error.code === 'missing-reference' ? 'missing-reference' : 'invalid-record');
    throw error;
  }
  if (!allowRuleWarnings && (requireComplete || character.status !== 'draft')) validatePlayableCharacter(character, index);
  else if (!allowRuleWarnings) {
    const issue = validateClassSpeciesChoices(character, index);
    if (issue) throw new CharacterValidationError(issue.message, issue.code);
  }
  return character;
}

export function validatePlayableCharacter(character: CharacterRecord, index: CharacterCatalogIndex): void {
  validateCharacterIdentity(character, true);
  validateRequiredFeatSpells(character, index);
  if (character.species && ['species.elf','species.gnome','species.tiefling'].includes(character.species.id)
    && (!character.species.choices?.lineage || !character.species.choices.spellAbility)) {
    throw new CharacterValidationError('Escolha a linhagem e o atributo de conjuração da espécie.', 'incomplete');
  }
  const classSpeciesIssue = validateClassSpeciesChoices(character, index, true);
  if (classSpeciesIssue) {
    const message = classSpeciesIssue.code === 'incomplete'
      ? `Rascunho incompleto: ${classSpeciesIssue.message}`
      : classSpeciesIssue.message;
    throw new CharacterValidationError(message, classSpeciesIssue.code);
  }
  if (!validText(character.name) || !Number.isSafeInteger(character.experience) || character.experience < 0
    || !character.species || !character.background || !character.abilities || !character.hitPoints || !character.armorClassSetup
    || !character.movement || getCharacterLevel(character) < 1 || getCharacterLevel(character) > 20) {
    throw new CharacterValidationError('Rascunho incompleto: faltam origem, classe, atributos, PV, CA ou deslocamento.', 'incomplete');
  }
  const skillGrants = character.proficiencies.filter((grant) => grant.kind === 'skill' && grant.rank !== 'half');
  const savingThrowGrants = character.proficiencies.filter((grant) => grant.kind === 'saving-throw');
  const hasOriginFeat = character.feats.some((reference) => index.catalogs.get('feats')?.records
    .some((feat) => feat.id === reference.id && feat.mechanics['type'] === 'Origin'));
  if (new Set(skillGrants.map((grant) => grant.kind === 'skill' ? grant.target : '')).size < 2
    || new Set(savingThrowGrants.map((grant) => grant.kind === 'saving-throw' ? grant.target : '')).size < 2
    || !hasOriginFeat || character.languages.length < 3
    || !character.languages.some((language) => language.id === 'languages.common')
    || character.inventory.length < 1 && !character.currencyGrants?.some((grant) => Object.values(grant.currency).some((amount) => amount > 0))) {
    throw new CharacterValidationError('Rascunho incompleto: selecione perícias, salvaguardas, um talento, equipamento inicial e três idiomas (incluindo Comum).', 'incomplete');
  }
  if (character.languages.some((language) => language.initialChoice)
    && (character.languages.filter((language) => language.initialChoice).length !== 3
      || !character.languages.some((language) => language.id === 'languages.common' && language.initialChoice === true)
      || character.languages.filter((language) => language.initialChoice).some((language) => {
        const record = index.catalogs.get('languages')?.records.find((item) => item.id === language.id);
        return record?.mechanics['languageCategory'] !== 'standard';
      }))) {
    throw new CharacterValidationError('Idiomas iniciais devem ser Comum e dois idiomas padrão.', 'incomplete');
  }
  if (character.languages.some((language) => language.sources !== undefined || language.initialChoice !== undefined)
    && character.languages.filter((language) => language.initialChoice === true).length !== 3) {
    throw new CharacterValidationError('Registre as três escolhas iniciais de idioma e suas fontes.', 'incomplete');
  }
  if (character.classProgression.reduce((sum, item) => sum + item.levels, 0) !== character.hitPoints.levels.length) {
    throw new CharacterValidationError('A progressão de classe e a trilha de PV divergem.', 'invalid-record');
  }
  for (const ability of ABILITY_NAMES) {
    const state = character.abilities[ability];
    effectiveAbilityScore(state);
    if (state.base < 3 || state.base > 20) throw new CharacterValidationError('Valor base de atributo fora dos limites de criação do SRD.', 'incomplete');
    calculateAbilityModifier(effectiveAbilityScore(state));
  }
  validateProficiencyGrants(character.proficiencies);
  const totalByClass = new Map<string, number>();
  for (const entry of character.classProgression) {
    const record = index.catalogs.get('classes')?.records.find((item) => item.id === entry.classId);
    if (!record) throw new CharacterValidationError(`Classe inexistente: ${entry.classId}.`, 'missing-reference');
    const engineClassId = toEngineClassReference(record).id;
    totalByClass.set(engineClassId, (totalByClass.get(engineClassId) ?? 0) + entry.levels);
  }
  const startingClass = index.catalogs.get('classes')?.records.find((record) => record.id === character.classProgression[0].classId);
  const requiredSavingThrows = startingClass ? readClassSavingThrows(startingClass.mechanics['saving_throws']) : null;
  const grantedSavingThrows = new Set(savingThrowGrants.flatMap((grant) => grant.kind === 'saving-throw' ? [grant.target] : []));
  if (!requiredSavingThrows || requiredSavingThrows.length !== 2 || requiredSavingThrows.some((ability) => !grantedSavingThrows.has(ability))) {
    throw new CharacterValidationError('As proficiências em salvaguardas da classe inicial precisam corresponder ao catálogo.', 'incomplete');
  }
  const hpByClass = new Map<string, number>();
  for (const entry of character.hitPoints.hitDiceAllocations) hpByClass.set(entry.classId, entry.levels);
  if (totalByClass.size !== hpByClass.size || [...totalByClass].some(([id, levels]) => hpByClass.get(id) !== levels)) {
    throw new CharacterValidationError('Alocações de Dados de Vida não correspondem à progressão por classe.', 'invalid-record');
  }
  getCharacterArmorClass(character);
  if (!character.movement || Object.entries(character.movement).some(([key, speed]) => key !== 'walk' && !['climb', 'fly', 'swim', 'burrow'].includes(key)
    || !Number.isSafeInteger(speed) || (speed as number) < 0) || !Number.isSafeInteger(character.movement.walk) || character.movement.walk < 0) {
    throw invalid('Deslocamento inválido.');
  }
}

function validateRequiredFeatSpells(character: CharacterRecord, index: CharacterCatalogIndex): void {
  for (const feat of character.feats.filter(item => item.id === 'feats.magic-initiate')) {
    const list = feat.choices?.spellList;
    if (!list) throw new CharacterValidationError('Magic Initiate exige lista de magia válida.', 'incomplete');
    const sourceId = 'grant:feat:magic-initiate';
    const spells = (character.spellSelections ?? []).filter(item => (item.source.id === sourceId || item.source.id.startsWith(`${sourceId}:`)) && item.spellList === list);
    if (spells.length !== 3) throw new CharacterValidationError(`Magic Initiate (${list}) exige dois truques e uma magia de 1º círculo.`, 'incomplete');
    const levels = spells.map(selection => index.catalogs.get('spells')?.records.find(record => record.id === selection.spell.id)?.mechanics['level']);
    if (levels.filter(level => level === 0).length !== 2 || levels.filter(level => level === 1).length !== 1
      || spells.some(selection => !selection.alwaysPrepared && levels[spells.indexOf(selection)] === 1)
      || spells.some(selection => selection.ability !== spells[0].ability)) {
      throw new CharacterValidationError(`Escolhas de magia de Magic Initiate (${list}) estão incompletas ou incompatíveis.`, 'incomplete');
    }
    const grantedSpell = spells.find((selection, position) => levels[position] === 1)!;
    if (!grantedSpell.freeCasting || grantedSpell.freeCasting.maximum !== 1 || grantedSpell.freeCasting.recovery !== 'longRest'
      || !grantedSpell.freeCasting.canUseSpellSlots) throw new CharacterValidationError('A magia de 1º círculo de Magic Initiate exige uma conjuração gratuita por descanso longo e pode usar espaços.', 'incomplete');
  }
}

export function isCharacterPlayable(value: unknown, index: CharacterCatalogIndex): boolean {
  if (!isRecord(value) || value['status'] === 'draft' || !isRecord(value['hitPoints'])
    || (value['hitPoints']['current'] as number) < 1 || value['hitPoints']['dead'] === true) return false;
  try {
    validateCharacter(value, index, true);
    return true;
  } catch {
    return false;
  }
}

function validateCharacterState(character: CharacterRecord): void {
  if (!validSkillList(character.selectedSkills) || character.proficiencies.some((grant) => !grant || typeof grant !== 'object')) throw invalid('Perícias ou proficiências inválidas.');
  validateProficiencyGrants(character.proficiencies);
  validateConditionState(character.conditions);
  if (character.conditions.creatureId !== character.id) throw invalid('Condições devem pertencer ao identificador permanente do personagem.');
  if (character.hitPoints) recalculateHitPointsForConstitution(character.hitPoints, character.hitPoints.constitutionModifier);
  if (character.abilities) for (const ability of ABILITY_NAMES) effectiveAbilityScore(character.abilities[ability]);
  if (character.movement !== undefined && (!isRecord(character.movement) || Object.entries(character.movement).some(([key, speed]) =>
    !['walk', 'climb', 'fly', 'swim', 'burrow'].includes(key) || !Number.isSafeInteger(speed) || (speed as number) < 0))) throw invalid('Deslocamento inválido.');
  for (const item of character.inventory) if (!isRecord(item) || !validCatalogRef(item['item']) || !Number.isSafeInteger(item['quantity']) || (item['quantity'] as number) < 1) throw invalid('Item de inventário inválido.');
  if (character.inventoryEventIds !== undefined && (!Array.isArray(character.inventoryEventIds)
    || character.inventoryEventIds.some((id) => !validId(id)) || new Set(character.inventoryEventIds).size !== character.inventoryEventIds.length)) {
    throw invalid('Histórico de aquisições de inventário inválido.');
  }
  if (character.currencyTransactions !== undefined && (!Array.isArray(character.currencyTransactions)
    || character.currencyTransactions.some((entry) => !isRecord(entry) || !validId(entry['id']) || !Number.isSafeInteger(entry['copperDelta']))
    || new Set(character.currencyTransactions.map((entry) => entry.id)).size !== character.currencyTransactions.length)) {
    throw invalid('Histórico de transações monetárias inválido.');
  }
  const equipmentCategories = { armor: 'armor', shield: 'shields', mainHand: null, offHand: null } as const;
  for (const [slot, ref] of Object.entries(character.equipment)) {
    if (!Object.hasOwn(equipmentCategories, slot) || ref !== undefined && (!validCatalogRef(ref)
      || equipmentCategories[slot as keyof typeof equipmentCategories] !== null && ref.category !== equipmentCategories[slot as keyof typeof equipmentCategories]
      || equipmentCategories[slot as keyof typeof equipmentCategories] === null && !['weapons', 'equipment', 'tools'].includes(ref.category))) {
      throw invalid('Equipamento referenciado inválido.');
    }
  }
  for (const resource of character.resources) {
    if (!validId(resource.id) || !validText(resource.name) || !Number.isSafeInteger(resource.current) || !Number.isSafeInteger(resource.maximum)
      || resource.maximum < 0 || resource.current < 0 || resource.current > resource.maximum || !validId(resource.source?.id)
      || !validText(resource.source?.name) || !validId(resource.recovery?.source?.id) || !validText(resource.recovery?.source?.name)
      || ['shortRest', 'longRest'].some((key) => {
        const amount = resource.recovery?.[key as 'shortRest' | 'longRest'];
        return amount !== undefined && amount !== 'all' && (!Number.isSafeInteger(amount) || amount < 0 || amount > resource.maximum);
      })) throw invalid('Recurso recuperável inválido.');
  }
  if (character.restProgress !== undefined) {
    const progress = character.restProgress;
    if (!isRecord(progress) || !Number.isSafeInteger(progress.elapsedMinutes) || progress.elapsedMinutes < 0
      || progress.elapsedMinutes > 1_000_000_000 || !character.hitPoints || !character.abilities) {
      throw invalid('Progresso de descanso incompatível com os dados do personagem.');
    }
    try {
      createRestState({ hitPoints: character.hitPoints, abilities: character.abilities, conditions: character.conditions,
        resources: character.resources, abilityReductions: progress.abilityReductions,
        hitPointMaximumReductions: progress.hitPointMaximumReductions,
        lastLongRestCompletedAt: progress.lastLongRestCompletedAt, appliedRestIds: progress.appliedRestIds });
    } catch { throw invalid('Progresso de descanso inválido.'); }
  }
  const narrative = character.narrative;
  if (!['backstory', 'personality', 'ideals', 'bonds', 'flaws', 'objectives', 'motivations', 'notes'].every((field) => {
    const value = narrative[field as keyof CharacterNarrative];
    return value === undefined && ['objectives', 'motivations'].includes(field) || typeof value === 'string';
  })) throw invalid('Informações narrativas inválidas.');
  if (character.appearanceRef !== undefined && (!validText(character.appearanceRef) || /^data:image\//i.test(character.appearanceRef))) throw invalid('Referência de aparência inválida.');
}

function validateCharacterIdentity(character: CharacterRecord, requireComplete: boolean): void {
  const identity = character.identity;
  if (identity === undefined) return; // Completed records from before F04-H remain valid.
  const textFields = ['nickname', 'gender', 'appearance'] as const;
  if (textFields.some((field) => identity[field] !== undefined
      && (typeof identity[field] !== 'string' || identity[field]!.length > (field === 'appearance' ? 5000 : 100)))
    || identity.age !== undefined && (!Number.isSafeInteger(identity.age) || identity.age < 1 || identity.age > 1000)
    || identity.height !== undefined && (!Number.isFinite(identity.height) || identity.height <= 0 || identity.height > 1000)
    || identity.weight !== undefined && (!Number.isFinite(identity.weight) || identity.weight <= 0 || identity.weight > 1000)
    || identity.alignment !== undefined && !['lawful-good', 'neutral-good', 'chaotic-good', 'lawful-neutral', 'true-neutral',
      'chaotic-neutral', 'lawful-evil', 'neutral-evil', 'chaotic-evil', 'unaligned'].includes(identity.alignment)) {
    throw invalid('Identidade narrativa inválida.');
  }
  if (requireComplete && (!identity.age || !identity.height || !identity.weight || !validText(identity.appearance) || !identity.alignment
    || !['backstory', 'personality', 'ideals', 'bonds', 'flaws', 'objectives', 'motivations']
      .every((field) => validText(character.narrative[field as keyof CharacterNarrative])))) {
    throw new CharacterValidationError('Rascunho incompleto: preencha idade, altura, peso, aparência, alinhamento e história narrativa.', 'incomplete');
  }
}

function validateCharacterFeatChoices(character: CharacterRecord, index: CharacterCatalogIndex, allowIncomplete: boolean): void {
  if (character.feats.length === 0) return;
  try {
    validateFeatSelection(character.feats, index, {
      ...(getCharacterLevel(character) > 0 ? { level: getCharacterLevel(character) } : {}), abilities: character.abilities,
      allowIncomplete,
      ...(character.classProgression.length > 0 ? { classFeatures: getAvailableClassFeatureNames(character.classProgression, index) } : {}),
    });
  } catch (error) {
    if (error instanceof CharacterOriginError) {
      throw new CharacterValidationError(error.message, error.code === 'incomplete' ? 'incomplete'
        : error.code === 'missing-reference' ? 'missing-reference' : 'invalid-record');
    }
    throw error;
  }
}

function validateCharacterLanguageChoices(character: CharacterRecord, index: CharacterCatalogIndex): void {
  if (!character.languages.some((language) => language.sources !== undefined || language.initialChoice !== undefined)) return;
  try {
    validateLanguageSelections(character.languages.map((reference) => ({
      reference: { id: reference.id, category: reference.category }, sources: reference.sources ?? [],
      ...(reference.initialChoice === true ? { initialChoice: true } : {}),
    })), index);
  } catch (error) {
    if (error instanceof CharacterOriginError) {
      throw new CharacterValidationError(error.message, error.code === 'missing-reference' ? 'missing-reference' : 'invalid-record');
    }
    throw error;
  }
}

function validateReferences(character: CharacterRecord, index: CharacterCatalogIndex): void {
  const refs: CharacterCatalogReference[] = [
    ...(character.species ? [character.species] : []), ...(character.background ? [character.background] : []),
    ...character.classProgression.map((entry) => ({ id: entry.classId, category: 'classes' as const })),
    ...character.classProgression.flatMap((entry) => entry.subclassId ? [{ id: entry.subclassId, category: 'subclasses' as const }] : []),
    ...character.feats, ...character.languages, ...character.inventory.map((item) => item.item),
    ...Object.values(character.equipment).filter((ref): ref is CharacterCatalogReference => ref !== undefined), ...character.spells,
  ];
  for (const ref of refs) {
    if (!validCatalogRef(ref)) throw invalid('Referência de catálogo inválida.');
    const catalog = index.catalogs.get(ref.category);
    if (!catalog?.records.some((record) => record.id === ref.id)) {
      throw new CharacterValidationError(`Referência inexistente no catálogo atual: ${ref.id}.`, 'missing-reference');
    }
  }
  for (const entry of character.classProgression) if (entry.subclassId) {
    const subclass = index.catalogs.get('subclasses')?.records.find((record) => record.id === entry.subclassId);
    if (!subclass?.relationships.includes(entry.classId)) throw invalid(`Subclasse ${entry.subclassId} não corresponde à classe ${entry.classId}.`);
  }
}

function validCatalogRef(value: unknown): value is CharacterCatalogReference {
  return isRecord(value) && validText(value['id']) && ['species', 'classes', 'subclasses', 'backgrounds', 'feats', 'languages', 'equipment', 'weapons', 'armor', 'shields', 'tools', 'spells'].includes(value['category'] as string);
}
function readClassSavingThrows(value: unknown): AbilityName[] | null {
  if (!Array.isArray(value)) return null;
  const abilities: AbilityName[] = [];
  const names: Record<string, AbilityName> = {
    strength: 'strength', dexterity: 'dexterity', constitution: 'constitution',
    intelligence: 'intelligence', wisdom: 'wisdom', charisma: 'charisma',
  };
  for (const entry of value) {
    if (!isRecord(entry) || typeof entry['name'] !== 'string') return null;
    const ability = names[entry['name'].toLowerCase()];
    if (!ability) return null;
    abilities.push(ability);
  }
  return abilities;
}
function validSkillList(value: unknown): value is SkillName[] {
  return Array.isArray(value) && value.every((skill) => typeof skill === 'string'
    && ['acrobatics', 'animalHandling', 'arcana', 'athletics', 'deception', 'history', 'insight', 'intimidation', 'investigation', 'medicine', 'nature', 'perception', 'performance', 'persuasion', 'religion', 'sleightOfHand', 'stealth', 'survival'].includes(skill));
}
function isStringList(value: unknown): value is string[] { return Array.isArray(value) && value.every((item) => typeof item === 'string'); }
function isRecord(value: unknown): value is Record<string, any> { return typeof value === 'object' && value !== null && !Array.isArray(value); }
function validText(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0; }
function validId(value: unknown): value is string { return validText(value); }
function validDate(value: unknown): value is string { return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value) && !Number.isNaN(Date.parse(value)); }
function invalid(message: string): CharacterValidationError { return new CharacterValidationError(message, 'invalid-record'); }
