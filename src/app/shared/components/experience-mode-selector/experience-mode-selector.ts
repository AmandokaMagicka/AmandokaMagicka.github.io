import { Component, inject, Input } from '@angular/core';
import { LocalAccountService, PlayerExperienceMode } from '../../../core/profile/local-account.service';

let nextExperienceModeSelectorId = 0;

@Component({
  selector: 'app-experience-mode-selector',
  standalone: true,
  template: `
    <section class="experience-mode-selector" [class.onboarding]="presentation === 'onboarding'" aria-labelledby="{{ headingId }}">
      <div class="experience-mode-copy">
        @if (presentation === 'onboarding') { <p class="eyebrow">PREFERÊNCIA DE JOGO</p> }
        @if (presentation === 'onboarding') {
          <h2 [id]="headingId">Como você prefere explorar?</h2>
          <p>O modo padrão está ativo. Você pode continuar sem escolher e trocar esta apresentação depois nas configurações da conta.</p>
        } @else {
          <h2 [id]="headingId">Modo de experiência</h2>
          <p>O modo controla quantas orientações e detalhes aparecem nos fluxos. Regras, cálculos e personagens salvos continuam iguais.</p>
        }
      </div>
      <fieldset>
        <legend>Como você prefere ver a plataforma?</legend>
        <label class="experience-mode-option recommended">
          <input type="radio" [name]="radioGroupName" value="standard" [checked]="accounts.experienceMode === 'standard'" (click)="setExperienceMode('standard')" (change)="setExperienceMode('standard')" />
          <span class="experience-mode-option-copy"><strong>Padrão <small>Recomendado para começar</small></strong><span>Orientações em linguagem direta e uma recomendação quando aplicável. Detalhes mecânicos e controles secundários ficam recolhidos, mas continuam acessíveis.</span></span>
        </label>
        <label class="experience-mode-option">
          <input type="radio" [name]="radioGroupName" value="advanced" [checked]="accounts.experienceMode === 'advanced'" (click)="setExperienceMode('advanced')" (change)="setExperienceMode('advanced')" />
          <span class="experience-mode-option-copy"><strong>Avançado</strong><span>Mais informações mecânicas e controles secundários existentes à vista, com menos orientação introdutória.</span></span>
        </label>
      </fieldset>
      @if (saveError) { <p class="experience-mode-message error" role="alert">Não foi possível salvar a preferência neste dispositivo. Os dados anteriores foram preservados.</p> }
      @else if (saveMessage && presentation === 'settings') { <p class="experience-mode-message" role="status">{{ saveMessage }}</p> }
    </section>
  `,
  styleUrl: './experience-mode-selector.css',
})
export class ExperienceModeSelectorComponent {
  readonly accounts = inject(LocalAccountService);
  readonly radioGroupName = `experience-mode-${nextExperienceModeSelectorId++}`;
  readonly headingId = `${this.radioGroupName}-heading`;
  @Input() presentation: 'onboarding' | 'settings' = 'settings';
  saveMessage = '';
  saveError = false;

  setExperienceMode(mode: PlayerExperienceMode): void {
    this.saveMessage = '';
    this.saveError = false;
    try {
      if (!this.accounts.hasExperienceModePreference || this.accounts.experienceMode !== mode) this.accounts.setExperienceMode(mode);
      this.saveMessage = `Modo ${mode === 'standard' ? 'padrão' : 'avançado'} salvo nesta conta local.`;
    } catch {
      this.saveError = true;
    }
  }
}
