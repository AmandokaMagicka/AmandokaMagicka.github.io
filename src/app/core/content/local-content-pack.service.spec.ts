import { TestBed } from '@angular/core/testing';
import { ContentPack } from '../../../engine/catalog/content-pack-schema';
import { SRD_CONTENT_PACKAGE_ID } from '../../../engine/catalog/legacy-id-aliases';
import {
  CONTENT_USAGE_BINDING_FORMAT, CONTENT_USAGE_BINDING_SCHEMA_VERSION, CONTENT_USAGE_BINDING_STORE_FORMAT,
  createContentUsageBindingStore,
} from '../../../engine/catalog/content-usage-bindings';
import { SrdCatalogAdapter } from '../../../engine/catalog/srd-content-pack';
import { LocalAccountService } from '../profile/local-account.service';
import { LocalStorageService } from '../storage/local-storage.service';
import { EXCLUSIVE_DATA_LOCK_PROVIDER } from '../storage/exclusive-data-lock';
import { CatalogDataService } from '../services/catalog-data.service';
import { LocalContentPackService, contentPackLibraryStorageKey } from './local-content-pack.service';

const RULES = { systemId: 'dnd-2024', rulesVersion: 'SRD 5.2.1' };

class FakeAccounts {
  current: { nickname: string; createdAt: string } | null = { nickname: 'Morgana', createdAt: '2026-12-15T10:00:00.000Z' };
  get account(): { nickname: string; createdAt: string } | null { return this.current; }
  use(nickname: string): void { this.current = { nickname, createdAt: '2026-12-15T10:00:00.000Z' }; }
}

function officialPack(): ContentPack {
  return {
    format: 'amandoka-magicka.content-pack', schemaVersion: 1, kind: 'content',
    id: SRD_CONTENT_PACKAGE_ID, version: '1.0.0', name: 'D&D — SRD 5.2.1', authors: ['Wizards of the Coast LLC'],
    rulesCompatibility: { ...RULES, engineApi: { minimum: 1, maximumExclusive: 2 } }, dependencies: [], records: [],
  };
}

