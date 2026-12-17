import { TestBed } from '@angular/core/testing';
import { ContentPack, ContentPackRecord, SafeJsonObject, SafeJsonValue } from '../../../engine/catalog/content-pack-schema';
import { ContentPackEffectDsl } from '../../../engine/catalog/content-pack-effects';
import { EffectSimulatorComponent } from './effect-simulator.component';

const PACKAGE_ID = 'urn:amandoka:content-pack:11111111-1111-4111-8111-111111111111';

function effect(overrides: Partial<ContentPackEffectDsl> = {}): ContentPackEffectDsl {
  return { format: 'amandoka-magicka.effect-dsl', schemaVersion: 1, id: 'steady-hand', trigger: 'passive', target: 'self',
    preconditions: [{ kind: 'level-at-least', target: 'self', value: 2 }],
    operations: [{ op: 'modifier', target: 'test-roll', amount: 5 }], duration: { kind: 'turns', value: 2 },
    cost: { action: 'free', resources: [] }, stacking: { policy: 'replace', maxStacks: 1 }, ...overrides };
}

function pack(mechanics: SafeJsonObject): ContentPack {
  const record: ContentPackRecord = { id: 'steady-feat', category: 'feats', revision: 3, name: 'Mão firme', mechanics,
    references: [], behavior: 'descriptive', effects: [] };
  return { format: 'amandoka-magicka.content-pack', schemaVersion: 1, kind: 'content', id: PACKAGE_ID,
    version: '1.0.0', name: 'Pacote de teste', authors: ['Teste'],
    rulesCompatibility: { systemId: 'dnd-2024', rulesVersion: 'SRD 5.2.1', engineApi: { minimum: 1, maximumExclusive: 2 } },
    dependencies: [], records: [record] };
}

function safe(value: unknown): SafeJsonValue { return JSON.parse(JSON.stringify(value)) as SafeJsonValue; }
function mechanics(value: Record<string, unknown>): SafeJsonObject { return safe(value) as SafeJsonObject; }

describe('EffectSimulatorComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [EffectSimulatorComponent] }).compileComponents();
  });

  afterEach(() => TestBed.resetTestingModule());

  it('simulates the effect selected from mechanics.homebrewEffects with a controlled die and shows before/after totals', async () => {
    const fixture = TestBed.createComponent(EffectSimulatorComponent);
    fixture.componentRef.setInput('pack', pack(mechanics({ homebrewEffects: [effect()] })));
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.d20 = 17;
    component.level = 3;

    component.simulate();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.simulation?.status).toBe('simulated');
    expect(fixture.nativeElement.textContent).toContain('Pacote de teste · 1.0.0 / Mão firme · revisão 3 / steady-hand');
    expect(fixture.nativeElement.textContent).toContain('17 contra CD 15');
    expect(fixture.nativeElement.textContent).toContain('22 contra CD 15');
    expect(fixture.nativeElement.textContent).toContain('Mão firme: steady-hand');
  });

  it('keeps a structurally valid effect visible as non-executable when its cost is unsupported', async () => {
    const unsupported = effect({ trigger: 'd20-test', cost: { action: 'reaction', resources: [] } });
    const fixture = TestBed.createComponent(EffectSimulatorComponent);
    fixture.componentRef.setInput('pack', pack(mechanics({ homebrewEffects: [unsupported] })));
    fixture.detectChanges();

    fixture.componentInstance.simulate();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.simulation).toMatchObject({ status: 'blocked', structurallyValid: true, mechanicallyExecutable: false });
    expect(fixture.nativeElement.textContent).toContain('Estruturalmente válido · execução indisponível');
    expect(fixture.nativeElement.textContent).toContain('Estruturalmente válido, mas não executável pelo runtime atual.');
    expect(fixture.nativeElement.textContent).toContain('custo de ação reaction');
    expect(fixture.nativeElement.textContent).toContain('Resultado da simulação');
  });

  it('reports malformed saved DSL without interpreting or changing it', () => {
    const invalid = { ...effect(), unexpected: 'preservar' };
    const original = safe(invalid);
    const fixture = TestBed.createComponent(EffectSimulatorComponent);
    fixture.componentRef.setInput('pack', pack(mechanics({ homebrewEffects: [invalid] })));
    fixture.detectChanges();

    fixture.componentInstance.simulate();
    fixture.detectChanges();

    expect(fixture.componentInstance.simulation?.status).toBe('invalid');
    expect(fixture.nativeElement.textContent).toContain('DSL inválida');
    expect(fixture.componentInstance.pack.records[0].mechanics['homebrewEffects']).toEqual([original]);
  });

  it('keeps advanced fixture controls hidden in Standard mode and reveals them in Advanced mode', () => {
    const fixture = TestBed.createComponent(EffectSimulatorComponent);
    fixture.componentRef.setInput('pack', pack(mechanics({ homebrewEffects: [effect()] })));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#simulation-level')).toBeNull();

    fixture.componentRef.setInput('advanced', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#simulation-level')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#simulation-applications')).not.toBeNull();
  });
});
