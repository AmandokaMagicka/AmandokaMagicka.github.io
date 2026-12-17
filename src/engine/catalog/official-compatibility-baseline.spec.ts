import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ADVENTURE_EXECUTABLE_SPELLS } from '../adventure/magic';
import { buildSupportedCreature, isSupportedCreatureId } from '../adventure/combat-participants';
import { ADVENTURE_CAMPAIGN_SAVE_SCHEMA_VERSION, campaignIdForCharacter } from '../adventure/campaign-save';
import { CONDITION_EFFECT_CONTRACTS } from '../rules/conditions';
import { CLASS_HIT_DICE, DAMAGE_TYPES } from '../rules/hit-points-armor';
import { SKILL_ABILITIES } from '../rules/proficiencies';
import { LEVEL_XP_THRESHOLDS } from '../characters/progression';
import { createCharacterDraft } from '../characters/character';
import { CHARACTER_EXPORT_FORMAT, CHARACTER_EXPORT_VERSION, exportCharacterJson, readCharacterExport } from '../characters/character-transfer';
import { toEngineClassReference, toEngineSkillReference } from './catalog-adapters';
import {
  CATALOG_CATEGORIES, CATALOG_FORMAT_VERSION, CatalogCategory, CatalogFile, CatalogManifest,
  validateCatalogFile, validateCatalogManifest, validateCatalogReferences,
} from './catalog-types';

const OFFICIAL_CATALOG_BASELINE: Record<CatalogCategory, { path: string; count: number; sha256: string }> = {
  species: { path: 'character/species.json', count: 9, sha256: 'fc3ea69d239f54d4c7083a3ed5c52db8ff9b73a5a081feb88a72c2a98d1fdbd4' },
  classes: { path: 'character/classes.json', count: 12, sha256: '607a6fc5bc2693c2aa64c0dba2829bf4ca066513be279ceb6aa125fb2409b545' },
  subclasses: { path: 'character/subclasses.json', count: 12, sha256: 'a2e5cb4a900c8f583f0f4f05989bb4d82b8cff82b572a2ad950f250a3fe9cf8b' },
  backgrounds: { path: 'character/backgrounds.json', count: 4, sha256: '035177500ba18dd891e4d938f8f822942ac40b032e27f2f8d60dcf65891cf530' },
  feats: { path: 'character/feats.json', count: 17, sha256: '573ad74e97c91e6a6ffd362c083c2323d61bebe1101f82c08b1c31364c354ec7' },
  skills: { path: 'rules/skills.json', count: 18, sha256: '8c99130ac42ea6a80daa589d5f99e065d6a297d352c3ffe0c2f487414360662e' },
  languages: { path: 'rules/languages.json', count: 19, sha256: '5d3a23da1c0eddb108ad5a34949e2dd71fe566e0d08f37f12357a17ba61fffc1' },
  weapons: { path: 'equipment/weapons.json', count: 38, sha256: 'b6c4e1348dfcc9aa0b5489f4c27feb6d1654d7e548b2f7ce8a626b6f83794b83' },
  armor: { path: 'equipment/armor.json', count: 12, sha256: 'eb9a006b8d8e73c2f100960d1eb4371dd9f5d6568d9d1f052bd83036029e91f7' },
  shields: { path: 'equipment/shields.json', count: 1, sha256: '54003c01bb4df035a6ef05e884b9d7524fefc29fafb9cdfaa5c02bb4c311106b' },
  tools: { path: 'equipment/tools.json', count: 39, sha256: 'a54896603e1e4d9cbcba3a31a27ff70738a0c8f961b15ed8ba8c0dc5a57ac365' },
  equipment: { path: 'equipment/equipment.json', count: 104, sha256: '9abc21e15d331eed1deeb88fdefc5e54b2bca434586b153b9e7d5d93d5cd44fa' },
  spells: { path: 'spells/spells.json', count: 339, sha256: 'f2c20021a7dd741beaa66fa1d044b6af0d57e931f396064dbc1f686e4233b71f' },
  monsters: { path: 'monsters/monsters.json', count: 235, sha256: 'c88938039902c830f8abcb04f99d534f6a34f811d173627ad173aa09974a4972' },
  'damage-types': { path: 'rules/damage-types.json', count: 13, sha256: '2d689955f3ead7f31912156ce42db0197edbe8af99c8253f2e8caa5ec44c806c' },
};

