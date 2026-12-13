import { AbilityName } from '../rules/abilities';
import { CatalogRecord } from '../catalog/catalog-types';
import { CharacterSpell, ClassProgression } from './character';

export class SpellSelectionError extends Error {
  constructor(message: string, readonly code: 'invalid-choice' | 'incomplete' = 'invalid-choice') { super(message); this.name = 'SpellSelectionError'; }
}

const EXTRA_CANTRIP_CHOICES = new Set(['blessed-warrior','druidic-warrior','divine-order-thaumaturge','primal-order-magician']);

/** Reads stable spell metadata; unsupported/incomplete catalog records are rejected instead of guessed. */
export function spellLevel(record: CatalogRecord): number | null {
  const value = record.mechanics['level'] ?? record.mechanics['spell_level'];
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 9 ? value as number : null;
}

/** Highest spell circle learned from that class itself, independent of shared multiclass slots. */
export function maximumSpellCircleForClass(classProgression: ClassProgression): number {
  const { classId, levels, subclassId = '' } = classProgression;
  if (['classes.bard','classes.cleric','classes.druid','classes.sorcerer','classes.wizard'].includes(classId)) return Math.min(9, Math.ceil(levels / 2));
  if (['classes.paladin','classes.ranger'].includes(classId)) return Math.min(5, Math.floor((levels + 3) / 4));
  if (classId === 'classes.warlock') return Math.min(5, Math.ceil(levels / 2));
  if ((classId === 'classes.fighter' && /eldritch[- ]knight/i.test(subclassId))
    || (classId === 'classes.rogue' && /arcane[- ]trickster/i.test(subclassId))) return levels < 3 ? 0 : levels < 7 ? 1 : levels < 13 ? 2 : levels < 19 ? 3 : 4;
  return 0;
}

export interface SpellChoiceProgress {
  sourceId: string;
  sourceName: string;
  kind: 'cantrip' | 'prepared' | 'spellbook' | 'feature';
  label: string;
  selected: number;
  required: number | null;
}

/** Shared progress model for the creator; limits come from class tables and cataloged feature rules. */
export function getSpellChoiceProgress(
  selections: readonly CharacterSpell[], classes: readonly ClassProgression[], classCatalog: readonly CatalogRecord[],
  featSources: readonly { id: string; name: string }[] = [], spellCatalog: readonly CatalogRecord[] = [],
): SpellChoiceProgress[] {
  const result: SpellChoiceProgress[] = [];
  for (const cls of classes) {
    if (maximumSpellCircleForClass(cls) <= 0) continue;
    const record = classCatalog.find(item => item.id === cls.classId);
    const sourceId = `class:${cls.classId}`;
    const sourceName = record?.name ?? cls.classId;
    const items = selections.filter(item => item.source.id === sourceId);
    const cantrips = record ? classTableValue(record, 'Cantrips', cls.levels) : fallbackCantripCount(cls.classId, cls.levels);
    const prepared = record ? classTableValue(record, 'Prepared Spells', cls.levels) : null;
    if (cantrips !== null) result.push({ sourceId, sourceName, kind: 'cantrip', label: 'Truques', selected: items.filter(item => item.kind === 'cantrip' && !EXTRA_CANTRIP_CHOICES.has(item.classFeatureChoice ?? '')).length, required: cantrips });
    if (prepared !== null) result.push({ sourceId, sourceName, kind: 'prepared', label: 'Magias preparadas', selected: items.filter(item => item.kind === 'prepared').length, required: prepared });
    if (cls.classId === 'classes.wizard') {
      const book = 6 + 2 * Math.max(0, cls.levels - 1);
      result.push({ sourceId, sourceName, kind: 'spellbook', label: 'Magias no grimório', selected: items.filter(item => item.kind === 'spellbook').length, required: book });
    }
  }
  for (const feat of featSources) {
    const sourceId = feat.id;
    const sourceName = feat.name;
    const choices = selections.filter(item => item.source.id === `choice:${sourceId}` || item.source.id === sourceId);
    const items = choices.length ? choices : selections.filter(item => item.source.id === `grant:${sourceId}`);
    const levels = new Map(spellCatalog.map(record => [record.id, spellLevel(record)]));
    const selectedLevel = (item: CharacterSpell): number | null => levels.get(item.spell.id) ?? null;
    result.push({ sourceId, sourceName, kind: 'cantrip', label: 'Truques', selected: items.filter(item => selectedLevel(item) === 0).length, required: 2 });
    result.push({ sourceId, sourceName, kind: 'feature', label: 'Magias de 1º círculo', selected: items.filter(item => selectedLevel(item) === 1).length, required: 1 });
  }
  return result;
}

