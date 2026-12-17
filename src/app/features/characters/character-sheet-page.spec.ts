import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { CatalogCategory, CatalogFile, CatalogLocaleBundle, CatalogManifest, CatalogRecord } from '../../../engine/catalog/catalog-types';
import { CharacterCatalogIndex, CharacterRecord } from '../../../engine/characters/character';
import { createAbilityScoreSet } from '../../../engine/rules/abilities';
import { applyCondition, createConditionState } from '../../../engine/rules/conditions';
import { createHitPointTrack } from '../../../engine/rules/hit-points-armor';
import { CharacterService } from '../../core/characters/character.service';
import { CatalogDataService } from '../../core/services/catalog-data.service';
import { MiniatureCatalogService } from '../../core/characters/miniature-catalog.service';
import { CharacterSheetPage } from './character-sheet-page';
import { CharacterSheetOverviewComponent } from './character-sheet-overview';

const manifest: CatalogManifest = { formatVersion: 1, sourceVersion: 'SRD 5.2.1', catalogs: {} };
const locale: CatalogLocaleBundle = { formatVersion: 1, locale: 'pt-BR', categoryLabels: {}, translations: {} };
function catalog(category: CatalogCategory, records: Array<{ id: string; name: string; mechanics?: Record<string, unknown> }>): CatalogFile {
  return { formatVersion: 1, category, records: records.map((record): CatalogRecord => ({ ...record, category, mechanics: record.mechanics ?? {},
    source: { documentId: 'srd-2024', reference: 'fixture' }, relationships: [], execution: 'supported' })) };
}
const catalogs = new Map<CatalogCategory, CatalogFile>([
  ['classes', catalog('classes', [
    { id: 'classes.fighter', name: 'Guerreiro', mechanics: { features: [{ name: 'Second Wind', key: 'second-wind', desc: 'Recupere pontos de vida com uma ação bônus.' }] } },
    { id: 'classes.wizard', name: 'Mago', mechanics: { features: [{ name: 'Arcane Recovery', key: 'arcane-recovery', desc: 'Recupere energia mágica durante um descanso curto.' }] } },
  ])],
  ['spells', catalog('spells', [{ id: 'spells.light', name: 'Luz', mechanics: { desc: 'Uma luz suave ilumina um objeto.', higher_level: 'A luz aumenta de intensidade.' } }])],
  ['equipment', catalog('equipment', [{ id: 'equipment.backpack', name: 'Mochila', mechanics: { cost: '2.00', weight: '5.000' } }])],
  ['species', catalog('species', [{ id: 'species.human', name: 'Humana' }])],
  ['backgrounds', catalog('backgrounds', [{ id: 'backgrounds.acolyte', name: 'Acólita' }])],
  ['feats', catalog('feats', [])], ['languages', catalog('languages', [])],
]);
const bundle = { manifest, catalogs, locale };

function makeCharacter(): CharacterRecord {
  return {
    id: 'hero', name: 'Mira', status: 'complete', experience: 0,
    species: { category: 'species', id: 'species.human' }, classProgression: [{ classId: 'classes.fighter', levels: 1 }],
    background: { category: 'backgrounds', id: 'backgrounds.acolyte' }, abilityDistribution: { method: 'standard-array' },
    abilities: createAbilityScoreSet({ strength: 15, dexterity: 14, constitution: 13, intelligence: 12, wisdom: 10, charisma: 8 }),
    selectedSkills: [], proficiencies: [], proficiencyChoices: [], feats: [], languages: [], hitPoints: createHitPointTrack('fighter', 1),
    armorClassSetup: { base: { kind: 'unarmored' }, modifiers: [] }, movement: { walk: 30 }, conditions: createConditionState('hero'),
    inventory: [], equipment: {}, spells: [], spellSelections: [], resources: [],
    narrative: { backstory: '', personality: '', ideals: '', bonds: '', flaws: '', objectives: '', motivations: '', notes: '' },
    catalogSnapshot: { formatVersion: 1, sourceVersion: 'SRD 5.2.1' }, createdAt: '2026-12-08T00:00:00.000Z', updatedAt: '2026-12-08T00:00:00.000Z',
  };
}

