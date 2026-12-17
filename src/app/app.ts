import { Component, effect, HostListener, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { TimeTrackingService } from './core/profile/time-tracking.service';
import { LegacyNotificationService } from './core/profile/legacy-notification.service';
import { AchievementRarity } from './core/profile/achievement.service';
import { LocalProfileService } from './core/profile/local-profile.service';
import { ProfileImageService } from './core/profile/profile-image.service';
import { LocalAccountService } from './core/profile/local-account.service';
import { VisualPreferencesService } from './core/profile/visual-preferences.service';
import { validateNickname } from './core/profile/reserved-nickname';
import { createReservedNicknameMessagePicker } from './core/profile/reserved-nickname-messages';
import { AchievementMedallionComponent } from './shared/components/achievement-medallion/achievement-medallion';
import { LazyImageDirective } from './shared/directives/lazy-image.directive';
import { ExperienceModeSelectorComponent } from './shared/components/experience-mode-selector/experience-mode-selector';

@Component({
  imports: [FormsModule, RouterLink, RouterLinkActive, RouterOutlet, AchievementMedallionComponent, LazyImageDirective, ExperienceModeSelectorComponent],
  selector: 'app-root',
  templateUrl: './app.html',
})
export class App implements OnInit, OnDestroy {
  readonly profiles = inject(LocalProfileService);
  readonly accounts = inject(LocalAccountService);
  readonly visualPreferences = inject(VisualPreferencesService);
  private readonly router = inject(Router);
  private readonly profileImages = inject(ProfileImageService);
  readonly headerPhotoUrl = signal<string | null>(null);
  private headerImageRef: string | null = null;
  private readonly navigationSubscription: Subscription;
  userMenuOpen = false;
  authMode: 'register' | 'login' | null = null;
  authNickname = '';
  authPassword = '';
  authConfirm = '';
  showPassword = false;
  showConfirmPassword = false;
  authTouched = { nickname: false, password: false, confirm: false };
  private readonly reservedMessage = createReservedNicknameMessagePicker();
  private reservedName = '';
  private reservedNameMessage = '';
  keepConnected = true;
  authError = '';
  authBusy = false;
  sessionError = '';
  private authTrigger: HTMLElement | null = null;
  get activeNickname(): string | null {
    const accountNickname = this.accounts.activeNickname;
    return accountNickname ? this.profiles.activeProfile?.username ?? accountNickname : null;
  }
  constructor() {
    this.navigationSubscription = this.router.events.pipe(filter((event) => event instanceof NavigationEnd)).subscribe(() => this.refreshHeaderPhoto());
    effect(() => {
      const nickname = this.activeNickname;
      if (!nickname) this.closeUserMenu();
      const reference = nickname ? this.profiles.activeProfile?.customImageRef ?? this.accounts.profileDraft?.imageRef ?? null : null;
      this.refreshHeaderPhoto(reference);
    });
  }
  ngOnInit(): void { this.refreshHeaderPhoto(); }
  ngOnDestroy(): void { this.navigationSubscription.unsubscribe(); this.clearHeaderPhoto(); }
  readonly usage = inject(TimeTrackingService);
  readonly notifications = inject(LegacyNotificationService);
  rarityLabel(rarity: AchievementRarity): string { return ({ common: 'Comum', uncommon: 'Incomum', rare: 'Rara', epic: 'Épica', legendary: 'Lendária', mythic: 'Mítica' })[rarity]; }
  openProfileMode(mode: 'create' | 'login'): void {
    this.authTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.authMode = mode === 'create' ? 'register' : 'login';
    this.authError = '';
    this.authTouched = { nickname: false, password: false, confirm: false };
    setTimeout(() => document.getElementById('account-nickname')?.focus());
  }
  @HostListener('document:amandoka-register')
  openRegistrationFromPage(): void { this.openProfileMode('create'); }
  closeAuth(): void {
    this.authMode = null; this.authError = ''; this.authPassword = ''; this.authConfirm = '';
    setTimeout(() => { if (this.authTrigger?.isConnected) this.authTrigger.focus(); this.authTrigger = null; });
  }
  @HostListener('document:keydown', ['$event'])
  handleAuthKeyboard(event: KeyboardEvent): void {
    if (!this.authMode) {
      if (event.key === 'Escape') this.closeUserMenu();
      return;
    }
    if (event.key === 'Escape') { event.preventDefault(); this.closeAuth(); return; }
    if (event.key !== 'Tab') return;
    const dialog = document.querySelector<HTMLElement>('.auth-dialog');
    const focusable = dialog ? [...dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)')] : [];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || !dialog?.contains(document.activeElement))) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !dialog?.contains(document.activeElement))) {
      event.preventDefault(); first.focus();
    }
  }
  @HostListener('document:click', ['$event'])
  closeUserMenuOnOutsideClick(event: MouseEvent): void {
    if (!this.userMenuOpen) return;
    const target = event.target;
    if (target instanceof Node && !document.querySelector('.user-menu')?.contains(target)) this.closeUserMenu();
  }
  toggleUserMenu(): void { this.userMenuOpen = !this.userMenuOpen; }
  closeUserMenu(): void { this.userMenuOpen = false; }
  toggleAuthMode(): void { this.authMode = this.authMode === 'register' ? 'login' : 'register'; this.authError = ''; this.authPassword = ''; this.authConfirm = ''; this.authTouched = { nickname: false, password: false, confirm: false }; }
  setAuthMode(mode: 'register' | 'login'): void {
    if (this.authMode === mode) return;
    this.authMode = mode; this.authError = ''; this.authPassword = ''; this.authConfirm = '';
    this.authTouched = { nickname: false, password: false, confirm: false };
  }
  get nicknameError(): string {
    if (!this.authTouched.nickname || !this.authNickname.trim()) return this.authTouched.nickname && !this.authNickname.trim() ? 'Informe um nickname.' : '';
    const result = validateNickname(this.authNickname);
    if (result.error === 'length') return 'O nickname deve possuir entre 2 e 24 caracteres.';
    if (result.error === 'reserved') {
      if (this.reservedName !== this.authNickname) { this.reservedName = this.authNickname; this.reservedNameMessage = this.reservedMessage(); }
      return `Este nome é reservado exclusivamente à Criadora. ${this.reservedNameMessage}`;
    }
    if (this.accounts.isNicknameTaken(this.authNickname)) return 'Este nickname já está em uso.';
    return '';
  }
  get passwordError(): string { return this.authTouched.password && this.authPassword.length > 0 && (this.authPassword.length < 10 || this.authPassword.length > 128) ? 'A senha deve possuir entre 10 e 128 caracteres.' : ''; }
  get confirmError(): string { return this.authTouched.confirm && this.authPassword !== this.authConfirm ? 'As senhas não coincidem.' : ''; }
  get registrationValid(): boolean {
    return !!this.authNickname.trim() && !this.nicknameError && this.authPassword.length >= 10 && this.authPassword.length <= 128
      && this.authConfirm.length > 0 && this.authPassword === this.authConfirm;
  }
  get missingRegistrationFields(): string[] {
    const missing: string[] = [];
    if (!this.authNickname.trim() || this.nicknameError) missing.push('nickname válido');
    if (this.authPassword.length < 10 || this.authPassword.length > 128) missing.push('senha de 10 a 128 caracteres');
    if (!this.authConfirm || this.authPassword !== this.authConfirm) missing.push('confirmação igual à senha');
    return missing;
  }
  onNicknameChange(value: string): void { this.authNickname = value; this.authTouched.nickname = true; this.authError = ''; }
  onPasswordChange(value: string): void { this.authPassword = value; this.authTouched.password = true; this.authTouched.confirm = this.authTouched.confirm || !!this.authConfirm; this.authError = ''; }
  onConfirmChange(value: string): void { this.authConfirm = value; this.authTouched.confirm = true; this.authError = ''; }
  async submitAuth(): Promise<void> {
    if (!this.authMode || this.authBusy) return;
    this.authError = '';
    if (this.authMode === 'register' && !this.registrationValid) {
      this.authTouched = { nickname: true, password: true, confirm: true };
      this.authError = 'Revise os campos indicados antes de continuar.'; return;
    }
    this.authBusy = true;
    try {
      if (this.authMode === 'register') await this.accounts.register(this.authNickname, this.authPassword, this.keepConnected);
      else await this.accounts.login(this.authNickname, this.authPassword, this.keepConnected);
      this.usage.startSession();
      const existing = this.profiles.profile;
      if (existing) this.profiles.activate();
      const returnTo = this.safeReturnTo();
      this.closeAuth();
      await this.router.navigateByUrl(returnTo ?? '/');
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      this.authError = code === 'crypto-unavailable' ? 'Este navegador não disponibilizou a criptografia necessária para proteger a senha. Abra o site em uma origem segura e tente novamente.'
        : code === 'persistence-error' ? 'Não foi possível salvar a conta neste navegador. Verifique o armazenamento disponível e tente novamente.'
          : code === 'account-storage-unavailable' ? 'O armazenamento local de contas est\u00e1 indispon\u00edvel. Habilite o armazenamento deste site e tente novamente; nenhum dado foi substitu\u00eddo.'
          : code === 'account-data-invalid' ? 'Os dados das contas locais est\u00e3o inv\u00e1lidos ou corrompidos. Eles foram preservados; restaure um registro v\u00e1lido antes de continuar.'
            : code === 'account-data-incompatible' ? 'Os dados das contas foram criados por uma vers\u00e3o incompat\u00edvel. Eles foram preservados para recupera\u00e7\u00e3o.'
          : code === 'nickname-invalid' ? 'Nickname inválido ou reservado. Escolha outro entre 2 e 24 caracteres.'
        : code === 'account-exists' ? 'Já existe uma conta local neste navegador. Entre com ela.'
          : code === 'password-invalid' ? 'Use uma senha com pelo menos 10 caracteres.'
            : 'Nickname ou senha incorretos.';
    } finally { this.authBusy = false; }
  }
  logout(): void {
    this.closeUserMenu();
    this.sessionError = '';
    try { this.accounts.signOut(); }
    catch {
      this.sessionError = 'N\u00e3o foi poss\u00edvel encerrar a sess\u00e3o neste navegador. A sess\u00e3o atual foi mantida; verifique o armazenamento e tente novamente.';
      return;
    }
    this.usage.endSession();
    this.profiles.deactivate();
    void this.router.navigate(['/']);
  }
  private refreshHeaderPhoto(reference: string | null = this.profiles.activeProfile?.customImageRef ?? this.accounts.profileDraft?.imageRef ?? null): void {
    if (reference === this.headerImageRef) return;
    this.clearHeaderPhoto();
    this.headerImageRef = reference;
    if (reference) void this.profileImages.load(reference).then((image) => {
      if (this.headerImageRef === reference && image) this.headerPhotoUrl.set(URL.createObjectURL(image));
    }).catch(() => undefined);
  }
  private clearHeaderPhoto(): void {
    const photoUrl = this.headerPhotoUrl();
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    this.headerPhotoUrl.set(null);
    this.headerImageRef = null;
  }

  private safeReturnTo(): string | null {
    const raw = this.router.parseUrl(this.router.url).queryParams['returnTo'];
    if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return null;
    try {
      const candidate = new URL(raw, window.location.origin);
      if (candidate.origin !== window.location.origin || candidate.username || candidate.password) return null;
      const segments = candidate.pathname.split('/').filter(Boolean).map((segment) => decodeURIComponent(segment));
      if (segments.some((segment) => !segment || segment === '.' || segment === '..' || /[\\/\u0000-\u001f]/.test(segment))) return null;
      const allowed = segments[0] === 'personagens'
        ? segments.length === 1 || (segments.length === 2 && segments[1] === 'criar')
          || (segments.length === 3 && !!segments[1] && ['ficha', 'tabuleiro'].includes(segments[2]))
        : segments[0] === 'aventuras'
          ? segments.length === 1 || (segments.length === 3 && !!segments[1] && segments[2] === 'editar')
          : segments[0] === 'mapas'
            ? segments.length === 1 || (segments.length === 3 && !!segments[1] && segments[2] === 'editar')
            : false;
      return allowed ? `${candidate.pathname}${candidate.search}${candidate.hash}` : null;
    } catch {
      return null;
    }
  }
}
