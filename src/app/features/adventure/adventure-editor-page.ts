import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthoredAdventure, AuthoredDialogue, inspectAuthoredAdventure } from '../../../engine/adventure/authoring-content';
import { AdventureAuthoringError, AdventureAuthoringService, ListedMap } from '../../core/adventure/adventure-authoring.service';
import { AuthoringImageService } from '../../core/adventure/authoring-image.service';
import { LocalAccountService } from '../../core/profile/local-account.service';
import { ContextualGuidanceComponent } from '../../shared/components/contextual-guidance/contextual-guidance';

type AdventureSection = 'dialogues' | 'objectives';

@Component({
  selector: 'app-adventure-editor-page', standalone: true, imports: [FormsModule, RouterLink, ContextualGuidanceComponent],
  templateUrl: './adventure-editor-page.html', styleUrl: './adventure-editor-page.css',
})
export class AdventureEditorPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authoring = inject(AdventureAuthoringService);
  private readonly images = inject(AuthoringImageService);
  private readonly accounts = inject(LocalAccountService);
  private readonly scope = this.authoring.activeScope();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private routeSubscription?: Subscription;
  private readonly stopSessionListener: () => void;
  adventure: AuthoredAdventure | null = null;
  maps: ListedMap[] = [];
  validationIssues: string[] = [];
  error = '';
  message = '';
  imageBusy = false;
  busy = false;

  constructor() {
    this.stopSessionListener = this.accounts.onSessionChange(() => {
      if (this.authoring.activeScope() !== this.scope) { this.adventure = null; this.maps = []; void this.router.navigate(['/']); }
    });
  }

  ngOnInit(): void {
    this.routeSubscription = this.route.paramMap.subscribe((params) => {
      const id = params.get('id') ?? '';
      if (this.adventure && this.adventure.id !== id) this.flushSave();
      this.load(id);
    });
  }
  ngOnDestroy(): void { this.flushSave(); this.routeSubscription?.unsubscribe(); this.stopSessionListener(); }

  scheduleSave(): void {
    this.error = ''; this.message = '';
    if (this.adventure) this.validationIssues = inspectAuthoredAdventure(this.adventure, this.mapLookup());
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.saveDraft(), 450);
  }

  saveDraft(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    if (!this.adventure || this.busy) return;
    try {
      const saved = this.authoring.saveAdventure(this.adventure, this.scope ?? undefined);
      this.adventure = saved;
      this.validationIssues = inspectAuthoredAdventure(saved, this.mapLookup());
      this.message = 'Rascunho salvo neste dispositivo.';
    } catch (error) { this.showError(error); }
  }

  addChapter(): void {
    if (!this.adventure) return;
    this.adventure.chapters.push({ id: newId('chapter'), title: `Capítulo ${this.adventure.chapters.length + 1}`, introduction: '', mapId: null });
    this.scheduleSave();
  }

  removeChapter(index: number): void {
    if (!this.adventure || this.adventure.chapters.length <= 1) return;
    const chapter = this.adventure.chapters[index];
    if (!window.confirm(`Remover “${chapter.title}” e desvincular os diálogos e objetivos associados?`)) return;
    const removed = chapter.id;
    this.adventure.chapters.splice(index, 1);
    this.adventure.transitions = this.adventure.transitions.filter((item) => item.fromChapterId !== removed && item.toChapterId !== removed);
    this.adventure.events = this.adventure.events.map((item) => item.chapterId === removed ? { ...item, chapterId: null } : item);
    this.adventure.dialogues = this.adventure.dialogues.map((item) => item.chapterId === removed
      ? { ...item, chapterId: null, speakerId: null, speaker: 'Narração' } : item);
    this.adventure.objectives = this.adventure.objectives.map((item) => item.chapterId === removed ? { ...item, chapterId: null } : item);
    this.scheduleSave();
  }

  moveChapter(index: number, offset: -1 | 1): void {
    if (!this.adventure) return;
    const target = index + offset;
    if (target < 0 || target >= this.adventure.chapters.length) return;
    const [chapter] = this.adventure.chapters.splice(index, 1);
    this.adventure.chapters.splice(target, 0, chapter);
    this.scheduleSave();
  }

  addEntry(section: AdventureSection): void {
    if (!this.adventure) return;
    const id = newId(section.slice(0, -1));
    if (section === 'dialogues') this.adventure.dialogues.push({ id, title: 'Novo diálogo', description: '', speaker: 'Narração', lines: '',
      chapterId: this.adventure.chapters[0]?.id ?? null, speakerId: null });
    else this.adventure.objectives.push({ id, title: 'Novo objetivo', description: '', chapterId: this.adventure.chapters[0]?.id ?? null });
    this.scheduleSave();
  }

  removeEntry(section: AdventureSection, id: string): void {
    if (!this.adventure) return;
    if (section === 'dialogues') this.adventure.dialogues = this.adventure.dialogues.filter((item) => item.id !== id);
    else this.adventure.objectives = this.adventure.objectives.filter((item) => item.id !== id);
    this.scheduleSave();
  }

  selectChapterMap(chapterId: string, mapId: string | null): void {
    if (!this.adventure) return;
    const chapter = this.adventure.chapters.find((item) => item.id === chapterId);
    if (!chapter) return;
    chapter.mapId = mapId;
    const npcs = this.maps.find((map) => map.id === mapId)?.scene.entities.filter((entity) => entity.kind === 'npc') ?? [];
    this.adventure.dialogues = this.adventure.dialogues.map((dialogue) => {
      if (dialogue.chapterId !== chapterId || !dialogue.speakerId) return dialogue;
      const npc = npcs.find((entity) => entity.id === dialogue.speakerId);
      return npc ? { ...dialogue, speaker: npc.name } : { ...dialogue, speakerId: null, speaker: 'Narração' };
    });
    this.scheduleSave();
  }

  selectDialogueChapter(dialogue: AuthoredDialogue, chapterId: string | null): void {
    dialogue.chapterId = chapterId;
    const speaker = this.dialogueNpcOptions(dialogue).find((item) => item.id === dialogue.speakerId);
    if (dialogue.speakerId && !speaker) { dialogue.speakerId = null; dialogue.speaker = 'Narração'; }
    else if (speaker) dialogue.speaker = speaker.name;
    this.scheduleSave();
  }

  selectDialogueSpeaker(dialogue: AuthoredDialogue, speakerId: string | null): void {
    dialogue.speakerId = speakerId;
    dialogue.speaker = speakerId ? this.dialogueNpcOptions(dialogue).find((item) => item.id === speakerId)?.name ?? 'Narração' : 'Narração';
    this.scheduleSave();
  }

  dialogueNpcOptions(dialogue: AuthoredDialogue) {
    const chapter = this.adventure?.chapters.find((item) => item.id === dialogue.chapterId);
    const map = chapter?.mapId ? this.maps.find((item) => item.id === chapter.mapId) : undefined;
    return map?.scene.entities.filter((entity) => entity.kind === 'npc') ?? [];
  }

  async selectCover(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0]; input.value = '';
    if (!file || !this.adventure) return;
    this.imageBusy = true;
    try { this.adventure.coverImage = await this.images.prepare(file, 1800); this.scheduleSave(); }
    catch (error) { this.error = error instanceof Error ? error.message : 'Não foi possível preparar a capa.'; }
    finally { this.imageBusy = false; }
  }

  removeCover(): void { if (this.adventure) { delete this.adventure.coverImage; this.scheduleSave(); } }

  export(): void {
    if (!this.adventure) return;
    this.saveDraft();
    if (this.validationIssues.length || this.error) return;
    try { download(`${fileSlug(this.adventure.title)}.am-adventure.json`, this.authoring.exportAdventureJson(this.adventure.id, this.scope ?? undefined)); this.message = 'Exportação iniciada com os mapas associados.'; }
    catch (error) { this.showError(error); }
  }

  openTest(): void {
    if (!this.canOpenTest || !this.adventure) return;
    this.saveDraft();
    if (this.validationIssues.length || this.error) return;
    void this.router.navigate(['/aventuras', this.adventure.id, 'testar']);
  }

  delete(): void {
    if (!this.adventure || !window.confirm(`Excluir “${this.adventure.title}”? Os mapas associados permanecerão na biblioteca.`)) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    try { this.authoring.deleteAdventure(this.adventure.id, this.scope ?? undefined); void this.router.navigate(['/aventuras']); }
    catch (error) { this.showError(error); }
  }

  mapLabel(id: string | null): string { return this.maps.find((map) => map.id === id)?.scene.name ?? 'Mapa indisponível'; }
  isOfficialMap(id: string | null): boolean { return !!this.maps.find((map) => map.id === id)?.readOnly; }
  get canOpenTest(): boolean { return !!this.adventure && !this.validationIssues.length && !this.error; }

  private load(id: string): void {
    this.error = ''; this.message = '';
    try {
      this.maps = this.authoring.listMaps(this.scope ?? undefined);
      this.adventure = this.authoring.getAdventure(id, this.scope ?? undefined);
      if (!this.adventure) { this.error = 'Este rascunho não existe nesta conta.'; return; }
      this.validationIssues = inspectAuthoredAdventure(this.adventure, this.mapLookup());
    } catch (error) { this.showError(error); }
  }

  private showError(error: unknown): void { this.error = error instanceof AdventureAuthoringError ? error.message : 'Não foi possível salvar a aventura.'; }
  private mapLookup(): Map<string, ListedMap> { return new Map(this.maps.map((map) => [map.id, map])); }
  private flushSave(): void {
    if (!this.saveTimer) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = null;
    this.saveDraft();
  }
}

function newId(prefix: string): string { return `${prefix}:${crypto.randomUUID()}`; }
function fileSlug(value: string): string { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'aventura'; }
function download(filename: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
