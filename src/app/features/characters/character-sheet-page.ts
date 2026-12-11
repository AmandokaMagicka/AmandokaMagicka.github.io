import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CatalogLocaleBundle } from '../../../engine/catalog/catalog-types';
import { CharacterCatalogIndex, CharacterRecord } from '../../../engine/characters/character';
import { CharacterEquipmentSlot } from '../../../engine/characters/inventory-economy';
import { acquireCharacterItem, equipCharacterItem, formatCharacterCurrency, inventoryCatalogItems, purchaseCharacterItem,
  removeCharacterItem, transactCharacterCurrency, unequipCharacterItem } from '../../../engine/characters/inventory-economy';
import { getCharacterInventorySummary } from '../../../engine/characters/starting-equipment';
import { CharacterSheetCheck, CharacterSheetProjection, applyCharacterSheetDamage, applyCharacterSheetHealing,
  applyCharacterSheetTemporaryHitPoints, projectCharacterSheet, resolveCharacterSheetCheck, spendCharacterSheetSpellSlot } from '../../../engine/characters/character-sheet';
import { SpellSlotKind } from '../../../engine/characters/spell-slots';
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
import { MiniatureCompositionComponent } from '../../shared/components/miniature-composition/miniature-composition';

@Component({
  selector: 'app-character-sheet-page',
  standalone: true,
  imports: [FormsModule, RouterLink, MiniatureCompositionComponent],
  template: `
    <main class="game-sheet" aria-labelledby="sheet-title">
      <a class="back-link" routerLink="/personagens">← Meus personagens</a>
      @if (loading) { <p class="sheet-message" role="status">Carregando ficha…</p> }
      @if (error) { <p class="sheet-message error" role="alert">{{ error }}</p> }
      @if (message) { <p class="sheet-message success" role="status">{{ message }}</p> }
      @if (character && projection) {
        <header class="sheet-hero">
          @if (miniatureCatalog) {
            <figure class="sheet-portrait" aria-label="Miniatura do personagem">
              <app-miniature-composition [appearance]="miniatureAppearanceFor(character)" [catalog]="miniatureCatalog"
                [speciesId]="character.species?.id ?? '__unknown_species__'" [bodyTypeId]="miniatureBodyTypeFor(character)"
                [label]="'Miniatura de ' + character.name" />
              @if (!hasMiniatureArtwork(character)) { <figcaption>Arte final da miniatura pendente.</figcaption> }
            </figure>
          }
          <div class="sheet-heading">
            <p class="eyebrow">FICHA DE JOGO</p>
            <h1 id="sheet-title">{{ projection.name }}</h1>
            <p>{{ projection.species }} · {{ classSummary(projection.classes) }} · {{ projection.background }}</p>
            <div class="hero-metrics" aria-label="Resumo do personagem">
              <span><b>Nível</b>{{ projection.level }}</span>
              <span><b>Bônus de proficiência</b>+{{ projection.proficiencyBonus }}</span>
              <span><b>Classe de Armadura</b>{{ projection.armorClass.total }}</span>
              <span><b>Percepção passiva</b>{{ projection.passivePerception }}</span>
            </div>
            <a class="text-link" [routerLink]="['/personagens/criar']" [queryParams]="{ draft: character.id }">Editar personagem</a>
            <a class="text-link board-link" [routerLink]="['/personagens', character.id, 'tabuleiro']">Abrir tabuleiro de aventura</a>
          </div>
        </header>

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
            <button type="button" class="danger-action" (click)="applyDamage()" [disabled]="busy">Aplicar dano</button>
            <label for="sheet-healing">Cura</label><input id="sheet-healing" type="number" min="0" step="1" [(ngModel)]="healingAmount" />
            <button type="button" class="secondary-action" (click)="applyHealing()" [disabled]="busy">Curar PV</button>
          </div>
          <div class="action-controls temp-controls">
            <label for="sheet-temporary">Novos PV temporários</label><input id="sheet-temporary" type="number" min="0" step="1" [(ngModel)]="temporaryHitPointsAmount" />
            <button type="button" class="secondary-action" (click)="applyTemporaryHitPoints('take-new')" [disabled]="busy">Receber novos</button>
            <button type="button" class="quiet-action" (click)="applyTemporaryHitPoints('keep-current')" [disabled]="busy">Manter os atuais</button>
          </div>
        </section>

        <section class="panel abilities-panel" aria-labelledby="abilities-title">
          <div class="section-heading"><div><p class="eyebrow">VALORES DERIVADOS</p><h2 id="abilities-title">Atributos e salvaguardas</h2></div></div>
          <label class="dc-control" for="sheet-dc">Classe de Dificuldade dos testes
            <input id="sheet-dc" type="number" min="1" max="1000000" step="1" [(ngModel)]="difficultyClassInput" />
          </label>
          <div class="ability-grid">
            @for (ability of projection.abilities; track ability.id) {
              <article class="ability-card"><h3>{{ ability.label }}</h3><strong>{{ ability.score }}</strong><span class="modifier">{{ signed(ability.modifier) }}</span>
                <button type="button" class="quiet-action" (click)="rollAbility(ability.id)" [disabled]="busy">Testar atributo</button>
                @if (savingThrow(ability.id); as save) { <button type="button" class="quiet-action" (click)="rollSavingThrow(ability.id)" [disabled]="busy">Salvaguarda {{ signed(save.modifier) }}</button> }
              </article>
            }
          </div>
          @if (lastCheck) { <p class="check-result" aria-live="polite">{{ checkSummary(lastCheck) }}</p> }
        </section>

        <section class="panel skills-panel" aria-labelledby="skills-title">
          <div class="section-heading"><div><p class="eyebrow">18 PERÍCIAS</p><h2 id="skills-title">Perícias</h2></div></div>
          <div class="skill-grid">
            @for (skill of projection.skills; track skill.id) {
              <article class="skill-row"><div><b>{{ skill.name }}</b><small>{{ abilityLabel(skill.ability) }}@if (skill.expertise) { · Especialização } @else if (skill.proficient) { · Proficiente }</small></div>
                <strong>{{ signed(skill.modifier) }}</strong>
                <button type="button" class="quiet-action" (click)="rollSkill(skill.id)" [disabled]="busy">Testar</button>
              </article>
            }
          </div>
        </section>

        <div class="sheet-columns">
          <section class="panel" aria-labelledby="conditions-title"><div class="section-heading"><div><p class="eyebrow">EFEITOS ATIVOS</p><h2 id="conditions-title">Condições</h2></div></div>
            @if (projection.conditions.length) { <ul class="detail-list condition-list">@for (condition of projection.conditions; track condition.id) {
              <li><b>{{ condition.label }}</b>@if (condition.derived) { <span class="tag">derivada</span> }
                @for (application of condition.applications; track $index) { <small>{{ application.source }} · {{ application.duration }}</small> }
                @if (condition.unavailableEffects.length) { <small>Efeitos ainda indisponíveis: {{ condition.unavailableEffects.join(', ') }}.</small> }
              </li>
            }</ul> } @else { <p class="empty-state">Nenhuma condição ativa.</p> }
          </section>
          <section class="panel" aria-labelledby="resources-title"><div class="section-heading"><div><p class="eyebrow">USOS PERSISTIDOS</p><h2 id="resources-title">Recursos</h2></div></div>
            @if (projection.resources.length) { <ul class="resource-list">@for (resource of projection.resources; track resource.id) {
              <li><div><b>{{ resource.name }}</b><small>{{ resource.source }}</small></div><strong>{{ resource.current }}/{{ resource.maximum }}</strong>
                @if (resource.isSpellSlot) { <button type="button" class="quiet-action" (click)="spendSpellSlot(resource.id)" [disabled]="busy || resource.current < 1">Gastar espaço</button> }
              </li>
            }</ul> } @else { <p class="empty-state">Este personagem não possui recursos limitados registrados.</p> }
            @if (secondWindStatus(); as secondWind) { <ul class="resource-list"><li><div><b>Second Wind · aventura</b><small>Recupera 1 uso no descanso curto e todos no longo.</small></div><strong>{{ secondWind.current }}/{{ secondWind.maximum }}</strong></li></ul> }
          </section>
        </div>

        @if (projection.classFeatures.length) {
          <section class="panel" aria-labelledby="class-features-title"><div class="section-heading"><div><p class="eyebrow">NÍVEIS 1–2</p><h2 id="class-features-title">Características de classe</h2></div></div>
            <ul class="detail-list">@for (feature of projection.classFeatures; track feature.classId + ':' + feature.feature) {
              <li><b>{{ feature.feature }}</b><span>{{ feature.status === 'supported' ? 'Executável' : feature.status === 'partial' ? 'Parcial' : 'Indisponível' }}</span><small>{{ feature.reason }}</small></li>
            }</ul>
          </section>
        }

        <div class="sheet-columns">
          <section class="panel" aria-labelledby="equipment-title"><div class="section-heading"><div><p class="eyebrow">INVENTÁRIO E ECONOMIA</p><h2 id="equipment-title">Equipado e carregado</h2></div></div>
            <p class="equipment-note">CA {{ projection.armorClass.total }} · {{ projection.armorClass.formula }}@if (projection.armorClass.armorTrainingImpediment) { · sem treinamento com esta armadura }@if (projection.armorClass.stealthDisadvantage) { · desvantagem em Furtividade }</p>
            <p class="equipment-note">Moedas: <strong>{{ currencySummary() }}</strong> · Peso {{ inventorySummary()?.totalWeight }} lb@if (inventorySummary()?.carryingCapacity !== null) { / {{ inventorySummary()?.carryingCapacity }} lb de capacidade }</p>
            @if (character.inventory.length) { <ul class="inventory-list">@for (item of inventorySummary()?.items ?? []; track $index; let row = $index) {
              <li class="inventory-row"><div class="inventory-description"><b>{{ item.name }} × {{ item.quantity }}</b><small>{{ item.totalWeight }} lb@if (item.equippedSlots.length) { · Equipado: {{ item.equippedSlots.join(', ') }} }@if (item.properties.length) { · {{ item.properties.join(', ') }} }</small></div>
                <div class="inventory-actions"><label [for]="'inventory-slot-' + row">Equipar</label>
                  <select [id]="'inventory-slot-' + row" #slotChoice><option value="">Escolher espaço</option>@for (slot of compatibleSlots(item.item.category); track slot) { <option [value]="slot">{{ slotLabel(slot) }}</option> }</select>
                  <button type="button" class="quiet-action" (click)="equipItem(row, slotChoice.value)" [disabled]="busy">Equipar</button>
                  @if (item.equippedSlots.length) { <button type="button" class="quiet-action" (click)="unequipItem(item.equippedSlots[0])" [disabled]="busy">Desequipar</button> }
                  <label class="remove-label" [for]="'remove-quantity-' + row">Remover/consumir</label><input [id]="'remove-quantity-' + row" #removeQuantity type="number" min="1" [max]="item.quantity" value="1" />
                  <button type="button" class="danger-action" (click)="removeItem(row, removeQuantity.valueAsNumber)" [disabled]="busy">Consumir quantidade</button>
                </div>
              </li>
            }</ul> } @else { <p class="empty-state">Nenhum item registrado.</p> }
            <div class="inventory-controls" aria-label="Aquisição de itens">
              <label for="catalog-item">Item do catálogo</label><select id="catalog-item" [(ngModel)]="selectedItemId"><option value="">Selecione um item</option>@for (item of catalogItems; track item.item.category + ':' + item.item.id) { <option [value]="item.item.category + ':' + item.item.id">{{ item.name }} — {{ item.priceCopper }} CP</option> }</select>
              <label for="acquire-quantity">Quantidade</label><input id="acquire-quantity" type="number" min="1" max="1000000" step="1" [(ngModel)]="itemQuantity" />
              <button type="button" class="secondary-action" (click)="buyItem()" [disabled]="busy || !selectedItemId">Comprar</button>
              <button type="button" class="quiet-action" (click)="recordLoot()" [disabled]="busy || !selectedItemId">Registrar achado</button>
            </div>
            <div class="inventory-controls" aria-label="Transações de moedas">
              <label for="coin-amount">Valor em moedas de cobre</label><input id="coin-amount" type="number" min="1" step="1" [(ngModel)]="coinAmount" />
              <button type="button" class="secondary-action" (click)="changeCoins(1)" [disabled]="busy">Receber moedas</button>
              <button type="button" class="danger-action" (click)="changeCoins(-1)" [disabled]="busy">Gastar moedas</button>
            </div>
          </section>
          <section class="panel" aria-labelledby="spells-title"><div class="section-heading"><div><p class="eyebrow">CATÁLOGO SELECIONADO</p><h2 id="spells-title">Magias</h2></div></div>
            @if (projection.spellcasting.length) { <ul class="spellcasting-list">@for (casting of projection.spellcasting; track casting.source) {
              <li><b>{{ casting.source }}</b><span>{{ abilityLabel(casting.ability) }} {{ signed(casting.abilityModifier) }} · CD {{ casting.saveDC }} · ataque {{ signed(casting.attackBonus) }}</span></li>
            }</ul> }
            @if (projection.spells.length) { <ul class="detail-list">@for (spell of projection.spells; track $index) {
              <li><b>{{ spell.name }}</b><small>{{ spell.kind }} · {{ spell.source }}@if (spell.ability) { · {{ abilityLabel(spell.ability) }} }</small>
                @if (spell.freeCasting) { <small>Uso gratuito {{ spell.freeCasting.current }}/{{ spell.freeCasting.maximum }}</small> }
                <small>{{ adventureSpellStatus(spell.id) }}</small>
              </li>
            }</ul> } @else { <p class="empty-state">Nenhuma magia selecionada.</p> }
          </section>
        </div>

        <section class="panel movement-panel" aria-label="Deslocamento e experiência">
          <span><b>Experiência</b>{{ projection.experience }} XP</span>
          @for (movement of projection.movement; track movement.label) { <span><b>{{ movement.label }}</b>{{ movement.feet }} pés</span> }
        </section>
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
  lastCheck?: CheckResolution;
  difficultyClassInput = '15';
  damageAmount = 1;
  damageType: DamageType = 'bludgeoning';
  readonly damageTypes = DAMAGE_TYPES;
  healingAmount = 1;
  temporaryHitPointsAmount = 1;
  catalogItems: ReturnType<typeof inventoryCatalogItems> = [];
  selectedItemId = '';
  itemQuantity = 1;
  coinAmount = 1;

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
      if (!character || character.status === 'draft') throw new Error('Esta ficha não está disponível nesta conta ou o personagem ainda é um rascunho.');
      this.character = character;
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

  savingThrow(ability: AbilityName) { return this.projection?.savingThrows.find((save) => save.id === ability); }
  abilityLabel(ability: AbilityName): string { return ({ strength: 'Força', dexterity: 'Destreza', constitution: 'Constituição', intelligence: 'Inteligência', wisdom: 'Sabedoria', charisma: 'Carisma' })[ability]; }
  signed(value: number): string { return value >= 0 ? `+${value}` : `${value}`; }
  hpPercentage(): number { return this.projection?.hitPoints.maximum ? Math.max(0, Math.min(100, this.projection.hitPoints.current / this.projection.hitPoints.maximum * 100)) : 0; }
  classSummary(classes: Array<{ name: string; level: number }>): string { return classes.map((entry) => `${entry.name} ${entry.level}`).join(' / '); }
  checkSummary(result: CheckResolution): string {
    const natural = result.dice.naturalResult ? ` · natural ${result.dice.naturalResult}` : '';
    const mode = result.dice.mode === 'normal' ? '' : ` · ${result.dice.mode === 'advantage' ? 'vantagem' : 'desvantagem'}`;
    return `${result.total} contra CD ${result.difficultyClass.value}: ${result.success ? 'sucesso' : 'falha'} · d20 ${result.dice.rolls.join(' / ')}${mode}${natural}`;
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
