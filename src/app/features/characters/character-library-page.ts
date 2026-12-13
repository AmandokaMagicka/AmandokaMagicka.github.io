import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { CatalogCategory, CatalogFile, CatalogLocaleBundle } from '../../../engine/catalog/catalog-types';
import { CharacterCatalogReference, CharacterRecord } from '../../../engine/characters/character';
import { CharacterMiniatureAppearance, createCharacterMiniatureAppearance } from '../../../engine/characters/miniature-appearance';
import { MiniatureCatalog } from '../../../engine/characters/miniature-catalog';
import { MiniatureEquipmentReconciliation, MiniatureEquippedItem, reconcileMiniatureEquipment } from '../../../engine/characters/miniature-equipment';
import { localizedCatalogName } from '../../../engine/catalog/catalog-localization';
import { AbilityName, effectiveAbilityScore } from '../../../engine/rules/abilities';
import { CharacterService } from '../../core/characters/character.service';
import { CatalogDataService } from '../../core/services/catalog-data.service';
import { MiniatureCatalogService } from '../../core/characters/miniature-catalog.service';
import { MiniatureAppearanceEditorComponent } from './miniature-appearance-editor';
import { MiniatureCompositionComponent } from '../../shared/components/miniature-composition/miniature-composition';
import { composeCharacterMiniature } from '../../../engine/characters/miniature-composition';
import { MiniatureImageProcessorService } from '../../core/characters/miniature-image-processor.service';
import { AdventureCampaignStorageService, CampaignLoadResult } from '../../core/adventure/adventure-campaign-storage.service';
import { HOLLOW_BELL_ADVENTURE } from '../../../engine/adventure/adventure-content';
import { ADVENTURE_BOARD_SCENES } from '../../../engine/adventure/board-scenes';

