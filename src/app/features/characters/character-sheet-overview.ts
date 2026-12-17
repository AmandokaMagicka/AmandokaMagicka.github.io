import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { CatalogLocaleBundle, CatalogRecord } from '../../../engine/catalog/catalog-types';
import { localizedCatalogEntry, localizedCatalogName } from '../../../engine/catalog/catalog-localization';
import { CharacterCatalogIndex, CharacterRecord, getCharacterHitDice, getCharacterLevel, getCharacterSpellcastingStats } from '../../../engine/characters/character';
import { deriveCharacterAbilityValues } from '../../../engine/characters/ability-distribution';
import { experienceRequiredForLevel } from '../../../engine/characters/progression';
import { buildCharacterCombatant } from '../../../engine/adventure/combat-participants';
import { MiniatureCatalog } from '../../../engine/characters/miniature-catalog';
import { CharacterMiniatureAppearance, createCharacterMiniatureAppearance } from '../../../engine/characters/miniature-appearance';
import { MiniatureEquippedItem, reconcileMiniatureEquipment } from '../../../engine/characters/miniature-equipment';
import { MiniatureCompositionComponent } from '../../shared/components/miniature-composition/miniature-composition';
import { ArcanoIconComponent } from '../../shared/components/arcano-icon/arcano-icon';
import { AbilityName } from '../../../engine/rules/abilities';
import { SKILL_ABILITIES, SKILL_NAMES, SkillName } from '../../../engine/rules/proficiencies';
import { CharacterSheetProjection } from '../../../engine/characters/character-sheet';
import { ContextualGuidanceComponent } from '../../shared/components/contextual-guidance/contextual-guidance';

const ABILITY_NAMES: AbilityName[] = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'];
const ABILITY_SHORT_LABELS: Record<AbilityName, string> = { strength: 'FOR', dexterity: 'DES', constitution: 'CON', intelligence: 'INT', wisdom: 'SAB', charisma: 'CAR' };
const ABILITY_LABELS: Record<AbilityName, string> = { strength: 'Força', dexterity: 'Destreza', constitution: 'Constituição', intelligence: 'Inteligência', wisdom: 'Sabedoria', charisma: 'Carisma' };
export const CHARACTER_FEATURE_LABELS: Record<string, string> = {
  'Ability Score Improvement': 'Melhoria no Valor de Habilidade', 'Barbarian Rage': 'Fúria', 'Unarmored Defense': 'Defesa sem Armadura',
  'Weapon Mastery': 'Maestria com Armas', 'Bardic Inspiration': 'Inspiração Bárdica', 'Spellcasting': 'Conjuração',
  'Divine Order': 'Ordem Divina', 'Druidic': 'Druídico', 'Primal Order': 'Ordem Primal', 'Fighting Style': 'Estilo de Luta',
  'Second Wind': 'Segundo Fôlego', 'Martial Arts': 'Artes Marciais', "Monk's Focus": 'Foco do Monge', 'Lay On Hands': 'Imposição das Mãos',
  "Paladin's Smite": 'Golpe do Paladino', 'Favored Enemy': 'Inimigo Favorito', 'Expertise': 'Especialização',
  "Thieves' Cant": 'Gíria dos Ladrões', 'Sneak Attack': 'Ataque Furtivo', 'Sorcery': 'Feitiçaria',
  'Pact Magic': 'Magia de Pacto', 'Eldritch Invocations': 'Invocações Místicas', 'Magical Cunning': 'Astúcia Mágica',
  'Rage': 'Fúria', 'Danger Sense': 'Sentido de Perigo', 'Reckless Attack': 'Ataque Imprudente', 'Cunning Action': 'Ação Ardilosa',
  'Action Surge': 'Surto de Ação', 'Tactical Mind': 'Mente Tática', 'Wild Shape': 'Forma Selvagem', 'Channel Divinity': 'Canalizar Divindade',
  'Jack of All Trades': 'Versatilidade', 'Wild Companion': 'Companheiro Selvagem', 'Unarmored Movement': 'Movimento sem Armadura',
  'Uncanny Metabolism': 'Metabolismo Incomum', 'Deft Explorer': 'Explorador Hábil', 'Font of Magic': 'Fonte de Magia',
  'Innate Sorcery': 'Feitiçaria Inata', 'Metamagic': 'Metamagia', 'Arcane Recovery': 'Recuperação Arcana',
  'Ritual Adept': 'Especialista em Rituais', 'Scholar': 'Estudioso',
  'Resourceful': 'Versátil', 'Skillful': 'Habilidoso', 'Versatile': 'Versatilidade',
};

