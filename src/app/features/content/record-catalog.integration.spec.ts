import { TestBed } from '@angular/core/testing';
import { ContentPack, ContentPackRecord } from '../../../engine/catalog/content-pack-schema';
import { SRD_CONTENT_PACKAGE_ID } from '../../../engine/catalog/legacy-id-aliases';
import { SrdCatalogAdapter } from '../../../engine/catalog/srd-content-pack';
import { LocalAccountService } from '../../core/profile/local-account.service';
import { LocalStorageService } from '../../core/storage/local-storage.service';
import { EXCLUSIVE_DATA_LOCK_PROVIDER } from '../../core/storage/exclusive-data-lock';
import { CatalogDataService } from '../../core/services/catalog-data.service';
import { LocalContentPackService } from '../../core/content/local-content-pack.service';
import { mergeImportedPackRecords } from '../../core/content/record-catalog.service';

const SRD = {
  format: 'amandoka-magicka.content-pack', schemaVersion: 1, kind: 'content', id: SRD_CONTENT_PACKAGE_ID,
  version: '1.0.0', name: 'D&D — SRD 5.2.1', authors: ['Wizards of the Coast LLC'],
  rulesCompatibility: { systemId: 'dnd-2024', rulesVersion: 'SRD 5.2.1', engineApi: { minimum: 1, maximumExclusive: 2 } },
  dependencies: [], records: [],
} as ContentPack;

class FakeAccounts {
  account = { nickname: 'Morgana', createdAt: '2026-12-15T10:00:00.000Z' };
}

describe('catalog record package integration', () => {
  let service: LocalContentPackService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [
      LocalStorageService,
      { provide: LocalAccountService, useValue: new FakeAccounts() },
      { provide: CatalogDataService, useValue: { loadSrdAdapter: async () => ({ contentPack: SRD } as SrdCatalogAdapter) } },
      { provide: EXCLUSIVE_DATA_LOCK_PROVIDER, useValue: {
        supportsCrossContext: false,
        request: async <T>(_name: string, task: () => T | Promise<T>) => task(),
      } },
    ] });
    service = TestBed.inject(LocalContentPackService);
  });

  afterEach(() => TestBed.resetTestingModule());

  it('imports records, saves, reopens and exports every typed field and internal reference unchanged', async () => {
    const source = service.createDraft('Morgana');
    source.name = 'Bestiário da Lua';
    source.records = [
      record('moonborn', 'species', { speed: 30, traits: ['lunar', 'keen-senses'], senses: { darkvision: 60 } }),
      { ...record('moonborn-guide', 'backgrounds', { skills: ['survival', 'insight'] }),
        description: 'Guia de um povo noturno.',
        source: { documentId: 'caderno-lunar', reference: 'capítulo 2', section: 'Vigília', page: 12 },
        references: [{ packageId: source.id, category: 'species', recordId: 'moonborn', revision: 1, relation: 'requires' }],
      },
    ];
    const sourceFile = service.exportJson(source);
    const imported: ContentPack = JSON.parse(sourceFile) as ContentPack;
    const target = service.createDraft('Morgana');
    target.name = 'Compêndio pessoal';
    const merged = mergeImportedPackRecords(target, imported);

    expect((await service.saveRelease(merged)).status).toBe('applied');
    const reopened = service.load().packages[0].pack;
    const exported = JSON.parse(service.exportJson(reopened)) as ContentPack;

    expect(exported.records).toHaveLength(2);
    expect(exported.records[0].mechanics).toEqual({ speed: 30, traits: ['lunar', 'keen-senses'], senses: { darkvision: 60 } });
    expect(exported.records[1]).toMatchObject({
      description: 'Guia de um povo noturno.', source: { documentId: 'caderno-lunar', reference: 'capítulo 2', section: 'Vigília', page: 12 },
      references: [{ packageId: target.id, category: 'species', recordId: 'moonborn', revision: 1, relation: 'requires' }],
    });
    expect(JSON.parse(service.exportJson(reopened))).toEqual(reopened);
  });
});

function record(id: string, category: ContentPackRecord['category'], mechanics: ContentPackRecord['mechanics']): ContentPackRecord {
  return { id, category, revision: 1, name: id, mechanics, references: [], behavior: 'descriptive', effects: [] };
}
