import { ChangeDetectorRef, Component, NgZone, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthoredAdventure, inspectAuthoredAdventure } from '../../../engine/adventure/authoring-content';
import { HOLLOW_BELL_ADVENTURE } from '../../../engine/adventure/adventure-content';
import { ADVENTURE_BOARD_SCENES } from '../../../engine/adventure/board-scenes';
import { AdventureAuthoringError, AdventureAuthoringService, ListedMap } from '../../core/adventure/adventure-authoring.service';
import { CharacterService } from '../../core/characters/character.service';
import { CharacterRecord } from '../../../engine/characters/character';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header';
import { ContextualGuidanceComponent } from '../../shared/components/contextual-guidance/contextual-guidance';

type AdventureCard = { id: string; title: string; description: string; official: boolean; adventure?: AuthoredAdventure };

@Component({
  selector: 'app-adventure-library-page', standalone: true, imports: [FormsModule, RouterLink, PageHeaderComponent, ContextualGuidanceComponent],
  templateUrl: './adventure-library-page.html', styleUrl: './adventure-library-page.css',
})
export class AdventureLibraryPage implements OnInit {
  private readonly authoring = inject(AdventureAuthoringService);
  private readonly charactersService = inject(CharacterService);
  private readonly router = inject(Router);
  private readonly zone = inject(NgZone);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly scope = this.authoring.activeScope();
  adventures: AuthoredAdventure[] = [];
  maps: ListedMap[] = [];
  mapIds = new Set<string>();
  characters: CharacterRecord[] = [];
  search = '';
  filter: 'all' | 'custom' | 'official' = 'all';
  selectedCharacterId = '';
  error = '';
  message = '';
  busy = false;

  async ngOnInit(): Promise<void> {
    this.refresh();
    try { this.characters = await this.charactersService.list(); }
    catch { this.error = 'A biblioteca de personagens não pôde ser carregada; a autoria de aventuras continua disponível.'; }
  }

  get cards(): AdventureCard[] {
    return [
      { id: HOLLOW_BELL_ADVENTURE.id, title: HOLLOW_BELL_ADVENTURE.title, description: HOLLOW_BELL_ADVENTURE.premise, official: true },
      ...this.adventures.map((adventure) => ({ id: adventure.id, title: adventure.title, description: adventure.description, official: false, adventure })),
    ];
  }

  get filteredCards(): AdventureCard[] {
    const query = this.search.trim().toLocaleLowerCase('pt-BR');
    return this.cards.filter((card) => (this.filter === 'all' || this.filter === 'official' && card.official || this.filter === 'custom' && !card.official)
      && (!query || `${card.title} ${card.description}`.toLocaleLowerCase('pt-BR').includes(query)));
  }

  get startableCharacters(): CharacterRecord[] { return this.characters.filter((character) => character.status === 'complete' || character.status === 'in-adventure'); }
  get selectedCharacterIsActive(): boolean { return this.startableCharacters.find((item) => item.id === this.selectedCharacterId)?.status === 'in-adventure'; }
  customIssues(adventure: AuthoredAdventure): string[] { return inspectAuthoredAdventure(adventure, this.mapLookup()); }

  async createAdventure(): Promise<void> {
    this.resetFeedback();
    try {
      const adventure = this.authoring.createAdventure('Nova aventura', this.scope ?? undefined);
      await this.router.navigate(['/aventuras', adventure.id, 'editar']);
    } catch (error) { this.showError(error); }
  }

  async duplicate(card: AdventureCard): Promise<void> {
    this.resetFeedback();
    try {
      const adventure = card.official ? this.authoring.duplicateOfficialAdventure(this.scope ?? undefined)
        : this.authoring.duplicateAdventure(card.id, this.scope ?? undefined);
      await this.router.navigate(['/aventuras', adventure.id, 'editar']);
    } catch (error) { this.showError(error); }
  }

  async edit(adventure: AuthoredAdventure): Promise<void> { await this.router.navigate(['/aventuras', adventure.id, 'editar']); }

  async test(adventure: AuthoredAdventure): Promise<void> {
    const issues = this.customIssues(adventure);
    if (issues.length) { this.error = issues[0]; return; }
    await this.router.navigate(['/aventuras', adventure.id, 'testar']);
  }

  delete(adventure: AuthoredAdventure): void {
    this.resetFeedback();
    if (!window.confirm(`Excluir a aventura “${adventure.title}”? Os mapas associados continuarão na biblioteca.`)) return;
    try { this.authoring.deleteAdventure(adventure.id, this.scope ?? undefined); this.message = 'Aventura excluída.'; this.refresh(); }
    catch (error) { this.showError(error); }
  }

  export(adventure: AuthoredAdventure): void {
    this.resetFeedback();
    try {
      const json = this.authoring.exportAdventureJson(adventure.id, this.scope ?? undefined);
      download(`${fileSlug(adventure.title)}.am-adventure.json`, json);
      this.message = `Exportação de “${adventure.title}” iniciada, incluindo os mapas associados.`;
    } catch (error) { this.showError(error); }
  }

  startOfficial(): void {
    const character = this.startableCharacters.find((item) => item.id === this.selectedCharacterId);
    if (!character) { this.error = 'Selecione um personagem concluído para iniciar a aventura.'; return; }
    void this.router.navigate(['/personagens', character.id, 'tabuleiro']);
  }

  importFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0]; input.value = '';
    if (!file) return;
    this.resetFeedback();
    if (file.size > 6 * 1024 * 1024) { this.error = 'O arquivo precisa ter até 6 MB.'; return; }
    this.busy = true;
    const reader = new FileReader();
    reader.onload = () => this.zone.run(() => {
      try {
        const adventure = this.authoring.importAdventureJson(JSON.parse(String(reader.result)), this.scope ?? undefined);
        this.message = `Aventura “${adventure.title}” e seus mapas foram importados como cópias.`;
        this.refresh();
      } catch (error) { this.showError(error); }
      finally { this.busy = false; this.changeDetector.detectChanges(); }
    });
    reader.onerror = () => this.zone.run(() => { this.busy = false; this.error = 'Não foi possível ler o arquivo selecionado.'; this.changeDetector.detectChanges(); });
    reader.readAsText(file);
  }

  private refresh(): void {
    try {
      this.adventures = this.authoring.listAdventures(this.scope ?? undefined);
      this.maps = this.authoring.listMaps(this.scope ?? undefined);
      this.mapIds = new Set(this.maps.map((map) => map.id));
    } catch (error) { this.showError(error); }
  }
  private mapLookup(): Map<string, ListedMap> { return new Map(this.maps.map((map) => [map.id, map])); }
  private resetFeedback(): void { this.error = ''; this.message = ''; }
  private showError(error: unknown): void { this.error = error instanceof AdventureAuthoringError ? error.message : 'Não foi possível concluir esta ação.'; }
}

function fileSlug(value: string): string { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'aventura'; }
function download(filename: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
