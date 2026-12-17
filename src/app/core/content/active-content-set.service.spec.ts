import { TestBed } from '@angular/core/testing';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ContentPack, validateContentPack } from '../../../engine/catalog/content-pack-schema';
import { SRD_CONTENT_PACKAGE_ID } from '../../../engine/catalog/legacy-id-aliases';
import { SrdCatalogAdapter, SRD_CONTENT_PACKAGE_DESCRIPTOR } from '../../../engine/catalog/srd-content-pack';
import { CatalogDataService } from '../services/catalog-data.service';
import { LocalAccountService } from '../profile/local-account.service';
import { normalizeNickname } from '../profile/reserved-nickname';
import { LocalStorageService } from '../storage/local-storage.service';
import { ActiveContentSetService } from './active-content-set.service';

const FIXTURE_PATH = join(process.cwd(), 'src', 'engine', 'catalog', 'fixtures', 'content-packs', 'valid', 'minimal.json');
const PACK_A = 'urn:amandoka:content-pack:10000000-0000-4000-8000-000000000001';
const PACK_B = 'urn:amandoka:content-pack:20000000-0000-4000-8000-000000000002';

class FakeAccounts {
  private current: { nickname: string; createdAt: string } | null = null;
  private listeners = new Set<(nickname: string | null) => void>();
  get account(): { nickname: string; createdAt: string } | null { return this.current; }
  get activeNickname(): string | null { return this.current?.nickname ?? null; }
  get signedIn(): boolean { return this.current !== null; }
  onSessionChange(listener: (nickname: string | null) => void): () => void {
    this.listeners.add(listener); return () => this.listeners.delete(listener);
  }
  use(nickname: string | null, createdAt = '2026-01-02T03:04:05.000Z'): void {
    this.current = nickname ? { nickname, createdAt } : null;
    for (const listener of this.listeners) listener(nickname);
  }
}

function makePack(
  id: string,
  options: { version?: string; dependencies?: { packageId: string; version: string }[]; conflicts?: { packageId: string; reason?: string }[]; name?: string } = {},
): ContentPack {
  const base = JSON.parse(readFileSync(FIXTURE_PATH, 'utf8')) as Record<string, unknown>;
  return validateContentPack({
    ...base, id, version: options.version ?? '1.0.0', name: options.name ?? id,
    dependencies: options.dependencies ?? [], conflicts: options.conflicts ?? [], records: [],
  });
}

function accountScope(nickname: string, createdAt = '2026-01-02T03:04:05.000Z'): string {
  return `${encodeURIComponent(normalizeNickname(nickname))}.${encodeURIComponent(createdAt)}`;
}

