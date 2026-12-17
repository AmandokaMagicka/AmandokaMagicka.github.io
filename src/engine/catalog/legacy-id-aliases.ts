import { CATALOG_CATEGORIES, CatalogFile, validateCatalogReferences } from './catalog-types';
import {
  ContentPackAddress, ContentPackCategory, ContentPackReference, isContentPackId, isContentPackLocalId,
} from './content-pack-schema';
import type { CharacterRecord } from '../characters/character';

/** Reserved immutable identity for the existing SRD 5.2.1 catalog bundle. */
export const SRD_CONTENT_PACKAGE_ID = 'urn:amandoka:content-pack:cf690ac3-b043-40af-9bb6-2b29735bb465' as const;
export const SRD_RULES_VERSION = 'SRD 5.2.1' as const;

export type ContentNamespace = 'srd' | 'amandoka' | 'homebrew';

/** Only package IDs compiled into this trusted registry can claim an official namespace. */
export const BUILTIN_CONTENT_PACKAGE_NAMESPACES: Readonly<Record<string, Exclude<ContentNamespace, 'homebrew'>>> = Object.freeze({
  [SRD_CONTENT_PACKAGE_ID]: 'srd',
});

export function classifyContentNamespace(packageId: string): ContentNamespace {
  return BUILTIN_CONTENT_PACKAGE_NAMESPACES[packageId] ?? 'homebrew';
}

export type PackageIdentityIssue = {
  code: 'package-id.invalid' | 'package-id.reserved' | 'package-id.collision';
  packageId: string;
  message: string;
};

/** Pure preflight used before an eventual personal-package import or creation. */
export function inspectPersonalPackageIdentity(packageId: string, installedPackageIds: readonly string[] = []): PackageIdentityIssue | null {
  if (!isContentPackId(packageId)) {
    return { code: 'package-id.invalid', packageId, message: 'O ID deve seguir o formato URN UUID v4 do schema de pacote.' };
  }
  if (classifyContentNamespace(packageId) !== 'homebrew') {
    return { code: 'package-id.reserved', packageId, message: 'Este ID pertence a um pacote oficial reservado e não pode ser usado por conteúdo pessoal.' };
  }
  if (installedPackageIds.includes(packageId)) {
    return { code: 'package-id.collision', packageId, message: 'Já existe um pacote com este ID; a importação não pode substituí-lo.' };
  }
  return null;
}

export interface LegacyIdMapRelationship {
  legacyId: string;
  reference: ContentPackReference;
}

export interface LegacyIdMapEntry {
  legacyId: string;
  category: ContentPackCategory;
  address: ContentPackAddress;
  relationships: LegacyIdMapRelationship[];
}

export interface LegacyIdMapV1 {
  format: 'amandoka-magicka.legacy-id-map';
  schemaVersion: 1;
  namespace: 'srd';
  packageId: typeof SRD_CONTENT_PACKAGE_ID;
  rules: { systemId: 'dnd-2024'; rulesVersion: typeof SRD_RULES_VERSION };
  recordCount: number;
  relationshipCount: number;
  categoryCounts: Record<string, number>;
  entries: LegacyIdMapEntry[];
}

export type LegacyAliasTarget =
  | { kind: 'record'; address: ContentPackAddress }
  | { kind: 'alias'; legacyId: string; category?: ContentPackCategory };

export interface PersonalLegacyAliasDefinition {
  legacyId: string;
  category: ContentPackCategory;
  target: LegacyAliasTarget;
}

interface LegacyAliasEntry extends PersonalLegacyAliasDefinition {
  ownerPackageId: string;
}

export interface LegacyAliasContext {
  category?: ContentPackCategory;
  /** Exact package context can disambiguate two personal packages with the same legacy alias. */
  packageId?: string;
}

export type LegacyAliasResolutionStatus =
  | 'resolved' | 'unknown' | 'ambiguous' | 'cycle' | 'category-mismatch' | 'package-mismatch';

export type LegacyAliasResolution =
  | { status: 'resolved'; legacyId: string; target: ContentPackAddress; namespace: ContentNamespace; chain: string[] }
  | { status: Exclude<LegacyAliasResolutionStatus, 'resolved'>; legacyId: string; preservedId: string; message: string; candidates?: ContentPackAddress[]; chain?: string[] };

export class LegacyAliasRegistrationError extends Error {
  constructor(readonly code: string, message: string) { super(message); this.name = 'LegacyAliasRegistrationError'; }
}

