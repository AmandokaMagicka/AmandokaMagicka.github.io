import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DiceHistoryEntry, DiceHistoryService } from '../../core/dice/dice-history.service';
import { DiceRollError, DiceRollResult, DIE_SIDES, DieSides, MAX_DICE_PER_ROLL, MAX_MODIFIER_ABSOLUTE_VALUE, normalizeDiceExpression, ParsedDiceExpression, parseDiceExpression, resolveDiceRollFromFaces, RollMode, rollDiceExpression } from '../../../engine/dice/dice-engine';
import { ArcaneDiceTableComponent } from './arcane-dice-table';
import { ArcanoIconComponent } from '../../shared/components/arcano-icon/arcano-icon';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header';
import { ContextualGuidanceComponent } from '../../shared/components/contextual-guidance/contextual-guidance';

type RollContext = 'free' | 'check' | 'save' | 'attack';

@Component({
  selector: 'app-dice-page', standalone: true, imports: [DatePipe, FormsModule, ArcaneDiceTableComponent, ArcanoIconComponent, PageHeaderComponent, ContextualGuidanceComponent],
  template: `
    <section class="dice-page" aria-labelledby="dice-title">
      <app-page-header headingId="dice-title" eyebrow="FERRAMENTAS DE JORNADA" title="Dados &amp; rolagens" description="Prepare a jogada, lance os dados na mesa arcana e confira cada etapa do cálculo." />
      <app-contextual-guidance topicId="dice-reading" title="Entender uma rolagem" summary="Confira os dados, o modificador e como o resultado foi calculado." body="A letra d indica o dado: d20 é um dado de vinte lados. Em 2d6+3, role dois dados de seis lados, some os resultados e acrescente 3. Um modificador representa um ajuste ao total. Vantagem e desvantagem neste rolador livre comparam conjuntos completos e são uma opção desta ferramenta; não se aplicam automaticamente a toda rolagem de D&amp;D. Quando a aventura pedir um teste, use a ação do tabuleiro para que a ficha e os efeitos do jogo sejam registrados uma única vez." />
      <div class="dice-layout">
        <section class="roller-panel" aria-labelledby="roller-title"><p class="eyebrow">PREPARE A JOGADA</p><h2 id="roller-title">Configuração</h2>
          <form (ngSubmit)="roll()" novalidate>
            <label class="field-title" for="context">Contexto</label><select id="context" name="context" [ngModel]="context" (ngModelChange)="setContext($event)"><option value="free">Rolagem livre</option><option value="check">Teste de atributo</option><option value="save">Teste de resistência</option><option value="attack">Jogada de ataque</option></select>
            @if (context !== 'free') { <label class="field-title" for="target">{{ context === 'attack' ? 'Classe de Armadura (CA)' : 'Classe de Dificuldade (CD)' }}</label><input id="target" name="target" type="number" step="1" [(ngModel)]="target" placeholder="Informe o valor"/> }
            <fieldset [disabled]="context !== 'free'"><legend>Tipo de dado</legend><div class="die-options">@for (side of dieSides; track side) { <button type="button" class="die-choice" [class.selected]="sides === side" [attr.aria-pressed]="sides === side" (click)="selectSides(side)"><span class="die-choice-label">D{{ side }}</span></button> }</div></fieldset>
            <label class="field-title" for="count">Quantidade</label><div class="stepper"><button type="button" aria-label="Diminuir quantidade" [disabled]="count <= 1" (click)="adjustCount(-1)">−</button><input id="count" name="count" type="number" min="1" [max]="maxDice" [(ngModel)]="countInput" (ngModelChange)="countChanged($event)"/><button type="button" aria-label="Aumentar quantidade" [disabled]="count >= maxDice" (click)="adjustCount(1)">+</button></div>
            <label class="field-title" for="modifier">Modificador</label><div class="stepper"><button type="button" aria-label="Diminuir modificador" (click)="adjustModifier(-1)">−</button><input id="modifier" name="modifier" type="number" [min]="-maxModifier" [max]="maxModifier" [(ngModel)]="modifierInput" (ngModelChange)="modifierChanged($event)"/><button type="button" aria-label="Aumentar modificador" (click)="adjustModifier(1)">+</button></div>
            <fieldset [disabled]="context !== 'free'"><legend>Modalidade</legend><div class="mode-options"><button type="button" [attr.aria-pressed]="mode === 'normal'" [class.active]="mode === 'normal'" (click)="setMode('normal')">Normal</button><button type="button" [attr.aria-pressed]="mode === 'advantage'" [class.active]="mode === 'advantage'" (click)="setMode('advantage')">Vantagem</button><button type="button" [attr.aria-pressed]="mode === 'disadvantage'" [class.active]="mode === 'disadvantage'" (click)="setMode('disadvantage')">Desvantagem</button></div></fieldset>
            <label class="field-title" for="dice-expression">Expressão de dados</label><input id="dice-expression" name="expression" [ngModel]="expression" (ngModelChange)="expressionChanged($event)" placeholder="ex: 2d6+3" autocomplete="off"/><small class="hint">{{ preview }}</small>
            <button class="primary-button" type="submit" [disabled]="!canRoll || rolling">{{ rolling ? 'Os dados estão rolando…' : 'Rolar ' + (parsed ? normalizedExpression : '') }}</button>
          </form>@if (errorMessage) { <p class="error-message" role="alert">{{ errorMessage }}</p> }
          @if (context === 'free' && mode !== 'normal') { <small class="hint">Vantagem e desvantagem com conjuntos completos são uma liberdade deste rolador manual; não são regra geral de D&amp;D.</small> }
        </section>
        <section class="table-panel" aria-label="Mesa de rolagem" [class.rolling]="rolling" [class.success]="outcome === 'Sucesso' || outcome === 'Acerto'" [class.failure]="outcome === 'Falha' || outcome === 'Erro automático'" [class.critical]="outcome === 'Acerto crítico'" [class.natural-one]="lastRoll?.naturalResult === 1" [class.natural-twenty]="lastRoll?.naturalResult === 20" [style.--roll-intensity]="rollIntensity">
          <div class="table-head"><span class="table-title"><app-arcano-icon name="arcane-die" /> MESA ARCANA</span><div class="table-head-actions"><button type="button" class="utility-button" aria-label="Limpar mesa" title="Limpar mesa" (click)="clearTable()">Limpar</button></div></div>
          <div class="arcane-ring">
            <div class="ritual-geometry" aria-hidden="true">
              <img class="ritual-wheel" src="/assets/artistic/ornaments/magic-wheel.svg" alt="" />
            </div>
            <app-arcane-dice-table [showReadyMessage]="false" />
            @if (lastRoll && !lastRollUsed3d) { <p class="static-faces">{{ lastRoll.rolls.join(' · ') }}</p> }
            @if (lastRoll && lastRoll.rolls.length > visualDieLimit) { <small class="visual-limit">A mesa mostra até {{ visualDieLimit }} dados por rolagem; o cálculo inclui todos os {{ lastRoll.rolls.length }} resultados.</small> }
          </div>
          <article class="result-card" aria-label="Painel de resultado">
            <div class="result-message" [class.is-active]="!lastRoll" [class.rolling]="rolling" [attr.aria-hidden]="lastRoll ? 'true' : null" role="status" aria-live="polite" aria-atomic="true">
              @if (rolling) { <p class="result-message__text">{{ rollingMessage }}</p> }
              @else if (!lastRoll) { <p class="result-message__text">{{ restingMessage }}</p> }
            </div>
            <div class="result-details" [class.is-active]="!!lastRoll" [attr.aria-hidden]="lastRoll ? null : 'true'" [attr.aria-live]="lastRoll ? 'polite' : null">
              <div class="result-title"><span class="eyebrow" [attr.title]="lastRoll?.expression ?? normalizedExpression">{{ lastRoll?.expression ?? normalizedExpression }} · {{ modeName(resultMode) }}</span>
                @if (outcome) { <strong class="outcome-label">{{ outcome }}</strong> }@else if (lastRoll?.naturalResult) { <strong class="outcome-label">Natural {{ lastRoll.naturalResult }}</strong> }@else { <strong class="outcome-label" aria-hidden="true">&nbsp;</strong> }
              </div>
              <div class="math-row kept-set"><span>{{ resultMode === 'normal' ? 'Dados usados' : 'Conjunto utilizado' }}</span><strong [attr.title]="lastRoll ? lastRoll.kept.join(' + ') + ' = ' + lastRoll.kept.reduce(sum, 0) : null">{{ lastRoll ? lastRoll.kept.join(' + ') + ' = ' + lastRoll.kept.reduce(sum, 0) : '—' }}</strong></div>
              @if (resultMode !== 'normal') { <div class="math-row discarded-set"><span>Conjunto descartado</span><strong [attr.title]="lastRoll ? discardedFaces(lastRoll).join(' + ') + ' = ' + discardedFaces(lastRoll).reduce(sum, 0) : null">{{ lastRoll ? discardedFaces(lastRoll).join(' + ') + ' = ' + discardedFaces(lastRoll).reduce(sum, 0) : '—' }}</strong></div> }
              <div class="math-row"><span>Modificador</span><strong>{{ signed(lastRoll?.modifier ?? modifier) }}</strong></div>
              <div class="total-block"><small>RESULTADO FINAL</small><strong>{{ lastRoll?.total ?? '—' }}</strong></div>
            </div>
          </article>
        </section>
      </div>
      <section class="history-section"><div class="history-heading"><div><p class="eyebrow">REGISTRO LOCAL</p><h2>Histórico de rolagens</h2></div>@if (history.length) { <button class="utility-button" type="button" (click)="clearHistory()">Limpar</button> }</div>
        @if (!history.length) { <p class="history-empty">Nenhuma rolagem registrada ainda.</p> } @else { <ol class="history-list">@for (entry of history; track entry.createdAt + '-' + $index) { <li><button class="history-entry" type="button" [class.history-selected]="selectedHistory === entry" (click)="showHistory(entry)"><span><strong>{{ entry.result.expression }}</strong><small>{{ modeName(entry.result.mode) }} · {{ entry.createdAt | date:'dd/MM/yyyy HH:mm' }}</small></span><span class="history-faces">{{ entry.result.rolls.join(' · ') }}</span><strong class="history-total">{{ entry.result.total }}</strong></button></li> }</ol> }</section>
    </section>
  `,
})
export class DicePage implements OnDestroy {
  @ViewChild(ArcaneDiceTableComponent) private arcaneTable?: ArcaneDiceTableComponent;
  readonly visualDieLimit = typeof window !== 'undefined' && window.innerWidth <= 600 ? 12 : 24;
  readonly dieSides = DIE_SIDES; readonly maxDice = MAX_DICE_PER_ROLL; readonly maxModifier = MAX_MODIFIER_ABSOLUTE_VALUE;
  readonly ironicMessages = [
    'Que a sorte esteja com você. Ela costuma faltar.',
    'Os deuses estão observando. E julgando.',
    'Confie no destino. Péssima ideia, mas confie.',
    'Que seu próximo trauma seja apenas narrativo.',
    'O universo não promete nada.',
    'Que seus dados sejam melhores que suas decisões.',
    'Até o fracasso crítico tem seu charme.',
    'A esperança é a última que morre. Seu personagem, talvez não.',
    'Respire fundo. O dado não se comove.',
    'O caos também chama isso de plano.',
    'Você trouxe estratégia. O dado trouxe opinião.',
    'A sorte passou por aqui. Não deixou recado.',
    'Lance com confiança; o resultado não precisa combinar.',
    'Os astros alinharam-se. Para rir da sua jogada.',
    'Uma boa história começa depois de uma péssima rolagem.',
    'O destino abriu a porta. Era uma armadilha.',
    'Se der errado, chame de desenvolvimento de personagem.',
    'O dado ouviu suas preces. Preferiu o silêncio.',
    'Até a matemática tem dias de mau humor.',
    'Hoje o universo está fazendo testes com você.',
    'Seu plano era bom. Vamos ver o que o dado pensa.',
    'Há esperança. Pequena, mas não custa olhar.',
    'Que a próxima surpresa venha sem dentes.',
    'O acaso tem um senso de humor questionável.',
    'Não encare o dado. Ele sabe o que fez.',
    'A profecia foi clara: talvez.',
    'A mesa está pronta. A dignidade, veremos.',
    'É só uma rolagem. Frase famosa antes do desastre.',
    'O destino está de plantão, mas sem compromisso.',
    'Se o resultado for ruim, culpe a gravidade.',
    'A coragem é sua. A responsabilidade é do dado.',
    'A lua testemunha. Ela não vai depor.',
    'O herói tremeu. O dado, nem um pouco.',
    'Você pode confiar no grupo. No d20, ainda não.',
    'O destino gosta de suspense. Você, aparentemente, também.',
    'Não é fracasso; é uma reviravolta com péssimo timing.',
    'Respire. O resultado já tem seus próprios problemas.',
    'Que os críticos sejam generosos. Não serão.',
    'Boa sorte. Ela está ocupada no momento.',
    'O dado está pronto para revelar sua próxima consequência.',
  ] as const;
  private previousIronicMessageIndex = -1;
  restingMessage = this.nextIronicMessage();
  rollingMessage = '';
  sides: DieSides = 20; count = 1; modifier = 0; countInput: number | null = 1; modifierInput: number | null = 0; mode: RollMode = 'normal'; context: RollContext = 'free'; target: number | null = null;
  expression = '1d20'; parsed: ParsedDiceExpression | null = parseDiceExpression(this.expression); lastRoll: DiceRollResult | null = null; lastRollUsed3d = false; errorMessage = ''; resultSequence = 0; rolling = false; selectedHistory: DiceHistoryEntry | null = null;
  private pendingRollMode: RollMode | null = null;
  private rollTimer: ReturnType<typeof setTimeout> | null = null;
  private physicsTimeout: ReturnType<typeof setTimeout> | null = null;
  private rollSequence = 0;
  constructor(private readonly diceHistory: DiceHistoryService, private readonly changeDetector: ChangeDetectorRef) {}
  get history(): DiceHistoryEntry[] { return this.diceHistory.history; }
  get canRoll(): boolean { return this.parsed !== null && !this.rolling && (this.context === 'free' || (this.target !== null && Number.isInteger(Number(this.target)))); }
  get normalizedExpression(): string { return this.parsed ? normalizeDiceExpression(this.parsed) : ''; }
  get resultMode(): RollMode { return this.lastRoll?.mode ?? this.pendingRollMode ?? this.mode; }
  get rollIntensity(): number {
    if (this.rolling) return .78;
    const result = this.lastRoll;
    if (!result) return .32;
    if (result.naturalResult === 20) return 1;
    if (result.naturalResult === 1) return .2;
    const minimum = result.count + result.modifier;
    const maximum = result.count * result.sides + result.modifier;
    const strength = (result.total - minimum) / Math.max(1, maximum - minimum);
    return Math.max(.2, Math.min(.88, .2 + strength * .68));
  }
  get countDescription(): string { return this.mode === 'normal' ? `Você vai rolar ${this.count} ${this.count === 1 ? 'dado' : 'dados'} de ${this.sides} faces.` : `Você vai rolar dois conjuntos de ${this.count} dados de ${this.sides} faces e comparar as somas.`; }
  get modifierDescription(): string { return this.modifier === 0 ? 'Nenhum bônus ou penalidade.' : `${this.mode === 'normal' ? '' : 'Após escolher o conjunto, '}${this.modifier > 0 ? `adiciona ${this.modifier}` : `subtrai ${Math.abs(this.modifier)}`} ao resultado.`; }
  get preview(): string { return this.context === 'free' ? `${this.mode === 'normal' ? `rolar ${this.count}d${this.sides}` : `rolar dois conjuntos de ${this.count}d${this.sides} e escolher a ${this.mode === 'advantage' ? 'maior' : 'menor'} soma`}${this.modifier > 0 ? ` e adicionar ${this.modifier}` : this.modifier < 0 ? ` e subtrair ${Math.abs(this.modifier)}` : ''}.` : `D20 contra ${this.context === 'attack' ? 'CA' : 'CD'} informada.`; }
  selectSides(sides: DieSides): void { this.sides = sides; this.updateFromControls(); }
  setContext(value: RollContext): void { this.context = value; if (value !== 'free') { this.sides = 20; this.mode = 'normal'; this.updateFromControls(); } }
  setMode(mode: RollMode): void { this.mode = mode; }
  adjustCount(delta: number): void { this.countChanged(Math.max(1, Math.min(this.maxDice, this.count + delta))); }
  countChanged(value: number | null): void { this.countInput = value; if (value === null || !Number.isInteger(value)) { this.parsed = null; return; } this.count = Math.max(1, Math.min(this.maxDice, value)); this.countInput = this.count; this.updateFromControls(); }
  adjustModifier(delta: number): void { this.modifierChanged(Math.max(-this.maxModifier, Math.min(this.maxModifier, this.modifier + delta))); }
  modifierChanged(value: number | null): void { this.modifierInput = value; if (value === null || !Number.isInteger(value) || Math.abs(value) > this.maxModifier) { this.parsed = null; return; } this.modifier = value; this.updateFromControls(); }
  expressionChanged(value: string): void { this.expression = value; try { const p = parseDiceExpression(value); this.parsed = p; this.count = p.count; this.countInput = p.count; this.sides = p.sides; this.modifier = p.modifier; this.modifierInput = p.modifier; } catch { this.parsed = null; } }
  roll(): void { this.performRoll(); }
  private performRoll(): void {
    if (!this.canRoll || !this.parsed) return;
    const expression = this.expression;
    const mode = this.context === 'free' ? this.mode : 'normal';
    const context = this.context;
    const target = context === 'free' ? null : Number(this.target);
    const parsed = this.parsed;
    const motionAllowed = !(typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.playDiceSound();
    if (motionAllowed && this.arcaneTable && parsed.count * (mode === 'normal' ? 1 : 2) <= this.visualDieLimit) {
      const sequence = ++this.rollSequence;
      this.pendingRollMode = mode;
      this.rollingMessage = this.nextIronicMessage();
      this.rolling = true; this.lastRoll = null; this.lastRollUsed3d = false; this.errorMessage = '';
      this.physicsTimeout = setTimeout(() => {
        if (sequence !== this.rollSequence) return;
        this.rollSequence++;
        this.arcaneTable?.clear();
        this.errorMessage = 'A rolagem 3D demorou demais; o resultado foi calculado sem a mesa 3D.';
        this.completeRoll(rollDiceExpression(expression, mode), context, target, false);
      }, 10_000);
      void this.arcaneTable.roll(parsed.sides, parsed.count * (mode === 'normal' ? 1 : 2)).then((faces) => {
        if (sequence !== this.rollSequence) return;
        if (this.physicsTimeout) clearTimeout(this.physicsTimeout);
        this.completeRoll(resolveDiceRollFromFaces(expression, mode, faces), context, target, true);
      }).catch(() => {
        if (sequence !== this.rollSequence) return;
        if (this.physicsTimeout) clearTimeout(this.physicsTimeout);
        this.arcaneTable?.clear();
        this.errorMessage = 'Mesa 3D indisponível; o resultado foi calculado sem a animação 3D.';
        this.completeRoll(rollDiceExpression(expression, mode), context, target, false);
      });
      return;
    }
    this.rollSequence++;
    if (this.physicsTimeout) clearTimeout(this.physicsTimeout);
    this.arcaneTable?.clear();
    try {
      this.completeRoll(rollDiceExpression(expression, mode), context, target, false);
      this.errorMessage = '';
    } catch (error) { this.errorMessage = error instanceof DiceRollError ? error.message : 'Não foi possível realizar a rolagem.'; }
  }
  private completeRoll(result: DiceRollResult, context: RollContext, target: number | null, used3d: boolean): void {
    this.lastRoll = result; this.pendingRollMode = null; this.lastRollUsed3d = used3d; this.diceHistory.add(result, context, target); this.selectedHistory = null; this.resultSequence++; this.rolling = false;
    if (this.rollTimer) { clearTimeout(this.rollTimer); this.rollTimer = null; }
    if (this.physicsTimeout) { clearTimeout(this.physicsTimeout); this.physicsTimeout = null; }
    this.changeDetector.detectChanges();
  }
  ngOnDestroy(): void { this.rollSequence++; if (this.rollTimer) clearTimeout(this.rollTimer); if (this.physicsTimeout) clearTimeout(this.physicsTimeout); }
  private playDiceSound(): void { try { const audio = new AudioContext(); const buffer = audio.createBuffer(1, audio.sampleRate * .5, audio.sampleRate); const data = buffer.getChannelData(0); for (let i = 0; i < data.length; i++) { const t = i / audio.sampleRate; let envelope = 0; for (const hit of [0, .065, .13, .21, .3, .39]) { const elapsed = t - hit; if (elapsed >= 0) envelope += Math.exp(-elapsed * 65) * (1 - hit); } data[i] = (Math.random() * 2 - 1) * envelope * .28; } const source = audio.createBufferSource(); const filter = audio.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = 1300; filter.Q.value = .7; source.buffer = buffer; source.connect(filter); filter.connect(audio.destination); source.start(); source.onended = () => void audio.close(); } catch { /* audio indisponivel no navegador */ } }
  showHistory(entry: DiceHistoryEntry): void { this.rollSequence++; if (this.physicsTimeout) clearTimeout(this.physicsTimeout); this.arcaneTable?.clear(); this.lastRoll = entry.result; this.pendingRollMode = null; this.lastRollUsed3d = false; this.context = entry.context ?? 'free'; this.target = entry.target ?? null; this.selectedHistory = entry; this.resultSequence++; this.rolling = false; if (this.rollTimer) clearTimeout(this.rollTimer); }
  clearTable(): void { this.rollSequence++; if (this.physicsTimeout) clearTimeout(this.physicsTimeout); this.arcaneTable?.clear(); this.lastRoll = null; this.pendingRollMode = null; this.lastRollUsed3d = false; this.selectedHistory = null; this.rolling = false; this.rollingMessage = ''; this.restingMessage = this.nextIronicMessage(); this.changeDetector.detectChanges(); }
  clearHistory(): void { this.diceHistory.clear(); this.selectedHistory = null; }
  outcomeFor(result: DiceRollResult): string { if (this.context === 'free') return ''; if (this.context === 'attack' && result.naturalResult === 20) return 'Acerto crítico'; if (this.context === 'attack' && result.naturalResult === 1) return 'Erro automático'; const label = result.total >= Number(this.target) ? (this.context === 'attack' ? 'Acerto' : 'Sucesso') : (this.context === 'attack' ? 'Erro' : 'Falha'); return label; }
  get outcome(): string { return this.lastRoll ? this.outcomeFor(this.lastRoll) : ''; }
  discardedFaces(result: DiceRollResult): number[] { return result.rolls.filter((_, i) => !this.isKept(result, i)); }
  isKept(result: DiceRollResult, index: number): boolean { if (result.mode === 'normal') return true; const count = result.count; const a = result.rolls.slice(0, count).reduce(this.sum, 0); const b = result.rolls.slice(count).reduce(this.sum, 0); const first = result.mode === 'advantage' ? a >= b : a <= b; return first ? index < count : index >= count; }
  signed(value: number): string { return value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : '0'; }
  modeName(mode: RollMode): string { return mode === 'normal' ? 'Normal' : mode === 'advantage' ? 'Vantagem' : 'Desvantagem'; }
  sum(a: number, b: number): number { return a + b; }
  private nextIronicMessage(): string {
    const length = this.ironicMessages.length;
    let index = Math.floor(Math.random() * length);
    if (length > 1 && index === this.previousIronicMessageIndex) {
      index = (index + 1 + Math.floor(Math.random() * (length - 1))) % length;
    }
    this.previousIronicMessageIndex = index;
    return this.ironicMessages[index];
  }
  private updateFromControls(): void { this.expression = `${this.count}d${this.sides}${this.modifier > 0 ? `+${this.modifier}` : this.modifier < 0 ? this.modifier : ''}`; this.parsed = parseDiceExpression(this.expression); this.errorMessage = ''; }
}
