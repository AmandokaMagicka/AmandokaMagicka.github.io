import { AfterViewInit, Directive, ElementRef, Input, OnDestroy, inject } from '@angular/core';

/** Loads an image when it is visible or close to the viewport, optionally trying a smaller WebP first. */
@Directive({ selector: 'img[appLazyImage]', standalone: true })
export class LazyImageDirective implements AfterViewInit, OnDestroy {
  @Input() appLazyImage = '';
  @Input() webpSrc?: string;
  @Input() appImageLoading: HTMLImageElement['loading'] = 'lazy';
  @Input() appImagePriority: HTMLImageElement['fetchPriority'] = 'auto';

  private readonly image = inject(ElementRef<HTMLImageElement>).nativeElement;
  private observer?: IntersectionObserver;
  private started = false;
  private fallbackUsed = false;

  ngAfterViewInit(): void {
    this.image.decoding = 'async';
    this.image.fetchPriority = this.appImagePriority;
    this.image.addEventListener('error', this.onImageError);

    if (this.appImageLoading === 'eager' || typeof IntersectionObserver === 'undefined') {
      this.load();
      return;
    }

    this.observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      this.observer?.disconnect();
      this.observer = undefined;
      this.load();
    }, { rootMargin: '120px 0px' });
    this.observer.observe(this.image);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.observer = undefined;
    this.image.removeEventListener('error', this.onImageError);
  }

  private load(): void {
    if (this.started || !this.appLazyImage) return;
    this.started = true;
    this.image.loading = 'eager';
    this.image.setAttribute('src', this.webpSrc || this.appLazyImage);
  }

  private readonly onImageError = (): void => {
    if (this.webpSrc && !this.fallbackUsed) {
      this.fallbackUsed = true;
      this.image.setAttribute('src', this.appLazyImage);
      return;
    }
    this.image.removeEventListener('error', this.onImageError);
  };
}