/** Immutable index. Official aliases are read-only; personal aliases are explicit additions. */
export class LegacyIdAliasResolver {
  private constructor(
    private readonly entries: readonly LegacyAliasEntry[],
    private readonly officialLegacyIds: ReadonlySet<string>,
  ) {}

  static fromOfficialCatalogs(files: readonly CatalogFile[]): LegacyIdAliasResolver {
    validateCatalogReferences(files);
    const categories = new Set(files.map((file) => file.category));
    if (files.length !== CATALOG_CATEGORIES.length || CATALOG_CATEGORIES.some((category) => !categories.has(category))) {
      throw new LegacyAliasRegistrationError('catalog.incomplete', 'A resolução oficial exige exatamente os 15 catálogos SRD da baseline.');
    }

    const map = buildOfficialLegacyIdMap(files);
    const entries = map.entries.map((entry): LegacyAliasEntry => ({
      legacyId: entry.legacyId,
      category: entry.category,
      ownerPackageId: SRD_CONTENT_PACKAGE_ID,
      target: { kind: 'record', address: entry.address },
    }));
    return new LegacyIdAliasResolver(entries, new Set(entries.map((entry) => entry.legacyId)));
  }

  /** Adds conversion aliases for one personal package without changing this resolver or official aliases. */
  withPersonalPackageAliases(packageId: string, aliases: readonly PersonalLegacyAliasDefinition[], installedPackageIds: readonly string[] = []): LegacyIdAliasResolver {
    const identityIssue = inspectPersonalPackageIdentity(packageId, installedPackageIds);
    if (identityIssue) throw new LegacyAliasRegistrationError(identityIssue.code, identityIssue.message);

    const localKeys = new Set<string>();
    const additions = aliases.map((alias) => {
      if (!alias.legacyId.trim() || !CONTENT_CATEGORIES.has(alias.category)) {
        throw new LegacyAliasRegistrationError('alias.invalid', 'Alias pessoal exige identificador legado e categoria reconhecida.');
      }
      if (this.officialLegacyIds.has(alias.legacyId)) {
        throw new LegacyAliasRegistrationError('alias.official-collision', `O alias ${alias.legacyId} é reservado ao catálogo oficial e não pode ser apropriado por pacote pessoal.`);
      }
      const key = `${alias.category}\u0000${alias.legacyId}`;
      if (localKeys.has(key)) throw new LegacyAliasRegistrationError('alias.duplicate', `O pacote repete o alias ${alias.legacyId} na categoria ${alias.category}.`);
      localKeys.add(key);
      if (alias.target.kind === 'record' && alias.target.address.category !== alias.category) {
        throw new LegacyAliasRegistrationError('alias.category-mismatch', `O alias ${alias.legacyId} aponta para categoria incompatível.`);
      }
      if (alias.target.kind === 'record' && !isValidAddress(alias.target.address)) {
        throw new LegacyAliasRegistrationError('alias.target-invalid', `O alias ${alias.legacyId} aponta para uma identidade de pacote ou registro inválida.`);
      }
      if (alias.target.kind === 'alias' && (!alias.target.legacyId.trim()
          || alias.target.category !== undefined && !CONTENT_CATEGORIES.has(alias.target.category))) {
        throw new LegacyAliasRegistrationError('alias.redirect-invalid', `O alias ${alias.legacyId} aponta para um alias legado inválido.`);
      }
      return { ...alias, target: cloneAliasTarget(alias.target), ownerPackageId: packageId };
    });
    return new LegacyIdAliasResolver([...this.entries, ...additions], this.officialLegacyIds);
  }

