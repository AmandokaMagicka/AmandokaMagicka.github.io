import { Component, ElementRef, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { NgStyle } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthoredMap, MapArea, MapPin, inspectAuthoredMap } from '../../../engine/adventure/authoring-content';
import { BoardEntity, BoardEntityKind, BoardObject, BoardObjectActionDefinition, BoardObjectKind, BoardTerrainKind } from '../../../engine/adventure/board';
import { getTacticalCellFootprint } from '../../../engine/characters/miniature-tactical';
import { CharacterRecord } from '../../../engine/characters/character';
import { MiniatureCatalog } from '../../../engine/characters/miniature-catalog';
import { createCharacterMiniatureAppearance } from '../../../engine/characters/miniature-appearance';
import { AdventureAuthoringError, AdventureAuthoringService } from '../../core/adventure/adventure-authoring.service';
import { AuthoringImageService } from '../../core/adventure/authoring-image.service';
import { CharacterService } from '../../core/characters/character.service';
import { MiniatureCatalogService } from '../../core/characters/miniature-catalog.service';
import { LocalAccountService } from '../../core/profile/local-account.service';
import { MiniatureCompositionComponent } from '../../shared/components/miniature-composition/miniature-composition';
import { ContextualGuidanceComponent } from '../../shared/components/contextual-guidance/contextual-guidance';

export type MapEditorTool = 'select' | 'erase' | 'obstacle' | 'terrain:moss' | 'terrain:shallow-water' | 'terrain:stone' | 'terrain:wall'
  | 'entity:character' | 'entity:npc' | 'entity:creature' | 'object:door' | 'object:altar' | 'object:chest' | 'object:marker'
  | 'entry' | 'exit' | 'area';
export type MapSelection = { type: 'map' } | { type: 'cell'; column: number; row: number }
  | { type: 'terrain' | 'obstacle'; column: number; row: number }
  | { type: 'entity' | 'object' | 'entry' | 'exit' | 'area'; id: string };
export interface EditorCell { column: number; row: number; key: string; terrain?: BoardTerrainKind; difficult: boolean; obstacle: boolean; }

