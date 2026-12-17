import { ChangeDetectorRef, Component, NgZone, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AdventureAuthoringService, AdventureAuthoringError, ListedMap } from '../../core/adventure/adventure-authoring.service';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header';
import { ContextualGuidanceComponent } from '../../shared/components/contextual-guidance/contextual-guidance';

interface MapCard extends ListedMap { usedBy: string[]; }

@Component({
  selector: 'app-map-library-page', standalone: true, imports: [FormsModule, PageHeaderComponent, ContextualGuidanceComponent],
  templateUrl: './map-library-page.html', styleUrl: './map-library-page.css',
})
export class MapLibraryPage implements OnInit {
  private readonly authoring = inject(AdventureAuthoringService);
  private readonly router = inject(Router);
  private readonly zone = inject(NgZone);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly scope = this.authoring.activeScope();
  maps: MapCard[] = [];
  search = '';
  filter: 'all' | 'custom' | 'official' = 'all';
  error = '';
  message = '';
  busy = false;

  ngOnInit(): void { this.refresh(); }
  get filteredMaps(): MapCard[] {
    const query = this.search.trim().toLocaleLowerCase('pt-BR');
    return this.maps.filter((map) => (this.filter === 'all' || this.filter === 'custom' && !map.readOnly || this.filter === 'official' && map.readOnly)
      && (!query || `${map.scene.name} ${map.scene.description}`.toLocaleLowerCase('pt-BR').includes(query)));
  }

  async createMap(): Promise<void> {
    this.resetFeedback();
    try {
      const map = this.authoring.createMap('Novo mapa', this.scope ?? undefined);
      await this.router.navigate(['/mapas', map.id, 'editar']);
    } catch (error) { this.showError(error); }
  }

  async edit(map: MapCard): Promise<void> {
    if (map.readOnly) return;
    await this.router.navigate(['/mapas', map.id, 'editar']);
  }

  async duplicate(map: MapCard): Promise<void> {
    this.resetFeedback();
    try {
      const copy = this.authoring.duplicateMap(map.id, this.scope ?? undefined);
      await this.router.navigate(['/mapas', copy.id, 'editar']);
    } catch (error) { this.showError(error); }
  }

  delete(map: MapCard): void {
    this.resetFeedback();
    if (map.readOnly || map.usedBy.length) return;
    if (!window.confirm(`Excluir o mapa “${map.scene.name}”? Essa ação não pode ser desfeita.`)) return;
    try {
      this.authoring.deleteMap(map.id, this.scope ?? undefined);
      this.message = 'Mapa excluído.';
      this.refresh();
    } catch (error) { this.showError(error); }
  }

  export(map: MapCard): void {
    this.resetFeedback();
    try {
      const json = this.authoring.exportMapJson(map.id, this.scope ?? undefined);
      download(`${fileSlug(map.scene.name)}.am-map.json`, json);
      this.message = `Exportação de “${map.scene.name}” iniciada.`;
    } catch (error) { this.showError(error); }
  }

  importFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.resetFeedback();
    if (file.size > 4 * 1024 * 1024) { this.error = 'O arquivo precisa ter até 4 MB.'; return; }
    this.busy = true;
    const reader = new FileReader();
    reader.onload = () => this.zone.run(() => {
      try {
        const map = this.authoring.importMapJson(JSON.parse(String(reader.result)), this.scope ?? undefined);
        this.message = `Mapa “${map.scene.name}” importado como uma nova cópia.`;
        this.refresh();
      } catch (error) { this.showError(error); }
      finally { this.busy = false; this.changeDetector.detectChanges(); }
    });
    reader.onerror = () => this.zone.run(() => { this.busy = false; this.error = 'Não foi possível ler o arquivo selecionado.'; this.changeDetector.detectChanges(); });
    reader.readAsText(file);
  }

  private refresh(): void {
    try {
      const adventures = this.authoring.listAdventures(this.scope ?? undefined);
      const usedIds = new Map<string, string[]>();
      for (const adventure of adventures) for (const id of new Set([
        ...adventure.chapters.map((chapter) => chapter.mapId), ...adventure.encounters.map((encounter) => encounter.mapId),
      ].filter((value): value is string => !!value))) usedIds.set(id, [...(usedIds.get(id) ?? []), adventure.title]);
      this.maps = this.authoring.listMaps(this.scope ?? undefined).map((map) => ({ ...map, usedBy: usedIds.get(map.id) ?? [] }));
    } catch (error) { this.showError(error); }
  }

  private resetFeedback(): void { this.error = ''; this.message = ''; }
  private showError(error: unknown): void { this.error = error instanceof AdventureAuthoringError ? error.message : 'Não foi possível concluir esta ação.'; }
}

function fileSlug(value: string): string { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mapa'; }
function download(filename: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