@Component({
  selector: 'app-character-library-page', standalone: true, imports: [DatePipe, RouterLink, MiniatureAppearanceEditorComponent, MiniatureCompositionComponent],
  template: `
    <main class="character-library" aria-labelledby="library-title">
      <header class="library-heading"><p class="eyebrow">SUA JORNADA</p><h1 id="library-title">Meus personagens</h1><p>Consulte suas fichas e leve seus personagens com você em arquivos JSON.</p><div class="library-actions"><a class="primary-action" routerLink="/personagens/criar">Criar personagem <span aria-hidden="true">↗</span></a><button class="secondary-action" type="button" (click)="openImport()" [disabled]="busy">Importar JSON</button><input #filePicker class="visually-hidden" type="file" accept="application/json,.json" (change)="importFile($event)" aria-label="Escolher arquivo de personagem JSON" /></div></header>
      @if (loading) { <p class="library-message" role="status">Carregando personagens…</p> }
      @if (error) { <p class="library-message error" role="alert">{{ error }}</p> }
      @if (message) { <p class="library-message success" role="status">{{ message }}</p> }
      @if (editingCharacter && miniatureCatalog) {
        <app-miniature-appearance-editor [character]="editingCharacter" [catalog]="miniatureCatalog"
          [equipmentLabels]="equipmentLabels(editingCharacter)" [saving]="busy"
          (saved)="saveAppearance($event)" (cancelled)="cancelAppearance()" />
      }
      @if (!loading && !characters.length) { <section class="library-empty"><span aria-hidden="true">✧</span><h2>Sua coleção começa aqui</h2><p>Crie um personagem ou importe uma ficha JSON para vê-la nesta biblioteca.</p></section> }
      <section class="character-grid" aria-label="Personagens salvos">
        @for (character of characters; track character.id) {
          <article class="character-card">
            <div class="character-card-heading"><span class="status" [attr.data-status]="character.status">{{ statusLabel(character.status) }}</span><small>Nível {{ totalLevel(character) }} · {{ character.experience }} XP</small></div>
            <h2>{{ character.name }}</h2>
            <p class="character-summary">{{ referenceName(character.species) }} · {{ classSummary(character) }}</p>
            <p class="character-background">{{ referenceName(character.background) }}</p>
            <div class="character-actions">
              @if (character.status !== 'draft') { <a class="primary-action" [routerLink]="['/personagens', character.id, 'ficha']">Abrir ficha de jogo <span aria-hidden="true">↗</span></a> }
              <button type="button" class="text-action" (click)="resume(character)">{{ character.status === 'draft' ? 'Continuar rascunho' : 'Editar personagem' }}</button>
              @if (character.status !== 'draft') {
                @let campaign = campaigns[character.id];
                @if (campaign?.status === 'valid') {
                  <a class="primary-action" [routerLink]="['/personagens', character.id, 'tabuleiro']">
                    {{ campaign.save.runtimeByScene[campaign.save.currentSceneId].campaign?.status === 'active' ? 'Retomar O Eco Sem Nome' : 'Rever desfecho de O Eco Sem Nome' }}
                  </a>
                  <small class="campaign-summary">Salvo em {{ campaign.save.savedAt | date:'dd/MM/yyyy HH:mm' }} · {{ campaign.save.runtimeByScene[campaign.save.currentSceneId].campaign?.completedObjectiveIds?.length ?? 0 }}/{{ adventureObjectiveCount }} objetivos</small>
                } @else if (campaign?.status === 'invalid' || campaign?.status === 'incompatible') {
                  <p class="campaign-summary campaign-warning" role="status">{{ campaign.message }}</p>
                } @else if (character.status === 'in-adventure') {
                  <p class="campaign-summary campaign-warning" role="status">Save vinculado não encontrado; o personagem não será reiniciado.</p>
                } @else {
                  <a class="secondary-action" [routerLink]="['/personagens', character.id, 'tabuleiro']">Iniciar O Eco Sem Nome</a>
                }
              }
              <button type="button" class="secondary-action appearance-action" (click)="openAppearance(character)" [disabled]="busy">Personalizar miniatura</button>
              <button type="button" class="secondary-action" (click)="exportMiniature(character,false)" [disabled]="busy || !miniatureCatalog">PNG sem moldura</button>
              <button type="button" class="secondary-action" (click)="exportMiniature(character,true)" [disabled]="busy || !miniatureCatalog">PNG com moldura</button>
              <button type="button" class="secondary-action" (click)="exportCharacter(character)" [disabled]="busy">Exportar JSON</button>
            </div>
            <details class="character-details" (toggle)="onCharacterDetailsToggle(character.id, $event)"><summary>Ver ficha</summary>
              @if (openCharacterDetailIds.has(character.id)) {
              <section class="sheet-miniature" aria-label="Miniatura do personagem">
                <div class="sheet-miniature-heading"><h3>Miniatura</h3><button type="button" class="text-action" (click)="openAppearance(character)" [disabled]="busy">Editar aparência</button></div>
                @if (miniatureCatalog) {
                  @let miniature = miniatureEquipmentFor(character);
                  <div class="sheet-miniature-frame sheet-miniature-frame--portrait">
                    <app-miniature-composition [appearance]="miniature.appearance" [catalog]="miniatureCatalog"
                      [speciesId]="character.species?.id ?? '__unknown_species__'" [bodyTypeId]="miniatureBodyTypeFor(miniature.appearance)"
                      [label]="'Miniatura de ' + character.name" [portraitStage]="true" />
                  </div>
                  @if (!hasAvailableMiniatureArtwork(miniature.appearance)) {
                    <p class="sheet-miniature-status" role="status">Arte da miniatura pendente no catálogo. Nenhuma imagem substituta é exibida.</p>
                  }
                  @if (hasEquippedItems(character)) {
                    <p class="sheet-equipment-status">{{ equipmentVisualSummary(character, miniature) }}</p>
                  }
                } @else {
                  <p class="sheet-miniature-status" role="status">O catálogo de miniaturas está temporariamente indisponível.</p>
                }
              </section>
              @if (character.identity?.nickname || character.identity?.age || character.identity?.appearance) { <section><h3>Identidade</h3><p>@if (character.identity?.nickname) { <span>{{ character.identity?.nickname }} · </span> }@if (character.identity?.age) { <span>{{ character.identity?.age }} anos · </span> }{{ character.identity?.alignment || '' }}</p>@if (character.identity?.appearance) { <p>{{ character.identity?.appearance }}</p> }</section> }
              @if (character.abilities) { <section><h3>Atributos</h3><div class="ability-list">@for (ability of abilityNames; track ability) { <span>{{ abilityLabels[ability] }} <b>{{ effectiveScore(character, ability) }}</b></span> }</div></section> }
              @if (character.narrative.backstory || character.narrative.personality || character.narrative.ideals || character.narrative.bonds || character.narrative.flaws || character.narrative.objectives || character.narrative.motivations) { <section><h3>História e personalidade</h3>@if (character.narrative.backstory) { <p>{{ character.narrative.backstory }}</p> }@if (character.narrative.personality) { <p><b>Personalidade:</b> {{ character.narrative.personality }}</p> }@if (character.narrative.ideals) { <p><b>Ideais:</b> {{ character.narrative.ideals }}</p> }@if (character.narrative.bonds) { <p><b>Vínculos:</b> {{ character.narrative.bonds }}</p> }@if (character.narrative.flaws) { <p><b>Defeitos:</b> {{ character.narrative.flaws }}</p> }@if (character.narrative.objectives) { <p><b>Objetivos:</b> {{ character.narrative.objectives }}</p> }@if (character.narrative.motivations) { <p><b>Motivações:</b> {{ character.narrative.motivations }}</p> }</section> }
              @if (character.spellSelections?.length || character.spells.length) { <section><h3>Magias</h3><p>{{ spellNames(character) }}</p></section> }
              @if (character.inventory.length) { <section><h3>Inventário</h3><ul>@for (item of character.inventory; track $index) { <li>{{ referenceName(item.item) }} × {{ item.quantity }}</li> }</ul></section> }
              <small class="updated-at">Atualizado em {{ character.updatedAt | date:'dd/MM/yyyy HH:mm' }}</small>
              }
            </details>
          </article>
        }
      </section>
      <a class="back-link" routerLink="/perfil">Voltar ao perfil</a>
    </main>
  `,
  styleUrl: './character-library-page.css',
})
export class CharacterLibraryPage implements OnInit {
  private readonly charactersService = inject(CharacterService);
  private readonly catalogData = inject(CatalogDataService);
  private readonly miniatureCatalogs = inject(MiniatureCatalogService);
  private readonly router = inject(Router);
  private readonly imageProcessor = inject(MiniatureImageProcessorService);
  private readonly campaignStorage = inject(AdventureCampaignStorageService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  readonly abilityNames: readonly AbilityName[] = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'];
  readonly abilityLabels: Record<AbilityName, string> = {
    strength: 'Força', dexterity: 'Destreza', constitution: 'Constituição', intelligence: 'Inteligência', wisdom: 'Sabedoria', charisma: 'Carisma',
  };
  characters: CharacterRecord[] = [];
  campaigns: Record<string, CampaignLoadResult> = {};
  readonly adventureObjectiveCount = HOLLOW_BELL_ADVENTURE.objectives.length;
  catalogs: ReadonlyMap<CatalogCategory, CatalogFile> = new Map();
  locale?: CatalogLocaleBundle;
  loading = true;
  busy = false;
  error = '';
  message = '';
  editingCharacter?: CharacterRecord;
  miniatureCatalog?: MiniatureCatalog;
  openCharacterDetailIds = new Set<string>();

  async ngOnInit(): Promise<void> { await this.refresh(); }

  onCharacterDetailsToggle(characterId: string, event: Event): void {
    const isOpen = (event.currentTarget as HTMLDetailsElement).open;
    if (this.openCharacterDetailIds.has(characterId) === isOpen) return;
    const openIds = new Set(this.openCharacterDetailIds);
    if (isOpen) openIds.add(characterId);
    else openIds.delete(characterId);
    this.openCharacterDetailIds = openIds;
  }

  async refresh(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      const [records, bundle, miniatureCatalog] = await Promise.all([
        this.charactersService.list(), this.catalogData.loadBundle(),
        this.miniatureCatalogs.load().catch(() => undefined),
      ]);
      this.characters = records.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      this.campaigns = this.campaignStorage.summaries(records.map((record) => record.id), HOLLOW_BELL_ADVENTURE.id, ADVENTURE_BOARD_SCENES);
      this.catalogs = bundle.catalogs;
      this.locale = bundle.locale;
      this.miniatureCatalog = miniatureCatalog;
    } catch (error) { this.error = errorMessage(error); }
    finally { this.loading = false; this.changeDetector.detectChanges(); }
  }

