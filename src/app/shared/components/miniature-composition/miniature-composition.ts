import { ChangeDetectorRef, Component, inject, Input, OnChanges, OnDestroy, SimpleChanges } from '@angular/core';
import { CharacterMiniatureAppearance } from '../../../../engine/characters/miniature-appearance';
import { MiniatureCatalog } from '../../../../engine/characters/miniature-catalog';
import { MiniatureComposition, MiniatureCompositionIssue, MiniatureCompositionLayer, composeCharacterMiniature } from '../../../../engine/characters/miniature-composition';
import { MiniatureImageProcessorService } from '../../../core/characters/miniature-image-processor.service';

const EMPTY_COMPOSITION: MiniatureComposition = { width: 1, height: 1, layers: [], issues: [] };

@Component({
  selector: 'app-miniature-composition',
  standalone: true,
  template: `
    <div class="miniature-composition" role="img" [attr.aria-label]="label"
      [style.aspect-ratio]="composition.width + ' / ' + composition.height">
      @for (layer of composition.layers; track layer.layerId) {
        @if (!failedLayerIds.has(layer.layerId)) {
          <img class="miniature-layer" [src]="renderedSources[layer.layerId] || layer.source" alt="" draggable="false"
            [style.left.%]="layer.left * 100" [style.top.%]="layer.top * 100"
            [style.width.%]="layer.width" [style.height.%]="layer.height" [style.z-index]="layer.order"
            (load)="verifyImageDimensions(layer, $event)" (error)="reportImageFailure(layer)" />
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
  @Input({ required: true }) speciesId!: string;
  @Input({ required: true }) bodyTypeId!: string;
  @Input() label = 'Miniatura do personagem';

  readonly imageProcessor = inject(MiniatureImageProcessorService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  composition: MiniatureComposition = EMPTY_COMPOSITION;
  renderedSources: Record<string, string> = {};
  failedLayerIds = new Set<string>();
  private processRevision = 0;

  get allIssues(): MiniatureCompositionIssue[] { return [...this.composition.issues, ...this.imageIssues]; }
  get statusMessage(): string { return this.allIssues.map((issue) => issue.message).join(' '); }
  private imageIssues: MiniatureCompositionIssue[] = [];

  ngOnChanges(_changes: SimpleChanges): void {
    this.processRevision++;
    this.composition = composeCharacterMiniature(this.appearance, this.catalog, this.speciesId, this.bodyTypeId);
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
    if (!Object.keys(layer.colors).length) return;
    const colorized = Object.keys(layer.colorSlotModes).length
      ? this.imageProcessor.colorize(layer.source, layer.sourceColors, layer.colors, layer.colorSlotModes)
      : this.imageProcessor.colorize(layer.source, layer.sourceColors, layer.colors);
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
