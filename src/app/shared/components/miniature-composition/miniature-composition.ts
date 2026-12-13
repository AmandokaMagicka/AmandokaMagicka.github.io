import { ChangeDetectorRef, Component, EventEmitter, inject, Input, isDevMode, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { CharacterMiniatureAppearance } from '../../../../engine/characters/miniature-appearance';
import { MiniatureCatalog } from '../../../../engine/characters/miniature-catalog';
import { MiniatureComposition, MiniatureCompositionIssue, MiniatureCompositionLayer, composeCharacterMiniature } from '../../../../engine/characters/miniature-composition';
import { MiniatureImageProcessorService } from '../../../core/characters/miniature-image-processor.service';

const EMPTY_COMPOSITION: MiniatureComposition = { width: 1, height: 1, layers: [], issues: [] };

@Component({
  selector: 'app-miniature-composition',
  standalone: true,
  template: `
    <div class="miniature-composition" [class.miniature-composition--portrait-stage]="portraitStage" role="img" [attr.aria-label]="label"
      [style.aspect-ratio]="composition.width + ' / ' + composition.height">
      @for (layer of composition.layers; track layer.layerId) {
        @if (!failedLayerIds.has(layer.layerId) && (!(layer.occlusionMask || layer.occlusionMasks?.length) || renderedSources[layer.layerId]) && (!showDebug || !debugLayer || layer.layerId === debugLayer)) {
          <img class="miniature-layer" [src]="renderedSources[layer.layerId] || layer.source" alt="" draggable="false"
            [class.debug-mask]="showDebug && debugMask"
            [style.left.%]="layer.left * 100" [style.top.%]="layer.top * 100"
            [style.width.%]="layer.width" [style.height.%]="layer.height" [style.z-index]="layer.order"
            [style.opacity]="layer.opacity" [style.transform]="'rotate(' + layer.rotation + 'deg)'"
            [class.layer-editable]="editableLayerId === layer.layerId"
            (pointerdown)="onLayerPointerDown(layer.layerId, $event)"
            (load)="verifyImageDimensions(layer, $event)" (error)="reportImageFailure(layer)" />
        }
      }
      @if (showDebug) {
        @for (layer of composition.layers; track layer.layerId) {
          @if (!debugLayer || layer.layerId === debugLayer) {
            <div class="debug-bounds" [style.left.%]="layer.left * 100" [style.top.%]="layer.top * 100" [style.width.%]="layer.width" [style.height.%]="layer.height"><span>{{ layer.component }} · {{ layer.order }}</span></div>
          }
        }
        @for (anchor of debugAnchors; track anchor.name) {
          <div class="debug-anchor" [style.left.%]="anchor.x * 100" [style.top.%]="anchor.y * 100"><span>{{ anchor.name }}</span></div>
          @if (anchor.name === 'eyes' || anchor.name === 'mouth' || anchor.name === 'neck') { <div class="debug-line" [style.top.%]="anchor.y * 100"></div> }
          @if (anchor.name === 'face-center') { <div class="debug-line vertical" [style.left.%]="anchor.x * 100"></div> }
        }
      }
      @for (issue of allIssues; track $index) { <span class="visually-hidden">{{ issue.message }}</span> }
    </div>
    <span class="visually-hidden" role="status">{{ statusMessage }}</span>
  `,
  styleUrl: './miniature-composition.css',
})
export class MiniatureCompositionComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) appearance!: CharacterMiniatureAppearance;
  @Input({ required: true }) catalog!: MiniatureCatalog;
  /** A private composition supplied by development tools, including experimental SVG layers. */
  @Input() compositionOverride?: MiniatureComposition;
  @Input({ required: true }) speciesId!: string;
  @Input({ required: true }) bodyTypeId!: string;
  @Input() label = 'Miniatura do personagem';
  @Input() debug = false;
  @Input() debugLayer = '';
  @Input() debugMask = false;
  @Input() portraitStage = false;
  @Input() editableLayerId = '';
  @Output() readonly layerPointerDown = new EventEmitter<{ layerId: string; pointerId: number; clientX: number; clientY: number }>();

  readonly imageProcessor = inject(MiniatureImageProcessorService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  composition: MiniatureComposition = EMPTY_COMPOSITION;
  renderedSources: Record<string, string> = {};
  failedLayerIds = new Set<string>();
  private processRevision = 0;

  get allIssues(): MiniatureCompositionIssue[] { return [...this.composition.issues, ...this.imageIssues]; }
  get statusMessage(): string { return this.allIssues.map((issue) => issue.message).join(' '); }
  private imageIssues: MiniatureCompositionIssue[] = [];
  get showDebug(): boolean { return isDevMode() && this.debug; }
  get debugAnchors(): Array<{ name: string; x: number; y: number }> {
    const bodyId = this.appearance?.layers.find((layer) => layer.component === 'body')?.asset.id;
    const body = this.catalog?.categories.body.find((item) => item.id === bodyId);
    if (!body) return [];
    return Object.entries(body.anchors).map(([name, point]) => ({ name, x: body.position.x + point.x, y: body.position.y + point.y }));
  }

  onLayerPointerDown(layerId: string, event: PointerEvent): void {
    if (this.editableLayerId !== layerId) return;
    event.preventDefault();
    event.stopPropagation();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.layerPointerDown.emit({ layerId, pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY });
  }

  ngOnChanges(_changes: SimpleChanges): void {
    this.processRevision++;
    this.composition = this.compositionOverride
      ?? composeCharacterMiniature(this.appearance, this.catalog, this.speciesId, this.bodyTypeId);
    this.renderedSources = {};
    this.failedLayerIds = new Set();
    this.imageIssues = [];
    const revision = this.processRevision;
    for (const layer of this.composition.layers) this.processColors(layer, revision);
  }

  ngOnDestroy(): void { this.processRevision++; }

  verifyImageDimensions(layer: MiniatureCompositionLayer, event: Event): void {
    const image = event.target as HTMLImageElement;
    if (image.naturalWidth === layer.sourceWidth && image.naturalHeight === layer.sourceHeight) return;
    this.reportImageFailure(layer, `As dimensões de ${layer.componentId} não correspondem ao catálogo.`);
  }

  reportImageFailure(layer: MiniatureCompositionLayer, message = `A arte de ${layer.componentId} não pôde ser carregada.`): void {
    this.failedLayerIds = new Set(this.failedLayerIds).add(layer.layerId);
    this.imageIssues = [...this.imageIssues.filter((issue) => issue.layerId !== layer.layerId),
      { code: 'image-load-failed', message, layerId: layer.layerId, componentId: layer.componentId }];
    this.changeDetector.markForCheck();
  }

  private processColors(layer: MiniatureCompositionLayer, revision: number): void {
    const occlusionMasks = layer.occlusionMasks ?? layer.occlusionMask;
    if (!Object.keys(layer.colors).length && !occlusionMasks) return;
    const colorized = this.imageProcessor.colorize(layer.source, layer.sourceColors, layer.colors, layer.colorSlotModes, layer.colorMasks, occlusionMasks);
    void colorized.then((source) => {
      if (revision !== this.processRevision) return;
      this.renderedSources = { ...this.renderedSources, [layer.layerId]: source };
      this.changeDetector.markForCheck();
    }).catch(() => {
      if (revision !== this.processRevision) return;
      this.reportImageFailure(layer);
    });
  }
}
