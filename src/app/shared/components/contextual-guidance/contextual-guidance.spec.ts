import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { LocalAccountService } from '../../../core/profile/local-account.service';
import { GuidancePreferenceService } from '../../../core/guidance/guidance-preference.service';
import { ContextualGuidanceComponent } from './contextual-guidance';

describe('ContextualGuidanceComponent', () => {
  const account = { nickname: 'Aster', createdAt: '2026-12-15T12:00:00.000Z' };
  let mode: 'standard' | 'advanced' = 'standard';
  let fixture: ComponentFixture<ContextualGuidanceComponent>;

  beforeEach(() => {
    localStorage.clear();
    mode = 'standard';
    TestBed.configureTestingModule({
      imports: [ContextualGuidanceComponent],
      providers: [{ provide: LocalAccountService, useValue: {
        account,
        get experienceMode() { return mode; },
        onSessionChange: () => () => undefined,
      } }],
    });
    fixture = TestBed.createComponent(ContextualGuidanceComponent);
    fixture.componentRef.setInput('topicId', 'creator.attributes');
    fixture.componentRef.setInput('title', 'Atributos');
    fixture.componentRef.setInput('summary', 'Resumo');
    fixture.componentRef.setInput('body', 'Explicação acessível.');
  });

  it('opens progressively in standard mode and can be dismissed and consulted again', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Explicação acessível.');
    (fixture.nativeElement.querySelector('.guidance-body .guidance-link') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Consultar orientação');
    expect(fixture.nativeElement.textContent).not.toContain('Explicação acessível.');
    expect(TestBed.inject(GuidancePreferenceService).read('creator.attributes')).toEqual({ status: 'available', dismissed: true });

    (fixture.nativeElement.querySelector('.guidance-link') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Explicação acessível.');
    expect(TestBed.inject(GuidancePreferenceService).read('creator.attributes')).toEqual({ status: 'available', dismissed: false });
  });

  it('starts collapsed in advanced mode while keeping the explanation available', () => {
    mode = 'advanced';
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Explicação acessível.');
    (fixture.nativeElement.querySelector('.guidance-toggle') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Explicação acessível.');
  });
});
