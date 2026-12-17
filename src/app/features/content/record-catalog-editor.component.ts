import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  CONTENT_PACK_CATEGORIES, ContentPack, ContentPackCategory, ContentPackRecord, ContentPackReference,
  SafeJsonObject, SafeJsonValue,
} from '../../../engine/catalog/content-pack-schema';
import { collectContentPackReferences } from '../../../engine/catalog/content-pack-validation';
import { RecordJsonNodeComponent } from './record-json-node.component';

type Relation = ContentPackReference['relation'];
interface RecordReferenceDraft {
  packageChoice: string;
  category: ContentPackCategory;
  recordId: string;
  revision: number;
  relation: Relation;
  search: string;
}
interface RecordDraft {
  id: string;
  revision: number;
  category: ContentPackCategory;
  name: string;
  description: string;
  mechanics: SafeJsonObject;
  sourceDocumentId: string;
  sourceReference: string;
  sourceSection: string;
  sourcePage: string;
  derivedFrom: RecordReferenceDraft | null;
  references: RecordReferenceDraft[];
  effects: ContentPackRecord['effects'];
  original?: ContentPackRecord;
}
interface ReferencePackageChoice {
  key: string;
  packageId: string;
  version: string;
  name: string;
  pack?: ContentPack;
}

const CATEGORY_NAMES: Record<ContentPackCategory, string> = {
  species: 'Espécies', classes: 'Classes', subclasses: 'Subclasses', backgrounds: 'Antecedentes',
  feats: 'Talentos', skills: 'Perícias', languages: 'Idiomas', weapons: 'Armas', armor: 'Armaduras',
  shields: 'Escudos', tools: 'Ferramentas', equipment: 'Equipamentos', spells: 'Magias', monsters: 'Monstros',
  'damage-types': 'Tipos de dano', npcs: 'NPCs', conditions: 'Condições',
};

@Component({
  selector: 'app-record-catalog-editor',
  standalone: true,
  imports: [FormsModule, RecordJsonNodeComponent],
  templateUrl: './record-catalog-editor.component.html',
  styleUrl: './record-catalog-editor.component.css',
})
export class RecordCatalogEditorComponent {
  @Input({ required: true }) pack!: ContentPack;
  @Input() referencePacks: readonly ContentPack[] = [];
  @Input() advanced = false;
  @Output() readonly recordsChange = new EventEmitter<ContentPackRecord[]>();
  @Output() readonly importPackage = new EventEmitter<ContentPack>();

  readonly categories = CONTENT_PACK_CATEGORIES;
  readonly relations: readonly { value: Relation; label: string }[] = [
    { value: 'requires', label: 'Necessária' }, { value: 'grants', label: 'Concede' }, { value: 'related', label: 'Relacionada' },
  ];
  search = '';
  categoryFilter: ContentPackCategory | 'all' = 'all';
  draft: RecordDraft | null = null;
  pendingDeleteId = '';
  message = '';
  error = '';
  importing = false;

  get visibleRecords(): readonly ContentPackRecord[] {
    const query = this.search.trim().toLocaleLowerCase('pt-BR');
    return this.pack.records.filter((record) => (this.categoryFilter === 'all' || record.category === this.categoryFilter)
      && (!query || (record.name + ' ' + record.id + ' ' + record.description).toLocaleLowerCase('pt-BR').includes(query)))
      .slice().sort((left, right) => left.category.localeCompare(right.category)
        || left.name.localeCompare(right.name, 'pt-BR') || left.id.localeCompare(right.id));
  }

  get referencePackageChoices(): ReferencePackageChoice[] {
    const packages: ContentPack[] = [this.pack, ...this.referencePacks];
    const choices = new Map<string, ReferencePackageChoice>();
    for (const candidate of packages) {
      if (candidate.id !== this.pack.id && !this.pack.dependencies.some((dependency) =>
        dependency.packageId === candidate.id && dependency.version === candidate.version)) continue;
      const key = packageChoiceKey(candidate.id, candidate.version);
      choices.set(key, { key, packageId: candidate.id, version: candidate.version, name: candidate.name, pack: candidate });
    }
    for (const reference of this.allDraftReferences()) {
      if (choices.has(reference.packageChoice)) continue;
      const parsed = parsePackageChoice(reference.packageChoice);
      if (!parsed.packageId) continue;
      choices.set(reference.packageChoice, {
        key: reference.packageChoice, packageId: parsed.packageId, version: parsed.version,
        name: 'Pacote indisponível · ' + parsed.packageId,
      });
    }
    return [...choices.values()].sort((left, right) => left.packageId === this.pack.id ? -1
      : right.packageId === this.pack.id ? 1 : left.name.localeCompare(right.name, 'pt-BR') || left.version.localeCompare(right.version));
  }

