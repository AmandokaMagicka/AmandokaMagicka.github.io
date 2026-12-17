import { ChangeDetectorRef, Component, ElementRef, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MiniatureCatalog, MiniatureCatalogComponent, MiniaturePoint, getMiniatureComponents } from '../../../engine/characters/miniature-catalog';
import { MiniatureCompositionIssue } from '../../../engine/characters/miniature-composition';
import { CharacterMiniatureAppearance, createCharacterMiniatureAppearance } from '../../../engine/characters/miniature-appearance';
import { emptyMiniatureAssetStudioConfig, MINIATURE_ANATOMICAL_ANCHOR_NAMES, MiniatureAssetAdjustment, MiniatureAssetStudioConfig, applyMiniatureAssetStudioConfig } from '../../../engine/characters/miniature-asset-studio';
import { restoreDefaultMiniatureAppearance, selectMiniatureComponent } from '../../../engine/characters/miniature-personalization';
import { MiniatureCatalogService } from '../../core/characters/miniature-catalog.service';
import { MiniatureCompositionComponent } from '../../shared/components/miniature-composition/miniature-composition';
import { composeCharacterMiniature } from '../../../engine/characters/miniature-composition';
import { ArtPoint, clearConnectedColor, selectConnectedColor, solveArtRegistration, transformArtPoint } from '../../../engine/characters/miniature-art-normalizer';
import { MiniatureFacialVectorPrototypeComponent } from './miniature-facial-vector-prototype';

const SPECIES = 'species.human';
type NormalizerCategory = 'eyes' | 'eyebrows' | 'nose' | 'mouth';
type NormalizerDraftLayer = { category: NormalizerCategory; artwork: HTMLCanvasElement; mask?: HTMLCanvasElement };

