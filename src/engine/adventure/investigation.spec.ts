import { createAdventureInvestigationProgress, recordInvestigationEvidence, resolveInvestigationDeduction,
  availableInvestigationHypotheses, INVESTIGATION_CLUES, INVESTIGATION_MYSTERY_ID, validateAdventureInvestigationProgress } from './investigation';

const source = (flag: string) => ({ type: 'dialogue' as const, flag });
const evidence = (progress: ReturnType<typeof createAdventureInvestigationProgress>, flag: string, clueId: string) =>
  recordInvestigationEvidence(progress, clueId, source(flag), `dialogue.${flag}`);

describe('F14-B investigation evidence and deductions', () => {
  it('keeps unrevealed evidence and hypotheses out of the journal until a valid source grants them', () => {
    let progress = createAdventureInvestigationProgress();
    expect(progress.mysteryId).toBe(INVESTIGATION_MYSTERY_ID);
    expect(availableInvestigationHypotheses(progress, 'identity')).toEqual([]);
    expect(() => recordInvestigationEvidence(progress, 'witness-without-shadow', source('crypt.heard-warning'), 'forged')).toThrow('origem');
    progress = evidence(progress, 'grove.knows-warning', 'witness-without-shadow');
    expect(progress.clueIds).toEqual(['witness-without-shadow']);
    expect(availableInvestigationHypotheses(progress, 'identity').map((item) => item.id)).toEqual(['nameless-echo']);
    expect(availableInvestigationHypotheses(progress, 'motive')).toEqual([]);
  });

  it('records each clue once and validates a JSON round trip', () => {
    let progress = createAdventureInvestigationProgress();
    progress = evidence(progress, 'grove.heard-whispers', 'bell-below-roots');
    const duplicate = evidence(progress, 'grove.heard-whispers', 'bell-below-roots');
    expect(duplicate.clueIds).toEqual(['bell-below-roots']);
    expect(duplicate.evidence).toHaveLength(1);
    const restored = JSON.parse(JSON.stringify(progress));
    expect(() => validateAdventureInvestigationProgress(restored)).not.toThrow();
    expect(INVESTIGATION_CLUES.find((item) => item.id === restored.clueIds[0])?.title).toBe('O sino sob as raízes');
  });

  it('allows a wrong deduction consequence, preserves clues, and permits a corrected resolution', () => {
    let progress = createAdventureInvestigationProgress();
    progress = evidence(progress, 'grove.knows-warning', 'witness-without-shadow');
    progress = evidence(progress, 'crypt.last-vigil', 'name-erased-at-vigil');
    progress = evidence(progress, 'crypt.heard-warning', 'names-kept-in-silence');
    progress = evidence(progress, 'grove.heard-whispers', 'bell-below-roots');
    const wrong = resolveInvestigationDeduction(progress, { identity: 'crypt-warden', motive: 'guard-the-dead', location: 'grove-gate' }, 'deduction.wrong');
    expect(wrong.correct).toBe(false);
    expect(wrong.progress.consequence).toBe('echo-alerted');
    expect(wrong.progress.resolved).toBe(false);
    expect(wrong.progress.clueIds).toEqual(progress.clueIds);
    expect(resolveInvestigationDeduction(wrong.progress,
      { identity: 'crypt-warden', motive: 'guard-the-dead', location: 'grove-gate' }, 'deduction.wrong').replayed).toBe(true);
    const correct = resolveInvestigationDeduction(wrong.progress,
      { identity: 'nameless-echo', motive: 'reclaim-name', location: 'crypt-sarcophagus' }, 'deduction.correct');
    expect(correct).toMatchObject({ correct: true, progress: { resolved: true, consequence: 'echo-dispersed' } });
    expect(() => validateAdventureInvestigationProgress(JSON.parse(JSON.stringify(correct.progress)))).not.toThrow();
    expect(() => resolveInvestigationDeduction(correct.progress,
      { identity: 'nameless-echo', motive: 'reclaim-name', location: 'crypt-sarcophagus' }, 'deduction.after')).toThrow('resolvido');
  });

  it('requires discovered clues for every hypothesis and protects command identities', () => {
    let progress = evidence(createAdventureInvestigationProgress(), 'grove.knows-warning', 'witness-without-shadow');
    expect(() => resolveInvestigationDeduction(progress,
      { identity: 'nameless-echo', motive: 'reclaim-name', location: 'crypt-sarcophagus' }, 'premature')).toThrow('Reúna evidências');
    progress = evidence(progress, 'crypt.heard-warning', 'names-kept-in-silence');
    progress = evidence(progress, 'grove.heard-whispers', 'bell-below-roots');
    const resolved = resolveInvestigationDeduction(progress,
      { identity: 'nameless-echo', motive: 'reclaim-name', location: 'crypt-sarcophagus' }, 'same-id');
    expect(() => resolveInvestigationDeduction(resolved.progress,
      { identity: 'grove-guide', motive: 'revenge', location: 'grove-gate' }, 'same-id')).toThrow('outra hipótese');
  });
});
