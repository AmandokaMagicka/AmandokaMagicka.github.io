import { ContentPack, ContentPackRecord, ContentPackReference } from '../../../engine/catalog/content-pack-schema';
import { SRD_CONTENT_PACKAGE_ID } from '../../../engine/catalog/legacy-id-aliases';
import { collectContentPackReferences } from '../../../engine/catalog/content-pack-validation';

export class RecordImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RecordImportError';
  }
}

export interface RecordReferenceIssue { path: string; message: string; }

/** Performs exact target checks for selector choices and imports, including the immutable SRD projection. */
export function inspectRecordReferences(pack: ContentPack, availablePackages: readonly ContentPack[]): RecordReferenceIssue[] {
  const byIdentity = new Map(availablePackages.map((candidate) => [`${candidate.id}@${candidate.version}`, candidate]));
  const issues: RecordReferenceIssue[] = [];
  for (const occurrence of collectContentPackReferences(pack)) {
    const reference = occurrence.reference;
    let targetPack: ContentPack | undefined;
    if (reference.packageId === pack.id) targetPack = pack;
    else {
      const dependency = pack.dependencies.find((item) => item.packageId === reference.packageId);
      if (!dependency) {
        issues.push({ path: occurrence.path, message: `A referência ${reference.category}/${reference.recordId} não declara o pacote ${reference.packageId} como dependência.` });
        continue;
      }
      targetPack = byIdentity.get(`${dependency.packageId}@${dependency.version}`);
    }
    if (!targetPack) {
      issues.push({ path: occurrence.path, message: `O pacote da referência ${reference.packageId} não está disponível na versão declarada.` });
      continue;
    }
    const target = targetPack.records.find((record) => record.id === reference.recordId);
    if (!target) {
      issues.push({ path: occurrence.path, message: `O registro ${reference.recordId} não existe no pacote ${reference.packageId}.` });
    } else if (target.category !== reference.category) {
      issues.push({ path: occurrence.path, message: `O registro ${reference.recordId} pertence à categoria ${target.category}, não ${reference.category}.` });
    } else if (target.revision !== reference.revision) {
      issues.push({ path: occurrence.path, message: `A referência exige a revisão ${reference.revision} de ${reference.recordId}, mas a disponível é ${target.revision}.` });
    }
  }
  return issues;
}

/** Merges an exported package's records into a draft while keeping the draft identity. */
export function mergeImportedPackRecords(target: ContentPack, incoming: ContentPack): ContentPack {
  if (incoming.id === SRD_CONTENT_PACKAGE_ID) {
    throw new RecordImportError('O pacote oficial SRD não pode ser copiado para uma biblioteca pessoal.');
  }
  if (!incoming.records.length) throw new RecordImportError('O pacote escolhido não contém registros para importar.');
  if (target.records.length + incoming.records.length > 5_000) {
    throw new RecordImportError('A importação excederia o limite de 5.000 registros deste pacote.');
  }

  const existingIds = new Set(target.records.map((record) => record.id));
  const duplicate = incoming.records.find((record) => existingIds.has(record.id));
  if (duplicate) {
    throw new RecordImportError(`O identificador “${duplicate.id}” já existe neste pacote. Nenhum registro foi importado.`);
  }

  const dependencies = new Map(target.dependencies.map((dependency) => [dependency.packageId, dependency.version]));
  for (const dependency of incoming.dependencies) {
    if (dependency.packageId === target.id) {
      throw new RecordImportError('O pacote importado declara uma dependência para o próprio pacote de destino.');
    }
    const existingVersion = dependencies.get(dependency.packageId);
    if (existingVersion && existingVersion !== dependency.version) {
      throw new RecordImportError(`Há duas versões incompatíveis da dependência ${dependency.packageId}. Resolva a versão antes de importar.`);
    }
    dependencies.set(dependency.packageId, dependency.version);
  }

  const records = incoming.records.map((record) => rewriteRecordPackageReferences(record, incoming.id, target.id));
  return {
    ...target,
    dependencies: [...dependencies].map(([packageId, version]) => ({ packageId, version })),
    records: [...target.records, ...records],
  };
}

function rewriteRecordPackageReferences(record: ContentPackRecord, fromPackageId: string, toPackageId: string): ContentPackRecord {
  const rewrite = (reference: ContentPackReference): ContentPackReference => reference.packageId === fromPackageId
    ? { ...reference, packageId: toPackageId }
    : { ...reference };
  const effect = (value: ContentPackRecord['effects'][number]): ContentPackRecord['effects'][number] => {
    const item = { ...value } as unknown as Record<string, unknown>;
    for (const field of ['reference', 'skill']) {
      const reference = item[field];
      if (isReference(reference)) item[field] = rewrite(reference);
    }
    for (const field of ['options', 'grants']) {
      const references = item[field];
      if (Array.isArray(references)) item[field] = references.map((reference) => isReference(reference) ? rewrite(reference) : reference);
    }
    return item as unknown as ContentPackRecord['effects'][number];
  };

  return {
    ...record,
    mechanics: cloneJsonObject(record.mechanics),
    ...(record.source ? { source: { ...record.source } } : {}),
    ...(record.derivedFrom ? { derivedFrom: rewrite(record.derivedFrom) } : {}),
    references: record.references.map(rewrite),
    effects: record.effects.map(effect),
  };
}

function isReference(value: unknown): value is ContentPackReference {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && typeof (value as Record<string, unknown>)['packageId'] === 'string'
    && typeof (value as Record<string, unknown>)['recordId'] === 'string'
    && typeof (value as Record<string, unknown>)['category'] === 'string'
    && typeof (value as Record<string, unknown>)['revision'] === 'number'
    && typeof (value as Record<string, unknown>)['relation'] === 'string';
}

function cloneJsonObject(value: ContentPackRecord['mechanics']): ContentPackRecord['mechanics'] {
  return JSON.parse(JSON.stringify(value)) as ContentPackRecord['mechanics'];
}
