import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, isDevMode } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CharacterMiniatureAppearance, MiniatureComponentType, createCharacterMiniatureAppearance } from '../../../engine/characters/miniature-appearance';
import { CharacterRecord } from '../../../engine/characters/character';
import { MiniatureCatalog, MiniatureCatalogComponent, getMiniatureComponents } from '../../../engine/characters/miniature-catalog';
import { MiniatureCompositionIssue, composeCharacterMiniature } from '../../../engine/characters/miniature-composition';
import { reconcileMiniatureEquipment, UnrepresentedMiniatureEquipment } from '../../../engine/characters/miniature-equipment';
import { getCompatibleMiniatureComponents, PersonalizableMiniatureCategory, reconcileMiniatureAppearance,
  removeMiniatureComponent, restoreDefaultMiniatureAppearance, selectMiniatureBodyType,
  selectMiniatureColorVariant, selectMiniatureComponent } from '../../../engine/characters/miniature-personalization';
import { MiniatureCompositionComponent } from '../../shared/components/miniature-composition/miniature-composition';

type EditorCategory = MiniatureComponentType;
interface AppearanceCategory { id: EditorCategory; label: string; description: string; }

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
  @Input() inCreator = false;
  @Output() readonly saved = new EventEmitter<CharacterMiniatureAppearance>();
  @Output() readonly cancelled = new EventEmitter<void>();
  @Output() readonly next = new EventEmitter<CharacterMiniatureAppearance>();

  readonly categories: readonly AppearanceCategory[] = [
    { id: 'body', label: 'Corpo', description: 'Base corporal e porte' },
    { id: 'skin-tone', label: 'Pele', description: 'Tom e recoloração da pele' },
    { id: 'face', label: 'Cabeças', description: 'Modelos de cabeça completa' },
    { id: 'eyes', label: 'Olhos', description: 'Formato e cor dos olhos' },
    { id: 'eyebrows', label: 'Sobrancelhas', description: 'Formato por lado do rosto' },
    { id: 'nose', label: 'Nariz', description: 'Formato do nariz' },
    { id: 'mouth', label: 'Boca', description: 'Formato da boca' },
    { id: 'makeup', label: 'Maquiagem', description: 'Delineador independente' },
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
  activeCategory: EditorCategory = 'body';
  activeEyebrowSide: 'left' | 'right' = 'left';
  error = '';
  searchQuery = '';
  zoom = 1;
  portrait = false;
  compositionIssues: MiniatureCompositionIssue[] = [];
  readonly development = isDevMode();
  debug = false;
  debugLayer = '';
  debugMask = false;
  readonly categoryIcons: Record<EditorCategory, string> = {
    body:'M12 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4M8 21l1-7-3-2 1-4h10l1 4-3 2 1 7m-4-7v7',
    'skin-tone':'M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 0-4h-1a2 2 0 0 1 0-4h2a5 5 0 0 0 0-10zM7 10h.01M10 6h.01M15 7h.01',
    face:'M5 10c0-5 3-7 7-7s7 2 7 7c0 6-3 11-7 11s-7-5-7-11zM9 11h.01M15 11h.01M10 16q2 1 4 0',
    eyes:'M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    eyebrows:'M3 12q4-4 8 0M13 12q4-4 8 0',
    nose:'M12 4l-3 11q3 3 6 0',mouth:'M4 12q4-4 8-1 4-3 8 1-8 7-16 0z',makeup:'M8 21h8v-9H8zm1-9V8l5-5v9M7 21h10',
    hair:'M4 14q-2-10 8-11 9 0 8 11l-3-5-2 3-2-5-3 5-2-3z',beard:'M5 10q0 9 7 11 7-2 7-11l-3 2-4-1-4 1z',
    'species-trait':'M4 4q2 7 6 8l-2 8h8l-2-8q4-1 6-8-1 8-5 10H9Q5 12 4 4z',
    clothing:'M8 4l4 2 4-2 5 4-3 4-2-1v9H8v-9l-2 1-3-4z',armor:'M8 4l4 2 4-2 4 3-2 5v7l-6 2-6-2v-7L4 7z',
    weapon:'M4 20l5-5m-2-2 4 4m-1-3L19 4l1 1-9 10',shield:'M12 3l7 3v6q0 6-7 9-7-3-7-9V6z',accessory:'M12 3l3 4-3 4-3-4zm0 8v3m-4 4a4 4 0 1 0 8 0 4 4 0 0 0-8 0z',
  };
  private history: CharacterMiniatureAppearance[] = [createCharacterMiniatureAppearance()];
  private historyIndex = 0;

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['character'] && !changes['catalog']) return;
    if (!this.character || !this.catalog) return;
    try {
      const base = this.character.miniatureAppearance ?? createCharacterMiniatureAppearance();
      let normalized = reconcileMiniatureAppearance(base, this.catalog, this.character.species?.id);
      if (!base.layers.length) {
        normalized = restoreDefaultMiniatureAppearance(this.catalog, this.character.species?.id, normalized.bodyTypeId);
      }
      this.appearance = this.withEquippedItems(normalized);
      this.refreshCompositionIssues();
      this.history = [structuredClone(this.appearance)];
      this.historyIndex = 0;
      this.error = '';
    } catch (error) {
      this.appearance = createCharacterMiniatureAppearance();
      this.history = [structuredClone(this.appearance)];
      this.historyIndex = 0;
      this.error = error instanceof Error ? error.message : 'Não foi possível carregar a aparência salva.';
      this.compositionIssues = [];
    }
  }

  get speciesId(): string { return this.character.species?.id ?? '__unknown_species__'; }
  get bodyTypeId(): string { return this.appearance.bodyTypeId ?? this.catalog.bodyTypes[0]?.id ?? ''; }
  get selectedLayer(): CharacterMiniatureAppearance['layers'][number] | undefined {
    return this.appearance.layers.find((layer) => layer.component === this.activeCategory && (this.activeCategory !== 'eyebrows'
      || getMiniatureComponents(this.catalog, 'eyebrows').find((component) => component.id === layer.asset.id)?.side === this.activeEyebrowSide));
  }
  get selectedComponent(): MiniatureCatalogComponent | undefined {
    const id = this.selectedLayer?.asset.id;
    return id ? getMiniatureComponents(this.catalog).find((component) => component.id === id) : undefined;
  }
  get compatibleIds(): ReadonlySet<string> {
    if (!this.isSelectableCategory(this.activeCategory)) return new Set();
    return new Set(getCompatibleMiniatureComponents(this.appearance, this.catalog, this.activeCategory,
      this.character.species?.id, this.bodyTypeId, this.activeCategory === 'eyebrows' ? this.activeEyebrowSide : undefined).map((component) => component.id));
  }
  get compatibleBodyComponents(): MiniatureCatalogComponent[] {
    return getCompatibleMiniatureComponents(this.appearance, this.catalog, 'body',
      this.character.species?.id, this.bodyTypeId);
  }
  get visibleComponents(): MiniatureCatalogComponent[] {
    if (!this.isSelectableCategory(this.activeCategory) || this.activeCategory === 'skin-tone') return [];
    const query = this.searchQuery.trim().toLocaleLowerCase('pt-BR');
    return getMiniatureComponents(this.catalog, this.activeCategory).filter((component) => this.compatibleIds.has(component.id)
      && (this.activeCategory !== 'eyebrows' || component.side === this.activeEyebrowSide)
      && (!query || `${component.name} ${component.id}`.toLocaleLowerCase('pt-BR').includes(query)));
  }
  get emptyCategoryMessage(): string {
    const entries = this.activeCategory === 'skin-tone' ? []
      : getMiniatureComponents(this.catalog, this.activeCategory);
    if (this.searchQuery.trim()) return 'Nenhuma opção disponível e compatível corresponde à busca.';
    if (!entries.length) return 'Esta categoria ainda não possui componentes registrados.';
    const pendingCount = entries.filter((item) => item.availability !== 'available' || item.artworkStatus !== 'available').length;
    if (pendingCount) return `Nenhuma opção está disponível e compatível com esta base. ${pendingCount} componente(s) cadastrado(s) ainda aguardam disponibilidade ou arte.`;
    return 'Nenhum componente disponível é compatível com esta base e espécie.';
  }
  get bodyLayer(): CharacterMiniatureAppearance['layers'][number] | undefined {
    return this.appearance.layers.find((layer) => layer.component === 'body');
  }
  get bodyComponent(): MiniatureCatalogComponent | undefined {
    const id = this.bodyLayer?.asset.id;
    return id ? getMiniatureComponents(this.catalog, 'body').find((item) => item.id === id) : undefined;
  }
  get skinColorVariants(): NonNullable<MiniatureCatalogComponent['colorVariants']> {
    return this.currentBodyIsSelectable ? this.bodyComponent?.colorVariants ?? [] : [];
  }
  get currentSkinColor(): string { return this.bodyLayer?.colors?.['skin'] ?? this.bodyComponent?.colorSlots?.['skin'] ?? '#ffb46f'; }
  get currentBodyIsSelectable(): boolean {
    const body = this.bodyComponent;
    const layer = this.bodyLayer;
    return !!body && !!layer && layer.asset.path === body.asset.path && layer.asset.format === body.asset.format
      && layer.asset.transparency === body.asset.transparency && this.compatibleBodyComponents.some((item) => item.id === body.id);
  }
  get selectedLayerIsCompatible(): boolean {
    const layer = this.selectedLayer;
    const component = this.selectedComponent;
    return !!layer && !!component && component.asset.path === layer.asset.path && component.asset.format === layer.asset.format
      && component.asset.transparency === layer.asset.transparency && this.compatibleIds.has(component.id);
  }
  get customColorSlot(): 'skin' | 'iris' | null {
    if ((this.activeCategory === 'skin-tone' || this.activeCategory === 'body') && this.currentBodyIsSelectable && this.bodyComponent?.colorSlots?.['skin']) return 'skin';
    if (this.activeCategory === 'eyes' && this.selectedComponent?.colorSlots?.['iris'] && this.selectedLayerIsCompatible) return 'iris';
    return null;
  }
  get customColorValue(): string {
    const slot = this.customColorSlot;
    if (!slot) return '#ffffff';
    const layer = slot === 'skin' ? this.bodyLayer : this.selectedLayer;
    const component = slot === 'skin' ? this.bodyComponent : this.selectedComponent;
    return layer?.colors?.[slot] ?? component?.colorSlots?.[slot] ?? '#ffffff';
  }
  get customColorSlots(): string[] {
    if (this.activeCategory === 'body' || this.activeCategory === 'skin-tone') return [];
    return this.selectedComponent && this.selectedLayerIsCompatible
      ? Object.keys(this.selectedComponent.colorSlots ?? {}) : [];
  }
  colorSlotLabel(slot: string): string { return ({ skin: 'pele', iris: 'íris', lipstick: 'batom', liner: 'delineador', hair: 'cabelo', brow: 'sobrancelha', beard: 'barba', fabric: 'tecido', trim: 'detalhes', leather: 'couro', metal: 'metal', grip: 'empunhadura', surface: 'superfície', gem: 'gema' } as Record<string, string>)[slot] ?? slot; }
  get canUndo(): boolean { return this.historyIndex > 0; }
  get canRedo(): boolean { return this.historyIndex < this.history.length - 1; }
  get activeBodyTypeName(): string {
    return this.catalog.bodyTypes.find((type) => type.id === this.bodyTypeId)?.name ?? 'Tipo não disponível';
  }
  get hasBodyArtwork(): boolean {
    return this.currentBodyIsSelectable && this.bodyComponent?.availability === 'available' && this.bodyComponent.artworkStatus === 'available';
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

  selectCategory(category: EditorCategory): void {
    this.activeCategory = category;
    this.searchQuery = '';
    this.portrait = this.isFacialCategory(category);
    this.zoom = 1;
  }
  isFacialCategory(category: EditorCategory): boolean {
    return ['face', 'eyes', 'eyebrows', 'nose', 'mouth', 'makeup', 'hair', 'beard'].includes(category);
  }
  thumbnailTransformOrigin(category: EditorCategory): string {
    const focusY: Partial<Record<EditorCategory, number>> = {
      face: 0.105, eyes: 0.14, eyebrows: 0.085, nose: 0.13, mouth: 0.18,
      makeup: 0.16, hair: 0.055, beard: 0.17,
    };
    const scale = 5;
    const origin = ((0.5 - scale * (focusY[category] ?? 0.12)) / (1 - scale)) * 100;
    return `50% ${origin.toFixed(2)}%`;
  }
  selectEyebrowSide(side: 'left' | 'right'): void { this.activeEyebrowSide = side; }
  changeZoom(delta: number): void { this.zoom = Math.min(2, Math.max(0.7, Math.round((this.zoom + delta) * 10) / 10)); }
  randomize(): void {
    let next = this.appearance;
    for (const category of ['body', 'face', 'hair'] as const) {
      const options = getCompatibleMiniatureComponents(next, this.catalog, category, this.character.species?.id);
      if (options.length) next = selectMiniatureComponent(next, this.catalog, options[Math.floor(Math.random() * options.length)].id, this.character.species?.id);
    }
    this.recordChange(this.withEquippedItems(next));
  }
  nextStep(): void { if (!this.saving && !this.error) this.next.emit(structuredClone(this.appearance)); }
  categoryLabel(category: EditorCategory): string { return this.categories.find((item) => item.id === category)?.label ?? category; }
  categoryDescription(category: EditorCategory): string { return this.categories.find((item) => item.id === category)?.description ?? ''; }
  slotLabel(slot: UnrepresentedMiniatureEquipment['slot']): string {
    return ({ armor: 'Armadura', shield: 'Escudo', mainHand: 'Mão principal', offHand: 'Mão secundária' })[slot];
  }
  firstColor(colors: Record<string, string>): string { return Object.values(colors)[0] ?? '#d0ad70'; }
  colorVariantSelected(colors: Record<string, string>): boolean {
    const current = this.activeCategory === 'skin-tone'
      ? this.bodyLayer?.colors ?? this.bodyComponent?.colorSlots ?? {}
      : this.selectedLayer?.colors ?? this.selectedComponent?.colorSlots ?? {};
    return Object.keys(colors).length > 0 && Object.entries(colors).every(([slot, color]) => current[slot]?.toLowerCase() === color.toLowerCase());
  }
  selectBodyType(bodyTypeId: string): void {
    this.recordChange(selectMiniatureBodyType(this.appearance, this.catalog, bodyTypeId, this.character.species?.id));
    this.appearance = this.withEquippedItems(this.appearance);
    this.refreshCompositionIssues();
  }
  selectBodyBase(componentId: string): void {
    const component = this.compatibleBodyComponents.find((candidate) => candidate.id === componentId);
    if (!component) return;
    const existingSkinColor = this.bodyLayer?.colors?.['skin'];
    let next = selectMiniatureComponent(this.appearance, this.catalog, component.id, this.character.species?.id);
    const nextBodyLayer = next.layers.find((layer) => layer.component === 'body');
    if (existingSkinColor && nextBodyLayer && component.colorSlots?.['skin']) {
      next = { ...next, layers: next.layers.map((layer) => layer.id === nextBodyLayer.id
        ? { ...layer, colors: { ...layer.colors, skin: existingSkinColor } } : layer) };
    }
    this.recordChange(next);
    this.activeCategory = 'body';
  }
  selectComponent(component: MiniatureCatalogComponent): void {
    if (!this.isSelectableCategory(component.category) || !this.compatibleIds.has(component.id)) return;
    if (component.category === 'body') { this.selectBodyBase(component.id); return; }
    this.recordChange(selectMiniatureComponent(this.appearance, this.catalog, component.id, this.character.species?.id,
      this.activeCategory === 'eyebrows' ? this.activeEyebrowSide : undefined));
  }
  removeSelected(): void {
    if (!this.isSelectableCategory(this.activeCategory) || !this.selectedLayer) return;
    this.recordChange(removeMiniatureComponent(this.appearance, this.catalog, this.activeCategory, this.character.species?.id,
      this.activeCategory === 'eyebrows' ? this.activeEyebrowSide : undefined));
  }
  selectColor(variantId: string): void {
    const layer = this.activeCategory === 'skin-tone' ? this.bodyLayer : this.selectedLayer;
    if (!layer) return;
    this.recordChange(selectMiniatureColorVariant(this.appearance, this.catalog, layer.id, variantId, this.character.species?.id));
  }
  selectCustomSkinColor(color: string): void {
    this.selectCustomColor('skin', color);
  }
  selectCustomColor(slot: string, color: string): void {
    const bodyColor = (this.activeCategory === 'skin-tone' || this.activeCategory === 'body') && slot === 'skin';
    if (bodyColor && !this.currentBodyIsSelectable) return;
    const layer = bodyColor ? this.bodyLayer : this.selectedLayer;
    const component = bodyColor ? this.bodyComponent : this.selectedComponent;
    if (!layer || !component?.colorSlots?.[slot] || !/^#[\da-fA-F]{6}$/.test(color)) return;
    const layers = this.appearance.layers.map((item) => item.id === layer.id ? { ...item, colors: { ...item.colors, [slot]: color } } : item);
    this.recordChange({ ...this.appearance, layers });
  }
  restoreDefault(): void {
    this.recordChange(restoreDefaultMiniatureAppearance(this.catalog, this.character.species?.id, this.bodyTypeId || undefined));
    this.appearance = this.withEquippedItems(this.appearance);
    this.refreshCompositionIssues();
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
  isSelectableCategory(category: EditorCategory): category is PersonalizableMiniatureCategory {
    return category !== 'armor' && category !== 'weapon' && category !== 'shield';
  }

  private recordChange(next: CharacterMiniatureAppearance): void {
    if (JSON.stringify(next) === JSON.stringify(this.appearance)) return;
    this.history = this.history.slice(0, this.historyIndex + 1);
    this.history.push(structuredClone(next));
    if (this.history.length > 50) this.history.shift();
    this.historyIndex = this.history.length - 1;
    this.appearance = next;
    this.refreshCompositionIssues();
    this.error = '';
  }

  private restoreHistory(index: number): void {
    this.historyIndex = index;
    this.appearance = structuredClone(this.history[index]);
    this.refreshCompositionIssues();
  }

  private refreshCompositionIssues(): void {
    this.compositionIssues = composeCharacterMiniature(this.appearance, this.catalog, this.speciesId, this.bodyTypeId).issues;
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