  openImport(): void { document.querySelector<HTMLInputElement>('.character-library input[type=file]')?.click(); }

  async openAppearance(character: CharacterRecord): Promise<void> {
    this.busy = true; this.error = ''; this.message = '';
    try {
      this.miniatureCatalog = await this.miniatureCatalogs.load();
      this.editingCharacter = character;
    } catch (error) { this.error = errorMessage(error); }
    finally { this.busy = false; this.changeDetector.detectChanges(); }
  }

  miniatureEquipmentFor(character: CharacterRecord): MiniatureEquipmentReconciliation {
    const base = character.miniatureAppearance ?? createCharacterMiniatureAppearance();
    if (!this.miniatureCatalog) return { appearance: base, unrepresented: [] };
    const equippedItems = (['armor', 'shield', 'mainHand', 'offHand'] as const).flatMap((slot): MiniatureEquippedItem[] => {
      const item = character.equipment[slot];
      return item ? [{ ...item, slot } as MiniatureEquippedItem] : [];
    });
    return reconcileMiniatureEquipment(base, this.miniatureCatalog, equippedItems, character.species?.id);
  }

  miniatureAppearanceFor(character: CharacterRecord): CharacterMiniatureAppearance { return this.miniatureEquipmentFor(character).appearance; }

  miniatureBodyTypeFor(appearance: CharacterMiniatureAppearance): string {
    return appearance.bodyTypeId ?? this.miniatureCatalog?.bodyTypes[0]?.id ?? 'humanoid-standard';
  }

