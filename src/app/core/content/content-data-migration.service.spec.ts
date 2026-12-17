import { TestBed } from '@angular/core/testing';
import { SRD_CONTENT_PACKAGE_ID } from '../../../engine/catalog/legacy-id-aliases';
import { LocalAccountService } from '../profile/local-account.service';
import { LocalStorageService } from '../storage/local-storage.service';
import { ActiveContentSetService } from './active-content-set.service';
import {
  CONTENT_MIGRATION_LOCK_PROVIDER, ContentDataMigrationService, ContentMigrationDefinition,
} from './content-data-migration.service';
import { activeContentSelectionStorageKey, contentUsageBindingsStorageKey } from './content-storage-keys';

const CREATED_AT = '2026-12-14T10:00:00.000Z';
const SRD_PIN = { packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' };
const HOME_BREW_PIN = { packageId: 'urn:amandoka:content-pack:10000000-0000-4000-8000-000000000001', version: '1.0.0' };

class FakeAccounts {
  account: { nickname: string; createdAt: string } | null = { nickname: 'Morgana', createdAt: CREATED_AT };
}

function envelope(payload: unknown): string { return JSON.stringify({ schemaVersion: 1, payload }); }

function activeSelection(formatVersion: number, selectedPackages = [SRD_PIN]) {
  return { format: 'amandoka-magicka.active-content-selection', formatVersion, selectedPackages };
}

function bindingStore(schemaVersion: number) {
  return { format: 'amandoka-magicka.content-usage-binding-store', schemaVersion, bindings: [] };
}

function migration(
  id: string,
  area: ContentMigrationDefinition['area'],
  fromVersion: number,
  migrate: (payload: unknown) => unknown,
): ContentMigrationDefinition {
  const getVersion = (payload: unknown): number | null => {
    if (!payload || typeof payload !== 'object') return null;
    const key = area === 'active-content-selection' ? 'formatVersion' : 'schemaVersion';
    const version = (payload as Record<string, unknown>)[key];
    return Number.isSafeInteger(version) ? Number(version) : null;
  };
  return {
    id, area, fromVersion, toVersion: 1, readVersion: getVersion,
    validateSource: (payload) => !!payload && typeof payload === 'object', migrate,
  };
}

describe('ContentDataMigrationService', () => {
  let accounts: FakeAccounts;
  let storage: LocalStorageService;
  let service: ContentDataMigrationService;
  let refreshActiveContent: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    accounts = new FakeAccounts();
    storage = new LocalStorageService();
    refreshActiveContent = vi.fn(async () => undefined);
    TestBed.configureTestingModule({ providers: [
      { provide: LocalStorageService, useValue: storage },
      { provide: LocalAccountService, useValue: accounts },
      { provide: ActiveContentSetService, useValue: { refresh: refreshActiveContent } },
      { provide: CONTENT_MIGRATION_LOCK_PROVIDER, useValue: { supportsCrossContext: true, request: async (_name: string, task: () => unknown) => task() } },
    ] });
    service = TestBed.inject(ContentDataMigrationService);
  });

  afterEach(() => TestBed.resetTestingModule());

  it('previews and explicitly commits active-package and binding migrations as one account transaction', async () => {
    const activeKey = activeContentSelectionStorageKey(serviceScope());
    const bindingsKey = contentUsageBindingsStorageKey(serviceScope());
    const activeBefore = envelope(activeSelection(0));
    const bindingsBefore = envelope(bindingStore(0));
    localStorage.setItem(activeKey, activeBefore);
    localStorage.setItem(bindingsKey, bindingsBefore);
    service.registerMigration(migration('active-v0-to-v1', 'active-content-selection', 0, (payload) => ({
      ...(payload as object), formatVersion: 1,
    })));
    service.registerMigration(migration('bindings-v0-to-v1', 'content-usage-bindings', 0, (payload) => ({
      ...(payload as object), schemaVersion: 1,
    })));

    const preview = service.preview(['active-v0-to-v1', 'bindings-v0-to-v1']);
    expect(preview.status).toBe('ready');
    if (preview.status !== 'ready') return;
    expect(preview.changes.map((item) => item.area)).toEqual(['active-content-selection', 'content-usage-bindings']);
    expect(preview.requiresAcknowledgement).toBe(false);
    expect(localStorage.getItem(activeKey)).toBe(activeBefore);
    expect(localStorage.getItem(bindingsKey)).toBe(bindingsBefore);

    const result = await service.apply(preview.previewId);
    expect(result.status).toBe('committed');
    expect(JSON.parse(localStorage.getItem(activeKey) ?? '{}').payload.formatVersion).toBe(1);
    expect(JSON.parse(localStorage.getItem(bindingsKey) ?? '{}').payload.schemaVersion).toBe(1);
    expect(service.inspect().journals[0].operations.map((item) => item.beforeRaw)).toEqual([activeBefore, bindingsBefore]);
    expect(refreshActiveContent).toHaveBeenCalledOnce();
  });

  it('requires explicit acknowledgement before changing package pins', async () => {
    const activeKey = activeContentSelectionStorageKey(serviceScope());
    const activeBefore = envelope(activeSelection(0));
    localStorage.setItem(activeKey, activeBefore);
    service.registerMigration(migration('active-add-pin', 'active-content-selection', 0, (payload) => ({
      ...(payload as object), formatVersion: 1, selectedPackages: [SRD_PIN, HOME_BREW_PIN],
    })));
    const preview = service.preview(['active-add-pin']);
    expect(preview.status).toBe('ready');
    if (preview.status !== 'ready') return;
    expect(preview.requiresAcknowledgement).toBe(true);
    expect(preview.changes[0].changedPaths).toContain('$.selectedPackages');
    expect((await service.apply(preview.previewId)).status).toBe('rejected');
    expect(localStorage.getItem(activeKey)).toBe(activeBefore);
    expect((await service.apply(preview.previewId, { acknowledgePinsAndReferences: true })).status).toBe('committed');
  });

  it('preserves corrupt or incompatible data and does not create a journal', () => {
    const activeKey = activeContentSelectionStorageKey(serviceScope());
    const corrupt = '{corrupt';
    localStorage.setItem(activeKey, corrupt);
    service.registerMigration(migration('active-v0-to-v1', 'active-content-selection', 0, (payload) => ({
      ...(payload as object), formatVersion: 1,
    })));
    expect(service.preview(['active-v0-to-v1']).status).toBe('blocked');
    expect(localStorage.getItem(activeKey)).toBe(corrupt);
    expect(service.inspect().journals).toHaveLength(0);

    localStorage.setItem(activeKey, JSON.stringify({ schemaVersion: 99, payload: activeSelection(0) }));
    const futurePreview = service.preview(['active-v0-to-v1']);
    expect(futurePreview.status).toBe('blocked');
    if (futurePreview.status === 'blocked') expect(futurePreview.diagnostics[0].code).toBe('migration.version-incompatible');
  });

  it('rejects stale previews after the active account changes', async () => {
    const activeKey = activeContentSelectionStorageKey(serviceScope());
    localStorage.setItem(activeKey, envelope(activeSelection(0)));
    service.registerMigration(migration('active-v0-to-v1', 'active-content-selection', 0, (payload) => ({
      ...(payload as object), formatVersion: 1,
    })));
    const preview = service.preview(['active-v0-to-v1']);
    expect(preview.status).toBe('ready');
    if (preview.status !== 'ready') return;
    accounts.account = { nickname: 'Morgana', createdAt: '2026-12-15T10:00:00.000Z' };
    expect((await service.apply(preview.previewId)).status).toBe('rejected');
    expect(localStorage.getItem(activeKey)).toBe(envelope(activeSelection(0)));
  });

  it('returns the prior committed result when the same preview is applied again', async () => {
    const activeKey = activeContentSelectionStorageKey(serviceScope());
    localStorage.setItem(activeKey, envelope(activeSelection(0)));
    service.registerMigration(migration('active-v0-to-v1', 'active-content-selection', 0, (payload) => ({
      ...(payload as object), formatVersion: 1,
    })));
    const preview = service.preview(['active-v0-to-v1']);
    expect(preview.status).toBe('ready');
    if (preview.status !== 'ready') return;
    expect((await service.apply(preview.previewId)).status).toBe('committed');
    expect((await service.apply(preview.previewId)).status).toBe('already-committed');
    expect(service.inspect().journals).toHaveLength(1);
  });

  it('isolates previews and journals by the local account identity', () => {
    const activeKey = activeContentSelectionStorageKey(serviceScope());
    localStorage.setItem(activeKey, envelope(activeSelection(0)));
    service.registerMigration(migration('active-v0-to-v1', 'active-content-selection', 0, (payload) => ({
      ...(payload as object), formatVersion: 1,
    })));
    expect(service.preview(['active-v0-to-v1']).status).toBe('ready');
    accounts.account = { nickname: 'Morgana', createdAt: '2026-12-15T10:00:00.000Z' };
    expect(service.preview(['active-v0-to-v1']).status).toBe('blocked');
    expect(service.inspect().journals).toHaveLength(0);
  });

  it('does not auto-migrate during inspection or the preview call', () => {
    const activeKey = activeContentSelectionStorageKey(serviceScope());
    const original = envelope(activeSelection(0));
    localStorage.setItem(activeKey, original);
    service.registerMigration(migration('active-v0-to-v1', 'active-content-selection', 0, (payload) => ({
      ...(payload as object), formatVersion: 1,
    })));
    service.preview(['active-v0-to-v1']);
    service.inspect();
    expect(localStorage.getItem(activeKey)).toBe(original);
  });
});

function serviceScope(): string {
  return `${encodeURIComponent('morgana')}.${encodeURIComponent(CREATED_AT)}`;
}
