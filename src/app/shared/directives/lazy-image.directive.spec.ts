import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LazyImageDirective } from './lazy-image.directive';

@Component({
  standalone: true,
  imports: [LazyImageDirective],
  template: '<img [appLazyImage]="fallback" [webpSrc]="webp" [appImageLoading]="loading" [appImagePriority]="priority" alt="teste">',
})
class LazyImageHost {
  fallback = 'assets/teste.png';
  webp = 'assets/teste.webp';
  loading: HTMLImageElement['loading'] = 'lazy';
  priority: HTMLImageElement['fetchPriority'] = 'auto';
}

class TestIntersectionObserver {
  static instances: TestIntersectionObserver[] = [];
  readonly observed: Element[] = [];
  disconnected = false;

  constructor(private readonly callback: IntersectionObserverCallback, readonly options?: IntersectionObserverInit) {
    TestIntersectionObserver.instances.push(this);
  }

  observe(target: Element): void { this.observed.push(target); }
  unobserve(): void {}
  disconnect(): void { this.disconnected = true; }
  trigger(target: Element, isIntersecting: boolean): void {
    this.callback([{ isIntersecting, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
  }
}

describe('LazyImageDirective', () => {
  let fixture: ComponentFixture<LazyImageHost>;

  beforeEach(async () => {
    TestIntersectionObserver.instances = [];
    vi.stubGlobal('IntersectionObserver', TestIntersectionObserver);
    await TestBed.configureTestingModule({ imports: [LazyImageHost] }).compileComponents();
    fixture = TestBed.createComponent(LazyImageHost);
  });

  afterEach(() => {
    fixture.destroy();
    vi.unstubAllGlobals();
  });

  it('defers network source assignment until near the viewport and uses WebP with a PNG fallback', () => {
    fixture.detectChanges();
    const image = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    const observer = TestIntersectionObserver.instances[0];

    expect(image.hasAttribute('src')).toBe(false);
    expect(observer.observed).toEqual([image]);
    expect(observer.options?.rootMargin).toBe('120px 0px');
    observer.trigger(image, true);
    expect(image.getAttribute('src')).toBe('assets/teste.webp');
    expect(observer.disconnected).toBe(true);

    image.dispatchEvent(new Event('error'));
    expect(image.getAttribute('src')).toBe('assets/teste.png');
  });

  it('loads above-the-fold images immediately and applies the requested fetch priority', () => {
    fixture.componentInstance.loading = 'eager';
    fixture.componentInstance.priority = 'high';
    fixture.detectChanges();

    const image = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(TestIntersectionObserver.instances).toHaveLength(0);
    expect(image.getAttribute('src')).toBe('assets/teste.webp');
    expect(image.loading).toBe('eager');
    expect(image.fetchPriority).toBe('high');
  });

  it('disconnects the visibility observer when the image view is destroyed', () => {
    fixture.detectChanges();
    const observer = TestIntersectionObserver.instances[0];
    fixture.destroy();
    expect(observer.disconnected).toBe(true);
  });
});