  resolve(legacyId: string, context: LegacyAliasContext = {}): LegacyAliasResolution {
    const all = this.entries.filter((entry) => entry.legacyId === legacyId);
    if (!all.length) return unresolved('unknown', legacyId, 'O identificador não consta no mapa de aliases; seu valor original foi preservado.');

    const categories = [...new Set(all.map((entry) => entry.category))];
    if (context.category && !categories.includes(context.category)) {
      return unresolved('category-mismatch', legacyId, `O identificador existe nas categorias ${categories.join(', ')}, não em ${context.category}.`);
    }
    const candidates = context.category ? all.filter((entry) => entry.category === context.category) : all;
    if (!context.category && categories.length > 1) {
      const addresses = candidates.flatMap((entry) => {
        const outcome = this.resolveEntry(entry, new Set(), []);
        return outcome.status === 'resolved' ? [outcome.target] : [];
      });
      return unresolved('ambiguous', legacyId, 'O identificador ocorre em mais de uma categoria; informe a categoria de origem.', addresses);
    }

    const outcomes = candidates.map((entry) => this.resolveEntry(entry, new Set(), []));
    const cycle = outcomes.find((outcome) => outcome.status === 'cycle');
    if (cycle?.status === 'cycle') return unresolved('cycle', legacyId, 'A cadeia de aliases contém um ciclo e não foi resolvida.', undefined, cycle.chain);

    const resolved = outcomes.filter((outcome): outcome is Extract<InternalAliasResolution, { status: 'resolved' }> => outcome.status === 'resolved');
    const packageMatches = context.packageId ? resolved.filter((outcome) => outcome.target.packageId === context.packageId) : resolved;
    if (context.packageId && resolved.length && !packageMatches.length) {
      return unresolved('package-mismatch', legacyId, `O alias não aponta para o pacote solicitado ${context.packageId}.`, resolved.map((item) => item.target));
    }
    if (packageMatches.length > 1) {
      return unresolved('ambiguous', legacyId, 'Mais de um pacote define este alias; informe o pacote de destino.', packageMatches.map((item) => item.target));
    }
    if (packageMatches.length === 1) {
      const match = packageMatches[0];
      return { status: 'resolved', legacyId, target: match.target, namespace: classifyContentNamespace(match.target.packageId), chain: match.chain };
    }

    const categoryMismatch = outcomes.find((outcome) => outcome.status === 'category-mismatch');
    if (categoryMismatch?.status === 'category-mismatch') return unresolved('category-mismatch', legacyId, categoryMismatch.message);
    const ambiguous = outcomes.find((outcome) => outcome.status === 'ambiguous');
    if (ambiguous?.status === 'ambiguous') return unresolved('ambiguous', legacyId, ambiguous.message, ambiguous.candidates);
    return unresolved('unknown', legacyId, 'O destino do alias não existe; seu valor original foi preservado.');
  }

  private resolveEntry(entry: LegacyAliasEntry, visited: Set<string>, chain: string[]): InternalAliasResolution {
    const key = `${entry.ownerPackageId}\u0000${entry.category}\u0000${entry.legacyId}`;
    if (visited.has(key)) return { status: 'cycle', chain: [...chain, entry.legacyId] };
    const nextVisited = new Set(visited).add(key);
    const nextChain = [...chain, entry.legacyId];
    if (entry.target.kind === 'record') return { status: 'resolved', target: { ...entry.target.address }, chain: nextChain };

    const redirect = entry.target;
    const targetCategory = redirect.category ?? entry.category;
    const matches = this.entries.filter((candidate) => candidate.legacyId === redirect.legacyId && candidate.category === targetCategory);
    if (!matches.length) return { status: 'unknown', message: `O alias encadeado ${redirect.legacyId} não existe.` };
    if (matches.length > 1) return { status: 'ambiguous', message: `O alias encadeado ${redirect.legacyId} possui mais de um destino.` };
    return this.resolveEntry(matches[0], nextVisited, nextChain);
  }
}

type InternalAliasResolution =
  | { status: 'resolved'; target: ContentPackAddress; chain: string[] }
  | { status: 'cycle'; chain: string[] }
  | { status: 'unknown'; message: string }
  | { status: 'ambiguous'; message: string; candidates?: ContentPackAddress[] }
  | { status: 'category-mismatch'; message: string };

const CONTENT_CATEGORIES = new Set<string>([...CATALOG_CATEGORIES, 'npcs', 'conditions']);