@Component({
  selector: 'app-character-sheet-overview',
  standalone: true,
  imports: [MiniatureCompositionComponent, ArcanoIconComponent, ContextualGuidanceComponent],
  template: `
    <section class="sheet-overview" aria-labelledby="sheet-title">
      <app-contextual-guidance topicId="character-sheet-reading" title="Ler a ficha" summary="Use os valores calculados e as seções para consultar o que a personagem pode fazer." body="O valor de atributo e seu modificador são coisas diferentes: testes costumam usar o modificador. A perícia identifica o tipo de ação; proficiência indica treinamento e pode acrescentar um bônus. PV são Pontos de Vida. Equipamento no inventário está carregado; itens marcados como equipados estão sendo usados. A lista de magias mostra a origem e o recurso necessário; nem todas as magias do catálogo são executadas pela aventura atual." />
      <div class="sheet-board">
        <aside class="sheet-profile">
          <figure class="overview-portrait" aria-label="Miniatura do personagem">
            @if (miniatureCatalog && hasMiniatureArtwork) {
              <app-miniature-composition [appearance]="miniatureAppearance" [catalog]="miniatureCatalog!"
                [speciesId]="character.species?.id ?? '__unknown_species__'" [bodyTypeId]="bodyTypeId"
                [label]="'Miniatura de ' + character.name" [portraitStage]="portraitStage" />
            } @else { <span class="portrait-pending">Miniatura pendente</span> }
          </figure>
          <header class="profile-heading">
            <div class="profile-title-row"><h2 id="sheet-title">{{ character.name || 'Personagem sem nome' }}</h2>
              @if (editable) { <button class="icon-edit" type="button" aria-label="Editar identidade" title="Editar identidade" (click)="editStep.emit(1)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5 5 5M4 20l4.5-1 11-11a2.12 2.12 0 0 0-3-3l-11 11z"/><path d="M13 6 18 11"/></svg></button> }
            </div>
          </header>
          <section class="profile-details" aria-label="Identidade e origem">
            @if (speciesName) { <p><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2M5 5l2 1M19 5l-2 1"/></svg><span>{{ speciesName }}</span></p> }
            @if (classes.length) { <p><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 8 4v6c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6z"/><path d="m8 12 4-5 4 5-4 5z"/></svg><span>{{ classes.join(' / ') }}</span></p> }
            @if (backgroundName) { <p><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4zM8 8h8M8 12h8M8 16h5"/></svg><span>{{ backgroundName }}</span></p> }
            @if (identityLine) { <p><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></svg><span>{{ identityLine }}</span></p> }
            @if (character.identity?.appearance) { <p><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12s3.2-6 9-6 9 6 9 6-3.2 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.5"/></svg><span>{{ character.identity!.appearance }}</span></p> }
          </section>
        </aside>

        <section class="combat-band" aria-label="Indicadores da ficha">
          <div class="hp-summary resource-card health-resource"
            [attr.data-resource-state]="!hitPoints ? 'undefined' : hitPoints.current === 0 ? 'zero' : 'defined'">
            <div class="hp-heading resource-heading">
              <span class="resource-name"><app-arcano-icon name="rose-rosette" /><span class="metric-label">Pontos de Vida</span></span>
              @if (hitPoints) {
                <strong class="resource-value" [attr.data-zero]="hitPoints.current === 0 ? 'true' : null">{{ hitPoints.current }} <small>/ {{ hitPoints.maximum }} PV</small></strong>
              } @else { <strong class="resource-value pending-number">— / —</strong> }
            </div>
            <div class="hp-track resource-track" [attr.role]="hitPoints ? 'meter' : null" aria-label="Pontos de vida atuais"
              [attr.aria-valuenow]="hitPoints?.current ?? null" [attr.aria-valuemin]="hitPoints ? 0 : null"
              [attr.aria-valuemax]="hitPoints?.maximum ?? null"
              [attr.aria-valuetext]="hitPoints ? hitPoints.current + ' de ' + hitPoints.maximum + ' pontos de vida' : null">
              <span [style.width.%]="hitPointPercentage"></span>
            </div>
            @if (hitPoints?.temporary || hitDice.length) {
              <div class="resource-support">
                @if (hitPoints?.temporary) { <small class="temporary-hp">{{ hitPoints!.temporary }} PV temporários</small> }
                @if (hitDice.length) { <small class="hit-dice">Dados de Vida · @for (pool of hitDice; track pool.hitDie) { <span>d{{ pool.hitDie }} {{ pool.available }}/{{ pool.total }}</span> }</small> }
              </div>
            }
          </div>

          <div class="mana-summary resource-card mana-resource" data-resource-state="undefined">
            <div class="hp-heading resource-heading">
              <span class="resource-name"><app-arcano-icon name="soul-jewel" /><span class="metric-label">Pontos de Mana</span></span>
              <strong class="resource-value pending-number">— / —</strong>
            </div>
            <div class="mana-track resource-track" aria-hidden="true"><span></span></div>
            <small class="resource-unavailable">Trilha de mana não definida</small>
          </div>

          <div class="combat-metrics" role="group" aria-label="Outros indicadores da ficha">
            <span class="armor-class" role="group" aria-label="Classe de Armadura"><i class="metric-icon" aria-hidden="true"><app-arcano-icon name="class-crest" /></i><b>CA</b><strong>{{ derived?.armorClass?.total ?? '—' }}</strong></span>
            <span><i class="metric-icon" aria-hidden="true"><app-arcano-icon name="specialized-rune" /></i><b>Bônus de Proficiência</b><strong>{{ derived?.proficiencyBonus !== null && derived?.proficiencyBonus !== undefined ? signed(derived.proficiencyBonus) : '—' }}</strong></span>
            <span><i class="metric-icon" aria-hidden="true"><app-arcano-icon name="occult-eye" /></i><b>Percepção Passiva</b><strong>{{ derived?.passivePerception ?? '—' }}</strong></span>
            <span><i class="metric-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 17h13l3-7h2l1 7h-2M5 17l-1 3h15"/><path d="M7 17V8h7l3 9M10 8V5h4"/></svg></i><b>Deslocamento</b><strong>{{ movementSummary }}</strong></span>
            <span><i class="metric-icon" aria-hidden="true"><app-arcano-icon name="rising-star" /></i><b>Nível</b><strong>{{ level || '—' }}</strong></span>
            <span class="initiative-metric"><i class="metric-icon" aria-hidden="true"><app-arcano-icon name="arcane-die" /></i><b>Iniciativa</b><strong>{{ sheetProjection ? signed(sheetProjection.initiativeModifier) : derived ? signed(derived.modifiers.dexterity) : '—' }}</strong>
              @if (interactive) { <button type="button" class="roll-action" (click)="initiativeRoll.emit()" [disabled]="actionsDisabled">Rolar</button> }
            </span>
            @if (character.status !== 'draft') { <span class="xp-metric"><i class="metric-icon" aria-hidden="true"><app-arcano-icon name="achievement-medal" /></i><b>Experiência</b><strong>{{ character.experience }} XP</strong>@if (xpProgress; as progress) { <i class="xp-track"><i [style.width.%]="progress.percent"></i></i><small>{{ progress.remaining }} XP para o próximo nível</small> }</span> }
          </div>
        </section>

        <div class="sheet-main">
          <div class="overview-grid">
            <div class="overview-column ability-column">
            <section class="overview-panel ability-panel"><h3><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 15 8l7 1-5 5 1 8-6-4-6 4 1-8-5-5 7-1z"/></svg>Atributos</h3>
              <div class="overview-panel-content" tabindex="0">
              <div class="ability-list">@for (ability of abilities; track ability.id) { <div class="ability-score">
                <div class="ability-value"><span>{{ abilityShortLabel(ability.id) }}</span><b>{{ ability.score ?? '—' }}</b><small>{{ ability.modifier === null ? '—' : signed(ability.modifier) }}</small></div>
                @if (interactive) { <div class="ability-roll-actions"><button type="button" class="roll-action" (click)="abilityTest.emit(ability.id)" [disabled]="actionsDisabled">Teste</button>
                  <button type="button" class="roll-action" (click)="savingThrow.emit(ability.id)" [disabled]="actionsDisabled">Resistência {{ savingThrowModifier(ability.id) }}</button></div> }
              </div> }</div>
              @if (editable) { <button class="overview-edit" type="button" (click)="editStep.emit(4)">Editar atributos</button> }
              </div>
            </section>
            </div>

            <div class="overview-column skill-column">
            <section class="overview-panel skill-panel"><h3><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 10 10-10 10L2 12z"/><path d="m12 7 5 5-5 5-5-5z"/></svg>Perícias</h3>
              <div class="overview-panel-content" tabindex="0">
              <ul class="compact-list">@for (skill of skillsForDisplay; track skill.skill) { <li><span class="training-mark" [class.trained]="isSkillTrained(skill.skill)" aria-hidden="true"></span><span>{{ skillName(skill.skill) }} <small>({{ abilityLabel(skill.ability) }})</small></span><b>{{ skill.total === null ? '—' : signed(skill.total) }}</b>
                @if (interactive) { <button type="button" class="roll-action skill-roll" (click)="skillTest.emit(skill.skill)" [disabled]="actionsDisabled">Rolar</button> }
              </li> }</ul>
              @if (editable) { <button class="overview-edit" type="button" (click)="editStep.emit(5)">Editar perícias</button> }
              </div>
            </section>
            </div>

            <div class="overview-column proficiency-column">
            <section class="overview-panel proficiency-panel"><h3><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 20 6v6c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6z"/><path d="m8 12 2.5 2.5L16 9"/></svg>Proficiências</h3>
              <div class="overview-panel-content" tabindex="0">
              <div class="proficiency-groups">
                @for (group of proficiencyGroups; track group.label) {
                  <section class="proficiency-category"><h4>{{ group.label }}</h4>
                    @if (group.values.length) { <p>{{ group.values.join(' · ') }}</p> }
                    @else { <p class="category-empty">Nenhum treinamento registrado</p> }
                  </section>
                }
              </div>
              @if (!proficiencyLines.length && !proficientSaves.length) { <p class="panel-pending">Sem proficiências registradas</p> }
              @if (editable) { <button class="overview-edit" type="button" (click)="editStep.emit(5)">Editar proficiências</button> }
              </div>
            </section>

            <section class="overview-panel language-panel"><h3><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h12M9 3v2m4 0c-.5 4-3 7-7 9m1-6c.7 2 2.4 4 5 5m-3 5 4-8 4 8m-7-2h6"/></svg>Idiomas</h3>
              <div class="overview-panel-content" tabindex="0">
              @if (languageNames.length) { <p class="language-copy">{{ languageNames.join(', ') }}</p> } @else { <p class="panel-pending">— <small>Nenhum idioma escolhido</small></p> }
              @if (editable) { <button class="overview-edit" type="button" (click)="editStep.emit(3)">Editar idiomas</button> }
              </div>
            </section>
            </div>

            <div class="overview-column feature-column">
            <section class="overview-panel feature-panel"><h3><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9 4.9 19.1"/><circle cx="12" cy="12" r="4"/></svg>Características</h3>
              <div class="overview-panel-content" tabindex="0">
              <b class="subheading">Espécie</b>
              @if (speciesFeatureLines.length) { @for (feature of speciesFeatureLines; track feature) { <p class="feature-line"><span class="feature-diamond" aria-hidden="true">◆</span>{{ feature }}</p> } } @else { <p class="panel-pending">—</p> }
              <b class="subheading">Classe</b>
              @if (classFeatureLines.length) { @for (feature of classFeatureLines; track feature) { <p class="feature-line"><span class="feature-diamond" aria-hidden="true">◆</span>{{ feature }}</p> } } @else { <p class="panel-pending">—</p> }
              @if (editable) { <button class="overview-edit" type="button" (click)="editStep.emit(3)">Editar características</button> }
              </div>
            </section>

            <section class="overview-panel feat-panel"><h3><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9 4.9 19.1"/><circle cx="12" cy="12" r="4"/></svg>Talentos</h3>
              <div class="overview-panel-content" tabindex="0">
              @if (character.feats.length) { @for (feat of character.feats; track feat.id) { <p class="feature-line"><span class="feature-diamond" aria-hidden="true">◆</span>{{ referenceName(feat) }}</p> } } @else { <p class="panel-pending">— <small>Nenhum talento escolhido</small></p> }
              @if (editable) { <button class="overview-edit" type="button" (click)="editStep.emit(3)">Editar talentos</button> }
              </div>
            </section>
            </div>

            <div class="overview-bottom">
            <section class="overview-panel attack-panel"><h3><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5 5 5M3 21l7-7m-2 5 5-5m-1-7 4-4 4 4-4 4M3 7l5-5 4 4-5 5z"/><path d="m8 11 5 5"/></svg>Ataques e Conjuração</h3>
              <div class="overview-panel-content" tabindex="0">
              @if (attacks.length) { @for (attack of attacks; track attack.id) { <div class="weapon-line"><span class="weapon-symbol" aria-hidden="true">⚔</span><span><b>{{ attackName(attack.id, attack.name) }}</b><small>Acerto {{ signed(attack.attackBonus) }} · {{ damageLine(attack.damage) }}</small></span>
                @if (interactive) { <span class="weapon-actions"><button type="button" class="roll-action" (click)="attackRoll.emit(attack.id)" [disabled]="actionsDisabled">Ataque</button>
                  <button type="button" class="roll-action" (click)="damageRoll.emit(attack.id)" [disabled]="actionsDisabled">Dano</button></span> }
              </div> } } @else { <p class="panel-pending">— <small>Nenhum ataque calculado</small></p> }
              @if (spellcasting.length) { @for (casting of spellcasting; track casting.source.id) { <div class="casting-line"><b>{{ localizedSourceName(casting.source.id, casting.source.name) }}</b><span>{{ abilityLabel(casting.ability) }} · CD {{ casting.saveDC }} · Ataque {{ signed(casting.attackBonus) }}</span></div> } } @else { <p class="panel-pending">Conjuração —</p> }
              @if (editable) { <button class="overview-edit edit-equipment" type="button" (click)="editStep.emit(6)">Editar equipamento</button><button class="overview-edit edit-spells" type="button" (click)="editStep.emit(7)">Editar conjuração</button> }
              </div>
            </section>

            <section class="overview-panel spell-panel"><h3><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4.5A3.5 3.5 0 0 1 7.5 1H20v19H7.5A3.5 3.5 0 0 0 4 23zM4 4.5v15A3.5 3.5 0 0 1 7.5 16H20"/><path d="M9 6h7M9 9h7"/></svg>Magias</h3>
              <div class="overview-panel-content" tabindex="0">
              @if (spellResources.length) { <div class="spell-slots">@for (resource of spellResources; track resource.id) { <span [attr.data-resource]="resource.id"><b>{{ resource.name }}</b><i class="slot-track"><i [style.width.%]="resourcePercentage(resource.current, resource.maximum)"></i></i><small>{{ resource.current }}/{{ resource.maximum }}</small></span> }</div> }
              @if (spellNames.length) { @if (interactive) { <p class="panel-pending">{{ spellSummaryText() }}</p> }
                @else { <ul class="compact-list spell-list">@for (spell of spellNames; track $index) { <li><span class="feature-diamond" aria-hidden="true">◆</span><span>{{ spell.name }} <small>@if (spell.kind) { · {{ spell.kind }} }@if (spell.source) { · {{ spell.source }} }</small></span></li> }</ul> } }
              @else { <p class="panel-pending">— <small>Nenhuma magia escolhida</small></p> }
              @if (editable) { <button class="overview-edit" type="button" (click)="editStep.emit(7)">Editar magias</button> }
              </div>
            </section>

            <section class="overview-panel inventory-panel"><h3><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l1 13H4zM9 8V6a3 3 0 0 1 6 0v2M2 8h20"/></svg>Inventário</h3>
              <div class="overview-panel-content" tabindex="0">
              @if (interactive) { <p class="panel-pending">{{ inventorySummaryText() }}</p> }
              @else { @for (item of equipmentLines; track item.slot) { <p class="inventory-line"><b>{{ item.slot }}</b><span>{{ item.name }}</span></p> }
                @for (item of inventoryLines; track $index) { <p class="inventory-line"><span>{{ item.name }}</span><b>× {{ item.quantity }}</b></p> } }
              @if (hasCurrency) { <p class="inventory-line currency-line"><b>Moedas</b><span>{{ currencyLine }}</span></p> } @if (!equipmentLines.length && !inventoryLines.length && !hasCurrency) { <p class="panel-pending">— <small>Inventário pendente</small></p> }
              @if (editable) { <button class="overview-edit" type="button" (click)="editStep.emit(6)">Editar inventário</button> }
              </div>
            </section>
            </div>
          </div>
        </div>
        <section class="overview-panel narrative-panel" aria-labelledby="narrative-title">
          <h3 id="narrative-title"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22zM4 5.5v13A2.5 2.5 0 0 1 6.5 16H20M8 7h8M8 10h8"/></svg>História e Personalidade</h3>
          <div class="overview-panel-content" tabindex="0">
            @if (narrativeLines.length) {
              <div class="narrative-lines">
                @for (line of narrativeLines; track line.label) { <p [class.narrative-backstory]="line.label === 'História'"><b>{{ line.label }}</b><span>{{ line.value }}</span></p> }
              </div>
            } @else { <p class="panel-pending">Nenhuma informação narrativa registrada</p> }
          </div>
        </section>
      </div>
    </section>
  `,
  styleUrls: ['./character-sheet-overview.css', './character-sheet-overview-layout.css', './character-sheet-overview-interactive.css'],
})
export class CharacterSheetOverviewComponent implements OnChanges {
  @Input({ required: true }) character!: CharacterRecord;
  @Input({ required: true }) index!: CharacterCatalogIndex;
  @Input() locale?: CatalogLocaleBundle;
  @Input() miniatureCatalog?: MiniatureCatalog;
  @Input() sheetProjection?: CharacterSheetProjection;
  @Input() portraitStage = true;
  @Input() editable = false;
  @Input() interactive = false;
  @Input() actionsDisabled = false;
  @Output() editStep = new EventEmitter<number>();
  @Output() initiativeRoll = new EventEmitter<void>();
  @Output() abilityTest = new EventEmitter<AbilityName>();
  @Output() savingThrow = new EventEmitter<AbilityName>();
  @Output() skillTest = new EventEmitter<SkillName>();
  @Output() attackRoll = new EventEmitter<string>();
  @Output() damageRoll = new EventEmitter<string>();
  private derivedValues: ReturnType<typeof deriveCharacterAbilityValues> = null;
  private miniatureArtworkAvailable = false;
  private miniatureAppearanceCached = false;
  private miniatureAppearanceValue?: CharacterMiniatureAppearance;
  private miniatureAppearanceSource?: CharacterMiniatureAppearance;
  private miniatureInventorySource?: CharacterRecord['inventory'];
  private miniatureEquipmentSource?: CharacterRecord['equipment'];
  private miniatureCatalogSource?: MiniatureCatalog;
  private miniatureSpeciesSource?: string;