const EXPECTED_SKILL_ABILITIES = {
  acrobatics: 'dexterity', animalHandling: 'wisdom', arcana: 'intelligence', athletics: 'strength',
  deception: 'charisma', history: 'intelligence', insight: 'wisdom', intimidation: 'charisma',
  investigation: 'intelligence', medicine: 'wisdom', nature: 'intelligence', perception: 'wisdom',
  performance: 'charisma', persuasion: 'charisma', religion: 'intelligence', sleightOfHand: 'dexterity',
  stealth: 'dexterity', survival: 'wisdom',
} as const;

const EXPECTED_CLASS_HIT_DICE = {
  barbarian: 12, bard: 8, cleric: 8, druid: 8, fighter: 10, monk: 8,
  paladin: 10, ranger: 10, rogue: 8, sorcerer: 6, warlock: 8, wizard: 6,
} as const;

const EXPECTED_CONDITIONS = [
  'blinded', 'charmed', 'deafened', 'exhaustion', 'frightened', 'grappled', 'incapacitated', 'invisible',
  'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious',
];

const EXPECTED_DAMAGE_TYPES = [
  'acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic',
  'radiant', 'slashing', 'thunder',
] as const;

const EXPECTED_EXECUTABLE_SPELLS = [
  'spells.fire-bolt', 'spells.sacred-flame', 'spells.cure-wounds', 'spells.healing-word', 'spells.hunters-mark',
] as const;

const EXPECTED_EXECUTABLE_CREATURES = ['monsters.goblin-minion', 'monsters.skeleton', 'monsters.zombie'];

const EXPECTED_XP_THRESHOLDS = [
  0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000,
  85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000,
];

function loadOfficialCatalogs(): { manifest: CatalogManifest; files: CatalogFile[] } {
  const root = join(process.cwd(), 'public', 'data');
  const manifest = validateCatalogManifest(JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8')));
  const files = CATALOG_CATEGORIES.map((category) => {
    const entry = manifest.catalogs[category];
    if (!entry) throw new Error(`Missing official catalog in manifest: ${category}`);
    return validateCatalogFile(JSON.parse(readFileSync(join(root, entry.path), 'utf8')), category);
  });
  return { manifest, files };
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (typeof value !== 'object' || value === null) return value;
  const entries = Object.entries(value as Record<string, unknown>)
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0);
  return Object.fromEntries(entries.map(([key, child]) => [key, canonicalize(child)]));
}