export function buildOfficialLegacyIdMap(files: readonly CatalogFile[]): LegacyIdMapV1 {
  validateCatalogReferences(files);
  const records = files.flatMap((file) => file.records.map((record) => ({ category: file.category, record })));
  const byId = new Map(records.map(({ category, record }) => [record.id, { category, record }]));
  const categoryCounts: Record<string, number> = {};
  for (const category of CATALOG_CATEGORIES) {
    categoryCounts[category] = records.filter((item) => item.category === category).length;
  }

  const entries = records.map(({ category, record }): LegacyIdMapEntry => {
    const prefix = `${category}.`;
    if (!record.id.startsWith(prefix)) {
      throw new LegacyAliasRegistrationError('alias.legacy-id-shape', `O ID legado ${record.id} não tem o prefixo da categoria ${category}.`);
    }
    if (!isContentPackLocalId(record.id)) {
      throw new LegacyAliasRegistrationError('alias.local-id-shape', `O ID legado ${record.id} não pode ser representado como ID local de pacote.`);
    }
    // Keep the complete legacy slug: V02-02 requires record IDs unique across categories,
    // while four category pairs share the shorter suffix (halfling, orc, druid, shield).
    const recordId = record.id;
    const address: ContentPackAddress = { packageId: SRD_CONTENT_PACKAGE_ID, category, recordId, revision: 1 };
    const relationships = record.relationships.map((legacyTargetId): LegacyIdMapRelationship => {
      const target = byId.get(legacyTargetId);
      if (!target) throw new LegacyAliasRegistrationError('alias.reference-missing', `A relação ${record.id} -> ${legacyTargetId} não existe no catálogo oficial.`);
      const targetPrefix = `${target.category}.`;
      if (!legacyTargetId.startsWith(targetPrefix)) {
        throw new LegacyAliasRegistrationError('alias.reference-shape', `A referência ${legacyTargetId} não tem o prefixo da categoria ${target.category}.`);
      }
      const relation: ContentPackReference['relation'] = category === 'subclasses' && target.category === 'classes' ? 'requires' : 'related';
      return {
        legacyId: legacyTargetId,
        reference: { packageId: SRD_CONTENT_PACKAGE_ID, category: target.category,
          recordId: legacyTargetId, revision: 1, relation },
      };
    });
    return { legacyId: record.id, category, address, relationships };
  }).sort((left, right) => left.legacyId < right.legacyId ? -1 : left.legacyId > right.legacyId ? 1 : 0);

  return {
    format: 'amandoka-magicka.legacy-id-map', schemaVersion: 1, namespace: 'srd', packageId: SRD_CONTENT_PACKAGE_ID,
    rules: { systemId: 'dnd-2024', rulesVersion: SRD_RULES_VERSION },
    recordCount: entries.length, relationshipCount: entries.reduce((sum, entry) => sum + entry.relationships.length, 0),
    categoryCounts, entries,
  };
}

export interface LegacyReferenceCandidate { path: string; category: ContentPackCategory; id: string }
export interface PlannedLegacyReference extends LegacyReferenceCandidate {
  status: LegacyAliasResolutionStatus;
  target?: ContentPackAddress;
  message?: string;
}
export interface LegacyReferenceMigrationPlan {
  from: { catalogFormatVersion: 1; rulesVersion: typeof SRD_RULES_VERSION };
  to: { namespace: 'srd'; packageId: typeof SRD_CONTENT_PACKAGE_ID };
  references: PlannedLegacyReference[];
  allReferencesResolved: boolean;
}

/** Preview only: unresolved IDs remain in each plan entry, and no source data is modified. */
export function planLegacyReferenceMigration(references: readonly LegacyReferenceCandidate[], resolver: LegacyIdAliasResolver): LegacyReferenceMigrationPlan {
  const planned = references.map((reference): PlannedLegacyReference => {
    const resolution = resolver.resolve(reference.id, { category: reference.category, packageId: SRD_CONTENT_PACKAGE_ID });
    return resolution.status === 'resolved'
      ? { ...reference, status: 'resolved', target: { ...resolution.target } }
      : { ...reference, status: resolution.status, message: resolution.message };
  });
  return {
    from: { catalogFormatVersion: 1, rulesVersion: SRD_RULES_VERSION },
    to: { namespace: 'srd', packageId: SRD_CONTENT_PACKAGE_ID },
    references: planned,
    allReferencesResolved: planned.every((reference) => reference.status === 'resolved'),
  };
}

