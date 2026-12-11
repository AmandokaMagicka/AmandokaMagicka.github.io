import { RecoverableResource } from '../rules/rests';
import { ClassProgression } from './character';

export type SpellSlotKind = 'standard' | 'pact';
export class SpellSlotError extends Error { constructor(message: string) { super(message); this.name = 'SpellSlotError'; } }

// SRD 5.2.1 full-caster slots, indexed by caster level (1–20).
const FULL: readonly (readonly number[])[] = [
  [2], [3], [4,2], [4,3], [4,3,2], [4,3,3], [4,3,3,1], [4,3,3,2], [4,3,3,3], [4,3,3,3,1],
  [4,3,3,3,2], [4,3,3,3,2,1], [4,3,3,3,2,1,1], [4,3,3,3,2,1,1,1], [4,3,3,3,2,1,1,1,1],
  [4,3,3,3,2,1,1,1], [4,3,3,3,2,1,1,1,1], [4,3,3,3,3,1,1,1,1],
  [4,3,3,3,3,2,1,1,1], [4,3,3,3,3,2,2,1,1],
];
const PACT: readonly { count: number; circle: number }[] = [
  {count:1,circle:1},{count:2,circle:1},{count:2,circle:2},{count:2,circle:2},{count:2,circle:3},
  {count:2,circle:3},{count:2,circle:4},{count:2,circle:4},{count:2,circle:5},{count:2,circle:5},
  {count:3,circle:5},{count:3,circle:5},{count:3,circle:5},{count:3,circle:5},{count:3,circle:5},
  {count:3,circle:5},{count:4,circle:5},{count:4,circle:5},{count:4,circle:5},{count:4,circle:5},
];
const FULL_CASTERS = new Set(['classes.bard','classes.cleric','classes.druid','classes.sorcerer','classes.wizard']);
const HALF_CASTERS = new Set(['classes.paladin','classes.ranger']);
const id = (kind: SpellSlotKind, circle: number) => `spell-slot:${kind}:${circle}`;

export function getSpellSlotResources(progression: readonly ClassProgression[], existing: readonly RecoverableResource[] = []): RecoverableResource[] {
  if (!Array.isArray(progression)) throw new SpellSlotError('Progressão de classe inválida.');
  if (progression.length === 0) return [];
  if (progression.some(cls => !Number.isInteger(cls.levels) || cls.levels < 1 || cls.levels > 20)
    || new Set(progression.map(cls => cls.classId)).size !== progression.length) throw new SpellSlotError('Progressão de classe inválida ou duplicada.');
  const conventionalCasterLevel = getMulticlassCasterLevel(progression);
  const resources: RecoverableResource[] = [];
  for (const [index, maximum] of (FULL[conventionalCasterLevel - 1] ?? []).entries()) resources.push(resource('standard', index + 1, maximum));
  for (const cls of progression) if (cls.classId === 'classes.warlock') {
    const { count, circle } = PACT[cls.levels - 1];
    resources.push(resource('pact', circle, count));
  }
  return resources.map(slot => {
    const prior = existing.find(item => item.id === slot.id);
    return prior ? { ...slot, current: Math.min(slot.maximum, prior.current) } : slot;
  });
}

/** Multiclass Spellcaster level: half-caster levels round up; third-caster levels round down. Pact Magic stays separate. */
export function getMulticlassCasterLevel(progression: readonly ClassProgression[]): number {
  // Single-class progression follows the class table; multiclass rounding is a separate rule.
  if (progression.length === 1 && HALF_CASTERS.has(progression[0].classId)) return Math.ceil(progression[0].levels / 2);
  return Math.min(20, progression.reduce((total, cls) => {
    if (FULL_CASTERS.has(cls.classId)) return total + cls.levels;
    if (HALF_CASTERS.has(cls.classId)) return total + Math.ceil(cls.levels / 2);
    if ((cls.classId === 'classes.fighter' && /eldritch[- ]knight/i.test(cls.subclassId ?? ''))
      || (cls.classId === 'classes.rogue' && /arcane[- ]trickster/i.test(cls.subclassId ?? ''))) return total + Math.floor(cls.levels / 3);
    return total;
  }, 0));
}

function resource(kind: SpellSlotKind, circle: number, maximum: number): RecoverableResource {
  const sourceId = kind === 'pact' ? 'class:classes.warlock:pact-magic' : 'spellcasting:standard-slots';
  const sourceName = kind === 'pact' ? 'Magia de Pacto' : 'Conjuração';
  return { id: id(kind, circle), name: `${kind === 'pact' ? 'Pacto' : 'Espaço'} de ${circle}º círculo`, source: { id: sourceId, name: sourceName }, maximum, current: maximum,
    recovery: { longRest: 'all', ...(kind === 'pact' ? { shortRest: 'all' as const } : {}), source: { id: sourceId, name: sourceName } } };
}

/** Spends one resource-backed slot; this operation deliberately does not execute a spell. */
export function spendSpellSlot(resources: readonly RecoverableResource[], circle: number, kind: SpellSlotKind = 'standard'): RecoverableResource[] {
  if (!Number.isInteger(circle) || circle < 1 || circle > 9) throw new SpellSlotError('Círculo de espaço inválido.');
  const resourceId = id(kind, circle);
  const slot = resources.find(item => item.id === resourceId);
  if (!slot) throw new SpellSlotError(`O personagem não possui espaço ${kind === 'pact' ? 'de Pacto' : 'convencional'} de ${circle}º círculo.`);
  if (slot.current <= 0) throw new SpellSlotError('Não há espaços disponíveis nesse círculo.');
  return resources.map(item => item.id === resourceId ? { ...item, current: item.current - 1 } : item);
}
