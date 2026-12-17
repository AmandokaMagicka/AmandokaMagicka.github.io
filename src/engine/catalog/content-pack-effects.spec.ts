import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CONTENT_PACK_EFFECT_DSL_LIMITS, contentPackEffectDslJsonSchema, effectRequiresInjectedRandomSource,
  evaluateEffectPreconditions, validateContentPackEffectDsl,
} from './content-pack-effects';

const FIXTURE_ROOT = join(process.cwd(), 'src', 'engine', 'catalog', 'fixtures', 'effects');
const readFixture = (group: 'valid' | 'invalid' | 'malicious', name: string): unknown =>
  JSON.parse(readFileSync(join(FIXTURE_ROOT, group, `${name}.json`), 'utf8')) as unknown;
const diagnosticCodes = (value: unknown): string[] => validateContentPackEffectDsl(value).diagnostics.map((entry) => entry.code);

describe('V04-03 declarative effect DSL', () => {
  it('accepts versioned declarations using only the V0.2 operation vocabulary', () => {
    for (const name of ['passive-modifier', 'conditional-damage']) {
      const result = validateContentPackEffectDsl(readFixture('valid', name));
      expect(result.valid, name).toBe(true);
      expect(result.diagnostics, name).toEqual([]);
    }
  });

  it('rejects unsupported triggers, cross-field mismatches, and complexity overflow with Portuguese diagnostics', () => {
    const cases: Array<[string, string, string]> = [
      ['invalid', 'unsupported-trigger', 'trigger.unsupported'],
      ['invalid', 'target-mismatch', 'target.mismatch'],
      ['invalid', 'complexity-limit', 'limit.operations'],
      ['malicious', 'arbitrary-code', 'json.executable-key'],
      ['malicious', 'external-and-loop', 'json.executable-key'],
    ];
    for (const [group, name, expected] of cases) {
      const result = validateContentPackEffectDsl(readFixture(group as 'invalid' | 'malicious', name));
      expect(result.valid, name).toBe(false);
      expect(result.diagnostics.map((entry) => entry.code), name).toContain(expected);
      expect(result.diagnostics.every((entry) => /[áéíóúãõç]/i.test(entry.message)), name).toBe(true);
    }
  });

  it('generates a closed JSON Schema and keeps the V0.2 operation contract as its single source', () => {
    const schema = contentPackEffectDslJsonSchema();
    expect(schema['$schema']).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(schema['$id']).toBe('urn:amandoka-magicka:schema:effect-dsl:1');
    expect(schema['additionalProperties']).toBe(false);
    const properties = schema['properties'] as Record<string, unknown>;
    const operations = properties['operations'] as { items: { oneOf: unknown[] } };
    expect(operations.items.oneOf).toHaveLength(12);
    expect(properties['trigger']).toEqual({ type: 'string', enum: ['passive', 'd20-test', 'attack', 'damage', 'short-rest', 'long-rest', 'turn-start', 'turn-end', 'condition-applied'] });
    expect(CONTENT_PACK_EFFECT_DSL_LIMITS.operations).toBe(8);
  });

  it('evaluates finite preconditions deterministically without changing the supplied snapshot', () => {
    const effect = readFixture('valid', 'conditional-damage') as Record<string, unknown>;
    effect['preconditions'] = [
      { kind: 'level-at-least', target: 'self', value: 2 },
      { kind: 'has-condition', target: 'attacked-creature', conditionId: 'frightened' },
      { kind: 'resource-at-least', target: 'self', resourceId: 'ember-charge', value: 1 },
    ];
    const snapshot = { self: { level: 3, resources: { 'ember-charge': 1 } }, attackedCreature: { conditions: ['frightened'] } };
    const before = JSON.stringify(snapshot);
    const first = evaluateEffectPreconditions(effect, snapshot);
    const second = evaluateEffectPreconditions(effect, snapshot);
    expect(first).toEqual({ matched: true, diagnostics: [] });
    expect(second).toEqual(first);
    expect(JSON.stringify(snapshot)).toBe(before);

    const unmet = evaluateEffectPreconditions(effect, { ...snapshot, self: { level: 1, resources: { 'ember-charge': 0 } } });
    expect(unmet.matched).toBe(false);
    expect(unmet.diagnostics.map((entry) => entry.code)).toContain('precondition.not-met');
    expect(evaluateEffectPreconditions(effect, { self: { level: 2, abilities: { charisma: 99 } } }).diagnostics.map((entry) => entry.code)).toContain('context.ability-score');
  });

  it('requires injected randomness only for operations that roll and never rolls during validation', () => {
    const deterministic = validateContentPackEffectDsl(readFixture('valid', 'passive-modifier'));
    const random = validateContentPackEffectDsl(readFixture('valid', 'conditional-damage'));
    expect(deterministic.effect && effectRequiresInjectedRandomSource(deterministic.effect)).toBe(false);
    expect(random.effect && effectRequiresInjectedRandomSource(random.effect)).toBe(true);
    expect(deterministic.diagnostics).toEqual([]);
    expect(random.diagnostics).toEqual([]);
  });

  it('fails closed on accessors, executable values, cycles, proxy traps, and overdeep payloads', () => {
    const accessor = JSON.parse(JSON.stringify(readFixture('valid', 'passive-modifier'))) as Record<string, unknown>;
    Object.defineProperty(accessor, 'code', { enumerable: true, get: () => 'alert(1)' });
    expect(diagnosticCodes(accessor)).toContain('json.accessor');

    const cycle: Record<string, unknown> = { ...readFixture('valid', 'passive-modifier') as object };
    cycle['self'] = cycle;
    expect(diagnosticCodes(cycle)).toContain('json.cycle');
    expect(diagnosticCodes({ ...cycle, self: null, execute: () => 1 })).toContain('json.not-data');

    const hostileProxy = new Proxy({}, { ownKeys: () => { throw new Error('trap'); } });
    expect(() => validateContentPackEffectDsl(hostileProxy)).not.toThrow();
    expect(diagnosticCodes(hostileProxy)).toContain('json.unreadable');

    let nested: unknown = 0;
    for (let index = 0; index < CONTENT_PACK_EFFECT_DSL_LIMITS.depth + 3; index += 1) nested = { nested };
    expect(diagnosticCodes(nested)).toContain('limit.depth');

    const oversized = { ...readFixture('valid', 'passive-modifier') as Record<string, unknown> };
    for (let index = 0; index < 5; index += 1) oversized[`padding${index}`] = 'x'.repeat(4_000);
    expect(diagnosticCodes(oversized)).toContain('limit.bytes');

    const tooManyNodes = { ...readFixture('valid', 'passive-modifier') as Record<string, unknown>, padding: Array.from({ length: 256 }, () => [1, 2]) };
    expect(diagnosticCodes(tooManyNodes)).toContain('limit.nodes');
  });

  it('runs seeded fuzz mutations with bounded, repeatable diagnostics', () => {
    let seed = 0x4a17c3;
    const next = (): number => { seed = (seed * 1_664_525 + 1_013_904_223) >>> 0; return seed; };
    const fields = ['format', 'schemaVersion', 'id', 'trigger', 'target', 'preconditions', 'operations', 'duration', 'cost', 'stacking', 'script', 'constructor'];
    const atoms: unknown[] = [null, true, -1, Number.NaN, 'eval', 'javascript:', [], {}, () => undefined, Symbol('fuzz')];
    for (let index = 0; index < 400; index += 1) {
      const candidate = { ...readFixture('valid', index % 2 ? 'passive-modifier' : 'conditional-damage') as Record<string, unknown> };
      const field = fields[next() % fields.length];
      candidate[field] = atoms[next() % atoms.length];
      if (index % 7 === 0) candidate['operations'] = Array.from({ length: next() % 18 }, () => ({ op: 'modifier', target: 'test-roll', amount: 1 }));
      const first = validateContentPackEffectDsl(candidate);
      const second = validateContentPackEffectDsl(candidate);
      expect(first).toEqual(second);
      expect(first.diagnostics.length).toBeLessThanOrEqual(CONTENT_PACK_EFFECT_DSL_LIMITS.nodes);
      expect(first.diagnostics.every((entry) => typeof entry.message === 'string' && entry.message.length < 500)).toBe(true);
    }
  });
});