describe('ActiveContentSetService', () => {
  let service: ActiveContentSetService;
  let storage: LocalStorageService;
  let accounts: FakeAccounts;
  let builtin: ContentPack;

  beforeEach(async () => {
    localStorage.clear();
    storage = new LocalStorageService();
    accounts = new FakeAccounts();
    const base = JSON.parse(readFileSync(FIXTURE_PATH, 'utf8')) as Record<string, unknown>;
    builtin = validateContentPack({
      ...base,
      id: SRD_CONTENT_PACKAGE_ID,
      version: SRD_CONTENT_PACKAGE_DESCRIPTOR.version,
      name: SRD_CONTENT_PACKAGE_DESCRIPTOR.name,
      authors: ['Wizards of the Coast LLC'],
      records: [],
    });
    const adapter = { contentPack: builtin, legacyIdResolver: undefined } as unknown as SrdCatalogAdapter;
    TestBed.configureTestingModule({ providers: [
      { provide: LocalStorageService, useValue: storage },
      { provide: LocalAccountService, useValue: accounts },
      { provide: CatalogDataService, useValue: { loadSrdAdapter: async () => adapter } },
    ] });
    service = TestBed.inject(ActiveContentSetService);
    await service.refresh();
  });

  afterEach(() => TestBed.resetTestingModule());

  it('activates the native SRD by default for guests and existing accounts without a selection', async () => {
    expect(service.state()).toMatchObject({ status: 'ready', persistence: 'default', selectedPackages: [
      { packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' },
    ], activePackages: [{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }], mechanicallyExecutable: false });

    accounts.use('Morgana');
    await service.refresh();
    const key = `amandoka-magicka.active-content-selection.${accountScope('Morgana')}`;
    expect(storage.inspect(key)).toMatchObject({ status: 'valid', payload: {
      format: 'amandoka-magicka.active-content-selection', formatVersion: 1,
      selectedPackages: [{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }],
    } });
    expect(service.state().activePackages).toEqual([{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }]);
  });

  it('activates exact packages with transitive dependencies and persists only the explicit selections', async () => {
    accounts.use('Morgana');
    await service.refresh();
    const dependency = makePack(PACK_B);
    const root = makePack(PACK_A, { dependencies: [{ packageId: PACK_B, version: '1.0.0' }] });
    expect((await service.updateAvailablePackages([root, dependency])).status).toBe('applied');
    expect((await service.activate(PACK_A, '1.0.0')).status).toBe('applied');

    expect(service.state().selectedPackages).toEqual([
      { packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }, { packageId: PACK_A, version: '1.0.0' },
    ]);
    expect(service.state().activePackages).toContainEqual({ packageId: PACK_B, version: '1.0.0' });
    const loadOrder = service.state().loadOrder.map((item) => item.packageId);
    expect(loadOrder).toContain(SRD_CONTENT_PACKAGE_ID);
    expect(loadOrder.indexOf(PACK_B)).toBeLessThan(loadOrder.indexOf(PACK_A));
    expect(service.state().mechanicallyExecutable).toBe(false);

    const activeBeforeInventoryChange = service.state();
    expect((await service.updateAvailablePackages([root])).status).toBe('rejected');
    expect(service.state().activePackages).toEqual(activeBeforeInventoryChange.activePackages);
    expect(service.state().availablePackages.some((item) => item.packageId === PACK_B && item.available)).toBe(true);
  });

  it('rejects conflicts and keeps the previously active selection and persisted bytes', async () => {
    accounts.use('Morgana');
    await service.refresh();
    const conflict = makePack(PACK_A, { conflicts: [{ packageId: SRD_CONTENT_PACKAGE_ID, reason: 'fixture conflict' }] });
    await service.updateAvailablePackages([conflict]);
    const beforeState = service.state();
    const key = `amandoka-magicka.active-content-selection.${accountScope('Morgana')}`;
    const beforeRaw = localStorage.getItem(key);

    const result = await service.activate(PACK_A, '1.0.0');
    expect(result.status).toBe('rejected');
    expect(result.status === 'rejected' && result.diagnostics.some((item) => item.code === 'package.conflict')).toBe(true);
    expect(service.state().selectedPackages).toEqual(beforeState.selectedPackages);
    expect(service.state().activePackages).toEqual(beforeState.activePackages);
    expect(localStorage.getItem(key)).toBe(beforeRaw);
  });

  it('deactivates a package when no remaining selection depends on it', async () => {
    accounts.use('Morgana');
    await service.refresh();
    await service.updateAvailablePackages([makePack(PACK_A)]);
    await service.activate(PACK_A, '1.0.0');

    const result = await service.deactivate({ packageId: PACK_A, version: '1.0.0' });
    expect(result.status).toBe('applied');
    expect(service.state().selectedPackages).toEqual([{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }]);
    expect(service.state().activePackages).toEqual([{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }]);
  });

  it('rejects SRD deactivation and refuses to deactivate a release still required by another selection', async () => {
    accounts.use('Morgana');
    await service.refresh();
    const dependency = makePack(PACK_B);
    const root = makePack(PACK_A, { dependencies: [{ packageId: PACK_B, version: '1.0.0' }] });
    await service.updateAvailablePackages([root, dependency]);
    await service.activate(PACK_B, '1.0.0');
    await service.activate(PACK_A, '1.0.0');

    const srdResult = await service.deactivate({ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' });
    expect(srdResult.status).toBe('rejected');
    expect(srdResult.status === 'rejected' && srdResult.diagnostics[0]?.code).toBe('package.srd-required');
    const dependencyResult = await service.deactivate({ packageId: PACK_B, version: '1.0.0' });
    expect(dependencyResult.status).toBe('rejected');
    expect(dependencyResult.status === 'rejected' && dependencyResult.diagnostics[0]?.code).toBe('package.still-required');
    expect(service.state().activePackages).toContainEqual({ packageId: PACK_B, version: '1.0.0' });
  });

  it('restores exact selected releases after reload when their inventory returns', async () => {
    accounts.use('Morgana');
    await service.refresh();
    const pack = makePack(PACK_A, { version: '2.3.4' });
    await service.updateAvailablePackages([pack]);
    await service.activate(PACK_A, '2.3.4');
    const key = `amandoka-magicka.active-content-selection.${accountScope('Morgana')}`;
    const storedBeforeReload = storage.inspect<Record<string, unknown>>(key);
    expect(storedBeforeReload.status).toBe('valid');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [
      { provide: LocalStorageService, useValue: storage },
      { provide: LocalAccountService, useValue: accounts },
      { provide: CatalogDataService, useValue: { loadSrdAdapter: async () => ({ contentPack: builtin, legacyIdResolver: undefined }) } },
    ] });
    service = TestBed.inject(ActiveContentSetService);
    await service.refresh();
    expect(service.state().status).toBe('blocked');
    expect(service.state().selectedPackages).toContainEqual({ packageId: PACK_A, version: '2.3.4' });
    expect(service.state().activePackages).toEqual([{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }]);

    expect((await service.updateAvailablePackages([pack])).status).toBe('applied');
    expect(service.state().activePackages).toContainEqual({ packageId: PACK_A, version: '2.3.4' });
  });

  it('isolates package inventories and selections between local accounts', async () => {
    accounts.use('Morgana');
    await service.refresh();
    await service.updateAvailablePackages([makePack(PACK_A)]);
    await service.activate(PACK_A, '1.0.0');
    const firstKey = `amandoka-magicka.active-content-selection.${accountScope('Morgana')}`;

    accounts.use('Selene', '2026-04-05T06:07:08.000Z');
    await service.refresh();
    expect(service.state().selectedPackages).toEqual([{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }]);
    expect(service.state().availablePackages.some((item) => item.packageId === PACK_A)).toBe(false);
    expect(storage.inspect(firstKey)).toMatchObject({ status: 'valid', payload: { selectedPackages: [
      { packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }, { packageId: PACK_A, version: '1.0.0' },
    ] } });
  });

  it('preserves corrupt data, falls back to the SRD, and archives raw bytes before explicit recovery', async () => {
    accounts.use('Morgana');
    const key = `amandoka-magicka.active-content-selection.${accountScope('Morgana')}`;
    const corrupt = '{not-json';
    localStorage.setItem(key, corrupt);
    await service.refresh();

    expect(service.state().status).toBe('recovery-required');
    expect(service.state().activePackages).toEqual([{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }]);
    expect(localStorage.getItem(key)).toBe(corrupt);
    const reset = await service.restoreDefault();
    expect(reset.status).toBe('applied');
    expect(localStorage.getItem(key)).not.toBe(corrupt);
    const backup = Object.keys(localStorage).find((item) => item.startsWith(`${key}.recovery.`));
    expect(backup).toBeTruthy();
    expect(storage.inspect<{ rawValue: string }>(backup as string)).toMatchObject({ status: 'valid', payload: { rawValue: corrupt } });
  });

  it('treats a future selection contract as incompatible without overwriting it', async () => {
    accounts.use('Morgana');
    const key = `amandoka-magicka.active-content-selection.${accountScope('Morgana')}`;
    storage.set(key, { format: 'amandoka-magicka.active-content-selection', formatVersion: 8, selectedPackages: [] });
    const original = localStorage.getItem(key);
    await service.refresh();
    expect(service.state().status).toBe('recovery-required');
    expect(service.state().persistence).toBe('incompatible');
    expect(localStorage.getItem(key)).toBe(original);
    expect((await service.restoreDefault()).status).toBe('applied');
    expect(localStorage.getItem(key)).not.toBe(original);
  });

  it('keeps the prior snapshot and bytes when persistence fails', async () => {
    accounts.use('Morgana');
    await service.refresh();
    await service.updateAvailablePackages([makePack(PACK_A)]);
    const key = `amandoka-magicka.active-content-selection.${accountScope('Morgana')}`;
    const rawBefore = localStorage.getItem(key);
    const stateBefore = service.state();
    vi.spyOn(storage, 'set').mockImplementation((candidateKey, payload) => {
      if (candidateKey === key) throw new Error('quota');
      LocalStorageService.prototype.set.call(storage, candidateKey, payload);
    });

    const result = await service.activate(PACK_A, '1.0.0');
    expect(result.status).toBe('rejected');
    expect(service.state().selectedPackages).toEqual(stateBefore.selectedPackages);
    expect(service.state().activePackages).toEqual(stateBefore.activePackages);
    expect(localStorage.getItem(key)).toBe(rawBefore);
  });

  it('produces the same resolution plan regardless of package and selection input order', async () => {
    accounts.use('Morgana');
    await service.refresh();
    const first = makePack(PACK_A);
    const second = makePack(PACK_B);
    await service.updateAvailablePackages([first, second]);
    await service.activate(PACK_A, '1.0.0');
    await service.activate(PACK_B, '1.0.0');
    const firstPlan = service.state().requestedPlan;

    accounts.use('Selene', '2026-04-05T06:07:08.000Z');
    await service.refresh();
    await service.updateAvailablePackages([second, first]);
    await service.activate(PACK_B, '1.0.0');
    await service.activate(PACK_A, '1.0.0');
    expect(service.state().requestedPlan).toEqual(firstPlan);
  });

  it('does not mutate the native SRD package while resolving activations', async () => {
    accounts.use('Morgana');
    await service.refresh();
    const before = JSON.stringify(builtin);
    await service.updateAvailablePackages([makePack(PACK_A)]);
    await service.activate(PACK_A, '1.0.0');
    expect(JSON.stringify(builtin)).toBe(before);
    expect(service.state().availablePackages.find((item) => item.packageId === SRD_CONTENT_PACKAGE_ID)).toMatchObject({
      source: 'native', defaultActive: true, editable: false, derivationAllowed: true, active: true,
    });
  });
});