  get generatedId(): string {
    if (!this.draft) return '';
    if (this.draft.original) return this.draft.original.id;
    return this.advanced ? this.draft.id.trim() : slug(this.draft.name);
  }
  get recordCountLabel(): string { return this.pack.records.length + (this.pack.records.length === 1 ? ' registro' : ' registros'); }

  categoryName(category: ContentPackCategory): string { return CATEGORY_NAMES[category]; }

  objectFieldCount(value: SafeJsonObject): string {
    const count = Object.keys(value).length;
    return count + (count === 1 ? ' campo' : ' campos');
  }

  hasReferenceTarget(reference: RecordReferenceDraft): boolean {
    const choice = this.referencePackageChoices.find((item) => item.key === reference.packageChoice);
    return !!choice?.pack?.records.some((record) => record.id === reference.recordId
      && record.category === reference.category && record.revision === reference.revision);
  }

  clearRecordMessage(): void { this.message = ''; this.error = ''; }

  setDraftText(field: 'id' | 'name' | 'description' | 'sourceDocumentId' | 'sourceReference' | 'sourceSection' | 'sourcePage', value: string): void {
    if (this.draft) this.draft = { ...this.draft, [field]: value };
  }

  setDraftPage(value: number | null): void { this.setDraftText('sourcePage', value === null ? '' : String(value)); }

  setDraftCategory(category: ContentPackCategory): void {
    if (this.draft && !this.draft.original) this.draft = { ...this.draft, category };
  }

  setMechanics(value: SafeJsonValue): void {
    if (!this.draft || !value || Array.isArray(value) || typeof value !== 'object') return;
    this.draft = { ...this.draft, mechanics: value as SafeJsonObject };
    this.clearRecordMessage();
  }

  createRecord(): void {
    this.clearFeedback();
    this.pendingDeleteId = '';
    this.draft = {
      id: '', revision: 1, category: 'species', name: '', description: '', mechanics: {},
      sourceDocumentId: '', sourceReference: '', sourceSection: '', sourcePage: '',
      derivedFrom: null, references: [], effects: [],
    };
  }

  editRecord(record: ContentPackRecord): void {
    this.clearFeedback();
    this.pendingDeleteId = '';
    this.draft = {
      id: record.id, revision: record.revision, category: record.category, name: record.name,
      description: record.description ?? '', mechanics: clone(record.mechanics),
      sourceDocumentId: record.source?.documentId ?? '', sourceReference: record.source?.reference ?? '',
      sourceSection: record.source?.section ?? '', sourcePage: record.source?.page === undefined ? '' : String(record.source.page),
      derivedFrom: record.derivedFrom ? toDraftReference(record.derivedFrom, this.pack) : null,
      references: record.references.map((reference) => toDraftReference(reference, this.pack)),
      effects: clone(record.effects), original: clone(record),
    };
  }

  cancelRecord(): void { this.draft = null; this.clearFeedback(); }

  addReference(): void {
    if (!this.draft) return;
    const row = emptyReference(this.pack, this.draft.category);
    this.draft = { ...this.draft, references: [...this.draft.references, row] };
  }

  removeReference(index: number): void {
    if (!this.draft) return;
    this.draft = { ...this.draft, references: this.draft.references.filter((_item, rowIndex) => rowIndex !== index) };
  }

  addDerivation(): void {
    if (!this.draft || this.draft.derivedFrom) return;
    this.draft = { ...this.draft, derivedFrom: emptyReference(this.pack, this.draft.category) };
  }

  removeDerivation(): void {
    if (this.draft) this.draft = { ...this.draft, derivedFrom: null };
  }