async function catalogFingerprint(records: CatalogFile['records']): Promise<string> {
  const canonicalRecords = [...records]
    .sort((left, right) => left.id < right.id ? -1 : left.id > right.id ? 1 : 0)
    .map(canonicalize);
  const input = new TextEncoder().encode(JSON.stringify(canonicalRecords));
  const digest = await globalThis.crypto.subtle.digest('SHA-256', input);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function recordsFor(files: readonly CatalogFile[], category: CatalogCategory) {
  return files.find((file) => file.category === category)?.records ?? [];
}

describe('V02-01 official compatibility baseline', () => {
  it('freezes the SRD 5.2.1 manifest contract, catalog counts, record IDs and source data', async () => {
    const { manifest, files } = loadOfficialCatalogs();
    expect(manifest.formatVersion).toBe(CATALOG_FORMAT_VERSION);
    expect(manifest.sourceVersion).toBe('SRD 5.2.1');
    expect(Object.keys(manifest.catalogs).sort()).toEqual([...CATALOG_CATEGORIES].sort());
    validateCatalogReferences(files);

    let totalRecords = 0;
    for (const category of CATALOG_CATEGORIES) {
      const expected = OFFICIAL_CATALOG_BASELINE[category];
      const entry = manifest.catalogs[category];
      const records = recordsFor(files, category);
      expect(entry).toEqual({ path: expected.path, count: expected.count });
      expect(records).toHaveLength(expected.count);
      expect(await catalogFingerprint(records)).toBe(expected.sha256);
      totalRecords += records.length;
    }
    expect(totalRecords).toBe(872);
    expect(files.flatMap((file) => file.records).every((record) => record.execution === 'pending')).toBe(true);
  });

  it('keeps catalog-backed skills and classes mapped to their current D&D engine contracts', () => {
    const { files } = loadOfficialCatalogs();
    const skillMap = Object.fromEntries(recordsFor(files, 'skills').map((record) => {
      const skill = toEngineSkillReference(record);
      return [skill.id, skill.ability];
    }));
    expect(SKILL_ABILITIES).toEqual(EXPECTED_SKILL_ABILITIES);
    expect(skillMap).toEqual(EXPECTED_SKILL_ABILITIES);

    const classHitDice = Object.fromEntries(recordsFor(files, 'classes').map((record) => {
      const cls = toEngineClassReference(record);
      return [cls.id, cls.hitDie];
    }));
    expect(CLASS_HIT_DICE).toEqual(EXPECTED_CLASS_HIT_DICE);
    expect(classHitDice).toEqual(EXPECTED_CLASS_HIT_DICE);
  });

  it('keeps the executable rule boundaries explicit and tied to real catalog records', () => {
    const { files } = loadOfficialCatalogs();
    const spells = recordsFor(files, 'spells');
    const spellIds = new Set(spells.map((record) => record.id));
    expect(ADVENTURE_EXECUTABLE_SPELLS).toEqual(EXPECTED_EXECUTABLE_SPELLS);
    expect(ADVENTURE_EXECUTABLE_SPELLS.every((id) => spellIds.has(id))).toBe(true);

    const monsters = recordsFor(files, 'monsters');
    const executableCreatures = monsters.filter((record) => isSupportedCreatureId(record.id)).map((record) => record.id).sort();
    expect(executableCreatures).toEqual(EXPECTED_EXECUTABLE_CREATURES);
    for (const record of monsters.filter((item) => isSupportedCreatureId(item.id))) {
      expect(() => buildSupportedCreature(record, `baseline:${record.id}`)).not.toThrow();
    }

    const conditionIds = [...new Set(CONDITION_EFFECT_CONTRACTS.map((contract) => contract.condition))].sort();
    expect(conditionIds).toEqual(EXPECTED_CONDITIONS);
    expect(DAMAGE_TYPES).toEqual(EXPECTED_DAMAGE_TYPES);
    expect(LEVEL_XP_THRESHOLDS).toEqual(EXPECTED_XP_THRESHOLDS);
  });

  it('keeps the standard character and campaign on their legacy v1 formats without a Homebrew pin', () => {
    const { manifest } = loadOfficialCatalogs();
    const timestamp = '2026-12-14T00:00:00.000Z';
    const character = createCharacterDraft('compatibility-baseline', 'Baseline', timestamp, manifest);
    const exported = JSON.parse(exportCharacterJson(character, timestamp)) as Record<string, unknown>;

    expect(character.catalogSnapshot).toEqual({ formatVersion: 1, sourceVersion: 'SRD 5.2.1' });
    expect(character).not.toHaveProperty('contentSet');
    expect(exported).toMatchObject({ format: CHARACTER_EXPORT_FORMAT, formatVersion: CHARACTER_EXPORT_VERSION,
      character: { catalogSnapshot: { formatVersion: 1, sourceVersion: 'SRD 5.2.1' } } });
    expect(readCharacterExport(exported)).toEqual(character);
    expect(ADVENTURE_CAMPAIGN_SAVE_SCHEMA_VERSION).toBe(1);
    expect(campaignIdForCharacter('compatibility-baseline')).toBe('campaign:compatibility-baseline:hollow-bell');
  });
});
