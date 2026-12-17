import { TestBed } from '@angular/core/testing';
import { PersonalArcaneSealComponent } from './personal-arcane-seal';

describe('PersonalArcaneSealComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [PersonalArcaneSealComponent] }).compileComponents();
  });

  afterEach(() => TestBed.resetTestingModule());

  it('uses separate generated art layers and preserves the institutional symbol', () => {
    const fixture = TestBed.createComponent(PersonalArcaneSealComponent);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('.seal-control') as HTMLButtonElement;
    const sources = [...fixture.nativeElement.querySelectorAll('.seal-parallax img')].map((node: HTMLImageElement) => node.getAttribute('src'));

    expect(button.type).toBe('button');
    expect(button.getAttribute('aria-label')).toBe('Ativar o selo Arcano On\u00edrico');
    expect(sources).not.toContain('/assets/artistic/personal-dashboard/personal-panel-spectral-mist-v1.webp');
    expect(sources).toContain('/assets/artistic/personal-dashboard/personal-panel-violet-energy-v2.webp');
    expect(sources).toContain('/assets/artistic/personal-dashboard/personal-panel-core-light-v3.webp');
    expect(fixture.nativeElement.querySelector('.seal-portal-art')?.getAttribute('src')).toBe('/assets/artistic/personal-dashboard/personal-panel-ritual-circle-v3.webp');
    expect(fixture.nativeElement.querySelector('app-arcano-icon use')?.getAttribute('href')).toBe('assets/artistic/icons/arcano-icons.svg#soul-jewel');
  });

  it('responds to pointer movement, resets parallax on exit and activates on click', () => {
    const fixture = TestBed.createComponent(PersonalArcaneSealComponent);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('.seal-control') as HTMLButtonElement;
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, width: 400, height: 400, top: 0, right: 400, bottom: 400, left: 0, toJSON: () => ({}),
    } as DOMRect);

    const pointerMove = new Event('pointermove') as PointerEvent;
    Object.defineProperties(pointerMove, {
      pointerType: { value: 'mouse' }, clientX: { value: 400 }, clientY: { value: 0 },
    });
    button.dispatchEvent(pointerMove);

    expect(button.style.getPropertyValue('--seal-cursor-x')).toBe('100.0%');
    expect(button.style.getPropertyValue('--seal-cursor-y')).toBe('0.0%');
    expect(button.style.getPropertyValue('--seal-particle-pointer-x')).toBe('4.5px');
    expect(button.style.getPropertyValue('--seal-particle-pointer-y')).toBe('-4.5px');
    expect((button.querySelector('.seal-parallax--ritual') as HTMLElement).style.transform).toBe('translate3d(4px, -4px, 0px)');

    button.dispatchEvent(new Event('pointerleave'));
    expect(button.style.getPropertyValue('--seal-cursor-x')).toBe('50%');
    expect(button.style.getPropertyValue('--seal-particle-pointer-x')).toBe('0px');
    expect(button.style.getPropertyValue('--seal-particle-pointer-y')).toBe('0px');
    expect((button.querySelector('.seal-parallax--ritual') as HTMLElement).style.transform).toBe('');

    button.click();
    expect(button.classList.contains('is-active')).toBe(true);
  });
});
