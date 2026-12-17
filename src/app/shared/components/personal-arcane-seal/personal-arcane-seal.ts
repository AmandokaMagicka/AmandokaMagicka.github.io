import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, ViewChild, inject } from '@angular/core';
import { ArcanoIconComponent } from '../arcano-icon/arcano-icon';

const ART = '/assets/artistic/personal-dashboard';

@Component({
  selector: 'app-personal-arcane-seal',
  standalone: true,
  imports: [ArcanoIconComponent],
  template: `
    <button #sealControl class="seal-control" type="button" aria-label="Ativar o selo Arcano On\u00edrico" (click)="activate()">
      <span class="seal-parallax seal-parallax--energy" data-depth="5" aria-hidden="true">
        <img src="{{ art }}/personal-panel-violet-energy-v2.webp" alt="" />
      </span>
      <span class="seal-parallax seal-parallax--core-light" data-depth="3" aria-hidden="true">
        <img src="{{ art }}/personal-panel-core-light-v3.webp" alt="" />
      </span>
      <span class="seal-parallax seal-parallax--ritual" data-depth="8" aria-hidden="true">
        <img class="seal-portal-art" src="{{ art }}/personal-panel-ritual-circle-v3.webp" alt="" fetchpriority="high" decoding="async" />
      </span>
      <span class="seal-effects" aria-hidden="true">
        <span class="seal-cursor-light"></span>
        <span class="seal-particle seal-particle--one"></span>
        <span class="seal-particle seal-particle--two"></span>
        <span class="seal-particle seal-particle--three"></span>
        <span class="seal-particle seal-particle--four"></span>
        <span class="seal-particle seal-particle--five"></span>
        <span class="seal-particle seal-particle--six"></span>
        <span class="seal-particle seal-particle--seven"></span>
        <span class="seal-particle seal-particle--eight"></span>
        <span class="seal-activation-wave seal-activation-wave--one"></span>
        <span class="seal-activation-wave seal-activation-wave--two"></span>
      </span>
      <app-arcano-icon name="soul-jewel" detail="ornate" />
    </button>
  `,
  styleUrl: './personal-arcane-seal.css',
})
export class PersonalArcaneSealComponent implements AfterViewInit, OnDestroy {
  @ViewChild('sealControl', { static: true }) private sealControl!: ElementRef<HTMLButtonElement>;
  private readonly zone = inject(NgZone);
  private removePointerListeners: (() => void) | null = null;
  private visibilityObserver: IntersectionObserver | null = null;
  private resetTimer: number | null = null;

  readonly art = ART;

  ngAfterViewInit(): void {
    if (typeof window === 'undefined') return;
    const control = this.sealControl.nativeElement;
    const onPointerMove = (event: PointerEvent): void => {
      if (event.pointerType === 'touch') return;
      const bounds = control.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;

      const x = Math.max(-.5, Math.min(.5, (event.clientX - bounds.left) / bounds.width - .5));
      const y = Math.max(-.5, Math.min(.5, (event.clientY - bounds.top) / bounds.height - .5));
      control.style.setProperty('--seal-cursor-x', `${((x + .5) * 100).toFixed(1)}%`);
      control.style.setProperty('--seal-cursor-y', `${((y + .5) * 100).toFixed(1)}%`);
      control.style.setProperty('--seal-particle-pointer-x', `${(x * 9).toFixed(1)}px`);
      control.style.setProperty('--seal-particle-pointer-y', `${(y * 9).toFixed(1)}px`);

      control.querySelectorAll<HTMLElement>('.seal-parallax[data-depth]').forEach((layer) => {
        const depth = Number(layer.dataset['depth']);
        layer.style.transform = `translate3d(${(x * depth).toFixed(1)}px, ${(y * depth).toFixed(1)}px, 0)`;
      });
    };
    const resetParallax = (): void => {
      control.style.setProperty('--seal-cursor-x', '50%');
      control.style.setProperty('--seal-cursor-y', '50%');
      control.style.setProperty('--seal-particle-pointer-x', '0px');
      control.style.setProperty('--seal-particle-pointer-y', '0px');
      control.querySelectorAll<HTMLElement>('.seal-parallax').forEach((layer) => layer.style.removeProperty('transform'));
    };

    this.zone.runOutsideAngular(() => {
      control.addEventListener('pointermove', onPointerMove, { passive: true });
      control.addEventListener('pointerleave', resetParallax, { passive: true });
      control.addEventListener('blur', resetParallax);
      if ('IntersectionObserver' in window) {
        this.visibilityObserver = new IntersectionObserver((entries) => {
          const entry = entries[0];
          if (entry) control.classList.toggle('is-visible', entry.isIntersecting);
        }, { threshold: 0.08, rootMargin: '48px' });
        this.visibilityObserver.observe(control);
      } else {
        control.classList.add('is-visible');
      }
    });
    this.removePointerListeners = () => {
      control.removeEventListener('pointermove', onPointerMove);
      control.removeEventListener('pointerleave', resetParallax);
      control.removeEventListener('blur', resetParallax);
    };
  }

  activate(): void {
    const control = this.sealControl.nativeElement;
    control.classList.remove('is-active');
    void control.offsetWidth;
    control.classList.add('is-active');
    if (this.resetTimer !== null) window.clearTimeout(this.resetTimer);
    this.resetTimer = window.setTimeout(() => {
      control.classList.remove('is-active');
      this.resetTimer = null;
    }, 2400);
  }

  ngOnDestroy(): void {
    this.removePointerListeners?.();
    this.visibilityObserver?.disconnect();
    if (this.resetTimer !== null) window.clearTimeout(this.resetTimer);
  }
}