describe('LocalContentPackService', () => {
  let accounts: FakeAccounts;
  let service: LocalContentPackService;

  beforeEach(() => {
    localStorage.clear();
    accounts = new FakeAccounts();
    const adapter = { contentPack: officialPack() } as SrdCatalogAdapter;
    TestBed.configureTestingModule({ providers: [
      LocalStorageService,
      { provide: LocalAccountService, useValue: accounts },
      { provide: CatalogDataService, useValue: { loadSrdAdapter: async () => adapter } },
      { provide: EXCLUSIVE_DATA_LOCK_PROVIDER, useValue: {
        supportsCrossContext: false,
        request: async <T>(_name: string, task: () => T | Promise<T>) => task(),
      } },
    ] });
    service = TestBed.inject(LocalContentPackService);
  });

  afterEach(() => TestBed.resetTestingModule());

  it('creates, saves, closes, reopens and exports a valid package without exposing JSON editing', async () => {
    const draft = service.createDraft('Morgana');
    draft.name = 'Bosque de vidro';
    draft.description = 'Um conjunto de conteúdo autoral.';
    const saved = await service.saveRelease(draft);
    expect(saved.status).toBe('applied');
    expect(service.load().packages).toHaveLength(1);

    const reopened = service.load().packages[0].pack;
    const exported = service.exportJson(reopened);
    expect(JSON.parse(exported)).toEqual(reopened);
    expect(exported).toContain('"format": "amandoka-magicka.content-pack"');
  });

  it('keeps immutable package versions and character or campaign pins when saving a new release', async () => {
    const first = service.createDraft('Morgana');
    first.name = 'Compêndio lunar';
    expect((await service.saveRelease(first)).status).toBe('applied');
    const scope = service.activeScope()!;
    const bindingKey = 'amandoka-magicka.content-usage-bindings.' + scope;
    const bindingStore = createContentUsageBindingStore({
      format: CONTENT_USAGE_BINDING_STORE_FORMAT,
      schemaVersion: CONTENT_USAGE_BINDING_SCHEMA_VERSION,
      bindings: [
        {
          format: CONTENT_USAGE_BINDING_FORMAT,
          schemaVersion: CONTENT_USAGE_BINDING_SCHEMA_VERSION,
          owner: { kind: 'character', id: 'character-pinned' },
          rulesCompatibility: RULES,
          packages: [{ packageId: first.id, version: first.version, role: 'direct', requiredBy: [] }],
          records: [], legacyReferences: [],
        },
        {
          format: CONTENT_USAGE_BINDING_FORMAT,
          schemaVersion: CONTENT_USAGE_BINDING_SCHEMA_VERSION,
          owner: { kind: 'campaign', id: 'campaign-pinned' },
          rulesCompatibility: RULES,
          packages: [{ packageId: first.id, version: first.version, role: 'direct', requiredBy: [] }],
          records: [], legacyReferences: [],
        },
      ],
    });
    localStorage.setItem(bindingKey, JSON.stringify({ schemaVersion: 1, payload: bindingStore }));
    const bindingsBefore = localStorage.getItem(bindingKey);

    const next = { ...first, version: '0.1.1', description: 'Edição revisada.' };
    const result = await service.saveRelease(next, { packageId: first.id, version: first.version });
    expect(result.status).toBe('applied');
    expect(result.snapshot.packages.map((item) => item.pack.version)).toEqual(['0.1.0', '0.1.1']);
    expect(result.snapshot.packages[0].pack.description).toBeUndefined();
    expect(localStorage.getItem(bindingKey)).toBe(bindingsBefore);
  });

  it('duplicates with a new identity and archives without deleting the release', async () => {
    const original = service.createDraft('Morgana');
    original.name = 'Almanaque';
    expect((await service.saveRelease(original)).status).toBe('applied');
    const copy = service.duplicateDraft(original);
    expect(copy.id).not.toBe(original.id);
    expect(copy.records).toEqual(original.records);
    expect((await service.saveRelease(copy)).status).toBe('applied');

    const archived = await service.archive({ packageId: original.id, version: original.version });
    expect(archived.status).toBe('applied');
    expect(archived.snapshot.packages.find((entry) => entry.pack.id === original.id)?.archived).toBe(true);
    expect(archived.snapshot.packages).toHaveLength(2);
  });

  it('isolates libraries by local account', async () => {
    const morganaPack = service.createDraft('Morgana');
    morganaPack.name = 'Da Morgana';
    expect((await service.saveRelease(morganaPack)).status).toBe('applied');

    accounts.use('Tasha');
    expect(service.load().packages).toHaveLength(0);
    const tashaPack = service.createDraft('Tasha');
    tashaPack.name = 'Da Tasha';
    expect((await service.saveRelease(tashaPack)).status).toBe('applied');
    expect(service.load().packages.map((entry) => entry.pack.name)).toEqual(['Da Tasha']);

    accounts.use('Morgana');
    expect(service.load().packages.map((entry) => entry.pack.name)).toEqual(['Da Morgana']);
  });

  it('protects the official SRD identity from every personal save', async () => {
    const draft = { ...service.createDraft('Morgana'), id: SRD_CONTENT_PACKAGE_ID };
    const result = await service.saveRelease(draft);
    expect(result.status).toBe('rejected');
    expect(result.diagnostics.map((item) => item.code)).toContain('package.official-read-only');
    expect(service.load().packages).toHaveLength(0);
  });

  it('archives original bytes before explicitly recovering an invalid library', async () => {
    const key = contentPackLibraryStorageKey(service.activeScope()!);
    const original = '{broken library bytes';
    localStorage.setItem(key, original);
    expect(service.load().status).toBe('recovery-required');

    const recovery = await service.recoverToEmptyLibrary();
    expect(recovery.status).toBe('applied');
    expect(recovery.snapshot.packages).toHaveLength(0);
    const backupKey = Object.keys(localStorage).find((item) => item.startsWith(key + '.recovery.'));
    expect(backupKey).toBeDefined();
    expect(JSON.parse(localStorage.getItem(backupKey!)!).payload.rawValue).toBe(original);
  });

  it('rejects invalid edits and refuses to replace a saved version', async () => {
    const draft = service.createDraft('Morgana');
    expect((await service.saveRelease(draft)).status).toBe('applied');
    const invalid = { ...draft, version: '0.1.1', name: '' };
    expect((await service.saveRelease(invalid, { packageId: draft.id, version: draft.version })).status).toBe('rejected');
    expect((await service.saveRelease(draft, { packageId: draft.id, version: draft.version })).status).toBe('rejected');
    expect(service.load().packages).toHaveLength(1);
  });

  it('resolves the official SRD dependency without a stale unavailable-package diagnostic', async () => {
    const draft = service.createDraft('Morgana');
    draft.name = 'Guia dependente do SRD';
    draft.dependencies = [{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }];

    const validation = await service.validate(draft);

    expect(validation.report.structurallyValid).toBe(true);
    expect(validation.resolutionReady).toBe(true);
    expect(validation.diagnostics.map((item) => item.code)).not.toContain('dependency.builtin-unavailable');
  });

  it('saves schema-valid drafts with unresolved dependency diagnostics without activating them', async () => {
    const draft = service.createDraft('Morgana');
    draft.name = 'Pacote dependente';
    draft.dependencies = [{
      packageId: 'urn:amandoka:content-pack:30000000-0000-4000-8000-000000000003',
      version: '1.0.0',
    }];
    const validation = await service.validate(draft);
    expect(validation.report.structurallyValid).toBe(true);
    expect(validation.resolutionReady).toBe(false);
    expect(validation.diagnostics.some((item) => item.code.includes('dependency'))).toBe(true);

    const saved = await service.saveRelease(draft);
    expect(saved.status).toBe('applied');
    expect(saved.snapshot.packages).toHaveLength(1);
    expect(saved.snapshot.packages[0].pack.dependencies[0]).toEqual(draft.dependencies[0]);
  });
});
