import {
  CATALOG_CATEGORIES, CatalogCategory, CatalogFile, CatalogManifest, CatalogRecord,
  validateCatalogFile, validateCatalogManifest, validateCatalogReferences,
} from './catalog-types';
import {
  ContentPack, ContentPackAddress, ContentPackRecord, SafeJsonObject,
  validateContentPackStructure,
} from './content-pack-schema';
import {
  LegacyAliasResolution, LegacyIdAliasResolver, buildOfficialLegacyIdMap,
  SRD_CONTENT_PACKAGE_ID, SRD_RULES_VERSION,
} from './legacy-id-aliases';

export const SRD_CONTENT_PACKAGE_VERSION = '1.0.0' as const;
export const SRD_CONTENT_PACKAGE_NAME = 'D&D — SRD 5.2.1' as const;

/**
 * Trusted application metadata for the native SRD release. The package JSON metadata is
 * descriptive; namespace and edit/derivation permissions are controlled by this registry.
 */
export const SRD_CONTENT_PACKAGE_DESCRIPTOR = Object.freeze({
  packageId: SRD_CONTENT_PACKAGE_ID,
  version: SRD_CONTENT_PACKAGE_VERSION,
  name: SRD_CONTENT_PACKAGE_NAME,
  origin: 'srd' as const,
  availability: 'native' as const,
  defaultActive: true,
  editable: false,
  derivationAllowed: true,
  rulesSystemId: 'dnd-2024' as const,
  rulesVersion: SRD_RULES_VERSION,
  engineApiVersion: 1,
});

const SRD_SOURCE_URL = 'https://www.dndbeyond.com/srd';
const SRD_LICENSE_URL = 'https://creativecommons.org/licenses/by/4.0/legalcode';
const SRD_ATTRIBUTION = 'This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.';

export interface SrdCatalogRecordView {
  address: ContentPackAddress;
  packageRecord: ContentPackRecord;
  legacyRecord: Readonly<CatalogRecord>;
}

/**
 * A read-only bridge over existing legacy catalogs and their deterministic package projection.
 * The catalogs remain the source of truth; this class never writes to them or to browser storage.
 */
export class SrdCatalogAdapter {
  readonly contentPack: ContentPack;
  private readonly aliases: LegacyIdAliasResolver;
  private readonly recordsByAddress = new Map<string, ContentPackRecord>();
  private readonly legacyRecordsByAddress = new Map<string, Readonly<CatalogRecord>>();

  constructor(manifestValue: CatalogManifest, catalogs: ReadonlyMap<CatalogCategory, CatalogFile>) {
    const manifest = validateCatalogManifest(manifestValue);
    const files = getCompleteCatalogFiles(manifest, catalogs);
    this.contentPack = createSrdContentPack(manifest, catalogs);
    this.aliases = LegacyIdAliasResolver.fromOfficialCatalogs(files);

    for (const record of this.contentPack.records) {
      const address = addressFor(record);
      this.recordsByAddress.set(addressKey(address), record);
    }
    for (const file of files) for (const record of file.records) {
      const address: ContentPackAddress = {
        packageId: SRD_CONTENT_PACKAGE_ID, category: file.category, recordId: record.id, revision: 1,
      };
      this.legacyRecordsByAddress.set(addressKey(address), freezeDeep(cloneJson(record)) as Readonly<CatalogRecord>);
    }
  }

  resolveLegacyId(legacyId: string, category?: CatalogCategory): LegacyAliasResolution {
    return this.aliases.resolve(legacyId, { category, packageId: SRD_CONTENT_PACKAGE_ID });
  }

  /** The immutable official alias index used by package resolution. */
  get legacyIdResolver(): LegacyIdAliasResolver { return this.aliases; }

  getRecord(address: ContentPackAddress): ContentPackRecord | undefined {
    if (address.packageId !== SRD_CONTENT_PACKAGE_ID) return undefined;
    return this.recordsByAddress.get(addressKey(address));
  }

  getLegacyRecord(address: ContentPackAddress): Readonly<CatalogRecord> | undefined {
    if (address.packageId !== SRD_CONTENT_PACKAGE_ID) return undefined;
    return this.legacyRecordsByAddress.get(addressKey(address));
  }

  getByLegacyId(legacyId: string, category?: CatalogCategory): SrdCatalogRecordView | undefined {
    const resolution = this.resolveLegacyId(legacyId, category);
    if (resolution.status !== 'resolved') return undefined;
    const packageRecord = this.getRecord(resolution.target);
    const legacyRecord = this.getLegacyRecord(resolution.target);
    return packageRecord && legacyRecord
      ? { address: { ...resolution.target }, packageRecord, legacyRecord }
      : undefined;
  }

