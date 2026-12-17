import { TestBed } from '@angular/core/testing';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createCharacterDraft, CharacterRecord } from '../../../engine/characters/character';
import { ContentPack, ContentPackAddress, validateContentPack } from '../../../engine/catalog/content-pack-schema';
import { SRD_CONTENT_PACKAGE_ID } from '../../../engine/catalog/legacy-id-aliases';
import { SRD_CONTENT_PACKAGE_DESCRIPTOR, SrdCatalogAdapter } from '../../../engine/catalog/srd-content-pack';
import { LocalAccountService } from '../profile/local-account.service';
import { normalizeNickname } from '../profile/reserved-nickname';
import { LocalStorageService } from '../storage/local-storage.service';
import { CatalogDataService } from '../services/catalog-data.service';
import { ActiveContentSetService } from './active-content-set.service';
import { ContentUsageBindingService } from './content-usage-binding.service';

const FIXTURE_PATH = join(process.cwd(), 'src', 'engine', 'catalog', 'fixtures', 'content-packs', 'valid', 'minimal.json');
const PACKAGE_A = 'urn:amandoka:content-pack:10000000-0000-4000-8000-000000000001';
const PACKAGE_B = 'urn:amandoka:content-pack:20000000-0000-4000-8000-000000000002';
const MANIFEST = { formatVersion: 1, sourceVersion: 'SRD 5.2.1', catalogs: {} };

class FakeAccounts {
  current: { nickname: string; createdAt: string } | null = null;
  private listeners = new Set<(nickname: string | null) => void>();
  get account(): { nickname: string; createdAt: string } | null { return this.current; }
  get activeNickname(): string | null { return this.current?.nickname ?? null; }
  get signedIn(): boolean { return this.current !== null; }
  onSessionChange(listener: (nickname: string | null) => void): () => void {
    this.listeners.add(listener); return () => this.listeners.delete(listener);
  }
  use(nickname: string, createdAt = '2026-12-14T10:00:00.000Z'): void {
    this.current = { nickname, createdAt };
    for (const listener of this.listeners) listener(nickname);
  }
}

function pack(id: string, version = '1.0.0', records: ContentPack['records'] = []): ContentPack {
  const base = JSON.parse(readFileSync(FIXTURE_PATH, 'utf8')) as Record<string, unknown>;
  return validateContentPack({ ...base, id, version, records, dependencies: [], conflicts: [] });
}

function record(category: ContentPack['records'][number]['category'], id: string, revision = 1): ContentPack['records'][number] {
  return { category, id, revision, name: id, mechanics: {}, references: [], behavior: 'descriptive', effects: [] };
}

function makeCharacter(id = 'legacy-character-1'): CharacterRecord {
  return {
    ...createCharacterDraft(id, 'Mira', '2026-12-14T10:00:00.000Z', MANIFEST),
    species: { category: 'species', id: 'species.human' },
  };
}

function address(packageId: string, category: ContentPackAddress['category'], recordId: string, revision = 1): ContentPackAddress {
  return { packageId, category, recordId, revision };
}

function binding(owner: 'character' | 'campaign', id: string, packageId: string, version: string, records: ContentPackAddress[] = []) {
  return {
    format: 'amandoka-magicka.content-usage-binding', schemaVersion: 1,
    owner: { kind: owner, id }, rulesCompatibility: { systemId: 'dnd-2024', rulesVersion: 'SRD 5.2.1' },
    packages: [{ packageId, version, role: 'direct', requiredBy: [] }], records, legacyReferences: [],
  } as const;
}

function scope(nickname: string, createdAt = '2026-12-14T10:00:00.000Z'): string {
  return `${encodeURIComponent(normalizeNickname(nickname))}.${encodeURIComponent(createdAt)}`;
}

