import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CatalogDataService } from './catalog-data.service';
import { CATALOG_LOCALES, DEFAULT_CATALOG_LOCALE } from '../../../engine/catalog/catalog-types';
import { PUBLIC_DATA_BASE_URL } from './public-data.service';

const manifest = {
  formatVersion: 1,
  sourceVersion: 'SRD 5.2.1',
  catalogs: {
    classes: { path: 'character/classes.json', count: 1 },
    subclasses: { path: 'character/subclasses.json', count: 1 },
  },
};
const record = (id: string, category: string, relationships: string[] = []) => ({
  id, name: id, category, mechanics: {}, source: { documentId: 'srd-5.2.1', reference: 'https://www.dndbeyond.com/srd' }, relationships, execution: 'pending',
});

describe('CatalogDataService', () => {
  let service: CatalogDataService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: PUBLIC_DATA_BASE_URL, useValue: null }] });
    service = TestBed.inject(CatalogDataService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { http.verify(); TestBed.resetTestingModule(); });

  it('defines Brazilian Portuguese as the default catalog locale and keeps US English available', () => {
    expect(DEFAULT_CATALOG_LOCALE).toBe('pt-BR');
    expect(CATALOG_LOCALES).toContain('en-US');
  });

  it('loads bundled local catalog files and validates their references and declared counts', async () => {
    const promise = service.loadBundle();
    http.expectOne('http://localhost:3000/data/manifest.json').flush(manifest);
    await Promise.resolve();
    http.expectOne('http://localhost:3000/data/character/classes.json').flush({ formatVersion: 1, category: 'classes', records: [record('classes.wizard', 'classes')] });
    http.expectOne('http://localhost:3000/data/character/subclasses.json').flush({ formatVersion: 1, category: 'subclasses', records: [record('subclasses.evoker', 'subclasses', ['classes.wizard'])] });
    http.expectOne('http://localhost:3000/data/locales/pt-BR.json').flush({formatVersion:1,locale:'pt-BR',categoryLabels:{classes:'Classes'},translations:{'classes.wizard':'Mago'}});
    const catalogs = await promise;
    expect(catalogs.catalogs.get('subclasses')?.records[0].relationships).toEqual(['classes.wizard']);
    expect(catalogs.manifest.sourceVersion).toBe('SRD 5.2.1');
    expect(catalogs.locale.locale).toBe('pt-BR');
    expect(catalogs.locale.translations['classes.wizard']).toBe('Mago');

    const reused = await service.loadBundle();
    expect(reused.manifest).toBe(catalogs.manifest);
    expect(reused.catalogs).toBe(catalogs.catalogs);
    expect(reused.locale).toBe(catalogs.locale);
  });

  it('loads the requested English locale and rejects unsupported locales', async () => {
    await expect(service.loadBundle('fr-FR' as 'pt-BR')).rejects.toThrow('Localidade não suportada');
    const promise=service.loadBundle('en-US');
    http.expectOne('http://localhost:3000/data/manifest.json').flush(manifest);
    await Promise.resolve();
    http.expectOne('http://localhost:3000/data/character/classes.json').flush({formatVersion:1,category:'classes',records:[record('classes.wizard','classes')]});
    http.expectOne('http://localhost:3000/data/character/subclasses.json').flush({formatVersion:1,category:'subclasses',records:[record('subclasses.evoker','subclasses',['classes.wizard'])]});
    http.expectOne('http://localhost:3000/data/locales/en-US.json').flush({formatVersion:1,locale:'en-US',categoryLabels:{classes:'Classes'},translations:{}});
    expect((await promise).locale.locale).toBe('en-US');
  });

  it('rejects unsupported manifest versions, count mismatches and missing references', async () => {
    const versionPromise = service.load('classes');
    http.expectOne('http://localhost:3000/data/manifest.json').flush({ ...manifest, formatVersion: 2 });
    await expect(versionPromise).rejects.toThrow();

    const countPromise = service.load('classes');
    http.expectOne('http://localhost:3000/data/manifest.json').flush(manifest);
    await Promise.resolve();
    http.expectOne('http://localhost:3000/data/character/classes.json').flush({ formatVersion: 1, category: 'classes', records: [] });
    await expect(countPromise).rejects.toThrow('Quantidade declarada divergente');

    const referencePromise = service.loadAll();
    http.expectOne('http://localhost:3000/data/manifest.json').flush(manifest);
    await Promise.resolve();
    http.expectOne('http://localhost:3000/data/character/classes.json').flush({ formatVersion: 1, category: 'classes', records: [record('classes.wizard', 'classes')] });
    http.expectOne('http://localhost:3000/data/character/subclasses.json').flush({ formatVersion: 1, category: 'subclasses', records: [record('subclasses.evoker', 'subclasses', ['classes.missing'])] });
    await expect(referencePromise).rejects.toThrow('classes.missing');
  });

  it('reports missing static files and invalid JSON contracts', async () => {
    const missing = service.load('classes');
    http.expectOne('http://localhost:3000/data/manifest.json').flush(manifest);
    await Promise.resolve();
    http.expectOne('http://localhost:3000/data/character/classes.json').flush('missing', { status: 404, statusText: 'Not Found' });
    await expect(missing).rejects.toBeTruthy();

    const invalid = service.load('classes');
    http.expectOne('http://localhost:3000/data/manifest.json').flush(manifest);
    await Promise.resolve();
    http.expectOne('http://localhost:3000/data/character/classes.json').flush({ formatVersion: 1, category: 'classes', records: [record('bad id', 'classes')] });
    await expect(invalid).rejects.toThrow();
  });
});
