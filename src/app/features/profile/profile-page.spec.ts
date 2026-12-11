import { TestBed } from '@angular/core/testing';
import { ProfilePage } from './profile-page';
import { LocalProfileService } from '../../core/profile/local-profile.service';
import { LocalStorageService } from '../../core/storage/local-storage.service';
import { PROFILE_IMAGE_REPOSITORY, ProfileImageRepository } from '../../core/profile/profile-image.service';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { Location } from '@angular/common';
import { MAJOR_ARCANA_AVATARS, ZODIAC_AVATARS } from '../../core/profile/profile-avatars';
import { LocalAccountService } from '../../core/profile/local-account.service';
import { BehaviorSubject } from 'rxjs';

class TestImageRepository implements ProfileImageRepository {
  readonly values = new Map<string, Blob>();
  async put(id: string, image: Blob): Promise<void> { this.values.set(id, image); }
  async get(id: string): Promise<Blob | null> { return this.values.get(id) ?? null; }
  async delete(id: string): Promise<void> { this.values.delete(id); }
}

describe('ProfilePage', () => {
  let imageRepository: TestImageRepository;
  let queryParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  beforeEach(async () => {
    localStorage.clear();
    imageRepository = new TestImageRepository();
    queryParams = new BehaviorSubject(convertToParamMap({}));
    await TestBed.configureTestingModule({
      imports: [ProfilePage],
      providers: [
        { provide: ActivatedRoute, useValue: { queryParamMap: queryParams.asObservable() } },
        { provide: Router, useValue: { navigate: vi.fn() } },
        { provide: Location, useValue: { back: vi.fn() } },
        { provide: PROFILE_IMAGE_REPOSITORY, useValue: imageRepository },
      ],
    }).compileComponents();
  });

  it('provides an original labeled illustration for every Major Arcana card', () => {
    const page = TestBed.createComponent(ProfilePage).componentInstance;
    const illustrations = MAJOR_ARCANA_AVATARS.map(({ id }) => page.sampleArt(id));
    expect(illustrations).toHaveLength(22);
    expect(illustrations.every((art) => art !== null && art.src.endsWith('.png') && art.number)).toBe(true);
    expect(illustrations.map((art) => art?.number)).toEqual(['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI']);
  });

  it('provides a mapped medallion illustration for every zodiac sign', () => {
    const page = TestBed.createComponent(ProfilePage).componentInstance;
    const illustrations = ZODIAC_AVATARS.map(({ id }) => page.sampleArt(id));

    expect(illustrations).toHaveLength(12);
    expect(illustrations.every((art) => art !== null)).toBe(true);
    expect(illustrations.map((art) => art?.src.split('/').pop())).toEqual([
      'zodiac-aries-sample.png', 'zodiac-taurus-sample.png', 'zodiac-gemini-sample.png', 'zodiac-cancer-sample.png',
      'zodiac-leo-sample.png', 'zodiac-virgo-sample.png', 'zodiac-libra-sample.png', 'zodiac-scorpio-sample.png',
      'zodiac-sagittarius-sample.png', 'zodiac-capricorn-sample.png', 'zodiac-aquarius-sample.png', 'zodiac-pisces-sample.png',
    ]);
    expect(illustrations.every((art) => art?.alt.includes('gravura astral') && art.caption.startsWith('Amostra artística'))).toBe(true);
  });

  it('maps all 22 Major Arcana selections to their own SVG icons', () => {
    const page = TestBed.createComponent(ProfilePage).componentInstance;
    const icons = MAJOR_ARCANA_AVATARS.map(({ id }) => page.arcanaIcon(id));

    expect(icons).toHaveLength(22);
    expect(new Set(icons).size).toBe(22);
    expect(icons.every((src) => src.startsWith('assets/mystic/arcana-icons/') && src.endsWith('.svg'))).toBe(true);
    expect(page.arcanaIcon('zodiac-leo')).toBe('');
  });

  it('uses the dedicated SVG icons only in the arcana grid and keeps the full card preview', () => {
    const fixture = TestBed.createComponent(ProfilePage);
    fixture.componentInstance.pendingSymbols.arcanaId = 'arcana-fool';
    fixture.componentInstance.openSymbol('arcana');
    fixture.detectChanges();

    const grid = fixture.nativeElement.querySelector('.symbol-grid') as HTMLElement;
    const icons = [...grid.querySelectorAll<HTMLImageElement>('.arcana-symbol-icon')];
    expect(icons).toHaveLength(22);
    expect(new Set(icons.map(({ src }) => src)).size).toBe(22);
    expect(grid.querySelector('app-tarot-card')).toBeNull();
    expect(grid.textContent).toContain('A Sacerdotisa');
    expect(grid.textContent).toContain('A Roda da Fortuna');

    expect(fixture.nativeElement.querySelector('app-tarot-card.sample-art')).not.toBeNull();
  });

  it('updates an already open arcana preview immediately without selecting the hovered card', () => {
    const page = TestBed.createComponent(ProfilePage).componentInstance;
    const [first, second] = page.symbolOptions('arcana');
    page.symbolModal = { kind: 'arcana', item: first };
    page.previewItem = first;

    page.schedulePreview(second);

    expect(page.previewItem?.id).toBe(second.id);
    expect(page.symbolModal.item?.id).toBe(first.id);
    page.hidePreview();
  });

  it('validates the username and creates a profile through the form', async () => {
    const fixture = TestBed.createComponent(ProfilePage);
    fixture.componentInstance.mode = 'create';
    fixture.detectChanges();
    fixture.componentInstance.username = 'A';
    fixture.componentInstance.save();
    expect(fixture.componentInstance.errors.username).toBeTruthy();

    fixture.componentInstance.username = 'Morgana';
    fixture.componentInstance.pendingSymbols.zodiacId = 'zodiac-leo';
    fixture.componentInstance.save();
    expect(TestBed.inject(LocalProfileService).profile?.username).toBe('Morgana');
    expect(fixture.componentInstance.profile?.createdAt).toBeTruthy();
  });

  it('explains profile recovery and preserves corrupt data instead of overwriting it', async () => {
    localStorage.setItem('amandoka-magicka.local-profile', '{broken');
    const fixture = TestBed.createComponent(ProfilePage);
    fixture.componentInstance.mode = 'create';
    fixture.componentInstance.username = 'Morgana';
    fixture.componentInstance.pendingSymbols.zodiacId = 'zodiac-leo';
    fixture.detectChanges();
    await fixture.componentInstance.save();
    fixture.detectChanges();
    expect(fixture.componentInstance.profilePersistenceError).toContain('preservados');
    expect(localStorage.getItem('amandoka-magicka.local-profile')).toBe('{broken');
  });

  it('does not show creation automatically and requires a zodiac sign before creating', async () => {
    const fixture = TestBed.createComponent(ProfilePage);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    fixture.componentInstance.mode = 'create';
    fixture.componentInstance.username = 'Morgana';
    fixture.detectChanges();
    await fixture.componentInstance.save();
    expect(fixture.componentInstance.errors.zodiac).toBeTruthy();
    expect(TestBed.inject(LocalProfileService).profile).toBeNull();
    fixture.componentInstance.pendingSymbols.zodiacId = 'zodiac-leo';
    await fixture.componentInstance.save();
    expect(TestBed.inject(LocalProfileService).profile?.zodiacId).toBe('zodiac-leo');
  });

  it('keeps direct creation access on the profile when a saved profile is active', () => {
    TestBed.inject(LocalStorageService).set('amandoka-magicka.local-profile', {
      username: 'Morgana', avatar: 'neutral', createdAt: '2025-04-03T12:00:00.000Z',
    });
    const profiles = TestBed.inject(LocalProfileService);
    profiles.activate();
    vi.spyOn(TestBed.inject(LocalAccountService), 'signedIn', 'get').mockReturnValue(true);

    const fixture = TestBed.createComponent(ProfilePage);
    fixture.detectChanges();
    queryParams.next(convertToParamMap({ mode: 'create' }));
    fixture.detectChanges();

    expect(fixture.componentInstance.mode).toBe('view');
    expect(fixture.componentInstance.profile?.username).toBe('Morgana');
    expect(fixture.nativeElement.textContent).toContain('Perfil incompleto');
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Personalização do perfil');
  });

  it('does not reopen initial personalization for a completed profile', () => {
    TestBed.inject(LocalStorageService).set('amandoka-magicka.local-profile', {
      username: 'Morgana', avatar: 'neutral', createdAt: '2025-04-03T12:00:00.000Z',
      profileVersion: 2, avatarSource: 'preset', creatorIdentity: null, zodiacId: 'zodiac-leo',
    });
    const profiles = TestBed.inject(LocalProfileService);
    profiles.activate();
    vi.spyOn(TestBed.inject(LocalAccountService), 'signedIn', 'get').mockReturnValue(true);
    queryParams.next(convertToParamMap({ mode: 'create' }));

    const fixture = TestBed.createComponent(ProfilePage);
    fixture.detectChanges();

    expect(fixture.componentInstance.mode).toBe('view');
    expect(fixture.nativeElement.querySelector('.profile-card')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.creation-progress')).toBeNull();
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
  });

  it('offers profile resumption instead of the initial form for a saved inactive profile', async () => {
    TestBed.inject(LocalStorageService).set('amandoka-magicka.local-profile', {
      username: 'Morgana', avatar: 'neutral', createdAt: '2025-04-03T12:00:00.000Z',
    });
    vi.spyOn(TestBed.inject(LocalAccountService), 'signedIn', 'get').mockReturnValue(true);
    queryParams.next(convertToParamMap({ mode: 'create' }));

    const fixture = TestBed.createComponent(ProfilePage);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.mode).toBe('login');
    expect(fixture.nativeElement.textContent).toContain('Retome o perfil salvo neste navegador');
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
  });

  it('keeps the four-step initial flow for a signed-in account with no saved profile', () => {
    vi.spyOn(TestBed.inject(LocalAccountService), 'signedIn', 'get').mockReturnValue(true);

    const fixture = TestBed.createComponent(ProfilePage);
    fixture.detectChanges();
    queryParams.next(convertToParamMap({ mode: 'create' }));
    fixture.detectChanges();

    expect(fixture.componentInstance.mode).toBe('create');
    expect(fixture.componentInstance.creationSteps).toHaveLength(4);
    expect(fixture.nativeElement.querySelector('.creation-progress')).not.toBeNull();
    expect(TestBed.inject(LocalProfileService).profile).toBeNull();
  });

  it('deactivates without deleting the saved local profile', () => {
    const service = TestBed.inject(LocalProfileService);
    const saved = service.save('Morgana', 'neutral', undefined, { zodiacId: 'zodiac-leo' });
    service.deactivate();
    expect(service.activeProfile).toBeNull();
    expect(service.profile).toEqual(saved);
    expect(localStorage.getItem('amandoka-magicka.local-profile')).toContain('Morgana');
    expect(service.activate()).toEqual(saved);
  });

  it('opens the six-section editor over the current profile without navigating', () => {
    const fixture = TestBed.createComponent(ProfilePage);
    const service = TestBed.inject(LocalProfileService);
    service.save('Morgana', 'neutral', undefined, { zodiacId: 'zodiac-leo' });
    fixture.componentInstance.profile = service.profile;
    fixture.detectChanges();

    const trigger = fixture.nativeElement.querySelector('.edit-profile-button') as HTMLButtonElement;
    expect(trigger).not.toBeNull();
    trigger.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.canEditProfile).toBe(true);
    expect(fixture.componentInstance.profileEditOpen).toBe(true);
    expect(fixture.componentInstance.mode).toBe('view');
    expect(fixture.componentInstance.profile).not.toBeNull();
    expect(fixture.componentInstance.activeTab).toBe('overview');
    expect(fixture.nativeElement.querySelector('[role="dialog"][aria-labelledby="profile-edit-title"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelectorAll('.profile-edit-section')).toHaveLength(6);
    expect(TestBed.inject(Router).navigate).not.toHaveBeenCalled();
  });

  it('does not open profile editing without an active owner session', () => {
    const fixture = TestBed.createComponent(ProfilePage);
    const service = TestBed.inject(LocalProfileService);
    service.save('Morgana', 'neutral', undefined, { zodiacId: 'zodiac-leo' });
    fixture.componentInstance.profile = service.profile;
    service.deactivate();
    fixture.detectChanges();

    fixture.componentInstance.editProfile();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="dialog"][aria-labelledby="profile-edit-title"]')).toBeNull();
  });

  it('requires confirmation before deleting the profile', () => {
    const fixture = TestBed.createComponent(ProfilePage);
    fixture.detectChanges();
    const service = TestBed.inject(LocalProfileService);
    service.save('Morgana', 'neutral', undefined, { zodiacId: 'zodiac-leo' });
    fixture.componentInstance.ngOnInit();
    const confirmation = vi.spyOn(window, 'confirm').mockReturnValue(false);
    fixture.componentInstance.deleteProfile();
    expect(service.profile).not.toBeNull();
    confirmation.mockReturnValue(true);
    fixture.componentInstance.deleteProfile();
    expect(service.profile).toBeNull();
    confirmation.mockRestore();
  });

  it('rejects reserved nicknames with a different sarcastic message on consecutive attempts', async () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    const fixture = TestBed.createComponent(ProfilePage);
    fixture.detectChanges();
    fixture.componentInstance.username = 'Amandoka';
    fixture.componentInstance.pendingSymbols.zodiacId = 'zodiac-leo';
    await fixture.componentInstance.save();
    const firstMessage = fixture.componentInstance.reservedMessage;
    expect(firstMessage).toBeTruthy();
    expect(fixture.componentInstance.reservedExplanation).toBe('Este nickname é reservado exclusivamente à Criadora. Escolha outro nome.');
    expect(TestBed.inject(LocalProfileService).profile).toBeNull();

    fixture.componentInstance.clearErrors();
    await fixture.componentInstance.save();
    expect(fixture.componentInstance.reservedMessage).not.toBe(firstMessage);
    random.mockRestore();
  });

  it('does not grant the reserved creator title during migration or profile edits', async () => {
    const storage = TestBed.inject(LocalStorageService);
    storage.set('amandoka-magicka.local-profile', {
      username: 'Amandoka', avatar: 'moon', createdAt: '2025-04-03T12:00:00.000Z',
    });
    const fixture = TestBed.createComponent(ProfilePage);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.creator-badge')).toBeNull();

    fixture.componentInstance.username = 'Amandoka';
    await fixture.componentInstance.save();
    expect(fixture.componentInstance.profile?.creatorIdentity).not.toBe('creator');
    expect(fixture.nativeElement.querySelector('.creator-badge')).toBeNull();
  });

  it('keeps custom image bytes in IndexedDB behind a LocalStorage reference', async () => {
    const objectUrl = vi.fn().mockReturnValue('blob:profile-preview');
    const revokeObjectUrl = vi.fn();
    vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL: objectUrl, revokeObjectURL: revokeObjectUrl }));
    const fixture = TestBed.createComponent(ProfilePage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentInstance.mode = 'create';
    fixture.componentInstance.creationStep = 2;
    fixture.detectChanges();
    expect(fixture.componentInstance.mode).toBe('create');
    expect(fixture.componentInstance.storedProfile).toBeNull();

    const imageBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0]);
    const image = new File([imageBytes], 'portrait.png', { type: 'image/png' });
    fixture.componentInstance.username = 'Morgana';
    fixture.componentInstance.pendingSymbols.zodiacId = 'zodiac-leo';
    await fixture.componentInstance.selectImage({ target: { files: [image] } } as unknown as Event);
    expect(fixture.componentInstance.imagePreviewUrl).toBe('blob:profile-preview');
    await fixture.componentInstance.save();

    const profile = TestBed.inject(LocalProfileService).profile;
    expect(profile?.avatarSource).toBe('custom');
    expect(profile?.customImageRef).toBeTruthy();
    expect(imageRepository.values.get(profile!.customImageRef!)).toBe(image);
    const storedProfile = localStorage.getItem('amandoka-magicka.local-profile') ?? '';
    expect(storedProfile).toContain(profile!.customImageRef!);
    expect(storedProfile).not.toContain('portrait.png');
    expect(storedProfile).not.toContain('137,80,78,71');

    const firstImageRef = profile!.customImageRef!;
    const replacement = new File([new Uint8Array([255, 216, 255, 0])], 'replacement.jpg', { type: 'image/jpeg' });
    await fixture.componentInstance.selectImage({ target: { files: [replacement] } } as unknown as Event);
    await fixture.componentInstance.save();
    const replacedProfile = TestBed.inject(LocalProfileService).profile;
    expect(replacedProfile?.customImageRef).not.toBe(firstImageRef);
    expect(imageRepository.values.has(firstImageRef)).toBe(false);
    const oldImageRef = replacedProfile!.customImageRef!;

    fixture.destroy();
    const restoredFixture = TestBed.createComponent(ProfilePage);
    restoredFixture.detectChanges();
    await restoredFixture.whenStable();
    await vi.waitFor(() => expect(restoredFixture.componentInstance.imagePreviewUrl).toBe('blob:profile-preview'));
    expect(restoredFixture.componentInstance.imageSource).toBe('custom');

    await restoredFixture.componentInstance.removeCustomImage();
    expect(TestBed.inject(LocalProfileService).profile?.avatarSource).toBe('preset');
    expect(imageRepository.values.has(oldImageRef)).toBe(false);
    expect(revokeObjectUrl).toHaveBeenCalled();
    restoredFixture.destroy();
    vi.unstubAllGlobals();
  });

  it('stores a custom cover in IndexedDB and persists only its reference on the profile', async () => {
    vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL: vi.fn().mockReturnValue('blob:cover-preview'), revokeObjectURL: vi.fn() }));
    const fixture = TestBed.createComponent(ProfilePage);
    fixture.detectChanges();
    fixture.componentInstance.username = 'Morgana';
    fixture.componentInstance.mode = 'create';
    fixture.componentInstance.pendingSymbols.zodiacId = 'zodiac-leo';
    await fixture.componentInstance.save();
    const png = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0])], 'cover.png', { type: 'image/png' });
    await fixture.componentInstance.selectCover({ target: { files: [png] } } as unknown as Event);
    await fixture.componentInstance.save();
    fixture.componentInstance.mode = 'view';
    fixture.detectChanges();
    const profile = TestBed.inject(LocalProfileService).profile;
    expect(profile?.coverImageRef).toBeTruthy();
    expect(imageRepository.values.get(profile!.coverImageRef!)).toBe(png);
    expect(localStorage.getItem('amandoka-magicka.local-profile')).not.toContain('137,80,78,71');
    expect(fixture.componentInstance.coverPreviewUrl).toBe('blob:cover-preview');
    fixture.destroy();
    vi.unstubAllGlobals();
  });
});
