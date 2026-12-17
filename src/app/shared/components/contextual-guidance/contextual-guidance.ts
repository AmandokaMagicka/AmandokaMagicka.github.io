import { Component, inject, Input, OnChanges, OnDestroy } from '@angular/core';
import { LocalAccountService } from '../../../core/profile/local-account.service';
import { GuidancePreferenceService } from '../../../core/guidance/guidance-preference.service';

let nextContextualGuidanceId = 0;

@Component({
  selector: 'app-contextual-guidance',
  standalone: true,
  template: `
    @if (dismissed) {
      <aside class="contextual-guidance contextual-guidance--dismissed" aria-label="Orientação dispensada">
        <p><strong>{{ title }}</strong> · orientação dispensada.</p>
        <button type="button" class="guidance-link" (click)="consult()">Consultar orientação</button>
      </aside>
    } @else {
      <section class="contextual-guidance" [class.contextual-guidance--open]="expanded" [attr.aria-labelledby]="headingId">
        <div class="guidance-heading">
          <div>
            <p class="guidance-label">ORIENTAÇÃO</p>
            <h2 [id]="headingId">{{ title }}</h2>
            <p class="guidance-summary">{{ summary }}</p>
          </div>
          <button type="button" class="guidance-toggle" [attr.aria-expanded]="expanded" [attr.aria-controls]="bodyId" (click)="toggle()">
            {{ expanded ? 'Recolher' : 'Ler orientação' }}
          </button>
        </div>
        @if (expanded) {
          <div class="guidance-body" [id]="bodyId">
            <p>{{ body }}</p>
            <button type="button" class="guidance-link" (click)="dismiss()">Dispensar esta orientação</button>
          </div>
        }
        @if (storageMessage) { <p class="guidance-storage-message" role="status">{{ storageMessage }}</p> }
      </section>
    }
  `,
  styleUrl: './contextual-guidance.css',
})
export class ContextualGuidanceComponent implements OnChanges, OnDestroy {
  private readonly accounts = inject(LocalAccountService);
  private readonly preferences = inject(GuidancePreferenceService);

  @Input({ required: true }) topicId = '';
  @Input({ required: true }) title = '';
  @Input({ required: true }) summary = '';
  @Input({ required: true }) body = '';

  readonly instanceId = `contextual-guidance-${nextContextualGuidanceId++}`;
  expanded = false;
  dismissed = false;
  storageMessage = '';
  private loadedTopicId = '';
  private readonly removeSessionListener = this.accounts.onSessionChange(() => this.loadPreference());

  get headingId(): string { return `${this.instanceId}-heading`; }
  get bodyId(): string { return `${this.instanceId}-body`; }

  ngOnChanges(): void {
    if (this.topicId && this.topicId !== this.loadedTopicId) this.loadPreference();
  }
  ngOnDestroy(): void { this.removeSessionListener(); }

  toggle(): void {
    if (this.expanded) { this.expanded = false; return; }
    this.consult();
  }

  consult(): void {
    this.dismissed = false;
    this.expanded = true;
    this.persist(false);
  }

  dismiss(): void {
    this.dismissed = true;
    this.expanded = false;
    this.persist(true);
  }

  private loadPreference(): void {
    if (!this.topicId) return;
    this.loadedTopicId = this.topicId;
    const preference = this.preferences.read(this.topicId);
    this.dismissed = preference.status === 'available' && preference.dismissed;
    this.expanded = !this.dismissed && this.accounts.experienceMode !== 'advanced';
    this.storageMessage = preference.status === 'preserved'
      ? 'A preferência anterior foi preservada; esta orientação continua disponível nesta conta.'
      : preference.status === 'unavailable' ? 'A orientação continua disponível, mas não foi possível salvar sua preferência neste dispositivo.' : '';
  }

  private persist(dismissed: boolean): void {
    const result = this.preferences.setDismissed(this.topicId, dismissed);
    this.storageMessage = result === 'saved' ? '' : result === 'preserved'
      ? 'A preferência anterior foi preservada; sua orientação atual continua disponível nesta conta.'
      : 'A orientação continua disponível, mas não foi possível salvar sua preferência neste dispositivo.';
  }
}
