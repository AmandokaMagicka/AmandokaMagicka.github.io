import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CATALOG_CATEGORIES, CATALOG_LOCALES, CatalogCategory, CatalogFile, CatalogLocale, CatalogLocaleBundle, CatalogManifest, DEFAULT_CATALOG_LOCALE, validateCatalogFile, validateCatalogLocale, validateCatalogManifest, validateCatalogReferences } from '../../../engine/catalog/catalog-types';
import { SrdCatalogAdapter } from '../../../engine/catalog/srd-content-pack';
import { PublicDataService } from './public-data.service';

@Injectable({ providedIn: 'root' })
export class CatalogDataService {
  private readonly publicData = inject(PublicDataService);
  /** Static catalog files are immutable for this app version; keep one validated copy and retry failed loads. */
  private catalogBundlePromise?: Promise<{ manifest: CatalogManifest; catalogs: ReadonlyMap<CatalogCategory, CatalogFile> }>;
  private srdAdapterPromise?: Promise<SrdCatalogAdapter>;
  private readonly localePromises = new Map<CatalogLocale, Promise<CatalogLocaleBundle>>();

  async loadBundle(locale: CatalogLocale = DEFAULT_CATALOG_LOCALE): Promise<{ manifest: CatalogManifest; catalogs: ReadonlyMap<CatalogCategory, CatalogFile>; locale: CatalogLocaleBundle }> {
    if (!(CATALOG_LOCALES as readonly string[]).includes(locale)) throw new Error(`Localidade não suportada: ${locale}.`);
    const [bundle, translations] = await Promise.all([this.loadCatalogBundle(), this.loadLocaleBundle(locale)]);
    return { ...bundle, locale: translations };
  }

  private loadCatalogBundle(): Promise<{ manifest: CatalogManifest; catalogs: ReadonlyMap<CatalogCategory, CatalogFile> }> {
    if (this.catalogBundlePromise) return this.catalogBundlePromise;
    const bundle = this.fetchCatalogBundle();
    this.catalogBundlePromise = bundle;
    void bundle.catch(() => { if (this.catalogBundlePromise === bundle) this.catalogBundlePromise = undefined; });
    return bundle;
  }

  private loadLocaleBundle(locale: CatalogLocale): Promise<CatalogLocaleBundle> {
    const cached = this.localePromises.get(locale);
    if (cached) return cached;
    const translations = firstValueFrom(this.publicData.loadCatalogJson<unknown>(`locales/${locale}.json`))
      .then(validateCatalogLocale)
      .then((bundle) => {
        if (bundle.locale !== locale) throw new Error(`Arquivo de localidade incompatível: ${locale}.`);
        return bundle;
      });
    this.localePromises.set(locale, translations);
    void translations.catch(() => { if (this.localePromises.get(locale) === translations) this.localePromises.delete(locale); });
    return translations;
  }

  private async fetchCatalogBundle(): Promise<{ manifest: CatalogManifest; catalogs: ReadonlyMap<CatalogCategory, CatalogFile> }> {
    const manifest = validateCatalogManifest(await firstValueFrom(this.publicData.loadCatalogJson<unknown>('manifest.json')));
    const files = await Promise.all(CATALOG_CATEGORIES.flatMap((category) => {
      const entry = manifest.catalogs[category];
      if (!entry) return [];
      return [firstValueFrom(this.publicData.loadCatalogJson<unknown>(entry.path)).then((data) => {
        const file = validateCatalogFile(data, category);
        if (file.records.length !== entry.count) throw new Error(`Quantidade declarada divergente no catálogo ${category}.`);
        return file;
      })];
    }));
    validateCatalogReferences(files);
    return { manifest, catalogs: new Map(files.map((file) => [file.category, file])) };
  }

  async loadAll(): Promise<ReadonlyMap<CatalogCategory, CatalogFile>> {
    return (await this.loadCatalogBundle()).catalogs;
  }

  /** Provides the package projection on demand while preserving legacy catalog consumers. */
  loadSrdAdapter(): Promise<SrdCatalogAdapter> {
    if (this.srdAdapterPromise) return this.srdAdapterPromise;
    const adapter = this.loadCatalogBundle().then(({ manifest, catalogs }) => new SrdCatalogAdapter(manifest, catalogs));
    this.srdAdapterPromise = adapter;
    void adapter.catch(() => { if (this.srdAdapterPromise === adapter) this.srdAdapterPromise = undefined; });
    return adapter;
  }

  async load(category: CatalogCategory): Promise<CatalogFile> {
    const manifest = validateCatalogManifest(await firstValueFrom(this.publicData.loadCatalogJson<unknown>('manifest.json')));
    const entry = manifest.catalogs[category];
    if (!entry) throw new Error(`Catálogo não disponível: ${category}.`);
    const file = validateCatalogFile(await firstValueFrom(this.publicData.loadCatalogJson<unknown>(entry.path)), category);
    if (file.records.length !== entry.count) throw new Error(`Quantidade declarada divergente no catálogo ${category}.`);
    return file;
  }
}
