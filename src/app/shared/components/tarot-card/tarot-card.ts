import { Component, Input } from '@angular/core';
import { LazyImageDirective } from '../../directives/lazy-image.directive';

export type TarotCardArt = { src: string; alt: string; caption: string; number?: string; webpSrc?: string };

@Component({
  selector: 'app-tarot-card',
  standalone: true,
  imports: [LazyImageDirective],
  template: `
    <figure class="tarot-card" [class.tarot-card-compact]="compact" [attr.aria-label]="art.number ? art.number + ' · ' + art.caption : art.caption">
      <div class="tarot-card-frame">
        <span class="tarot-card-number">{{ art.number || '✧' }}</span>
        <div class="tarot-card-art"><img [appLazyImage]="art.src" [webpSrc]="art.webpSrc" [appImageLoading]="loading" [alt]="art.alt" /></div>
        <figcaption>{{ art.caption }}</figcaption>
      </div>
    </figure>
  `,
  styleUrls: ['./tarot-card.css', './tarot-card-motion.css'],
})
export class TarotCardComponent {
  @Input({ required: true }) art!: TarotCardArt;
  @Input() compact = false;
  @Input() loading: 'eager' | 'lazy' = 'lazy';
}
