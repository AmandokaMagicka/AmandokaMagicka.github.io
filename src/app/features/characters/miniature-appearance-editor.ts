import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CharacterMiniatureAppearance, MiniatureComponentType, createCharacterMiniatureAppearance } from '../../../engine/characters/miniature-appearance';
import { CharacterRecord } from '../../../engine/characters/character';
import { MiniatureCatalog, MiniatureCatalogComponent, getMiniatureComponents } from '../../../engine/characters/miniature-catalog';
import { reconcileMiniatureEquipment, UnrepresentedMiniatureEquipment } from '../../../engine/characters/miniature-equipment';
import { getCompatibleMiniatureComponents, PersonalizableMiniatureCategory, reconcileMiniatureAppearance,
  removeMiniatureComponent, restoreDefaultMiniatureAppearance, selectMiniatureBodyType,
  selectMiniatureColorVariant, selectMiniatureComponent } from '../../../engine/characters/miniature-personalization';
import { MiniatureCompositionComponent } from '../../shared/components/miniature-composition/miniature-composition';

interface AppearanceCategory { id: MiniatureComponentType; label: string; description: string; }

@Component({
  selector: 'app-miniature-appearance-editor',
  standalone: true,
  imports: [FormsModule, MiniatureCompositionComponent],
  templateUrl: './miniature-appearance-editor.html',
  styleUrl: './miniature-appearance-editor.css',
})
export class MiniatureAppearanceEditorComponent implements OnChanges {
  @Input({ required: true }) character!: CharacterRecord;
  @Input({ required: true }) catalog!: MiniatureCatalog;
  @Input() equipmentLabels: Partial<Record<UnrepresentedMiniatureEquipment['slot'], string>> = {};
  @Input() saving = false;
  @Output() readonly saved = new EventEmitter<CharacterMiniatureAppearance>();
  @Output() readonly cancelled = new EventEmitter<void>();

  readonly categories: readonly AppearanceCategory[] = [
    { id: 'body', label: 'Corpo', description: 'Base e tipo corporal' },
    { id: 'skin-tone', label: 'Pele', description: 'Tom e variações de cor' },
    { id: 'face', label: 'Rosto', description: 'Traços faciais' },
    { id: 'eyes', label: 'Olhos', description: 'Formato e cor dos olhos' },
    { id: 'eyebrows', label: 'Sobrancelhas', description: 'Formato e estilo das sobrancelhas' },
    { id: 'nose', label: 'Nariz', description: 'Formato do nariz' },
    { id: 'mouth', label: 'Boca', description: 'Formato e expressão da boca' },
    { id: 'hair', label: 'Cabelo', description: 'Estilos e cores' },
    { id: 'beard', label: 'Barba', description: 'Estilos de barba' },
    { id: 'species-trait', label: 'Espécie', description: 'Traços visuais da espécie' },
    { id: 'clothing', label: 'Roupas', description: 'Vestuário estético' },
    { id: 'armor', label: 'Armadura', description: 'Armadura equipada' },
    { id: 'weapon', label: 'Armas', description: 'Armas equipadas' },
    { id: 'shield', label: 'Escudos', description: 'Escudos equipados' },
    { id: 'accessory', label: 'Acessórios', description: 'Detalhes estéticos' },
  ];
  appearance: CharacterMiniatureAppearance = createCharacterMiniatureAppearance();
  activeCategory: MiniatureComponentType = 'body';
  error = '';
  searchQuery = '';
  private history: CharacterMiniatureAppearance[] = [createCharacterMiniatureAppearance()];
  private historyIndex = 0;

  ngOnChanges(): void {
    if (!this.character || !this.catalog) return;
    try {
      const base = this.character.miniatureAppearance ?? createCharacterMiniatureAppearance();
      let normalized = reconcileMiniatureAppearance(base, this.catalog, this.character.species?.id);
      if (!normalized.layers.some((layer) => layer.component === 'body')) {
        normalized = restoreDefaultMiniatureAppearance(this.catalog, this.character.species?.id, normalized.bodyTypeId);
      }
      this.appearance = this.withEquippedItems(normalized);
      this.history = [structuredClone(this.appearance)];
      this.historyIndex = 0;
      this.error = '';
    } catch (error) {
      this.appearance = createCharacterMiniatureAppearance();
      this.history = [structuredClone(this.appearance)];
      this.historyIndex = 0;
      this.error = error instanceof Error ? error.message : 'Não foi possível carregar a aparência salva.';
    }
  }