export function validateSpellSelectionRules(
  selections: readonly CharacterSpell[], classes: readonly ClassProgression[], spellCatalog: readonly CatalogRecord[], requireComplete = false,
  classCatalog: readonly CatalogRecord[] = [],
): void {
  const byId = new Map(spellCatalog.map(spell => [spell.id, spell]));
  const classIds = new Set(classes.map(item => item.classId));
  for (const selection of selections) {
    const record = byId.get(selection.spell.id);
    if (!record || record.category !== 'spells') throw new SpellSelectionError(`Referência de magia inexistente: ${selection.spell.id}.`);
    const level = spellLevel(record);
    if (level === null) throw new SpellSelectionError(`O catálogo não informa o círculo da magia ${record.id}.`);
    if (selection.kind === 'cantrip' && level !== 0 || selection.kind !== 'cantrip' && selection.kind !== 'feature' && level === 0) {
      throw new SpellSelectionError(`A categoria selecionada não corresponde ao círculo de ${record.name}.`);
    }
    if (selection.kind === 'spellbook' && selection.source.id !== 'class:classes.wizard') throw new SpellSelectionError('Magias em grimório exigem a origem da classe Mago.');
    if (selection.classFeatureChoice) {
      const choice=selection.classFeatureChoice;
      const wizard=['spell-mastery','signature-spell'].includes(choice);
      const arcanum=choice.startsWith('mystic-arcanum-');
      const magicalSecrets=choice==='magical-secrets';
      const discovery=choice==='magical-discovery';
      const blessed=choice==='blessed-warrior' || choice==='druidic-warrior';
      const extraCantrip=choice==='divine-order-thaumaturge' || choice==='primal-order-magician';
      const valid=wizard ? selection.kind==='spellbook' && selection.source.id==='class:classes.wizard'
        : arcanum ? selection.kind==='feature' && selection.source.id==='class:classes.warlock'
        : magicalSecrets ? selection.kind==='prepared' && selection.source.id==='class:classes.bard'
        : discovery ? selection.kind==='feature' && selection.source.id==='subclass:subclasses.college-of-lore'
        : blessed ? selection.kind==='cantrip' && (choice==='blessed-warrior' ? selection.source.id==='class:classes.paladin' : selection.source.id==='class:classes.ranger')
        : extraCantrip ? selection.kind==='cantrip' && (choice==='divine-order-thaumaturge' ? selection.source.id==='class:classes.cleric' : selection.source.id==='class:classes.druid')
        : false;
      if (!valid) throw new SpellSelectionError(`Invalid spellcasting feature choice: ${choice}.`);
      if (arcanum) {
        const circle=Number(choice.slice('mystic-arcanum-'.length));
        const warlockLevel=classes.find(item=>item.classId==='classes.warlock')?.levels ?? 0;
        if (![6,7,8,9].includes(circle) || warlockLevel<11+2*(circle-6) || level!==circle) throw new SpellSelectionError(`Mystic Arcanum exige nível de Bruxo e magia de ${circle}º círculo.`);
      }
      if (choice==='blessed-warrior' && ((classes.find(item=>item.classId==='classes.paladin')?.levels ?? 0)<2 || selection.ability!=='charisma')) throw new SpellSelectionError('Blessed Warrior exige Paladino nível 2 e atributo Carisma.');
      if (choice==='druidic-warrior' && ((classes.find(item=>item.classId==='classes.ranger')?.levels ?? 0)<2 || selection.ability!=='wisdom')) throw new SpellSelectionError('Druidic Warrior exige Patrulheiro nível 2 e atributo Sabedoria.');
      if (extraCantrip && selection.ability!=='wisdom') throw new SpellSelectionError('A escolha de cantrip extra exige atributo Sabedoria.');
    }
    if (selection.source.id.startsWith('class:')) {
      const classId = selection.source.id.slice('class:'.length);
      if (!classIds.has(classId)) throw new SpellSelectionError(`Origem de classe sem progressão: ${classId}.`);
      const classRecord = classCatalog.find(item => item.id === classId);
      const className = classRecord?.name ?? classId.replace('classes.', '');
      const catalogLists = record.mechanics['classes'];
      const legacyLists = record.mechanics['lists'] ?? record.mechanics['spell_lists'];
      const hasListMetadata = Array.isArray(catalogLists) || Array.isArray(legacyLists);
      let inList = Array.isArray(catalogLists)
        ? catalogLists.some(item => typeof item === 'object' && item !== null && normalize(String((item as Record<string, unknown>)['name'])) === normalize(className))
        : Array.isArray(legacyLists) && legacyLists.some(item => normalize(String(item)) === normalize(classId.replace('classes.', '')));
      if (selection.classFeatureChoice==='magical-secrets' && classId==='classes.bard' && (classes.find(item=>item.classId===classId)?.levels ?? 0)>=10
        && selection.spellList && ['bard','cleric','druid','wizard'].includes(normalize(selection.spellList))) {
        inList = Array.isArray(catalogLists) && catalogLists.some(item=>typeof item==='object' && item!==null
          && normalize(String((item as Record<string,unknown>)['name']))===normalize(selection.spellList!));
      }
      const fightingStyleList=selection.classFeatureChoice==='blessed-warrior'?'Cleric':selection.classFeatureChoice==='druidic-warrior'?'Druid':undefined;
      if (fightingStyleList) inList=selection.spellList===fightingStyleList && Array.isArray(catalogLists)
        && catalogLists.some(item=>typeof item==='object' && item!==null && normalize(String((item as Record<string,unknown>)['name']))===normalize(fightingStyleList));
      if (hasListMetadata && !inList) {
        throw new SpellSelectionError(`${record.name} não pertence à lista de magias de ${classId}.`);
      }
      const maxCircle = maximumSpellCircleForClass(classes.find(c => c.classId === classId)!);
      if (level > maxCircle && !selection.classFeatureChoice?.startsWith('mystic-arcanum-')) throw new SpellSelectionError(`${record.name} excede o círculo disponível para ${classId}.`);
    }
  }
  const groups = new Map<string, CharacterSpell[]>();
  for (const item of selections) {
    const list = groups.get(item.source.id) ?? []; list.push(item); groups.set(item.source.id, list);
  }
  for (const [source, items] of groups) {
    if (!source.startsWith('class:')) continue;
    const cls = classes.find(c => `class:${c.classId}` === source);
    const level = cls?.levels ?? 0;
    const cantrips = items.filter(s => s.kind === 'cantrip' && !EXTRA_CANTRIP_CHOICES.has(s.classFeatureChoice ?? '')).length;
    const classId = source.slice('class:'.length);
    const classRecord = classCatalog.find(record => record.id === classId);
    const spells = items.filter(s => s.kind === 'prepared').length;
    const maxCantrips = classRecord ? classTableValue(classRecord, 'Cantrips', level) : fallbackCantripCount(classId, level);
    const maxPrepared = classRecord ? classTableValue(classRecord, 'Prepared Spells', level) : null;
    const spellbookCount = items.filter(s => s.kind === 'spellbook').length;
    if (maxCantrips !== null && cantrips > maxCantrips) throw new SpellSelectionError(`Quantidade de truques excede o limite de ${maxCantrips}.`);
    if (source.endsWith('classes.wizard') && spellbookCount > 6 + 2 * Math.max(0, level - 1)) throw new SpellSelectionError('Quantidade de magias no grimório excede as magias iniciais e aprendidas por nível.');
    if (maxPrepared !== null && spells > maxPrepared) throw new SpellSelectionError(`Quantidade de magias preparadas excede o limite de ${maxPrepared}.`);
    if (requireComplete && maxCantrips !== null && cantrips !== maxCantrips) throw new SpellSelectionError(`Escolhas obrigatórias pendentes: selecione ${maxCantrips} truques.`, 'incomplete');
    if (requireComplete && maxPrepared !== null && spells !== maxPrepared) throw new SpellSelectionError(`Escolhas obrigatórias pendentes: selecione ${maxPrepared} magias preparadas.`, 'incomplete');
    if (requireComplete && source.endsWith('classes.wizard') && spellbookCount < 6 + 2 * Math.max(0, level - 1)) throw new SpellSelectionError('Escolhas obrigatórias pendentes no grimório do Mago.', 'incomplete');
    if (requireComplete && source.endsWith('classes.wizard') && level >= 18) {
      const mastery = items.filter(item => item.classFeatureChoice === 'spell-mastery');
      if (mastery.length !== 2 || mastery.map(item => spellLevel(byId.get(item.spell.id)!)).sort().join(',') !== '1,2'
        || mastery.some(item => byId.get(item.spell.id)?.mechanics['casting_time'] !== 'action')) throw new SpellSelectionError('Spell Mastery exige uma magia de 1º e uma de 2º círculo do grimório com tempo de conjuração de uma ação.', 'incomplete');
    }
    if (requireComplete && source.endsWith('classes.wizard') && level >= 20) {
      const signatures = items.filter(item => item.classFeatureChoice === 'signature-spell');
      if (signatures.length !== 2 || signatures.some(item => spellLevel(byId.get(item.spell.id)!) !== 3)) throw new SpellSelectionError('Signature Spells exige duas magias de 3º círculo do grimório.', 'incomplete');
    }
    if (requireComplete && source.endsWith('classes.warlock')) for (const circle of [6,7,8,9]) {
      const minimum=[11,13,15,17][circle-6];
      if (level>=minimum && items.filter(item=>item.classFeatureChoice===`mystic-arcanum-${circle}`).length!==1)
        throw new SpellSelectionError(`Required choice pending: Mystic Arcanum level ${circle}.`, 'incomplete');
    }
    if (source.endsWith('classes.paladin') && items.some(item=>item.classFeatureChoice==='blessed-warrior')) {
      const picks=items.filter(item=>item.classFeatureChoice==='blessed-warrior');
      if (picks.length!==2 || picks.some(item=>item.spellList && normalize(item.spellList)!=='cleric')) throw new SpellSelectionError('Blessed Warrior requires two Cleric cantrips.');
    }
    if (source.endsWith('classes.ranger') && items.some(item=>item.classFeatureChoice==='druidic-warrior')) {
      const picks=items.filter(item=>item.classFeatureChoice==='druidic-warrior');
      if (picks.length!==2 || picks.some(item=>item.spellList && normalize(item.spellList)!=='druid')) throw new SpellSelectionError('Druidic Warrior requires two Druid cantrips.');
    }
    for (const [choice,label] of [['divine-order-thaumaturge','Thaumaturge'],['primal-order-magician','Magician']] as const) if (items.some(item=>item.classFeatureChoice===choice)) {
      if (items.filter(item=>item.classFeatureChoice===choice).length!==1) throw new SpellSelectionError(`${label} grants one additional cantrip choice.`);
    }
  }
  if (requireComplete) for (const cls of classes) {
    const source = `class:${cls.classId}`;
    const classRecord = classCatalog.find(record => record.id === cls.classId);
    const spellcastingAvailable = maximumSpellCircleForClass(cls) > 0;
    const requiresCantrips = spellcastingAvailable
      ? classRecord ? classTableValue(classRecord, 'Cantrips', cls.levels) : fallbackCantripCount(cls.classId, cls.levels)
      : null;
    const requiresPrepared = spellcastingAvailable
      ? classRecord ? classTableValue(classRecord, 'Prepared Spells', cls.levels) : null
      : null;
    if (cls.classId === 'classes.wizard' && !groups.has(source)) {
      throw new SpellSelectionError(`Escolhas obrigatórias pendentes para ${classRecord?.name ?? cls.classId}.`, 'incomplete');
    }
    if (!spellcastingAvailable) continue;
    const items = groups.get(source) ?? [];
    const cantrips = items.filter(item => item.kind === 'cantrip'
      && !EXTRA_CANTRIP_CHOICES.has(item.classFeatureChoice ?? '')).length;
    const prepared = items.filter(item => item.kind === 'prepared').length;
    if (requiresCantrips !== null && cantrips !== requiresCantrips) {
      throw new SpellSelectionError(`Escolhas obrigatórias pendentes: selecione ${requiresCantrips} truques.`, 'incomplete');
    }
    if (requiresPrepared !== null && prepared !== requiresPrepared) {
      throw new SpellSelectionError(`Escolhas obrigatórias pendentes: selecione ${requiresPrepared} magias preparadas.`, 'incomplete');
    }
    if (cls.classId === 'classes.wizard') {
      const spellbookCount = items.filter(item => item.kind === 'spellbook').length;
      if (spellbookCount < 6 + 2 * Math.max(0, cls.levels - 1)) {
        throw new SpellSelectionError('Escolhas obrigatórias pendentes no grimório do Mago.', 'incomplete');
      }
    }
  }
  if (requireComplete) for (const cls of classes) if (cls.classId==='classes.warlock') {
    const items=groups.get(`class:${cls.classId}`) ?? [];
    for (const circle of [6,7,8,9]) if (cls.levels >= [11,13,15,17][circle-6]) {
      const choices=items.filter(item=>item.classFeatureChoice===`mystic-arcanum-${circle}`);
      if (choices.length!==1 || spellLevel(byId.get(choices[0]?.spell.id ?? '')!)!==circle) throw new SpellSelectionError(`Mystic Arcanum requires one level ${circle} spell choice.`, 'incomplete');
    }
  }
  if (requireComplete) for (const cls of classes) if (cls.classId==='classes.bard' && cls.subclassId==='subclasses.college-of-lore' && cls.levels>=6) {
    const choices=selections.filter(item=>item.classFeatureChoice==='magical-discovery');
    if (choices.length!==2) throw new SpellSelectionError('Magical Discoveries requires two spell choices.', 'incomplete');
  }
}

