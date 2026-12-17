import { ChangeDetectorRef, Component, ElementRef, OnInit, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ContentPack, SafeJsonObject } from '../../../engine/catalog/content-pack-schema';
import { ContentPackDiagnostic } from '../../../engine/catalog/content-pack-validation';
import { ContentPackIdentity } from '../../../engine/catalog/content-pack-resolver';
import { CatalogDataService } from '../../core/services/catalog-data.service';
import {
  ContentPackLibrarySnapshot, EditableContentPack, LocalContentPackService, ManagedContentPack, ManagedContentPackValidation,
  nextPatchVersion,
} from '../../core/content/local-content-pack.service';
import { LocalAccountService } from '../../core/profile/local-account.service';
import { ArcanoIconComponent } from '../../shared/components/arcano-icon/arcano-icon';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header';
import { RecordCatalogEditorComponent } from './record-catalog-editor.component';
import { EffectEditorComponent, HomebrewEffectPackDiagnostic, inspectHomebrewEffects } from './effect-editor.component';
import { inspectRecordReferences, mergeImportedPackRecords } from '../../core/content/record-catalog.service';

interface MetadataEntry { key: string; value: string; }
interface ProvenanceFields { documentId: string; reference: string; section: string; page: number | null; }
interface PackageChoice { packageId: string; version?: string; name: string; }