  setReferencePackage(reference: RecordReferenceDraft, key: string): void {
    const choice = this.referencePackageChoices.find((item) => item.key === key);
    const availableCategory = choice?.pack?.records.some((record) => record.category === reference.category)
      ? reference.category : choice?.pack?.records[0]?.category ?? reference.category;
    Object.assign(reference, { packageChoice: key, category: availableCategory, recordId: '', revision: 1, search: '' });
  }

  setReferenceCategory(reference: RecordReferenceDraft, category: ContentPackCategory): void {
    Object.assign(reference, { category, recordId: '', revision: 1, search: '' });
  }

  setReferenceRecord(reference: RecordReferenceDraft, value: string): void {
    const option = this.referenceRecordChoices(reference).find((item) => recordChoiceKey(item) === value);
    Object.assign(reference, { recordId: option?.id ?? '', revision: option?.revision ?? 1 });
  }

  referenceRecordChoices(reference: RecordReferenceDraft): readonly ContentPackRecord[] {
    const choice = this.referencePackageChoices.find((item) => item.key === reference.packageChoice);
    const query = reference.search.trim().toLocaleLowerCase('pt-BR');
    return (choice?.pack?.records ?? []).filter((record) => record.category === reference.category
      && (!query || (record.name + ' ' + record.id).toLocaleLowerCase('pt-BR').includes(query)))
      .slice(0, 100);
  }

  referenceCategories(reference: RecordReferenceDraft): ContentPackCategory[] {
    const choice = this.referencePackageChoices.find((item) => item.key === reference.packageChoice);
    const categories = [...new Set((choice?.pack?.records ?? []).map((record) => record.category))];
    if (reference.category && !categories.includes(reference.category)) categories.unshift(reference.category);
    return categories;
  }

  recordChoice(record: ContentPackRecord): string { return recordChoiceKey(record); }

  trackRecord(_index: number, record: ContentPackRecord): string { return record.id; }

  beginDelete(record: ContentPackRecord): void {
    this.clearFeedback();
    this.draft = null;
    this.pendingDeleteId = record.id;
  }

  cancelDelete(): void { this.pendingDeleteId = ''; }

  confirmDelete(record: ContentPackRecord): void {
    const inbound = this.referencesTo(record);
    if (inbound.length) {
      this.error = `“${record.name}” ainda é referenciado por ${inbound.length} registro(s). Remova ou ajuste essas referências antes de excluir.`;
      return;
    }
    this.recordsChange.emit(this.pack.records.filter((item) => item.id !== record.id));
    this.pendingDeleteId = '';
    this.message = `“${record.name}” foi removido do rascunho. Salve o pacote para criar a nova versão.`;
    this.error = '';
  }

  referencesTo(record: ContentPackRecord): readonly string[] {
    return collectContentPackReferences(this.pack).filter((item) => item.reference.packageId === this.pack.id
      && item.reference.recordId === record.id).map((item) => item.path);
  }

  saveRecord(): void {
    if (!this.draft) return;
    this.clearFeedback();
    const problem = this.validateDraft(this.draft);
    if (problem) { this.error = problem; return; }
    const record = this.toRecord(this.draft);
    const existingIndex = this.pack.records.findIndex((item) => item.id === record.id);
    let saved = record;
    if (this.draft.original) {
      const before = clone(this.draft.original) as Record<string, unknown>;
      const next = clone(record) as Record<string, unknown>;
      delete before['revision'];
      delete next['revision'];
      if (JSON.stringify(before) === JSON.stringify(next)) {
        this.message = 'Nenhuma alteração foi feita neste registro.';
        this.draft = null;
        return;
      }
      if (this.draft.original.revision >= 1_000_000) { this.error = 'O registro atingiu a revisão máxima permitida.'; return; }
      saved = { ...record, revision: this.draft.original.revision + 1 };
    } else if (existingIndex >= 0 || this.pack.records.some((item) => item.id === record.id)) {
      this.error = 'Este identificador já pertence a outro registro do pacote.';
      return;
    }

    let nextRecords = this.draft.original
      ? this.pack.records.map((item) => item.id === record.id ? saved : item)
      : [...this.pack.records, saved];
    try {
      nextRecords = updateInternalReferencePins(nextRecords, this.pack.id, this.draft.original?.id, this.draft.original?.revision, saved);
    } catch {
      this.error = 'Uma referência dependente atingiu a revisão máxima. Nenhum registro foi atualizado.';
      return;
    }
    this.recordsChange.emit(nextRecords);
    this.message = this.draft.original
      ? `“${saved.name}” foi atualizado para a revisão ${saved.revision}.` : `“${saved.name}” foi adicionado ao rascunho.`;
    this.draft = null;
  }

