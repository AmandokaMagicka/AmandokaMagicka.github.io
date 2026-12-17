import { TestBed } from '@angular/core/testing';
import { ContentPack, ContentPackRecord } from '../../../engine/catalog/content-pack-schema';
import { SRD_CONTENT_PACKAGE_ID } from '../../../engine/catalog/legacy-id-aliases';
import { CatalogDataService } from '../../core/services/catalog-data.service';
import { LocalContentPackService } from '../../core/content/local-content-pack.service';
import { LocalAccountService } from '../../core/profile/local-account.service';
import { ContentPackLibraryPage } from './content-pack-library-page';

const PACKAGE_ID = 'urn:amandoka:content-pack:11111111-1111-4111-8111-111111111111';
const SRD: ContentPack = {
  format: 'amandoka-magicka.content-pack', schemaVersion: 1, kind: 'content', id: SRD_CONTENT_PACKAGE_ID,
  version: '1.0.0', name: 'D&D — SRD 5.2.1', authors: ['Wizards of the Coast LLC'],
  rulesCompatibility: { systemId: 'dnd-2024', rulesVersion: 'SRD 5.2.1', engineApi: { minimum: 1, maximumExclusive: 2 } },
  dependencies: [], records: [],
};

describe('catalog records in the package editor', () => {
  const saveRelease = vi.fn();
  const validate = vi.fn();
  let fixture: ReturnType<typeof TestBed.createComponent<ContentPackLibraryPage>>;

  beforeEach(async () => {
    const validation = {
      report: { structurallyValid: true, structuralStatus: 'valid', referenceStatus: 'resolved', diagnostics: [] },
      resolutionReady: true, diagnostics: [],
    };
    saveRelease.mockReset();
    validate.mockReset().mockResolvedValue(validation);
    const service = {
      load: () => ({ status: 'ready', accountScope: 'test-account', packages: [], diagnostics: [], persisted: false }),
      validate,
      saveRelease,
      createDraft: () => mutablePack([]),
      exportJson: (value: unknown) => JSON.stringify(value),
    };
    await TestBed.configureTestingModule({ imports: [ContentPackLibraryPage], providers: [
      { provide: LocalContentPackService, useValue: service },
      { provide: CatalogDataService, useValue: { loadSrdAdapter: async () => ({ contentPack: SRD }) } },
      { provide: LocalAccountService, useValue: {
        activeNickname: 'Morgana', experienceMode: 'standard', signedIn: true,
        account: { nickname: 'Morgana', createdAt: '2026-12-15T10:00:00.000Z' },
        onSessionChange: () => () => undefined,
      } },
    ] }).compileComponents();
    fixture = TestBed.createComponent(ContentPackLibraryPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => TestBed.resetTestingModule());

  it('rejects a package save when a qualified local reference target is missing', async () => {
    const page = fixture.componentInstance;
    const broken: ContentPackRecord = {
      ...record('spellbook', 'equipment', {}),
      references: [{ packageId: PACKAGE_ID, category: 'spells', recordId: 'missing-spell', revision: 1, relation: 'related' }],
    };
    page.editor = mutablePack([broken]);
    page.dirty = true;

    await page.savePackage();

    expect(page.error).toContain('não existe');
    expect(saveRelease).not.toHaveBeenCalled();
  });

  it('rejects an import with a broken internal reference without changing the draft', async () => {
    const page = fixture.componentInstance;
    page.editor = mutablePack([]);
    const incoming = { ...mutablePack([{
      ...record('wand', 'equipment', {}),
      references: [{ packageId: 'urn:amandoka:content-pack:22222222-2222-4222-8222-222222222222',
        category: 'spells', recordId: 'missing-spell', revision: 1, relation: 'related' as const }],
    }]), id: 'urn:amandoka:content-pack:22222222-2222-4222-8222-222222222222' };

    await page.importRecordPackage(incoming);

    expect(page.error).toContain('não existe');
    expect(page.editor?.records).toEqual([]);
  });
});

function mutablePack(records: ContentPackRecord[]): any {
  return {
    format: 'amandoka-magicka.content-pack', schemaVersion: 1, kind: 'content', id: PACKAGE_ID,
    version: '0.1.0', name: 'Pacote de teste', authors: ['Morgana'],
    rulesCompatibility: { systemId: 'dnd-2024', rulesVersion: 'SRD 5.2.1', engineApi: { minimum: 1, maximumExclusive: 2 } },
    dependencies: [], records,
  };
}

function record(id: string, category: ContentPackRecord['category'], mechanics: ContentPackRecord['mechanics']): ContentPackRecord {
  return { id, category, revision: 1, name: id, mechanics, references: [], behavior: 'descriptive', effects: [] };
}
