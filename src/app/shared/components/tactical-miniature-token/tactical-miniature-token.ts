import { Component, Input, OnChanges } from '@angular/core';
import { CharacterMiniatureAppearance } from '../../../../engine/characters/miniature-appearance';
import { MiniatureCatalog } from '../../../../engine/characters/miniature-catalog';
import { CreatureSizeCategory } from '../../../../engine/rules/creature-size';
import { fitMiniatureComposition, MiniatureFitBounds, placeTacticalMiniature, TacticalGridCoordinate,
  TacticalMiniatureAnchor, TacticalMiniaturePlacement } from '../../../../engine/characters/miniature-tactical';
import { MiniatureCompositionComponent } from '../miniature-composition/miniature-composition';

export interface TacticalMiniatureStateLabel { id: string; label: string }

@Component({
  selector: 'app-tactical-miniature-token',
  standalone: true,
  imports: [MiniatureCompositionComponent],
  template: `
    <div class="tactical-token" [class.selected]="selected" [class.compact-indicators]="compactIndicators" [attr.data-size]="size"
      [attr.aria-label]="accessibleLabel" [style.left.px]="placement.leftPx" [style.top.px]="placement.topPx"
      [style.width.px]="placement.widthPx" [style.height.px]="placement.heightPx" role="img">
      <div class="token-footprint" aria-hidden="true">
        <div class="token-art" [style.left.px]="artBounds.leftPx" [style.top.px]="artBounds.topPx"
          [style.width.px]="artBounds.widthPx" [style.height.px]="artBounds.heightPx">
          <app-miniature-composition [appearance]="appearance" [catalog]="catalog" [speciesId]="speciesId"
            [bodyTypeId]="bodyTypeId" [label]="'Miniatura de ' + name" />
        </div>
        @if (!hasAvailableBodyArtwork) { <span class="pending-art">{{ compactIndicators ? 'ARTE' : 'Arte pendente' }}</span> }
        @if (selected && !compactIndicators) { <span class="selection-marker">Selecionado</span> }
        @if (states.length) {
          <ul class="state-markers" aria-label="Estados visuais">
            @for (state of states; track state.id) { <li [attr.data-state]="state.id">{{ state.label }}</li> }
          </ul>
        }
      </div>
    </div>
  `,
  styleUrl: './tactical-miniature-token.css',
})
export class TacticalMiniatureTokenComponent implements OnChanges {
  @Input({ required: true }) name = 'Personagem';
  @Input({ required: true }) appearance!: CharacterMiniatureAppearance;
  @Input({ required: true }) catalog!: MiniatureCatalog;
  @Input({ required: true }) speciesId = '__unknown_species__';
  @Input({ required: true }) bodyTypeId = 'humanoid-standard';
  @Input({ required: true }) size: CreatureSizeCategory = 'Medium';
  @Input() position: TacticalGridCoordinate = { column: 0, row: 0 };
  @Input() cellSizePx = 64;
  @Input() gridCellFeet = 5;
  @Input() anchor: TacticalMiniatureAnchor = 'footprint-center';
  @Input() selected = false;
  @Input() compactIndicators = false;
  @Input() states: readonly TacticalMiniatureStateLabel[] = [];

  placement!: TacticalMiniaturePlacement;
  artBounds!: MiniatureFitBounds;

  get accessibleLabel(): string {
    const state = this.states.map((item) => item.label).join(', ');
    return [this.name, `Tamanho ${this.size}`, this.selected ? 'Selecionado' : '', state].filter(Boolean).join('. ');
  }
  get hasAvailableBodyArtwork(): boolean {
    return this.appearance.layers.some((layer) => layer.component === 'body'
      && this.catalog.categories.body.some((component) => component.id === layer.asset.id
        && component.availability === 'available' && component.artworkStatus === 'available'));
  }

  ngOnChanges(): void {
    this.placement = placeTacticalMiniature(this.size, this.position, this.cellSizePx, this.gridCellFeet, this.anchor);
    this.artBounds = fitMiniatureComposition(this.catalog.coordinateSystem.canvasWidth, this.catalog.coordinateSystem.canvasHeight,
      this.placement.widthPx, this.placement.heightPx);
  }
}