describe('ContentUsageBindingService', () => {
  let storage: LocalStorageService;
  let accounts: FakeAccounts;
  let active: ActiveContentSetService;
  let service: ContentUsageBindingService;
  let builtin: ContentPack;
  let adapter: SrdCatalogAdapter;

  beforeEach(async () => {
    localStorage.clear();
    storage = new LocalStorageService();
    accounts = new FakeAccounts();
    const officialRecords = [
      record('species', 'species.human'), record('classes', 'classes.fighter'),
    ];
    builtin = pack(SRD_CONTENT_PACKAGE_ID, SRD_CONTENT_PACKAGE_DESCRIPTOR.version, officialRecords);
    const targets = new Map(officialRecords.map((item) => [`${item.category}:${item.id}`, address(SRD_CONTENT_PACKAGE_ID, item.category, item.id, item.revision)]));
    adapter = {
      contentPack: builtin,
      legacyIdResolver: undefined,
      resolveLegacyId: (id: string, category?: string) => {
        const target = [...targets.entries()].find(([key]) => key === `${category}:${id}`)?.[1];
        return target
          ? { status: 'resolved', legacyId: id, target: { ...target }, namespace: 'srd', chain: [id] }
          : { status: 'unknown', legacyId: id, preservedId: id, message: 'Unknown legacy ID; original value preserved.' };
      },
    } as unknown as SrdCatalogAdapter;
    TestBed.configureTestingModule({ providers: [
      { provide: LocalStorageService, useValue: storage },
      { provide: LocalAccountService, useValue: accounts },
      { provide: CatalogDataService, useValue: { loadSrdAdapter: async () => adapter } },
    ] });
    active = TestBed.inject(ActiveContentSetService);
    await active.refresh();
    service = TestBed.inject(ContentUsageBindingService);
    accounts.use('Morgana');
    await active.refresh();
  });

  afterEach(() => TestBed.resetTestingModule());

  it('reads legacy character v1 as an in-memory SRD pin and leaves the character and storage untouched', async () => {
    const character = makeCharacter();
    const before = JSON.stringify(character);
    const result = await service.readCharacter(character);
    expect(result).toMatchObject({ status: 'valid', source: 'legacy-default', binding: {
      owner: { kind: 'character', id: character.id },
      packages: [{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0', role: 'direct' }],
      records: [address(SRD_CONTENT_PACKAGE_ID, 'species', 'species.human')],
      legacyReferences: [{ id: 'species.human', category: 'species', path: '$.species' }],
    } });
    expect(JSON.stringify(character)).toBe(before);
    expect(service.read({ kind: 'character', id: character.id }).status).toBe('missing');
    expect(localStorage.getItem(`amandoka-magicka.content-usage-bindings.${scope('Morgana')}`)).toBeNull();
  });

  it('gives legacy campaign records a logical SRD default and preserves unresolved legacy IDs', async () => {
    expect(service.readCampaign('legacy-campaign')).toMatchObject({ status: 'valid', source: 'legacy-default', binding: {
      packages: [{ packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0' }],
    } });
    const legacy = makeCharacter('unknown-character');
    legacy.species = { category: 'species', id: 'species.unknown-legacy' };
    const read = await service.readCharacter(legacy);
    expect(read).toMatchObject({ status: 'valid', binding: {
      legacyReferences: [{ id: 'species.unknown-legacy', category: 'species', path: '$.species' }], records: [],
    } });
    if (read.status !== 'valid') return;
    const resolved = await service.resolveBinding(read.binding);
    expect(resolved.binding?.legacyReferences[0].id).toBe('species.unknown-legacy');
    expect(resolved.diagnostics.map(({ code }) => code)).toContain('binding.legacy-reference-unknown');
  });

  it('binds qualified references and persists exact direct and transitive package pins in a separate sidecar', async () => {
    const dependency = pack(PACKAGE_B);
    const root = validateContentPack({ ...pack(PACKAGE_A, '1.0.0', [record('equipment', 'wand-of-dawn')]),
      dependencies: [{ packageId: PACKAGE_B, version: '1.0.0' }] });
    expect((await active.updateAvailablePackages([root, dependency])).status).toBe('applied');
    expect((await active.activate(PACKAGE_A, '1.0.0')).status).toBe('applied');
    const character = makeCharacter('custom-character');
    const before = JSON.stringify(character);
    const result = await service.bindCharacter(character, {
      packagePins: [{ packageId: PACKAGE_A, version: '1.0.0' }],
      records: [address(PACKAGE_A, 'equipment', 'wand-of-dawn')],
    });
    expect(result.status).toBe('applied');
    if (result.status !== 'applied') return;
    expect(result.binding.packages).toEqual([
      { packageId: PACKAGE_A, version: '1.0.0', role: 'direct', requiredBy: [] },
      { packageId: PACKAGE_B, version: '1.0.0', role: 'dependency', requiredBy: [{ packageId: PACKAGE_A, version: '1.0.0' }] },
      { packageId: SRD_CONTENT_PACKAGE_ID, version: '1.0.0', role: 'direct', requiredBy: [] },
    ]);
    expect(JSON.stringify(character)).toBe(before);
    expect(service.read({ kind: 'character', id: character.id })).toMatchObject({ status: 'valid', binding: result.binding });
    expect((await service.resolveBinding(result.binding)).status).toBe('resolved');
  });

  it('keeps campaign requirements independent of later account active-set changes', async () => {
    const first = pack(PACKAGE_A);
    const second = pack(PACKAGE_B);
    await active.updateAvailablePackages([first, second]);
    await active.activate(PACKAGE_A, '1.0.0');
    const child = binding('character', 'character-1', PACKAGE_A, '1.0.0');
    const created = await service.bindCampaign('campaign-1', { characterBindings: [child] });
    expect(created.status).toBe('applied');
    if (created.status !== 'applied') return;
    const before = JSON.stringify(service.read({ kind: 'campaign', id: 'campaign-1' }));
    await active.activate(PACKAGE_B, '1.0.0');
    expect(JSON.stringify(service.read({ kind: 'campaign', id: 'campaign-1' }))).toBe(before);
    expect(created.binding.packages.map(({ packageId }) => packageId)).toContain(PACKAGE_A);
    expect(created.binding.packages.map(({ packageId }) => packageId)).not.toContain(PACKAGE_B);
  });

  it('preserves unavailable exact pins and reports missing packages without selecting replacements', async () => {
    const missing = binding('character', 'missing-content', PACKAGE_A, '2.0.0', [address(PACKAGE_A, 'equipment', 'lost-item')]);
    expect((await service.save(missing)).status).toBe('applied');
    const result = await service.resolveBinding(missing);
    expect(result.status).toBe('blocked');
    expect(result.binding?.packages[0]).toMatchObject({ packageId: PACKAGE_A, version: '2.0.0' });
    expect(result.diagnostics.map(({ code }) => code)).toContain('dependency.missing');
    expect(result.diagnostics.map(({ code }) => code)).toContain('binding.reference-package-unavailable');

    await active.updateAvailablePackages([pack(PACKAGE_A, '1.0.0')]);
    const incompatible = await service.resolveBinding(missing);
    expect(incompatible.status).toBe('blocked');
    expect(incompatible.diagnostics.map(({ code }) => code)).toContain('dependency.version-incompatible');
    expect(incompatible.binding?.packages[0].version).toBe('2.0.0');
  });

  it('reports version and rules conflicts between a character and campaign', async () => {
    const character = binding('character', 'character-1', PACKAGE_A, '1.0.0');
    const campaign = binding('campaign', 'campaign-1', PACKAGE_A, '2.0.0');
    const result = await service.checkCharacterCampaignCompatibility(character, campaign);
    expect(result.status).toBe('blocked');
    expect(result.diagnostics.map(({ code }) => code)).toContain('binding.package-version-conflict');

    const incompatibleRules = { ...campaign, rulesCompatibility: { systemId: 'dnd-2024', rulesVersion: 'future rules' } };
    const rulesResult = await service.checkCharacterCampaignCompatibility(character, incompatibleRules);
    expect(rulesResult.status).toBe('incompatible');
    expect(rulesResult.diagnostics.map(({ code }) => code)).toContain('campaign.rules-mismatch');
  });

  it('isolates sidecar data by account and restores it after constructing a fresh service', async () => {
    const saved = await service.save(binding('character', 'account-owned', SRD_CONTENT_PACKAGE_ID, '1.0.0'));
    expect(saved.status).toBe('applied');
    accounts.use('Morgana 2');
    await active.refresh();
    expect(service.read({ kind: 'character', id: 'account-owned' }).status).toBe('missing');
    accounts.use('Morgana');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [
      { provide: LocalStorageService, useValue: storage },
      { provide: LocalAccountService, useValue: accounts },
      { provide: CatalogDataService, useValue: { loadSrdAdapter: async () => adapter } },
    ] });
    active = TestBed.inject(ActiveContentSetService);
    await active.refresh();
    service = TestBed.inject(ContentUsageBindingService);
    expect(service.read({ kind: 'character', id: 'account-owned' }).status).toBe('valid');
  });

  it('previews changed record revisions without changing saved pins or applying a migration', async () => {
    const oldRelease = pack(PACKAGE_A, '1.0.0', [record('equipment', 'wand-of-dawn', 1), record('equipment', 'obsolete-item')]);
    const nextRelease = pack(PACKAGE_A, '2.0.0', [record('equipment', 'wand-of-dawn', 2), record('equipment', 'new-item')]);
    await active.updateAvailablePackages([oldRelease, nextRelease]);
    const original = binding('character', 'preview-character', PACKAGE_A, '1.0.0', [address(PACKAGE_A, 'equipment', 'wand-of-dawn', 1)]);
    expect((await service.save(original)).status).toBe('applied');
    const rawBefore = localStorage.getItem(`amandoka-magicka.content-usage-bindings.${scope('Morgana')}`);
    const preview = await service.previewUpdate(original, [{ packageId: PACKAGE_A, version: '2.0.0' }]);
    expect(preview.status).toBe('blocked');
    expect(preview.changes).toContainEqual(expect.objectContaining({ kind: 'record-revision-changed', fromRevision: 1, toRevision: 2 }));
    expect(preview.changes).toContainEqual(expect.objectContaining({ kind: 'record-removed', recordId: 'obsolete-item' }));
    expect(preview.changes).toContainEqual(expect.objectContaining({ kind: 'record-added', recordId: 'new-item' }));
    expect(preview.migrationApplied).toBe(false);
    expect(preview.proposed?.packages[0].version).toBe('2.0.0');
    expect(localStorage.getItem(`amandoka-magicka.content-usage-bindings.${scope('Morgana')}`)).toBe(rawBefore);
    expect(service.read({ kind: 'character', id: 'preview-character' })).toMatchObject({ status: 'valid', binding: { packages: [{ version: '1.0.0' }] } });
  });

  it('preserves the previous bytes when a sidecar write fails and round-trips a separate export', async () => {
    const original = binding('character', 'stable', SRD_CONTENT_PACKAGE_ID, '1.0.0');
    expect((await service.save(original)).status).toBe('applied');
    const key = `amandoka-magicka.content-usage-bindings.${scope('Morgana')}`;
    const before = localStorage.getItem(key);
    const setSpy = vi.spyOn(storage, 'set').mockImplementation(() => { throw new Error('quota'); });
    expect((await service.save(binding('character', 'stable', SRD_CONTENT_PACKAGE_ID, '1.0.0', [address(SRD_CONTENT_PACKAGE_ID, 'species', 'species.human')]))).status)
      .toBe('rejected');
    expect(localStorage.getItem(key)).toBe(before);
    setSpy.mockRestore();
    const exported = service.exportBinding(original);
    const imported = await service.importBindingExport(exported, { kind: 'character', id: 'imported-copy' });
    expect(imported.status).toBe('applied');
    expect(service.read({ kind: 'character', id: 'imported-copy' })).toMatchObject({ status: 'valid', binding: { owner: { id: 'imported-copy' } } });
    const beforeImportCollision = JSON.stringify(service.read({ kind: 'character', id: 'imported-copy' }));
    expect((await service.importBindingExport(exported, { kind: 'character', id: 'imported-copy' })).status).toBe('rejected');
    expect(JSON.stringify(service.read({ kind: 'character', id: 'imported-copy' }))).toBe(beforeImportCollision);
  });

  it('preserves malformed persisted bytes and refuses to replace the damaged sidecar', async () => {
    const key = `amandoka-magicka.content-usage-bindings.${scope('Morgana')}`;
    const corrupt = JSON.stringify({ schemaVersion: 1, payload: { format: 'wrong', schemaVersion: 999, bindings: [] } });
    localStorage.setItem(key, corrupt);
    expect(service.read({ kind: 'character', id: 'character-1' }).status).toBe('invalid');
    expect((await service.save(binding('character', 'new', SRD_CONTENT_PACKAGE_ID, '1.0.0'))).status).toBe('rejected');
    expect(localStorage.getItem(key)).toBe(corrupt);
  });
});