  get speciesId(): string { return this.character.species?.id ?? '__unknown_species__'; }
  get bodyTypeId(): string { return this.appearance.bodyTypeId ?? this.catalog.bodyTypes[0]?.id ?? ''; }
  get selectedLayer(): CharacterMiniatureAppearance['layers'][number] | undefined {
    return this.appearance.layers.find((layer) => layer.component === this.activeCategory);
  }
  get selectedComponent(): MiniatureCatalogComponent | undefined {
    const id = this.selectedLayer?.asset.id;
    return id ? getMiniatureComponents(this.catalog).find((component) => component.id === id) : undefined;
  }
  get compatibleIds(): ReadonlySet<string> {
    if (!this.isSelectableCategory(this.activeCategory)) return new Set();
    return new Set(getCompatibleMiniatureComponents(this.appearance, this.catalog, this.activeCategory,
      this.character.species?.id, this.bodyTypeId).map((component) => component.id));
  }
  get visibleComponents(): MiniatureCatalogComponent[] {
    if (!this.isSelectableCategory(this.activeCategory) || this.activeCategory === 'skin-tone') return [];
    const query = this.searchQuery.trim().toLocaleLowerCase('pt-BR');
    return getMiniatureComponents(this.catalog, this.activeCategory).filter((component) => !query
      || `${component.name} ${component.id}`.toLocaleLowerCase('pt-BR').includes(query));
  }
  get bodyLayer(): CharacterMiniatureAppearance['layers'][number] | undefined {
    return this.appearance.layers.find((layer) => layer.component === 'body');
  }
  get bodyComponent(): MiniatureCatalogComponent | undefined {
    const id = this.bodyLayer?.asset.id;
    return id ? getMiniatureComponents(this.catalog, 'body').find((item) => item.id === id) : undefined;
  }
  get skinColorVariants(): NonNullable<MiniatureCatalogComponent['colorVariants']> {
    return this.bodyComponent?.colorVariants ?? [];
  }
  get currentSkinColor(): string { return this.bodyLayer?.colors?.['skin'] ?? this.bodyComponent?.colorSlots?.['skin'] ?? '#ffb46f'; }
  get customColorSlot(): 'skin' | 'iris' | null {
    if (this.activeCategory === 'skin-tone' && this.bodyComponent?.colorSlots?.['skin']) return 'skin';
    if (this.activeCategory === 'eyes' && this.selectedComponent?.colorSlots?.['iris']) return 'iris';
    return null;
  }
  get customColorValue(): string {
    const slot = this.customColorSlot;
    if (!slot) return '#ffffff';
    const layer = slot === 'skin' ? this.bodyLayer : this.selectedLayer;
    const component = slot === 'skin' ? this.bodyComponent : this.selectedComponent;
    return layer?.colors?.[slot] ?? component?.colorSlots?.[slot] ?? '#ffffff';
  }
  get canUndo(): boolean { return this.historyIndex > 0; }
  get canRedo(): boolean { return this.historyIndex < this.history.length - 1; }
  get activeBodyTypeName(): string {
    return this.catalog.bodyTypes.find((type) => type.id === this.bodyTypeId)?.name ?? 'Tipo não disponível';
  }
  get hasBodyArtwork(): boolean {
    return this.appearance.layers.some((layer) => layer.component === 'body'
      && this.catalog.categories.body.some((component) => component.id === layer.asset.id && component.artworkStatus === 'available'));
  }
  get equipmentRows(): Array<{ slot: UnrepresentedMiniatureEquipment['slot']; label: string; component?: MiniatureCatalogComponent }> {
    const slots: UnrepresentedMiniatureEquipment['slot'][] = ['armor', 'shield', 'mainHand', 'offHand'];
    return slots.flatMap((slot) => {
      const reference = this.character.equipment[slot];
      if (!reference) return [];
      const category: MiniatureComponentType = slot === 'armor' ? 'armor' : slot === 'shield' ? 'shield' : 'weapon';
      const component = getMiniatureComponents(this.catalog, category).find((candidate) =>
        candidate.equipmentRefs?.some((item) => item.category === reference.category && item.id === reference.id));
      return [{ slot, label: this.equipmentLabels[slot] ?? reference.id, component }];
    });
  }

