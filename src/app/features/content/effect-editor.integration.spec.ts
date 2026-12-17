import { TestBed } from '@angular/core/testing';
import { ContentPack, ContentPackRecord, SafeJsonObject, SafeJsonValue } from '../../../engine/catalog/content-pack-schema';
import { SRD_CONTENT_PACKAGE_ID } from '../../../engine/catalog/legacy-id-aliases';
import { CatalogDataService } from '../../core/services/catalog-data.service';
import { LocalContentPackService } from '../../core/content/local-content-pack.service';
import { LocalAccountService } from '../../core/profile/local-account.service';
import { LocalStorageService } from '../../core/storage/local-storage.service';
import { EXCLUSIVE_DATA_LOCK_PROVIDER } from '../../core/storage/exclusive-data-lock';
import { createDefaultEffect, inspectHomebrewEffects } from './effect-editor.component';

const PACKAGE_ID = 'urn:amandoka:content-pack:44444444-4444-4444-8444-444444444444';
const SRD: ContentPack = {
  format: 'amandoka-magicka.content-pack', schemaVersion: 1, kind: 'content', id: SRD_CONTENT_PACKAGE_ID,
  version: '1.0.0', name: 'D&D — SRD 5.2.1', authors: ['Wizards of the Coast LLC'],
  rulesCompatibility: { systemId: 'dnd-2024', rulesVersion: 'SRD 5.2.1', engineApi: { minimum: 1, maximumExclusive: 2 } },
  dependencies: [], records: [],
};

class FakeAccounts {
  account = { nickname: 'Morgana', createdAt: '2026-12-15T10:00:00.000Z' };
}

describe('reusable effect package round-trip', () => {
  let service: LocalContentPackService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [
      LocalStorageService,
      { provide: LocalAccountService, useValue: new FakeAccounts() },
      { provide: CatalogDataService, useValue: { loadSrdAdapter: async () => ({ contentPack: SRD }) } },
      { provide: EXCLUSIVE_DATA_LOCK_PROVIDER, useValue: {
        supportsCrossContext: false,
        request: async <T>(_name: string, task: () => T | Promise<T>) => task(),
      } },
    ] });
    service = TestBed.inject(LocalContentPackService);
  });

  afterEach(() => TestBed.resetTestingModule());

  it('saves, reopens and exports v1 declarations with references and legacy operations unchanged', async () => {
    const pack = service.createDraft('Morgana');
    pack.id = PACKAGE_ID;
    pack.name = 'Compêndio lunar';
    const effect = createDefaultEffect('senda-lunar');
    effect.operations = [{ op: 'progression', level: 2, grants: [{
      packageId: PACKAGE_ID, category: 'species', recordId: 'moonborn', revision: 1, relation: 'grants',
    }] }];
    pack.records = [
      record('moonborn', 'species', { traits: ['visão noturna'] }),
      { ...record('lunar-path', 'feats', mechanics({ homebrewEffects: json([effect]), notes: { source: 'caderno' } })), behavior: 'declarative',
        effects: [{ op: 'modifier', target: 'speed', amount: 5 }] as ContentPackRecord['effects'] },
    ];
    const expected = JSON.parse(JSON.stringify(pack)) as ContentPack;
    expect(inspectHomebrewEffects(pack)).toEqual([]);

    const save = await service.saveRelease(pack);
    expect(save.status, JSON.stringify(save.diagnostics)).toBe('applied');
    const reopened = service.load().packages.find((entry) => entry.pack.id === PACKAGE_ID)?.pack;
    expect(reopened).toBeDefined();
    expect(JSON.parse(service.exportJson(reopened!))).toEqual(expected);
    expect(reopened!.records[1].mechanics).toEqual(expected.records[1].mechanics);
    expect(reopened!.records[1].effects).toEqual(expected.records[1].effects);
  });

  it('returns contextual diagnostics for invalid DSL nested in otherwise safe package mechanics', async () => {
    const pack = service.createDraft('Morgana');
    const invalid = { ...createDefaultEffect('efeito-invalido'), schemaVersion: 2 };
    pack.records = [record('lunar-path', 'feats', mechanics({ homebrewEffects: json([invalid]) }))];

    expect(inspectHomebrewEffects(pack)).toMatchObject([{
      recordId: 'lunar-path', recordName: 'lunar-path', effectId: 'efeito-invalido', code: 'version.unsupported',
      path: '$.records[0].mechanics.homebrewEffects[0].schemaVersion',
    }]);
  });
});

function record(
  id: string, category: ContentPackRecord['category'], mechanics: ContentPackRecord['mechanics'] = {},
): ContentPackRecord {
  return { id, category, revision: 1, name: id, mechanics, references: [], behavior: 'descriptive', effects: [] };
}

function json(value: unknown): SafeJsonValue { return JSON.parse(JSON.stringify(value)) as SafeJsonValue; }
function mechanics(value: Record<string, unknown>): SafeJsonObject { return json(value) as SafeJsonObject; }