@Component({
  selector: 'app-map-editor-page', standalone: true, imports: [FormsModule, NgStyle, RouterLink, MiniatureCompositionComponent, ContextualGuidanceComponent],
  templateUrl: './map-editor-page.html', styleUrl: './map-editor-page.css',
})
export class MapEditorPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authoring = inject(AdventureAuthoringService);
  private readonly images = inject(AuthoringImageService);
  private readonly charactersService = inject(CharacterService);
  private readonly miniatureCatalogService = inject(MiniatureCatalogService);
  private readonly accounts = inject(LocalAccountService);
  private readonly scope = this.authoring.activeScope();
  private routeSubscription?: Subscription;
  private readonly stopSessionListener: () => void;
  @ViewChild('canvasViewport') canvasViewport?: ElementRef<HTMLDivElement>;
  map: AuthoredMap | null = null;
  cells: EditorCell[] = [];
  history: string[] = [];
  historyIndex = -1;
  selection: MapSelection = { type: 'map' };
  tool: MapEditorTool = 'select';
  preview = false;
  zoom = 52;
  error = '';
  message = '';
  busy = false;
  imageBusy = false;
  characters: CharacterRecord[] = [];
  previewCharacterId = '';
  miniatureCatalog?: MiniatureCatalog;
  readonly emptyAppearance = createCharacterMiniatureAppearance();

  constructor() {
    this.stopSessionListener = this.accounts.onSessionChange(() => {
      if (this.authoring.activeScope() !== this.scope) { this.map = null; this.cells = []; void this.router.navigate(['/']); }
    });
  }

  ngOnInit(): void {
    this.routeSubscription = this.route.paramMap.subscribe((params) => this.load(params.get('id') ?? ''));
    void this.loadCharacterArt();
  }

  ngOnDestroy(): void { this.routeSubscription?.unsubscribe(); this.stopSessionListener(); }

  get canUndo(): boolean { return this.historyIndex > 0; }
  get canRedo(): boolean { return this.historyIndex >= 0 && this.historyIndex < this.history.length - 1; }
  get selectedCharacter(): CharacterRecord | undefined { return this.characters.find((character) => character.id === this.previewCharacterId); }
  get creatureSizes(): readonly string[] { return ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan']; }

  selectTool(tool: MapEditorTool): void { if (!this.preview) { this.tool = tool; if (tool === 'select') this.selection = { type: 'map' }; } }
  selectMap(): void { this.selection = { type: 'map' }; }

  clickCell(cell: EditorCell): void {
    if (!this.map || this.preview) return;
    if (this.tool === 'select') { this.selectCell(cell); return; }
    const candidate = structuredClone(this.map);
    const column = cell.column; const row = cell.row;
    if (this.tool.startsWith('terrain:')) {
      const kind = this.tool.slice(8) as BoardTerrainKind;
      const index = candidate.scene.terrain.findIndex((tile) => tile.column === column && tile.row === row);
      if (index >= 0 && candidate.scene.terrain[index].kind === kind) candidate.scene.terrain.splice(index, 1);
      else if (index >= 0) candidate.scene.terrain[index] = { column, row, kind, ...(kind === 'shallow-water' ? { difficult: true } : {}) };
      else candidate.scene.terrain.push({ column, row, kind, ...(kind === 'shallow-water' ? { difficult: true } : {}) });
      if (kind === 'wall' && !candidate.scene.obstacles.some((item) => item.column === column && item.row === row)) candidate.scene.obstacles.push({ column, row });
      if (kind !== 'wall') candidate.scene.obstacles = candidate.scene.obstacles.filter((item) => item.column !== column || item.row !== row);
      this.commit(candidate, { type: 'terrain', column, row });
    } else if (this.tool === 'obstacle') {
      const index = candidate.scene.obstacles.findIndex((item) => item.column === column && item.row === row);
      if (index >= 0) candidate.scene.obstacles.splice(index, 1); else candidate.scene.obstacles.push({ column, row });
      this.commit(candidate, { type: 'obstacle', column, row });
    } else if (this.tool.startsWith('entity:')) {
      const kind = this.tool.slice(7) as BoardEntityKind;
      const entity: BoardEntity = { id: nextId('entity'), name: kind === 'character' ? 'Personagem' : kind === 'npc' ? 'NPC' : 'Criatura', kind, size: 'Medium',
        position: { column: column + .5, row: row + .5 } };
      candidate.scene.entities.push(entity);
      this.commit(candidate, { type: 'entity', id: entity.id });
    } else if (this.tool.startsWith('object:')) {
      const kind = this.tool.slice(7) as BoardObjectKind;
      const object: BoardObject = { id: nextId('object'), name: objectLabel(kind), kind, position: { column, row } };
      candidate.scene.objects.push(object);
      this.commit(candidate, { type: 'object', id: object.id });
    } else if (this.tool === 'entry' || this.tool === 'exit') {
      const pins = this.tool === 'entry' ? candidate.entryPoints : candidate.exitPoints;
      const pin: MapPin = { id: nextId(this.tool), label: this.tool === 'entry' ? 'Entrada' : 'Saída', column, row };
      pins.push(pin);
      this.commit(candidate, { type: this.tool, id: pin.id });
    } else if (this.tool === 'area') {
      const area: MapArea = { id: nextId('area'), label: 'Área de interação', description: '', column, row, columns: 1, rows: 1 };
      candidate.areas.push(area);
      this.commit(candidate, { type: 'area', id: area.id });
    } else if (this.tool === 'erase') this.eraseCell(candidate, column, row);
  }

  selectCell(cell: EditorCell): void {
    if (!this.map) return;
    const entity = this.map.scene.entities.find((item) => entityOccupies(item, cell.column, cell.row, this.map!.scene.feetPerCell));
    if (entity) { this.selection = { type: 'entity', id: entity.id }; return; }
    const object = this.map.scene.objects.find((item) => item.position.column === cell.column && item.position.row === cell.row);
    if (object) { this.selection = { type: 'object', id: object.id }; return; }
    const area = this.map.areas.find((item) => cell.column >= item.column && cell.column < item.column + item.columns && cell.row >= item.row && cell.row < item.row + item.rows);
    if (area) { this.selection = { type: 'area', id: area.id }; return; }
    const pin = this.map.entryPoints.find((item) => item.column === cell.column && item.row === cell.row);
    if (pin) { this.selection = { type: 'entry', id: pin.id }; return; }
    const exit = this.map.exitPoints.find((item) => item.column === cell.column && item.row === cell.row);
    if (exit) { this.selection = { type: 'exit', id: exit.id }; return; }
    if (cell.terrain) { this.selection = { type: 'terrain', column: cell.column, row: cell.row }; return; }
    if (cell.obstacle) { this.selection = { type: 'obstacle', column: cell.column, row: cell.row }; return; }
    this.selection = { type: 'cell', column: cell.column, row: cell.row };
  }

  changeMapText(field: 'name' | 'description', value: string): void {
    this.edit((candidate) => { candidate.scene[field] = value; });
  }

  changeDimension(field: 'columns' | 'rows', value: string): void {
    const dimension = Number(value);
    if (!Number.isInteger(dimension)) return;
    this.edit((candidate) => { candidate.scene[field] = dimension; });
  }

  changeTerrainDifficult(value: boolean): void {
    if (this.selection.type !== 'terrain' || !this.map) return;
    const { column, row } = this.selection;
    this.edit((candidate) => {
      const tile = candidate.scene.terrain.find((item) => item.column === column && item.row === row);
      if (tile) { if (value) tile.difficult = true; else delete tile.difficult; }
    });
  }

  changeEntity(id: string, field: 'name' | 'size' | 'column' | 'row', value: string): void {
    const number = Number(value);
    this.edit((candidate) => {
      const entity = candidate.scene.entities.find((item) => item.id === id);
      if (!entity) return;
      if (field === 'name') entity.name = value;
      else if (field === 'size') entity.size = value as BoardEntity['size'];
      else if (field === 'column' && Number.isFinite(number)) entity.position.column = number;
      else if (field === 'row' && Number.isFinite(number)) entity.position.row = number;
    });
  }

  changeObject(id: string, field: 'name' | 'column' | 'row', value: string): void {
    const number = Number(value);
    this.edit((candidate) => {
      const object = candidate.scene.objects.find((item) => item.id === id);
      if (!object) return;
      if (field === 'name') object.name = value;
      else if (Number.isInteger(number)) object.position[field] = number;
    });
  }

  changeObjectHidden(id: string, hidden: boolean): void {
    this.edit((candidate) => {
      const object = candidate.scene.objects.find((item) => item.id === id);
      if (!object) return;
      if (hidden) {
        object.hidden = true;
        if (!(object.actions ?? []).some((action) => action.outcome === 'discover')) {
          object.actions = [...(object.actions ?? []), { id: nextId('action'), label: 'Procurar sinais', rangeFeet: 30, outcome: 'discover' }];
        }
      } else {
        delete object.hidden;
        object.actions = (object.actions ?? []).filter((action) => action.outcome !== 'discover');
      }
    });
  }

  addObjectAction(id: string): void {
    this.edit((candidate) => {
      const object = candidate.scene.objects.find((item) => item.id === id);
      if (!object) return;
      const action: BoardObjectActionDefinition = { id: nextId('action'), label: objectLabel(object.kind), rangeFeet: 5,
        outcome: object.kind === 'door' || object.kind === 'chest' ? 'open' : object.kind === 'altar' ? 'activate' : 'investigate' };
      object.actions = [...(object.actions ?? []), action];
    });
    this.selection = { type: 'object', id };
  }

  updateObjectAction(objectId: string, actionId: string, field: 'label' | 'rangeFeet' | 'outcome', value: string): void {
    this.edit((candidate) => {
      const action = candidate.scene.objects.find((item) => item.id === objectId)?.actions?.find((item) => item.id === actionId);
      if (!action) return;
      if (field === 'label') action.label = value;
      else if (field === 'rangeFeet') action.rangeFeet = Number(value);
      else {
        action.outcome = value as BoardObjectActionDefinition['outcome'];
        const object = candidate.scene.objects.find((item) => item.id === objectId)!;
        if (action.outcome === 'discover') object.hidden = true;
        else if (!(object.actions ?? []).some((item) => item !== action && item.outcome === 'discover')) delete object.hidden;
      }
    });
  }

  removeObjectAction(objectId: string, actionId: string): void {
    this.edit((candidate) => {
      const object = candidate.scene.objects.find((item) => item.id === objectId);
      if (object) object.actions = (object.actions ?? []).filter((item) => item.id !== actionId);
    });
  }

  changePin(id: string, type: 'entry' | 'exit', field: 'label' | 'column' | 'row', value: string): void {
    const number = Number(value);
    this.edit((candidate) => {
      const pin = (type === 'entry' ? candidate.entryPoints : candidate.exitPoints).find((item) => item.id === id);
      if (!pin) return;
      if (field === 'label') pin.label = value; else if (Number.isInteger(number)) pin[field] = number;
    });
  }

  changeArea(id: string, field: 'label' | 'description' | 'column' | 'row' | 'columns' | 'rows', value: string): void {
    const number = Number(value);
    this.edit((candidate) => {
      const area = candidate.areas.find((item) => item.id === id);
      if (!area) return;
      if (field === 'label' || field === 'description') area[field] = value;
      else if (Number.isInteger(number)) area[field] = number;
    });
  }

  deleteSelection(): void {
    if (!this.map || this.selection.type === 'map' || this.selection.type === 'cell') return;
    const selected = this.selection;
    const candidate = structuredClone(this.map);
    if (selected.type === 'entity') candidate.scene.entities = candidate.scene.entities.filter((item) => item.id !== selected.id);
    else if (selected.type === 'object') candidate.scene.objects = candidate.scene.objects.filter((item) => item.id !== selected.id);
    else if (selected.type === 'entry') candidate.entryPoints = candidate.entryPoints.filter((item) => item.id !== selected.id);
    else if (selected.type === 'exit') candidate.exitPoints = candidate.exitPoints.filter((item) => item.id !== selected.id);
    else if (selected.type === 'area') candidate.areas = candidate.areas.filter((item) => item.id !== selected.id);
    else if (selected.type === 'terrain') candidate.scene.terrain = candidate.scene.terrain.filter((item) => item.column !== selected.column || item.row !== selected.row);
    else if (selected.type === 'obstacle') candidate.scene.obstacles = candidate.scene.obstacles.filter((item) => item.column !== selected.column || item.row !== selected.row);
    this.commit(candidate, { type: 'map' });
  }

  undo(): void { if (this.canUndo) this.restoreHistory(this.historyIndex - 1); }
  redo(): void { if (this.canRedo) this.restoreHistory(this.historyIndex + 1); }

  async selectBackground(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0]; input.value = '';
    if (!file || !this.map) return;
    this.imageBusy = true;
    try {
      const image = await this.images.prepare(file, 2400);
      this.edit((candidate) => { candidate.backgroundImage = image; });
    } catch (error) { this.error = error instanceof Error ? error.message : 'Não foi possível preparar o fundo.'; }
    finally { this.imageBusy = false; }
  }

  removeBackground(): void { this.edit((candidate) => { delete candidate.backgroundImage; }); }

  export(): void {
    if (!this.map) return;
    try {
      const json = this.authoring.exportMapJson(this.map.id, this.scope ?? undefined);
      download(`${fileSlug(this.map.scene.name)}.am-map.json`, json);
      this.message = 'Exportação do mapa iniciada.'; this.error = '';
    } catch (error) { this.showError(error); }
  }

  async duplicate(): Promise<void> {
    if (!this.map) return;
    try {
      const copy = this.authoring.duplicateMap(this.map.id, this.scope ?? undefined);
      await this.router.navigate(['/mapas', copy.id, 'editar']);
    } catch (error) { this.showError(error); }
  }

  deleteMap(): void {
    if (!this.map || !window.confirm(`Excluir o mapa “${this.map.scene.name}”?`)) return;
    try { this.authoring.deleteMap(this.map.id, this.scope ?? undefined); void this.router.navigate(['/mapas']); }
    catch (error) { this.showError(error); }
  }

  zoomBy(offset: number): void { this.zoom = Math.max(28, Math.min(92, this.zoom + offset)); }
  panBy(x: number, y: number): void { this.canvasViewport?.nativeElement.scrollBy({ left: x * this.zoom * 2, top: y * this.zoom * 2, behavior: 'smooth' }); }
  fitMap(): void { this.zoom = 44; if (this.canvasViewport) { this.canvasViewport.nativeElement.scrollTo({ left: 0, top: 0, behavior: 'smooth' }); } }
  cellLabel(cell: EditorCell): string { return `Coluna ${cell.column + 1}, linha ${cell.row + 1}${cell.terrain ? `, ${terrainLabel(cell.terrain)}` : ''}${cell.obstacle ? ', obstáculo' : ''}`; }
  isSelected(cell: EditorCell): boolean { return this.selection.type === 'cell' && this.selection.column === cell.column && this.selection.row === cell.row
    || (this.selection.type === 'terrain' || this.selection.type === 'obstacle') && this.selection.column === cell.column && this.selection.row === cell.row; }
  entitySelected(id: string): boolean { return this.selection.type === 'entity' && this.selection.id === id; }
  objectAt(column: number, row: number): BoardObject | undefined { return this.map?.scene.objects.find((item) => item.position.column === column && item.position.row === row); }
  entriesAt(column: number, row: number): string[] { return [
    ...(this.map?.entryPoints.filter((pin) => pin.column === column && pin.row === row).map((pin) => `Entrada: ${pin.label}`) ?? []),
    ...(this.map?.exitPoints.filter((pin) => pin.column === column && pin.row === row).map((pin) => `Saída: ${pin.label}`) ?? []),
  ]; }
  terrainSelection(): EditorCell | undefined {
    if (!this.map || this.selection.type !== 'terrain') return undefined;
    const { column, row } = this.selection;
    return this.cells.find((cell) => cell.column === column && cell.row === row);
  }
  selectedEntity(): BoardEntity | undefined {
    const selection = this.selection;
    if (!this.map || selection.type !== 'entity') return undefined;
    return this.map.scene.entities.find((item) => item.id === selection.id);
  }
  selectedObject(): BoardObject | undefined {
    const selection = this.selection;
    if (!this.map || selection.type !== 'object') return undefined;
    return this.map.scene.objects.find((item) => item.id === selection.id);
  }
  selectedPin(): MapPin | undefined {
    const selection = this.selection;
    if (!this.map || selection.type !== 'entry' && selection.type !== 'exit') return undefined;
    return (selection.type === 'entry' ? this.map.entryPoints : this.map.exitPoints).find((item) => item.id === selection.id);
  }
  selectedArea(): MapArea | undefined {
    const selection = this.selection;
    if (!this.map || selection.type !== 'area') return undefined;
    return this.map.areas.find((item) => item.id === selection.id);
  }
  objectIcon(kind: BoardObjectKind): string { return ({ door: '▥', altar: '✧', chest: '▣', marker: '◆' })[kind]; }
  entityIcon(kind: BoardEntityKind): string { return ({ character: '✦', npc: '♙', creature: '♟' })[kind]; }
  toolLabel(tool: MapEditorTool): string {
    return ({ select: 'Selecionar', erase: 'Borracha', obstacle: 'Obstáculo', 'terrain:moss': 'Pintar musgo', 'terrain:shallow-water': 'Pintar água rasa',
      'terrain:stone': 'Pintar pedra', 'terrain:wall': 'Pintar parede', 'entity:character': 'Posicionar personagem', 'entity:npc': 'Posicionar NPC',
      'entity:creature': 'Posicionar criatura', 'object:door': 'Posicionar porta', 'object:altar': 'Posicionar altar', 'object:chest': 'Posicionar baú',
      'object:marker': 'Posicionar ponto de interesse', entry: 'Posicionar entrada', exit: 'Posicionar saída', area: 'Marcar área de interação' })[tool];
  }
  entityStyle(entity: BoardEntity): Record<string, string> {
    if (!this.map) return {};
    const size = getTacticalCellFootprint(entity.size, this.map.scene.feetPerCell);
    return { left: `${entity.position.column / this.map.scene.columns * 100}%`, top: `${entity.position.row / this.map.scene.rows * 100}%`,
      width: `${size.widthCells / this.map.scene.columns * 100}%`, height: `${size.heightCells / this.map.scene.rows * 100}%` };
  }
  areaStyle(area: MapArea): Record<string, string> {
    if (!this.map) return {};
    return { left: `${area.column / this.map.scene.columns * 100}%`, top: `${area.row / this.map.scene.rows * 100}%`,
      width: `${area.columns / this.map.scene.columns * 100}%`, height: `${area.rows / this.map.scene.rows * 100}%` };
  }
  pinStyle(pin: MapPin): Record<string, string> {
    if (!this.map) return {};
    return { left: `${(pin.column + .5) / this.map.scene.columns * 100}%`, top: `${(pin.row + .5) / this.map.scene.rows * 100}%` };
  }

  private load(id: string): void {
    this.error = ''; this.message = '';
    try {
      const found = this.authoring.getMap(id, this.scope ?? undefined);
      if (!found) { this.map = null; this.error = 'Este mapa não existe nesta conta.'; return; }
      const { readOnly, ...editableMap } = found;
      if (readOnly) { this.map = null; this.error = 'Mapas oficiais não podem ser editados. Duplique o mapa pela biblioteca para criar uma cópia.'; void this.router.navigate(['/mapas']); return; }
      this.map = editableMap;
      this.selection = { type: 'map' };
      this.history = [JSON.stringify(found)]; this.historyIndex = 0;
      this.updateCells();
    } catch (error) { this.showError(error); }
  }

  private edit(mutate: (candidate: AuthoredMap) => void): void {
    if (!this.map) return;
    const candidate = structuredClone(this.map);
    mutate(candidate);
    this.commit(candidate, this.selection);
  }

  private commit(candidate: AuthoredMap, selection: MapSelection): void {
    const issues = inspectAuthoredMap(candidate);
    if (issues.length) { this.error = issues[0]; this.message = ''; return; }
    try {
      const saved = this.authoring.saveMap(candidate, this.scope ?? undefined);
      const serialized = JSON.stringify(saved);
      this.history = [...this.history.slice(0, this.historyIndex + 1), serialized].slice(-60);
      this.historyIndex = this.history.length - 1;
      this.map = saved;
      this.selection = selection;
      this.updateCells();
      this.error = ''; this.message = 'Salvo automaticamente.';
    } catch (error) { this.showError(error); }
  }

  private restoreHistory(index: number): void {
    const previous = this.historyIndex;
    const parsed = JSON.parse(this.history[index]) as AuthoredMap;
    try {
      this.map = this.authoring.saveMap(parsed, this.scope ?? undefined);
      this.historyIndex = index;
      this.selection = { type: 'map' };
      this.updateCells();
      this.error = ''; this.message = index < previous ? 'Alteração desfeita.' : 'Alteração refeita.';
    } catch (error) { this.showError(error); }
  }

  private eraseCell(candidate: AuthoredMap, column: number, row: number): void {
    candidate.scene.terrain = candidate.scene.terrain.filter((item) => item.column !== column || item.row !== row);
    candidate.scene.obstacles = candidate.scene.obstacles.filter((item) => item.column !== column || item.row !== row);
    candidate.scene.entities = candidate.scene.entities.filter((item) => !entityOccupies(item, column, row, candidate.scene.feetPerCell));
    candidate.scene.objects = candidate.scene.objects.filter((item) => item.position.column !== column || item.position.row !== row);
    candidate.entryPoints = candidate.entryPoints.filter((item) => item.column !== column || item.row !== row);
    candidate.exitPoints = candidate.exitPoints.filter((item) => item.column !== column || item.row !== row);
    candidate.areas = candidate.areas.filter((item) => column < item.column || column >= item.column + item.columns || row < item.row || row >= item.row + item.rows);
    this.commit(candidate, { type: 'cell', column, row });
  }

  private updateCells(): void {
    if (!this.map) { this.cells = []; return; }
    const terrain = new Map(this.map.scene.terrain.map((tile) => [`${tile.column},${tile.row}`, tile]));
    const obstacles = new Set(this.map.scene.obstacles.map((cell) => `${cell.column},${cell.row}`));
    this.cells = Array.from({ length: this.map.scene.columns * this.map.scene.rows }, (_, index) => {
      const column = index % this.map!.scene.columns; const row = Math.floor(index / this.map!.scene.columns);
      const tile = terrain.get(`${column},${row}`);
      return { column, row, key: `${column},${row}`, terrain: tile?.kind, difficult: tile?.difficult === true, obstacle: obstacles.has(`${column},${row}`) };
    });
  }

  private async loadCharacterArt(): Promise<void> {
    try {
      const [characters, catalog] = await Promise.all([this.charactersService.list(), this.miniatureCatalogService.load()]);
      if (this.authoring.activeScope() !== this.scope) return;
      this.characters = characters.filter((character) => character.status !== 'draft');
      this.previewCharacterId = this.characters[0]?.id ?? '';
      this.miniatureCatalog = catalog;
    } catch { /* A map can be authored without character art or a character library. */ }
  }

  private showError(error: unknown): void { this.error = error instanceof AdventureAuthoringError ? error.message : 'Não foi possível salvar o mapa.'; this.message = ''; }
}

function nextId(prefix: string): string { return `${prefix}:${crypto.randomUUID()}`; }
function objectLabel(kind: BoardObjectKind): string { return ({ door: 'Porta', altar: 'Altar', chest: 'Baú', marker: 'Ponto de interesse' })[kind]; }
function terrainLabel(kind: BoardTerrainKind): string { return ({ moss: 'musgo', 'shallow-water': 'água rasa', stone: 'pedra', wall: 'parede' })[kind]; }
function entityOccupies(entity: BoardEntity, column: number, row: number, feetPerCell: number): boolean {
  const footprint = getTacticalCellFootprint(entity.size, feetPerCell);
  const left = entity.position.column - footprint.widthCells / 2; const top = entity.position.row - footprint.heightCells / 2;
  return column < left + footprint.widthCells && column + 1 > left && row < top + footprint.heightCells && row + 1 > top;
}
function download(filename: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function fileSlug(value: string): string { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mapa'; }