function classTableValue(record: CatalogRecord, featureName: string, level: number): number | null {
  const features = record.mechanics['features'];
  if (!Array.isArray(features)) return null;
  const table = features.find(item => typeof item === 'object' && item !== null && normalize(String((item as Record<string, unknown>)['name'])) === normalize(featureName)) as Record<string, unknown> | undefined;
  const rows = table?.['data_for_class_table'];
  if (!Array.isArray(rows)) return null;
  const eligible = rows.filter(row => typeof row === 'object' && row !== null && Number.isInteger((row as Record<string, unknown>)['level']) && ((row as Record<string, unknown>)['level'] as number) <= level)
    .sort((a,b) => ((b as Record<string, unknown>)['level'] as number)-((a as Record<string, unknown>)['level'] as number));
  if (!eligible.length) return null;
  const count = Number((eligible[0] as Record<string, unknown>)['column_value']);
  return Number.isInteger(count) ? count : null;
}
function fallbackCantripCount(classId: string, level: number): number | null {
  if (['classes.cleric','classes.wizard'].includes(classId)) return level >= 10 ? 5 : level >= 4 ? 4 : 3;
  if (['classes.bard','classes.druid','classes.sorcerer'].includes(classId)) return level >= 10 ? 5 : level >= 4 ? 4 : 2;
  return null;
}
function normalize(value: string): string { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