@Component({
  standalone: true,
  imports: [FormsModule, MiniatureCompositionComponent, MiniatureFacialVectorPrototypeComponent],
  template: `
    <main class="asset-studio">
      <header class="studio-header"><div><p>FERRAMENTA INTERNA</p><h1>Estúdio de Assets</h1><span>Canvas de referência 1024 × 1024 · ajustes em coordenadas normalizadas</span></div>
        <button type="button" (click)="resetAll()">Restaurar metadados</button></header>
      @if (error) { <p class="studio-error" role="alert">{{ error }}</p> }
      <app-miniature-facial-vector-prototype />
      <section class="normalizer-panel">
        <header><div><h2>Importar e registrar arte facial</h2><small>Recorte em qualquer resolução, remova regiões e registre por dois pontos anatômicos.</small></div><button type="button" (click)="normalizerOpen = !normalizerOpen">{{ normalizerOpen ? 'Fechar' : 'Abrir ferramenta' }}</button></header>
        @if (normalizerOpen) {
          <div class="normalizer-grid">
            <div class="normalizer-source">
              <label>Imagem-fonte<input type="file" accept="image/png,image/jpeg,image/webp" (change)="importFacialArtwork($event)" /></label>
              @if (normalizerImage) {
                <div class="normalizer-canvas-wrap"><canvas #normalizerSourceCanvas [width]="normalizerCanvasWidth" [height]="normalizerCanvasHeight"
                  (pointerdown)="normalizerPointerDown($event)" (pointermove)="normalizerPointerMove($event)" (pointerup)="normalizerPointerUp()" (pointercancel)="normalizerPointerUp()"></canvas></div>
                <div class="normalizer-tools">
                  <label>Elemento<select [ngModel]="normalizerCategory" (ngModelChange)="setNormalizerCategory($event)"><option value="eyes">Olhos</option><option value="eyebrows">Sobrancelhas</option><option value="nose">Nariz</option><option value="mouth">Boca</option></select></label>
                  <label>Ferramenta<select [(ngModel)]="normalizerTool"><option value="crop">Selecionar recorte</option><option value="anchor-a">Marcar âncora A</option><option value="anchor-b">Marcar âncora B</option><option value="remove-background">Remover região conectada</option><option value="erase">Apagar pincel</option><option value="lip-mask">Pintar máscara labial</option><option value="lip-mask-erase">Apagar máscara labial</option><option value="lip-select">Selecionar cor conectada para máscara</option></select></label>
                  <label>Tolerância RGB <input type="range" min="0" max="100" step="1" [ngModel]="normalizerTolerance" (ngModelChange)="normalizerTolerance = $event" /><output>{{ normalizerTolerance }}</output></label>
                  <label>Pincel <input type="range" min="1" max="80" step="1" [ngModel]="normalizerBrushSize" (ngModelChange)="normalizerBrushSize = $event" /><output>{{ normalizerBrushSize }} px</output></label>
                  <div class="normalizer-actions"><button type="button" (click)="applyFacialCrop()" [disabled]="!normalizerCrop">Aplicar recorte</button><button type="button" (click)="resetFacialCrop()">Restaurar imagem-fonte</button><button type="button" (click)="clearFacialCrop()" [disabled]="!normalizerWorkingCanvas">Limpar recorte</button></div>
                  @if (normalizerColorMask) { <button type="button" (click)="clearNormalizerLipMask()">Limpar seleção da máscara</button> }
                  <small>Na ferramenta de recorte, arraste um retângulo. Marque dois pontos de referência do elemento depois de aplicar o recorte. Remover região usa tolerância de cor a partir do ponto clicado; a borracha remove pixels manualmente.</small>
                </div>
              }
            </div>
            @if (normalizerImage) {
              <div class="normalizer-registration">
                <h3>Registro uniforme</h3>
                <div class="normalizer-anchor-row"><label>Âncora do corpo A<select [(ngModel)]="normalizerTargetAnchorA" (ngModelChange)="redrawNormalizer()">@for (name of bodyAnchorNames; track name) { <option [value]="name">{{ name }}</option> }</select></label><label>Âncora do corpo B<select [(ngModel)]="normalizerTargetAnchorB" (ngModelChange)="redrawNormalizer()">@for (name of bodyAnchorNames; track name) { <option [value]="name">{{ name }}</option> }</select></label></div>
                <p>{{ normalizerAnchorStatus }}</p>
                @if (normalizerTransform) { <p class="transform-readout">Escala calculada {{ (normalizerTransform.scale * 100).toFixed(2) }}% · rotação {{ normalizerRotationDegrees.toFixed(2) }}°</p> }
                <div class="normalizer-anchor-row"><label>Ajuste de escala <input type="number" min="0.1" max="3" step="0.01" [(ngModel)]="normalizerScaleMultiplier" (ngModelChange)="redrawNormalizer()" /></label><label>Rotação adicional <input type="number" min="-45" max="45" step="0.1" [(ngModel)]="normalizerRotationOffset" (ngModelChange)="redrawNormalizer()" /></label></div>
                <div class="normalizer-anchor-row"><label>Deslocamento X (px) <input type="number" min="-512" max="512" step="1" [(ngModel)]="normalizerOffsetX" (ngModelChange)="redrawNormalizer()" /></label><label>Deslocamento Y (px) <input type="number" min="-512" max="512" step="1" [(ngModel)]="normalizerOffsetY" (ngModelChange)="redrawNormalizer()" /></label></div>
                @if (normalizerCategory === 'mouth') { <div class="lip-preview-controls"><label>Prévia de batom <select [(ngModel)]="normalizerLipColor" (ngModelChange)="redrawNormalizer()"><option value="natural">Natural</option><option value="#c92843">Vermelho</option><option value="#df7896">Rosa</option><option value="#783f9f">Roxo</option><option value="#201c23">Preto</option></select></label><label>Cor personalizada <input type="color" [ngModel]="normalizerCustomLipColor" (ngModelChange)="normalizerLipColor = $event; redrawNormalizer()" /></label></div> }
                <canvas #normalizerOutputCanvas width="1024" height="1024" class="normalizer-output"></canvas>
                <div class="normalizer-actions"><button type="button" (click)="saveNormalizerDraftLayer()" [disabled]="!normalizerTransform">Adicionar camada à prévia</button><button type="button" (click)="exportRegisteredArtwork()" [disabled]="!normalizerTransform">Exportar camada 1024×1024</button><button type="button" (click)="exportRegisteredLipMask()" [disabled]="!normalizerTransform || !normalizerColorMask">Exportar máscara 1024×1024</button><button type="button" (click)="toggleNormalizerComposition()" [disabled]="!normalizerTransform && !normalizerDraftLayers.length">{{ normalizerShowInComposition ? 'Ocultar prévia na composição' : 'Prévia na composição' }}</button></div>
                @if (normalizerDraftLayers.length) { <ul class="normalizer-drafts">@for (draft of normalizerDraftLayers; track draft.category) { <li>{{ categoryLabel(draft.category) }} · experimental <button type="button" (click)="removeNormalizerDraftLayer(draft.category)">Remover</button></li> }</ul> }
                <small>Os PNGs exportados são arquivos de rascunho; não entram no catálogo automaticamente.</small>
              </div>
            }
          </div>
        }
      </section>
      @if (!catalog) { <p class="studio-loading">Carregando catálogo existente…</p> } @else {
        <div class="studio-layout">
          <aside class="studio-sidebar"><h2>Categorias</h2>
            @for (category of categories; track category) { <button type="button" [class.active]="activeCategory === category" (click)="setCategory(category)">{{ categoryLabel(category) }} <small>{{ catalog.categories[category].length }}</small></button> }
            <label class="body-select">Base corporal<select [ngModel]="bodyId" (ngModelChange)="changeBody($event)">@for (body of catalog.categories.body; track body.id) { <option [value]="body.id">{{ body.name }} · {{ body.artworkStatus === 'available' ? 'disponível' : 'pendente' }}</option> }</select></label>
          </aside>
          <section class="studio-preview-column">
            <div class="studio-preview-tools"><button type="button" (click)="zoomOut()">−</button><span>{{ (zoom * 100).toFixed(0) }}%</span><button type="button" (click)="zoomIn()">+</button><button type="button" [class.active]="panMode" (click)="panMode = !panMode">Mover</button><button type="button" [class.active]="showGrid" (click)="showGrid = !showGrid">Grade</button><button type="button" [class.active]="showAnchors" (click)="showAnchors = !showAnchors">Âncoras</button><button type="button" [class.active]="portrait" (click)="portrait = !portrait">{{ portrait ? 'Corpo inteiro' : 'Retrato' }}</button><button type="button" [class.active]="compareBefore" (click)="toggleCompare()">{{ compareBefore ? 'Antes' : 'Depois' }}</button><button type="button" [class.active]="showMask" (click)="showMask = !showMask">Alfa da camada</button></div>
            <div class="stage-scroll"><div #stage class="studio-stage" [class.grid]="showGrid" [style.transform]="'translate(' + panX + 'px,' + panY + 'px) scale(' + zoom + ')'" (pointerdown)="startPan($event)" (pointermove)="movePointer($event)" (pointerup)="endPointer()" (pointercancel)="endPointer()">
              <div class="studio-stage-content" [class.portrait]="portrait"><app-miniature-composition [appearance]="previewAppearance" [catalog]="previewCatalog" [speciesId]="speciesId" [bodyTypeId]="bodyTypeId" label="Prévia do Estúdio de Assets" [editableLayerId]="placingAnchor || maskEditorActive ? '' : selectedLayerId" [debug]="showMask" [debugLayer]="selectedLayerId" [debugMask]="showMask" (layerPointerDown)="startAssetDrag($event)" />
                @if (normalizerShowInComposition && (normalizerTransform || normalizerDraftLayers.length)) { <canvas #registeredLayerOverlay class="registered-layer-overlay" width="1024" height="1024"></canvas> }
                @if (maskEditorActive) { <canvas #maskOverlay class="mask-overlay" [class.viewmode]="maskTool === 'view'" width="1024" height="1024" (pointerdown)="startMaskStroke($event)" (pointermove)="moveMaskStroke($event)" (pointerup)="endMaskStroke()" (pointercancel)="endMaskStroke()" (pointerleave)="endMaskStroke()"></canvas> }
                @if (showAnchors && bodyComponent) { @for (anchor of anchorRows; track anchor.name) { <button class="anchor-point" type="button" [style.left.%]="anchor.point.x * 100" [style.top.%]="anchor.point.y * 100" [class.selected]="activeAnchor === anchor.name" [attr.aria-label]="anchor.name" (pointerdown)="startAnchorDrag(anchor.name, $event)"><span>{{ anchor.name }}</span></button> } }
              </div>
            </div></div>
            <p class="stage-note">Arraste uma camada selecionada ou um ponto anatômico. O zoom altera apenas a prévia.</p>
            @if (compositionIssues.length) { <section class="studio-issues" role="status" aria-label="Validação da composição"><h3>Pendências desta composição</h3><ul>@for (issue of compositionIssues; track $index) { <li>{{ issue.message }}</li> }</ul></section> }
            <div class="anchor-values"><select [(ngModel)]="newAnchorId"><option value="">Adicionar ponto anatômico…</option>@for (name of missingAnatomicalAnchors; track name) { <option [value]="name">{{ name }}</option> }</select><button type="button" [disabled]="!newAnchorId" (click)="placingAnchor = true; activeAnchor = newAnchorId">Posicionar no desenho</button>@if (placingAnchor) { <span>Clique na arte para registrar “{{ newAnchorId }}”.</span> }</div>
            @if (activeAnchor && bodyComponent?.anchors?.[activeAnchor]) { <div class="anchor-values"><strong>{{ activeAnchor }}</strong><label>X <input type="number" min="0" max="1" step="0.001" [ngModel]="bodyComponent.anchors[activeAnchor].x" (ngModelChange)="setAnchorCoordinate('x', $event)" /></label><label>Y <input type="number" min="0" max="1" step="0.001" [ngModel]="bodyComponent.anchors[activeAnchor].y" (ngModelChange)="setAnchorCoordinate('y', $event)" /></label></div> }
            <section class="layers"><h2>Camadas da composição</h2>@for (layer of appearance.layers; track layer.id) { <div class="layer-row" [class.selected]="selectedLayerId === layer.id"><button type="button" class="layer-select" (click)="selectLayer(layer.id)">{{ layer.order }} · {{ component(layer.asset.id)?.name ?? layer.asset.id }}</button><button type="button" [class.active]="isolatedLayerId === layer.id" (click)="isolatedLayerId = isolatedLayerId === layer.id ? '' : layer.id" [attr.aria-label]="isolatedLayerId === layer.id ? 'Mostrar todas as camadas' : 'Isolar camada'">{{ isolatedLayerId === layer.id ? '◉' : '◎' }}</button><button type="button" (click)="toggleVisibility(layer.asset.id)" [attr.aria-label]="isVisible(layer.asset.id) ? 'Ocultar camada' : 'Exibir camada'">{{ isVisible(layer.asset.id) ? '◉' : '○' }}</button></div> } @if (!appearance.layers.length) { <p>Nenhuma arte disponível para pré-visualização nesta combinação.</p> }</section>
          </section>
          <section class="studio-controls">
            <h2>Catálogo · {{ categoryLabel(activeCategory) }}</h2>
            <label>Buscar<input type="search" [(ngModel)]="search" placeholder="Nome ou identificador" /></label>
            <div class="asset-list">@for (asset of visibleAssets; track asset.id) { <button type="button" class="asset-card" [class.selected]="selectedAssetId === asset.id" (click)="selectAsset(asset)">
              @if (asset.artworkStatus === 'available') { <span class="asset-card-art" [class.facial]="isFacialCategory(activeCategory)"><img [src]="asset.asset.path" [style.transform-origin]="thumbnailTransformOrigin(activeCategory)" alt="" /></span> } @else { <span class="asset-pending">Arte pendente</span> }
              <span>{{ asset.name }}</span><small>{{ asset.id }} · {{ asset.availability === 'available' ? asset.artworkStatus : 'componente pendente' }}</small></button> } @empty { <p>Esta categoria não possui entradas no catálogo atual.</p> }</div>
            @if (selectedAsset) { <div class="asset-settings"><h3>{{ selectedAsset.name }}</h3><p>{{ selectedAsset.asset.path }}</p>
              <label>Compatibilidade com a base<select [ngModel]="isCompatible(selectedAsset.id) ? 'yes' : 'no'" (ngModelChange)="setCompatibility($event)"><option value="yes">Compatível</option><option value="no">Incompatível</option></select></label>
              <label class="check"><input type="checkbox" [ngModel]="isVisible(selectedAsset.id)" (ngModelChange)="toggleVisibility(selectedAsset.id, $event)" /> Visível na composição</label>
              <label>Posição X <input type="number" step="0.001" [ngModel]="adjustment.offsetX" (ngModelChange)="updateAdjustment({offsetX: $event})" /></label>
              <label>Posição Y <input type="number" step="0.001" [ngModel]="adjustment.offsetY" (ngModelChange)="updateAdjustment({offsetY: $event})" /></label>
              <label>Escala <input type="number" min="0.05" max="10" step="0.01" [ngModel]="adjustment.scale" (ngModelChange)="updateAdjustment({scale: $event})" /></label>
              <label>Rotação <input type="number" min="-180" max="180" step="1" [ngModel]="adjustment.rotation" (ngModelChange)="updateAdjustment({rotation: $event})" /></label>
              <label>Opacidade <input type="range" min="0" max="1" step="0.05" [ngModel]="adjustment.opacity" (ngModelChange)="updateAdjustment({opacity: $event})" /><output>{{ (adjustment.opacity * 100).toFixed(0) }}%</output></label>
              <label>Ordem de renderização <input type="number" min="0" step="1" [ngModel]="adjustment.order" (ngModelChange)="updateAdjustment({order: $event})" /></label>
              <label>Ponto de ancoragem<select [ngModel]="adjustment.anchor ?? ''" (ngModelChange)="setAssetAnchor($event)"><option value="">Automático pelo catálogo</option>@for (name of sharedAnchors; track name) { <option [value]="name">{{ name }}</option> }</select></label>
              @if (selectedAsset.colorMasks || selectedAsset.bodyOcclusionMask) { <details><summary>Máscaras registradas</summary>@for (mask of maskRows; track mask.name) { <p>{{ mask.name }} · <code>{{ mask.path }}</code></p> }<small>Máscaras carregadas do catálogo; a ferramenta não cria nem altera arquivos de arte.</small></details> }
              @if (maskSlots.length) { @for (slot of maskSlots; track slot) { <label>Máscara · {{ slot }}<select [ngModel]="maskValue(slot)" (ngModelChange)="setColorMask(slot, $event)"><option value="">Sem máscara</option>@for (path of registeredColorMaskPaths(slot); track path) { <option [value]="path">{{ path }}</option> }</select></label><label>Cor {{ slot }}<input type="color" [ngModel]="layerColor(slot)" (ngModelChange)="setLayerColor(slot, $event)" /></label> } }
              @if (maskSlots.length || selectedAsset.category !== 'body') { <section class="mask-tools">
                @if (selectedAsset.category !== 'body') { <label>Máscara de ocultação<select [ngModel]="occlusionMaskValue" (ngModelChange)="setOcclusionMask($event)"><option value="">Sem máscara</option>@for (path of registeredOcclusionMaskPaths; track path) { <option [value]="path">{{ path }}</option> }</select></label> }
                <h4>Editor de máscaras · {{ selectedAsset.name }}</h4>
                <label>Tipo de máscara<select [(ngModel)]="maskKind"><option value="color">Recolorir região</option><option value="occlusion">Ocultar base</option></select></label>
                @if (maskKind === 'color') { <label>Slot de cor<select [(ngModel)]="maskSlot"><option value="">Escolha um slot</option>@for (slot of maskSlots; track slot) { <option [value]="slot">{{ slot }}</option> }</select></label> }
                <div class="mask-actions"><button type="button" (click)="beginMaskEditor()" [disabled]="selectedAsset.artworkStatus !== 'available' || maskKind === 'color' && !maskSlot || maskKind === 'occlusion' && selectedAsset.category === 'body'">Pintar região</button><button type="button" (click)="createBlankMask()" [disabled]="!maskEditorActive">Nova máscara vazia</button><button type="button" (click)="generateAlphaMask()" [disabled]="!maskEditorActive">Usar alfa do asset</button></div>
                <div class="mask-actions"><label>Importar PNG<input type="file" accept="image/png" (change)="importMask($event)" [disabled]="!maskEditorActive" /></label><label>Pincel {{ maskBrushSize }} px<input type="range" min="2" max="128" step="1" [(ngModel)]="maskBrushSize" [disabled]="!maskEditorActive" /></label></div>
                <div class="mask-actions"><label>Ferramenta<select [(ngModel)]="maskTool" [disabled]="!maskEditorActive"><option value="paint">Pintar</option><option value="erase">Apagar</option><option value="view">Visualizar</option></select></label><label class="check"><input type="checkbox" [(ngModel)]="showMaskRegion" (ngModelChange)="refreshMaskOverlay()" /> Mostrar região afetada</label></div>
                <div class="mask-actions"><button type="button" (click)="undoMask()" [disabled]="!maskUndoStack.length">Desfazer traço</button><button type="button" (click)="redoMask()" [disabled]="!maskRedoStack.length">Refazer traço</button><button type="button" (click)="saveMaskDraft()" [disabled]="!maskDraftUrl">Salvar rascunho</button><button type="button" (click)="exportMask()" [disabled]="!maskDraftUrl">Exportar PNG</button><button type="button" (click)="maskEditorActive = false">Fechar</button></div>
                <small>As máscaras de recoloração acompanham a camada selecionada. As de ocultação usam o canvas da base atual e removem pixels antes da composição. Rascunhos não entram no catálogo público antes da revisão visual.</small>
              </section> }
              @if (!registeredMaskPaths.length && (maskSlots.length || selectedAsset.category !== 'body')) { <p class="mask-empty">Não há máscara registrada para este asset e base. A pintura fica como rascunho até ser revisada e exportada.</p> }
              <button type="button" (click)="resetAdjustment()">Restaurar ajuste deste asset</button>
            </div> }
          </section>
        </div>
        <footer class="studio-footer"><button type="button" [disabled]="!canUndo" (click)="undo()">Desfazer</button><button type="button" [disabled]="!canRedo" (click)="redo()">Refazer</button><span class="footer-spacer"></span><button type="button" (click)="importInput.click()">Importar</button><input #importInput hidden type="file" accept="application/json,.json" (change)="importConfig($event)" /><button type="button" (click)="exportConfig()">Exportar ajustes</button><button type="button" (click)="exportCatalog()">Exportar catálogo</button><button type="button" class="primary" (click)="save()">Salvar ajustes</button></footer>
      }
    </main>
  `,
  styleUrl: './miniature-asset-studio-page.css',
})
export class MiniatureAssetStudioPage {
  private readonly catalogs = inject(MiniatureCatalogService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  @ViewChild('stage') stageRef?: ElementRef<HTMLElement>;
  @ViewChild('maskOverlay') maskOverlayRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('normalizerSourceCanvas') normalizerSourceCanvasRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('normalizerOutputCanvas') normalizerOutputCanvasRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('registeredLayerOverlay') registeredLayerOverlayRef?: ElementRef<HTMLCanvasElement>;
  catalog?: MiniatureCatalog;
  private baseCatalog?: MiniatureCatalog;
  config?: MiniatureAssetStudioConfig;
  appearance: CharacterMiniatureAppearance = createCharacterMiniatureAppearance();
  compositionIssues: MiniatureCompositionIssue[] = [];
  readonly categories = ['body', 'skin-tone', 'face', 'eyes', 'eyebrows', 'nose', 'mouth', 'makeup', 'hair', 'beard', 'species-trait', 'clothing', 'armor', 'weapon', 'shield', 'accessory'] as const;
  activeCategory: typeof this.categories[number] = 'body';
  bodyId = '';
  selectedAssetId = '';
  selectedLayerId = '';
  activeAnchor = '';
  search = '';
  zoom = 1;
  showGrid = false;
  showAnchors = true;
  panMode = false;
  showMask = false;
  placingAnchor = false;
  newAnchorId = '';
  compareBefore = false;
  private comparisonCatalog?: MiniatureCatalog;
  private comparisonAppearance?: CharacterMiniatureAppearance;
  private previewAppearanceCache?: {
    appearance: CharacterMiniatureAppearance;
    showNormalizer: boolean;
    category: NormalizerCategory;
    hasTransform: boolean;
    drafts: NormalizerDraftLayer[];
    isolatedLayerId: string;
    value: CharacterMiniatureAppearance;
  };
  isolatedLayerId = '';
  panX = 0;
  panY = 0;
  portrait = false;
  error = '';
  maskEditorActive = false;
  maskKind: 'color' | 'occlusion' = 'color';
  maskSlot = '';
  maskTool: 'paint' | 'erase' | 'view' = 'paint';
  maskBrushSize = 28;
  showMaskRegion = true;
  maskDraftUrl = '';
  readonly maskUndoStack: string[] = [];
  readonly maskRedoStack: string[] = [];
  private maskCanvas?: HTMLCanvasElement;
  private maskPointer = false;
  private maskLastPoint?: MiniaturePoint;
  private maskDrafts: Record<string, string> = {};
  private maskPreviewCatalog?: MiniatureCatalog;
  private drag?: { kind: 'asset' | 'anchor' | 'pan'; pointerId: number; x: number; y: number; name?: string };
  private history: MiniatureAssetStudioConfig[] = [];
  private historyIndex = -1;
  normalizerOpen = false;
  normalizerCategory: NormalizerCategory = 'mouth';
  normalizerImage?: HTMLImageElement;
  normalizerCanvasWidth = 0;
  normalizerCanvasHeight = 0;
  normalizerWorkingCanvas?: HTMLCanvasElement;
  normalizerCrop?: { x: number; y: number; width: number; height: number };
  normalizerTool: 'crop' | 'anchor-a' | 'anchor-b' | 'remove-background' | 'erase' | 'lip-mask' | 'lip-mask-erase' | 'lip-select' = 'crop';
  normalizerTolerance = 24;
  normalizerBrushSize = 22;
  normalizerSourceA?: ArtPoint;
  normalizerSourceB?: ArtPoint;
  normalizerTargetAnchorA = 'mouth';
  normalizerTargetAnchorB = 'chin';
  normalizerScaleMultiplier = 1;
  normalizerRotationOffset = 0;
  normalizerOffsetX = 0;
  normalizerOffsetY = 0;
  normalizerLipColor = 'natural';
  normalizerCustomLipColor = '#c92843';
  normalizerColorMask?: HTMLCanvasElement;
  normalizerShowInComposition = false;
  normalizerDraftLayers: NormalizerDraftLayer[] = [];
  private normalizerPointerActive = false;
  private normalizerLastPoint?: ArtPoint;
  private normalizerCropStart?: ArtPoint;

  constructor() { void this.initialize(); }
  get speciesId(): string { return SPECIES; }
  get bodyTypeId(): string { return this.catalog?.bodyTypes[0]?.id ?? ''; }
  get bodyComponent(): MiniatureCatalogComponent | undefined { return this.catalog?.categories.body.find((item) => item.id === this.bodyId); }
  get previewCatalog(): MiniatureCatalog { return this.compareBefore ? this.comparisonCatalog ?? this.baseCatalog! : this.maskEditorActive ? this.maskPreviewCatalog ?? this.catalog! : this.catalog!; }
  get previewAppearance(): CharacterMiniatureAppearance {
    const appearance = this.compareBefore ? this.comparisonAppearance ?? this.appearance : this.appearance;
    const hasTransform = !!this.normalizerTransform;
    const cached = this.previewAppearanceCache;
    if (cached && cached.appearance === appearance && cached.showNormalizer === this.normalizerShowInComposition
      && cached.category === this.normalizerCategory && cached.hasTransform === hasTransform
      && cached.drafts === this.normalizerDraftLayers && cached.isolatedLayerId === this.isolatedLayerId) return cached.value;
    let layers = appearance.layers;
    if (this.normalizerShowInComposition) {
      const categories = new Set(this.normalizerDraftLayers.map((draft) => draft.category));
      if (hasTransform) categories.add(this.normalizerCategory);
      const filtered = layers.filter((layer) => !categories.has(layer.component as NormalizerCategory));
      if (filtered.length !== layers.length) layers = filtered;
    }
    if (this.isolatedLayerId) {
      const filtered = layers.filter((layer) => layer.id === this.isolatedLayerId);
      if (filtered.length !== layers.length) layers = filtered;
    }
    const value = layers === appearance.layers ? appearance : { ...appearance, layers };
    this.previewAppearanceCache = { appearance, showNormalizer: this.normalizerShowInComposition, category: this.normalizerCategory,
      hasTransform, drafts: this.normalizerDraftLayers, isolatedLayerId: this.isolatedLayerId, value };
    return value;
  }
  get selectedAsset(): MiniatureCatalogComponent | undefined { return this.catalog ? getMiniatureComponents(this.catalog).find((item) => item.id === this.selectedAssetId) : undefined; }
  get selectedLayer(): CharacterMiniatureAppearance['layers'][number] | undefined { return this.appearance.layers.find((layer) => layer.id === this.selectedLayerId); }
  get visibleAssets(): MiniatureCatalogComponent[] { return (this.catalog?.categories[this.activeCategory] ?? []).filter((asset) => !this.search || `${asset.name} ${asset.id}`.toLocaleLowerCase('pt-BR').includes(this.search.toLocaleLowerCase('pt-BR'))); }
  get anchorRows(): Array<{ name: string; point: MiniaturePoint }> { return Object.entries(this.bodyComponent?.anchors ?? {}).map(([name, point]) => ({ name, point })); }
  get missingAnatomicalAnchors(): string[] { return [...new Set([...MINIATURE_ANATOMICAL_ANCHOR_NAMES, ...(this.catalog?.standardAnchors ?? [])])].filter((name) => !this.bodyComponent?.anchors[name]); }
  get adjustment(): MiniatureAssetAdjustment { return this.currentAdjustment(); }
  get sharedAnchors(): string[] { return this.selectedAsset && this.bodyComponent ? Object.keys(this.selectedAsset.anchors).filter((name) => this.bodyComponent!.anchors[name]) : []; }
  get maskRows(): Array<{ name: string; path: string }> {
    const asset = this.selectedAsset;
    if (!asset) return [];
    const byBody = asset.studioMasksByBody?.[this.bodyId];
    return [...Object.entries({ ...asset.colorMasks, ...byBody?.colorMasks }).map(([name, path]) => ({ name, path })),
      ...((byBody?.bodyOcclusionMask ?? asset.bodyOcclusionMask) ? [{ name: 'occlusion', path: byBody?.bodyOcclusionMask ?? asset.bodyOcclusionMask! }] : [])];
  }
  get maskSlots(): string[] { return Object.keys(this.selectedAsset?.colorSlots ?? {}); }
  get bodyAnchorNames(): string[] { return Object.keys(this.bodyComponent?.anchors ?? {}); }
  get normalizerTransform() {
    const sourceA = this.normalizerSourceA; const sourceB = this.normalizerSourceB;
    const targetA = this.bodyComponent?.anchors[this.normalizerTargetAnchorA];
    const targetB = this.bodyComponent?.anchors[this.normalizerTargetAnchorB];
    if (!sourceA || !sourceB || !targetA || !targetB || !this.normalizerWorkingCanvas) return undefined;
    try { return solveArtRegistration({ sourceA, sourceB, targetA, targetB, scaleMultiplier: Number(this.normalizerScaleMultiplier),
      rotationOffsetDegrees: Number(this.normalizerRotationOffset), offsetX: Number(this.normalizerOffsetX), offsetY: Number(this.normalizerOffsetY) }); }
    catch { return undefined; }
  }
  get normalizerAnchorStatus(): string {
    if (!this.normalizerWorkingCanvas) return 'Importe uma imagem e aplique um recorte.';
    const count = Number(Boolean(this.normalizerSourceA)) + Number(Boolean(this.normalizerSourceB));
    if (count < 2) return `Marque ${2 - count} ponto(s) na peça importada.`;
    if (!this.bodyComponent?.anchors[this.normalizerTargetAnchorA] || !this.bodyComponent?.anchors[this.normalizerTargetAnchorB]) return 'Escolha duas âncoras diferentes existentes na base.';
    return this.normalizerTransform ? 'Registro calculado pelas duas âncoras; a escala é uniforme.' : 'As âncoras coincidem ou não formam uma transformação válida.';
  }
  get normalizerRotationDegrees(): number { return (this.normalizerTransform?.rotation ?? 0) * 180 / Math.PI; }
  get registeredMaskPaths(): string[] {
    const asset = this.selectedAsset;
    if (!asset) return [];
    const masks = asset.studioMasksByBody?.[this.bodyId];
    return [...new Set([...Object.values(asset.colorMasks ?? {}), ...(asset.bodyOcclusionMask ? [asset.bodyOcclusionMask] : []),
      ...Object.values(masks?.colorMasks ?? {}), ...(masks?.bodyOcclusionMask ? [masks.bodyOcclusionMask] : [])])];
  }
  registeredColorMaskPaths(slot: string): string[] {
    const asset = this.selectedAsset;
    if (!asset) return [];
    const override = this.config?.masks[asset.id]?.[this.bodyId]?.colorMasks;
    const paths = [asset.colorMasks?.[slot], asset.studioMasksByBody?.[this.bodyId]?.colorMasks[slot], override && Object.hasOwn(override, slot) ? override[slot] ?? undefined : undefined];
    return [...new Set(paths.filter((path): path is string => Boolean(path)))];
  }
  get registeredOcclusionMaskPaths(): string[] {
    const asset = this.selectedAsset;
    if (!asset) return [];
    const override = this.config?.masks[asset.id]?.[this.bodyId];
    if (override && Object.hasOwn(override, 'bodyOcclusionMask')) return override.bodyOcclusionMask ? [override.bodyOcclusionMask] : [];
    const path = asset.studioMasksByBody?.[this.bodyId]?.bodyOcclusionMask ?? asset.bodyOcclusionMask;
    return path ? [path] : [];
  }
  get occlusionMaskValue(): string {
    const override = this.config?.masks[this.selectedAssetId]?.[this.bodyId];
    if (override && Object.hasOwn(override, 'bodyOcclusionMask')) return override.bodyOcclusionMask ?? '';
    return this.selectedAsset?.studioMasksByBody?.[this.bodyId]?.bodyOcclusionMask ?? this.selectedAsset?.bodyOcclusionMask ?? '';
  }
  get canUndo(): boolean { return this.historyIndex > 0; }
  get canRedo(): boolean { return this.historyIndex < this.history.length - 1; }

  categoryLabel(category: string): string { return ({ 'skin-tone': 'Pele', face: 'Cabeça', eyes: 'Olhos', eyebrows: 'Sobrancelhas', nose: 'Nariz', mouth: 'Boca', makeup: 'Maquiagem', hair: 'Cabelo', beard: 'Barba', 'species-trait': 'Traços de espécie', clothing: 'Roupas', armor: 'Armadura', weapon: 'Armas', shield: 'Escudos', accessory: 'Acessórios', body: 'Corpo' } as Record<string, string>)[category] ?? category; }
  component(id: string): MiniatureCatalogComponent | undefined { return this.catalog ? getMiniatureComponents(this.catalog).find((item) => item.id === id) : undefined; }
  isFacialCategory(category: string): boolean { return ['face', 'eyes', 'eyebrows', 'nose', 'mouth', 'beard', 'hair'].includes(category); }
  thumbnailTransformOrigin(category: string): string {
    const focusY: Record<string, number> = { face: 0.105, eyes: 0.14, eyebrows: 0.085, nose: 0.13, mouth: 0.18, hair: 0.055, beard: 0.17 };
    const scale = 5;
    const origin = ((0.5 - scale * (focusY[category] ?? 0.12)) / (1 - scale)) * 100;
    return `50% ${origin.toFixed(2)}%`;
  }
  setCategory(category: typeof this.categories[number]): void {
    this.activeCategory = category;
    this.selectedAssetId = '';
    this.search = '';
    this.portrait = ['face', 'eyes', 'eyebrows', 'nose', 'mouth', 'beard', 'hair'].includes(category);
  }
  zoomIn(): void { this.zoom = Math.min(2.5, Math.round((this.zoom + .1) * 10) / 10); }
  zoomOut(): void { this.zoom = Math.max(.5, Math.round((this.zoom - .1) * 10) / 10); }
  toggleCompare(): void {
    this.compareBefore = !this.compareBefore;
    if (this.compareBefore && this.baseCatalog) {
      this.comparisonCatalog = { ...this.baseCatalog, categories: Object.fromEntries(Object.entries(this.baseCatalog.categories).map(([category, assets]) => [category,
        assets.map((asset) => ({ ...asset, bodyOcclusionMask: undefined, ...(asset.studioMasksByBody ? { studioMasksByBody: Object.fromEntries(Object.entries(asset.studioMasksByBody).map(([bodyId, masks]) => [bodyId, { ...masks, bodyOcclusionMask: undefined }])) } : {}) }))])) as MiniatureCatalog['categories'] };
      this.comparisonAppearance = { ...this.appearance, layers: this.appearance.layers.map((layer) => ({ ...layer, colors: undefined })) };
    }
    this.refreshCompositionIssues();
    this.refreshMaskOverlay();
  }
  async changeBody(id: string): Promise<void> {
    this.bodyId = id;
    this.activeCategory = 'body'; this.search = '';
    const base = this.catalog!;
    let appearance = restoreDefaultMiniatureAppearance(base, SPECIES, this.bodyTypeId);
    try { appearance = selectMiniatureComponent(appearance, base, id, SPECIES); } catch { appearance = { formatVersion: 1, bodyTypeId: this.bodyTypeId, layers: [] }; }
    this.appearance = appearance;
    this.selectedLayerId = appearance.layers.find((layer) => layer.component === 'body')?.id ?? '';
    this.selectedAssetId = id; this.maskSlot = Object.keys(this.selectedAsset?.colorSlots ?? {})[0] ?? '';
    if (!this.bodyComponent?.anchors[this.normalizerTargetAnchorA]) this.normalizerTargetAnchorA = this.bodyAnchorNames[0] ?? '';
    if (!this.bodyComponent?.anchors[this.normalizerTargetAnchorB] || this.normalizerTargetAnchorB === this.normalizerTargetAnchorA) {
      this.normalizerTargetAnchorB = this.bodyAnchorNames.find((name) => name !== this.normalizerTargetAnchorA) ?? '';
    }
    this.refreshCompositionIssues();
    this.redrawNormalizer();
  }
  selectAsset(asset: MiniatureCatalogComponent): void {
    this.selectedAssetId = asset.id; this.activeAnchor = ''; this.maskSlot = Object.keys(asset.colorSlots ?? {})[0] ?? '';
    if (asset.artworkStatus !== 'available' || asset.availability !== 'available') return;
    try {
      this.appearance = selectMiniatureComponent(this.appearance, this.catalog!, asset.id, SPECIES, asset.side);
      this.selectedLayerId = this.appearance.layers.find((layer) => layer.asset.id === asset.id)?.id ?? '';
      this.refreshCompositionIssues();
    } catch (error) { this.error = error instanceof Error ? error.message : 'Asset incompatível com esta composição.'; }
  }
  selectLayer(id: string): void { this.selectedLayerId = id; this.selectedAssetId = this.selectedLayer?.asset.id ?? ''; this.activeCategory = this.selectedLayer?.component ?? this.activeCategory; }
  toggleVisibility(id: string, value?: boolean): void { const adjustment = this.currentAdjustment(id); this.writeAdjustment(id, { visible: value ?? !adjustment.visible }); }
  isVisible(id: string): boolean { return this.currentAdjustment(id).visible; }
  updateAdjustment(patch: Partial<MiniatureAssetAdjustment>): void { if (this.selectedAsset) this.writeAdjustment(this.selectedAsset.id, patch); }
  setCompatibility(value: 'yes' | 'no'): void { this.updateAdjustment({ compatible: value === 'yes' }); }
  isCompatible(id: string): boolean { return this.currentAdjustment(id).compatible; }
  setAssetAnchor(name: string): void { this.updateAdjustment({ anchor: name || undefined }); }
  maskValue(slot: string): string { const overrides = this.config?.masks[this.selectedAssetId]?.[this.bodyId]?.colorMasks; const body = this.selectedAsset?.studioMasksByBody?.[this.bodyId]?.colorMasks; return overrides && Object.hasOwn(overrides, slot) ? overrides[slot] ?? '' : body?.[slot] ?? this.selectedAsset?.colorMasks?.[slot] ?? ''; }
  setColorMask(slot: string, path: string): void {
    if (!this.config || !this.selectedAsset) return;
    const byBody = this.config.masks[this.selectedAsset.id] ??= {};
    const current = byBody[this.bodyId] ??= {};
    current.colorMasks ??= {};
    current.colorMasks[slot] = path || null; this.refreshCatalog(); this.recordHistory();
  }
  setOcclusionMask(path: string): void {
    if (!this.config || !this.selectedAsset) return;
    const byBody = this.config.masks[this.selectedAsset.id] ??= {};
    const current = byBody[this.bodyId] ??= {};
    current.bodyOcclusionMask = path || null; this.refreshCatalog(); this.recordHistory();
  }
  layerColor(slot: string): string { return this.selectedLayer?.colors?.[slot] ?? this.selectedAsset?.colorSlots?.[slot] ?? '#ffffff'; }
  setLayerColor(slot: string, color: string): void {
    if (!this.selectedLayer || !/^#[\da-fA-F]{6}$/.test(color)) return;
    this.appearance = { ...this.appearance, layers: this.appearance.layers.map((layer) => layer.id === this.selectedLayerId
      ? { ...layer, colors: { ...layer.colors, [slot]: color } } : layer) };
  }
  async importFacialArtwork(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement; const file = input.files?.[0];
    if (!file) return;
    try {
      if (!file.size || file.size > 16 * 1024 * 1024) throw new Error('A imagem-fonte precisa ter até 16 MB.');
      if (file.type && !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('Use um arquivo PNG, JPEG ou WebP.');
      const image = await loadStudioImage(await readStudioFile(file));
      if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth > 4096 || image.naturalHeight > 4096
        || image.naturalWidth * image.naturalHeight > 16 * 1024 * 1024) {
        throw new Error('A imagem-fonte deve ter até 4096 × 4096 px e 16 megapixels.');
      }
      this.normalizerImage = image; this.normalizerCanvasWidth = image.naturalWidth; this.normalizerCanvasHeight = image.naturalHeight;
      this.normalizerWorkingCanvas = undefined; this.normalizerCrop = undefined; this.normalizerSourceA = undefined; this.normalizerSourceB = undefined; this.normalizerColorMask = undefined;
      this.normalizerScaleMultiplier = 1; this.normalizerRotationOffset = 0; this.normalizerOffsetX = 0; this.normalizerOffsetY = 0;
      this.error = `${file.name} importado (${image.naturalWidth} × ${image.naturalHeight}). Selecione uma região antes de registrar.`;
      this.changeDetector.markForCheck(); window.setTimeout(() => this.redrawNormalizer(), 0);
    } catch (error) { this.error = error instanceof Error ? error.message : 'Não foi possível importar a imagem.'; }
    finally { input.value = ''; }
  }
  toggleNormalizerComposition(): void {
    this.normalizerShowInComposition = !this.normalizerShowInComposition;
    this.changeDetector.markForCheck(); window.setTimeout(() => this.redrawNormalizer(), 0);
  }
  setNormalizerCategory(category: NormalizerCategory): void {
    this.normalizerCategory = category;
    const preferred: Record<typeof category, [string, string]> = {
      eyes: ['eyes', 'nose'], eyebrows: ['eyebrows', 'eyes'], nose: ['nose', 'mouth'], mouth: ['mouth', 'chin'],
    };
    const [anchorA, anchorB] = preferred[category];
    if (this.bodyComponent?.anchors[anchorA]) this.normalizerTargetAnchorA = anchorA;
    if (this.bodyComponent?.anchors[anchorB]) this.normalizerTargetAnchorB = anchorB;
    this.redrawNormalizer();
  }
  saveNormalizerDraftLayer(): void {
    const source = this.normalizerWorkingCanvas; const transform = this.normalizerTransform;
    if (!source || !transform) return;
    if (!canvasHasTransparentPixels(source)) { this.error = 'A camada precisa conter transparência real. Remova o fundo ou importe um PNG com alfa antes de adicioná-la à prévia.'; return; }
    const artwork = this.renderRegisteredArtwork(false); if (!artwork) return;
    const image = cloneCanvas(artwork); const mask = this.createNormalizedMask();
    this.normalizerDraftLayers = [...this.normalizerDraftLayers.filter((draft) => draft.category !== this.normalizerCategory),
      { category: this.normalizerCategory, artwork: image, ...(mask ? { mask } : {}) }];
    this.normalizerShowInComposition = true;
    this.error = `Camada ${this.normalizerCategory} adicionada à composição experimental desta sessão. Ela continua fora do catálogo.`;
    this.changeDetector.markForCheck(); window.setTimeout(() => this.redrawNormalizer(), 0);
  }
  removeNormalizerDraftLayer(category: NormalizerCategory): void {
    this.normalizerDraftLayers = this.normalizerDraftLayers.filter((draft) => draft.category !== category);
    if (!this.normalizerDraftLayers.length) this.normalizerShowInComposition = false;
    this.changeDetector.markForCheck(); window.setTimeout(() => this.redrawNormalizer(), 0);
  }
  applyFacialCrop(): void {
    if (!this.normalizerImage || !this.normalizerCrop) return;
    const { x, y, width, height } = this.normalizerCrop;
    if (width < 3 || height < 3) { this.error = 'O recorte precisa incluir uma região maior.'; return; }
    const crop = document.createElement('canvas'); crop.width = Math.ceil(width); crop.height = Math.ceil(height);
    crop.getContext('2d')!.drawImage(this.normalizerImage, x, y, width, height, 0, 0, crop.width, crop.height);
    this.normalizerWorkingCanvas = crop; this.normalizerCanvasWidth = crop.width; this.normalizerCanvasHeight = crop.height;
    this.normalizerCrop = undefined; this.normalizerSourceA = undefined; this.normalizerSourceB = undefined; this.normalizerColorMask = undefined;
    this.changeDetector.markForCheck(); window.setTimeout(() => this.redrawNormalizer(), 0);
  }
  resetFacialCrop(): void {
    if (!this.normalizerImage) return;
    this.normalizerWorkingCanvas = undefined; this.normalizerCanvasWidth = this.normalizerImage.naturalWidth; this.normalizerCanvasHeight = this.normalizerImage.naturalHeight;
    this.normalizerCrop = undefined; this.normalizerSourceA = undefined; this.normalizerSourceB = undefined; this.normalizerColorMask = undefined;
    this.changeDetector.markForCheck(); window.setTimeout(() => this.redrawNormalizer(), 0);
  }
  clearFacialCrop(): void {
    const canvas = this.normalizerWorkingCanvas; if (!canvas) return;
    canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height); this.normalizerColorMask = undefined; this.redrawNormalizer();
  }
  clearNormalizerLipMask(): void { this.normalizerColorMask = undefined; this.redrawNormalizer(); }
  normalizerPointerDown(event: PointerEvent): void {
    event.preventDefault(); event.stopPropagation();
    const canvas = event.currentTarget as HTMLCanvasElement; const point = this.normalizerPoint(event, canvas);
    if (this.normalizerTool === 'crop' && !this.normalizerWorkingCanvas) { this.normalizerCropStart = point; this.normalizerCrop = { x: point.x, y: point.y, width: 0, height: 0 }; this.normalizerPointerActive = true; canvas.setPointerCapture(event.pointerId); this.redrawNormalizer(); return; }
    const working = this.normalizerWorkingCanvas; if (!working) { this.error = 'Aplique um recorte para editar os pixels e marcar âncoras.'; return; }
    if (this.normalizerTool === 'anchor-a' || this.normalizerTool === 'anchor-b') {
      if (this.normalizerTool === 'anchor-a') this.normalizerSourceA = point; else this.normalizerSourceB = point;
      this.redrawNormalizer(); return;
    }
    if (this.normalizerTool === 'remove-background') {
      const context = working.getContext('2d', { willReadFrequently: true })!; const pixels = context.getImageData(0, 0, working.width, working.height);
      const originalPixels = new Uint8ClampedArray(pixels.data);
      const removed = clearConnectedColor(pixels.data, working.width, working.height, point.x, point.y, Number(this.normalizerTolerance));
      const keep = this.normalizerColorMask?.getContext('2d')?.getImageData(0, 0, working.width, working.height).data;
      if (keep) for (let i = 3; i < keep.length; i += 4) if (keep[i]) {
        pixels.data[i - 3] = originalPixels[i - 3]; pixels.data[i - 2] = originalPixels[i - 2];
        pixels.data[i - 1] = originalPixels[i - 1]; pixels.data[i] = originalPixels[i];
      }
      context.putImageData(pixels, 0, 0); this.error = `${removed} pixels conectados removidos.`; this.redrawNormalizer(); return;
    }
    if (this.normalizerTool === 'lip-mask' || this.normalizerTool === 'lip-mask-erase') {
      if (this.normalizerCategory !== 'mouth') { this.error = 'A máscara labial está disponível no elemento Boca.'; return; }
      const mask = this.ensureNormalizerColorMask(working.width, working.height);
      this.normalizerPointerActive = true; this.normalizerLastPoint = point; canvas.setPointerCapture(event.pointerId);
      this.paintNormalizerMask(mask, point, point, this.normalizerTool === 'lip-mask-erase'); this.redrawNormalizer(); return;
    }
    if (this.normalizerTool === 'lip-select') {
      if (this.normalizerCategory !== 'mouth') { this.error = 'A seleção de superfície labial está disponível no elemento Boca.'; return; }
      const pixels = working.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, working.width, working.height);
      const selection = selectConnectedColor(pixels.data, working.width, working.height, point.x, point.y, Number(this.normalizerTolerance));
      const mask = this.normalizerColorMask ?? document.createElement('canvas'); mask.width = working.width; mask.height = working.height;
      const maskContext = mask.getContext('2d')!; const existing = maskContext.getImageData(0, 0, mask.width, mask.height);
      for (let i = 3; i < selection.length; i += 4) existing.data[i] = Math.max(existing.data[i], selection[i]);
      for (let i = 0; i < existing.data.length; i += 4) existing.data[i] = existing.data[i + 1] = existing.data[i + 2] = 255;
      maskContext.putImageData(existing, 0, 0); this.normalizerColorMask = mask; this.redrawNormalizer(); return;
    }
    if (this.normalizerTool === 'erase') {
      this.normalizerPointerActive = true; this.normalizerLastPoint = point; canvas.setPointerCapture(event.pointerId); this.eraseNormalizerStroke(point, point); this.redrawNormalizer();
    }
  }
  normalizerPointerMove(event: PointerEvent): void {
    if (!this.normalizerPointerActive) return;
    event.preventDefault(); event.stopPropagation(); const canvas = event.currentTarget as HTMLCanvasElement; const point = this.normalizerPoint(event, canvas);
    if (this.normalizerTool === 'crop' && this.normalizerCropStart) {
      const x = Math.min(this.normalizerCropStart.x, point.x); const y = Math.min(this.normalizerCropStart.y, point.y);
      this.normalizerCrop = { x, y, width: Math.abs(point.x - this.normalizerCropStart.x), height: Math.abs(point.y - this.normalizerCropStart.y) }; this.redrawNormalizer();
    } else if ((this.normalizerTool === 'erase' || this.normalizerTool === 'lip-mask' || this.normalizerTool === 'lip-mask-erase') && this.normalizerLastPoint) {
      if ((this.normalizerTool === 'lip-mask' || this.normalizerTool === 'lip-mask-erase') && this.normalizerColorMask) {
        this.paintNormalizerMask(this.normalizerColorMask, this.normalizerLastPoint, point, this.normalizerTool === 'lip-mask-erase');
      }
      else if (this.normalizerTool === 'erase') this.eraseNormalizerStroke(this.normalizerLastPoint, point);
      this.normalizerLastPoint = point; this.redrawNormalizer();
    }
  }
  normalizerPointerUp(): void { this.normalizerPointerActive = false; this.normalizerCropStart = undefined; this.normalizerLastPoint = undefined; }
  redrawNormalizer(): void {
    const sourceCanvas = this.normalizerSourceCanvasRef?.nativeElement;
    if (sourceCanvas) {
      const context = sourceCanvas.getContext('2d');
      if (context) {
        context.clearRect(0, 0, sourceCanvas.width, sourceCanvas.height);
        const source = this.normalizerWorkingCanvas ?? this.normalizerImage;
        if (source) context.drawImage(source, 0, 0, sourceCanvas.width, sourceCanvas.height);
        if (this.normalizerColorMask && this.normalizerWorkingCanvas) {
          const tint = document.createElement('canvas'); tint.width = sourceCanvas.width; tint.height = sourceCanvas.height;
          const tintContext = tint.getContext('2d')!; tintContext.drawImage(this.normalizerColorMask, 0, 0);
          tintContext.globalCompositeOperation = 'source-in'; tintContext.fillStyle = '#f12bcb'; tintContext.fillRect(0, 0, tint.width, tint.height);
          context.save(); context.globalAlpha = .55; context.drawImage(tint, 0, 0); context.restore();
        }
        if (this.normalizerCrop && !this.normalizerWorkingCanvas) {
          context.save(); context.strokeStyle = '#f0a6ff'; context.lineWidth = Math.max(2, sourceCanvas.width / 500); context.setLineDash([8, 5]);
          context.strokeRect(this.normalizerCrop.x, this.normalizerCrop.y, this.normalizerCrop.width, this.normalizerCrop.height); context.restore();
        }
        for (const [point, label] of [[this.normalizerSourceA, 'A'], [this.normalizerSourceB, 'B']] as const) if (point) {
          context.beginPath(); context.arc(point.x, point.y, Math.max(8, sourceCanvas.width / 90), 0, Math.PI * 2); context.fillStyle = '#ed9bff'; context.fill();
          context.fillStyle = '#160d1c'; context.font = `bold ${Math.max(12, sourceCanvas.width / 50)}px sans-serif`; context.fillText(label, point.x + 8, point.y - 8);
        }
      }
    }
    this.renderRegisteredArtwork(true);
  }
  exportRegisteredArtwork(): void {
    if (this.normalizerWorkingCanvas && !canvasHasTransparentPixels(this.normalizerWorkingCanvas)) {
      this.error = 'A camada precisa conter transparência real. Remova o fundo ou importe um PNG com alfa antes de exportar.'; return;
    }
    const canvas = this.renderRegisteredArtwork(false); if (canvas) this.downloadCanvas(canvas, `facial-${this.normalizerCategory}-registered-1024.png`);
    this.renderRegisteredArtwork(true);
  }
  exportRegisteredLipMask(): void {
    const canvas = this.createNormalizedMask(); if (canvas) this.downloadCanvas(canvas, 'facial-lip-color-mask-registered-1024.png');
  }
  private renderRegisteredArtwork(applyLipColor: boolean): HTMLCanvasElement | undefined {
    const canvas = this.normalizerOutputCanvasRef?.nativeElement; const source = this.normalizerWorkingCanvas; const transform = this.normalizerTransform;
    if (!canvas || !source) return undefined;
    const context = canvas.getContext('2d')!; context.setTransform(1, 0, 0, 1, 0, 0); context.clearRect(0, 0, 1024, 1024);
    let artwork: CanvasImageSource = source;
    const color = this.normalizerLipColor === 'natural' ? '' : this.normalizerLipColor;
    if (applyLipColor && this.normalizerCategory === 'mouth' && color && this.normalizerColorMask) {
      artwork = tintCanvasByMask(source, this.normalizerColorMask, color);
    }
    if (transform) {
      context.setTransform(transform.scale * Math.cos(transform.rotation), transform.scale * Math.sin(transform.rotation),
        -transform.scale * Math.sin(transform.rotation), transform.scale * Math.cos(transform.rotation), transform.translateX, transform.translateY);
      context.drawImage(artwork, 0, 0); context.setTransform(1, 0, 0, 1, 0, 0);
    }
    const overlay = this.registeredLayerOverlayRef?.nativeElement;
    if (overlay) {
      const overlayContext = overlay.getContext('2d')!; overlayContext.clearRect(0, 0, 1024, 1024);
      if (this.normalizerShowInComposition) {
        for (const draft of this.normalizerDraftLayers) overlayContext.drawImage(this.tintedDraftArtwork(draft), 0, 0);
        if (transform && !this.normalizerDraftLayers.some((draft) => draft.category === this.normalizerCategory)) overlayContext.drawImage(canvas, 0, 0);
      }
    }
    return canvas;
  }
  private createNormalizedMask(): HTMLCanvasElement | undefined {
    const transform = this.normalizerTransform; const mask = this.normalizerColorMask;
    if (!transform || !mask) return undefined;
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1024; const context = canvas.getContext('2d')!;
    context.setTransform(transform.scale * Math.cos(transform.rotation), transform.scale * Math.sin(transform.rotation),
      -transform.scale * Math.sin(transform.rotation), transform.scale * Math.cos(transform.rotation), transform.translateX, transform.translateY);
    context.drawImage(mask, 0, 0); return canvas;
  }
  private tintedDraftArtwork(draft: NormalizerDraftLayer): HTMLCanvasElement {
    const color = draft.category === 'mouth' && this.normalizerLipColor !== 'natural' ? this.normalizerLipColor : '';
    return color && draft.mask ? tintCanvasByMask(draft.artwork, draft.mask, color) : draft.artwork;
  }
  private normalizerPoint(event: PointerEvent, canvas: HTMLCanvasElement): ArtPoint {
    const rect = canvas.getBoundingClientRect(); return { x: clamp((event.clientX - rect.left) / rect.width * canvas.width, 0, canvas.width - 1), y: clamp((event.clientY - rect.top) / rect.height * canvas.height, 0, canvas.height - 1) };
  }
  private eraseNormalizerStroke(start: ArtPoint, end: ArtPoint): void {
    const canvas = this.normalizerWorkingCanvas; if (!canvas) return;
    const context = canvas.getContext('2d')!; context.save(); context.globalCompositeOperation = 'destination-out';
    context.strokeStyle = '#000'; context.lineWidth = Number(this.normalizerBrushSize); context.lineCap = 'round'; context.beginPath(); context.moveTo(start.x, start.y); context.lineTo(end.x, end.y); context.stroke();
    context.beginPath(); context.arc(end.x, end.y, Number(this.normalizerBrushSize) / 2, 0, Math.PI * 2); context.fill(); context.restore();
  }
  private ensureNormalizerColorMask(width: number, height: number): HTMLCanvasElement {
    if (!this.normalizerColorMask || this.normalizerColorMask.width !== width || this.normalizerColorMask.height !== height) {
      const mask = document.createElement('canvas'); mask.width = width; mask.height = height;
      if (this.normalizerColorMask) mask.getContext('2d')!.drawImage(this.normalizerColorMask, 0, 0, width, height);
      this.normalizerColorMask = mask;
    }
    return this.normalizerColorMask;
  }
  private paintNormalizerMask(mask: HTMLCanvasElement, start: ArtPoint, end: ArtPoint, erase: boolean): void {
    const context = mask.getContext('2d')!; context.save(); context.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
    context.strokeStyle = '#fff'; context.fillStyle = '#fff'; context.lineWidth = Number(this.normalizerBrushSize); context.lineCap = 'round'; context.lineJoin = 'round';
    context.beginPath(); context.moveTo(start.x, start.y); context.lineTo(end.x, end.y); context.stroke();
    context.beginPath(); context.arc(end.x, end.y, Number(this.normalizerBrushSize) / 2, 0, Math.PI * 2); context.fill(); context.restore();
  }
  private downloadCanvas(canvas: HTMLCanvasElement, filename: string): void { canvas.toBlob((blob) => { if (blob) this.downloadBlob(blob, filename); }, 'image/png'); }
  async beginMaskEditor(): Promise<void> {
    if (!this.selectedAsset || this.selectedAsset.availability !== 'available' || this.selectedAsset.artworkStatus !== 'available'
      || this.maskKind === 'color' && !this.maskSlot || this.maskKind === 'occlusion' && this.selectedAsset.category === 'body') return;
    this.maskEditorActive = true; this.maskTool = 'paint'; this.maskUndoStack.splice(0); this.maskRedoStack.splice(0);
    const saved = this.maskDrafts[this.maskDraftKey()] ?? (this.maskKind === 'color' ? this.maskValue(this.maskSlot) : this.occlusionMaskValue);
    if (saved) await this.loadMaskCanvas(saved); else this.clearMaskCanvas();
    this.maskDraftUrl = this.maskCanvas!.toDataURL('image/png'); this.updateMaskPreviewCatalog();
    window.setTimeout(() => this.refreshMaskOverlay(), 0);
  }
  createBlankMask(): void { this.pushMaskUndo(); this.clearMaskCanvas(); this.finishMaskEdit(); }
  async generateAlphaMask(): Promise<void> {
    const layer = this.composedPreview().layers.find((item) => item.componentId === this.selectedAssetId);
    if (!layer || !this.maskEditorActive) return;
    try {
      const image = await loadStudioImage(layer.source);
      if (image.naturalWidth !== 1024 || image.naturalHeight !== 1024) throw new Error('The artwork must use the 1024 × 1024 catalog canvas.');
      this.pushMaskUndo(); this.ensureMaskCanvas();
      const context = this.maskCanvas!.getContext('2d', { willReadFrequently: true })!;
      context.clearRect(0, 0, 1024, 1024); context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, 1024, 1024);
      for (let index = 0; index < pixels.data.length; index += 4) { pixels.data[index] = 255; pixels.data[index + 1] = 255; pixels.data[index + 2] = 255; }
      context.putImageData(pixels, 0, 0); this.finishMaskEdit();
    } catch (error) { this.error = error instanceof Error ? error.message : 'Could not generate a mask from this artwork.'; }
  }
  async importMask(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement; const file = input.files?.[0];
    if (!file || !this.maskEditorActive) return;
    try {
      if (!file.size || file.size > 16 * 1024 * 1024 || !file.name.toLowerCase().endsWith('.png')
        || file.type && file.type !== 'image/png') throw new Error('Importe um PNG de máscara com até 16 MB.');
      const source = await readStudioFile(file); const image = await loadStudioImage(source);
      if (image.naturalWidth !== 1024 || image.naturalHeight !== 1024) throw new Error('Imported masks must be 1024 × 1024 PNG files.');
      this.pushMaskUndo(); this.ensureMaskCanvas();
      const context = this.maskCanvas!.getContext('2d')!; context.clearRect(0, 0, 1024, 1024); context.drawImage(image, 0, 0); this.finishMaskEdit();
    } catch (error) { this.error = error instanceof Error ? error.message : 'Could not import the mask.'; }
    finally { input.value = ''; }
  }
  startMaskStroke(event: PointerEvent): void {
    event.preventDefault(); event.stopPropagation();
    if (!this.maskEditorActive || this.maskTool === 'view') return;
    this.pushMaskUndo(); this.maskPointer = true; this.maskLastPoint = this.maskPoint(event); this.strokeMask(this.maskLastPoint, this.maskLastPoint);
    (event.currentTarget as HTMLCanvasElement).setPointerCapture(event.pointerId);
  }
  moveMaskStroke(event: PointerEvent): void {
    if (!this.maskPointer || !this.maskLastPoint) return;
    event.preventDefault(); event.stopPropagation(); const point = this.maskPoint(event); this.strokeMask(this.maskLastPoint, point); this.maskLastPoint = point;
  }
  endMaskStroke(): void { if (!this.maskPointer) return; this.maskPointer = false; this.maskLastPoint = undefined; this.finishMaskEdit(); }
  refreshMaskOverlay(): void {
    const overlay = this.maskOverlayRef?.nativeElement; const source = this.maskCanvas;
    if (!overlay || !source) return;
    const context = overlay.getContext('2d'); if (!context) return;
    context.clearRect(0, 0, 1024, 1024);
    if (!this.showMaskRegion || this.compareBefore) return;
    if (this.maskKind === 'occlusion') context.drawImage(source, 0, 0);
    else {
      const layer = this.composedPreview().layers.find((item) => item.componentId === this.selectedAssetId);
      if (!layer) return;
      const width = layer.width * 10.24; const height = layer.height * 10.24;
      context.save(); context.translate((layer.left + layer.width / 2) * 10.24, (layer.top + layer.height / 2) * 10.24);
      context.rotate(layer.rotation * Math.PI / 180); context.drawImage(source, -width / 2, -height / 2, width, height); context.restore();
    }
    context.globalCompositeOperation = 'source-in'; context.fillStyle = 'rgba(224, 137, 255, .52)'; context.fillRect(0, 0, 1024, 1024); context.globalCompositeOperation = 'source-over';
  }
  undoMask(): void {
    const previous = this.maskUndoStack.pop(); if (!previous) return;
    this.maskRedoStack.push(this.maskCanvas!.toDataURL('image/png')); void this.loadMaskCanvas(previous).then(() => this.finishMaskEdit());
  }
  redoMask(): void {
    const next = this.maskRedoStack.pop(); if (!next) return;
    this.maskUndoStack.push(this.maskCanvas!.toDataURL('image/png')); void this.loadMaskCanvas(next).then(() => this.finishMaskEdit());
  }
  saveMaskDraft(): void {
    if (!this.maskDraftUrl) return;
    this.maskDrafts[this.maskDraftKey()] = this.maskDraftUrl;
    try { localStorage.setItem('amandoka-miniature-mask-drafts.v1', JSON.stringify(this.maskDrafts)); this.error = 'Rascunho salvo neste dispositivo; exporte e revise antes de adicionar ao catálogo versionado.'; }
    catch { this.error = 'O navegador não conseguiu salvar o rascunho. Exporte o PNG para mantê-lo.'; }
  }
  async exportMask(): Promise<void> {
    if (!this.maskDraftUrl) return;
    const response = await fetch(this.maskDraftUrl); const blob = await response.blob();
    this.downloadBlob(blob, this.maskFilename());
  }
  setAnchorCoordinate(axis: 'x' | 'y', value: number): void {
    if (!this.config || !this.bodyComponent || !this.activeAnchor || !Number.isFinite(value)) return;
    const points = this.config.anchors[this.bodyId] ??= {};
    points[this.activeAnchor] = { ...(points[this.activeAnchor] ?? this.bodyComponent.anchors[this.activeAnchor]), [axis]: clamp(value, 0, 1) };
    this.refreshCatalog(); this.recordHistory();
  }
  resetAdjustment(): void {
    if (!this.config || !this.selectedAsset) return;
    const id = this.selectedAsset.id;
    delete this.config.assets[id]?.[this.bodyId]; if (!Object.keys(this.config.assets[id] ?? {}).length) delete this.config.assets[id];
    delete this.config.masks[id]?.[this.bodyId]; if (!Object.keys(this.config.masks[id] ?? {}).length) delete this.config.masks[id];
    this.recordHistory(); this.refreshCatalog();
  }

  startAnchorDrag(name: string, event: PointerEvent): void { event.preventDefault(); event.stopPropagation(); this.activeAnchor = name; this.drag = { kind: 'anchor', pointerId: event.pointerId, x: event.clientX, y: event.clientY, name }; this.stageRef?.nativeElement.setPointerCapture(event.pointerId); }
  startPan(event: PointerEvent): void {
    if ((event.target as HTMLElement).closest('.anchor-point')) return;
    if (this.placingAnchor && this.bodyComponent && this.config) {
      event.preventDefault(); const rect = this.stageRef!.nativeElement.getBoundingClientRect();
      const points = this.config.anchors[this.bodyId] ??= {};
      points[this.newAnchorId] = this.pointerPoint(event.clientX, event.clientY, rect);
      this.activeAnchor = this.newAnchorId; this.newAnchorId = ''; this.placingAnchor = false; this.refreshCatalog(); this.recordHistory(); return;
    }
    if (!this.panMode) return;
    event.preventDefault(); this.drag = { kind: 'pan', pointerId: event.pointerId, x: event.clientX, y: event.clientY }; this.stageRef?.nativeElement.setPointerCapture(event.pointerId);
  }
  startAssetDrag(event: { layerId: string; pointerId: number; clientX: number; clientY: number }): void { this.selectLayer(event.layerId); this.drag = { kind: 'asset', pointerId: event.pointerId, x: event.clientX, y: event.clientY }; this.stageRef?.nativeElement.setPointerCapture(event.pointerId); }
  movePointer(event: PointerEvent): void {
    if (!this.drag || !this.stageRef) return;
    const rect = this.stageRef.nativeElement.getBoundingClientRect(); const portraitScale = this.portrait ? 2.2 : 1;
    const dx = (event.clientX - this.drag.x) / (rect.width * portraitScale); const dy = (event.clientY - this.drag.y) / (rect.height * portraitScale);
    const px = event.clientX - this.drag.x; const py = event.clientY - this.drag.y;
    this.drag.x = event.clientX; this.drag.y = event.clientY;
    if (this.drag.kind === 'pan') { this.panX += px; this.panY += py; }
    else if (this.drag.kind === 'anchor' && this.bodyComponent && this.config) {
      const points = this.config.anchors[this.bodyId] ??= {};
      const source = points[this.drag.name!] ?? this.bodyComponent.anchors[this.drag.name!];
      points[this.drag.name!] = { x: clamp(source.x + dx, 0, 1), y: clamp(source.y + dy, 0, 1) };
      this.refreshCatalog();
    } else if (this.drag.kind === 'asset' && this.selectedAsset) {
      this.writeAdjustment(this.selectedAsset.id, { offsetX: this.adjustment.offsetX + dx, offsetY: this.adjustment.offsetY + dy }, false);
    }
  }
  endPointer(): void { if (this.drag) { this.drag = undefined; this.recordHistory(); } }
  undo(): void { if (!this.canUndo) return; this.historyIndex--; this.config = structuredClone(this.history[this.historyIndex]); this.refreshCatalog(); }
  redo(): void { if (!this.canRedo) return; this.historyIndex++; this.config = structuredClone(this.history[this.historyIndex]); this.refreshCatalog(); }
  async save(): Promise<void> { try { this.catalog = await this.catalogs.saveStudioConfig(this.config); this.error = 'Ajustes salvos neste navegador e integrados ao catálogo carregado pelo editor.'; } catch (error) { this.error = error instanceof Error ? error.message : 'Não foi possível salvar.'; } this.changeDetector.markForCheck(); }
  async resetAll(): Promise<void> { try { this.catalog = await this.catalogs.resetStudioConfig(); this.config = emptyMiniatureAssetStudioConfig(this.catalog); await this.changeBody(this.bodyId); this.recordHistory(); this.error = 'Metadados do Estúdio restaurados ao catálogo original.'; } catch (error) { this.error = error instanceof Error ? error.message : 'Não foi possível restaurar.'; } this.changeDetector.markForCheck(); }
  async exportConfig(): Promise<void> { if (this.config) this.download(JSON.stringify(this.config, null, 2), 'miniature-asset-studio.v1.json'); }
  exportCatalog(): void { if (this.baseCatalog && this.config) this.download(JSON.stringify(applyMiniatureAssetStudioConfig(this.baseCatalog, this.config), null, 2), 'miniature-components.json'); }
  async importConfig(event: Event): Promise<void> { const input = event.target as HTMLInputElement; const file = input.files?.[0]; if (!file) return; try { this.catalog = await this.catalogs.importStudioConfig(await file.text()); this.config = await this.catalogs.loadStudioConfig(); this.recordHistory(); await this.changeBody(this.bodyId); this.error = 'Configuração importada e aplicada ao catálogo.'; } catch (error) { this.error = error instanceof Error ? error.message : 'Não foi possível importar.'; } finally { input.value = ''; this.changeDetector.markForCheck(); } }

  private async initialize(): Promise<void> {
    try {
      await this.catalogs.load(); this.baseCatalog = await this.catalogs.loadSourceCatalog(); this.config = await this.catalogs.loadStudioConfig();
      try { const drafts = localStorage.getItem('amandoka-miniature-mask-drafts.v1'); if (drafts) this.maskDrafts = JSON.parse(drafts) as Record<string, string>; } catch { this.maskDrafts = {}; }
      this.catalog = applyMiniatureAssetStudioConfig(this.baseCatalog, this.config);
      this.bodyId = this.catalog.categories.body.find((body) => body.artworkStatus === 'available')?.id ?? this.catalog.categories.body[0]?.id ?? '';
      await this.changeBody(this.bodyId); this.history = [structuredClone(this.config)]; this.historyIndex = 0;
      this.changeDetector.markForCheck();
    } catch (error) { this.error = error instanceof Error ? error.message : 'Não foi possível carregar o catálogo.'; this.changeDetector.markForCheck(); }
  }
  private currentAdjustment(id = this.selectedAssetId): MiniatureAssetAdjustment {
    const component = this.component(id); const value = this.config?.assets[id]?.[this.bodyId];
    return value ? { ...value } : { offsetX: 0, offsetY: 0, scale: 1, rotation: 0, opacity: 1, visible: true, compatible: true, order: component?.order ?? 0 };
  }
  private writeAdjustment(id: string, patch: Partial<MiniatureAssetAdjustment>, record = true): void {
    if (!this.config) return;
    const byBody = this.config.assets[id] ??= {}; byBody[this.bodyId] = { ...this.currentAdjustment(id), ...patch };
    this.refreshCatalog(); if (record) this.recordHistory();
  }
  private refreshCatalog(): void { if (this.baseCatalog && this.config) { this.catalog = applyMiniatureAssetStudioConfig(this.baseCatalog, this.config); this.updateMaskPreviewCatalog(); this.refreshCompositionIssues(); } }
  private composedPreview() { return composeCharacterMiniature(this.previewAppearance, this.previewCatalog, this.speciesId, this.bodyTypeId); }
  private refreshCompositionIssues(): void { this.compositionIssues = this.composedPreview().issues; }
  private ensureMaskCanvas(): HTMLCanvasElement {
    if (!this.maskCanvas) { this.maskCanvas = document.createElement('canvas'); this.maskCanvas.width = 1024; this.maskCanvas.height = 1024; }
    return this.maskCanvas;
  }
  private clearMaskCanvas(): void { const context = this.ensureMaskCanvas().getContext('2d'); context?.clearRect(0, 0, 1024, 1024); }
  private async loadMaskCanvas(source: string): Promise<void> {
    const image = await loadStudioImage(source);
    if (image.naturalWidth !== 1024 || image.naturalHeight !== 1024) throw new Error('Masks must use the 1024 × 1024 catalog canvas.');
    const context = this.ensureMaskCanvas().getContext('2d'); if (!context) throw new Error('Could not read the mask canvas.');
    context.clearRect(0, 0, 1024, 1024); context.drawImage(image, 0, 0);
  }
  private pushMaskUndo(): void {
    this.maskUndoStack.push(this.ensureMaskCanvas().toDataURL('image/png'));
    if (this.maskUndoStack.length > 40) this.maskUndoStack.shift();
    this.maskRedoStack.splice(0);
  }
  private finishMaskEdit(): void {
    this.maskDraftUrl = this.ensureMaskCanvas().toDataURL('image/png'); this.updateMaskPreviewCatalog(); this.refreshMaskOverlay(); this.changeDetector.markForCheck();
  }
  private updateMaskPreviewCatalog(): void {
    this.maskPreviewCatalog = undefined;
    if (!this.catalog || !this.maskEditorActive || !this.maskDraftUrl || !this.selectedAsset) return;
    const base = this.selectedAsset.studioMasksByBody?.[this.bodyId];
    const categories = Object.fromEntries(Object.entries(this.catalog.categories).map(([category, items]) => [category, items.map((item) => {
      if (item.id !== this.selectedAssetId) return item;
      if (this.maskKind === 'color') return { ...item, studioMasksByBody: { ...item.studioMasksByBody, [this.bodyId]: {
        colorMasks: { ...item.colorMasks, ...base?.colorMasks, [this.maskSlot]: this.maskDraftUrl },
        ...(base?.bodyOcclusionMask !== undefined ? { bodyOcclusionMask: base.bodyOcclusionMask } : {}),
      } } };
      return { ...item, studioMasksByBody: { ...item.studioMasksByBody, [this.bodyId]: {
        colorMasks: { ...item.colorMasks, ...base?.colorMasks }, bodyOcclusionMask: this.maskDraftUrl,
      } } };
    })])) as MiniatureCatalog['categories'];
    this.maskPreviewCatalog = { ...this.catalog, categories };
  }
  private maskDraftKey(): string { return `${this.selectedAssetId}|${this.bodyId}|${this.maskKind}|${this.maskKind === 'color' ? this.maskSlot : 'occlusion'}`; }
  private maskFilename(): string { return `mask-${this.maskDraftKey().toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`; }
  private maskPoint(event: PointerEvent): MiniaturePoint {
    const canvas = event.currentTarget as HTMLCanvasElement;
    let x = event.offsetX / canvas.clientWidth; let y = event.offsetY / canvas.clientHeight;
    if (this.maskKind === 'occlusion') return { x: clamp(x, 0, 1), y: clamp(y, 0, 1) };
    const layer = this.composedPreview().layers.find((item) => item.componentId === this.selectedAssetId);
    if (!layer || !layer.width || !layer.height) return { x: -1, y: -1 };
    const centerX = layer.left + layer.width / 2; const centerY = layer.top + layer.height / 2;
    const radians = -layer.rotation * Math.PI / 180;
    const dx = x * 100 - centerX; const dy = y * 100 - centerY;
    const unrotatedX = centerX + dx * Math.cos(radians) - dy * Math.sin(radians);
    const unrotatedY = centerY + dx * Math.sin(radians) + dy * Math.cos(radians);
    return { x: clamp((unrotatedX - layer.left) / layer.width, 0, 1), y: clamp((unrotatedY - layer.top) / layer.height, 0, 1) };
  }
  private strokeMask(start: MiniaturePoint, end: MiniaturePoint): void {
    if (start.x < 0 || end.x < 0) return;
    const context = this.ensureMaskCanvas().getContext('2d'); if (!context) return;
    context.save(); context.globalCompositeOperation = this.maskTool === 'erase' ? 'destination-out' : 'source-over';
    context.strokeStyle = '#ffffff'; context.fillStyle = '#ffffff'; context.lineWidth = Number(this.maskBrushSize); context.lineCap = 'round'; context.lineJoin = 'round';
    context.beginPath(); context.moveTo(start.x * 1024, start.y * 1024); context.lineTo(end.x * 1024, end.y * 1024); context.stroke();
    context.beginPath(); context.arc(end.x * 1024, end.y * 1024, Number(this.maskBrushSize) / 2, 0, Math.PI * 2); context.fill();
    context.restore(); this.refreshMaskOverlay();
  }
  private recordHistory(): void { if (!this.config) return; this.history = this.history.slice(0, this.historyIndex + 1); this.history.push(structuredClone(this.config)); if (this.history.length > 60) this.history.shift(); this.historyIndex = this.history.length - 1; }
  private download(content: string, filename: string): void {
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = filename; link.hidden = true;
    document.body.append(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  private downloadBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = filename; link.hidden = true;
    document.body.append(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  private pointerPoint(x: number, y: number, rect: DOMRect): MiniaturePoint {
    let nx = (x - rect.left) / rect.width; let ny = (y - rect.top) / rect.height;
    if (this.portrait) { nx = .5 + (nx - .5) / 2.2; ny = .12 + (ny - .12) / 2.2; }
    return { x: clamp(nx, 0, 1), y: clamp(ny, 0, 1) };
  }
}
function canvasHasTransparentPixels(canvas: HTMLCanvasElement): boolean {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return false;
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  for (let index = 3; index < pixels.length; index += 4) if (pixels[index] < 255) return true;
  return false;
}
function clamp(value: number, min: number, max: number): number { return Math.max(min, Math.min(max, value)); }
function hexRgb(hex: string): { r: number; g: number; b: number } {
  const value = /^#[\da-f]{6}$/i.test(hex) ? hex.slice(1) : 'c92843';
  return { r: Number.parseInt(value.slice(0, 2), 16), g: Number.parseInt(value.slice(2, 4), 16), b: Number.parseInt(value.slice(4, 6), 16) };
}
function cloneCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const clone = document.createElement('canvas'); clone.width = source.width; clone.height = source.height;
  clone.getContext('2d')!.drawImage(source, 0, 0); return clone;
}
function tintCanvasByMask(source: HTMLCanvasElement, maskCanvas: HTMLCanvasElement, color: string): HTMLCanvasElement {
  const output = cloneCanvas(source);
  if (output.width !== maskCanvas.width || output.height !== maskCanvas.height) return output;
  const context = output.getContext('2d', { willReadFrequently: true })!; const pixels = context.getImageData(0, 0, output.width, output.height);
  const mask = maskCanvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, output.width, output.height).data; const rgb = hexRgb(color);
  for (let i = 0; i < pixels.data.length; i += 4) if (mask[i + 3]) {
    const amount = mask[i + 3] / 255;
    pixels.data[i] = Math.round(pixels.data[i] * (1 - amount) + pixels.data[i] * rgb.r / 255 * amount);
    pixels.data[i + 1] = Math.round(pixels.data[i + 1] * (1 - amount) + pixels.data[i + 1] * rgb.g / 255 * amount);
    pixels.data[i + 2] = Math.round(pixels.data[i + 2] * (1 - amount) + pixels.data[i + 2] * rgb.b / 255 * amount);
  }
  context.putImageData(pixels, 0, 0); return output;
}

function loadStudioImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error(`Could not load mask source: ${source}`)); image.src = source;
    if (image.complete && image.naturalWidth > 0) resolve(image);
  });
}

function readStudioFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader(); reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Invalid PNG file.'));
    reader.onerror = () => reject(new Error('Could not read the imported mask.')); reader.readAsDataURL(file);
  });
}