  getRecords(category: CatalogCategory): readonly ContentPackRecord[] {
    return this.contentPack.records.filter((record) => record.category === category);
  }
}

/** Creates the official package from the existing validated files, without a checked-in data copy. */
export function createSrdContentPack(
  manifestValue: CatalogManifest,
  catalogs: ReadonlyMap<CatalogCategory, CatalogFile>,
): ContentPack {
  const manifest = validateCatalogManifest(manifestValue);
  const files = getCompleteCatalogFiles(manifest, catalogs);
  const officialMap = buildOfficialLegacyIdMap(files);
  const mapByLegacyId = new Map(officialMap.entries.map((entry) => [entry.legacyId, entry]));

  const records: ContentPack['records'] = files.flatMap((file) => file.records
    .slice()
    .sort((left, right) => compareText(left.id, right.id))
    .map((legacyRecord): ContentPackRecord => {
      const mapEntry = mapByLegacyId.get(legacyRecord.id);
      if (!mapEntry || mapEntry.category !== file.category) {
        throw new Error(`Não foi possível qualificar o registro SRD ${file.category}/${legacyRecord.id}.`);
      }
      return {
        id: legacyRecord.id,
        revision: 1,
        category: file.category,
        name: legacyRecord.name,
        mechanics: cloneJson(legacyRecord.mechanics) as SafeJsonObject,
        source: cloneJson(legacyRecord.source) as ContentPackRecord['source'],
        references: mapEntry.relationships.map((item) => cloneJson(item.reference) as ContentPackRecord['references'][number]),
        behavior: 'descriptive',
        effects: [],
      };
    }));

  const pack: ContentPack = {
    format: 'amandoka-magicka.content-pack',
    schemaVersion: 1,
    kind: 'content',
    id: SRD_CONTENT_PACKAGE_ID,
    version: SRD_CONTENT_PACKAGE_VERSION,
    name: SRD_CONTENT_PACKAGE_NAME,
    description: 'Pacote nativo somente para leitura dos catálogos estruturados do SRD 5.2.1. Os catálogos em public/data continuam sendo a fonte de verdade.',
    authors: ['Wizards of the Coast LLC'],
    rulesCompatibility: {
      systemId: 'dnd-2024',
      rulesVersion: SRD_RULES_VERSION,
      engineApi: { minimum: 1, maximumExclusive: 2 },
    },
    dependencies: [],
    license: { spdxId: 'CC-BY-4.0', url: SRD_LICENSE_URL, attribution: SRD_ATTRIBUTION },
    metadata: {
      origin: 'srd',
      availability: 'native',
      defaultActive: true,
      editable: false,
      derivationAllowed: true,
      sourceVersion: 'SRD 5.2.1',
      officialSourceUrl: SRD_SOURCE_URL,
      structuredSource: 'Open5e API v2, document key srd-2024',
      catalogFormatVersion: 1,
    },
    records,
  };

  return freezeDeep(validateContentPackStructure(pack));
}

function getCompleteCatalogFiles(
  manifest: CatalogManifest,
  catalogs: ReadonlyMap<CatalogCategory, CatalogFile>,
): CatalogFile[] {
  if (manifest.sourceVersion !== SRD_RULES_VERSION) {
    throw new Error(`O adaptador SRD espera ${SRD_RULES_VERSION}; recebeu ${manifest.sourceVersion}.`);
  }
  if (catalogs.size !== CATALOG_CATEGORIES.length) {
    throw new Error(`O adaptador SRD exige os 15 catálogos oficiais; recebeu ${catalogs.size}.`);
  }
  const files = CATALOG_CATEGORIES.map((category) => {
    const entry = manifest.catalogs[category];
    const file = catalogs.get(category);
    if (!entry || !file) throw new Error(`Catálogo SRD ausente: ${category}.`);
    const validated = validateCatalogFile(file, category);
    if (validated.records.length !== entry.count) throw new Error(`Quantidade declarada divergente no catálogo ${category}.`);
    return validated;
  });
  validateCatalogReferences(files);
  return files;
}

function addressFor(record: ContentPackRecord): ContentPackAddress {
  return { packageId: SRD_CONTENT_PACKAGE_ID, category: record.category, recordId: record.id, revision: record.revision };
}

function addressKey(address: ContentPackAddress): string {
  return `${address.packageId}\u0000${address.category}\u0000${address.recordId}\u0000${address.revision}`;
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function cloneJson<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item) => cloneJson(item)) as T;
  if (typeof value !== 'object' || value === null) return value;
  const source = value as Record<string, unknown>;
  const target: Record<string, unknown> = {};
  for (const key of Object.keys(source).sort(compareText)) target[key] = cloneJson(source[key]);
  return target as T;
}

function freezeDeep<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach((child) => freezeDeep(child));
  }
  return value;
}
