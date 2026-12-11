import { CharacterCatalogIndex, CharacterRecord, createCharacterDraft } from './character';
import { CharacterProficiencyError, getCharacterProficiencyChoiceRules, reconcileCharacterProficiencies, setCharacterProficiencyChoice, validateCharacterProficiencyChoices } from './proficiencies';

const manifest={formatVersion:1,sourceVersion:'SRD 5.2.1',catalogs:{}};
const record=(category:string,id:string,name:string,mechanics:Record<string,unknown>={})=>({category,id,name,mechanics,source:{documentId:'srd-2024',reference:'SRD 5.2.1'},relationships:[],execution:'supported' as const});
const index:CharacterCatalogIndex={manifest,catalogs:new Map([
 ['classes',{formatVersion:1,category:'classes',records:[record('classes','classes.fighter','Fighter',{saving_throws:[{name:'Strength'},{name:'Constitution'}]}),record('classes','classes.monk','Monk',{saving_throws:[{name:'Strength'},{name:'Dexterity'}]})]}],
 ['species',{formatVersion:1,category:'species',records:[record('species','species.human','Human')]}],
 ['backgrounds',{formatVersion:1,category:'backgrounds',records:[]}],['feats',{formatVersion:1,category:'feats',records:[]}],['subclasses',{formatVersion:1,category:'subclasses',records:[]}],['tools',{formatVersion:1,category:'tools',records:[]}],
]) as never};
function character():CharacterRecord{const d=createCharacterDraft('e-test','Mira','2026-12-04T12:00:00.000Z',manifest);return {...d,classProgression:[{classId:'classes.fighter',levels:1}],species:{id:'species.human',category:'species' as const},proficiencyChoices:[]};}

describe('F04-E character proficiencies',()=>{
 it('lists source-specific class and species skill choices and marks required choices missing',()=>{
  const c=character(); const rules=getCharacterProficiencyChoiceRules(c,index); expect(rules.map(r=>[r.sourceId,r.count])).toEqual([['class:classes.fighter:skills',2],['species:species.human:skillful',1]]);
  expect(()=>validateCharacterProficiencyChoices(c,index,true)).toThrow(CharacterProficiencyError);
 });
 it('accepts only the exact number and allowed options, preserves provenance, and reconciles idempotently',()=>{
  let c=character();
  expect(()=>setCharacterProficiencyChoice(c,index,{sourceId:'class:classes.fighter:skills',selections:[{kind:'skill',target:'arcana'}]})).toThrow(CharacterProficiencyError);
  c=setCharacterProficiencyChoice(c,index,{sourceId:'class:classes.fighter:skills',selections:[{kind:'skill',target:'athletics'},{kind:'skill',target:'perception'}]});
  c=setCharacterProficiencyChoice(c,index,{sourceId:'species:species.human:skillful',selections:[{kind:'skill',target:'history'}]});
  validateCharacterProficiencyChoices(c,index,true);
  expect(c.proficiencies.filter(g=>g.kind==='skill').map(g=>g.source.id)).toEqual(['class:classes.fighter:skills','class:classes.fighter:skills','species:species.human:skillful']);
  expect(reconcileCharacterProficiencies(reconcileCharacterProficiencies(c,index),index).proficiencies).toEqual(c.proficiencies);
 });
 it('does not stack duplicate training sources into a larger rank',()=>{
  const c={...character(),proficiencyChoices:[{sourceId:'class:classes.fighter:skills',selections:[{kind:'skill' as const,target:'athletics'},{kind:'skill' as const,target:'perception'}]},{sourceId:'species:species.human:skillful',selections:[{kind:'skill' as const,target:'athletics'}]}]};
  const updated=reconcileCharacterProficiencies(c,index); expect(updated.proficiencies.filter(g=>g.kind==='skill'&&g.target==='athletics')).toHaveLength(2);
 });
 it('grants Monk saving throws exactly as declared by the SRD class catalog',()=>{
  const monk={...character(),classProgression:[{classId:'classes.monk',levels:1}]};
  const reconciled=reconcileCharacterProficiencies(monk,index);
  expect(reconciled.proficiencies.filter(g=>g.kind==='saving-throw').map(g=>g.target)).toEqual(['strength','dexterity']);
 });
 it('removes stale class/species choices and grants after an origin change while preserving unrelated provenance',()=>{
  let c=character();
  c=setCharacterProficiencyChoice(c,index,{sourceId:'class:classes.fighter:skills',selections:[{kind:'skill',target:'athletics'},{kind:'skill',target:'perception'}]});
  c=setCharacterProficiencyChoice(c,index,{sourceId:'species:species.human:skillful',selections:[{kind:'skill',target:'history'}]});
  c.proficiencies.push({id:'external-tool',kind:'tool',target:'Independent Tool',rank:'proficient',source:{id:'magic-item:gift',name:'Gift'}});
  const changed=reconcileCharacterProficiencies({...c,classProgression:[{classId:'classes.wizard',levels:1}],species:{id:'species.elf',category:'species'}},index);
  expect(changed.proficiencyChoices).toEqual([]);
  expect(changed.proficiencies.some(g=>g.source.id==='class:classes.fighter')).toBe(false);
  expect(changed.proficiencies.some(g=>g.id==='external-tool')).toBe(true);
  expect(changed.proficiencies.filter(g=>g.kind==='saving-throw').map(g=>g.target)).toEqual(['intelligence','wisdom']);
 });
});
