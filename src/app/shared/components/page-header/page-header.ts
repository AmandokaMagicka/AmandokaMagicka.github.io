import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-page-header',
  standalone: true,
  template: `
    <header class="page-header" [attr.aria-labelledby]="headingId">
      <p class="page-header__eyebrow">{{ eyebrow }}</p>
      <h1 class="page-header__title" [id]="headingId">{{ title }}</h1>
      <p class="page-header__description">{{ description }}</p>
      <div class="page-header__actions"><ng-content select=".page-header__action" /></div>
      <ng-content select="[page-header-meta]" />
    </header>
  `,
  styleUrl: './page-header.css',
})
export class PageHeaderComponent {
  @Input({ required: true }) headingId!: string;
  @Input({ required: true }) eyebrow!: string;
  @Input({ required: true }) title!: string;
  @Input({ required: true }) description!: string;
}
