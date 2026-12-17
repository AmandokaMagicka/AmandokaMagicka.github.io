import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CatalogLocaleBundle } from '../../../engine/catalog/catalog-types';
import { localizedCatalogEntry, localizedCatalogField, localizedCatalogName } from '../../../engine/catalog/catalog-localization';
import { CharacterCatalogIndex, CharacterRecord, getCharacterHitDice } from '../../../engine/characters/character';
import { CharacterEquipmentSlot } from '../../../engine/characters/inventory-economy';
import { acquireCharacterItem, equipCharacterItem, formatCharacterCurrency, inventoryCatalogItems, purchaseCharacterItem,
  removeCharacterItem, transactCharacterCurrency, unequipCharacterItem } from '../../../engine/characters/inventory-economy';
import { getCharacterInventorySummary } from '../../../engine/characters/starting-equipment';
import { CharacterSheetCheck, CharacterSheetProjection, applyCharacterSheetDamage, applyCharacterSheetHealing,
  applyCharacterSheetTemporaryHitPoints, performCharacterSheetRest, projectCharacterSheet, resolveCharacterSheetCheck,
  removeCharacterSheetCondition, rollCharacterSheetAttack, rollCharacterSheetDamage, rollCharacterSheetInitiative, spendCharacterSheetResource,
  spendCharacterSheetSpellSlot } from '../../../engine/characters/character-sheet';
import { SpellSlotKind } from '../../../engine/characters/spell-slots';
import { RestResult, RestType } from '../../../engine/rules/rests';
import { SrdClassId, hitDieForClass } from '../../../engine/rules/hit-points-armor';
import { RollMode } from '../../../engine/dice/dice-engine';
import { getAdventureSpellAvailability } from '../../../engine/adventure/magic';
import { AbilityName } from '../../../engine/rules/abilities';
import { CheckResolution } from '../../../engine/rules/checks';
import { SkillName } from '../../../engine/rules/proficiencies';
import { DamageType, DAMAGE_TYPES, TemporaryHitPointChoice } from '../../../engine/rules/hit-points-armor';
import { MiniatureCatalog } from '../../../engine/characters/miniature-catalog';
import { CharacterMiniatureAppearance, createCharacterMiniatureAppearance } from '../../../engine/characters/miniature-appearance';
import { MiniatureEquippedItem, reconcileMiniatureEquipment } from '../../../engine/characters/miniature-equipment';
import { CharacterService } from '../../core/characters/character.service';
import { MiniatureCatalogService } from '../../core/characters/miniature-catalog.service';
import { CatalogDataService } from '../../core/services/catalog-data.service';
import { CHARACTER_FEATURE_LABELS, CharacterSheetOverviewComponent } from './character-sheet-overview';

