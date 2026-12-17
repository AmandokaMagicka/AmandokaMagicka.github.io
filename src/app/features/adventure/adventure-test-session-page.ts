import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { AdventureTestChapter, AdventureTestContentError, resolveAdventureTestContent } from '../../../engine/adventure/adventure-test-session';
import { AuthoredMap } from '../../../engine/adventure/authoring-content';
import { BoardObjectActionDefinition } from '../../../engine/adventure/board';
import { AdventureAuthoringService } from '../../core/adventure/adventure-authoring.service';
import { LocalAccountService } from '../../core/profile/local-account.service';
import { ContextualGuidanceComponent } from '../../shared/components/contextual-guidance/contextual-guidance';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header';

interface TestBoardCell { key: string; marker: string; terrain: string; obstacle: boolean; }

@Component({
  selector: 'app-adventure-test-session-page', standalone: true,
  imports: [RouterLink, PageHeaderComponent, ContextualGuidanceComponent],
  templateUrl: './adventure-test-session-page.html', styleUrl: './adventure-test-session-page.css',
})
export class AdventureTestSessionPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authoring = inject(AdventureAuthoringService);
  private readonly accounts = inject(LocalAccountService);
  private readonly scope = this.authoring.activeScope();
  private routeSubscription?: Subscription;
  private readonly stopSessionListener: () => void;
  content: ReturnType<typeof resolveAdventureTestContent> | null = null;
  chapterIndex = 0;
  boardCells: TestBoardCell[] = [];
  error = '';

  constructor() {
    this.stopSessionListener = this.accounts.onSessionChange(() => {
      if (this.authoring.activeScope() !== this.scope) { this.content = null; void this.router.navigate(['/']); }
    });
  }

  ngOnInit(): void {
    this.routeSubscription = this.route.paramMap.subscribe((params) => this.load(params.get('id') ?? ''));
  }

  ngOnDestroy(): void { this.routeSubscription?.unsubscribe(); this.stopSessionListener(); }

  get chapter(): AdventureTestChapter | null { return this.content?.chapters[this.chapterIndex] ?? null; }
  get chapterNumber(): number { return this.chapterIndex + 1; }
  get chapterCount(): number { return this.content?.chapters.length ?? 0; }
  get scene(): AuthoredMap | null { return this.chapter?.map ?? null; }

  previousChapter(): void { this.selectChapter(this.chapterIndex - 1); }
  nextChapter(): void { this.selectChapter(this.chapterIndex + 1); }
  actionLabels(actions: readonly BoardObjectActionDefinition[] | undefined): string { return actions?.map((action) => action.label).join(', ') ?? ''; }

  private selectChapter(index: number): void {
    if (!this.content || index < 0 || index >= this.content.chapters.length) return;
    this.chapterIndex = index;
    this.boardCells = this.createBoardCells(this.chapter?.map?.scene);
  }

  private load(id: string): void {
    this.error = '';
    this.content = null;
    this.boardCells = [];
    try {
      const adventure = this.authoring.getAdventure(id, this.scope ?? undefined);
      if (!adventure) { this.error = 'Esta aventura não existe nesta conta local.'; return; }
      const maps = new Map(this.authoring.listMaps(this.scope ?? undefined).map((map) => [map.id, map]));
      this.content = resolveAdventureTestContent(adventure, maps);
      this.chapterIndex = 0;
      this.boardCells = this.createBoardCells(this.chapter?.map?.scene);
    } catch (error) {
      this.error = error instanceof AdventureTestContentError
        ? `A sessão não foi aberta. Revise a aventura: ${error.issues.join(' ')}`
        : error instanceof Error ? error.message : 'Não foi possível abrir a sessão local de teste.';
    }
  }

  private createBoardCells(scene: AuthoredMap['scene'] | undefined): TestBoardCell[] {
    if (!scene) return [];
    const terrain = new Map(scene.terrain.map((tile) => [`${tile.column},${tile.row}`, tile.kind]));
    const obstacles = new Set(scene.obstacles.map((cell) => `${cell.column},${cell.row}`));
    const objects = new Map(scene.objects.map((object) => [`${object.position.column},${object.position.row}`, object.kind]));
    const entities = new Map(scene.entities.map((entity) => [`${Math.floor(entity.position.column)},${Math.floor(entity.position.row)}`,
      entity.kind === 'npc' ? 'N' : entity.kind === 'character' ? 'P' : 'C']));
    return Array.from({ length: scene.columns * scene.rows }, (_, index) => {
      const column = index % scene.columns;
      const row = Math.floor(index / scene.columns);
      const key = `${column},${row}`;
      const objectKind = objects.get(key);
      return { key, marker: entities.get(key) ?? (objectKind ? 'O' : ''), terrain: terrain.get(key) ?? '', obstacle: obstacles.has(key) };
    });
  }
}
