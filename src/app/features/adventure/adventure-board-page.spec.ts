import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { CharacterService } from '../../core/characters/character.service';
import { MiniatureCatalogService } from '../../core/characters/miniature-catalog.service';
import { CatalogDataService } from '../../core/services/catalog-data.service';
import { CharacterRecord } from '../../../engine/characters/character';
import { createAbilityScoreSet } from '../../../engine/rules/abilities';
import { createConditionState } from '../../../engine/rules/conditions';
import { createHitPointTrack } from '../../../engine/rules/hit-points-armor';
import { CatalogFile } from '../../../engine/catalog/catalog-types';
import { AdventureBoardPage } from './adventure-board-page';
import { startCombat } from '../../../engine/adventure/combat';
import { AdventureCampaignStorageService } from '../../core/adventure/adventure-campaign-storage.service';
import { campaignIdForCharacter } from '../../../engine/adventure/campaign-save';

describe('AdventureBoardPage', () => {
  let fixture: ComponentFixture<AdventureBoardPage>;
  let component: AdventureBoardPage;

  beforeEach(async () => {
    const character = { id: 'character.test', name: 'Lyra', status: 'complete', experience: 0, species: { id: 'species.human', category: 'species' },
      classProgression: [{ classId: 'class.fighter', levels: 1 }], abilities: createAbilityScoreSet({ strength: 10, dexterity: 10,
        constitution: 10, intelligence: 10, wisdom: 10, charisma: 10 }), proficiencies: [], hitPoints: createHitPointTrack('fighter', 0),
      movement: { walk: 30 }, conditions: createConditionState('character.test'), inventory: [], equipment: {} } as unknown as CharacterRecord;
    let persisted = character;
    const species = { formatVersion: 1, category: 'species', records: [{ id: 'species.human', name: 'Human', category: 'species',
      mechanics: { size: 'Medium' }, source: { documentId: 'srd', reference: 'species' }, relationships: [], execution: 'supported' }] } as CatalogFile;
    const monsters = { formatVersion: 1, category: 'monsters', records: [{ id: 'monsters.goblin-minion', name: 'Goblin Minion', category: 'monsters',
      mechanics: { armor_class: 12, hit_points: 7, experience_points: 25, initiative_bonus: 2, size: { name: 'Small' }, speed: { walk: 30 }, actions: [
        { name: 'Dagger', attacks: [{ to_hit_mod: 4, reach: 5, range: 20, long_range: 60, damage_die_count: 1,
          damage_die_type: 'D4', damage_bonus: 2, extra_damage_type: { key: 'piercing' } }] },
        { name: 'Nimble Escape', action_type: 'BONUS_ACTION', desc: 'Disengage.' },
      ] }, source: { documentId: 'srd-5.2.1', reference: 'SRD p. 254', page: 254 }, relationships: [], execution: 'pending' }] } as CatalogFile;
    await TestBed.configureTestingModule({ imports: [AdventureBoardPage], providers: [provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => character.id } } } },
      { provide: CharacterService, useValue: { getById: vi.fn().mockResolvedValue(character),
        beginAdventure: vi.fn(async () => { persisted = { ...persisted, status: 'in-adventure', campaignId: campaignIdForCharacter(character.id) } as CharacterRecord; return persisted; }),
        finishAdventure: vi.fn(async () => { const { campaignId: _campaignId, ...record } = persisted; persisted = { ...record, status: 'complete' } as CharacterRecord; return persisted; }),
        updateProgress: vi.fn(async (_id: string, changes: Partial<CharacterRecord>) => {
          persisted = { ...persisted, ...changes } as CharacterRecord; return persisted;
        }) } },
      { provide: AdventureCampaignStorageService, useValue: { activeScope: () => 'test-account',
        load: () => ({ status: 'missing' }), save: vi.fn(), campaignId: campaignIdForCharacter } },
      { provide: CatalogDataService, useValue: { loadBundle: vi.fn().mockResolvedValue({ manifest: { sourceVersion: 'test', catalogs: {} },
        catalogs: new Map([['species', species], ['monsters', monsters]]), locale: { locale: 'pt-BR', translations: {} } }) } },
      { provide: MiniatureCatalogService, useValue: { load: vi.fn().mockRejectedValue(new Error('art unavailable')) } },
    ] }).compileComponents();
    fixture = TestBed.createComponent(AdventureBoardPage);
    component = fixture.componentInstance;
    component.interactionRandom = () => 0.999;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('renders the serializable scene grid and entity/object lists without requiring final artwork', () => {
    expect(fixture.nativeElement.querySelector('#board-title')?.textContent).toContain('Lyra');
    expect(fixture.nativeElement.querySelectorAll('.board-cell')).toHaveLength(14 * 10);
    expect(fixture.nativeElement.querySelectorAll('.entity-choice')).toHaveLength(4);
    expect(fixture.nativeElement.querySelector('.combat-section h3')?.textContent).toContain('Combate');
    expect(fixture.nativeElement.querySelectorAll('.board-object-list li')).toHaveLength(2);
    expect(fixture.nativeElement.textContent).toContain('composição das miniaturas não carregou');
    expect(fixture.nativeElement.textContent).toContain('ocupação validada');
  });

  it('keeps direct object action names aligned with their visible text', () => {
    const action = fixture.nativeElement.querySelector('.object-action') as HTMLButtonElement;
    expect(action).toBeTruthy();
    expect(action.getAttribute('aria-label')).toBeNull();
    expect(action.textContent?.trim()).toContain('Procurar sinais');
  });

  it('explains that a terminal campaign failure is preserved but cannot be resumed for a safe retry', async () => {
    (component as unknown as { recordCampaignSignal(signal: 'combat-defeat', eventId: string): void })
      .recordCampaignSignal('combat-defeat', 'combat-defeat:test');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.campaignStateLabel).toBe('Interrompida · desfecho registrado');
    expect(component.campaignNextAction).toContain('retentativa não está disponível');
    expect(component.campaignGuidance.title).toBe('Desfecho registrado');
    expect(component.campaignGuidance.body).toContain('não reabre o combate encerrado');
    expect(fixture.nativeElement.textContent).toContain('Interrompida · desfecho registrado');
    expect(fixture.nativeElement.textContent).toContain('retentativa segura neste checkpoint');
  });

  it('provides the fighter resource independently from spell selections', () => {
    const source = { id: 'class:classes.fighter:second-wind', name: 'Second Wind' };
    component.character = { ...component.character!, classProgression: [{ classId: 'classes.fighter', levels: 1 }] };
    component.runtime!.actors['player'].restProfile!.resources = [{ id: 'class-resource:classes.fighter:second-wind', name: 'Second Wind',
      source, current: 2, maximum: 2, recovery: { shortRest: 1, longRest: 'all', source } }];
    expect(component.adventureFeatures()).toMatchObject([{ id: 'second-wind', available: true, uses: 2, maximum: 2 }]);

    expect(component.character?.spellSelections).toBeUndefined();
  });

  it('carries rest time and recovery bookkeeping between the character and adventure runtime', async () => {
    const progress = { elapsedMinutes: 120, abilityReductions: [], hitPointMaximumReductions: [],
      lastLongRestCompletedAt: null, appliedRestIds: [] };
    component.character = { ...component.character!, restProgress: progress };
    (component as unknown as { runtimeByScene: Record<string, unknown> }).runtimeByScene = {};
    component.selectScene('scene.moonlit-grove');
    expect(component.runtime?.elapsedMinutes).toBe(120);
    expect(component.runtime?.actors['player'].restProfile).toMatchObject({ abilityReductions: [], hitPointMaximumReductions: [],
      lastLongRestCompletedAt: null, appliedRestIds: [] });

    const nextState = structuredClone(component.runtime!);
    nextState.elapsedMinutes = 180;
    const commit = (component as unknown as { commitCombatState(value: typeof nextState): Promise<void> }).commitCombatState.bind(component);
    await commit(nextState);
    expect(component.character?.restProgress).toMatchObject({ elapsedMinutes: 180, appliedRestIds: [] });
  });

  it('uses persisted runtime free-casting uses when restoring adventure spell availability', () => {
    const selection = { spell: { id: 'spells.hunters-mark', category: 'spells' as const }, kind: 'feature' as const,
      source: { id: 'grant:class:classes.ranger:favored-enemy', name: 'Favored Enemy' }, ability: 'wisdom' as const,
      freeCasting: { maximum: 2, current: 2, recovery: 'longRest' as const, canUseSpellSlots: true } };
    const spellRecord = { id: 'spells.hunters-mark', name: "Hunter's Mark", category: 'spells', mechanics: {
      level: 1, classes: [{ name: 'Ranger' }], range: 90, casting_time: 'bonus-action', concentration: true, ritual: false,
      target_type: 'creature', target_count: 1, shape_type: null, shape_size: null, material: false, material_specified: '',
      material_consumed: false, verbal: true, somatic: false, duration: '1 hour', attack_roll: true, saving_throw_ability: '',
      damage_roll: '1d6', damage_types: ['force'],
    }, source: { documentId: 'srd', reference: 'spell' }, relationships: [], execution: 'pending' };
    component.combatCatalogIndex = { ...component.combatCatalogIndex!, catalogs: new Map([
      ...component.combatCatalogIndex!.catalogs, ['spells', { formatVersion: 1, category: 'spells', records: [spellRecord] } as CatalogFile],
    ]) };
    component.character = { ...component.character!, classProgression: [{ classId: 'classes.ranger', levels: 1 }],
      spellSelections: [selection], resources: [] };
    component.runtime!.actors['player'].spellSelections = [{ ...selection, freeCasting: { ...selection.freeCasting, current: 0 } }];

    expect(component.adventureSpells()[0]).toMatchObject({ available: false, reason: 'Sem conjuração gratuita ou espaço de magia compatível.' });
  });

  it('switches between scenes while keeping each scene’s dimensions and placements', () => {
    const cryptButton = [...fixture.nativeElement.querySelectorAll('.scene-option')]
      .find((button: Element) => button.textContent?.includes('Cripta Afundada')) as HTMLButtonElement;
    cryptButton.click();
    fixture.detectChanges();
    expect(component.scene?.columns).toBe(10);
    expect(component.scene?.rows).toBe(12);
    expect(component.scene?.entities.find((entity) => entity.id === 'player')?.name).toBe('Lyra');
    expect(component.cells).toHaveLength(10 * 12);
    expect(fixture.nativeElement.querySelectorAll('.board-cell')).toHaveLength(10 * 12);
    expect(fixture.nativeElement.querySelector('#scene-title')?.textContent).toContain('Cripta Afundada');
  });

  it('keeps one versioned campaign ledger when crossing between the two authored chapters', () => {
    const grove = component.runtime!.campaign!;
    expect(grove.eventIds).toContain('scene:scene.moonlit-grove');
    component.selectScene('scene.sunken-crypt');
    expect(component.runtime?.campaign?.eventIds).toEqual(expect.arrayContaining([
      'scene:scene.moonlit-grove', 'scene:scene.sunken-crypt',
    ]));
    expect(JSON.parse(JSON.stringify(component.runtime?.campaign))).toEqual(component.runtime?.campaign);
  });

  it('uses the accessible entity controls only to highlight a token selection', () => {
    const guideChoice = [...fixture.nativeElement.querySelectorAll('.entity-choice')]
      .find((button: Element) => button.textContent?.includes('Guia da Clareira')) as HTMLButtonElement;
    guideChoice.click();
    fixture.detectChanges();
    const choice = fixture.nativeElement.querySelector('[aria-pressed="true"].entity-choice') as HTMLButtonElement;
    expect(choice?.textContent).toContain('Guia da Clareira');
  });

  it('awards catalog XP once when combat reaches victory and persists the reward ledger', async () => {
    const definition = (id: string, team: 'party' | 'hostile') => ({ id, name: id, team, armorClass: 10,
      initiativeModifier: 0, speedFeet: 30, attacks: [], bonusActions: [], bonusAttackIds: [], lightAttackIds: [],
      damageResistances: [], damageImmunities: [], damageVulnerabilities: [], conditionImmunities: [] });
    const state = startCombat(component.runtime!, [definition('player', 'party'), definition('goblin-minion', 'hostile')], 'test-combat', () => 0).state;
    state.combat!.status = 'victory';
    (component as unknown as { changeDetector: { detectChanges: () => void } }).changeDetector.detectChanges = vi.fn();
    component.selectCombatCreature('monsters.goblin-minion');
    const commit = (component as unknown as { commitCombatState(value: typeof state): Promise<void> }).commitCombatState.bind(component);
    await commit(state);
    await commit(state);
    expect(component.character).toMatchObject({ experience: 25, experienceEventIds: ['combat:scene.moonlit-grove:monsters.goblin-minion:goblin-minion'] });
    expect((TestBed.inject(CharacterService) as unknown as { updateProgress: ReturnType<typeof vi.fn> }).updateProgress).toHaveBeenCalledTimes(2);
  });

  it('makes the independently scrollable combat history reachable by keyboard', async () => {
    const definition = (id: string, team: 'party' | 'hostile') => ({ id, name: id, team, armorClass: 10,
      initiativeModifier: 0, speedFeet: 30, attacks: [], bonusActions: [], bonusAttackIds: [], lightAttackIds: [],
      damageResistances: [], damageImmunities: [], damageVulnerabilities: [], conditionImmunities: [] });
    const state = startCombat(component.runtime!, [definition('player', 'party'), definition('goblin-minion', 'hostile')],
      'keyboard-history', () => 0).state;
    component.scene = state.scene;
    component.runtime = state;
    (component as unknown as { runtimeByScene: Record<string, typeof state> }).runtimeByScene[state.scene.id] = state;
    expect(component.hasF11Encounter()).toBe(true);
    (component as unknown as { changeDetector: { detectChanges: () => void } }).changeDetector.detectChanges();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(component.runtime?.combat?.status).toBe('active');
    expect(fixture.nativeElement.querySelector('.combat-history > ol')?.getAttribute('tabindex')).toBe('0');
  });

  it('requires proximity for dialogue, records a consequence and carries it across scenes', async () => {
    expect(fixture.nativeElement.querySelectorAll('.npc-dialogue-list li')).toHaveLength(1);
    const moveTo = async (position: { column: number; row: number }) => {
      (fixture.nativeElement.querySelector('.movement-section .movement-action') as HTMLButtonElement).click();
      fixture.detectChanges();
      const destination = component.reachablePositions.find((candidate) => candidate.path.at(-1)?.column === position.column
        && candidate.path.at(-1)?.row === position.row);
      expect(destination).toBeDefined();
      const showAll = fixture.nativeElement.querySelector('.show-destinations') as HTMLButtonElement;
      if (showAll) { showAll.click(); fixture.detectChanges(); }
      const choice = [...fixture.nativeElement.querySelectorAll('.destination-choice')]
        .find((button: Element) => button.textContent?.includes(component.destinationLabel(destination!))) as HTMLButtonElement;
      expect(choice).toBeDefined();
      choice.click(); fixture.detectChanges();
      (fixture.nativeElement.querySelector('.movement-preview .movement-action') as HTMLButtonElement).click();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const distant = fixture.nativeElement.querySelector('[aria-label="Conversar com Guia da Clareira"]') as HTMLButtonElement;
    expect(distant.disabled).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Fora de alcance');

    await moveTo({ column: 6.5, row: 4.5 });
    const guide = fixture.nativeElement.querySelector('[aria-label="Conversar com Guia da Clareira"]') as HTMLButtonElement;
    expect(guide.disabled).toBe(false);
    guide.click();
    fixture.detectChanges();
    expect(component.runtime!.dialogue.activeNpcId).toBe('grove-guide');
    expect(fixture.nativeElement.querySelector('.dialogue-line')?.textContent).toContain('A mata repete vozes');
    const offer = [...fixture.nativeElement.querySelectorAll('.dialogue-choice')]
      .find((button: Element) => button.textContent?.includes('Oferecer ajuda')) as HTMLButtonElement;
    offer.click(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.dialogue-line')?.textContent).toContain('pedra lembra promessas');
    expect(fixture.nativeElement.querySelector('.dialogue-message')?.textContent).toContain('confiarei');
    (fixture.nativeElement.querySelector('.dialogue-choice') as HTMLButtonElement).click(); fixture.detectChanges();
    expect(component.runtime!.dialogue.flags).toContain('grove.guide-trust');

    component.selectScene('scene.sunken-crypt');
    fixture.detectChanges();
    await moveTo({ column: 6.5, row: 3.5 });
    (fixture.nativeElement.querySelector('[aria-label="Conversar com Guardião da Cripta"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    const conditional = [...fixture.nativeElement.querySelectorAll('.dialogue-choice')]
      .find((button: Element) => button.textContent?.includes('confiou em você')) as HTMLButtonElement;
    expect(conditional.disabled).toBe(false);
    conditional.click(); fixture.detectChanges();
    expect(component.runtime!.dialogue.flags).toContain('crypt.trusted-by-warden');
    expect(fixture.nativeElement.textContent).toContain('permitir passagem segura');
    expect(JSON.parse(JSON.stringify(component.runtime)).dialogue.flags).toContain('crypt.trusted-by-warden');
  });

  it('previews a reachable destination and confirms the same validated route', () => {
    (fixture.nativeElement.querySelector('.movement-action') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.reachable-cell').length).toBeGreaterThan(0);
    const candidate = component.reachablePositions.find((item) => item.path.at(-1)?.column === 3.5
      && item.path.at(-1)?.row === 2.5)!;
    const destination = [...fixture.nativeElement.querySelectorAll('.destination-choice')]
      .find((button: Element) => button.textContent?.includes(component.destinationLabel(candidate))) as HTMLButtonElement;
    destination.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.movement-preview')?.textContent ?? '').toContain('custo');
    const confirm = fixture.nativeElement.querySelector('.movement-preview .movement-action') as HTMLButtonElement;
    expect(confirm.disabled).toBe(false);
    confirm.click();
    fixture.detectChanges();
    expect(component.movementMessage).toContain('Movimento confirmado');
    expect(component.scene?.entities.find((entity) => entity.id === 'player')?.position).toEqual({ column: 3.5, row: 2.5 });
    expect(fixture.nativeElement.querySelector('.board-status')?.textContent).toContain('Movimento confirmado');
  });

  it('uses conditions to reduce the character’s effective movement', () => {
    component.runtime!.actors['player'].conditions.applications.push({ id: 'tired', condition: 'exhaustion', exhaustionLevels: 2,
      source: { id: 'test', name: 'Teste' }, duration: { kind: 'indefinite' } });
    expect(component.effectiveMovementFeet()).toBe(20);
  });

  it('reveals hidden elements, resolves checks, and reflects object states in the accessible list', () => {
    const unknownObject = [...fixture.nativeElement.querySelectorAll('.interactive-object')]
      .find((item: Element) => item.textContent?.includes('Elemento oculto')) as HTMLElement;
    expect(unknownObject.textContent).toContain('Sinal não descoberto');
    expect(unknownObject.textContent).toContain('Procurar sinais');
    (unknownObject.querySelector('.object-action') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.objectIsDiscovered(component.scene!.objects[0])).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('descoberto');
    expect(component.exploration?.events[0].check?.skill).toBe('perception');
    component.selectScene('scene.sunken-crypt');
    component.selectScene('scene.moonlit-grove');
    expect(component.objectIsDiscovered(component.scene!.objects[0])).toBe(true);
    expect(component.exploration?.events).toHaveLength(1);
  });

  it('keeps movement and interaction checkpoints isolated by scene and JSON-serializable', async () => {
    const grove = component.scene!;
    const altar = grove.objects.find((object) => object.id === 'moon-altar')!;
    await component.performObjectAction(altar, altar.actions!.find((action) => action.id === 'perceive')!);
    component.beginMovement();
    const destination = component.reachablePositions.find((candidate) => candidate.path.at(-1)?.column === 3.5
      && candidate.path.at(-1)?.row === 2.5)!;
    component.previewMovement(destination);
    await component.confirmMovement();
    fixture.detectChanges();
    const expectedPosition = { column: 3.5, row: 2.5 };

    component.selectScene('scene.sunken-crypt');
    component.selectScene('scene.moonlit-grove');
    expect(component.scene?.entities.find((entity) => entity.id === 'player')?.position).toEqual(expectedPosition);
    expect(component.exploration?.objects['moon-altar'].discovery).toBe('discovered');
    expect(component.exploration?.events).toHaveLength(1);

    const saved = vi.mocked(TestBed.inject(AdventureCampaignStorageService).save).mock.calls.at(-1)?.[1];
    expect(saved?.explorationByScene['scene.moonlit-grove'].objects['moon-altar'].discovery).toBe('discovered');
    expect(saved?.runtimeByScene['scene.moonlit-grove'].scene.entities.find((entity) => entity.id === 'player')?.position)
      .toEqual(expectedPosition);
    expect(JSON.parse(JSON.stringify(saved))).toEqual(saved);
  });

  it('blocks exploration actions when the runtime actor is incapacitated', async () => {
    const altar = component.scene!.objects.find((object) => object.id === 'moon-altar')!;
    const perceive = altar.actions!.find((action) => action.id === 'perceive')!;
    component.runtime!.actors['player'].conditions.applications.push({ id: 'test-unconscious', condition: 'unconscious',
      source: { id: 'test', name: 'Teste de condição' }, duration: { kind: 'indefinite' } });
    fixture.detectChanges();

    expect(component.canPerformObjectAction(altar, perceive)).toBe(false);
    await component.performObjectAction(altar, perceive);
    expect(component.exploration?.objects['moon-altar'].discovery).toBe('unknown');
    expect(component.exploration?.events).toHaveLength(0);
  });

  it('prevents out-of-range and repeated object effects through both the view model and engine result', () => {
    const gate = component.scene!.objects.find((object) => object.id === 'grove-gate')!;
    const open = gate.actions![0];
    expect(component.canPerformObjectAction(gate, open)).toBe(false);
    component.scene!.entities.find((entity) => entity.id === 'player')!.position = { column: 8.5, row: 4.5 };
    expect(component.canPerformObjectAction(gate, open)).toBe(true);
    component.performObjectAction(gate, open);
    fixture.detectChanges();
    expect(component.objectStatus(gate).open).toBe(true);
    expect(component.objectInteractionAccessibility(gate)).toBe('aberto');
    expect(component.availableObjectActions(gate)).toHaveLength(0);
  });
});