  hasAvailableMiniatureArtwork(appearance: CharacterMiniatureAppearance): boolean {
    if (!this.miniatureCatalog) return false;
    return appearance.layers.some((layer) => layer.component === 'body'
      && this.miniatureCatalog?.categories.body.some((component) => component.id === layer.asset.id
        && component.availability === 'available' && component.artworkStatus === 'available'));
  }

  hasEquippedItems(character: CharacterRecord): boolean {
    return (['armor', 'shield', 'mainHand', 'offHand'] as const).some((slot) => !!character.equipment[slot]);
  }

  equipmentVisualSummary(character: CharacterRecord, miniature = this.miniatureEquipmentFor(character)): string {
    if (!this.miniatureCatalog) return 'Os equipamentos continuam vinculados à ficha.';
    const { unrepresented } = miniature;
    if (!unrepresented.length) return 'As camadas visuais acompanham os espaços equipados na ficha.';
    const details = unrepresented.map(({ equipment, reason }) => {
      const name = this.referenceName(equipment);
      const status = reason === 'mapping-missing' ? 'sem vínculo visual'
        : reason === 'incompatible' ? 'incompatível com a aparência'
          : reason === 'component-pending' ? 'componente visual pendente' : 'arte pendente';
      return `${name}: ${status}`;
    });
    return `Equipamentos sincronizados com a ficha; ${details.join('; ')}.`;
  }

  async saveAppearance(appearance: CharacterMiniatureAppearance): Promise<void> {
    const character = this.editingCharacter;
    if (!character || this.busy) return;
    this.busy = true; this.error = ''; this.message = '';
    try {
      const updated = await this.charactersService.update(character.id, { miniatureAppearance: appearance });
      this.characters = this.characters.map((item) => item.id === updated.id ? updated : item);
      this.editingCharacter = undefined;
      this.message = `A aparência de “${updated.name}” foi salva.`;
    } catch (error) { this.error = errorMessage(error); }
    finally { this.busy = false; this.changeDetector.detectChanges(); }
  }

  cancelAppearance(): void { if (!this.busy) this.editingCharacter = undefined; }

  equipmentLabels(character: CharacterRecord): Partial<Record<'armor' | 'shield' | 'mainHand' | 'offHand', string>> {
    return Object.fromEntries((['armor', 'shield', 'mainHand', 'offHand'] as const).flatMap((slot) => {
      const reference = character.equipment[slot];
      return reference ? [[slot, this.referenceName(reference)]] : [];
    })) as Partial<Record<'armor' | 'shield' | 'mainHand' | 'offHand', string>>;
  }

