import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TarotCardComponent } from '../../shared/components/tarot-card/tarot-card';
import { LocalAccountService } from '../../core/profile/local-account.service';
import { LocalProfileService } from '../../core/profile/local-profile.service';
import { PersonalHomeDashboard } from './personal-home-dashboard';
import { LazyImageDirective } from '../../shared/directives/lazy-image.directive';

@Component({
  selector: 'app-home-page',
  standalone: true,
  imports: [RouterLink, TarotCardComponent, PersonalHomeDashboard, LazyImageDirective],
  template: `
    @if (accounts.signedIn) {
      @defer (when accounts.signedIn) {
        <app-personal-home-dashboard />
      } @placeholder {
        <div class="personal-home-placeholder" role="status">Preparando seu painel pessoal…</div>
      }
    } @else {
    <section class="home-hero" aria-labelledby="home-title">
      <img class="hero-background" [appLazyImage]="'assets/scenes/astral-citadel-hero.png'" [webpSrc]="'assets/scenes/astral-citadel-hero.webp'" appImageLoading="eager" appImagePriority="high" alt="" aria-hidden="true" />
      <div class="hero-copy">
        <p class="eyebrow"><span aria-hidden="true">✦</span> UM UNIVERSO DE RPG E MISTÉRIO</p>
        <h1 id="home-title">A sua jornada<br />começa <em>sob as estrelas.</em></h1>
        <p class="intro">@if (hasCompletedProfile) { Seu perfil está pronto para acompanhar sua jornada. Explore as ferramentas e role os dados sempre que precisar. } @else if (accounts.signedIn) { Sua conta está pronta. Complete sua identidade mística e tenha seus dados sempre à mão. } @else { Crie uma identidade mística, descubra símbolos do zodíaco e do tarô e tenha seus dados sempre à mão. }</p>
        <div class="hero-actions" [class.single-action]="hasCompletedProfile">
          @if (!accounts.signedIn) { <button class="primary-link" type="button" (click)="openRegistration()" aria-label="Sua identidade mística. Descubra os símbolos que representam sua identidade e comece a construir seu legado. Criar minha conta">Criar minha conta <span aria-hidden="true">↗</span></button> }
          @else if (!hasCompletedProfile) { <a class="primary-link" routerLink="/perfil">Completar meu perfil <span aria-hidden="true">↗</span></a> }
          <a class="quiet-link" routerLink="/dados"><span aria-hidden="true">◇</span> Rolar os dados</a>
        </div>
        <p class="hero-footnote">@if (hasCompletedProfile) { Continue sua jornada no seu próprio ritmo. } @else { Um refúgio para quem vive histórias extraordinárias. }</p>
      </div>
      <div class="hero-brand" aria-label="Amandoka Magicka">
        <img class="hero-emblem" [appLazyImage]="'assets/brand/arcane-emblem.png'" [webpSrc]="'assets/brand/arcane-emblem.webp'" appImageLoading="eager" alt="" />
        <span class="hero-brand-name">Amandoka</span>
        <span class="hero-brand-subtitle"><i aria-hidden="true"></i><span>MAGICKA</span><i aria-hidden="true"></i></span>
        <span class="hero-brand-ornament" aria-hidden="true">✧ · ✦ · ✧</span>
      </div>
      <span class="hero-caption">A CITADELA SOB O CÉU VIOLETA</span>
    </section>

    <section class="home-discover" aria-labelledby="discover-title">
      <header class="section-heading"><div><p class="eyebrow">ESCOLHA POR ONDE COMEÇAR</p><h2 id="discover-title">Seu espaço entre as estrelas</h2></div></header>
      <div class="discovery-grid">
        @if (accounts.signedIn) {
        <a class="discovery-card identity-card" [routerLink]="'/perfil'">
          <div class="tarot-fan" aria-hidden="true">@for (card of fanCards; track card.number) { <app-tarot-card class="fan-card" [class.fan-center]="card.number === 'II'" [style.--fan-index]="$index" [art]="card" /> }</div>
          <div class="card-copy"><p class="eyebrow">IDENTIDADE MÍSTICA</p><h3>{{ hasCompletedProfile ? 'Sua identidade mística' : 'Complete sua identidade' }}</h3><p>{{ hasCompletedProfile ? 'Explore sua identidade, personalize seu perfil e acompanhe seu legado.' : 'Personalize seu perfil e escolha os símbolos que representam você.' }}</p><span class="card-link">{{ hasCompletedProfile ? 'Meu perfil' : 'Completar perfil' }} <span aria-hidden="true">↗</span></span></div>
        </a>
        } @else {
        <button class="discovery-card identity-card identity-card-action" type="button" (click)="openRegistration()">
          <div class="tarot-fan" aria-hidden="true">@for (card of fanCards; track card.number) { <app-tarot-card class="fan-card" [class.fan-center]="card.number === 'II'" [style.--fan-index]="$index" [art]="card" /> }</div>
          <span class="card-copy"><span class="eyebrow">IDENTIDADE MÍSTICA</span><span class="card-title">Sua identidade mística</span><span class="card-description">Descubra os símbolos que representam sua identidade e comece a construir seu legado.</span><span class="card-link">Criar minha conta <span aria-hidden="true">↗</span></span></span>
        </button>
        }
        <a class="discovery-card dice-card" routerLink="/dados">
          <img class="dice-card-art" [appLazyImage]="'assets/scenes/amethyst-dice-card.png'" [webpSrc]="'assets/scenes/amethyst-dice-card.webp'" alt="" />
          <div class="card-copy"><p class="eyebrow">FERRAMENTA DE JOGO</p><h3>Dados &amp; rolagens</h3><p>Prepare expressões, role seus dados e consulte o histórico guardado neste dispositivo.</p><span class="card-link">Abrir os dados <span aria-hidden="true">↗</span></span></div>
        </a>
        <a class="discovery-card legacy-card" routerLink="/legado">
          <img [appLazyImage]="'assets/mystic/zodiac-scorpio-sample.png'" [webpSrc]="'assets/mystic/zodiac-scorpio-sample.webp'" alt="Ilustração original do signo de Escorpião" />
          <div class="card-copy"><p class="eyebrow">SUA HISTÓRIA</p><h3>Seu legado</h3><p>Conheça o universo, os personagens e as memórias que poderão acompanhar sua jornada.</p><span class="card-link">Conhecer o universo <span aria-hidden="true">↗</span></span></div>
        </a>
      </div>
      <p class="world-note"><span aria-hidden="true">✧</span> Campanhas e personagens ainda não estão disponíveis. Seus espaços permanecem reservados para futuras aventuras.</p>
    </section>
    }
  `,
  styleUrl: './home-page.css',
})
export class HomePage {
  readonly accounts = inject(LocalAccountService);
  private readonly profiles = inject(LocalProfileService);
  get hasCompletedProfile(): boolean { this.profiles.revision(); return this.accounts.signedIn && !!this.profiles.profile?.zodiacId; }
  openRegistration(): void { document.dispatchEvent(new CustomEvent('amandoka-register')); }
  readonly fanCards = [
    { src: 'assets/mystic/arcana-sun-sample.png', webpSrc: 'assets/mystic/arcana-sun-sample.webp', alt: 'Gravura mística do Sol radiante sobre um jardim', caption: 'O Sol', number: 'XIX' },
    { src: 'assets/mystic/arcana-star-sample.png', webpSrc: 'assets/mystic/arcana-star-sample.webp', alt: 'Gravura mística de uma mulher sob a estrela da noite', caption: 'A Estrela', number: 'XVII' },
    { src: 'assets/mystic/arcana-high-priestess-sample.png', webpSrc: 'assets/mystic/arcana-high-priestess-sample.webp', alt: 'Gravura mística da Sacerdotisa entre dois pilares', caption: 'A Sacerdotisa', number: 'II' },
    { src: 'assets/mystic/arcana-empress-sample.png', webpSrc: 'assets/mystic/arcana-empress-sample.webp', alt: 'Gravura mística da Imperatriz em seu jardim', caption: 'A Imperatriz', number: 'III' },
    { src: 'assets/mystic/arcana-moon-sample.png', webpSrc: 'assets/mystic/arcana-moon-sample.webp', alt: 'Gravura mística de uma lua sobre duas torres e um caminho', caption: 'A Lua', number: 'XVIII' },
  ];
}