@Component({
  selector: 'app-character-sheet-page',
  standalone: true,
  imports: [FormsModule, RouterLink, CharacterSheetOverviewComponent],
  template: `
    <main class="game-sheet" aria-labelledby="sheet-title">
      <a class="back-link" routerLink="/personagens">← Meus personagens</a>
      @if (loading) { <p class="sheet-message" role="status">Carregando ficha…</p> }
      @if (error) { <p class="sheet-message error" role="alert">{{ error }}</p> }
      @if (message) { <p class="sheet-message success" role="status">{{ message }}</p> }
      @if (character?.status === 'draft') {
        <section class="draft-sheet-notice" aria-labelledby="draft-sheet-title"><h1 id="draft-sheet-title">Rascunho de personagem</h1>
          <p>{{ character.name || 'Personagem sem nome' }} ainda não tem uma ficha de jogo. Complete as escolhas no criador para liberar as ações.</p>
          <a class="primary-action" [routerLink]="['/personagens/criar']" [queryParams]="{ draft: character.id }">Continuar edição</a>
        </section>
      }
      @if (character && projection) {
        @if (character.status === 'in-adventure') { <p class="sheet-message" role="status">Personagem vinculado a uma aventura. As alterações de sessão devem ser feitas no tabuleiro para manter o salvamento consistente.</p> }
        <app-character-sheet-overview [character]="character" [index]="index!" [locale]="locale" [miniatureCatalog]="miniatureCatalog"
          [sheetProjection]="projection"
          [interactive]="true" [actionsDisabled]="sheetActionsDisabled"
          (initiativeRoll)="rollInitiative()" (abilityTest)="rollAbility($event)" (savingThrow)="rollSavingThrow($event)"
          (skillTest)="rollSkill($event)" (attackRoll)="rollAttack($event)" (damageRoll)="rollDamage($event)" />
        <nav class="sheet-overview-links" aria-label="Ações do personagem">
          <a class="text-link" [routerLink]="['/personagens/criar']" [queryParams]="{ draft: character.id }">Editar personagem</a>
          <a class="text-link board-link" [routerLink]="['/personagens', character.id, 'tabuleiro']">Abrir tabuleiro de aventura</a>
        </nav>
        <div class="sheet-roll-options" aria-label="Opções de rolagem de ataques">
          <label for="attack-roll-mode">Vantagem ou desvantagem circunstancial</label><select id="attack-roll-mode" [(ngModel)]="attackRollMode">
            <option value="normal">Normal</option><option value="advantage">Vantagem</option><option value="disadvantage">Desvantagem</option>
          </select>
          <label for="sheet-dc">CD dos testes</label><input id="sheet-dc" type="number" min="1" max="1000000" step="1" [(ngModel)]="difficultyClassInput" />
          <label class="critical-damage-option"><input type="checkbox" [(ngModel)]="criticalDamage" /> Dano crítico</label>
          <small>As rolagens aqui não determinam acerto, alcance ou efeitos do alvo. Resolva ataques completos no tabuleiro.</small>
        </div>
        @if (lastCheck) { <p class="check-result" role="status">{{ checkSummary(lastCheck) }}</p> }
        @if (lastRollMessage) { <p class="check-result roll-result" role="status">{{ lastRollMessage }}</p> }

        <section class="panel vitals-panel" aria-labelledby="vitals-title">
          <div class="section-heading"><div><p class="eyebrow">ESTADO ATUAL</p><h2 id="vitals-title">Vitalidade</h2></div>
            <strong class="hp-total" [attr.data-zero]="projection.hitPoints.current === 0">
              {{ projection.hitPoints.current }} <span>/ {{ projection.hitPoints.maximum }} PV</span>
            </strong>
          </div>
          <div class="hp-track" role="meter" [attr.aria-valuenow]="projection.hitPoints.current" aria-valuemin="0"
            [attr.aria-valuemax]="projection.hitPoints.maximum" aria-label="Pontos de vida atuais">
            <span [style.width.%]="hpPercentage()"></span>
          </div>
          <div class="hp-details">
            <span>PV temporários <b>{{ projection.hitPoints.temporary }}</b></span>
            <span>Dados de Vida @for (pool of projection.hitDice; track pool.hitDie) { <b>d{{ pool.hitDie }}: {{ pool.available }}/{{ pool.total }}</b> }</span>
            @if (projection.hitPoints.dead) { <span class="dead-state">Morto</span> }
          </div>
          <div class="action-controls">
            <label for="sheet-damage">Dano</label><input id="sheet-damage" type="number" min="0" step="1" [(ngModel)]="damageAmount" />
            <label for="sheet-damage-type">Tipo de dano</label><select id="sheet-damage-type" [(ngModel)]="damageType">
              @for (type of damageTypes; track type) { <option [value]="type">{{ damageTypeLabel(type) }}</option> }
            </select>
            <button type="button" class="danger-action" (click)="applyDamage()" [disabled]="sheetActionsDisabled">Aplicar dano</button>
            <label for="sheet-healing">Cura</label><input id="sheet-healing" type="number" min="0" step="1" [(ngModel)]="healingAmount" />
            <button type="button" class="secondary-action" (click)="applyHealing()" [disabled]="sheetActionsDisabled">Curar PV</button>
          </div>
          <div class="action-controls temp-controls">
            <label for="sheet-temporary">Novos PV temporários</label><input id="sheet-temporary" type="number" min="0" step="1" [(ngModel)]="temporaryHitPointsAmount" />
            <button type="button" class="secondary-action" (click)="applyTemporaryHitPoints('take-new')" [disabled]="sheetActionsDisabled">Receber novos</button>
            <button type="button" class="quiet-action" (click)="applyTemporaryHitPoints('keep-current')" [disabled]="sheetActionsDisabled">Manter os atuais</button>
          </div>
        </section>

        <section class="panel rest-panel" aria-labelledby="rest-title">
          <div class="section-heading"><div><p class="eyebrow">TEMPO DO PERSONAGEM</p><h2 id="rest-title">Descansos</h2></div>
            <span>Tempo registrado: {{ character.restProgress?.elapsedMinutes ?? 0 }} min</span></div>
          <p class="rest-guidance">O relógio é medido em minutos de jogo. Registre o tempo transcorrido antes do descanso; a ficha aplica apenas os benefícios previstos pelos motores de descanso.</p>
          <div class="rest-controls">
            <label for="rest-wait-minutes">Tempo de jogo antes do descanso (minutos)</label>
            <input id="rest-wait-minutes" type="number" min="0" max="1000000" step="1" [(ngModel)]="restMinutesBefore" [disabled]="sheetActionsDisabled" />
            @for (pool of restPools(); track pool.classId) {
              <label [for]="'rest-hit-dice-' + pool.classId">Dados de Vida de {{ pool.name }} (d{{ pool.die }}) · {{ pool.available }} disponíveis</label>
              <select [id]="'rest-hit-dice-' + pool.classId" [(ngModel)]="hitDiceToSpend[pool.classId]" [disabled]="sheetActionsDisabled">
                @for (count of countOptions(pool.available); track count) { <option [ngValue]="count">Gastar {{ count }}</option> }
              </select>
            }
            <button type="button" class="secondary-action" (click)="rest('short')" [disabled]="sheetActionsDisabled">Descanso curto · 1 hora</button>
            <button type="button" class="secondary-action" (click)="rest('long')" [disabled]="sheetActionsDisabled">Descanso longo · 8 horas</button>
          </div>
          @if (lastRestResult; as restResult) { <p class="rest-result" role="status">{{ restSummary(restResult) }}</p> }
        </section>

        <div class="sheet-columns">
          <section class="panel" aria-labelledby="conditions-title"><div class="section-heading"><div><p class="eyebrow">EFEITOS ATIVOS</p><h2 id="conditions-title">Condições</h2></div></div>
            @if (projection.conditions.length) { <ul class="detail-list condition-list">@for (condition of projection.conditions; track condition.id) {
              <li><b>{{ condition.label }}</b>@if (condition.derived) { <span class="tag">derivada</span> }
                @for (application of condition.applications; track application.id) { <small>{{ application.source }} · {{ application.duration }}</small>
                  <button type="button" class="text-action" (click)="removeCondition(application.id)" [disabled]="sheetActionsDisabled">Remover efeito</button> }
                @if (condition.unavailableEffects.length) { <small>Efeitos ainda indisponíveis: {{ condition.unavailableEffects.join(', ') }}.</small> }
              </li>
            }</ul> } @else { <p class="empty-state">Nenhuma condição ativa.</p> }
          </section>
          <section class="panel" aria-labelledby="resources-title"><div class="section-heading"><div><p class="eyebrow">USOS PERSISTIDOS</p><h2 id="resources-title">Recursos</h2></div></div>
            @if (projection.resources.length) { <ul class="resource-list">@for (resource of projection.resources; track resource.id) {
              <li><div><b>{{ resource.name }}</b><small>{{ resource.source }}</small></div><strong>{{ resource.current }}/{{ resource.maximum }}</strong>
                @if (resource.isSpellSlot) { <button type="button" class="quiet-action" (click)="spendSpellSlot(resource.id)" [disabled]="sheetActionsDisabled || resource.current < 1">Gastar espaço</button> }
                @else { <button type="button" class="quiet-action" (click)="spendResource(resource.id)" [disabled]="sheetActionsDisabled || resource.current < 1">Gastar 1</button> }
              </li>
            }</ul> } @else { <p class="empty-state">Este personagem não possui recursos limitados registrados.</p> }
            @if (secondWindStatus(); as secondWind) { <ul class="resource-list"><li><div><b>Second Wind · aventura</b><small>Recupera 1 uso no descanso curto e todos no longo.</small></div><strong>{{ secondWind.current }}/{{ secondWind.maximum }}</strong></li></ul> }
          </section>
        </div>

        @if (projection.classFeatures.length) {
          <section class="panel" aria-labelledby="class-features-title"><div class="section-heading"><div><p class="eyebrow">NÍVEIS 1–2</p><h2 id="class-features-title">Características de classe</h2></div></div>
            <ul class="detail-list">@for (feature of projection.classFeatures; track feature.classId + ':' + feature.feature) {
              <li><b>{{ featureLabel(feature.feature) }}</b><span>{{ feature.status === 'supported' ? 'Executável' : feature.status === 'partial' ? 'Parcial' : 'Indisponível' }}</span><small>{{ feature.reason }}</small>
                @if (featureDescription(feature.classId, feature.feature); as description) { <details class="catalog-description"><summary>Consultar descrição</summary><p>{{ description }}</p></details> }
              </li>
            }</ul>
          </section>
        }

        <div class="sheet-columns">
          <section class="panel" aria-labelledby="equipment-title"><div class="section-heading"><div><p class="eyebrow">INVENTÁRIO E ECONOMIA</p><h2 id="equipment-title">Equipado e carregado</h2></div></div>
            <p class="equipment-note">CA {{ projection.armorClass.total }} · {{ projection.armorClass.formula }}@if (projection.armorClass.armorTrainingImpediment) { · sem treinamento com esta armadura }@if (projection.armorClass.stealthDisadvantage) { · desvantagem em Furtividade }</p>
            <p class="equipment-note">Moedas: <strong>{{ currencySummary() }}</strong> · Peso {{ inventorySummary()?.totalWeight }} lb@if (inventorySummary()?.carryingCapacity !== null) { / {{ inventorySummary()?.carryingCapacity }} lb de capacidade }</p>
            @if (character.inventory.length) { <ul class="inventory-list">@for (item of inventorySummary()?.items ?? []; track $index; let row = $index) {
              <li class="inventory-row"><div class="inventory-description"><b>{{ item.name }} × {{ item.quantity }}</b><small>{{ item.totalWeight }} lb@if (item.equippedSlots.length) { · Equipado: {{ item.equippedSlots.join(', ') }} }@if (item.properties.length) { · {{ item.properties.join(', ') }} }</small></div>
                <details class="item-actions"><summary>Gerenciar item</summary><div class="inventory-actions"><label [for]="'inventory-slot-' + row">Equipar</label>
                  <select [id]="'inventory-slot-' + row" #slotChoice><option value="">Escolher espaço</option>@for (slot of compatibleSlots(item.item.category); track slot) { <option [value]="slot">{{ slotLabel(slot) }}</option> }</select>
                  <button type="button" class="quiet-action" (click)="equipItem(row, slotChoice.value)" [disabled]="sheetActionsDisabled">Equipar</button>
                  @if (item.equippedSlots.length) { <button type="button" class="quiet-action" (click)="unequipItem(item.equippedSlots[0])" [disabled]="sheetActionsDisabled">Desequipar</button> }
                  <label class="remove-label" [for]="'remove-quantity-' + row">Remover/consumir</label><input [id]="'remove-quantity-' + row" #removeQuantity type="number" min="1" [max]="item.quantity" value="1" />
                  <button type="button" class="danger-action" (click)="removeItem(row, removeQuantity.valueAsNumber)" [disabled]="sheetActionsDisabled">Consumir quantidade</button>
                </div></details>
              </li>
            }</ul> } @else { <p class="empty-state">Nenhum item registrado.</p> }
            <div class="inventory-controls" aria-label="Aquisição de itens">
              <label for="catalog-item">Item do catálogo</label><select id="catalog-item" [(ngModel)]="selectedItemId"><option value="">Selecione um item</option>@for (item of catalogItems; track item.item.category + ':' + item.item.id) { <option [value]="item.item.category + ':' + item.item.id">{{ item.name }} — {{ item.priceCopper }} CP</option> }</select>
              <label for="acquire-quantity">Quantidade</label><input id="acquire-quantity" type="number" min="1" max="1000000" step="1" [(ngModel)]="itemQuantity" />
              <button type="button" class="secondary-action" (click)="buyItem()" [disabled]="sheetActionsDisabled || !selectedItemId">Comprar</button>
              <button type="button" class="quiet-action" (click)="recordLoot()" [disabled]="sheetActionsDisabled || !selectedItemId">Registrar achado</button>
            </div>
            <div class="inventory-controls" aria-label="Transações de moedas">
              <label for="coin-amount">Valor em moedas de cobre</label><input id="coin-amount" type="number" min="1" step="1" [(ngModel)]="coinAmount" />
              <button type="button" class="secondary-action" (click)="changeCoins(1)" [disabled]="sheetActionsDisabled">Receber moedas</button>
              <button type="button" class="danger-action" (click)="changeCoins(-1)" [disabled]="sheetActionsDisabled">Gastar moedas</button>
            </div>
          </section>
          <section class="panel" aria-labelledby="spells-title"><div class="section-heading"><div><p class="eyebrow">CATÁLOGO SELECIONADO</p><h2 id="spells-title">Magias</h2></div></div>
            @if (projection.spellcasting.length) { <ul class="spellcasting-list">@for (casting of projection.spellcasting; track casting.source) {
              <li><b>{{ casting.source }}</b><span>{{ abilityLabel(casting.ability) }} {{ signed(casting.abilityModifier) }} · CD {{ casting.saveDC }} · ataque {{ signed(casting.attackBonus) }}</span></li>
            }</ul> }
            @if (projection.spells.length) { <details class="selected-spells"><summary>Ver magias selecionadas ({{ projection.spells.length }})</summary><ul class="detail-list spell-details">@for (spell of projection.spells; track $index) {
              <li><b>{{ spell.name }}</b><small>{{ spell.kind }} · {{ spell.source }}@if (spell.ability) { · {{ abilityLabel(spell.ability) }} }</small>
                @if (spell.freeCasting) { <small>Uso gratuito {{ spell.freeCasting.current }}/{{ spell.freeCasting.maximum }}</small> }
                <small>{{ adventureSpellStatus(spell.id) }}</small>
                @if (spellDescription(spell.id); as description) { <details class="catalog-description"><summary>Consultar descrição</summary><p>{{ description }}</p>
                  @if (spellHigherLevelDescription(spell.id); as higherLevel) { <p><b>Em círculos superiores:</b> {{ higherLevel }}</p> }
                </details> }
              </li>
            }</ul></details> } @else { <p class="empty-state">Nenhuma magia selecionada.</p> }
          </section>
        </div>

      }
    </main>
  `,
  styleUrl: './character-sheet-page.css',
})
export class CharacterSheetPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly characters = inject(CharacterService);
  private readonly catalogData = inject(CatalogDataService);
  private readonly miniatureCatalogs = inject(MiniatureCatalogService);
  private readonly changeDetector = inject(ChangeDetectorRef);

  character?: CharacterRecord;
  projection?: CharacterSheetProjection;
  index?: CharacterCatalogIndex;
  locale?: CatalogLocaleBundle;
  miniatureCatalog?: MiniatureCatalog;
  loading = true;
  busy = false;
  error = '';
  message = '';
  lastRollMessage = '';
  lastCheck?: CheckResolution;
  lastRestResult?: RestResult;
  difficultyClassInput = '15';
  attackRollMode: RollMode = 'normal';
  criticalDamage = false;
  restMinutesBefore = 0;
  hitDiceToSpend: Partial<Record<SrdClassId, number>> = {};
  damageAmount = 1;
  damageType: DamageType = 'bludgeoning';
  readonly damageTypes = DAMAGE_TYPES;
  healingAmount = 1;
  temporaryHitPointsAmount = 1;
  catalogItems: ReturnType<typeof inventoryCatalogItems> = [];
  selectedItemId = '';
  itemQuantity = 1;
  coinAmount = 1;

  get sheetActionsDisabled(): boolean { return this.busy || this.character?.status === 'in-adventure'; }

  restPools(): Array<{ classId: SrdClassId; name: string; die: number; available: number }> {
    if (!this.character?.hitPoints) return [];
    return this.character.hitPoints.hitDiceAllocations.map((allocation) => {
      const record = this.index?.catalogs.get('classes')?.records.find((item) => item.id === `classes.${allocation.classId}`);
      return { classId: allocation.classId, name: record ? localizedCatalogName(record, this.locale) : allocation.classId,
        die: hitDieForClass(allocation.classId), available: Math.max(0, allocation.levels - allocation.used) };
    });
  }
  countOptions(maximum: number): number[] { return Array.from({ length: maximum + 1 }, (_, index) => index); }

  async ngOnInit(): Promise<void> { await this.load(this.route.snapshot.paramMap.get('id') ?? ''); }

  adventureSpellStatus(spellId: string): string {
    if (!this.character || !this.index) return 'Status de execução indisponível.';
    const status = getAdventureSpellAvailability(this.character, this.index.catalogs.get('spells')?.records ?? [])
      .find((entry) => entry.id === spellId);
    if (!status) return 'Não selecionada para execução na aventura.';
    return status.available ? `Executável na aventura · ${status.effect} · alcance ${status.rangeFeet} pés${status.concentration ? ` · concentração · ${status.duration}` : ''}`
      : `Indisponível na aventura: ${status.reason}`;
  }

  secondWindStatus(): { current: number; maximum: number } | null {
    if (!this.character) return null;
    const fighterLevel = this.character.classProgression.find((entry) => entry.classId === 'classes.fighter')?.levels ?? 0;
    if (!fighterLevel) return null;
    const maximum = fighterLevel >= 10 ? 4 : fighterLevel >= 4 ? 3 : 2;
    const resource = this.character.resources.find((entry) => entry.id === 'class-resource:classes.fighter:second-wind');
    return { current: resource?.current ?? maximum, maximum: resource?.maximum ?? maximum };
  }

  async load(id: string): Promise<void> {
    this.loading = true; this.error = ''; this.message = '';
    try {
      const [character, bundle, miniatureCatalog] = await Promise.all([
        this.characters.getById(id), this.catalogData.loadBundle(), this.miniatureCatalogs.load().catch(() => undefined),
      ]);
      if (!character) throw new Error('Esta ficha não está disponível nesta conta.');
      this.character = character;
      if (character.status === 'draft') return;
      this.index = { manifest: bundle.manifest, catalogs: bundle.catalogs };
      this.locale = bundle.locale;
      this.catalogItems = inventoryCatalogItems(this.index);
      this.miniatureCatalog = miniatureCatalog;
      this.refreshProjection();
    } catch (error) { this.error = errorMessage(error); }
    finally { this.loading = false; this.changeDetector.detectChanges(); }
  }

  async applyDamage(): Promise<void> {
    if (!this.character) return;
    try {
      const { character, result } = applyCharacterSheetDamage(this.character, this.validAmount(this.damageAmount, 'Dano'), this.damageType);
      const mitigation = result.damageAfterMitigation < result.requestedDamage
        ? ` ${result.damageType === 'poison' ? 'Imunidade' : 'Resistência'} reduziu o dano de ${result.requestedDamage} para ${result.damageAfterMitigation}.` : '';
      const conditionSources = result.conditionSources.map((source) => source.name).join(', ');
      await this.persist(character, { hitPoints: character.hitPoints },
        `Dano ${this.damageTypeLabel(result.damageType)}: ${result.appliedToHitPoints} PV e ${result.absorbedByTemporary} PV temporários.${mitigation}`,
        `${conditionSources ? `Efeito de condição: ${conditionSources}. ` : ''}${result.instantDeath ? 'Dano massivo: o motor marcou morte instantânea.' : ''}`);
    } catch (error) { this.error = errorMessage(error); }
  }

  damageTypeLabel(type: DamageType): string {
    return ({ acid: 'ácido', bludgeoning: 'contundente', cold: 'frio', fire: 'fogo', force: 'energia', lightning: 'elétrico',
      necrotic: 'necrótico', piercing: 'perfurante', poison: 'veneno', psychic: 'psíquico', radiant: 'radiante', slashing: 'cortante', thunder: 'trovejante' } as const)[type];
  }

  async applyHealing(): Promise<void> {
    if (!this.character) return;
    try {
      const { character, result } = applyCharacterSheetHealing(this.character, this.validAmount(this.healingAmount, 'Cura'));
      await this.persist(character, { hitPoints: character.hitPoints }, `Cura aplicada: ${result.restored} PV recuperados.`);
    } catch (error) { this.error = errorMessage(error); }
  }

  async applyTemporaryHitPoints(choice: TemporaryHitPointChoice): Promise<void> {
    if (!this.character) return;
    try {
      const character = applyCharacterSheetTemporaryHitPoints(this.character, this.validAmount(this.temporaryHitPointsAmount, 'PV temporários'), choice);
      await this.persist(character, { hitPoints: character.hitPoints }, choice === 'take-new' ? 'PV temporários atualizados.' : 'Os PV temporários atuais foram mantidos.');
    } catch (error) { this.error = errorMessage(error); }
  }

  async spendResource(resourceId: string): Promise<void> {
    if (!this.character) return;
    try {
      const character = spendCharacterSheetResource(this.character, resourceId);
      await this.persist(character, { resources: character.resources }, 'Um uso do recurso foi gasto.');
    } catch (error) { this.error = errorMessage(error); }
  }

  async removeCondition(applicationId: string): Promise<void> {
    if (!this.character) return;
    const character = removeCharacterSheetCondition(this.character, applicationId);
    await this.persist(character, { conditions: character.conditions }, 'Efeito removido.');
  }

  async rest(type: RestType): Promise<void> {
    if (!this.character) return;
    try {
      const minutesBefore = this.validAmount(this.restMinutesBefore, 'Tempo de jogo');
      const hitDiceToSpend = type === 'short' ? this.restPools().flatMap((pool) =>
        Array.from({ length: this.hitDiceToSpend[pool.classId] ?? 0 }, () => pool.classId)) : [];
      const { character, result } = performCharacterSheetRest(this.character, type, newOperationId(`rest-${type}`), { minutesBefore, hitDiceToSpend });
      this.lastRestResult = result;
      await this.persist(character, { hitPoints: character.hitPoints, abilities: character.abilities, conditions: character.conditions,
        resources: character.resources, spellSelections: character.spellSelections, restProgress: character.restProgress }, this.restSummary(result));
      this.restMinutesBefore = 0;
      this.hitDiceToSpend = {};
    } catch (error) { this.error = errorMessage(error); }
  }

  async spendSpellSlot(resourceId: string): Promise<void> {
    if (!this.character) return;
    const parts = resourceId.split(':');
    const kind = parts[1];
    const circle = Number(parts[2]);
    if (!['standard', 'pact'].includes(kind) || !Number.isInteger(circle)) { this.error = 'Espaço de magia inválido.'; return; }
    try {
      const character = spendCharacterSheetSpellSlot(this.character, circle, kind as SpellSlotKind);
      await this.persist(character, { resources: character.resources }, `Espaço de ${circle}º círculo gasto.`);
    } catch (error) { this.error = errorMessage(error); }
  }

  async buyItem(): Promise<void> {
    await this.acquireItem(true);
  }

  async recordLoot(): Promise<void> {
    await this.acquireItem(false);
  }

  async removeItem(rowIndex: number, quantity: number): Promise<void> {
    if (!this.character) return;
    try {
      const character = removeCharacterItem(this.character, rowIndex, quantity);
      await this.persist(character, { inventory: character.inventory, equipment: character.equipment }, 'Item removido ou consumido.');
    } catch (error) { this.error = errorMessage(error); }
  }

  async equipItem(rowIndex: number, slot: string): Promise<void> {
    if (!this.character || !this.index) return;
    if (!isEquipmentSlot(slot)) { this.error = 'Escolha um espaço de equipamento válido.'; return; }
    try {
      const character = equipCharacterItem(this.character, this.index, rowIndex, slot);
      await this.persist(character, { inventory: character.inventory, equipment: character.equipment }, `${this.slotLabel(slot)} atualizado.`,
        'CA, carga e efeitos de equipamento foram recalculados.');
    } catch (error) { this.error = errorMessage(error); }
  }

  async unequipItem(slot: string): Promise<void> {
    if (!this.character || !isEquipmentSlot(slot)) return;
    const character = unequipCharacterItem(this.character, slot);
    await this.persist(character, { inventory: character.inventory, equipment: character.equipment }, `${this.slotLabel(slot)} removido.`);
  }

  async changeCoins(direction: 1 | -1): Promise<void> {
    if (!this.character) return;
    try {
      const amount = this.validAmount(this.coinAmount, 'Moedas');
      if (amount < 1) throw new Error('Informe pelo menos 1 moeda de cobre.');
      const character = transactCharacterCurrency(this.character, amount * direction, newOperationId('coins'));
      await this.persist(character, { currency: character.currency, currencyTransactions: character.currencyTransactions },
        direction > 0 ? 'Moedas recebidas.' : 'Moedas gastas.');
    } catch (error) { this.error = errorMessage(error); }
  }

  inventorySummary() { return this.character && this.index ? getCharacterInventorySummary(this.character, this.index) : undefined; }
  currencySummary(): string { return this.character ? formatCharacterCurrency(this.character.currency ?? { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }) : '0 CP'; }
  compatibleSlots(category: string): CharacterEquipmentSlot[] {
    return category === 'armor' ? ['armor'] : category === 'shields' ? ['shield']
      : category === 'weapons' ? ['mainHand', 'offHand'] : [];
  }
  slotLabel(slot: string): string { return ({ armor: 'Armadura', shield: 'Escudo', mainHand: 'Mão principal', offHand: 'Mão secundária' } as Record<string, string>)[slot] ?? slot; }

  rollAbility(ability: AbilityName): void { this.withCustomDC((difficultyClass) => this.roll({ type: 'ability', ability, difficultyClass })); }
  rollSavingThrow(ability: AbilityName): void { this.withCustomDC((difficultyClass) => this.roll({ type: 'saving-throw', ability, difficultyClass })); }
  rollSkill(skill: string): void { this.withCustomDC((difficultyClass) => this.roll({ type: 'skill', skill: skill as SkillName, difficultyClass })); }

  rollInitiative(): void {
    if (!this.character || !this.index) return;
    try {
      const result = rollCharacterSheetInitiative(this.character, this.index);
      this.lastRollMessage = `Iniciativa ${this.signed(result.total)} · d20 ${result.rolls.join(' / ')}${this.rollModeLabel(result.mode)}${result.sources.length ? ` · ${result.sources.join(', ')}` : ''}.`;
      this.error = '';
    } catch (error) { this.error = errorMessage(error); }
  }
  rollAttack(attackId: string): void {
    if (!this.character || !this.index) return;
    try {
      const result = rollCharacterSheetAttack(this.character, this.index, attackId, this.attackRollMode);
      const effects = [...result.staticDisadvantage, ...result.conditionSources];
      this.lastRollMessage = `Ataque ${result.attackName}: ${this.signed(result.total)} · d20 ${result.rolls.join(' / ')}${this.rollModeLabel(result.mode)} + bônus ${this.signed(result.modifier)}${effects.length ? ` · efeitos: ${effects.join(', ')}` : ''}. Acerto, alcance e efeitos do alvo não foram determinados.`;
      this.error = '';
    } catch (error) { this.error = errorMessage(error); }
  }
  rollDamage(attackId: string): void {
    if (!this.character || !this.index) return;
    try {
      const result = rollCharacterSheetDamage(this.character, this.index, attackId, this.criticalDamage);
      const parts = result.components.map((item) => `${item.expression} ${item.damageType}: ${item.rolls.join(' + ') || 'sem dados'} = ${item.total}`).join('; ');
      this.lastRollMessage = `Dano ${result.attackName}${result.critical ? ' crítico' : ''}: ${parts} · total ${result.total}. O dano não foi aplicado a um alvo.`;
      this.error = '';
    } catch (error) { this.error = errorMessage(error); }
  }

  savingThrow(ability: AbilityName) { return this.projection?.savingThrows.find((save) => save.id === ability); }
  abilityLabel(ability: AbilityName): string { return ({ strength: 'Força', dexterity: 'Destreza', constitution: 'Constituição', intelligence: 'Inteligência', wisdom: 'Sabedoria', charisma: 'Carisma' })[ability]; }
  signed(value: number): string { return value >= 0 ? `+${value}` : `${value}`; }
  rollModeLabel(mode: RollMode): string { return mode === 'normal' ? '' : ` · ${mode === 'advantage' ? 'vantagem' : 'desvantagem'}`; }
  featureLabel(feature: string): string { return CHARACTER_FEATURE_LABELS[feature] ?? feature; }
  spellDescription(spellId: string): string {
    const record = this.index?.catalogs.get('spells')?.records.find((item) => item.id === spellId);
    const description = record?.mechanics['desc'];
    return record && typeof description === 'string' ? localizedCatalogField(record, 'desc', description, this.locale) : '';
  }
  spellHigherLevelDescription(spellId: string): string {
    const record = this.index?.catalogs.get('spells')?.records.find((item) => item.id === spellId);
    const description = record?.mechanics['higher_level'];
    return record && typeof description === 'string' ? localizedCatalogField(record, 'higher_level', description, this.locale) : '';
  }
  featureDescription(classId: string, featureName: string): string {
    const record = this.index?.catalogs.get('classes')?.records.find((item) => item.id === classId);
    const features = record?.mechanics['features'];
    if (!record || !Array.isArray(features)) return '';
    const feature = features.find((item): item is Record<string, unknown> => !!item && typeof item === 'object'
      && !Array.isArray(item) && item['name'] === featureName);
    const description = feature?.['desc'];
    return feature && typeof description === 'string' && description !== '[Column data]'
      ? localizedCatalogEntry(record, feature, 'desc', description, this.locale) : '';
  }
  hpPercentage(): number { return this.projection?.hitPoints.maximum ? Math.max(0, Math.min(100, this.projection.hitPoints.current / this.projection.hitPoints.maximum * 100)) : 0; }
  classSummary(classes: Array<{ name: string; level: number }>): string { return classes.map((entry) => `${entry.name} ${entry.level}`).join(' / '); }
  checkSummary(result: CheckResolution): string {
    const natural = result.dice.naturalResult ? ` · natural ${result.dice.naturalResult}` : '';
    const mode = result.dice.mode === 'normal' ? '' : ` · ${result.dice.mode === 'advantage' ? 'vantagem' : 'desvantagem'}`;
    return `${result.total} contra CD ${result.difficultyClass.value}: ${result.success ? 'sucesso' : 'falha'} · d20 ${result.dice.rolls.join(' / ')}${mode}${natural}`;
  }
  restSummary(result: RestResult): string {
    const spentDice = result.spentHitDice.length ? `${result.spentHitDice.length} dado(s) de vida gasto(s)` : 'nenhum dado de vida gasto';
    const healed = result.benefits.filter((benefit) => benefit.kind === 'hit-points' && typeof benefit.amount === 'number')
      .reduce((sum, benefit) => sum + (benefit.amount as number), 0);
    const recoveredNames = result.recoveredResources.map((item) => result.stateAfter.resources.find((resource) => resource.id === item.resourceId)?.name ?? item.resourceId);
    const status = result.completed ? 'concluído' : 'interrompido';
    return `Descanso ${result.type === 'short' ? 'curto' : 'longo'} ${status}: ${spentDice}; ${healed} PV recuperados.${recoveredNames.length ? ` Recursos recuperados: ${recoveredNames.join(', ')}.` : ' Nenhum recurso recuperado.'}`;
  }

  miniatureAppearanceFor(character: CharacterRecord): CharacterMiniatureAppearance {
    const base = character.miniatureAppearance ?? createCharacterMiniatureAppearance();
    return this.miniatureCatalog ? reconcileMiniatureEquipment(base, this.miniatureCatalog, this.equippedItems(character), character.species?.id).appearance : base;
  }
  miniatureBodyTypeFor(character: CharacterRecord): string { return this.miniatureAppearanceFor(character).bodyTypeId ?? this.miniatureCatalog?.bodyTypes[0]?.id ?? 'humanoid-standard'; }
  hasMiniatureArtwork(character: CharacterRecord): boolean {
    if (!this.miniatureCatalog) return false;
    const appearance = this.miniatureAppearanceFor(character);
    return appearance.layers.some((layer) => layer.component === 'body' && this.miniatureCatalog?.categories.body.some((component) =>
      component.id === layer.asset.id && component.availability === 'available' && component.artworkStatus === 'available'));
  }

  private roll(action: CharacterSheetCheck): void {
    if (!this.character || !this.index) return;
    try { this.lastCheck = resolveCharacterSheetCheck(this.character, this.index, action); this.error = ''; }
    catch (error) { this.error = errorMessage(error); }
  }

  private customDC() {
    const value = Number(this.difficultyClassInput);
    if (!Number.isSafeInteger(value) || value < 1 || value > 1_000_000) throw new Error('Informe uma CD inteira entre 1 e 1.000.000.');
    return { kind: 'custom' as const, value };
  }

  private withCustomDC(action: (difficultyClass: ReturnType<CharacterSheetPage['customDC']>) => void): void {
    try { action(this.customDC()); }
    catch (error) { this.error = errorMessage(error); }
  }

  private async persist(updated: CharacterRecord, changes: Parameters<CharacterService['update']>[1], successMessage: string, extraMessage = ''): Promise<void> {
    if (this.character?.status === 'in-adventure') { this.error = 'Personagem vinculado a uma aventura. Faça esta alteração no tabuleiro.'; return; }
    this.busy = true; this.error = ''; this.message = '';
    try {
      const saved = await this.characters.update(updated.id, changes);
      this.character = saved;
      this.refreshProjection();
      this.message = [successMessage, extraMessage].filter(Boolean).join(' ');
    } catch (error) { this.error = errorMessage(error); }
    finally { this.busy = false; this.changeDetector.detectChanges(); }
  }

  private refreshProjection(): void {
    if (this.character && this.index) this.projection = projectCharacterSheet(this.character, this.index, this.locale);
  }
  private async acquireItem(purchase: boolean): Promise<void> {
    if (!this.character || !this.index) return;
    try {
      const selected = this.catalogItems.find((entry) => `${entry.item.category}:${entry.item.id}` === this.selectedItemId);
      if (!selected) throw new Error('Selecione um item válido do catálogo.');
      const quantity = this.validAmount(this.itemQuantity, 'Quantidade');
      if (quantity < 1) throw new Error('A quantidade mínima é 1.');
      const eventId = newOperationId(purchase ? 'purchase' : 'loot');
      const character = purchase
        ? purchaseCharacterItem(this.character, this.index, selected.item, quantity, eventId)
        : acquireCharacterItem(this.character, this.index, selected.item, quantity, eventId);
      const changes: Parameters<CharacterService['update']>[1] = { inventory: character.inventory, inventoryEventIds: character.inventoryEventIds };
      if (purchase) {
        changes.currency = character.currency;
        changes.currencyGrants = character.currencyGrants;
        changes.currencyTransactions = character.currencyTransactions;
      }
      await this.persist(character, changes, purchase ? 'Compra registrada.' : 'Achado adicionado ao inventário.');
    } catch (error) { this.error = errorMessage(error); }
  }
  private validAmount(value: number, name: string): number {
    if (!Number.isSafeInteger(value) || value < 0 || value > 1_000_000) throw new Error(`${name} deve ser um inteiro entre 0 e 1.000.000.`);
    return value;
  }
  private equippedItems(character: CharacterRecord): MiniatureEquippedItem[] {
    return (['armor', 'shield', 'mainHand', 'offHand'] as const).flatMap((slot) => {
      const item = character.equipment[slot]; return item ? [{ ...item, slot } as MiniatureEquippedItem] : [];
    });
  }
}

function isEquipmentSlot(value: string): value is CharacterEquipmentSlot { return ['armor', 'shield', 'mainHand', 'offHand'].includes(value); }
function newOperationId(kind: string): string { return `${kind}:${crypto.randomUUID()}`; }
function errorMessage(error: unknown): string { return error instanceof Error ? error.message : 'Não foi possível carregar ou atualizar esta ficha.'; }
