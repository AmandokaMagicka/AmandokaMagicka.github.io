import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { LocalProfileService } from './core/profile/local-profile.service';
import { LocalAccountService } from './core/profile/local-account.service';
import { LegacyNotificationService } from './core/profile/legacy-notification.service';
import { ACHIEVEMENT_CATALOG } from './core/profile/achievement.service';
import { LocalStorageService } from './core/storage/local-storage.service';

function seedConnectedAccount(nickname: string): void {
  TestBed.inject(LocalStorageService).set('amandoka-magicka.local-account', {
    accounts: [{ nickname, salt: 'AA==', passwordHash: 'AA==', createdAt: new Date().toISOString() }],
  });
  TestBed.inject(LocalStorageService).set('amandoka-magicka.local-account-session', { active: true, nickname });
}

describe('App', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes)],
    }).compileComponents();
  });

  it('renders the application shell and home page', async () => {
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl('/');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const rendered = fixture.nativeElement as HTMLElement;
    expect(rendered.querySelector('.brand-copy strong')?.textContent).toContain('Amandoka');
    expect(rendered.querySelector('.brand')?.textContent).toContain('MAGICKA');
    expect(rendered.querySelector('.identity-card')?.textContent).toContain('Entre na aventura');
    expect(rendered.querySelector('.identity-card')?.textContent).toContain('Criar conta local');
    expect(rendered.querySelector('h1')?.textContent).toContain('A sua jornada');
  });

  it('opens account registration from the guest home action and keeps dice available', async () => {
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl('/');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const rendered = fixture.nativeElement as HTMLElement;
    expect(rendered.querySelector('.hero-actions')?.textContent).toContain('Criar conta local');
    expect(rendered.querySelector('.hero-actions .quiet-link')?.textContent).toContain('Rolar os dados');
    rendered.querySelector<HTMLButtonElement>('.hero-actions .primary-link')?.click();
    fixture.detectChanges();
    expect(rendered.querySelector('.auth-dialog h1')?.textContent).toContain('Criar uma conta');
  });

  it('shows a personal dashboard for an account without a completed profile', async () => {
    seedConnectedAccount('Incomplete');
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl('/');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const rendered = fixture.nativeElement as HTMLElement;
    expect(rendered.querySelector('.personal-home h1')?.textContent).toContain('Incomplete');
    expect(rendered.querySelector('.personal-secondary-action')?.getAttribute('href')).toBe('/dados');
    expect(rendered.querySelector('.home-hero')).toBeNull();
  });

  it('offers the non-blocking account mode choice and persists an advanced selection', async () => {
    seedConnectedAccount('ModeUser');
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl('/');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const rendered = fixture.nativeElement as HTMLElement;
    expect(rendered.querySelector('.experience-mode-selector.onboarding')?.textContent).toContain('Recomendado para começar');
    expect(rendered.querySelector('.personal-home h1')?.textContent).toContain('ModeUser');

    rendered.querySelector<HTMLInputElement>('.experience-mode-selector.onboarding input[value="advanced"]')?.click();
    fixture.detectChanges();
    const accounts = TestBed.inject(LocalAccountService);
    expect(accounts.experienceMode).toBe('advanced');
    expect(accounts.hasExperienceModePreference).toBe(true);
    expect(rendered.querySelector('.experience-mode-selector.onboarding')).toBeNull();
    expect(rendered.querySelector('.app-shell')?.getAttribute('data-experience-mode')).toBe('advanced');
  });

  it('recommends standard mode immediately after registering a new account', async () => {
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl('/');
    fixture.detectChanges();
    await fixture.whenStable();

    const accounts = TestBed.inject(LocalAccountService);
    await accounts.register('NewModeUser', 'a long test passphrase');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const rendered = fixture.nativeElement as HTMLElement;
    expect(accounts.experienceMode).toBe('standard');
    expect(accounts.hasExperienceModePreference).toBe(false);
    expect(rendered.querySelector('.experience-mode-selector.onboarding')?.textContent).toContain('Recomendado para começar');
    expect(rendered.querySelector<HTMLInputElement>('.experience-mode-selector.onboarding input[value="standard"]')?.checked).toBe(true);
  });

  it('takes a new registration to a usable dashboard without requiring a profile', async () => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentInstance.openProfileMode('create');
    fixture.componentInstance.authNickname = 'FirstSteps';
    fixture.componentInstance.authPassword = 'a long test passphrase';
    fixture.componentInstance.authConfirm = 'a long test passphrase';

    await fixture.componentInstance.submitAuth();
    await router.navigateByUrl('/');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const rendered = fixture.nativeElement as HTMLElement;
    const deadline = Date.now() + 2_000;
    while (!rendered.querySelector('.personal-primary-action') && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      fixture.detectChanges();
    }
    expect(router.url).toBe('/');
    expect(TestBed.inject(LocalAccountService).signedIn).toBe(true);
    expect(TestBed.inject(LocalProfileService).profile).toBeNull();
    expect(rendered.querySelector('.personal-home h1')?.textContent).toContain('FirstSteps');
    expect(rendered.querySelector('.personal-home')?.textContent).toContain('o perfil continua opcional');
    expect(rendered.querySelector('.personal-secondary-action[href="/personagens/criar"]')).not.toBeNull();
  });

  it('accepts only safe local return paths for protected journeys', async () => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/?returnTo=%2Fpersonagens%2Fcriar');
    const inspectReturnTo = fixture.componentInstance as unknown as { safeReturnTo(): string | null };
    expect(inspectReturnTo.safeReturnTo()).toBe('/personagens/criar');

    await router.navigateByUrl('/?returnTo=%2Fpersonagens%2Fid%252Fother%2Ftabuleiro');
    expect(inspectReturnTo.safeReturnTo()).toBeNull();
    await router.navigateByUrl('/?returnTo=%2F%2Fevil.example%2Fpersonagens');
    expect(inspectReturnTo.safeReturnTo()).toBeNull();
  });

  it('removes profile creation calls for a connected account with a completed profile', async () => {
    seedConnectedAccount('Ready');
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl('/');
    fixture.detectChanges();
    await fixture.whenStable();
    const profiles = TestBed.inject(LocalProfileService);
    profiles.save('Ready', 'neutral', undefined, { zodiacId: 'zodiac-leo' });
    fixture.detectChanges();

    const rendered = fixture.nativeElement as HTMLElement;
    expect(rendered.querySelector('.personal-home h1')?.textContent).toContain('Ready');
    expect(rendered.querySelector('.personal-secondary-action')?.getAttribute('href')).toBe('/dados');
    expect(rendered.querySelector('.personal-card:last-child')?.getAttribute('href')).toBe('/perfil');
    expect(rendered.querySelector('.personal-card:last-child')?.textContent).toContain('Meu perfil');
    expect(rendered.querySelector('.home-hero')).toBeNull();
  });

  it('navigates to the about page', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/sobre');
    fixture.detectChanges();
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent)
      .toContain('Um grimório em construção');
  });

  it('offers guest account popups without exposing profile navigation or account details', async () => {
    const fixture = TestBed.createComponent(App);
    const notifications = TestBed.inject(LegacyNotificationService);
    notifications.enqueue({ definition: ACHIEVEMENT_CATALOG[0], unlockedAt: new Date().toISOString() });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const rendered = fixture.nativeElement as HTMLElement;
    expect(rendered.textContent).not.toContain('Morgana');
    expect(rendered.querySelector('.guest-actions')?.textContent).toContain('Entrar');
    expect(rendered.querySelector('.guest-actions')?.textContent).toContain('Criar conta');
    expect(rendered.querySelector('.primary-nav a[routerLink="/legado"]')?.getAttribute('aria-label')).toBe('Seu Legado');
    expect(rendered.querySelector('.primary-nav a[routerLink="/personagens"]')).toBeNull();
    expect(rendered.querySelector('.primary-nav a[routerLink="/perfil"]')).toBeNull();
    expect(rendered.querySelector('.notification-button')).toBeNull();
    expect(rendered.querySelector('.achievement-toast')).toBeNull();
    expect(rendered.querySelector('.user-menu')).toBeNull();
    expect(rendered.querySelector('form')).toBeNull();

    rendered.querySelector<HTMLButtonElement>('.guest-actions button:first-child')?.click();
    fixture.detectChanges();
    expect(rendered.querySelector('.auth-dialog h1')?.textContent).toContain('Entrar');
    fixture.componentInstance.closeAuth();
    rendered.querySelector<HTMLButtonElement>('.create-profile-button')?.click();
    fixture.detectChanges();
    expect(rendered.querySelector('.auth-dialog h1')?.textContent).toContain('Criar uma conta');
    notifications.clear();

  });

  it('keeps saved profiles separate from active sessions in the header', async () => {
    const fixture = TestBed.createComponent(App);
    const profiles = TestBed.inject(LocalProfileService);
    profiles.save('Morgana', 'neutral', undefined, { zodiacId: 'zodiac-leo' });
    profiles.deactivate();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const rendered = fixture.nativeElement as HTMLElement;
    expect(rendered.textContent).not.toContain('Morgana');
    expect(rendered.querySelector('.guest-actions')?.textContent).toContain('Entrar');
    expect(rendered.querySelector('.guest-actions')?.textContent).toContain('Criar conta');
    expect(rendered.querySelector('.user-menu')).toBeNull();
  });

  it('shows the connected greeting, neutral image and compact menu, and logout preserves saved data', async () => {
    seedConnectedAccount('Morgana');
    const fixture = TestBed.createComponent(App);
    const profiles = TestBed.inject(LocalProfileService);
    const saved = profiles.save('Morgana', 'neutral', undefined, { zodiacId: 'zodiac-leo' });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const rendered = fixture.nativeElement as HTMLElement;
    expect(rendered.querySelector('.guest-actions')).toBeNull();
    const charactersLink = rendered.querySelector<HTMLAnchorElement>('.primary-nav a[routerLink="/personagens"]');
    expect(charactersLink?.getAttribute('aria-label')).toBe('Personagens');
    expect(charactersLink?.title).toBe('Personagens');
    expect(charactersLink?.querySelector('.nav-tooltip')?.textContent).toBe('Personagens');
    expect(charactersLink?.querySelector('svg circle')).not.toBeNull();
    expect(rendered.querySelector('.primary-nav a[routerLink="/legado"]')).toBeNull();
    expect(rendered.querySelector('.notification-button')).not.toBeNull();
    expect(rendered.querySelector('.user-menu-trigger')?.textContent).not.toContain('Olá');
    expect(rendered.querySelector('.user-menu-trigger')?.textContent).toContain('Morgana');
    expect(rendered.querySelector('.user-menu-trigger')?.getAttribute('aria-label')).toContain('Morgana');
    expect(rendered.querySelector('.user-menu-trigger .header-avatar')).toBeNull();
    expect(rendered.querySelector('.user-menu-trigger .user-menu-chevron')).toBeNull();
    rendered.querySelector<HTMLButtonElement>('.user-menu-trigger')?.click();
    fixture.detectChanges();
    expect(rendered.querySelector('.user-menu-panel')?.textContent).toContain('Morgana');
    expect(rendered.querySelector('.user-menu-panel')?.textContent).toContain('Meu perfil');
    expect(rendered.querySelector('.user-menu-panel a[routerLink="/personagens"]')).toBeNull();
    expect(rendered.querySelector('.user-menu-panel')?.textContent).not.toContain('Meus personagens');
    for (const item of ['Editar perfil', 'Conquistas', 'Configurações', 'Sair']) {
      expect(rendered.querySelector('.user-menu-panel')?.textContent).toContain(item);
    }
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(rendered.querySelector('.user-menu-panel')).toBeNull();

    rendered.querySelector<HTMLButtonElement>('.user-menu-trigger')?.click();
    fixture.detectChanges();
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    expect(rendered.querySelector('.user-menu-panel')).toBeNull();

    rendered.querySelector<HTMLButtonElement>('.user-menu-trigger')?.click();
    fixture.detectChanges();
    rendered.querySelector<HTMLButtonElement>('.user-menu-panel button')?.click();
    fixture.detectChanges();
    expect(profiles.activeProfile).toBeNull();
    expect(TestBed.inject(LocalStorageService).get('amandoka-magicka.local-profile.morgana')).toEqual(saved);
    expect(rendered.querySelector('.guest-actions')?.textContent).toContain('Entrar');
    expect(rendered.querySelector('.guest-actions')?.textContent).toContain('Criar conta');
    expect(rendered.querySelector('.primary-nav a[routerLink="/legado"]')).not.toBeNull();
    expect(rendered.querySelector('.primary-nav a[routerLink="/personagens"]')).toBeNull();
    expect(rendered.querySelector('.user-menu')).toBeNull();
  });

  it('switches the primary destination immediately when the account logs in and out', async () => {
    const accounts = TestBed.inject(LocalAccountService);
    const password = 'valid navigation password';
    await accounts.register('NavUser', password);
    accounts.signOut();

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const rendered = fixture.nativeElement as HTMLElement;
    expect(rendered.querySelector('.primary-nav a[routerLink="/legado"]')).not.toBeNull();

    await accounts.login('NavUser', password);
    fixture.detectChanges();
    expect(rendered.querySelector('.primary-nav a[routerLink="/personagens"]')).not.toBeNull();
    expect(rendered.querySelector('.primary-nav a[routerLink="/legado"]')).toBeNull();

    fixture.componentInstance.logout();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(rendered.querySelector('.primary-nav a[routerLink="/legado"]')).not.toBeNull();
    expect(rendered.querySelector('.primary-nav a[routerLink="/personagens"]')).toBeNull();
  });

  it('keeps the account visible and explains how to recover when logout persistence fails', async () => {
    seedConnectedAccount('Morgana');
    const storage = TestBed.inject(LocalStorageService);
    const originalRemove = storage.remove.bind(storage);
    vi.spyOn(storage, 'remove').mockImplementation((key) => {
      if (key === 'amandoka-magicka.local-account-session') throw new Error('storage unavailable');
      originalRemove(key);
    });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    const rendered = fixture.nativeElement as HTMLElement;
    rendered.querySelector<HTMLButtonElement>('.user-menu-trigger')?.click();
    fixture.detectChanges();
    rendered.querySelector<HTMLButtonElement>('.user-menu-panel button')?.click();
    fixture.detectChanges();
    expect(TestBed.inject(LocalAccountService).activeNickname).toBe('Morgana');
    expect(rendered.querySelector('.guest-actions')).toBeNull();
    expect(rendered.querySelector('[role="alert"]')?.textContent).toContain('atual foi mantida');
  });

  it('updates the account menu nickname immediately when the profile nickname changes', async () => {
    seedConnectedAccount('Morgana');
    const fixture = TestBed.createComponent(App);
    const profiles = TestBed.inject(LocalProfileService);
    profiles.save('Morgana', 'neutral', undefined, { zodiacId: 'zodiac-leo' });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    profiles.save('Morgana Vale', 'neutral', undefined, { zodiacId: 'zodiac-leo' });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.user-menu-panel')?.textContent ?? '').not.toContain('Morgana Vale');
  });

  it('navigates to the dice roller from the application shell', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/dados');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const rendered = fixture.nativeElement as HTMLElement;
    expect(rendered.querySelector('a[routerLink="/dados"]')?.textContent).toContain('Dados');
    expect(rendered.querySelector('h1')?.textContent).toContain('Dados & rolagens');
  });

  it('explains registration requirements and updates confirmation when either password changes', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.openProfileMode('create');
    expect(app.registrationValid).toBe(false);
    expect(app.missingRegistrationFields).toEqual([
      'nickname válido', 'senha de 10 a 128 caracteres', 'confirmação igual à senha',
    ]);

    app.onNicknameChange('Morgana');
    app.onPasswordChange('long-enough-password');
    app.onConfirmChange('long-enough-passw0rd');
    expect(app.confirmError).toBe('As senhas não coincidem.');
    app.onPasswordChange('long-enough-passw0rd');
    expect(app.confirmError).toBe('');
    expect(app.registrationValid).toBe(true);
  });

  it('explains invalid and duplicate nicknames without weakening account validation', async () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    app.openProfileMode('create');
    app.onNicknameChange('M');
    expect(app.nicknameError).toBe('O nickname deve possuir entre 2 e 24 caracteres.');
    await app.accounts.register('Morgana', 'a long test passphrase');
    app.onNicknameChange('morgana');
    expect(app.nicknameError).toBe('Este nickname já está em uso.');
    app.onNicknameChange('Amandoka');
    expect(app.nicknameError).toContain('reservado exclusivamente à Criadora');
  });
});
