import { Component, effect, inject, Injector, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { CharacterRecord } from '../../../engine/characters/character';
import { DiceHistoryEntry, DiceHistoryService } from '../../core/dice/dice-history.service';
import { LocalAccountService } from '../../core/profile/local-account.service';
import { LocalProfileService } from '../../core/profile/local-profile.service';
import { LazyImageDirective } from '../../shared/directives/lazy-image.directive';
import { PersonalArcaneSealComponent } from '../../shared/components/personal-arcane-seal/personal-arcane-seal';
import { ContextualGuidanceComponent } from '../../shared/components/contextual-guidance/contextual-guidance';

@Component({
  selector: 'app-personal-home-dashboard',
  standalone: true,
  imports: [RouterLink, LazyImageDirective, PersonalArcaneSealComponent, ContextualGuidanceComponent],
  template: `
<div class="personal-home" aria-labelledby="personal-home-title">
        <section class="personal-hero" aria-label="Painel pessoal">
          <img class="personal-hero-art" [appLazyImage]="'assets/artistic/personal-dashboard/personal-panel-landscape-v1.png'" [webpSrc]="'assets/artistic/personal-dashboard/personal-panel-landscape-v1.webp'" appImageLoading="eager" appImagePriority="high" alt="" aria-hidden="true" />
          <span class="personal-hero-mist" aria-hidden="true"><img src="/assets/artistic/personal-dashboard/personal-panel-spectral-mist-v1.webp" alt="" /></span>
          <div class="personal-hero-copy">
            <p class="eyebrow">PAINEL PESSOAL</p>
            <h1 id="personal-home-title">Boas-vindas, <em>{{ displayName }}</em></h1>
            <p class="personal-intro">@if (characters()?.length === 0) { Sua conta local está pronta. Crie um personagem para começar; o perfil é opcional e pode esperar. } @else if (dashboardLoading()) { Preparando seus personagens e atividades recentes. } @else if (dashboardError()) { Não conseguimos ler sua biblioteca agora. Você pode tentar novamente ou abrir seus personagens; o perfil continua opcional. } @else { Acesse seus personagens, continue sua jornada e use as ferramentas do sistema. }</p>
            @if (characters()?.length === 0) {
              <app-contextual-guidance topicId="onboarding.first-character" title="Próximo passo: crie seu primeiro personagem" summary="Você pode começar sem preencher o perfil da conta." body="O personagem é a ficha que você levará para a aventura. Escolha ‘Criar seu primeiro personagem’ para montar uma ficha guiada; você pode voltar ao perfil e às configurações quando quiser." />
            }
            <div class="personal-actions">
              @if (dashboardLoading()) {
                <p class="dashboard-loading" role="status">Carregando seus personagens…</p>
              } @else if (latestCharacter; as character) {
                <a class="personal-primary-action" [routerLink]="['/personagens/criar']" [queryParams]="{ draft: character.id }">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7 10 17l-5-5"/><path d="M20 12v7H4V5h11"/></svg>
                  Continuar personagem
                </a>
              } @else if (characters()?.length === 0) {
                <a class="personal-primary-action" routerLink="/personagens/criar">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                  Criar seu primeiro personagem
                </a>
                <a class="personal-secondary-action" routerLink="/perfil">Personalizar perfil (opcional)</a>
              } @else if (characters() === null) {
                <a class="personal-primary-action" routerLink="/personagens">Abrir biblioteca de personagens</a>
                <a class="personal-secondary-action" routerLink="/personagens/criar">Criar personagem</a>
                <button class="personal-secondary-action" type="button" (click)="retryDashboard()">Tentar carregar novamente</button>
              } @else {
                <a class="personal-primary-action" routerLink="/personagens">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                  Ver personagens
                </a>
              }
              <a class="personal-secondary-action" routerLink="/dados">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 9 5v10l-9 5-9-5V7z"/><path d="M12 2v6m9-1-5 3m5 7-5-3m-4 8v-6m-9-1 5-3M3 7l5 3"/></svg>
                Rolar os dados
              </a>
            </div>
          </div>
          <app-personal-arcane-seal class="personal-art-space" />

          <aside class="personal-summary" aria-label="Atividade recente">
            <div class="summary-row character-count-row">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>
              <span>Personagens salvos</span>
              @if (characters(); as savedCharacters) { <strong>{{ savedCharacters.length }}</strong> }
              @else if (dashboardLoading()) { <strong aria-label="Carregando">—</strong> }
              @else { <strong aria-label="Indisponível">—</strong> }
            </div>
            @if (latestCharacter; as character) {
              <div class="summary-row last-edit-row">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="16" rx="1"/><path d="M7 3v4m10-4v4M4 10h16"/></svg>
                <div><span>Última edição</span><small>{{ formatDate(character.updatedAt) }}</small></div>
              </div>
            } @else if (characters()?.length === 0) {
              <div class="summary-row last-edit-row empty-summary-row">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="16" rx="1"/><path d="M7 3v4m10-4v4M4 10h16"/></svg>
                <div><span>Última edição</span><small>Nenhum personagem salvo</small></div>
              </div>
            }
            <div class="summary-row recent-rolls-row">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 9 5v10l-9 5-9-5V7z"/><path d="M12 2v6m9-1-5 3m5 7-5-3m-4 8v-6m-9-1 5-3M3 7l5 3"/></svg>
              <div><span>Rolagens recentes</span>
                @if (recentRolls().length) {
                  <ul>@for (roll of recentRolls(); track roll.createdAt + '-' + $index) {
                    <li><strong>{{ roll.result.expression }} → {{ roll.result.total }}</strong><small>{{ relativeTime(roll.createdAt) }}</small></li>
                  }</ul>
                } @else { <small class="empty-rolls">Ainda não há rolagens.</small> }
              </div>
            </div>
          </aside>
        </section>

        <section class="personal-discover" aria-labelledby="personal-discover-title">
          <header class="personal-section-heading">
            <div><p class="eyebrow">ESCOLHA POR ONDE COMEÇAR</p><h2 id="personal-discover-title">Seu espaço entre as estrelas</h2></div>
          </header>
          <div class="personal-card-grid">
            <a class="personal-card" routerLink="/personagens">
              <img [appLazyImage]="'assets/legacy/character-heroes.png'" [webpSrc]="'assets/legacy/character-heroes.webp'" alt="" aria-hidden="true" />
              <div class="personal-card-copy"><p class="eyebrow">SEUS PERSONAGENS</p><h3>Ver personagens salvos</h3>
                <p>Acesse, visualize e edite os personagens que você criou no Amandoka Magicka.</p>
                <span class="personal-card-link"><span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>
                  @if (characters(); as savedCharacters) { {{ savedCharacters.length }} {{ savedCharacters.length === 1 ? 'personagem salvo' : 'personagens salvos' }} }
                  @else { Acessar personagens }
                </span><span aria-hidden="true">›</span></span>
              </div>
            </a>
            <a class="personal-card" routerLink="/dados">
              <img [appLazyImage]="'assets/scenes/amethyst-dice-card.png'" [webpSrc]="'assets/scenes/amethyst-dice-card.webp'" alt="" aria-hidden="true" />
              <div class="personal-card-copy"><p class="eyebrow">FERRAMENTAS DE JOGO</p><h3>Dados e rolagens</h3>
                <p>Faça rolagens de dados com diferentes tipos e consulte o histórico recente.</p>
                @if (recentRolls().length) { <span class="personal-card-link"><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 9 5v10l-9 5-9-5V7z"/><path d="M12 2v6m9-1-5 3m5 7-5-3m-4 8v-6m-9-1 5-3M3 7l5 3"/></svg>Últimas rolagens: {{ recentRolls()[0].result.expression }} → {{ recentRolls()[0].result.total }}@if (recentRolls().length > 1) {, {{ recentRolls()[1].result.expression }} → {{ recentRolls()[1].result.total }}}</span><span aria-hidden="true">›</span></span> }
                @else { <span class="personal-card-link"><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 9 5v10l-9 5-9-5V7z"/><path d="M12 2v6m9-1-5 3m5 7-5-3m-4 8v-6m-9-1 5-3M3 7l5 3"/></svg>Abrir ferramenta de dados</span><span aria-hidden="true">›</span></span> }
              </div>
            </a>
            <a class="personal-card" routerLink="/perfil">
              <img [appLazyImage]="'assets/scenes/astral-profile-card.png'" [webpSrc]="'assets/scenes/astral-profile-card.webp'" alt="" aria-hidden="true" />
              <div class="personal-card-copy"><p class="eyebrow">SUA CONTA</p><h3>Meu perfil</h3>
                <p>Edite seus dados, signo, arcano e outras informações da sua conta.</p>
                <span class="personal-card-link"><span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>Perfil: {{ displayName }}</span><span aria-hidden="true">›</span></span>
              </div>
            </a>
          </div>
        </section>
      </div>
`,
  styleUrl: './personal-home-dashboard.css',
})
export class PersonalHomeDashboard {
  private readonly accounts = inject(LocalAccountService);
  private readonly profiles = inject(LocalProfileService);
  private readonly diceHistory = inject(DiceHistoryService);
  private readonly injector = inject(Injector);
  readonly characters = signal<CharacterRecord[] | null>(null);
  readonly recentRolls = signal<DiceHistoryEntry[]>([]);
  readonly dashboardLoading = signal(true);
  readonly dashboardError = signal(false);
  private loadVersion = 0;

  constructor() {
    effect(() => {
      const signedIn = this.accounts.signedIn;
      const nickname = this.accounts.activeNickname;
      if (signedIn && nickname) void this.loadDashboard(nickname);
      else this.clearDashboard();
    });
  }

  get displayName(): string { this.profiles.revision(); return this.profiles.activeProfile?.username ?? this.accounts.activeNickname ?? 'aventureiro'; }
  get latestCharacter(): CharacterRecord | null { return this.characters()?.[0] ?? null; }
  retryDashboard(): void { const nickname = this.accounts.activeNickname; if (nickname) void this.loadDashboard(nickname); }

  formatDate(value: string): string {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('pt-BR', {
      day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
    }).format(date);
  }

  relativeTime(value: string): string {
    const timestamp = Date.parse(value);
    if (Number.isNaN(timestamp)) return '';
    const minutes = Math.round((timestamp - Date.now()) / 60_000);
    if (Math.abs(minutes) < 1) return 'agora';
    if (Math.abs(minutes) < 60) return new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto', style: 'short' }).format(minutes, 'minute');
    const hours = Math.round(minutes / 60);
    if (Math.abs(hours) < 24) return new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto', style: 'short' }).format(hours, 'hour');
    const days = Math.round(hours / 24);
    return new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto', style: 'short' }).format(days, 'day');
  }

  private async loadDashboard(nickname: string): Promise<void> {
    const version = ++this.loadVersion;
    this.characters.set(null);
    this.dashboardLoading.set(true);
    this.dashboardError.set(false);
    try { this.recentRolls.set(this.diceHistory.history.slice(0, 2)); }
    catch { this.recentRolls.set([]); }
    try {
      const { CharacterService } = await import('../../core/characters/character.service');
      const characters = await this.injector.get(CharacterService).list();
      if (version === this.loadVersion && this.accounts.activeNickname === nickname) {
        this.characters.set(characters.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
      }
    } catch {
      if (version === this.loadVersion) { this.characters.set(null); this.dashboardError.set(true); }
    } finally {
      if (version === this.loadVersion) this.dashboardLoading.set(false);
    }
  }

  private clearDashboard(): void {
    this.loadVersion++;
    this.characters.set(null);
    this.recentRolls.set([]);
    this.dashboardLoading.set(false);
    this.dashboardError.set(false);
  }
}