  ngOnChanges(_changes: SimpleChanges): void {
    try { this.derivedValues = this.character && this.index ? deriveCharacterAbilityValues(this.character, this.index) : null; } catch { this.derivedValues = null; }
    const appearance = this.miniatureAppearance;
    this.miniatureArtworkAvailable = !!this.miniatureCatalog && appearance.layers.some(layer =>
      this.miniatureCatalog!.categories[layer.component].some(component => component.id === layer.asset.id
        && component.asset.path === layer.asset.path && component.availability === 'available' && component.artworkStatus === 'available'));
  }
  get derived() { return this.derivedValues; }
  get level(): number { return getCharacterLevel(this.character); }
  get hasCombatStats(): boolean { return !!(this.hitPoints || this.derived?.armorClass || this.derived?.proficiencyBonus !== null && this.derived?.proficiencyBonus !== undefined || this.derived?.passivePerception !== null && this.derived?.passivePerception !== undefined || this.movementEntries.length || this.level || this.character.experience); }
  get hasSheetPanels(): boolean { return !!(this.hasCombatStats || this.character.abilities || this.derived?.skills?.length || this.proficientSaves.length || this.proficiencyLines.length || this.character.languages.length || this.featureLines.length || this.character.feats.length || this.attacks.length || this.spellcasting.length || this.spellNames.length || this.spellResources.length || this.character.inventory.length || this.hasCurrency || this.equipmentLines.length); }
  get hitPoints() { return this.character.hitPoints ?? this.derived?.hitPoints ?? null; }
  get hitPointPercentage(): number { const maximum=this.hitPoints?.maximum ?? 0; return maximum>0 ? Math.min(100,Math.max(0,(this.hitPoints?.current ?? 0)/maximum*100)) : 0; }
  get hitDice() { return getCharacterHitDice(this.character); }
  get xpProgress(): { percent: number; remaining: number } | null { if (this.level < 1 || this.level >= 20) return null; const start=experienceRequiredForLevel(this.level); const next=experienceRequiredForLevel(this.level+1); return { percent: Math.min(100,Math.max(0,(this.character.experience-start)/(next-start)*100)), remaining: Math.max(0,next-this.character.experience) }; }
  get classes(): string[] { return (this.character.classProgression ?? []).map(item => `${this.referenceName({ category: 'classes', id: item.classId })} ${item.levels}`); }
  get speciesName(): string { return this.character.species ? this.referenceName(this.character.species) : ''; }
  get backgroundName(): string { return this.character.background ? this.referenceName(this.character.background) : ''; }
  get identityLine(): string { const identity=this.character.identity; const alignments:Record<string,string>={'lawful-good':'Leal e bom','neutral-good':'Neutro e bom','chaotic-good':'Caótico e bom','lawful-neutral':'Leal e neutro','true-neutral':'Neutro','chaotic-neutral':'Caótico e neutro','lawful-evil':'Leal e mau','neutral-evil':'Neutro e mau','chaotic-evil':'Caótico e mau',unaligned:'Sem alinhamento'}; return [identity?.nickname, identity?.age ? `${identity.age} anos` : '', identity?.gender, identity?.alignment ? alignments[identity.alignment] ?? identity.alignment : '', identity?.height ? `${identity.height} cm` : '', identity?.weight ? `${identity.weight} kg` : ''].filter(Boolean).join(' · '); }
  get narrativeLines(): Array<{label:string;value:string}> { const narrative=this.character.narrative; return narrative ? [{label:'Personalidade',value:narrative.personality},{label:'Ideais',value:narrative.ideals},{label:'Vínculos',value:narrative.bonds},{label:'Defeitos',value:narrative.flaws},{label:'História',value:narrative.backstory},{label:'Objetivos',value:narrative.objectives??''},{label:'Motivações',value:narrative.motivations??''},{label:'Notas',value:narrative.notes}].filter(line=>!!line.value.trim()) : []; }
  get abilities() { const derived = this.derived; return ABILITY_NAMES.map(id => ({ id, label: ABILITY_LABELS[id], score: derived?.scores[id] ?? null, modifier: derived?.modifiers[id] ?? null })); }
  abilityShortLabel(ability: AbilityName): string { return ABILITY_SHORT_LABELS[ability]; }
  get skillsForDisplay() { return this.sheetProjection?.skills.map(skill => ({ skill: skill.id as SkillName, ability: skill.ability, total: skill.modifier }))
    ?? this.derived?.skills ?? SKILL_NAMES.map(skill => ({ skill, ability: SKILL_ABILITIES[skill], total: null })); }
  get movementEntries(): Array<[string, number]> { return Object.entries(this.character.movement ?? {}).filter((entry): entry is [string, number] => typeof entry[1] === 'number' && entry[1] > 0); }
  get movementSummary(): string { return this.sheetProjection?.movement.map(({ label, feet }) => `${label} ${feet} pés`).join(' · ')
    || this.movementEntries.map(([kind, value]) => `${this.movementName(kind)} ${value} pés`).join(' · ') || '—'; }
  get proficiencyLines(): string[] { const labels = new Map<string, string[]>(); for (const grant of this.character.proficiencies ?? []) { if (grant.kind === 'skill' || grant.kind === 'saving-throw') continue; const group = grant.kind === 'tool' ? 'Ferramentas' : grant.kind === 'weapon' ? 'Armas' : grant.kind === 'armor-training' ? 'Armaduras' : 'Outras proficiências'; const values = labels.get(group) ?? []; values.push(this.proficiencyTargetName(grant.target)); labels.set(group, values); } return [...labels].map(([group, values]) => `${group}: ${values.join(' \u00b7 ')}`); }
  get proficiencyGroups(): Array<{ label: string; values: string[] }> {
    const groups = new Map<string, string[]>();
    for (const grant of this.character.proficiencies ?? []) {
      if (grant.kind === 'skill' || grant.kind === 'saving-throw') continue;
      const label = grant.kind === 'tool' ? 'Ferramentas'
        : grant.kind === 'weapon' ? 'Armas'
        : grant.kind === 'armor-training' ? 'Armaduras'
        : 'Outras proficiências';
      const values = groups.get(label) ?? [];
      values.push(this.proficiencyTargetName(grant.target));
      groups.set(label, values);
    }
    return [
      { label: 'Testes de Resistência', values: this.proficientSaves.map(save => `${this.abilityLabel(save.ability)} ${this.signed(save.total)}`) },
      ...[...groups].map(([label, values]) => ({ label, values })),
    ];
  }
  get languageNames(): string[] { return (this.character.languages ?? []).map(ref => this.referenceName(ref)); }
  get classFeatureLines(): string[] {
    const lines: string[] = [];
    for (const progress of this.character.classProgression ?? []) {
      lines.push(...this.featuresFor({ category: 'classes', id: progress.classId }, progress.levels));
      if (progress.subclassId) lines.push(...this.featuresFor({ category: 'subclasses', id: progress.subclassId }, progress.levels));
    }
    return [...new Set(lines)];
  }
  get speciesFeatureLines(): string[] { return this.character.species ? this.featuresFor(this.character.species).filter(line => !['Size','Speed'].includes(line)) : []; }
  get featureLines(): string[] { return [...this.classFeatureLines, ...this.speciesFeatureLines]; }
  get spellcasting() { try { return getCharacterSpellcastingStats(this.character); } catch { return []; } }
  get spellNames() { const selections = this.character.spellSelections ?? []; return (selections.length ? selections.map(selection => ({ ref: selection.spell, kind: selection.kind, source: selection.source })) : (this.character.spells ?? []).map(ref => ({ ref, kind: '', source: null as null | {id:string;name:string} })).map(item => ({ ...item, source: item.source ?? {id:'',name:''} }))).map(item => ({ name: this.referenceName(item.ref), kind: this.spellKind(item.kind), source: item.source.id ? this.localizedSourceName(item.source.id, item.source.name) : '' })); }
  get spellResources() { return (this.character.resources ?? []).filter(resource => resource.id.startsWith('spell-slot:')); }
  get inventoryLines() { return (this.character.inventory ?? []).map(item => ({ name: this.referenceName(item.item), quantity: item.quantity })); }
  get inventoryCount(): number { return (this.character.inventory ?? []).reduce((total, item) => total + item.quantity, 0); }
  get equipmentLines() { return Object.entries(this.character.equipment ?? {}).flatMap(([slot, item]) => item ? [{ slot: ({armor:'Armadura',shield:'Escudo',mainHand:'Mão principal',offHand:'Mão secundária'} as Record<string,string>)[slot] ?? slot, name: this.referenceName(item) }] : []); }
  get hasCurrency(): boolean { return !!this.character.currency && (this.character.status !== 'draft' || Object.values(this.character.currency).some(value => value > 0)); }
  get currencyLine(): string { return Object.entries(this.character.currency ?? {}).map(([coin, amount]) => `${amount} ${({cp:'PC',sp:'PP',ep:'PE',gp:'PO',pp:'PL'} as Record<string,string>)[coin] ?? coin.toUpperCase()}`).join(' · '); }
  get proficientSaves() { return this.derived?.savingThrows.filter(save => save.proficient) ?? []; }
  get attacks() { if (this.sheetProjection) return this.sheetProjection.attacks; try { return buildCharacterCombatant(this.character, this.index).attacks; } catch { return []; } }
  attackName(id: string, fallback: string): string { const slot = id === 'weapon:mainHand' ? 'mainHand' : id === 'weapon:offHand' ? 'offHand' : null; if (!slot) return fallback; const equipped = this.character.equipment?.[slot]; if (!equipped) return fallback; const item = this.findRecord(equipped); if (!item) return fallback; const weaponId = item.category === 'weapons' ? item.id : item.mechanics['weaponReference']; const weapon = typeof weaponId === 'string' ? this.findRecord({ category: 'weapons', id: weaponId }) : undefined; return weapon ? localizedCatalogName(weapon, this.locale) : localizedCatalogName(item, this.locale); }
  private proficiencyTargetName(target: string): string { const armorLabels:Record<string,string>={light:'Leve',medium:'M\u00e9dia',heavy:'Pesada',shields:'Escudos'}; if (armorLabels[target]) return armorLabels[target]; const normalized = target.replace(/^(weapon|armor|tool|equipment):/, ''); for (const category of ['weapons','armor','tools','equipment'] as const) { const record = this.index.catalogs.get(category)?.records.find(item => item.id === normalized || item.id.endsWith(`.${normalized}`) || item.name.toLowerCase() === normalized.toLowerCase()); if (record) return localizedCatalogName(record, this.locale); } return target.split(':').pop()?.replaceAll('-', ' ') ?? target; }
  private localizedSourceName(id: string, name: string): string {
    const featPrefix = ['grant:feat:magic-initiate:', 'feat:magic-initiate:'].find(prefix => id.startsWith(prefix));
    if (featPrefix) {
      const spellList = id.slice(featPrefix.length);
      const feat = this.findRecord({ category: 'feats', id: 'feats.magic-initiate' });
      const featName = feat ? localizedCatalogName(feat, this.locale) : 'Iniciado em Magia';
      const localizedList = this.locale?.translations[`spell-lists.${spellList.toLowerCase()}`] ?? spellList;
      return `${featName} (${localizedList})`;
    }
    const raw = this.findRecord({ category: 'classes', id }) ?? this.findRecord({ category: 'subclasses', id });
    return raw ? localizedCatalogName(raw, this.locale) : name;
  }
  get miniatureAppearance(): CharacterMiniatureAppearance {
    const appearance = this.character.miniatureAppearance;
    const inventory = this.character.inventory;
    const equipment = this.character.equipment;
    const speciesId = this.character.species?.id;
    if (this.miniatureAppearanceCached && appearance === this.miniatureAppearanceSource && inventory === this.miniatureInventorySource
      && equipment === this.miniatureEquipmentSource && this.miniatureCatalog === this.miniatureCatalogSource && speciesId === this.miniatureSpeciesSource) {
      return this.miniatureAppearanceValue!;
    }
    this.miniatureAppearanceSource = appearance;
    this.miniatureInventorySource = inventory;
    this.miniatureEquipmentSource = equipment;
    this.miniatureCatalogSource = this.miniatureCatalog;
    this.miniatureSpeciesSource = speciesId;
    this.miniatureAppearanceCached = true;
    this.miniatureAppearanceValue = this.miniatureCatalog
      ? reconcileMiniatureEquipment(appearance ?? createCharacterMiniatureAppearance(), this.miniatureCatalog, this.equippedItems, speciesId).appearance
      : appearance ?? createCharacterMiniatureAppearance();
    return this.miniatureAppearanceValue;
  }
  get hasMiniatureArtwork(): boolean { return this.miniatureArtworkAvailable; }
  get bodyTypeId(): string { return this.miniatureAppearance.bodyTypeId ?? this.miniatureCatalog?.bodyTypes[0]?.id ?? 'humanoid-standard'; }
  get equippedItems(): MiniatureEquippedItem[] { return (this.character.inventory ?? []).flatMap(item => (item.equippedSlots ?? []).map(slot => ({ slot, category: item.item.category, id: item.item.id }))).filter((item): item is MiniatureEquippedItem => ['equipment','weapons','armor','shields','tools'].includes(item.category)); }
  isSkillTrained(skill: string): boolean { return (this.character.proficiencies ?? []).some(grant => grant.kind === 'skill' && grant.target === skill && (grant.rank === 'proficient' || grant.rank === 'expertise')); }
  savingThrowModifier(ability: AbilityName): string { const save = this.derived?.savingThrows.find(item => item.ability === ability); return save ? this.signed(save.total) : '—'; }
  resourcePercentage(current: number, maximum: number): number { return maximum > 0 ? Math.min(100,Math.max(0,current/maximum*100)) : 0; }
  spellSummaryText(): string { const count = this.spellNames.length; return `${count} ${count === 1 ? 'magia selecionada' : 'magias selecionadas'}. Nomes, descrições e disponibilidade ficam na seção abaixo.`; }
  inventorySummaryText(): string { const equipped = this.equipmentLines.length, items = this.inventoryCount;
    return `${equipped} ${equipped === 1 ? 'espaço equipado' : 'espaços equipados'} · ${items} ${items === 1 ? 'unidade' : 'unidades'} no inventário. Detalhes e ações abaixo.`; }
  referenceName(ref?: { category: string; id: string }): string { if (!ref) return 'Não informado'; const record = this.findRecord(ref); return record ? localizedCatalogName(record, this.locale) : ref.id; }
  skillName(skill: string): string { const projected = this.sheetProjection?.skills.find(item => item.id === skill)?.name;
    const key = skill.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`); return projected ?? this.locale?.translations[`skills.${key}`] ?? skill; }
  abilityLabel(ability: AbilityName): string { return ABILITY_LABELS[ability]; }
  signed(value: number): string { return value >= 0 ? `+${value}` : String(value); }
  damageLine(damage: Array<{ diceCount: number; dieSides: number; modifier: number; damageType: string }>): string { return damage.map(item => `${item.diceCount ? `${item.diceCount}d${item.dieSides}` : ''}${item.modifier ? ` ${item.modifier > 0 ? '+' : '−'} ${Math.abs(item.modifier)}` : ''} ${this.damageTypeName(item.damageType)}`.trim()).join(' / '); }
  movementName(kind: string): string { return ({walk:'Caminhada',climb:'Escalada',fly:'Voo',swim:'Natação',burrow:'Escavação'} as Record<string,string>)[kind] ?? kind; }
  private spellKind(kind: string): string { return ({cantrip:'Truque',prepared:'Preparada',spellbook:'Grimório',feature:'Característica'} as Record<string,string>)[kind] ?? kind; }
  private damageTypeName(value: string): string { return ({acid:'ácido',bludgeoning:'contundente',cold:'frio',fire:'fogo',force:'força',lightning:'elétrico',necrotic:'necrótico',piercing:'perfurante',poison:'venenoso',psychic:'psíquico',radiant:'radiante',slashing:'cortante',thunder:'trovejante'} as Record<string,string>)[value] ?? value; }
  private featuresFor(ref: { category: string; id: string }, level?: number): string[] {
    const record = this.findRecord(ref); if (!record) return [];
    const key = record.category === 'species' ? 'traits' : record.category === 'backgrounds' ? 'benefits' : 'features';
    const entries = record.mechanics[key]; if (!Array.isArray(entries)) return [];
    return entries.flatMap(entry => {
      if (typeof entry !== 'object' || entry === null || typeof (entry as Record<string, unknown>)['name'] !== 'string') return [];
      const feature = entry as Record<string, unknown>;
      if (level !== undefined) {
        const gainedAt = feature['gained_at'];
        if (!Array.isArray(gainedAt) || !gainedAt.some(value => typeof value === 'object' && value !== null && Number.isInteger((value as Record<string, unknown>)['level']) && Number((value as Record<string, unknown>)['level']) <= level)) return [];
      }
      const raw = String(feature['name']);
      if (record.category === 'species' && ['Size', 'Speed'].includes(raw)) return [];
      const translated = CHARACTER_FEATURE_LABELS[raw] ?? localizedCatalogEntry(record, feature, 'name', raw, this.locale);
      return [translated];
    });
  }
  private findRecord(ref: { category: string; id: string }): CatalogRecord | undefined { return this.index?.catalogs.get(ref.category as never)?.records.find(record => record.id === ref.id); }
}