  async importFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > 2_000_000) { this.error = 'O arquivo deve ter no máximo 2 MB.'; return; }
    this.busy = true; this.error = ''; this.message = '';
    try {
      const imported = await this.charactersService.importJson(await file.text());
      await this.refresh();
      this.message = `“${imported.name}” foi importado para esta conta.`;
    } catch (error) { this.error = errorMessage(error); }
    finally { this.busy = false; this.changeDetector.detectChanges(); }
  }

  async exportCharacter(character: CharacterRecord): Promise<void> {
    this.busy = true; this.error = ''; this.message = '';
    try {
      const json = await this.charactersService.exportJson(character.id);
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json;charset=utf-8' }));
      const anchor = document.createElement('a');
      anchor.href = url; anchor.download = `${safeFilename(character.name)}.amandoka.json`; anchor.click();
      URL.revokeObjectURL(url);
      this.message = `Arquivo JSON de “${character.name}” exportado.`;
    } catch (error) { this.error = errorMessage(error); }
    finally { this.busy = false; this.changeDetector.detectChanges(); }
  }

  async exportMiniature(character: CharacterRecord, withFrame: boolean): Promise<void> {
    if (!this.miniatureCatalog || this.busy) return;
    this.busy = true; this.error = ''; this.message = '';
    try {
      const appearance = this.miniatureAppearanceFor(character);
      const composition = composeCharacterMiniature(appearance, this.miniatureCatalog,
        character.species?.id ?? '__unknown_species__', this.miniatureBodyTypeFor(appearance));
      if (!composition.layers.length) throw new Error('A miniatura não possui camadas de arte disponíveis para exportação.');
      const canvas = document.createElement('canvas');
      canvas.width = composition.width; canvas.height = composition.height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Não foi possível preparar a imagem PNG.');
      for (const layer of composition.layers) {
        const source = await this.imageProcessor.colorize(layer.source, layer.sourceColors, layer.colors, layer.colorSlotModes, layer.colorMasks, layer.occlusionMask);
        const image = await loadMiniatureImage(source);
        context.drawImage(image, layer.left * canvas.width, layer.top * canvas.height,
          layer.width / 100 * canvas.width, layer.height / 100 * canvas.height);
      }
      if (withFrame) drawMiniatureFrame(context, canvas.width, canvas.height);
      const blob = await canvasBlob(canvas);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url; anchor.download = `${safeFilename(character.name)}-miniatura${withFrame ? '-com-moldura' : ''}.png`;
      anchor.click(); URL.revokeObjectURL(url);
      this.message = `Miniatura PNG de “${character.name}” exportada${withFrame ? ' com moldura' : ''}.`;
    } catch (error) { this.error = errorMessage(error); }
    finally { this.busy = false; this.changeDetector.detectChanges(); }
  }

  resume(character: CharacterRecord): void { void this.router.navigate(['/personagens/criar'], { queryParams: { draft: character.id } }); }
  referenceName(reference?: CharacterCatalogReference): string {
    if (!reference) return 'Ainda não escolhido';
    const record = this.catalogs.get(reference.category)?.records.find(item => item.id === reference.id);
    return record ? localizedCatalogName(record, this.locale) : reference.id;
  }
  classSummary(character: CharacterRecord): string {
    return character.classProgression.length ? character.classProgression.map(item => `${this.referenceName({ id: item.classId, category: 'classes' })} ${item.levels}`).join(' / ') : 'Classe pendente';
  }
  totalLevel(character: CharacterRecord): number { return character.classProgression.reduce((sum, item) => sum + item.levels, 0); }
  statusLabel(status: CharacterRecord['status']): string { return ({ draft: 'Rascunho', complete: 'Concluído', 'in-adventure': 'Em aventura' })[status]; }
  effectiveScore(character: CharacterRecord, ability: AbilityName): number { return character.abilities ? effectiveAbilityScore(character.abilities[ability]) : 0; }
  spellNames(character: CharacterRecord): string {
    const references = character.spellSelections?.map(item => item.spell) ?? character.spells;
    return references.map(reference => this.referenceName(reference)).join(', ');
  }
}

function safeFilename(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'personagem';
}

function loadMiniatureImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image(); image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Uma camada da miniatura não pôde ser carregada.'));
    image.src = source;
    if (image.complete && image.naturalWidth) resolve(image);
  });
}

function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Não foi possível gerar o arquivo PNG.')), 'image/png'));
}

function drawMiniatureFrame(context: CanvasRenderingContext2D, width: number, height: number): void {
  const inset = Math.min(width, height) * .035;
  context.save(); context.strokeStyle = '#c6a56a'; context.lineWidth = Math.max(3, Math.min(width, height) * .008);
  context.shadowColor = '#2b193d'; context.shadowBlur = Math.min(width, height) * .012;
  context.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
  const corner = Math.min(width, height) * .035;
  for (const x of [inset, width - inset]) for (const y of [inset, height - inset]) {
    context.beginPath(); context.moveTo(x, y + (y === inset ? corner : -corner));
    context.lineTo(x, y); context.lineTo(x + (x === inset ? corner : -corner), y); context.stroke();
  }
  context.restore();
}

function errorMessage(error: unknown): string { return error instanceof Error ? error.message : 'Não foi possível concluir a operação.'; }