@Component({
  selector: 'app-content-pack-library-page',
  standalone: true,
  imports: [FormsModule, PageHeaderComponent, ArcanoIconComponent, RecordCatalogEditorComponent, EffectEditorComponent],
  templateUrl: './content-pack-library-page.html',
  styleUrl: './content-pack-library-page.css',
})
export class ContentPackLibraryPage implements OnInit {
  readonly accounts = inject(LocalAccountService);
  private readonly service = inject(LocalContentPackService);
  private readonly catalogs = inject(CatalogDataService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  @ViewChild('nameField') private nameField?: ElementRef<HTMLInputElement>;

  library: ContentPackLibrarySnapshot = this.service.load();
  officialPack: ContentPack | null = null;
  editor: EditableContentPack | null = null;
  baseIdentity: ContentPackIdentity | null = null;
  editorSourceName = '';
  editorMode: 'create' | 'edit' | 'duplicate' = 'create';
  authorsText = '';
  licenseSpdxId = '';
  licenseUrl = '';
  licenseAttribution = '';
  provenance: ProvenanceFields = { documentId: '', reference: '', section: '', page: null };
  metadataEntries: MetadataEntry[] = [];
  dependencyEntries: ContentPackIdentity[] = [];
  conflictEntries: Array<{ packageId: string; reason: string }> = [];
  private baseMetadataStringKeys: string[] = [];
  metadataOpaqueCount = 0;
  advancedCompatibility = { systemId: 'dnd-2024', rulesVersion: 'SRD 5.2.1', minimum: 1, maximumExclusive: 2 };
  filter: 'all' | 'active' | 'archived' = 'all';
  search = '';
  validation: ManagedContentPackValidation | null = null;
  effectDiagnostics: HomebrewEffectPackDiagnostic[] = [];
  message = '';
  error = '';
  saving = false;
  validating = false;
  dirty = false;
  confirmDiscard = false;
  modeLabel = 'Padrão';

  async ngOnInit(): Promise<void> {
    this.modeLabel = this.accounts.experienceMode === 'advanced' ? 'Avançado' : 'Padrão';
    try {
      this.officialPack = (await this.catalogs.loadSrdAdapter()).contentPack;
    } catch {
      this.error = 'O pacote oficial SRD não pôde ser carregado. A biblioteca pessoal continua preservada.';
    }
  }

  get filteredPackages(): readonly ManagedContentPack[] {
    const query = this.search.trim().toLocaleLowerCase('pt-BR');
    return this.library.packages
      .filter((entry) => this.filter === 'all' || (this.filter === 'archived') === entry.archived)
      .filter((entry) => !query || (entry.pack.name + ' ' + entry.pack.description + ' ' + entry.pack.authors.join(' '))
        .toLocaleLowerCase('pt-BR').includes(query))
      .sort((left, right) => left.pack.name.localeCompare(right.pack.name, 'pt-BR')
        || right.pack.version.localeCompare(left.pack.version, 'en', { numeric: true }));
  }

  get archivedCount(): number { return this.library.packages.filter((entry) => entry.archived).length; }
  get activeCount(): number { return this.library.packages.filter((entry) => !entry.archived).length; }
  get formDiagnostics(): readonly ContentPackDiagnostic[] { return this.validation?.diagnostics ?? []; }
  get recordEditorPack(): EditableContentPack {
    const projected = clonePack(this.editor!);
    projected.records = projected.records.map((record) => {
      const mechanics = { ...record.mechanics };
      delete mechanics['homebrewEffects'];
      return { ...record, mechanics };
    });
    return projected;
  }
  get isAdvanced(): boolean { return this.accounts.experienceMode === 'advanced'; }
  get referencePacks(): readonly ContentPack[] {
    const available = [
      ...(this.officialPack ? [this.officialPack] : []),
      ...this.library.packages.map((entry) => entry.pack),
    ];
    const seen = new Set<string>();
    return available.filter((pack) => {
      const key = pack.id + '@' + pack.version;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  get dependencyOptions(): PackageChoice[] {
    const choices: PackageChoice[] = this.officialPack
      ? [{ packageId: this.officialPack.id, version: this.officialPack.version, name: this.officialPack.name }]
      : [];
    for (const entry of this.library.packages) {
      if (entry.pack.id !== this.editor?.id) choices.push({
        packageId: entry.pack.id, version: entry.pack.version,
        name: entry.pack.name + (entry.archived ? ' · arquivado' : ''),
      });
    }
    for (const selected of this.dependencyEntries) {
      if (selected.packageId && !choices.some((item) => item.packageId === selected.packageId && item.version === selected.version)) {
        choices.push({ ...selected, name: 'Indisponível · release preservada' });
      }
    }
    return choices;
  }
  get conflictOptions(): PackageChoice[] {
    const seen = new Set<string>();
    const choices = [...this.dependencyOptions];
    for (const selected of this.conflictEntries) {
      if (selected.packageId && !choices.some((item) => item.packageId === selected.packageId)) {
        choices.push({ packageId: selected.packageId, name: 'Indisponível · referência preservada' });
      }
    }
    return choices.filter((choice) => {
      if (seen.has(choice.packageId)) return false;
      seen.add(choice.packageId);
      return true;
    });
  }

  createPackage(): void {
    this.clearFeedback();
    this.editorMode = 'create';
    this.baseIdentity = null;
    this.editorSourceName = '';
    this.loadEditor(this.service.createDraft(this.accounts.activeNickname ?? ''), true);
  }

  editPackage(entry: ManagedContentPack, focusName = false): void {
    this.clearFeedback();
    this.editorMode = 'edit';
    this.baseIdentity = { packageId: entry.pack.id, version: entry.pack.version };
    this.editorSourceName = entry.pack.name + ' · ' + entry.pack.version;
    const next = clonePack(entry.pack);
    next.version = nextPatchVersion(entry.pack.version);
    this.loadEditor(next, true);
    if (focusName) setTimeout(() => this.nameField?.nativeElement.focus(), 0);
  }

  duplicatePackage(entry: ManagedContentPack): void {
    this.clearFeedback();
    this.editorMode = 'duplicate';
    this.baseIdentity = null;
    this.editorSourceName = entry.pack.name + ' · ' + entry.pack.version;
    this.loadEditor(this.service.duplicateDraft(entry.pack, this.accounts.activeNickname ?? undefined), true);
    this.message = 'Cópia criada como rascunho com uma identidade nova. A versão original continua intacta.';
  }

  addMetadataEntry(): void {
    this.metadataEntries = [...this.metadataEntries, { key: '', value: '' }];
    this.onFormChange();
  }

  removeMetadataEntry(index: number): void {
    this.metadataEntries = this.metadataEntries.filter((_entry, itemIndex) => itemIndex !== index);
    this.onFormChange();
  }

  addDependency(): void {
    this.dependencyEntries = [...this.dependencyEntries, { packageId: '', version: '' }];
    this.onFormChange();
  }

  setDependency(index: number, identityKey: string): void {
    const choice = this.dependencyOptions.find((item) => this.packageIdentity(item) === identityKey);
    if (!choice?.version) {
      this.dependencyEntries = this.dependencyEntries.filter((_item, itemIndex) => itemIndex !== index);
    } else {
      const updated = [...this.dependencyEntries];
      updated[index] = { packageId: choice.packageId, version: choice.version };
      this.dependencyEntries = updated;
    }
    this.onFormChange();
  }

  removeDependency(index: number): void {
    this.dependencyEntries = this.dependencyEntries.filter((_item, itemIndex) => itemIndex !== index);
    this.onFormChange();
  }

  addConflict(): void {
    this.conflictEntries = [...this.conflictEntries, { packageId: '', reason: '' }];
    this.onFormChange();
  }

  setConflict(index: number, packageId: string): void {
    const updated = [...this.conflictEntries];
    updated[index] = { ...updated[index], packageId };
    this.conflictEntries = updated;
    this.onFormChange();
  }

  removeConflict(index: number): void {
    this.conflictEntries = this.conflictEntries.filter((_item, itemIndex) => itemIndex !== index);
    this.onFormChange();
  }

  packageIdentity(choice: { packageId: string; version?: string }): string {
    return choice.version ? choice.packageId + '@' + choice.version : '';
  }
  conflictReason(index: number, value: string): void {
    const updated = [...this.conflictEntries];
    updated[index] = { ...updated[index], reason: value };
    this.conflictEntries = updated;
    this.onFormChange();
  }

  onFormChange(): void {
    this.dirty = true;
    this.confirmDiscard = false;
    this.validation = null;
    this.changeDetector.detectChanges();
  }

  setPackageName(value: string): void { this.updatePackageField('name', value); }
  setPackageVersion(value: string): void { this.updatePackageField('version', value); }
  setPackageDescription(value: string): void { this.updatePackageField('description', value); }
  setPackageKind(value: ContentPack['kind']): void { this.updatePackageField('kind', value); }

  private updatePackageField(field: 'name' | 'version' | 'description' | 'kind', value: string): void {
    if (!this.editor) return;
    this.editor = { ...this.editor, [field]: value };
    this.onFormChange();
  }

  onRecordsChange(records: EditableContentPack['records']): void {
    if (!this.editor) return;
    const previous = new Map(this.editor.records.map((record) => [record.id, record]));
    const preserved = records.map((record) => {
      const mechanics = { ...record.mechanics };
      const prior = previous.get(record.id);
      if (prior && Object.prototype.hasOwnProperty.call(prior.mechanics, 'homebrewEffects')) {
        mechanics['homebrewEffects'] = JSON.parse(JSON.stringify(prior.mechanics['homebrewEffects'])) as SafeJsonObject[string];
      }
      return { ...record, mechanics };
    });
    this.setEditorRecords(preserved);
  }

  onEffectRecordsChange(records: EditableContentPack['records']): void {
    this.setEditorRecords(records);
  }

  private setEditorRecords(records: EditableContentPack['records']): void {
    if (!this.editor) return;
    this.editor = { ...this.editor, records };
    this.effectDiagnostics = inspectHomebrewEffects(this.editor);
    this.onFormChange();
  }

  async importRecordPackage(incoming: ContentPack): Promise<void> {
    if (!this.editor || this.saving) return;
    this.clearFeedback();
    try {
      const merged = mergeImportedPackRecords(this.composeDraft() ?? this.editor, incoming);
      const validation = await this.service.validate(merged);
      const broken = referenceBlockers(validation);
      const brokenTargets = inspectRecordReferences(merged, this.referencePacks);
      this.validation = validation;
      if (brokenTargets.length || broken.length || validation.report.referenceStatus === 'unresolved') {
        this.error = brokenTargets.length || broken.length
          ? uniqueMessages([...brokenTargets.map((item) => item.message), ...broken.map((item) => item.message + ' ' + item.remedy)]).join(' ')
          : 'A importação contém referências que não resolvem para pacotes, categorias e revisões disponíveis. Nenhum registro foi importado.';
        return;
      }
      if (!validation.report.structurallyValid) {
        this.error = validation.diagnostics.map((item) => item.message + ' ' + item.remedy).join(' ')
          || 'O pacote resultante ultrapassa os limites do schema v1. Nenhum registro foi importado.';
        return;
      }
      this.editor = clonePack(merged);
      this.dependencyEntries = merged.dependencies.map(({ packageId, version }) => ({ packageId, version }));
      this.dirty = true;
      this.confirmDiscard = false;
      this.validation = validation;
      this.message = `${incoming.records.length} registro(s) importado(s) de “${incoming.name}”. Os campos e relações foram preservados; revise e salve para criar uma nova versão.`;
      this.changeDetector.detectChanges();
    } catch (reason) {
      this.error = reason instanceof Error ? reason.message : 'A importação foi recusada. Nenhum registro foi alterado.';
    }
  }

  async validatePackage(): Promise<void> {
    const pack = this.composeDraft();
    if (!pack) return;
    this.error = '';
    this.effectDiagnostics = inspectHomebrewEffects(pack);
    if (this.effectDiagnostics.length) {
      this.error = 'Há efeitos DSL inválidos. Corrija os diagnósticos no editor de efeitos antes de validar o pacote.';
      return;
    }
    this.validating = true;
    try { this.validation = await this.service.validate(pack); }
    catch { this.error = 'Não foi possível concluir a validação. O rascunho continua aberto.'; }
    finally {
      this.validating = false;
      this.changeDetector.detectChanges();
    }
  }

  async savePackage(): Promise<void> {
    const pack = this.composeDraft();
    if (!pack || this.saving || !this.dirty) return;
    this.effectDiagnostics = inspectHomebrewEffects(pack);
    if (this.effectDiagnostics.length) {
      this.error = 'O pacote não foi salvo. Corrija os efeitos DSL indicados no editor de efeitos.';
      return;
    }
    this.saving = true;
    this.error = '';
    this.message = '';
    try {
      const preflight = await this.service.validate(pack);
      this.validation = preflight;
      const broken = referenceBlockers(preflight);
      const brokenTargets = inspectRecordReferences(pack, this.referencePacks);
      if (brokenTargets.length || broken.length || preflight.report.referenceStatus === 'unresolved') {
        this.error = brokenTargets.length || broken.length
          ? uniqueMessages([...brokenTargets.map((item) => item.message), ...broken.map((item) => item.message + ' ' + item.remedy)]).join(' ')
          : 'Uma ou mais referências não resolvem para o pacote, categoria e revisão indicados. Corrija as referências antes de salvar.';
        return;
      }
      const result = await this.service.saveRelease(pack, this.baseIdentity ?? undefined);
      this.library = result.snapshot;
      if (result.validation) this.validation = result.validation;
      if (result.status === 'rejected') {
        this.error = result.diagnostics.map((item) => item.message + ' ' + item.remedy).join(' ');
        return;
      }
      this.validation = await this.service.validate(pack);
      this.editor = clonePack(pack);
      this.baseIdentity = { packageId: pack.id, version: pack.version };
      this.editorSourceName = pack.name + ' · ' + pack.version;
      this.editorMode = 'edit';
      this.dirty = false;
      this.confirmDiscard = false;
      this.message = 'Pacote salvo como ' + pack.version + '. A versão anterior, quando existente, foi preservada.';
    } catch {
      this.error = 'Não foi possível salvar. A biblioteca anterior foi preservada.';
    } finally {
      this.saving = false;
      this.changeDetector.detectChanges();
    }
  }

  closeEditor(): void {
    if (this.dirty) {
      this.confirmDiscard = true;
      return;
    }
    this.resetEditor();
  }

  discardAndClose(): void {
    this.confirmDiscard = false;
    this.resetEditor();
  }

  async archivePackage(entry: ManagedContentPack): Promise<void> {
    this.clearFeedback();
    const result = await this.service.archive({ packageId: entry.pack.id, version: entry.pack.version }, !entry.archived);
    this.library = result.snapshot;
    if (result.status === 'applied') {
      this.message = entry.archived
        ? 'Versão restaurada. Seus dados e referências foram mantidos.'
        : 'Versão arquivada. Seus dados e referências foram mantidos.';
    } else this.error = result.diagnostics.map((item) => item.message + ' ' + item.remedy).join(' ');
    this.changeDetector.detectChanges();
  }

  async recoverLibrary(): Promise<void> {
    this.clearFeedback();
    const result = await this.service.recoverToEmptyLibrary();
    this.library = result.snapshot;
    if (result.status === 'applied') this.message = result.diagnostics[0]?.message ?? 'Biblioteca recuperada.';
    else this.error = result.diagnostics.map((item) => item.message + ' ' + item.remedy).join(' ');
    this.changeDetector.detectChanges();
  }

  exportPackage(pack: ContentPack): void {
    this.clearFeedback();
    this.effectDiagnostics = inspectHomebrewEffects(pack);
    if (this.effectDiagnostics.length) {
      this.error = 'O pacote não foi exportado. Corrija os efeitos DSL indicados no editor de efeitos.';
      return;
    }
    try {
      const json = this.service.exportJson(pack);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = slug(pack.name) + '.am-content-pack.json';
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
      this.message = 'Exportação JSON válida iniciada para ' + pack.name + ' · ' + pack.version + '.';
    } catch {
      this.error = 'O pacote ainda não corresponde ao schema v1 e não pode ser exportado.';
    }
  }

  trackPackage(_index: number, entry: ManagedContentPack): string {
    return entry.pack.id + '@' + entry.pack.version;
  }

  private loadEditor(pack: EditableContentPack | ContentPack, markDirty: boolean): void {
    this.editor = clonePack(pack);
    this.effectDiagnostics = inspectHomebrewEffects(this.editor);
    this.authorsText = pack.authors.join('\n');
    this.licenseSpdxId = pack.license?.spdxId ?? '';
    this.licenseUrl = pack.license?.url ?? '';
    this.licenseAttribution = pack.license?.attribution ?? '';
    this.provenance = provenanceFields(pack);
    const metadata = pack.metadata ?? {};
    const stringEntries = Object.entries(metadata).filter(([key, value]) => key !== 'provenance' && typeof value === 'string');
    this.baseMetadataStringKeys = stringEntries.map(([key]) => key);
    this.metadataEntries = stringEntries.map(([key, value]) => ({ key, value: value as string }));
    this.dependencyEntries = (pack.dependencies ?? []).map(({ packageId, version }) => ({ packageId, version }));
    this.conflictEntries = (pack.conflicts ?? []).map(({ packageId, reason }) => ({ packageId, reason: reason ?? '' }));
    this.metadataOpaqueCount = Object.entries(metadata).filter(([key, value]) => key !== 'provenance' && typeof value !== 'string').length;
    this.advancedCompatibility = {
      systemId: pack.rulesCompatibility.systemId,
      rulesVersion: pack.rulesCompatibility.rulesVersion,
      minimum: pack.rulesCompatibility.engineApi.minimum,
      maximumExclusive: pack.rulesCompatibility.engineApi.maximumExclusive,
    };
    this.validation = null;
    this.dirty = markDirty;
    this.confirmDiscard = false;
  }

  private composeDraft(): EditableContentPack | null {
    if (!this.editor) return null;
    const pack = clonePack(this.editor);
    pack.authors = this.authorsText.split(/\r?\n/).map((author) => author.trim()).filter(Boolean);
    pack.rulesCompatibility = {
      systemId: this.advancedCompatibility.systemId.trim(),
      rulesVersion: this.advancedCompatibility.rulesVersion.trim(),
      engineApi: {
        minimum: Number(this.advancedCompatibility.minimum),
        maximumExclusive: Number(this.advancedCompatibility.maximumExclusive),
      },
    };
    pack.dependencies = this.dependencyEntries
      .filter((item) => item.packageId && item.version)
      .map(({ packageId, version }) => ({ packageId, version }));
    const conflicts = this.conflictEntries.filter((item) => item.packageId)
      .map(({ packageId, reason }) => ({ packageId, ...(reason.trim() ? { reason: reason.trim() } : {}) }));
    if (conflicts.length) pack.conflicts = conflicts;
    else delete pack.conflicts;

    const license = {
      ...(this.licenseSpdxId.trim() ? { spdxId: this.licenseSpdxId.trim() } : {}),
      ...(this.licenseUrl.trim() ? { url: this.licenseUrl.trim() } : {}),
      ...(this.licenseAttribution.trim() ? { attribution: this.licenseAttribution.trim() } : {}),
    };
    if (Object.keys(license).length) pack.license = license;
    else delete pack.license;

    const metadata: Record<string, unknown> = { ...(pack.metadata ?? {}) };
    for (const key of this.baseMetadataStringKeys) delete metadata[key];
    delete metadata['provenance'];
    for (const entry of this.metadataEntries) {
      const key = entry.key.trim();
      const value = entry.value.trim();
      if (key && value && key !== 'provenance') metadata[key] = value;
    }
    const source = {
      ...(this.provenance.documentId.trim() ? { documentId: this.provenance.documentId.trim() } : {}),
      ...(this.provenance.reference.trim() ? { reference: this.provenance.reference.trim() } : {}),
      ...(this.provenance.section.trim() ? { section: this.provenance.section.trim() } : {}),
      ...(Number(this.provenance.page) > 0 ? { page: Number(this.provenance.page) } : {}),
    };
    if (Object.keys(source).length) metadata['provenance'] = source as SafeJsonObject;
    if (Object.keys(metadata).length) pack.metadata = metadata as SafeJsonObject;
    else delete pack.metadata;
    return pack;
  }

  private resetEditor(): void {
    this.editor = null;
    this.baseIdentity = null;
    this.editorSourceName = '';
    this.dirty = false;
    this.validation = null;
    this.confirmDiscard = false;
    this.effectDiagnostics = [];
    this.clearFeedback();
  }

  private clearFeedback(): void {
    this.message = '';
    this.error = '';
  }
}

function clonePack(pack: ContentPack): EditableContentPack {
  return JSON.parse(JSON.stringify(pack)) as EditableContentPack;
}

function provenanceFields(pack: ContentPack): ProvenanceFields {
  const raw = pack.metadata?.['provenance'];
  if (!raw || Array.isArray(raw) || typeof raw !== 'object') return { documentId: '', reference: '', section: '', page: null };
  const value = raw as Record<string, unknown>;
  return {
    documentId: typeof value['documentId'] === 'string' ? value['documentId'] : '',
    reference: typeof value['reference'] === 'string' ? value['reference'] : '',
    section: typeof value['section'] === 'string' ? value['section'] : '',
    page: typeof value['page'] === 'number' ? value['page'] : null,
  };
}

function slug(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 72) || 'pacote-homebrew';
}

function referenceBlockers(validation: ManagedContentPackValidation): ContentPackDiagnostic[] {
  return validation.diagnostics.filter((item) => item.severity === 'error'
    && (item.code.startsWith('reference.')
      || (item.code === 'dependency.missing' && item.path.startsWith('$.records['))));
}

function uniqueMessages(messages: readonly string[]): string[] { return [...new Set(messages)]; }
