import { TestBed } from '@angular/core/testing';
import { ArcanoCatalogPage } from './arcano-catalog-page';

describe('ArcanoCatalogPage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ArcanoCatalogPage] }).compileComponents();
  });

  afterEach(() => TestBed.resetTestingModule());

  it('documents the implemented motions and their contextual uses', () => {
    const fixture = TestBed.createComponent(ArcanoCatalogPage);
    fixture.detectChanges();
    const section = fixture.nativeElement.querySelector('#motion') as HTMLElement;

    expect(section.textContent).toContain('Fluxo de mana');
    expect(section.textContent).toContain('Impacto arcano');
    expect(section.textContent).toContain('Respiração arcana');
    expect(section.querySelector('app-personal-arcane-seal')).not.toBeNull();
    expect(section.querySelector('app-tarot-card')).not.toBeNull();
  });

  it('toggles a static preview demonstration with an announced state', () => {
    const fixture = TestBed.createComponent(ArcanoCatalogPage);
    fixture.detectChanges();
    const toggle = fixture.nativeElement.querySelector('.motion-reduced-toggle') as HTMLButtonElement;

    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(fixture.nativeElement.querySelector('.motion-demo-grid').classList.contains('motion-reduced-demo')).toBe(false);

    toggle.click();
    fixture.detectChanges();

    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(fixture.nativeElement.querySelector('.motion-demo-grid').classList.contains('motion-reduced-demo')).toBe(true);
    expect(fixture.nativeElement.querySelector('[aria-live="polite"]').textContent).toContain('Prévia estática');
  });
});
