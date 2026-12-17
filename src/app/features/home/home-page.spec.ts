import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { CharacterRecord } from '../../../engine/characters/character';
import { CharacterService } from '../../core/characters/character.service';
import { DiceHistoryEntry, DiceHistoryService } from '../../core/dice/dice-history.service';
import { LocalAccountService } from '../../core/profile/local-account.service';
import { LocalProfileService } from '../../core/profile/local-profile.service';
import { HomePage } from './home-page';
import { PersonalHomeDashboard } from './personal-home-dashboard';

describe('HomePage', () => {
  const signedIn = signal(false);
  const accountName = signal('Conta local');
  const profile = signal<{ username: string; zodiacId?: string | null } | null>(null);
  let records: CharacterRecord[];
  let rolls: DiceHistoryEntry[];

  beforeEach(async () => {
    signedIn.set(false);
    accountName.set('Conta local');
    profile.set(null);
    records = [];
    rolls = [];
    await TestBed.configureTestingModule({
      imports: [HomePage, PersonalHomeDashboard],
      providers: [
        provideRouter([]),
        { provide: LocalAccountService, useValue: {
          get signedIn() { return signedIn(); },
          get activeNickname() { return signedIn() ? accountName() : null; },
          get account() { return signedIn() ? { nickname: accountName(), createdAt: '2026-12-15T12:00:00.000Z' } : null; },
          get experienceMode() { return 'standard'; },
          onSessionChange: () => () => undefined,
        } },
        { provide: LocalProfileService, useValue: {
          revision: signal(0),
          get profile() { return profile(); },
          get activeProfile() { return signedIn() ? profile() : null; },
        } },
        { provide: CharacterService, useValue: { list: async () => records } },
        { provide: DiceHistoryService, useValue: { get history() { return rolls; } } },
      ],
    }).compileComponents();
  });

  async function settleDashboard(fixture: ComponentFixture<PersonalHomeDashboard>, ready: () => boolean = () =>
    !fixture.componentInstance.dashboardLoading() && fixture.componentInstance.characters() !== null): Promise<void> {
    const deadline = Date.now() + 2_000;
    while (!ready() && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      fixture.detectChanges();
    }
    expect(ready()).toBe(true);
    fixture.detectChanges();
  }

  it('keeps the existing institutional home for visitors', () => {
    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
    const rendered = fixture.nativeElement as HTMLElement;

    expect(rendered.querySelector('.home-hero')).not.toBeNull();
    expect(rendered.querySelector('.home-hero h1')?.textContent).toContain('A sua jornada');
    expect(rendered.querySelector('.personal-home')).toBeNull();
  });

  it('offers character creation and discreet empty states when the account has no activity', async () => {
    signedIn.set(true);
    profile.set({ username: 'Amanda' });
    const fixture = TestBed.createComponent(PersonalHomeDashboard);
    fixture.detectChanges();
    await settleDashboard(fixture);
    const rendered = fixture.nativeElement as HTMLElement;

    expect(rendered.querySelector('.personal-home h1')?.textContent).toContain('Amanda');
    expect(rendered.querySelector('.personal-primary-action')?.textContent).toContain('Criar seu primeiro personagem');
    expect(rendered.querySelector('.personal-primary-action')?.getAttribute('href')).toBe('/personagens/criar');
    expect(rendered.querySelector('.character-count-row')?.textContent).toContain('0');
    expect(rendered.querySelector('.last-edit-row')?.textContent).toContain('Nenhum personagem salvo');
    expect(rendered.querySelector('.recent-rolls-row')?.textContent).toContain('Ainda não há rolagens');
  });

  it('shows the most recently edited character and the real recent roll history', async () => {
    signedIn.set(true);
    profile.set({ username: 'Amandoka' });
    records = [
      { id: 'older', name: 'Personagem anterior', status: 'draft', createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T12:00:00.000Z' } as CharacterRecord,
      { id: 'latest', name: 'Personagem recente', status: 'complete', createdAt: '2026-12-02T10:00:00.000Z', updatedAt: '2026-12-02T12:00:00.000Z' } as CharacterRecord,
    ];
    rolls = [historyEntry('2d6', 9, 8), historyEntry('d20', 17, 2)];
    const fixture = TestBed.createComponent(PersonalHomeDashboard);
    fixture.detectChanges();
    await settleDashboard(fixture);
    const rendered = fixture.nativeElement as HTMLElement;

    expect(rendered.querySelector('.personal-primary-action')?.textContent).toContain('Continuar personagem');
    expect(rendered.querySelector('.personal-primary-action')?.getAttribute('href')).toBe('/personagens/criar?draft=latest');
    expect(rendered.querySelector('.character-count-row')?.textContent).toContain('2');
    expect(rendered.querySelector('.last-edit-row')?.textContent).toContain('2 de dez. de 2026');
    expect(rendered.querySelector('.recent-rolls-row')?.textContent).toContain('2d6 → 9');
    expect(rendered.querySelector('.recent-rolls-row')?.textContent).toContain('d20 → 17');
    expect(rendered.querySelector('.personal-card:nth-child(2)')?.textContent).toContain('2d6 → 9');
    expect(rendered.querySelector('.personal-card:last-child')?.textContent).toContain('Perfil: Amandoka');
  });

  it('reloads account-scoped activity when the active account changes on the same page', async () => {
    signedIn.set(true);
    accountName.set('Amanda');
    const fixture = TestBed.createComponent(PersonalHomeDashboard);
    fixture.detectChanges();
    await settleDashboard(fixture);
    expect((fixture.nativeElement as HTMLElement).querySelector('.personal-home h1')?.textContent).toContain('Amanda');

    records = [{ id: 'other-account-character', name: 'Outro personagem', status: 'draft', createdAt: '2026-12-03T10:00:00.000Z', updatedAt: '2026-12-03T12:00:00.000Z' } as CharacterRecord];
    accountName.set('Beatriz');
    await settleDashboard(fixture, () => fixture.componentInstance.characters()?.[0]?.id === 'other-account-character');

    const rendered = fixture.nativeElement as HTMLElement;
    expect(rendered.querySelector('.personal-home h1')?.textContent).toContain('Beatriz');
    expect(rendered.querySelector('.character-count-row')?.textContent).toContain('1');
    expect(rendered.querySelector('.personal-primary-action')?.getAttribute('href')).toContain('other-account-character');
  });
});

function historyEntry(expression: string, total: number, minutesAgo: number): DiceHistoryEntry {
  const value = total;
  return {
    createdAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    context: 'free',
    result: { expression, count: 1, sides: 20, modifier: 0, mode: 'normal', rolls: [value], kept: [value], naturalResult: null, total },
  };
}
