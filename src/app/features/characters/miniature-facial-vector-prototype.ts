import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CharacterMiniatureAppearance, createCharacterMiniatureAppearance } from '../../../engine/characters/miniature-appearance';
import { MiniatureCatalog, MiniatureCatalogComponent } from '../../../engine/characters/miniature-catalog';
import { MiniatureComposition, composeCharacterMiniature } from '../../../engine/characters/miniature-composition';
import { composeFacialVectorPrototype, FACIAL_VECTOR_VARIANTS, FacialVectorSelection } from '../../../engine/characters/miniature-facial-vector-prototype';
import { MiniatureCatalogService } from '../../core/characters/miniature-catalog.service';
import { MiniatureCompositionComponent } from '../../shared/components/miniature-composition/miniature-composition';

const SPECIES = 'species.human';
const BODY_ID = 'miniature.body.humanoid-masculine';
const ORIGINAL_BODY_PATH = 'assets/miniatures/components/body/humanoid-masculine.png';
const LIPSTICK_COLORS = [
  { name: 'Vermelho', value: '#c73545' },
  { name: 'Rosa', value: '#db7897' },
  { name: 'Roxo', value: '#8248a5' },
  { name: 'Preto', value: '#2b2028' },
];

@Component({
  selector: 'app-miniature-facial-vector-prototype',
  standalone: true,
  imports: [FormsModule, MiniatureCompositionComponent],
  template: `
    <section class="facial-prototype" aria-labelledby="facial-prototype-title">
      <header class="prototype-heading"><div><p>EXPERIMENTO PRIVADO · MASCULINO</p><h2 id="facial-prototype-title">Personalização facial vetorial</h2>
        <span>Doze desenhos SVG originais · canvas 1024 × 1024 · protótipos fora do catálogo</span></div>
        <button type="button" (click)="exportPreview()" [disabled]="!vectorComposition">Exportar composição PNG transparente</button>
      </header>
      @if (error) { <p class="prototype-error" role="alert">{{ error }}</p> }
      @if (!catalog || !body) { <p class="prototype-loading">Carregando base e âncoras masculinas…</p> } @else {
        <p class="prototype-anchors">Âncoras da base masculina: sobrancelhas ({{ anchor('eyebrows') }}) · olhos ({{ anchor('eyes') }}) · nariz ({{ anchor('nose') }}) · boca ({{ anchor('mouth') }}). Ampliação serve para inspeção; o registro usa o canvas original.</p>
        <div class="prototype-comparison" [class.portrait]="portrait">
          <article class="prototype-card"><h3>Rosto original</h3><div class="prototype-stage"><app-miniature-composition [appearance]="bodyAppearance" [catalog]="oldPreviewCatalog" [compositionOverride]="oldComposition" [speciesId]="speciesId" [bodyTypeId]="bodyTypeId" label="Base masculina original com rosto antigo" /></div></article>
          <article class="prototype-card vector-card"><h3>Novo protótipo SVG <span>rascunho</span></h3><div class="prototype-stage"><app-miniature-composition [appearance]="bodyAppearance" [catalog]="catalog" [compositionOverride]="vectorComposition" [speciesId]="speciesId" [bodyTypeId]="bodyTypeId" label="Base masculina com protótipos faciais vetoriais" /></div></article>
        </div>
        <div class="prototype-view-tools"><button type="button" [class.active]="!portrait" (click)="portrait = false">Corpo inteiro</button><button type="button" [class.active]="portrait" (click)="portrait = true">Retrato ampliado</button><span>As duas prévias usam o compositor compartilhado.</span></div>
        <div class="prototype-controls">
          <section class="prototype-control-group"><h3>Olhos</h3><label>Formato<select [ngModel]="selection.eyes" (ngModelChange)="setVariant('eyes', $event)">@for (variant of variants.eyes; track variant.id) { <option [value]="variant.id">{{ variant.name }}</option> }</select></label>
            <div class="swatch-row" aria-label="Cores da íris">@for (color of irisColors; track color.value) { <button type="button" [class.selected]="irisColor === color.value" [style.background]="color.value" [attr.aria-label]="'Íris ' + color.name" [attr.title]="color.name" (click)="setIrisColor(color.value)"></button> }</div>
            <label>Íris personalizada <input type="color" [value]="irisColor" (input)="setIrisColor($any($event.target).value)" /></label>
          </section>
          <section class="prototype-control-group"><h3>Sobrancelhas</h3><label>Formato<select [ngModel]="selection.eyebrows" (ngModelChange)="setVariant('eyebrows', $event)">@for (variant of variants.eyebrows; track variant.id) { <option [value]="variant.id">{{ variant.name }}</option> }</select></label></section>
          <section class="prototype-control-group"><h3>Nariz</h3><label>Formato<select [ngModel]="selection.nose" (ngModelChange)="setVariant('nose', $event)">@for (variant of variants.nose; track variant.id) { <option [value]="variant.id">{{ variant.name }}</option> }</select></label></section>
          <section class="prototype-control-group"><h3>Boca</h3><label>Formato<select [ngModel]="selection.mouth" (ngModelChange)="setVariant('mouth', $event)">@for (variant of variants.mouth; track variant.id) { <option [value]="variant.id">{{ variant.name }}</option> }</select></label></section>
          <section class="prototype-control-group"><h3>Tom de pele</h3><label>Paleta da base<select [ngModel]="skinColor" (ngModelChange)="setSkinColor($event)">@for (tone of skinTones; track tone.value) { <option [value]="tone.value">{{ tone.name }}</option> }</select></label>
            <label>Cor personalizada <input type="color" [value]="skinColor" (input)="setSkinColor($any($event.target).value)" /></label></section>
          <section class="prototype-control-group makeup-group"><h3>Maquiagem · batom</h3><div class="lipstick-options"><button type="button" [class.selected]="!lipstickColor" (click)="setLipstick('')">Natural · remover</button>@for (color of lipstickColors; track color.value) { <button type="button" [class.selected]="lipstickColor === color.value" (click)="setLipstick(color.value)">{{ color.name }}</button> }</div>
            <label>Cor personalizada <input type="color" [value]="lipstickColor || '#c73545'" (input)="setLipstick($any($event.target).value)" /></label><small>Cor aplicada somente às superfícies do lábio superior e inferior; contorno, sombras, brilho e interior permanecem separados.</small></section>
        </div>
      }
    </section>
  `,
  styleUrl: './miniature-facial-vector-prototype.css',
})
export class MiniatureFacialVectorPrototypeComponent {
  private readonly catalogs = inject(MiniatureCatalogService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  readonly variants = FACIAL_VECTOR_VARIANTS;
  readonly lipstickColors = LIPSTICK_COLORS;
  readonly irisColors = [
    { name: 'Castanho', value: '#8b5437' }, { name: 'Azul', value: '#5387bc' },
    { name: 'Verde', value: '#568664' }, { name: 'Violeta', value: '#9166b0' },
  ];
  readonly skinTones = [
    { name: 'Base · quente', value: '#ffb46f' }, { name: 'Porcelana', value: '#f8e5d1' },
    { name: 'Bege', value: '#d9ad7e' }, { name: 'Mel', value: '#b77a4c' },
    { name: 'Ébano', value: '#684638' },
  ];
  readonly speciesId = SPECIES;
  selection: FacialVectorSelection = { eyes: 'almond', eyebrows: 'natural', nose: 'soft', mouth: 'closed' };
  irisColor = '#8b5437';
  skinColor = '#ffb46f';
  lipstickColor = '';
  portrait = false;
  error = '';
  catalog?: MiniatureCatalog;
  oldFaceCatalog?: MiniatureCatalog;
  body?: MiniatureCatalogComponent;
  bodyAppearance: CharacterMiniatureAppearance = createCharacterMiniatureAppearance();
  oldComposition?: MiniatureComposition;
  vectorComposition?: MiniatureComposition;

  constructor() { void this.initialize(); }
  get bodyTypeId(): string { return this.catalog?.bodyTypes[0]?.id ?? ''; }
  get oldPreviewCatalog(): MiniatureCatalog { return this.oldFaceCatalog ?? this.catalog!; }
  anchor(name: string): string {
    const point = this.body?.anchors[name];
    return point ? `${(point.x * 1024).toFixed(1)}, ${(point.y * 1024).toFixed(1)}` : 'ausente';
  }
  setVariant(category: keyof FacialVectorSelection, value: string): void { this.selection = { ...this.selection, [category]: value }; this.refresh(); }
  setIrisColor(color: string): void { if (/^#[\da-f]{6}$/i.test(color)) { this.irisColor = color; this.refresh(); } }
  setSkinColor(color: string): void { if (/^#[\da-f]{6}$/i.test(color)) { this.skinColor = color; this.refresh(); } }
  setLipstick(color: string): void { if (!color || /^#[\da-f]{6}$/i.test(color)) { this.lipstickColor = color; this.refresh(); } }

  async exportPreview(): Promise<void> {
    if (!this.vectorComposition) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = this.vectorComposition.width; canvas.height = this.vectorComposition.height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('O navegador não conseguiu criar o canvas PNG.');
      for (const layer of this.vectorComposition.layers) {
        const source = await this.loadImage(layer.source);
        context.drawImage(source, layer.left * canvas.width, layer.top * canvas.height,
          layer.width / 100 * canvas.width, layer.height / 100 * canvas.height);
      }
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error('Falha ao exportar o PNG.')), 'image/png'));
      const url = URL.createObjectURL(blob); const link = document.createElement('a');
      link.href = url; link.download = 'f5c-prototipo-facial-masculino.png'; link.click(); URL.revokeObjectURL(url);
      this.error = 'Composição SVG + PNG exportada como PNG com transparência.';
    } catch (error) { this.error = error instanceof Error ? error.message : 'Não foi possível exportar a composição.'; }
    this.changeDetector.markForCheck();
  }

  private async initialize(): Promise<void> {
    try {
      await this.catalogs.load();
      this.catalog = await this.catalogs.loadSourceCatalog();
      this.body = this.catalog.categories.body.find((item) => item.id === BODY_ID);
      if (!this.body) throw new Error('A base masculina sem rosto não foi encontrada no catálogo.');
      const bodyId = this.body.id;
      this.bodyAppearance = { formatVersion: 1, bodyTypeId: this.bodyTypeId, layers: [{
        id: 'f5c-vector-body', component: 'body', asset: { id: bodyId, ...this.body.asset }, order: this.body.order,
      }] };
      this.oldFaceCatalog = this.withOriginalFace(this.catalog, this.body);
      this.refresh();
    } catch (error) { this.error = error instanceof Error ? error.message : 'Não foi possível carregar o protótipo.'; }
    this.changeDetector.markForCheck();
  }

  private refresh(): void {
    if (!this.catalog || !this.body || !this.oldFaceCatalog) return;
    const selectedAppearance: CharacterMiniatureAppearance = {
      ...this.bodyAppearance,
      layers: this.bodyAppearance.layers.map((layer) => layer.component === 'body'
        ? { ...layer, colors: { ...layer.colors, skin: this.skinColor } } : layer),
    };
    this.bodyAppearance = selectedAppearance;
    const originalFaceAppearance: CharacterMiniatureAppearance = {
      ...selectedAppearance,
      layers: selectedAppearance.layers.map((layer) => layer.component === 'body'
        ? { ...layer, asset: { ...layer.asset, path: ORIGINAL_BODY_PATH } } : layer),
    };
    this.oldComposition = composeCharacterMiniature(originalFaceAppearance, this.oldFaceCatalog, SPECIES, this.bodyTypeId);
    this.vectorComposition = composeFacialVectorPrototype(selectedAppearance, this.catalog, this.body, SPECIES, this.bodyTypeId,
      this.selection, { iris: this.irisColor, skin: this.skinColor, lipstick: this.lipstickColor });
  }

  private withOriginalFace(catalog: MiniatureCatalog, body: MiniatureCatalogComponent): MiniatureCatalog {
    const oldBody: MiniatureCatalogComponent = { ...body, asset: { ...body.asset, path: ORIGINAL_BODY_PATH } };
    return { ...catalog, categories: { ...catalog.categories, body: catalog.categories.body.map((item) => item.id === body.id ? oldBody : item) } };
  }

  private loadImage(source: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error('Uma camada SVG ou PNG falhou ao carregar.'));
      image.src = source; if (image.complete && image.naturalWidth) resolve(image);
    });
  }
}