  async handleImportFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.clearFeedback();
    if (file.size > 3_145_728) { this.error = 'O arquivo excede o limite de 3 MiB.'; return; }
    this.importing = true;
    try {
      const value: unknown = JSON.parse(await file.text());
      const { validateContentPackStructure } = await import('../../../engine/catalog/content-pack-schema');
      const pack = validateContentPackStructure(value);
      this.importPackage.emit(pack);
    } catch (reason) {
      this.error = reason instanceof Error ? `Não foi possível importar o pacote: ${reason.message}` : 'O arquivo não contém um pacote v1 válido.';
    } finally { this.importing = false; }
  }

  private validateDraft(draft: RecordDraft): string {
    const id = draft.original ? draft.original.id : this.advanced ? draft.id.trim() : this.generatedId;
    if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(id)) return 'O identificador deve ter de 1 a 64 caracteres: letras minúsculas, números, ponto, hífen ou sublinhado.';
    if (!draft.name.trim()) return 'Informe o nome do registro.';
    if (this.pack.records.some((record) => record.id === id && record.id !== draft.original?.id)) return 'Este identificador já pertence a outro registro do pacote.';
    if (Boolean(draft.sourceDocumentId.trim()) !== Boolean(draft.sourceReference.trim())) return 'Preencha documento e referência da proveniência ou deixe ambos vazios.';
    if (draft.sourcePage && (!Number.isInteger(Number(draft.sourcePage)) || Number(draft.sourcePage) < 1 || Number(draft.sourcePage) > 100_000)) return 'A página da proveniência deve ser um número inteiro entre 1 e 100.000.';
    for (const reference of [...draft.references, ...(draft.derivedFrom ? [draft.derivedFrom] : [])]) {
      if (!reference.recordId) return 'Escolha um registro existente em cada relação ou remova a relação incompleta.';
      const packChoice = this.referencePackageChoices.find((item) => item.key === reference.packageChoice);
      const target = packChoice?.pack?.records.find((record) => record.id === reference.recordId);
      if (!target || target.category !== reference.category || target.revision !== reference.revision) {
        return `A referência ${reference.category}/${reference.recordId} não resolve para uma revisão disponível.`;
      }
      if (target.id === id && packChoice?.packageId === this.pack.id && reference.relation === 'requires') {
        return 'Um registro não pode exigir a si mesmo.';
      }
    }
    return '';
  }

  private toRecord(draft: RecordDraft): ContentPackRecord {
    const id = draft.original ? draft.original.id : this.advanced ? draft.id.trim() : this.generatedId;
    const references = draft.references.map(fromDraftReference);
    const source = draft.sourceDocumentId.trim() && draft.sourceReference.trim() ? {
      documentId: draft.sourceDocumentId.trim(), reference: draft.sourceReference.trim(),
      ...(draft.sourceSection.trim() ? { section: draft.sourceSection.trim() } : {}),
      ...(draft.sourcePage ? { page: Number(draft.sourcePage) } : {}),
    } : undefined;
    return {
      id, revision: draft.original?.revision ?? 1, category: draft.category, name: draft.name.trim(),
      ...(draft.description.trim() ? { description: draft.description.trim() } : {}),
      mechanics: clone(draft.mechanics), ...(source ? { source } : {}),
      ...(draft.derivedFrom ? { derivedFrom: fromDraftReference(draft.derivedFrom) } : {}),
      references, behavior: draft.original?.behavior ?? 'descriptive', effects: clone(draft.effects),
    } as ContentPackRecord;
  }

  private allDraftReferences(): RecordReferenceDraft[] {
    return this.draft ? [...this.draft.references, ...(this.draft.derivedFrom ? [this.draft.derivedFrom] : [])] : [];
  }

  private clearFeedback(): void { this.message = ''; this.error = ''; }
}

