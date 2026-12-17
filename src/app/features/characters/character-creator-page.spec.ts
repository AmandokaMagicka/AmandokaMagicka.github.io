import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { CharacterRecord } from '../../../engine/characters/character';
import { CharacterService } from '../../core/characters/character.service';
import { CharacterDraftProgressService } from '../../core/characters/character-draft-progress.service';
import { CharacterCreatorPage } from './character-creator-page';
import { LocalAccountService } from '../../core/profile/local-account.service';
import { characterCreatorSessionGuard } from './character-creator.guard';
import { ActivatedRouteSnapshot, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { CatalogDataService } from '../../core/services/catalog-data.service';
import { MiniatureCatalogService } from '../../core/characters/miniature-catalog.service';

const draft = { id: 'draft-1', name: 'Mira', status: 'draft', updatedAt: '2026-12-04T12:00:00.000Z' } as CharacterRecord;

describe('Character creator route access', () => {
  it('allows the creator only with an active local session', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: LocalAccountService, useValue: { signedIn: true } }] });
    expect(TestBed.runInInjectionContext(() => characterCreatorSessionGuard({} as ActivatedRouteSnapshot, { url: '/personagens/criar' } as RouterStateSnapshot))).toBe(true);
  });

  it('redirects guests to the home page and keeps the requested destination', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: LocalAccountService, useValue: { signedIn: false } }] });
    const result = TestBed.runInInjectionContext(() => characterCreatorSessionGuard({} as ActivatedRouteSnapshot, { url: '/personagens/criar' } as RouterStateSnapshot));
    expect(result instanceof UrlTree).toBe(true);
    const router = TestBed.inject(Router);
    expect(router.serializeUrl(result as UrlTree)).toContain('returnTo=%2Fpersonagens%2Fcriar');
  });
});

