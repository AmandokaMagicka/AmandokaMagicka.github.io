import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { validateCatalogFile } from '../../../engine/catalog/catalog-types';
import { MiniatureCatalog, validateMiniatureCatalog } from '../../../engine/characters/miniature-catalog';
import { applyMiniatureAssetStudioConfig, emptyMiniatureAssetStudioConfig, MiniatureAssetStudioConfig, validateMiniatureAssetStudioConfig } from '../../../engine/characters/miniature-asset-studio';
import { PublicDataService } from '../services/public-data.service';
import { LocalStorageService } from '../storage/local-storage.service';

@Injectable({ providedIn: 'root' })
export class MiniatureCatalogService {
  private readonly publicData = inject(PublicDataService);
  private readonly storage = inject(LocalStorageService);
  private readonly studioKey = 'amandoka.miniature-asset-studio.v1';
  private catalogPromise?: Promise<MiniatureCatalog>;
  private configPromise?: Promise<{ catalog: MiniatureCatalog; config: MiniatureAssetStudioConfig }>;

  load(): Promise<MiniatureCatalog> {
    this.catalogPromise ??= this.loadStudioCatalog().then(({ catalog }) => catalog).catch((error: unknown) => {
      this.catalogPromise = undefined;
      throw error;
    });
    return this.catalogPromise;
  }

  async loadStudioConfig(): Promise<MiniatureAssetStudioConfig> { return (await this.loadStudioCatalog()).config; }
  loadSourceCatalog(): Promise<MiniatureCatalog> { return this.loadCatalog(); }

  async saveStudioConfig(value: unknown): Promise<MiniatureCatalog> {
    const { catalog } = await this.loadBaseCatalog();
    const config = validateMiniatureAssetStudioConfig(value, catalog);
    const existing = this.storage.inspect<unknown>(this.studioKey);
    if (existing.status === 'invalid' || existing.status === 'incompatible' || existing.status === 'unavailable') {
      throw new Error('O armazenamento local do Estúdio está inválido ou indisponível; exporte ou restaure a configuração antes de salvar.');
    }
    this.storage.set(this.studioKey, config);
    this.configPromise = Promise.resolve({ catalog: applyMiniatureAssetStudioConfig(catalog, config), config });
    this.catalogPromise = undefined;
    return applyMiniatureAssetStudioConfig(catalog, config);
  }

  async importStudioConfig(json: string): Promise<MiniatureCatalog> {
    let value: unknown;
    try { value = JSON.parse(json); } catch { throw new Error('O arquivo não contém JSON válido.'); }
    return this.saveStudioConfig(value);
  }

  async exportStudioConfig(): Promise<string> {
    return JSON.stringify(await this.loadStudioConfig(), null, 2);
  }

  async resetStudioConfig(): Promise<MiniatureCatalog> {
    const { catalog } = await this.loadBaseCatalog();
    const existing = this.storage.inspect<unknown>(this.studioKey);
    if (existing.status === 'invalid' || existing.status === 'incompatible' || existing.status === 'unavailable') {
      throw new Error('O armazenamento local do Estúdio está inválido ou indisponível.');
    }
    this.storage.remove(this.studioKey);
    this.configPromise = Promise.resolve({ catalog, config: emptyMiniatureAssetStudioConfig(catalog) });
    this.catalogPromise = undefined;
    return catalog;
  }

  private loadStudioCatalog(): Promise<{ catalog: MiniatureCatalog; config: MiniatureAssetStudioConfig }> {
    this.configPromise ??= this.loadBaseCatalog().then(({ catalog }) => {
      const stored = this.storage.inspect<unknown>(this.studioKey);
      if (stored.status === 'missing') return { catalog, config: emptyMiniatureAssetStudioConfig(catalog) };
      if (stored.status !== 'valid') throw new Error('A configuração persistente do Estúdio não pode ser lida sem risco de perder os dados existentes.');
      const config = validateMiniatureAssetStudioConfig(stored.payload, catalog);
      return { catalog: applyMiniatureAssetStudioConfig(catalog, config), config };
    }).catch((error: unknown) => { this.configPromise = undefined; throw error; });
    return this.configPromise;
  }

  private loadBaseCatalog(): Promise<{ catalog: MiniatureCatalog }> {
    return this.loadCatalog().then((catalog) => ({ catalog }));
  }

  private async loadCatalog(): Promise<MiniatureCatalog> {
    const mechanicalCategories = ['equipment', 'weapons', 'armor', 'shields', 'tools'] as const;
    const [rawMiniatures, rawSpecies, ...rawEquipment] = await Promise.all([
      firstValueFrom(this.publicData.loadCatalogJson<unknown>('character/miniature-components.json')),
      firstValueFrom(this.publicData.loadCatalogJson<unknown>('character/species.json')),
      ...mechanicalCategories.map((category) => firstValueFrom(this.publicData.loadCatalogJson<unknown>(`equipment/${category}.json`))),
    ]);
    const speciesCatalog = validateCatalogFile(rawSpecies, 'species');
    const equipmentRefs = new Set(rawEquipment.flatMap((rawCatalog, index) =>
      validateCatalogFile(rawCatalog, mechanicalCategories[index]).records.map((record) => `${record.category}:${record.id}`)));
    return validateMiniatureCatalog(rawMiniatures, { speciesIds: new Set(speciesCatalog.records.map((record) => record.id)), equipmentRefs });
  }
}