function toDraftReference(reference: ContentPackReference, pack: ContentPack): RecordReferenceDraft {
  const version = reference.packageId === pack.id ? pack.version
    : pack.dependencies.find((dependency) => dependency.packageId === reference.packageId)?.version ?? '';
  return {
    packageChoice: packageChoiceKey(reference.packageId, version), category: reference.category,
    recordId: reference.recordId, revision: reference.revision, relation: reference.relation, search: '',
  };
}

function fromDraftReference(reference: RecordReferenceDraft): ContentPackReference {
  const packageId = parsePackageChoice(reference.packageChoice).packageId;
  return { packageId, category: reference.category, recordId: reference.recordId, revision: reference.revision, relation: reference.relation };
}

function emptyReference(pack: ContentPack, category: ContentPackCategory): RecordReferenceDraft {
  return { packageChoice: packageChoiceKey(pack.id, pack.version), category, recordId: '', revision: 1, relation: 'related', search: '' };
}

function packageChoiceKey(packageId: string, version: string): string { return `${packageId}@${version}`; }

function parsePackageChoice(value: string): { packageId: string; version: string } {
  const separator = value.lastIndexOf('@');
  return separator < 0 ? { packageId: value, version: '' }
    : { packageId: value.slice(0, separator), version: value.slice(separator + 1) };
}

function recordChoiceKey(record: ContentPackRecord): string { return `${record.id}@${record.revision}`; }

function updateInternalReferencePins(
  records: ContentPackRecord[], packageId: string, changedId: string | undefined, oldRevision: number | undefined,
  saved: ContentPackRecord,
): ContentPackRecord[] {
  if (!changedId || oldRevision === undefined || oldRevision === saved.revision) return records;
  const revised = new Set([changedId]);
  const revisionChanges = new Map([[changedId, { previous: oldRevision, next: saved.revision }]]);
  let next = records;
  let discoveredRevisionChange = true;
  while (discoveredRevisionChange) {
    discoveredRevisionChange = false;
    next = next.map((record) => {
      const replaced = replaceInternalReferences(record, packageId, revisionChanges);
      if (!replaced.changed) return record;
      if (revised.has(record.id)) return replaced.record;
      if (record.revision >= 1_000_000) throw new Error('record.revision-limit');
      const updated = { ...replaced.record, revision: record.revision + 1 };
      revised.add(record.id);
      revisionChanges.set(record.id, { previous: record.revision, next: updated.revision });
      discoveredRevisionChange = true;
      return updated;
    });
  }
  return next;
}

function replaceInternalReferences(
  record: ContentPackRecord, packageId: string, revisions: ReadonlyMap<string, { previous: number; next: number }>,
): { record: ContentPackRecord; changed: boolean } {
  let changed = false;
  const update = (reference: ContentPackReference): ContentPackReference => {
    const target = revisions.get(reference.recordId);
    if (reference.packageId !== packageId || !target || reference.revision !== target.previous) return reference;
    changed = true;
    return { ...reference, revision: target.next };
  };
  const references = record.references.map(update);
  const derivedFrom = record.derivedFrom ? update(record.derivedFrom) : undefined;
  const effects = record.effects.map((effect) => {
    const item = { ...effect } as unknown as Record<string, unknown>;
    for (const field of ['reference', 'skill']) if (isReference(item[field])) item[field] = update(item[field] as ContentPackReference);
    for (const field of ['options', 'grants']) if (Array.isArray(item[field])) {
      item[field] = (item[field] as unknown[]).map((reference) => isReference(reference) ? update(reference) : reference);
    }
    return item as unknown as ContentPackRecord['effects'][number];
  });
  if (!changed) return { record, changed: false };
  return {
    record: { ...record, references, ...(derivedFrom ? { derivedFrom } : {}), effects },
    changed: true,
  };
}

function isReference(value: unknown): value is ContentPackReference {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && typeof (value as Record<string, unknown>)['packageId'] === 'string'
    && typeof (value as Record<string, unknown>)['recordId'] === 'string'
    && typeof (value as Record<string, unknown>)['revision'] === 'number';
}

function slug(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('en-US')
    .replace(/[^a-z0-9._-]+/g, '-').replace(/^[^a-z0-9]+|[^a-z0-9._-]+$/g, '').slice(0, 64) || 'novo-registro';
}

function clone<T>(value: T): T { return JSON.parse(JSON.stringify(value)) as T; }
