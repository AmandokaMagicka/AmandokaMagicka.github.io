import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CatalogRecord } from '../catalog/catalog-types';
import { CharacterSpell } from './character';
import { getSpellChoiceProgress, validateSpellSelectionRules } from './spell-selection';

const catalog = (id: string, level: number, lists = ['wizard']) => ({ id, name: id, category: 'spells', mechanics: { level, lists }, source: { documentId: 'srd', reference: 'SRD 5.2.1' }, relationships: [], execution: 'supported' }) as CatalogRecord;
const pick = (id: string, kind: CharacterSpell['kind'] = 'spellbook'): CharacterSpell => ({ spell: { id, category: 'spells' }, kind, source: { id: 'class:classes.wizard', name: 'Mago' }, ability: 'intelligence' });

describe('F04-G.2 spell selection rules', () => {
  const wizard = [{ classId: 'classes.wizard', levels: 1 }];
  it('shares data-driven progress for class, feat, multiclass, and granted spells', () => {
    const ranger = { id:'classes.ranger',name:'Ranger',category:'classes',mechanics:{features:[
      {name:'Cantrips',data_for_class_table:[{level:1,column_value:'0'}]},
      {name:'Prepared Spells',data_for_class_table:[{level:1,column_value:'2'}]},
    ]},source:{documentId:'srd',reference:'srd'},relationships:[],execution:'supported' } as unknown as CatalogRecord;
    const featSpells:CharacterSpell[] = [
      { ...pick('spells.a','cantrip'), source:{id:'choice:feat:magic-initiate:Wizard',name:'Magia de Iniciado'} },
      { ...pick('spells.b','cantrip'), source:{id:'choice:feat:magic-initiate:Wizard',name:'Magia de Iniciado'} },
      { ...pick('spells.c','feature'), source:{id:'choice:feat:magic-initiate:Wizard',name:'Magia de Iniciado'} },
      { ...pick('spells.c','feature'), source:{id:'grant:feat:magic-initiate:Wizard',name:'Magia de Iniciado'}, alwaysPrepared:true },
    ];
    const progress = getSpellChoiceProgress(featSpells,[{classId:'classes.ranger',levels:1}], [ranger], [{id:'feat:magic-initiate:Wizard',name:'Magia de Iniciado'}], [catalog('spells.a',0),catalog('spells.b',0),catalog('spells.c',1)]);
    expect(progress.find(item=>item.kind==='prepared')).toMatchObject({selected:0,required:2});
    expect(progress.filter(item=>item.sourceId.startsWith('feat:'))).toEqual([
      expect.objectContaining({kind:'cantrip',selected:2,required:2}),
      expect.objectContaining({kind:'feature',selected:1,required:1}),
    ]);
    const generated=featSpells.filter(item=>item.source.id.startsWith('choice:')).map(item=>({...item,kind:'feature' as const,source:{id:'grant:feat:magic-initiate:Wizard',name:'Magia de Iniciado'},alwaysPrepared:true}));
    expect(getSpellChoiceProgress(generated,[{classId:'classes.ranger',levels:1}],[ranger],
      [{id:'feat:magic-initiate:Wizard',name:'Magia de Iniciado'}],[catalog('spells.a',0),catalog('spells.b',0),catalog('spells.c',1)])
      .filter(item=>item.sourceId.startsWith('feat:')).map(item=>item.selected)).toEqual([2,1]);
    const wizardRecord = { id:'classes.wizard',name:'Wizard',category:'classes',mechanics:{features:[
      {name:'Cantrips',data_for_class_table:[{level:1,column_value:'3'}]},
      {name:'Prepared Spells',data_for_class_table:[{level:1,column_value:'4'}]},
    ]},source:{documentId:'srd',reference:'srd'},relationships:[],execution:'supported' } as unknown as CatalogRecord;
    const multiclass = getSpellChoiceProgress([], [{classId:'classes.ranger',levels:1},{classId:'classes.wizard',levels:1}],
      [ranger,wizardRecord]);
    expect(multiclass.filter(item=>item.sourceId.startsWith('class:')).map(item=>item.sourceId)).toContain('class:classes.ranger');
    expect(multiclass.filter(item=>item.sourceId.startsWith('class:')).map(item=>item.sourceId)).toContain('class:classes.wizard');
  });
  it('accepts catalog spells from class list within the available circle', () => {
    expect(() => validateSpellSelectionRules([pick('spells.magic-missile')], wizard, [catalog('spells.magic-missile', 1)])).not.toThrow();
  });
  it('rejects missing catalog entries, wrong lists, circles, and cantrip/category mismatch', () => {
    expect(() => validateSpellSelectionRules([pick('spells.nope')], wizard, [])).toThrow('inexistente');
    expect(() => validateSpellSelectionRules([pick('spells.other')], wizard, [catalog('spells.other', 1, ['cleric'])])).toThrow('não pertence');
    expect(() => validateSpellSelectionRules([pick('spells.high')], wizard, [catalog('spells.high', 2)])).toThrow('círculo disponível');
    expect(() => validateSpellSelectionRules([pick('spells.cantrip')], wizard, [catalog('spells.cantrip', 0)])).toThrow('categoria selecionada');
  });
  it('enforces wizard spellbook size and mandatory initial choices', () => {
    expect(() => validateSpellSelectionRules([], wizard, [], true)).toThrow('pendentes');
    const six = Array.from({ length: 6 }, (_, i) => pick(`spells.${i}`));
    const cantrips = Array.from({ length: 3 }, (_, i) => pick(`spells.c${i}`, 'cantrip'));
    const all = [...six, ...cantrips];
    expect(() => validateSpellSelectionRules(all, wizard, all.map(s => catalog(s.spell.id, s.kind === 'cantrip' ? 0 : 1)), true)).not.toThrow();
    expect(() => validateSpellSelectionRules([...all, pick('spells.extra')], wizard, [...all.map(s => catalog(s.spell.id, s.kind === 'cantrip' ? 0 : 1)), catalog('spells.extra', 1)])).toThrow('excede');
  });

  it('requires the two level 1 Ranger preparations separately from Favored Enemy Hunter’s Mark', () => {
    const rangerRecord = { id: 'classes.ranger', name: 'Ranger', category: 'classes', mechanics: { features: [
      { name: 'Spellcasting' },
      { name: 'Prepared Spells', data_for_class_table: [{ level: 1, column_value: '2' }, { level: 2, column_value: '3' }] },
    ] }, source: { documentId: 'srd', reference: 'srd' }, relationships: [], execution: 'supported' } as unknown as CatalogRecord;
    const classProgression = [{ classId: 'classes.ranger', levels: 1 }];
    const rangerSpells = [catalog('spells.cure-wounds', 1, ['ranger']), catalog('spells.ensnaring-strike', 1, ['ranger']),
      catalog('spells.hunters-mark', 1, ['ranger']), catalog('spells.hold-person', 2, ['ranger'])];
    const prepared = (id: string): CharacterSpell => ({ ...pick(id, 'prepared'), source: { id: 'class:classes.ranger', name: 'Ranger' }, ability: 'wisdom' });
    const favoredEnemy = { spell: { id: 'spells.hunters-mark', category: 'spells' as const }, kind: 'feature' as const,
      source: { id: 'grant:class:classes.ranger:favored-enemy', name: 'Favored Enemy' }, ability: 'wisdom' as const,
      alwaysPrepared: true, freeCasting: { maximum: 2, current: 2, recovery: 'longRest' as const, canUseSpellSlots: true } };

    expect(() => validateSpellSelectionRules([prepared('spells.cure-wounds'), prepared('spells.ensnaring-strike'), favoredEnemy],
      classProgression, rangerSpells, true, [rangerRecord])).not.toThrow();
    expect(() => validateSpellSelectionRules([favoredEnemy], classProgression, rangerSpells, true, [rangerRecord])).toThrow('selecione 2 magias preparadas');
    expect(() => validateSpellSelectionRules([prepared('spells.cure-wounds')], classProgression, rangerSpells, true, [rangerRecord])).toThrow('selecione 2 magias preparadas');
    expect(() => validateSpellSelectionRules([prepared('spells.cure-wounds'), prepared('spells.ensnaring-strike'), prepared('spells.hold-person')],
      classProgression, rangerSpells, false, [rangerRecord])).toThrow('círculo disponível');
    expect(() => validateSpellSelectionRules([prepared('spells.cure-wounds'), prepared('spells.ensnaring-strike'), prepared('spells.cure-wounds')],
      classProgression, rangerSpells, false, [rangerRecord])).toThrow('excede o limite de 2');
  });

  it('matches level 1 Ranger choices against the shipped class and spell catalogs', () => {
    const classCatalog = JSON.parse(readFileSync(join(process.cwd(), 'public/data/character/classes.json'), 'utf8')) as { records: CatalogRecord[] };
    const spellCatalog = JSON.parse(readFileSync(join(process.cwd(), 'public/data/spells/spells.json'), 'utf8')) as { records: CatalogRecord[] };
    const ranger = classCatalog.records.find(record => record.id === 'classes.ranger')!;
    const preparedFeature = (ranger.mechanics['features'] as Array<Record<string, unknown>>).find(feature => feature['name'] === 'Prepared Spells')!;
    const preparedRow = (preparedFeature['data_for_class_table'] as Array<Record<string, unknown>>).find(row => row['level'] === 1)!;
    expect(preparedRow['column_value']).toBe('2');
    expect((ranger.mechanics['features'] as Array<Record<string, unknown>>).some(feature => feature['name'] === 'Spellcasting')).toBe(true);
    const selectedRecords = spellCatalog.records.filter(record => ['cure wounds', 'ensnaring strike'].includes(record.name.toLowerCase()));
    expect(selectedRecords).toHaveLength(2);
    const selections: CharacterSpell[] = selectedRecords.map(record => ({ spell: { id: record.id, category: 'spells' }, kind: 'prepared',
      source: { id: 'class:classes.ranger', name: 'Ranger' }, ability: 'wisdom' }));
    const mark = spellCatalog.records.find(record => record.name.replace('’', "'").toLowerCase() === "hunter's mark")!;
    selections.push({ spell: { id: mark.id, category: 'spells' }, kind: 'feature', source: { id: 'grant:class:classes.ranger:favored-enemy', name: 'Favored Enemy' },
      ability: 'wisdom', alwaysPrepared: true, freeCasting: { maximum: 2, current: 2, recovery: 'longRest', canUseSpellSlots: true } });
    expect(() => validateSpellSelectionRules(selections, [{ classId: 'classes.ranger', levels: 1 }], spellCatalog.records, true, classCatalog.records)).not.toThrow();
  });

  it('uses the SRD catalog class list and class-table limits for prepared spell selections', () => {
    const wizardRecord = { id:'classes.wizard', name:'Wizard', category:'classes', mechanics:{ features:[
      { name:'Cantrips', data_for_class_table:[{level:1,column_value:'3'}] },
      { name:'Prepared Spells', data_for_class_table:[{level:1,column_value:'4'}] },
    ] }, source:{documentId:'srd',reference:'srd'}, relationships:[], execution:'supported' } as unknown as CatalogRecord;
    const spells = Array.from({length:5},(_,i)=>({ ...catalog(`spells.p${i}`,1), mechanics:{level:1,classes:[{name:'Wizard'}]} }));
    const prepared = spells.map(spell=>({ ...pick(spell.id,'prepared'), source:{id:'class:classes.wizard',name:'Wizard'} }));
    expect(() => validateSpellSelectionRules(prepared, wizard, spells, false, [wizardRecord])).toThrow('excede o limite de 4');
    const wrongList = { ...spells[0], mechanics:{level:1,classes:[{name:'Cleric'}]} };
    expect(() => validateSpellSelectionRules([prepared[0]], wizard, [wrongList], false, [wizardRecord])).toThrow('não pertence');
  });

  it('tracks Wizard spellbook knowledge and prepared subset as separate choices, including the same spell', () => {
    const wizardRecord = { id:'classes.wizard',name:'Wizard',category:'classes',mechanics:{features:[
      {name:'Cantrips',data_for_class_table:[{level:1,column_value:'3'}]},
      {name:'Prepared Spells',data_for_class_table:[{level:1,column_value:'4'}]},
    ]},source:{documentId:'srd',reference:'srd'},relationships:[],execution:'supported' } as unknown as CatalogRecord;
    const known=Array.from({length:6},(_,i)=>catalog(`spells.book-${i}`,1));
    const book=known.map(spell=>({...pick(spell.id,'spellbook'),source:{id:'class:classes.wizard',name:'Wizard'}}));
    const prepared=known.slice(0,4).map(spell=>({...pick(spell.id,'prepared'),source:{id:'class:classes.wizard',name:'Wizard'}}));
    const cantripCatalog=Array.from({length:3},(_,i)=>catalog(`spells.cantrip-${i}`,0));
    const cantrips=cantripCatalog.map(spell=>({...pick(spell.id,'cantrip'),source:{id:'class:classes.wizard',name:'Wizard'}}));
    const selections=[...book,...prepared,...cantrips];
    expect(()=>validateSpellSelectionRules(selections,wizard,[...known,...cantripCatalog],true,[wizardRecord])).not.toThrow();
    expect(getSpellChoiceProgress(selections,wizard,[wizardRecord]).find(item=>item.kind==='spellbook')).toMatchObject({selected:6,required:6});
    expect(getSpellChoiceProgress(selections,wizard,[wizardRecord]).find(item=>item.kind==='prepared')).toMatchObject({selected:4,required:4});
  });

  it('accepts Bard Magical Secrets from the permitted expanded lists only at Bard 10+', () => {
    const bard=[{classId:'classes.bard',levels:10}];
    const clericSpell={...catalog('spells.revify',3,['cleric']),mechanics:{level:3,classes:[{name:'Cleric'}]}} as CatalogRecord;
    const choice:CharacterSpell={spell:{id:'spells.revify',category:'spells'},kind:'prepared',source:{id:'class:classes.bard',name:'Bard'},ability:'charisma',spellList:'Cleric',classFeatureChoice:'magical-secrets'};
    expect(()=>validateSpellSelectionRules([choice],bard,[clericSpell])).not.toThrow();
    expect(()=>validateSpellSelectionRules([choice],[{classId:'classes.bard',levels:9}],[clericSpell])).toThrow('não pertence');
  });

  it('requires correctly circled Warlock Mystic Arcanum selections to complete the character', () => {
    const warlock=[{classId:'classes.warlock',levels:11}];
    const spell={...catalog('spells.circle-of-death',6,['warlock']),mechanics:{level:6,classes:[{name:'Warlock'}]}} as CatalogRecord;
    const choice:CharacterSpell={spell:{id:'spells.circle-of-death',category:'spells'},kind:'feature',source:{id:'class:classes.warlock',name:'Warlock'},ability:'charisma',classFeatureChoice:'mystic-arcanum-6'};
    expect(()=>validateSpellSelectionRules([choice],warlock,[spell],true)).not.toThrow();
    expect(()=>validateSpellSelectionRules([],warlock,[spell],true)).toThrow('Mystic Arcanum');
    expect(()=>validateSpellSelectionRules([{...choice,classFeatureChoice:'mystic-arcanum-7'}],warlock,[spell],false)).toThrow('Mystic Arcanum');
  });

  it('validates Cleric Thaumaturge and Druid Magician extra cantrip choices', () => {
    const clericSpell={...catalog('spells.guidance',0,['cleric']),mechanics:{level:0,classes:[{name:'Cleric'}]}} as CatalogRecord;
    const choice:CharacterSpell={spell:{id:'spells.guidance',category:'spells'},kind:'cantrip',source:{id:'class:classes.cleric',name:'Cleric'},ability:'wisdom',classFeatureChoice:'divine-order-thaumaturge'};
    expect(()=>validateSpellSelectionRules([choice],[{classId:'classes.cleric',levels:1}],[clericSpell])).not.toThrow();
    expect(()=>validateSpellSelectionRules([{...choice,ability:'intelligence'}],[{classId:'classes.cleric',levels:1}],[clericSpell])).toThrow('Sabedoria');
    const druidSpell={...catalog('spells.druidcraft',0,['druid']),mechanics:{level:0,classes:[{name:'Druid'}]}} as CatalogRecord;
    expect(()=>validateSpellSelectionRules([{...choice,spell:{id:'spells.druidcraft',category:'spells'},source:{id:'class:classes.druid',name:'Druid'},classFeatureChoice:'primal-order-magician'}],[{classId:'classes.druid',levels:1}],[druidSpell])).not.toThrow();
  });
});