/** Extracts only typed catalog references; provenance/resource/source strings remain untouched. */
export function collectCharacterLegacyReferences(character: CharacterRecord): LegacyReferenceCandidate[] {
  const references: LegacyReferenceCandidate[] = [];
  const add = (path: string, category: ContentPackCategory, id: string | undefined) => {
    if (typeof id === 'string' && id.length) references.push({ path, category, id });
  };
  if (character.species) add('species', 'species', character.species.id);
  if (character.background) add('background', 'backgrounds', character.background.id);
  character.classProgression.forEach((entry, index) => {
    add(`classProgression[${index}].classId`, 'classes', entry.classId);
    if (entry.subclassId) add(`classProgression[${index}].subclassId`, 'subclasses', entry.subclassId);
  });
  character.feats.forEach((item, index) => add(`feats[${index}]`, item.category, item.id));
  character.languages.forEach((item, index) => add(`languages[${index}]`, item.category, item.id));
  character.inventory.forEach((item, index) => add(`inventory[${index}].item`, item.item.category, item.item.id));
  for (const [slot, item] of Object.entries(character.equipment)) if (item) add(`equipment.${slot}`, item.category, item.id);
  character.spells.forEach((item, index) => add(`spells[${index}]`, item.category, item.id));
  character.spellSelections?.forEach((item, index) => add(`spellSelections[${index}].spell`, item.spell.category, item.spell.id));
  for (const [key, item] of Object.entries(character.startingEquipment?.classItemChoices ?? {})) add(`startingEquipment.classItemChoices.${key}`, item.category, item.id);
  for (const [key, item] of Object.entries(character.startingEquipment?.backgroundItemChoices ?? {})) add(`startingEquipment.backgroundItemChoices.${key}`, item.category, item.id);
  character.proficiencyChoices?.forEach((choice, choiceIndex) => choice.selections.forEach((selection, selectionIndex) => {
    const category = CATALOG_CATEGORIES.find((candidate) => selection.target.startsWith(`${candidate}.`));
    if (category) add(`proficiencyChoices[${choiceIndex}].selections[${selectionIndex}].target`, category, selection.target);
  }));
  return references;
}

/** Reads only known catalog-bearing save fields; opaque events and scene/entity IDs are preserved. */
export function collectCampaignLegacyReferences(save: unknown): LegacyReferenceCandidate[] {
  const references: LegacyReferenceCandidate[] = [];
  if (!isObject(save)) return references;
  if (typeof save['selectedCreatureId'] === 'string') references.push({ path: 'selectedCreatureId', category: 'monsters', id: save['selectedCreatureId'] });
  const runtimeByScene = save['runtimeByScene'];
  if (!isObject(runtimeByScene)) return references;
  for (const [sceneId, runtime] of Object.entries(runtimeByScene)) {
    if (!isObject(runtime) || !isObject(runtime['actors'])) continue;
    for (const [actorId, actor] of Object.entries(runtime['actors'])) {
      if (!isObject(actor)) continue;
      const base = `runtimeByScene.${sceneId}.actors.${actorId}`;
      const inventory = actor['inventory'];
      if (Array.isArray(inventory)) inventory.forEach((item, index) => {
        if (isObject(item) && isObject(item['item']) && typeof item['item']['id'] === 'string' && typeof item['item']['category'] === 'string') {
          references.push({ path: `${base}.inventory[${index}].item`, category: item['item']['category'] as ContentPackCategory, id: item['item']['id'] });
        }
      });
      const spells = actor['spellSelections'];
      if (Array.isArray(spells)) spells.forEach((item, index) => {
        if (isObject(item) && isObject(item['spell']) && typeof item['spell']['id'] === 'string' && typeof item['spell']['category'] === 'string') {
          references.push({ path: `${base}.spellSelections[${index}].spell`, category: item['spell']['category'] as ContentPackCategory, id: item['spell']['id'] });
        }
      });
      const concentration = actor['concentration'];
      if (isObject(concentration) && typeof concentration['spellId'] === 'string') {
        references.push({ path: `${base}.concentration.spellId`, category: 'spells', id: concentration['spellId'] });
      }
    }
  }
  return references;
}

function unresolved(status: Exclude<LegacyAliasResolutionStatus, 'resolved'>, legacyId: string, message: string,
  candidates?: ContentPackAddress[], chain?: string[]): LegacyAliasResolution {
  return { status, legacyId, preservedId: legacyId, message, ...(candidates ? { candidates } : {}), ...(chain ? { chain } : {}) };
}
function cloneAliasTarget(target: LegacyAliasTarget): LegacyAliasTarget {
  return target.kind === 'record' ? { kind: 'record', address: { ...target.address } } : { ...target };
}
function isValidAddress(address: ContentPackAddress): boolean {
  return isContentPackId(address.packageId) && CONTENT_CATEGORIES.has(address.category)
    && isContentPackLocalId(address.recordId) && Number.isInteger(address.revision) && address.revision >= 1 && address.revision <= 1_000_000;
}
function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