describe('CharacterSheetPage (F06-A)', () => {
  afterEach(() => { vi.restoreAllMocks(); TestBed.resetTestingModule(); });

  function configure(characterState: { current: CharacterRecord }) {
    const update = vi.fn(async (_id: string, changes: Partial<CharacterRecord>) => {
      characterState.current = { ...characterState.current, ...changes };
      return characterState.current;
    });
    TestBed.configureTestingModule({ imports: [CharacterSheetPage], providers: [provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'hero' }) } } },
      { provide: CharacterService, useValue: { getById: vi.fn(async () => characterState.current), update } },
      { provide: CatalogDataService, useValue: { loadBundle: vi.fn(async () => bundle) } },
      { provide: MiniatureCatalogService, useValue: { load: vi.fn(async () => { throw new Error('Catálogo visual indisponível'); }) } },
    ] });
    return update;
  }

  it('keeps every sheet panel visible for a fresh character with no mechanical choices', async () => {
    const character = makeCharacter();
    character.status = 'draft';
    character.species = undefined;
    character.classProgression = [];
    character.background = undefined;
    character.abilities = undefined;
    character.hitPoints = undefined;
    character.armorClassSetup = undefined;
    character.movement = undefined;
    TestBed.configureTestingModule({ imports: [CharacterSheetOverviewComponent] });
    const fixture = TestBed.createComponent(CharacterSheetOverviewComponent);
    fixture.componentRef.setInput('character', character);
    fixture.componentRef.setInput('index', { manifest, catalogs: new Map() } satisfies CharacterCatalogIndex);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const headings = [...page.querySelectorAll('.sheet-overview .overview-panel h3')].map((heading) => heading.textContent?.trim());

    expect(page.querySelector('.sheet-profile')).not.toBeNull();
    expect(page.querySelector('.combat-band')).not.toBeNull();
    expect(page.querySelector('.sheet-profile')?.nextElementSibling).toBe(page.querySelector('.combat-band'));
    expect(page.querySelector('.combat-band')?.nextElementSibling).toBe(page.querySelector('.sheet-main'));
    expect(page.querySelector('.mana-resource .resource-value')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('— / —');
    expect(page.querySelector('.mana-track[role="meter"]')).toBeNull();
    expect(page.querySelector('.hp-track[role="meter"]')).toBeNull();
    expect(headings).toEqual(['Atributos', 'Perícias', 'Proficiências', 'Idiomas', 'Características', 'Talentos', 'Ataques e Conjuração', 'Magias', 'Inventário', 'História e Personalidade']);
    expect(page.querySelectorAll('.overview-panel')).toHaveLength(10);
    expect(page.querySelector('.ability-list')?.querySelectorAll('.ability-score')).toHaveLength(6);
    expect(page.querySelector('.skill-panel')?.querySelectorAll('.compact-list li')).toHaveLength(18);
    expect([...page.querySelectorAll('.proficiency-category h4')].map((heading) => heading.textContent?.trim())).toEqual(['Testes de Resistência']);
    expect(page.querySelector('.narrative-panel')?.textContent).toContain('Nenhuma informação narrativa registrada');
    expect(page.querySelector('.sheet-overview')?.textContent).toContain('—');
  });

  it('shows zero hit points as a defined value and keeps mana explicitly undefined', async () => {
    const character = makeCharacter();
    character.hitPoints = { ...character.hitPoints!, current: 0 };
    TestBed.configureTestingModule({ imports: [CharacterSheetOverviewComponent] });
    const fixture = TestBed.createComponent(CharacterSheetOverviewComponent);
    fixture.componentRef.setInput('character', character);
    fixture.componentRef.setInput('index', { manifest, catalogs: new Map() } satisfies CharacterCatalogIndex);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('.health-resource')?.getAttribute('data-resource-state')).toBe('zero');
    expect(page.querySelector('.health-resource .resource-value')?.getAttribute('data-zero')).toBe('true');
    expect(page.querySelector('.health-resource .resource-value')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('0 / 11 PV');
    expect(page.querySelector('.hp-track')?.getAttribute('role')).toBe('meter');
    expect(page.querySelector('.hp-track')?.getAttribute('aria-valuenow')).toBe('0');
    expect(page.querySelector('.mana-resource')?.getAttribute('data-resource-state')).toBe('undefined');
    expect(page.querySelector('.mana-resource .resource-value')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('— / —');
  });

  it('opens a saved character, shows rules projections, and resolves a skill check', async () => {
    const state = { current: makeCharacter() };
    configure(state);
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const fixture = TestBed.createComponent(CharacterSheetPage);
    fixture.detectChanges(); await fixture.whenStable(); await fixture.componentInstance.load('hero'); fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('#sheet-title')?.textContent).toContain('Mira');
    expect(page.querySelector('.sheet-overview')?.textContent).toContain('Mira');
    expect(page.textContent).toContain('Guerreiro 1');
    expect(page.textContent).toContain('CA');
    expect(page.textContent).toContain('Atletismo');
    expect(page.textContent).toContain('11 / 11 PV');
    expect(page.querySelector('.health-resource .resource-value')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('11 / 11 PV');
    expect(page.querySelector('.mana-resource .resource-value')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('— / —');
    expect(page.querySelector('.hp-track')?.getAttribute('aria-valuenow')).toBe('11');
    page.querySelector<HTMLButtonElement>('.skill-column .skill-roll')?.click();
    fixture.detectChanges();
    expect(page.querySelector('.check-result')?.textContent).toContain('falha');
  });

  it('persists a damage action on the aggregate and reads it back after reopening', async () => {
    const state = { current: makeCharacter() };
    const update = configure(state);
    const fixture = TestBed.createComponent(CharacterSheetPage);
    fixture.detectChanges(); await fixture.whenStable(); await fixture.componentInstance.load('hero'); fixture.detectChanges();
    fixture.componentInstance.damageAmount = 3;
    await fixture.componentInstance.applyDamage(); fixture.detectChanges();

    expect(update).toHaveBeenCalledWith('hero', { hitPoints: expect.objectContaining({ current: 8, maximum: 11 }) });
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('8 / 11 PV');
    await fixture.componentInstance.load('hero'); fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('8 / 11 PV');
  });

  it('shows unsupported condition domains and applies petrified poison immunity on the sheet', async () => {
    const character = makeCharacter();
    character.conditions = applyCondition(character.conditions, { id: 'stone', condition: 'petrified',
      source: { id: 'stone-source', name: 'Maldição pétrea' }, duration: { kind: 'indefinite' } });
    const update = configure({ current: character });
    const fixture = TestBed.createComponent(CharacterSheetPage);
    fixture.detectChanges(); await fixture.whenStable(); await fixture.componentInstance.load('hero'); fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.textContent).toContain('Efeitos ainda indisponíveis');
    expect(page.textContent).toContain('ações e reações');
    fixture.componentInstance.damageType = 'poison';
    fixture.componentInstance.damageAmount = 4;
    await fixture.componentInstance.applyDamage(); fixture.detectChanges();
    expect(update).toHaveBeenCalledWith('hero', { hitPoints: expect.objectContaining({ current: 11 }) });
    expect(page.textContent).toContain('Imunidade reduziu o dano de 4 para 0');
  });

  it('projects a real wizard spellcasting profile and preserves each class in a multiclass sheet', async () => {
    const character = makeCharacter();
    character.classProgression = [{ classId: 'classes.fighter', levels: 1 }, { classId: 'classes.wizard', levels: 1 }];
    character.abilities = createAbilityScoreSet({ strength: 15, dexterity: 14, constitution: 13, intelligence: 16, wisdom: 10, charisma: 8 });
    character.spellSelections = [{ spell: { category: 'spells', id: 'spells.light' }, kind: 'cantrip',
      source: { id: 'class:classes.wizard', name: 'Mago' }, ability: 'intelligence' }];
    character.spells = [{ category: 'spells', id: 'spells.light' }];
    configure({ current: character });
    const fixture = TestBed.createComponent(CharacterSheetPage);
    fixture.detectChanges(); await fixture.whenStable(); await fixture.componentInstance.load('hero'); fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('.profile-details')?.textContent).toContain('Guerreiro 1 / Mago 1');
    expect(page.querySelector('.attack-panel')?.textContent).toContain('CD 13');
    expect(page.querySelector('.spell-panel')?.textContent).toContain('1 magia selecionada');
    expect(page.querySelector('.panel[aria-labelledby="spells-title"] .catalog-description')?.textContent).toContain('Uma luz suave ilumina um objeto.');
    expect(page.querySelector('.panel[aria-labelledby="class-features-title"] .catalog-description')?.textContent).toContain('Recupere pontos de vida');
  });

  it('runs initiative, ability, saving throw, skill, attack, and damage rolls from the nine-panel overview', async () => {
    const state = { current: makeCharacter() };
    state.current.proficiencies = [{ id: 'strength-save', kind: 'saving-throw', target: 'strength', rank: 'proficient', source: { id: 'fighter', name: 'Guerreiro' } }];
    configure(state);
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const fixture = TestBed.createComponent(CharacterSheetPage);
    fixture.detectChanges(); await fixture.whenStable(); await fixture.componentInstance.load('hero'); fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    page.querySelector<HTMLButtonElement>('.initiative-metric .roll-action')?.click();
    fixture.detectChanges();
    expect(page.querySelector('.roll-result')?.textContent).toContain('Iniciativa +13');
    page.querySelector<HTMLButtonElement>('.ability-roll-actions .roll-action')?.click();
    fixture.detectChanges();
    expect(page.querySelector('.check-result')?.textContent).toContain('contra CD 15');
    page.querySelector<HTMLButtonElement>('.ability-roll-actions .roll-action:nth-child(2)')?.click();
    fixture.detectChanges();
    expect(page.querySelector('.check-result')?.textContent).toContain('sucesso');
    page.querySelector<HTMLButtonElement>('.skill-column .skill-roll')?.click();
    fixture.detectChanges();
    expect(page.querySelector('.check-result')?.textContent).toContain('falha');
    page.querySelector<HTMLButtonElement>('.attack-panel .weapon-actions .roll-action')?.click();
    fixture.detectChanges();
    expect(page.querySelector('.roll-result')?.textContent).toContain('Acerto, alcance e efeitos do alvo não foram determinados');
    page.querySelector<HTMLButtonElement>('.attack-panel .weapon-actions .roll-action:nth-child(2)')?.click();
    fixture.detectChanges();
    expect(page.querySelector('.roll-result')?.textContent).toContain('Dano Golpe desarmado');
    expect(state.current.hitPoints?.current).toBe(11);
  });

  it('runs rests through the rest engine, spends a selected Hit Die, recovers resources, and persists rest time', async () => {
    const character = makeCharacter();
    character.hitPoints = { ...character.hitPoints!, current: 5 };
    character.resources = [
      { id: 'class-resource:action-surge', name: 'Action Surge', source: { id: 'fighter', name: 'Guerreiro' }, current: 0, maximum: 1,
        recovery: { shortRest: 1, longRest: 'all', source: { id: 'fighter', name: 'Guerreiro' } } },
      { id: 'spell-slot:standard:1', name: 'Espaço de 1º círculo', source: { id: 'wizard', name: 'Mago' }, current: 0, maximum: 1,
        recovery: { longRest: 'all', source: { id: 'wizard', name: 'Mago' } } },
    ];
    const state = { current: character };
    const update = configure(state);
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const fixture = TestBed.createComponent(CharacterSheetPage);
    fixture.detectChanges(); await fixture.whenStable(); await fixture.componentInstance.load('hero'); fixture.detectChanges();

    fixture.componentInstance.hitDiceToSpend.fighter = 1;
    await fixture.componentInstance.rest('short'); fixture.detectChanges();
    expect(state.current.hitPoints).toMatchObject({ current: 11, hitDiceAllocations: [{ classId: 'fighter', levels: 1, used: 1 }] });
    expect(state.current.resources.find((resource) => resource.id === 'class-resource:action-surge')?.current).toBe(1);
    expect(state.current.restProgress?.elapsedMinutes).toBe(60);

    fixture.componentInstance.restMinutesBefore = 960;
    await fixture.componentInstance.rest('long'); fixture.detectChanges();
    expect(state.current.resources.find((resource) => resource.id === 'spell-slot:standard:1')?.current).toBe(1);
    expect(state.current.restProgress).toMatchObject({ elapsedMinutes: 1500, lastLongRestCompletedAt: 1500 });
    expect(update).toHaveBeenLastCalledWith('hero', expect.objectContaining({ restProgress: state.current.restProgress }));
    await fixture.componentInstance.load('hero'); fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Descanso longo concluído');
  });

  it('shows a draft notice with an edit destination instead of exposing game actions', async () => {
    const draft = makeCharacter(); draft.status = 'draft';
    configure({ current: draft });
    const fixture = TestBed.createComponent(CharacterSheetPage);
    fixture.detectChanges(); await fixture.whenStable(); await fixture.componentInstance.load('hero'); fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('.draft-sheet-notice')?.textContent).toContain('Continuar edição');
    expect(page.querySelector('.vitals-panel')).toBeNull();
    expect(page.querySelector('app-character-sheet-overview')).toBeNull();
  });

  it('shows only class features already gained at the character level', async () => {
    const fighterCatalog = catalogs.get('classes')!;
    const fighter = fighterCatalog.records.find(record => record.id === 'classes.fighter')!;
    const original = fighter.mechanics['features'];
    fighter.mechanics['features'] = [
      { name: 'Característica adquirida', gained_at: [{ level: 1 }] },
      { name: 'Característica futura', gained_at: [{ level: 2 }] },
    ];
    try {
      configure({ current: makeCharacter() });
      const fixture = TestBed.createComponent(CharacterSheetPage);
      fixture.detectChanges(); await fixture.whenStable(); await fixture.componentInstance.load('hero'); fixture.detectChanges();
      const page = fixture.nativeElement as HTMLElement;
      expect(page.querySelector('.feature-panel')?.textContent).toContain('Característica adquirida');
      expect(page.querySelector('.feature-panel')?.textContent).not.toContain('Característica futura');
    } finally { fighter.mechanics['features'] = original; }
  });

  it('buys a catalog item on the sheet and restores its quantity and wallet after reopening', async () => {
    const character = makeCharacter();
    character.currency = { cp: 0, sp: 0, ep: 0, gp: 10, pp: 0 };
    character.currencyGrants = [{ source: { id: 'test:grant', name: 'Teste' }, currency: { ...character.currency } }];
    const state = { current: character };
    const update = configure(state);
    const fixture = TestBed.createComponent(CharacterSheetPage);
    fixture.detectChanges(); await fixture.whenStable(); await fixture.componentInstance.load('hero'); fixture.detectChanges();
    fixture.componentInstance.selectedItemId = 'equipment:equipment.backpack';
    fixture.componentInstance.itemQuantity = 2;
    await fixture.componentInstance.buyItem(); fixture.detectChanges();

    expect(update).toHaveBeenCalledWith('hero', expect.objectContaining({
      inventory: [{ item: { id: 'equipment.backpack', category: 'equipment' }, quantity: 2 }],
      currency: { cp: 0, sp: 0, ep: 0, gp: 6, pp: 0 },
      currencyGrants: [{ source: { id: 'test:grant', name: 'Teste' }, currency: { cp: 0, sp: 0, ep: 0, gp: 10, pp: 0 } }],
      currencyTransactions: [{ id: expect.any(String), copperDelta: -400 }],
    }));
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Mochila × 2');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('6 GP');
    await fixture.componentInstance.load('hero'); fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Mochila × 2');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('6 GP');
  });
});