  selectCategory(category: MiniatureComponentType): void { this.activeCategory = category; }
  categoryLabel(category: MiniatureComponentType): string { return this.categories.find((item) => item.id === category)?.label ?? category; }
  categoryDescription(category: MiniatureComponentType): string { return this.categories.find((item) => item.id === category)?.description ?? ''; }
  slotLabel(slot: UnrepresentedMiniatureEquipment['slot']): string {
    return ({ armor: 'Armadura', shield: 'Escudo', mainHand: 'Mão principal', offHand: 'Mão secundária' })[slot];
  }
  firstColor(colors: Record<string, string>): string { return Object.values(colors)[0] ?? '#d0ad70'; }
  colorVariantSelected(colors: Record<string, string>): boolean {
    const current = this.activeCategory === 'skin-tone' ? this.bodyLayer?.colors ?? {} : this.selectedLayer?.colors ?? {};
    return Object.keys(colors).length > 0 && Object.entries(colors).every(([slot, color]) => current[slot]?.toLowerCase() === color.toLowerCase());
  }
  selectBodyType(bodyTypeId: string): void {
    this.recordChange(selectMiniatureBodyType(this.appearance, this.catalog, bodyTypeId, this.character.species?.id));
    this.appearance = this.withEquippedItems(this.appearance);
  }
  selectComponent(component: MiniatureCatalogComponent): void {
    if (!this.isSelectableCategory(component.category) || !this.compatibleIds.has(component.id)) return;
    this.recordChange(selectMiniatureComponent(this.appearance, this.catalog, component.id, this.character.species?.id));
  }
  removeSelected(): void {
    if (!this.isSelectableCategory(this.activeCategory) || !this.selectedLayer) return;
    this.recordChange(removeMiniatureComponent(this.appearance, this.catalog, this.activeCategory, this.character.species?.id));
  }
  selectColor(variantId: string): void {
    const layer = this.activeCategory === 'skin-tone' ? this.bodyLayer : this.selectedLayer;
    if (!layer) return;
    this.recordChange(selectMiniatureColorVariant(this.appearance, this.catalog, layer.id, variantId, this.character.species?.id));
  }
  selectCustomSkinColor(color: string): void {
    this.selectCustomColor('skin', color);
  }
  selectCustomColor(slot: 'skin' | 'iris', color: string): void {
    const layer = slot === 'skin' ? this.bodyLayer : this.selectedLayer;
    const component = slot === 'skin' ? this.bodyComponent : this.selectedComponent;
    if (!layer || !component?.colorSlots?.[slot] || !/^#[\da-fA-F]{6}$/.test(color)) return;
    const layers = this.appearance.layers.map((item) => item.id === layer.id ? { ...item, colors: { ...item.colors, [slot]: color } } : item);
    this.recordChange({ ...this.appearance, layers });
  }
  restoreDefault(): void {
    this.recordChange(restoreDefaultMiniatureAppearance(this.catalog, this.character.species?.id, this.bodyTypeId || undefined));
    this.appearance = this.withEquippedItems(this.appearance);
    this.activeCategory = 'body';
  }
  undo(): void { if (this.canUndo) this.restoreHistory(this.historyIndex - 1); }
  redo(): void { if (this.canRedo) this.restoreHistory(this.historyIndex + 1); }
  exportAppearance(): void {
    const blob = new Blob([JSON.stringify({ formatVersion: 1, appearance: this.appearance }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${this.safeFileName(this.character.name)}-aparencia.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }
  async importAppearance(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (file.size > 2_000_000 || !file.name.toLowerCase().endsWith('.json')) throw new Error('Escolha um arquivo JSON de até 2 MB.');
      const parsed: unknown = JSON.parse(await file.text());
      const value = isRecord(parsed) && 'appearance' in parsed ? parsed['appearance'] : parsed;
      const normalized = reconcileMiniatureAppearance(value, this.catalog, this.character.species?.id);
      this.recordChange(this.withEquippedItems(normalized));
      this.error = '';
    } catch (error) {
      this.error = error instanceof Error ? `Não foi possível importar a aparência: ${error.message}` : 'Não foi possível importar a aparência.';
    } finally { input.value = ''; }
  }
  save(): void { if (!this.saving && !this.error) this.saved.emit(structuredClone(this.appearance)); }
  cancel(): void { if (!this.saving) this.cancelled.emit(); }
  componentStatus(component: MiniatureCatalogComponent): string {
    if (component.availability === 'pending') return 'Componente pendente';
    if (component.artworkStatus === 'pending') return 'Arte pendente';
    return this.compatibleIds.has(component.id) ? 'Disponível' : 'Incompatível';
  }
  isSelected(component: MiniatureCatalogComponent): boolean { return this.selectedLayer?.asset.id === component.id; }
  isSelectableCategory(category: MiniatureComponentType): category is PersonalizableMiniatureCategory {
    return category !== 'armor' && category !== 'weapon' && category !== 'shield';
  }

  private recordChange(next: CharacterMiniatureAppearance): void {
    if (JSON.stringify(next) === JSON.stringify(this.appearance)) return;
    this.history = this.history.slice(0, this.historyIndex + 1);
    this.history.push(structuredClone(next));
    if (this.history.length > 50) this.history.shift();
    this.historyIndex = this.history.length - 1;
    this.appearance = next;
    this.error = '';
  }

  private restoreHistory(index: number): void {
    this.historyIndex = index;
    this.appearance = structuredClone(this.history[index]);
  }

  private safeFileName(value: string): string {
    return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'personagem';
  }

  private withEquippedItems(appearance: CharacterMiniatureAppearance): CharacterMiniatureAppearance {
    const equippedItems = (['armor', 'shield', 'mainHand', 'offHand'] as const).flatMap((slot) => {
      const item = this.character.equipment[slot];
      return item ? [{ category: item.category as 'equipment' | 'weapons' | 'armor' | 'shields' | 'tools', id: item.id, slot }] : [];
    });
    return reconcileMiniatureEquipment(appearance, this.catalog, equippedItems, this.character.species?.id).appearance;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