describe('CharacterCreatorPage', () => {
  let drafts: CharacterRecord[];
  let service: { list: ReturnType<typeof vi.fn>; createDraft: ReturnType<typeof vi.fn>; getById: ReturnType<typeof vi.fn>; saveDraftProgressIfCurrent: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn>; updateProgress: ReturnType<typeof vi.fn>; complete: ReturnType<typeof vi.fn> };
  let navigation: ReturnType<typeof vi.fn>;
  let queryParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    drafts = [draft];
    service = {
      list: vi.fn().mockImplementation(async () => drafts),
      createDraft: vi.fn().mockImplementation(async (name: string) => {
        const created = { ...draft, id: 'new-draft', name, updatedAt: '2026-12-15T12:00:00.000Z' } as CharacterRecord;
        drafts = [...drafts, created];
        return created;
      }),
      getById: vi.fn().mockImplementation(async (id: string) => drafts.find((record) => record.id === id) ?? null),
      saveDraftProgressIfCurrent: vi.fn().mockImplementation(async (record: CharacterRecord) => record),
      update: vi.fn().mockImplementation(async (_id: string, changes: Partial<CharacterRecord>) => ({ ...draft, ...changes })),
      updateProgress: vi.fn().mockImplementation(async (_id: string, changes: Partial<CharacterRecord>) => ({ ...draft, ...changes })),
      complete: vi.fn(),
    };
    navigation = vi.fn().mockResolvedValue(true);
    queryParams = new BehaviorSubject(convertToParamMap({}));
    await TestBed.configureTestingModule({
      imports: [CharacterCreatorPage],
      providers: [
        { provide: CharacterService, useValue: service },
        { provide: CatalogDataService, useValue: { loadBundle: vi.fn().mockResolvedValue({ manifest: { sourceVersion: 'test' }, catalogs: new Map() }) } },
        { provide: MiniatureCatalogService, useValue: { load: vi.fn().mockRejectedValue(new Error('catalog fixture unavailable')) } },
        { provide: LocalAccountService, useValue: { account: { nickname: 'Tester', createdAt: '2026-12-15T12:00:00.000Z' }, experienceMode: 'standard', onSessionChange: () => () => undefined } },
        { provide: CharacterDraftProgressService,
          useValue: { read: vi.fn().mockReturnValue({ status: 'missing' }), write: vi.fn().mockReturnValue('saved'), clear: vi.fn().mockReturnValue('saved') } },
        { provide: ActivatedRoute, useValue: { queryParamMap: queryParams.asObservable(), snapshot: { queryParamMap: convertToParamMap({}) } } },
        { provide: Router, useValue: { navigate: navigation } },
      ],
    }).compileComponents();
  });

  it('lists resumable drafts and opens the staged flow when one is selected', async () => {
    const fixture = TestBed.createComponent(CharacterCreatorPage);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.drafts).toEqual([draft]);
    expect(element.querySelector('.draft-list')?.textContent).toContain('Mira');
    element.querySelector<HTMLButtonElement>('.resume-action')?.click();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    expect(element.querySelector('.wizard-shell')).not.toBeNull();
    expect(element.querySelectorAll('.step-tab')).toHaveLength(9);
    expect(navigation).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { draft: 'draft-1', step: 1 } }));
  });

  it('creates a draft, saves before navigating and opens the stage form', async () => {
    const fixture = TestBed.createComponent(CharacterCreatorPage);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    const page = fixture.componentInstance;
    await page.startDraft();
    expect(service.createDraft).toHaveBeenCalledWith('Novo personagem');
    await page.goToStep(2);
    fixture.detectChanges();
    expect(page.activeStep).toBe(2);
    expect(service.saveDraftProgressIfCurrent).toHaveBeenCalledWith(expect.objectContaining({ id: 'new-draft' }), expect.any(String), expect.any(String));
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Espécie e classe');
    await page.saveDraft();
    expect(service.saveDraftProgressIfCurrent).toHaveBeenCalledWith(expect.objectContaining({ id: 'new-draft' }), expect.any(String), expect.any(String));
    expect(page.saveMessage).toContain('Personagem salvo');
    expect(navigation).toHaveBeenCalledWith(['/personagens']);
  });

  it('keeps required identity and unawarded equipment visibly incomplete', async () => {
    const fixture = TestBed.createComponent(CharacterCreatorPage);
    fixture.detectChanges();
    await fixture.whenStable();
    const page = fixture.componentInstance;
    await page.startDraft();
    page.activeDraft = { ...page.activeDraft!, startingEquipment: { awarded: false } };
    expect(page.stepComplete(1)).toBe(false);
    expect(page.stepComplete(6)).toBe(false);
    expect(page.pendingWarnings).toEqual(expect.arrayContaining([
      expect.stringContaining('Identidade: preencha'),
      'Equipamento: confirme os itens iniciais.',
    ]));
    await page.goToPending('Equipamento: confirme os itens iniciais.');
    expect(page.activeStep).toBe(6);
  });

  it('preserves appearance changes when navigating to another stage', async () => {
    const fixture = TestBed.createComponent(CharacterCreatorPage);
    fixture.detectChanges();
    await fixture.whenStable();
    const page = fixture.componentInstance;
    await page.startDraft();
    page.activeStep = 8;
    const appearance = { version: 1, layers: [] };
    page.appearanceEditor = { appearance, error: '' } as never;
    await page.goToStep(1);
    expect(service.saveDraftProgressIfCurrent).toHaveBeenCalledWith(expect.objectContaining({ miniatureAppearance: appearance }), expect.any(String), expect.any(String));
    expect(page.activeStep).toBe(1);
  });

  it('keeps the first background ability increase while the second choice is pending', async () => {
    const fixture = TestBed.createComponent(CharacterCreatorPage);
    fixture.detectChanges();
    await fixture.whenStable();
    const page = fixture.componentInstance;
    const persistIncrease = vi.spyOn(page as unknown as {
      setBackgroundIncrease: (value: NonNullable<CharacterRecord['backgroundAbilityIncrease']>) => Promise<void>;
    }, 'setBackgroundIncrease').mockResolvedValue();

    await page.setBackgroundIncreaseTwo('wisdom');
    expect(page.backgroundIncreaseByTwo).toBe('wisdom');
    expect(persistIncrease).not.toHaveBeenCalled();

    await page.setBackgroundIncreaseOne('intelligence');
    expect(persistIncrease).toHaveBeenCalledWith({ kind: 'two', increaseByTwo: 'wisdom', increaseByOne: 'intelligence' });
  });

  it('keeps the name entered in the visible creator field when advancing and saving the draft', async () => {
    const fixture = TestBed.createComponent(CharacterCreatorPage);
    fixture.detectChanges();
    await fixture.whenStable();
    const page = fixture.componentInstance;
    await page.startDraft();
    fixture.detectChanges();
    const name = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[name="name"]')!;
    name.value = 'Ranger Regression';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    const age = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[name="age"]')!;
    age.value = '28';
    age.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    expect(page.nameDraft).toBe('Ranger Regression');
    await page.goToStep(2);
    expect(service.saveDraftProgressIfCurrent).toHaveBeenCalledWith(expect.objectContaining({ name: 'Ranger Regression', identity: expect.objectContaining({ age: 28 }) }), expect.any(String), expect.any(String));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('#creator-title')?.textContent).toContain('Ranger Regression');
  });

  it('restores the persisted character name when editing through the library route', async () => {
    const saved = { ...draft, name: 'Elyra Revisada', status: 'complete', classProgression: [], feats: [], languages: [] } as CharacterRecord;
    service.list.mockResolvedValue([saved]);
    const fixture = TestBed.createComponent(CharacterCreatorPage);
    const page = fixture.componentInstance;
    await page.loadRouteDraft(saved.id);

    expect(page.nameDraft).toBe('Elyra Revisada');
    expect(page.activeDraft?.name).toBe('Elyra Revisada');
  });

  it('renders each of the seven F04-I.2–I.8 forms and the final character sheet inside the existing wizard', async () => {
    const fixture = TestBed.createComponent(CharacterCreatorPage);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    const page = fixture.componentInstance;
    await page.resumeDraft(draft);
    fixture.detectChanges();
    const expected = ['Espécie e classe', 'Antecedente, talentos e idiomas', 'Distribuição de atributos', 'Perícias e proficiências',
      'Equipamentos iniciais', 'Seleção de magias', 'Aparência', 'Ficha de Personagem'];
    for (let index = 0; index < expected.length; index++) {
      await page.goToStep(index + 2);
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).querySelector('.wizard-shell'), `stage ${index + 2}, active draft ${String(page.activeDraft?.id)}`).not.toBeNull();
      expect((fixture.nativeElement as HTMLElement).querySelector('.step-panel h2')?.textContent?.trim()).toBe(expected[index]);
    }
  });

  it('saves and returns to the character list when finalizing an incomplete draft', async () => {
    const fixture = TestBed.createComponent(CharacterCreatorPage);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const page = fixture.componentInstance;
    await page.loadRouteDraft(null);
    await page.resumeDraft(draft);
    await page.goToStep(9);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('.sheet-overview')).not.toBeNull();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Salvar personagem e finalizar');
    await page.completeCharacter();

    expect(service.saveDraftProgressIfCurrent).toHaveBeenCalledWith(expect.objectContaining({ id: draft.id }), expect.any(String), expect.any(String));
    expect(service.complete).not.toHaveBeenCalled();
    expect(navigation).toHaveBeenCalledWith(['/personagens']);
  });
});
