import { ChangeDetectorRef, Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CharacterCatalogIndex, CharacterRecord, getCharacterLevel, getCharacterProficiencyBonus } from '../../../engine/characters/character';
import { ADVENTURE_REWARDS, advanceCharacterLevel, applyAdventureReward, canAdvanceCharacterLevel, experienceRequiredForLevel, LevelUpResult } from '../../../engine/characters/progression';
import { getCharacterSubclassOptions } from '../../../engine/characters/class-species';
import { ABILITY_NAMES, AbilityName } from '../../../engine/rules/abilities';
import { AdventureBoardScene, BoardEntity, BoardObject, BoardObjectActionDefinition, BoardTerrainKind, inspectAdventureBoardScene } from '../../../engine/adventure/board';
import { ADVENTURE_BOARD_SCENES } from '../../../engine/adventure/board-scenes';
import { HOLLOW_BELL_ADVENTURE } from '../../../engine/adventure/adventure-content';
import { AdventureCampaignSignal, AdventureCampaignState } from '../../../engine/adventure/adventure-campaign';
import { AdventureCampaignSaveV1, campaignIdForCharacter } from '../../../engine/adventure/campaign-save';
import { BoardMovementPath, findReachableBoardPositions, hasClearBoardLineOfSight, measureBoardReach } from '../../../engine/adventure/movement';
import { AdventureRuntimeActor, AdventureRuntimeEvent, AdventureRuntimeState, chooseRuntimeDialogueOption, closeRuntimeDialogue,
  createAdventureRuntimeState, emitRuntimeWorldEvent, recordRuntimeExplorationEvidence, resolveRuntimeInvestigationCheck,
  resolveRuntimeInvestigationDeduction, resolveRuntimeMovement, runtimeInvestigationHypotheses, startRuntimeDialogue,
  recordRuntimeCampaignSignal } from '../../../engine/adventure/runtime';
import { AdventureInvestigationProgress, InvestigationCategory, InvestigationHypotheses, INVESTIGATION_CHECKS,
  INVESTIGATION_CLUES, InvestigationCheckDefinition, InvestigationClueDefinition, availableInvestigationHypotheses, cluesForExplorationAction,
  cluesForInvestigationCheck, createAdventureInvestigationProgress } from '../../../engine/adventure/investigation';
import { castAdventureSpell, getActionSurgeAvailability, getAdventureFeatureAvailability, getAdventureSpellAvailability,
  useAdventureActionSurge, useAdventureSecondWind, AdventureSpellResolution, AdventureSpellAvailability } from '../../../engine/adventure/magic';
import { classFeatureContracts as getClassFeatureContracts, reconcileClassFeatureResources } from '../../../engine/characters/class-features';
import { applyCombatHealing, CombatAttackResolution, combatTurnActor as getCombatTurnActor, endCombatTurn, escapeCombat as escapeAdventureCombat, moveCombatant, performCombatAttack, resolveBasicOpponentTurn,
  startCombat, useCombatAction, useCombatBonusAction } from '../../../engine/adventure/combat';
import { buildCharacterCombatant, buildSupportedCreature } from '../../../engine/adventure/combat-participants';
import { createCreatureHitPointTrack } from '../../../engine/rules/hit-points-armor';
import { createConditionState } from '../../../engine/rules/conditions';
import { AdventureExplorationState, BoardObjectExplorationStatus, createAdventureExplorationState,
  isBoardObjectAccessible, measureBoardObjectReach, resolveBoardObjectAction } from '../../../engine/adventure/exploration';
import { AdventureDialogueDefinition, DialogueChoiceDefinition, currentAdventureDialogueNode, availableAdventureDialogueChoices,
  createAdventureDialogueProgress, findAdventureDialogue, AdventureDialogueProgress } from '../../../engine/adventure/dialogue';
import { CharacterMiniatureAppearance, createCharacterMiniatureAppearance } from '../../../engine/characters/miniature-appearance';
import { MiniatureCatalog } from '../../../engine/characters/miniature-catalog';
import { MiniatureEquippedItem, reconcileMiniatureEquipment } from '../../../engine/characters/miniature-equipment';
import { getCreatureSizeCategory } from '../../../engine/rules/creature-size';
import { activeConditions, deriveConditionMovementEffects } from '../../../engine/rules/conditions';
import { getTacticalCellFootprint } from '../../../engine/characters/miniature-tactical';
import { CatalogFile } from '../../../engine/catalog/catalog-types';
import { CharacterService } from '../../core/characters/character.service';
import { AdventureCampaignStorageService } from '../../core/adventure/adventure-campaign-storage.service';
import { MiniatureCatalogService } from '../../core/characters/miniature-catalog.service';
import { CatalogDataService } from '../../core/services/catalog-data.service';
import { TacticalMiniatureTokenComponent } from '../../shared/components/tactical-miniature-token/tactical-miniature-token';
import { ContextualGuidanceComponent } from '../../shared/components/contextual-guidance/contextual-guidance';

interface BoardCellView {
  key: string;
  column: number;
  row: number;
  terrain?: BoardTerrainKind;
  obstacle: boolean;
}

@Component({
  selector: 'app-adventure-board-page',
  standalone: true,
  imports: [RouterLink, TacticalMiniatureTokenComponent, ContextualGuidanceComponent],
  template: `
    <main class="adventure-board-page" aria-labelledby="board-title">
      <a class="board-back-link" [routerLink]="['/personagens', characterId, 'ficha']">← Voltar à ficha</a>
      @if (loading) { <p class="board-message" role="status">Carregando cena…</p> }
      @if (error) { <p class="board-message board-error" role="alert">{{ error }}</p> }
      @if (!loading && character && scene) {
        <header class="board-page-heading">
          <p class="board-eyebrow">EXPLORAÇÃO TÁTICA · TABULEIRO 2D</p>
          <h1 id="board-title">{{ character.name }} em aventura</h1>
          <p>Explore elementos ocultos, investigue ambientes e interaja com objetos ao alcance. O tabuleiro também mostra prévias de movimento.</p>
          <p class="campaign-save-status" aria-live="polite">{{ campaignSaveMessage }}</p>
          @if (campaignSaveError) { <p class="campaign-save-error" role="alert">{{ campaignSaveError }}</p> }
        </header>
        <app-contextual-guidance [topicId]="campaignGuidance.topicId" [title]="campaignGuidance.title" [summary]="campaignGuidance.summary" [body]="campaignGuidance.body" />

        @if (campaignProgress) {
          <section class="adventure-quest" aria-labelledby="adventure-quest-title">
            <p class="board-eyebrow">AVENTURA · V{{ adventureDefinition.version }}</p>
            <h2 id="adventure-quest-title">{{ adventureDefinition.title }}</h2>
            <p>{{ adventureDefinition.premise }}</p>
            <p class="chapter-introduction">{{ chapterIntroduction() }}</p>
            <p class="campaign-next-action"><strong>{{ campaignStateLabel }} · Próximo passo:</strong> {{ campaignNextAction }}</p>
            @if (campaignProgress.status === 'active') {
              <h3>Objetivos</h3>
              <ol>
                @for (objective of adventureDefinition.objectives; track objective.id) {
                  <li [class.objective-complete]="campaignProgress.completedObjectiveIds.includes(objective.id)">
                    <strong>{{ objective.title }}</strong><span>{{ objective.description }}</span>
                  </li>
                }
              </ol>
              @if (campaignProgress.wrongDeductionCount) { <p role="status">A hipótese incorreta deixou o Eco alerta. As pistas continuam disponíveis para revisão.</p> }
            } @else {
              <h3>{{ campaignProgress.status === 'success' ? 'Conclusão · sucesso' : 'Conclusão · derrota' }}</h3>
              <p role="status" aria-live="polite">{{ campaignProgress.ending === 'success' ? adventureDefinition.endings.success : adventureDefinition.endings.failure }}</p>
            }
          </section>
        }

        <nav class="scene-selector" aria-label="Selecionar cena">
          @for (option of sceneOptions; track option.id) {
            <button type="button" class="scene-option" [class.active]="scene.id === option.id"
              [attr.aria-pressed]="scene.id === option.id" [disabled]="runtime?.combat?.status === 'active'" (click)="selectScene(option.id)">
              <span>{{ option.name }}</span><small>{{ option.columns }} × {{ option.rows }} células</small>
            </button>
          }
        </nav>

        <section class="board-scene-card" aria-labelledby="scene-title">
          <div class="board-scene-heading">
            <div><p class="board-eyebrow">{{ scene.columns }} × {{ scene.rows }} CÉLULAS · 5 PÉS POR CÉLULA</p>
              <h2 id="scene-title">{{ scene.name }}</h2><p>{{ scene.description }}</p></div>
            <span class="scene-scale" aria-label="Escala de cinco pés por célula">5 ft / célula</span>
          </div>

          <div class="board-workspace">
            <div class="board-viewport" aria-label="Área rolável do tabuleiro">
              <div #boardGrid class="board-grid" role="group" [attr.aria-label]="boardAccessibleDescription()"
                [style.gridTemplateColumns]="gridColumns()" [style.aspectRatio]="scene.columns + ' / ' + scene.rows"
                [style.maxWidth.px]="scene.columns * 56">
                @for (cell of cells; track cell.key) {
                  <button type="button" class="board-cell-control" [class]="cellClass(cell)"
                    [class.reachable-cell]="movementMode && isReachableCell(cell)"
                    [class.preview-path-cell]="isPreviewPathCell(cell)"
                    [disabled]="!movementMode || !isReachableCell(cell)"
                    [attr.aria-label]="cellAccessibleLabel(cell)" (click)="previewCell(cell)"></button>
                }
                @for (object of scene.objects; track object.id) {
                  @if (objectIsDiscovered(object)) {
                    <span class="board-object-marker" [class]="'object-' + object.kind" [class.object-open]="objectStatus(object).open"
                      [class.object-activated]="objectStatus(object).activated" [style.left.%]="objectLeft(object.position.column)"
                      [style.top.%]="objectTop(object.position.row)" aria-hidden="true">{{ objectShortLabel(object.kind) }}</span>
                  }
                }
                @if (miniatureCatalog) {
                  @for (entity of scene.entities; track entity.id) {
                    <app-tactical-miniature-token [name]="entity.name" [appearance]="appearanceFor(entity)"
                      [catalog]="miniatureCatalog" [speciesId]="entity.kind === 'character' ? character.species?.id ?? '__unknown_species__' : '__unknown_species__'"
                      [bodyTypeId]="bodyTypeFor(entity)" [size]="entity.size" [position]="entity.position"
                      [cellSizePx]="cellSizePx" [selected]="selectedEntityId === entity.id" [compactIndicators]="true" />
                  }
                }
              </div>
            </div>

            <aside class="board-inspector" aria-label="Elementos da cena">
              <section aria-labelledby="entities-title">
                <h3 id="entities-title">Entidades</h3>
                <p class="inspector-hint">Selecione para destacar no tabuleiro e consultar o alcance.</p>
                <ul class="board-entity-list">
                  @for (entity of scene.entities; track entity.id) {
                    <li><button type="button" class="entity-choice" [class.selected]="selectedEntityId === entity.id"
                      [attr.aria-pressed]="selectedEntityId === entity.id" (click)="selectEntity(entity.id)">
                      <span class="entity-kind" [attr.data-kind]="entity.kind">{{ kindLabel(entity.kind) }}</span>
                      <strong>{{ entity.name }}</strong><small>{{ entity.size }} · célula {{ coordinateLabel(entity.position.column) }}, {{ coordinateLabel(entity.position.row) }}</small>
                    </button></li>
                  }
                </ul>
              </section>
              @if (npcEntities().length) {
                <section class="dialogue-section" aria-labelledby="dialogue-title">
                  <h3 id="dialogue-title">Conversas na cena</h3>
                  <p class="inspector-hint">Aproxime-se para ouvir quem ainda guarda segredos sobre estes lugares.</p>
                  <ul class="npc-dialogue-list">
                    @for (npc of npcEntities(); track npc.id) {
                      <li>
                        <span><strong>{{ npc.name }}</strong><small>{{ npcInteractionStatus(npc) }}</small></span>
                        <button type="button" class="dialogue-action" [disabled]="!canTalkToNpc(npc)"
                          [attr.aria-label]="'Conversar com ' + npc.name" (click)="beginNpcDialogue(npc)">Conversar</button>
                      </li>
                    }
                  </ul>
                  @if (activeNpcDialogue(); as dialogue) {
                    @if (currentNpcDialogueNode(dialogue); as node) {
                      <div class="dialogue-panel" aria-live="polite" aria-atomic="true">
                        <p class="dialogue-speaker">{{ dialogue.speakerName }}</p>
                        <p class="dialogue-line">{{ node.text }}</p>
                        @for (choice of npcDialogueChoices(dialogue); track choice.id) {
                          <button type="button" class="dialogue-choice" (click)="chooseNpcDialogueChoice(dialogue, choice)">{{ choice.label }}</button>
                        }
                        <button type="button" class="dialogue-close" (click)="closeNpcDialogue()">Fechar conversa</button>
                      </div>
                    }
                  }
                  @if (dialogueMessage) { <p class="dialogue-message" role="status" aria-live="polite">{{ dialogueMessage }}</p> }
                </section>
              }
              <section class="investigation-section" aria-labelledby="investigation-title">
                <h3 id="investigation-title">Diário de investigação</h3>
                <p class="inspector-hint">Pistas aparecem apenas depois de descobertas por exploração, conversa ou um teste de perícia.</p>
                @if (!investigationClues().length) { <p class="journal-empty">O caderno ainda não contém evidências.</p> }
                @else {
                  <ol class="clue-list" aria-label="Pistas descobertas">
                    @for (clue of investigationClues(); track clue.id) {
                      <li><strong>{{ clue.title }}</strong><p>{{ clue.text }}</p><small>{{ clueCategoryLabel(clue) }} · {{ clueSourceLabel(clue.id) }}</small></li>
                    }
                  </ol>
                }
                @if (runtime?.investigation.consequence === 'echo-alerted') {
                  <p class="investigation-consequence alert" role="status">A acusação errada ecoou pela cripta. A presença percebeu sua busca; as evidências continuam disponíveis e você pode rever a hipótese.</p>
                } @else if (runtime?.investigation.resolved) {
                  <p class="investigation-consequence resolved" role="status">A hipótese correta rompeu o vínculo. O Eco Sem Nome se dispersa e o sino subterrâneo se cala; a vigília dos mortos volta ao silêncio.</p>
                }
                @if (!runtime?.investigation.resolved) {
                  <h4>Examinar sinais próximos</h4>
                  <ul class="investigation-check-list">
                    @for (check of investigationChecksInScene(); track check.targetId) {
                      <li><button type="button" class="investigation-check" [disabled]="!canAttemptInvestigationCheck(check.targetId)"
                        [attr.aria-label]="check.label + ' · ' + investigationSkillLabel(check.skill) + ' · CD ' + check.difficultyClass"
                        (click)="attemptInvestigationCheck(check.targetId)">{{ check.label }} · {{ investigationSkillLabel(check.skill) }} · CD {{ check.difficultyClass }}</button></li>
                    }
                  </ul>
                  <h4>Formular a dedução</h4>
                  <p class="inspector-hint">Cada categoria só oferece hipóteses sustentadas pelas evidências do diário.</p>
                  <div class="deduction-grid">
                    <label>Identidade
                      <select [value]="selectedHypotheses.identity" (change)="setInvestigationHypothesis('identity', $any($event.target).value)">
                        <option value="">Aguardando pista</option>
                        @for (option of hypothesesFor('identity'); track option.id) { <option [value]="option.id">{{ option.label }}</option> }
                      </select>
                    </label>
                    <label>Motivação
                      <select [value]="selectedHypotheses.motive" (change)="setInvestigationHypothesis('motive', $any($event.target).value)">
                        <option value="">Aguardando pista</option>
                        @for (option of hypothesesFor('motive'); track option.id) { <option [value]="option.id">{{ option.label }}</option> }
                      </select>
                    </label>
                    <label>Localização
                      <select [value]="selectedHypotheses.location" (change)="setInvestigationHypothesis('location', $any($event.target).value)">
                        <option value="">Aguardando pista</option>
                        @for (option of hypothesesFor('location'); track option.id) { <option [value]="option.id">{{ option.label }}</option> }
                      </select>
                    </label>
                  </div>
                  <button type="button" class="deduction-action" [disabled]="!canSubmitInvestigationDeduction()"
                    (click)="submitInvestigationDeduction()">{{ runtime?.investigation.attempts?.length ? 'Rever dedução' : 'Confrontar a hipótese' }}</button>
                }
                @if (investigationMessage) { <p class="investigation-message" role="status" aria-live="polite">{{ investigationMessage }}</p> }
                @if (runtime?.investigation.attempts?.length) {
                  <p class="attempt-count">{{ runtime!.investigation.attempts.length }} {{ runtime!.investigation.attempts.length === 1 ? 'dedução registrada' : 'deduções registradas' }}</p>
                }
              </section>
              <section class="investigation-section progression-section" aria-labelledby="progression-title">
                <h3 id="progression-title">Recompensas e progressão</h3>
                <p>Nível {{ character ? getCharacterLevel(character) : 1 }} · {{ character?.experience ?? 0 }} XP · próximo nível: {{ nextLevelThreshold() }} XP</p>
                @if (rewardMessage) { <p role="status" aria-live="polite">{{ rewardMessage }}</p> }
                @if (canAdvanceLevel()) {
                  <label>Classe a avançar
                    <select [value]="selectedLevelClass" (change)="selectedLevelClass = $any($event.target).value">
                      @for (entry of character?.classProgression ?? []; track entry.classId) {
                        <option [value]="entry.classId">{{ className(entry.classId) }} · nível atual {{ entry.levels }}</option>
                      }
                    </select>
                  </label>
                  <label>PV do novo nível
                    <select [value]="levelHitPointMethod" (change)="levelHitPointMethod = $any($event.target).value">
                      <option value="fixed">Valor fixo do SRD</option><option value="rolled">Rolar dado de vida</option>
                    </select>
                  </label>
                  @if (levelUpNeedsSubclass()) {
                    <label>Subclasse
                      <select [value]="selectedSubclassId" (change)="selectedSubclassId = $any($event.target).value">
                        <option value="">Escolha uma subclasse</option>
                        @for (option of levelUpSubclassOptions(); track option.id) { <option [value]="option.id">{{ option.name }}</option> }
                      </select>
                    </label>
                  }
                  @if (levelUpNeedsASI()) {
                    <p>Ability Score Improvement: escolha +2 em um atributo ou +1 em dois. A alternativa de talento ainda não está ligada à progressão.</p>
                    <label>Primeiro atributo
                      <select [value]="asiFirst" (change)="asiFirst = $any($event.target).value">
                        @for (ability of abilityNames; track ability) { <option [value]="ability">{{ abilityLabel(ability) }}</option> }
                      </select>
                    </label>
                    <label>Distribuição
                      <select [value]="asiMode" (change)="asiMode = $any($event.target).value">
                        <option value="two">+2 no primeiro atributo</option><option value="split">+1 em cada atributo</option>
                      </select>
                    </label>
                    @if (asiMode === 'split') {
                      <label>Segundo atributo
                        <select [value]="asiSecond" (change)="asiSecond = $any($event.target).value">
                          @for (ability of abilityNames; track ability) { <option [value]="ability">{{ abilityLabel(ability) }}</option> }
                        </select>
                      </label>
                    }
                  }
                  <button type="button" class="deduction-action" [disabled]="progressionBusy" (click)="advanceLevel()">Avançar nível</button>
                }
                @if (lastLevelUp; as levelUp) {
                  <p role="status">Nível {{ levelUp.newLevel }}: +{{ levelUp.hitPointGain }} PV máximos e {{ levelUp.hitPointMethod === 'fixed' ? 'valor fixo' : 'dado rolado' }}.</p>
                  @if (levelUp.newlyAvailableClassFeatures.length) {
                    <p>Características liberadas: {{ levelUp.newlyAvailableClassFeatures.join(' · ') }}.</p>
                    @if (levelUp.unsupportedFeatureEffects.length) { <p>Sem execução mecânica nesta versão: {{ levelUp.unsupportedFeatureEffects.join(' · ') }}.</p> }
                    @if (levelUp.partialFeatureEffects.length) { <p>Efeitos parciais, com limites detalhados na ficha: {{ levelUp.partialFeatureEffects.join(' · ') }}.</p> }
                  }
                }
                @if (classFeatureStatus().length) {
                  <ul class="class-feature-status-list" aria-label="Características de classe até o nível 2">
                    @for (feature of classFeatureStatus(); track feature.classId + ':' + feature.feature) {
                      <li><strong>{{ feature.feature }}</strong> · {{ feature.status === 'supported' ? 'Executável' : feature.status === 'partial' ? 'Parcial' : 'Indisponível' }}: {{ feature.reason }}</li>
                    }
                  </ul>
                }
              </section>
      <section class="movement-section" aria-labelledby="movement-title">
                <h3 id="movement-title">Movimento</h3>
                <p class="inspector-hint">Deslocamento efetivo: {{ effectiveMovementFeet() }} pés. Diagonais custam 5 pés; terreno difícil custa o dobro.</p>
                @if (!movementMode) {
                  <button class="movement-action" type="button" [disabled]="effectiveMovementFeet() <= 0" (click)="beginMovement()">Mover {{ character.name }}</button>
                } @else {
                  <p class="inspector-hint">Células destacadas estão alcançáveis. Toque/clique em uma célula ou escolha um destino.</p>
                  <ul class="destination-list" aria-label="Destinos alcançáveis">
                    @for (candidate of visibleReachablePositions(); track destinationKey(candidate)) {
                      <li><button type="button" class="destination-choice" [class.selected]="isPreview(candidate)"
                        (click)="previewMovement(candidate)">Célula {{ destinationLabel(candidate) }} · custo {{ candidate.movementCostFeet }} pés</button></li>
                    }
                  </ul>
                  @if (reachablePositions.length > 8) {
                    <button type="button" class="show-destinations" (click)="showAllDestinations = !showAllDestinations">
                      {{ showAllDestinations ? 'Mostrar destinos próximos' : 'Mostrar todas as ' + reachablePositions.length + ' células' }}
                    </button>
                  }
                  <div class="movement-preview" aria-live="polite" [hidden]="!preview">
                    <strong>Prévia: {{ preview?.distanceTravelledFeet }} pés percorridos</strong>
                    <span>Alcance geométrico {{ preview?.geometricDistanceFeet }} pés · custo {{ preview?.movementCostFeet }} pés · restam {{ preview?.remainingMovementFeet }} pés</span>
                    <span>Percurso: {{ preview ? pathLabel(preview) : '' }}</span>
                    <button class="movement-action" type="button" [disabled]="!preview" (click)="confirmMovement()">Confirmar movimento</button>
                  </div>
                  <button class="movement-cancel" type="button" (click)="cancelMovement()">Cancelar</button>
                }
              </section>
              @if (hasF11Encounter()) {
                <section class="combat-section" aria-labelledby="combat-title">
                  <h3 id="combat-title">Combate</h3>
                  @if (!runtime?.combat) {
                    <p class="inspector-hint">Escolha um dos perfis auditados para este encontro. Ataques, resistências e imunidades vêm do catálogo.</p>
                    <label class="combat-creature-choice">Adversário
                      <select [value]="selectedCreatureId" (change)="selectCombatCreature($any($event.target).value)">
                        @for (creature of supportedCombatCreatures; track creature.id) {
                          <option [value]="creature.id">{{ creature.name }}</option>
                        }
                      </select>
                    </label>
                    <button class="combat-action" type="button" [disabled]="!canStartCombat()" (click)="beginCombat()">Iniciar combate</button>
                  } @else {
                    <p class="combat-status" role="status" aria-live="polite">{{ combatStatusLabel() }}</p>
                    @if (runtime.combat.status === 'active') {
                      <p class="combat-current">Rodada {{ runtime.combat.round }} · turno de {{ combatActorName(currentCombatActor()) }}</p>
                      <ol class="initiative-list" aria-label="Ordem de iniciativa">
                        @for (entry of runtime.combat.initiative; track entry.actorId) {
                          <li [class.active-turn]="currentCombatActor() === entry.actorId">
                            <span>{{ combatActorName(entry.actorId) }}</span><strong>{{ entry.total }}</strong>
                          </li>
                        }
                      </ol>
                      @if (currentCombatActor() === 'player') {
                        <p class="combat-resources">Ação {{ combatResource('actionAvailable') ? 'disponível' : 'usada' }} · Ação bônus {{ combatResource('bonusActionAvailable') ? 'disponível' : 'usada' }} · Reação {{ combatResource('reactionAvailable') ? 'disponível' : 'usada' }} · Deslocamento {{ combatResource('movementRemainingFeet') }} pés</p>
                        @for (attack of playerCombatAttacks(); track attack.id) {
                          <button class="combat-action" type="button" [disabled]="!canUseAttack(attack.id)"
                            (click)="attackWith(attack.id)">Atacar {{ combatTargetName() }} com {{ attack.name }}</button>
                          @if (attack.bonusActionDamage) {
                            <button class="combat-action combat-secondary" type="button" [disabled]="!canUseBonusAttack(attack.id)"
                              (click)="attackWithBonus(attack.id)">Ataque bônus com {{ attack.name }}</button>
                          }
                        }
                        <div class="combat-action-grid">
                          <button class="combat-action combat-secondary" type="button" [disabled]="!canUseAction()" (click)="useAction('dash')">Disparada</button>
                          <button class="combat-action combat-secondary" type="button" [disabled]="!canUseAction()" (click)="useAction('disengage')">Desengajar</button>
                          <button class="combat-action combat-secondary" type="button" [disabled]="!canUseAction()" (click)="useAction('dodge')">Esquivar</button>
                          @if (canUseBonusDisengage()) { <button class="combat-action combat-secondary" type="button" (click)="useBonusDisengage()">Desengajar (ação bônus)</button> }
                          @if (canUseBonusDash()) { <button class="combat-action combat-secondary" type="button" (click)="useBonusDash()">Disparada (ação bônus · Ladino)</button> }
                          @if (actionSurgeStatus().maximum > 0) {
                            <p class="inspector-hint">Action Surge · usos {{ actionSurgeStatus().uses }}/{{ actionSurgeStatus().maximum }} · {{ actionSurgeStatus().reason }}</p>
                            <button class="combat-action combat-secondary" type="button" [disabled]="!canUseActionSurge()" (click)="useActionSurge()">Usar Action Surge</button>
                          }
                        </div>
                        <button class="combat-action combat-end-turn" type="button" (click)="endPlayerTurn()">Encerrar turno</button>
                        @if (canEscapeCombat()) { <button class="combat-action combat-secondary" type="button" (click)="escapeCombatNow()">Fugir pela saída aberta</button> }
                      } @else {
                        <p class="inspector-hint">O adversário procura se aproximar e usa um ataque disponível. O turno solo é resolvido ao avançar.</p>
                        <button class="combat-action" type="button" (click)="resolveOpponentTurn()">Resolver turno do adversário</button>
                      }
                    }
                    <p class="combat-message" role="status" aria-live="polite">{{ combatMessage }}</p>
                    <section class="combat-history" aria-label="Histórico de combate">
                      <h4>Histórico</h4>
                      <ol tabindex="0">@for (event of combatHistory(); track event.commandId) { <li>{{ combatEventLabel(event) }}</li> }</ol>
                    </section>
                  }
                </section>
              }
              @if (character.spellSelections?.length) {
                <section class="combat-section" aria-labelledby="adventure-spells-title">
                  <h3 id="adventure-spells-title">Magias da aventura</h3>
                  <p class="inspector-hint">Magias fora do recorte executável exibem o motivo e não podem ser conjuradas.</p>
                  @if (runtime?.actors?.['player']?.concentration; as concentration) {
                    <p class="combat-resources" role="status">Concentração: {{ concentration.source.name }} em {{ combatActorName(concentration.targetId) }} · expira no minuto {{ concentration.expiresAtMinute }} do jogo.</p>
                  }
                  <ul class="board-object-list">
                    @for (spell of adventureSpells(); track spell.id + ':' + $index) {
                      <li class="interactive-object">
                        <div class="object-copy"><strong>{{ spell.name }}</strong>
                          <small>{{ spell.available ? spellEffectLabel(spell.effect) + ' · ' + (spell.castingTime === 'bonus-action' ? 'ação bônus' : 'ação') + ' · alcance ' + spell.rangeFeet + ' pés' + (spell.concentration ? ' · concentração · ' + spell.duration : '') : spell.reason }}</small>
                          @if (spell.available) { <button type="button" class="object-action" [disabled]="!canCastSpell(spell.id)"
                            (click)="castSpell(spell.id)">Conjurar em {{ spellTargetName(spell.id) }}</button> }
                        </div>
                      </li>
                    }
                  </ul>
                </section>
              }
              @if (adventureFeatures().length) {
                <section class="combat-section" aria-labelledby="adventure-features-title">
                  <h3 id="adventure-features-title">Características de combate</h3>
                  @for (feature of adventureFeatures(); track feature.id) {
                    <p class="inspector-hint">{{ feature.name }} · usos {{ feature.uses }}/{{ feature.maximum }} · {{ feature.reason }}</p>
                    <button type="button" class="object-action" [disabled]="!canUseSecondWind()" (click)="useSecondWind()">Usar Second Wind</button>
                  }
                </section>
              }
              <section class="reach-section" aria-labelledby="reach-title">
                <h3 id="reach-title">Alcance geométrico</h3>
                <ul class="reach-list">
                  @for (entity of otherEntities(); track entity.id) {
                    <li>{{ entity.name }}: {{ reachTo(entity).distanceFeet }} pés{{ reachTo(entity).adjacent ? ' · adjacente' : '' }}</li>
                  }
                </ul>
              </section>
              <section class="object-section" aria-labelledby="objects-title">
                <h3 id="objects-title">Objetos da cena</h3>
                <p class="inspector-hint">Aproxime-se dos elementos. Testes usam atributos, perícias e condições do personagem.</p>
                <ul class="board-object-list">@for (object of scene.objects; track object.id) {
                  <li class="interactive-object" [class.object-selected]="selectedObjectId === object.id">
                    <span class="object-swatch" [class]="'object-' + object.kind" aria-hidden="true"></span>
                    <div class="object-copy"><strong>{{ objectIsDiscovered(object) ? object.name : 'Sinal não descoberto' }}</strong>
                      <small>{{ objectIsDiscovered(object) ? objectKindLabel(object.kind) : 'Elemento oculto' }} · {{ objectReach(object).distanceFeet }} pés · {{ objectInteractionAccessibility(object) }}</small>
                      @if (objectStatus(object).open) { <small class="object-state">Aberto</small> }
                      @else if (objectStatus(object).activated) { <small class="object-state">Ativado</small> }
                      @else if (objectStatus(object).investigated) { <small class="object-state">Investigado</small> }
                      @else if (objectIsDiscovered(object)) { <small class="object-state">Descoberto</small> }
                      @for (action of availableObjectActions(object); track action.id) {
                        <button type="button" class="object-action" [disabled]="!canPerformObjectAction(object, action)"
                          (click)="performObjectAction(object, action)">
                          {{ action.label }} · {{ action.check ? checkLabel(action) : 'ação direta' }}
                        </button>
                      }
                    </div>
                  </li>
                }</ul>
              </section>
            </aside>
          </div>

          <footer class="board-legend" aria-label="Legenda do terreno">
            <span><i class="legend-floor"></i>Piso</span><span><i class="legend-moss"></i>Musgo</span>
            <span><i class="legend-water"></i>Água rasa</span><span><i class="legend-stone"></i>Pedra</span>
            <span><i class="legend-wall"></i>Obstáculo</span>
          </footer>
          @if (!miniatureCatalog) { <p class="board-art-note">A composição das miniaturas não carregou; a cena e os dados de ocupação continuam disponíveis.</p> }
          @else if (hasMissingMiniatureArtwork()) { <p class="board-art-note">ARTE indica ilustração pendente. Os tokens mantêm a escala e a ocupação mesmo sem artes definitivas.</p> }
          <p class="board-status" role="status" aria-live="polite">{{ explorationMessage || movementMessage || (scene.entities.length + ' entidades; ' + (sceneIssues.length ? 'há inconsistências na cena.' : 'ocupação validada.')) }}</p>
        </section>
      }
    </main>
  `,
  styleUrl: './adventure-board-page.css',
})
export class AdventureBoardPage implements OnInit, OnDestroy {
  readonly adventureDefinition = HOLLOW_BELL_ADVENTURE;
  campaignProgress?: AdventureCampaignState;
  private readonly route = inject(ActivatedRoute);
  private readonly characters = inject(CharacterService);
  private readonly campaignStorage = inject(AdventureCampaignStorageService);
  private readonly catalogData = inject(CatalogDataService);
  private readonly miniatureCatalogs = inject(MiniatureCatalogService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly zone = inject(NgZone);
  private resizeObserver?: ResizeObserver;
  private observedGrid?: HTMLElement;
  private gridElement?: HTMLElement;

  @ViewChild('boardGrid') set boardGrid(reference: ElementRef<HTMLElement> | undefined) {
    const grid = reference?.nativeElement;
    if (!grid || grid === this.observedGrid) return;
    this.resizeObserver?.disconnect();
    this.gridElement = grid;
    this.observedGrid = grid;
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.measureGrid());
      this.resizeObserver.observe(grid);
    }
    if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(() => this.measureGrid());
    setTimeout(() => this.measureGrid(), 0);
  }

  readonly sceneOptions = ADVENTURE_BOARD_SCENES;
  characterId = '';
  character?: CharacterRecord;
  scene?: AdventureBoardScene;
  runtime?: AdventureRuntimeState;
  private runtimeByScene: Record<string, AdventureRuntimeState> = {};
  private campaignAccountScope = '';
  private campaignId = '';
  private campaignStorageReady = false;
  private finishingCampaign = false;
  campaignSaveMessage = 'O progresso é salvo automaticamente.';
  campaignSaveError = '';
  private dialogueProgress: AdventureDialogueProgress = createAdventureDialogueProgress();
  private investigationProgress: AdventureInvestigationProgress = createAdventureInvestigationProgress();
  selectedHypotheses: InvestigationHypotheses = { identity: '', motive: '', location: '' };
  private runtimeSequence = 0;
  exploration?: AdventureExplorationState;
  private explorationByScene: Record<string, AdventureExplorationState> = {};
  speciesIndex?: CatalogFile;
  combatCatalogIndex?: CharacterCatalogIndex;
  readonly supportedCombatCreatures = [
    { id: 'monsters.goblin-minion', name: 'Goblin Minion' },
    { id: 'monsters.skeleton', name: 'Skeleton' },
    { id: 'monsters.zombie', name: 'Zombie' },
  ];
  selectedCreatureId = 'monsters.goblin-minion';
  miniatureCatalog?: MiniatureCatalog;
  private readonly miniatureAppearances = new WeakMap<BoardEntity, {
    character?: CharacterRecord;
    catalog?: MiniatureCatalog;
    appearance: CharacterMiniatureAppearance;
  }>();
  loading = true;
  error = '';
  selectedEntityId = 'player';
  cellSizePx = 48;
  cells: BoardCellView[] = [];
  sceneIssues: ReturnType<typeof inspectAdventureBoardScene> = [];
  movementMode = false;
  reachablePositions: BoardMovementPath[] = [];
  showAllDestinations = false;
  preview?: BoardMovementPath;
  movementMessage = '';
  explorationMessage = '';
  dialogueMessage = '';
  investigationMessage = '';
  rewardMessage = '';
  selectedLevelClass = '';
  levelHitPointMethod: 'fixed' | 'rolled' = 'fixed';
  readonly abilityNames = ABILITY_NAMES;
  get campaignGuidance():{topicId:string;title:string;summary:string;body:string}{
    if(this.campaignProgress?.status==='success')return{topicId:'adventure.completed',title:'A aventura foi concluída',summary:'O resultado ficou salvo e pode ser consultado ao voltar.',body:'A experiência e as recompensas registradas aparecem na ficha, em progressão e inventário. Este save local mantém o desfecho para consulta; não é um backup transferível.'};
    if(this.campaignProgress?.status==='failure')return{topicId:'adventure.interrupted',title:'Desfecho registrado',summary:'O diário e o estado interrompido foram salvos para consulta.',body:'Você pode rever as pistas e a ficha. O runtime atual não reabre o combate encerrado nem oferece uma retentativa segura neste checkpoint. Essa recuperação não está disponível nesta etapa; as pistas e o resultado continuam preservados.'};
    if(this.runtime?.combat?.status==='active')return{topicId:'adventure.combat-guidance',title:'Acompanhar o combate',summary:'A iniciativa mostra quem age agora e o que ainda cabe no seu turno.',body:'Veja a ordem e os recursos disponíveis antes de escolher. Você pode se deslocar e então usar uma ação ou opção indicada pela ficha. O tabuleiro faz o teste de ataque e registra o resultado; não repita essa rolagem na mesa livre.'};
    return{topicId:'adventure.exploration-guidance',title:'Investigar a cena',summary:'Converse, examine o que está ao alcance e acompanhe as pistas no diário.',body:'Um teste solicitado pelo tabuleiro usa os valores da ficha e registra o resultado e seus efeitos. Uma falha descreve essa tentativa e não apaga pistas já descobertas. O checkpoint da campanha oficial é salvo nesta conta local e pode ser retomado pela biblioteca.'};
  }
  get campaignStateLabel():string{return this.campaignProgress?.status==='success'?'Concluída':this.campaignProgress?.status==='failure'?'Interrompida · desfecho registrado':'Em andamento · checkpoint local'}
  get campaignNextAction():string{if(this.campaignProgress?.status==='success')return'Confira XP, moedas e equipamento na ficha.';if(this.campaignProgress?.status==='failure')return'O resultado está preservado; uma retentativa não está disponível neste runtime.';if(this.runtime?.combat?.status==='active')return'Confira o turno atual e escolha uma opção disponível.';if(this.runtime?.investigation.resolved)return'Continue pelos objetivos pendentes listados acima.';if(!this.investigationClues().length)return'Converse com personagens e examine elementos próximos para encontrar pistas.';return'Revise o Diário de investigação e escolha ações sustentadas pelas pistas reunidas.'}
  asiMode: 'two' | 'split' = 'two';
  asiFirst: AbilityName = 'strength';
  asiSecond: AbilityName = 'constitution';
  selectedSubclassId = '';
  progressionBusy = false;
  lastLevelUp?: LevelUpResult;
  combatMessage = '';
  selectedObjectId = '';
  private interactionSequence = 0;
  private combatSequence = 0;
  /** Replaceable random source keeps the component deterministic in unit tests. */
  interactionRandom: () => number = Math.random;
  combatRandom: () => number = Math.random;

  async ngOnInit(): Promise<void> {
    this.characterId = this.route.snapshot.paramMap.get('id') ?? '';
    try {
      const [character, catalogBundle, miniatureCatalog] = await Promise.all([
        this.characters.getById(this.characterId), this.catalogData.loadBundle(), this.miniatureCatalogs.load().catch(() => undefined),
      ]);
      if (!character || !['complete', 'in-adventure'].includes(character.status)) throw new Error('Personagem concluído não encontrado nesta conta.');
      this.character = character;
      this.combatCatalogIndex = { manifest: catalogBundle.manifest, catalogs: catalogBundle.catalogs };
      this.speciesIndex = catalogBundle.catalogs.get('species');
      this.miniatureCatalog = miniatureCatalog;
      const scope = this.campaignStorage.activeScope();
      if (!scope) throw new Error('Entre na sua conta para abrir uma aventura.');
      this.campaignAccountScope = scope;
      this.campaignId = campaignIdForCharacter(character.id);
      const loaded = this.campaignStorage.load(character.id, HOLLOW_BELL_ADVENTURE.id, this.sceneOptions);
      if (loaded.status === 'invalid' || loaded.status === 'incompatible') throw new Error(loaded.message);
      if (loaded.status === 'valid') {
        const savedCampaignStatus = loaded.save.runtimeByScene[loaded.save.currentSceneId].campaign?.status;
        if (savedCampaignStatus === 'active' && character.status === 'complete' && !character.campaignId) {
          this.character = await this.characters.beginAdventure(character.id, loaded.save.campaignId);
        }
        const activeLinkMatches = character.status === 'in-adventure' && character.campaignId === loaded.save.campaignId;
        const recoveredLinkMatches = this.character?.status === 'in-adventure' && this.character.campaignId === loaded.save.campaignId;
        const terminalSaveMatches = character.status === 'complete' && character.campaignId === undefined
          && savedCampaignStatus !== 'active';
        if (!activeLinkMatches && !recoveredLinkMatches && !terminalSaveMatches) {
          throw new Error('A campanha salva não corresponde ao vínculo atual do personagem; o save foi preservado.');
        }
        this.restoreCampaign(loaded.save);
        this.campaignStorageReady = true;
        this.selectScene(loaded.save.currentSceneId);
        this.campaignSaveMessage = `Campanha retomada · checkpoint de ${new Date(loaded.save.savedAt).toLocaleString('pt-BR')}.`;
        this.reconcileCharacterSnapshot();
      } else {
        if (character.status === 'in-adventure') throw new Error('O personagem está vinculado a uma campanha, mas o save não foi encontrado. Nenhum progresso será reiniciado.');
        this.selectScene(this.sceneOptions[0].id);
        this.campaignStorageReady = true;
        this.persistCampaignCheckpoint();
        if (this.campaignSaveError) throw new Error(this.campaignSaveError);
        this.character = await this.characters.beginAdventure(character.id, this.campaignId);
        this.persistCampaignCheckpoint();
      }
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Não foi possível carregar a cena.';
    } finally {
      this.loading = false;
      this.changeDetector.detectChanges();
    }
  }

  ngOnDestroy(): void { this.resizeObserver?.disconnect(); }

  private restoreCampaign(save: AdventureCampaignSaveV1): void {
    this.runtimeByScene = structuredClone(save.runtimeByScene);
    this.explorationByScene = structuredClone(save.explorationByScene);
    this.campaignProgress = structuredClone(save.runtimeByScene[save.currentSceneId].campaign);
    this.dialogueProgress = structuredClone(save.runtimeByScene[save.currentSceneId].dialogue);
    this.investigationProgress = structuredClone(save.runtimeByScene[save.currentSceneId].investigation);
    this.selectedHypotheses = structuredClone(save.selectedHypotheses);
    this.selectedCreatureId = save.selectedCreatureId;
    const events = Object.values(this.runtimeByScene).flatMap((runtime) => runtime.events);
    this.runtimeSequence = events.length + 1;
    this.interactionSequence = events.length + Object.values(this.explorationByScene).reduce((sum, state) => sum + state.events.length, 0) + 1;
    this.combatSequence = events.filter((event) => event.kind.startsWith('combat-')).length + 1;
  }

  private reconcileCharacterSnapshot(): void {
    if (!this.character) return;
    for (const runtime of Object.values(this.runtimeByScene)) {
      const actor = runtime.actors['player'];
      actor.conditions = { ...structuredClone(this.character.conditions), creatureId: 'player' };
      if (this.character.hitPoints) actor.hitPoints = structuredClone(this.character.hitPoints);
      actor.inventory = structuredClone(this.character.inventory);
      actor.spellSelections = structuredClone(this.character.spellSelections ?? []);
      if (actor.restProfile) actor.restProfile.resources = this.adventureResourceSnapshot();
    }
    this.runtime = this.runtimeByScene[this.scene?.id ?? ''];
    if (this.runtime && this.scene) this.runtime.scene = structuredClone(this.scene);
    this.persistCampaignCheckpoint();
  }

  private persistCampaignCheckpoint(): void {
    if (!this.campaignStorageReady || !this.character || !this.scene || !this.runtime || !this.exploration) return;
    this.runtimeByScene[this.scene.id] = this.runtime;
    this.explorationByScene[this.scene.id] = this.exploration;
    const save: AdventureCampaignSaveV1 = {
      schemaVersion: 1, campaignId: this.campaignId, adventureId: HOLLOW_BELL_ADVENTURE.id,
      characterId: this.character.id, characterUpdatedAt: this.character.updatedAt, savedAt: new Date().toISOString(),
      currentSceneId: this.scene.id, selectedCreatureId: this.selectedCreatureId,
      runtimeByScene: structuredClone(this.runtimeByScene), explorationByScene: structuredClone(this.explorationByScene),
      selectedHypotheses: structuredClone(this.selectedHypotheses),
    };
    try {
      this.campaignStorage.save(this.campaignAccountScope, save, this.sceneOptions);
      this.campaignSaveError = '';
      this.campaignSaveMessage = `Salvamento automático ativo · ${new Date(save.savedAt).toLocaleTimeString('pt-BR')}.`;
    } catch (error) {
      this.campaignSaveError = error instanceof Error ? error.message : 'Não foi possível salvar o progresso da aventura.';
    }
  }

  selectScene(sceneId: string): void {
    if (this.runtime?.combat?.status === 'active' && this.scene?.id !== sceneId) return;
    const source = this.sceneOptions.find((item) => item.id === sceneId);
    if (!source || !this.character) return;
    if (sceneId === 'scene.sunken-crypt' && this.selectedCreatureId === 'monsters.goblin-minion') this.selectedCreatureId = 'monsters.skeleton';
    const playerSize = this.characterSize();
    this.scene = this.runtimeByScene[source.id] ? structuredClone(this.runtimeByScene[source.id].scene) : {
      ...structuredClone(source),
      entities: source.entities.map((entity) => entity.id === 'player'
        ? { ...entity, name: this.character!.name, size: playerSize }
        : structuredClone(entity)),
    };
    const runtimeActors: AdventureRuntimeActor[] = [{ id: 'player', conditions: { ...structuredClone(this.character.conditions), creatureId: 'player' },
      ...(this.character.hitPoints ? { hitPoints: structuredClone(this.character.hitPoints) } : {}),
      inventory: structuredClone(this.character.inventory), spellSelections: structuredClone(this.character.spellSelections ?? []),
      ...(this.character.hitPoints && this.character.abilities ? { restProfile: { abilities: structuredClone(this.character.abilities),
        resources: this.adventureResourceSnapshot(), abilityReductions: structuredClone(this.character.restProgress?.abilityReductions ?? []),
        hitPointMaximumReductions: structuredClone(this.character.restProgress?.hitPointMaximumReductions ?? []),
        lastLongRestCompletedAt: this.character.restProgress?.lastLongRestCompletedAt ?? null,
        appliedRestIds: structuredClone(this.character.restProgress?.appliedRestIds ?? []) } } : {}) }];
    if (this.scene.entities.some((entity) => entity.id === 'goblin-minion')) runtimeActors.push({ id: 'goblin-minion',
      conditions: createConditionState('goblin-minion'), hitPoints: createCreatureHitPointTrack(7) });
    this.runtime = this.runtimeByScene[source.id] ?? createAdventureRuntimeState(`adventure:${this.character.id}`, this.scene, runtimeActors,
      this.character.restProgress?.elapsedMinutes ?? 0);
    this.campaignProgress ??= structuredClone(this.runtime.campaign);
    if (this.campaignProgress) this.runtime.campaign = structuredClone(this.campaignProgress);
    this.runtime.dialogue = structuredClone(this.dialogueProgress);
    this.runtime.investigation = structuredClone(this.investigationProgress);
    if (this.runtime.combat?.status !== 'active') {
      this.runtime.actors['player'].conditions = { ...structuredClone(this.character.conditions), creatureId: 'player' };
      if (this.character.hitPoints) this.runtime.actors['player'].hitPoints = structuredClone(this.character.hitPoints);
      this.runtime.actors['player'].inventory = structuredClone(this.character.inventory);
    }
    this.runtimeByScene[this.scene.id] = this.runtime;
    this.exploration = this.explorationByScene[this.scene.id] ?? createAdventureExplorationState(this.scene);
    this.explorationByScene[this.scene.id] = this.exploration;
    this.cells = this.makeCells(this.scene);
    this.sceneIssues = inspectAdventureBoardScene(this.scene);
    this.endMovement();
    this.selectedObjectId = '';
    this.explorationMessage = '';
    this.combatMessage = '';
    if (!this.scene.entities.some((entity) => entity.id === this.selectedEntityId)) this.selectedEntityId = 'player';
    this.measureGrid();
    this.recordCampaignSignal(source.id === 'scene.moonlit-grove' ? 'scene-grove' : 'scene-crypt', `scene:${source.id}`);
    this.persistCampaignCheckpoint();
  }

  selectEntity(entityId: string): void { this.selectedEntityId = entityId; this.endMovement(); }

  canStartCombat(): boolean {
    return !!this.character?.hitPoints && this.character.hitPoints.current > 0 && !this.character.hitPoints.dead
      && !!this.combatCatalogIndex && !!this.runtime?.actors['goblin-minion'] && this.runtime.combat?.status !== 'active';
  }

  selectCombatCreature(creatureId: string): void {
    if (this.supportedCombatCreatures.some((item) => item.id === creatureId)) {
      this.selectedCreatureId = creatureId;
      this.persistCampaignCheckpoint();
    }
  }

  hasF11Encounter(): boolean { return !!this.scene?.entities.some((entity) => entity.id === 'goblin-minion'); }

  async beginCombat(): Promise<void> {
    if (!this.canStartCombat() || !this.runtime || !this.character || !this.combatCatalogIndex) return;
    try {
      const record = this.combatCatalogIndex.catalogs.get('monsters')?.records.find((item) => item.id === this.selectedCreatureId);
      if (!record) throw new Error('O perfil auditado da criatura não foi carregado.');
      const creature = buildSupportedCreature(record, 'goblin-minion');
      const player = buildCharacterCombatant(this.character, this.combatCatalogIndex);
      const encounter = structuredClone(this.runtime);
      const actor = encounter.actors['goblin-minion'];
      if (!actor) throw new Error('O ator da criatura não está inicializado no runtime.');
      actor.hitPoints = createCreatureHitPointTrack(creature.hitPoints);
      actor.conditions.creatureId = 'goblin-minion';
      const boardEntity = encounter.scene.entities.find((entity) => entity.id === 'goblin-minion');
      const creatureSize = record.mechanics['size'];
      if (!boardEntity || !creatureSize || typeof creatureSize !== 'object' || !('name' in creatureSize)
        || typeof creatureSize.name !== 'string') throw new Error('Tamanho da criatura não passou pela validação do catálogo.');
      boardEntity.size = creatureSize.name as typeof boardEntity.size;
      boardEntity.name = record.name;
      const result = startCombat(encounter, [player, creature.combatant], this.nextCombatCommand('start'), this.combatRandom);
      this.endMovement(); this.selectedEntityId = 'goblin-minion';
      await this.commitCombatState(result.state);
      this.combatMessage = `Iniciativa: ${result.result.map((item) => `${this.combatActorName(item.actorId)} ${item.total}`).join(' · ')}.`;
      await this.resolveHostileTurnsUntilPlayer();
    } catch (error) { this.combatMessage = error instanceof Error ? error.message : 'Não foi possível iniciar o combate.'; }
  }

  currentCombatActor(): string | undefined { return this.runtime ? getCombatTurnActor(this.runtime) : undefined; }
  combatActorName(actorId: string | undefined): string {
    if (!actorId) return 'combate encerrado';
    return this.runtime?.combat?.participants[actorId]?.name ?? this.scene?.entities.find((entity) => entity.id === actorId)?.name ?? actorId;
  }

  combatStatusLabel(): string {
    const status = this.runtime?.combat?.status;
    return status === 'active' ? 'Combate em andamento' : status === 'victory' ? 'Vitória: todos os adversários foram derrotados.'
      : status === 'defeat' ? 'Derrota: o grupo não pode continuar.' : status === 'escaped' ? 'Combate encerrado por fuga.' : '';
  }

  combatResource(field: 'actionAvailable' | 'bonusActionAvailable' | 'reactionAvailable' | 'movementRemainingFeet'): boolean | number {
    return this.runtime?.combat?.turnResources['player']?.[field] ?? (field === 'movementRemainingFeet' ? 0 : false);
  }

  playerCombatAttacks() { return this.runtime?.combat?.participants['player']?.attacks ?? []; }

  adventureSpells() {
    if (!this.character || !this.combatCatalogIndex) return [];
    const spellSelections = this.runtime?.actors['player']?.spellSelections ?? this.character.spellSelections;
    return getAdventureSpellAvailability({ ...this.character, spellSelections }, this.combatCatalogIndex.catalogs.get('spells')?.records ?? [],
      this.runtime?.actors['player']?.restProfile?.resources ?? this.character.resources);
  }

  adventureFeatures() {
    if (!this.character) return [];
    return getAdventureFeatureAvailability(this.character, this.runtime?.actors['player']?.restProfile?.resources ?? this.adventureResourceSnapshot());
  }

  spellEffectLabel(effect: AdventureSpellAvailability['effect']): string {
    switch (effect) {
      case 'spell-attack-damage': return 'ataque mágico e dano';
      case 'save-damage': return 'salvaguarda e dano';
      case 'healing': return 'cura';
      case 'concentration-mark': return 'marca concentrada';
      default: return 'efeito indisponível';
    }
  }

  canUseSecondWind(): boolean {
    const feature = this.adventureFeatures().find((entry) => entry.id === 'second-wind');
    const hp = this.runtime?.actors['player']?.hitPoints;
    const combat = this.runtime?.combat;
    return !!feature?.available && !!hp && hp.current > 0 && hp.current < hp.maximum
      && (!combat || combat.status !== 'active' || getCombatTurnActor(this.runtime!) === 'player'
        && combat.turnResources['player']?.bonusActionAvailable === true && this.canActInCombat('player'));
  }

  async useSecondWind(): Promise<void> {
    if (!this.canUseSecondWind() || !this.runtime || !this.character) return;
    try {
      const result = useAdventureSecondWind(this.runtime, this.character, 'player', this.nextCombatCommand('second-wind'), this.combatRandom);
      await this.commitCombatState(result.state);
      this.combatMessage = `Second Wind: ${result.result.healed} PV restaurados · ${result.result.usesRemaining} uso(s) restante(s).`;
      this.changeDetector.detectChanges();
    } catch (error) { this.combatMessage = error instanceof Error ? error.message : 'Second Wind indisponível.'; this.changeDetector.detectChanges(); }
  }

  spellTargetName(spellId?: string): string {
    if (spellId && this.adventureSpells().find((spell) => spell.id === spellId)?.effect === 'healing') return this.character?.name ?? 'personagem';
    if (!this.runtime) return this.character?.name ?? 'personagem';
    return this.runtime.combat?.status === 'active' ? this.combatTargetName() : this.character?.name ?? 'personagem';
  }

  canCastSpell(spellId: string): boolean {
    const spell = this.adventureSpells().find((entry) => entry.id === spellId);
    if (!spell?.available || !this.runtime || !this.character) return false;
    if (this.runtime.combat?.status !== 'active') return spell.effect === 'healing' && spellId !== ''
      && (this.runtime.actors['player']?.hitPoints?.current ?? 0) < (this.runtime.actors['player']?.hitPoints?.maximum ?? 0);
    const resources = this.runtime.combat.turnResources['player'];
    return getCombatTurnActor(this.runtime) === 'player' && this.canActInCombat('player')
      && (spell.castingTime === 'action' ? resources.actionAvailable : resources.bonusActionAvailable)
      && (spell.effect === 'healing' ? this.runtime.actors['player'].hitPoints!.current < this.runtime.actors['player'].hitPoints!.maximum
        : this.isSpellTargetInRange(this.combatTargetId(), spell.rangeFeet ?? 0));
  }

  async castSpell(spellId: string): Promise<void> {
    if (!this.canCastSpell(spellId) || !this.runtime || !this.character || !this.combatCatalogIndex) return;
    const targetId = this.runtime.combat?.status === 'active' && this.adventureSpells().find((spell) => spell.id === spellId)?.effect !== 'healing'
      ? this.combatTargetId() : 'player';
    try {
      const result = castAdventureSpell(this.runtime, this.character, this.combatCatalogIndex.catalogs.get('spells')?.records ?? [],
        'player', { spellId, targetId }, this.nextCombatCommand('spell'), this.combatRandom);
      await this.commitCombatState(result.state);
      this.combatMessage = this.spellMessage(result.result);
      this.changeDetector.detectChanges();
    } catch (error) { this.combatMessage = error instanceof Error ? error.message : 'Conjuração inválida.'; this.changeDetector.detectChanges(); }
  }

  private spellMessage(result: AdventureSpellResolution): string {
    if (result.attack) return `${result.spellName}: ${result.attack.hit ? 'acerto' : 'erro'} mágico${result.attack.rollMode === 'disadvantage' ? ' com desvantagem' : result.attack.rollMode === 'advantage' ? ' com vantagem' : ''} (${result.attack.total} contra CA ${result.attack.targetArmorClass})${result.damage ? ` · ${result.damage.applied} ${result.damage.damageType}` : ''}.`;
    if (result.save) return `${result.spellName}: salvaguarda ${result.save.ability} ${result.save.total} contra CD ${result.save.dc} (${result.save.success ? 'sucesso' : 'falha'})${result.damage ? ` · ${result.damage.applied} ${result.damage.damageType}` : ''}.`;
    if (result.effect === 'concentration-mark') return `${result.spellName}: concentração em ${this.combatActorName(result.targetId)} até o minuto ${this.runtime?.actors[result.actorId]?.concentration?.expiresAtMinute ?? ''} do jogo.`;
    return `${result.spellName}: ${result.healing?.restored ?? 0} PV restaurados em ${this.combatActorName(result.targetId)}${result.freeCasting ? ' · conjuração gratuita' : result.slot ? ` · espaço de ${result.slot.circle}º círculo` : ''}.`;
  }

  combatTargetId(): string {
    const combat = this.runtime?.combat;
    if (!combat) return '';
    const selected = combat.participants[this.selectedEntityId];
    if (selected?.team === 'hostile' && (this.runtime?.actors[this.selectedEntityId]?.hitPoints?.current ?? 0) > 0) return this.selectedEntityId;
    return combat.initiativeOrder.find((id) => combat.participants[id].team === 'hostile'
      && (this.runtime?.actors[id]?.hitPoints?.current ?? 0) > 0 && !this.runtime?.actors[id]?.hitPoints?.dead) ?? '';
  }

  combatTargetName(): string { return this.combatActorName(this.combatTargetId()); }

  canUseAttack(attackId: string): boolean {
    const combat = this.runtime?.combat;
    return !!combat && combat.status === 'active' && getCombatTurnActor(this.runtime!) === 'player'
      && combat.turnResources['player'].actionAvailable && this.canActInCombat('player')
      && this.isCombatAttackInRange('player', this.combatTargetId(), attackId);
  }

  canUseBonusAttack(attackId: string): boolean {
    const combat = this.runtime?.combat;
    return !!combat && combat.status === 'active' && getCombatTurnActor(this.runtime!) === 'player'
      && combat.turnResources['player'].bonusActionAvailable && combat.turnResources['player'].lightAttackAvailable
      && combat.participants['player'].bonusAttackIds.includes(attackId) && combat.turnResources['player'].lightAttackUsedId !== attackId
      && this.isCombatAttackInRange('player', this.combatTargetId(), attackId);
  }

  canUseAction(): boolean {
    const combat = this.runtime?.combat;
    return !!combat && combat.status === 'active' && getCombatTurnActor(this.runtime!) === 'player'
      && combat.turnResources['player'].actionAvailable && this.canActInCombat('player');
  }

  canUseBonusDisengage(): boolean {
    const combat = this.runtime?.combat;
    return !!combat && combat.status === 'active' && getCombatTurnActor(this.runtime!) === 'player'
      && combat.participants['player'].bonusActions.includes('disengage') && combat.turnResources['player'].bonusActionAvailable
      && this.canActInCombat('player');
  }

  canUseBonusDash(): boolean {
    const combat = this.runtime?.combat;
    return !!combat && combat.status === 'active' && getCombatTurnActor(this.runtime!) === 'player'
      && combat.participants['player'].bonusActions.includes('dash') && combat.turnResources['player'].bonusActionAvailable
      && this.canActInCombat('player');
  }

  classFeatureStatus() { return this.character ? getClassFeatureContracts(this.character) : []; }

  actionSurgeStatus() {
    return this.character ? getActionSurgeAvailability(this.character,
      this.runtime?.actors['player']?.restProfile?.resources ?? this.adventureResourceSnapshot())
      : { available: false, reason: 'Ficha indisponível.', uses: 0, maximum: 0 };
  }

  canUseActionSurge(): boolean {
    const combat = this.runtime?.combat;
    return !!combat && this.actionSurgeStatus().available && getCombatTurnActor(this.runtime!) === 'player'
      && !combat.turnResources['player'].actionAvailable && !combat.turnResources['player'].actionSurgeActionAvailable;
  }

  async useActionSurge(): Promise<void> {
    if (!this.runtime || !this.character) return;
    try {
      const result = useAdventureActionSurge(this.runtime, this.character, 'player', this.nextCombatCommand('action-surge'));
      await this.commitCombatState(result.state);
      this.combatMessage = `Action Surge: ação adicional disponível (não pode conjurar magia) · ${result.result.usesRemaining} uso(s) restante(s).`;
    } catch (error) { this.combatMessage = error instanceof Error ? error.message : 'Action Surge indisponível.'; }
  }

  async useBonusDash(): Promise<void> {
    if (!this.runtime || !this.canUseBonusDash()) return;
    try {
      const result = useCombatBonusAction(this.runtime, 'player', 'dash', this.nextCombatCommand('bonus-dash'));
      await this.commitCombatState(result.state);
      this.combatMessage = `Disparada de ação bônus: +${result.result.movementAddedFeet} pés de deslocamento.`;
    } catch (error) { this.combatMessage = error instanceof Error ? error.message : 'Ação bônus indisponível.'; }
  }

  canEscapeCombat(): boolean {
    const state = this.runtime, door = this.openReachableDoor();
    if (!state?.combat || !door || state.combat.status !== 'active' || getCombatTurnActor(state) !== 'player' || !this.canActInCombat('player')) return false;
    const actor = state.scene.entities.find((entity) => entity.id === 'player');
    if (!actor) return false;
    const threatened = state.combat.initiativeOrder.some((id) => state.combat!.participants[id].team === 'hostile'
      && (state.actors[id]?.hitPoints?.current ?? 0) > 0 && measureBoardReach(state.scene, actor,
        state.scene.entities.find((entity) => entity.id === id)!).distanceFeet <= 5);
    return !threatened || state.combat.turnResources['player'].disengaged;
  }

  async escapeCombatNow(): Promise<void> {
    const state = this.runtime, door = this.openReachableDoor();
    if (!state || !door || !this.canEscapeCombat() || !this.exploration) return;
    try {
      const result = escapeAdventureCombat(state, 'player', door.id, this.exploration, this.nextCombatCommand('escape'));
      await this.commitCombatState(result.state);
      this.combatMessage = 'O personagem saiu pela passagem aberta; combate encerrado.';
    } catch (error) { this.combatMessage = error instanceof Error ? error.message : 'Fuga inválida.'; }
  }

  async attackWith(attackId: string): Promise<void> { await this.resolvePlayerAttack(attackId, false); }
  async attackWithBonus(attackId: string): Promise<void> { await this.resolvePlayerAttack(attackId, true); }

  async useAction(action: 'dash' | 'disengage' | 'dodge'): Promise<void> {
    if (!this.runtime) return;
    try {
      const result = useCombatAction(this.runtime, 'player', action, this.nextCombatCommand(action));
      await this.commitCombatState(result.state);
      this.combatMessage = action === 'dash' ? `Disparada: +${result.result.movementAddedFeet} pés de deslocamento.`
        : `${action === 'disengage' ? 'Desengajou' : 'Preparou Esquiva'}; a ação foi consumida.`;
    } catch (error) { this.combatMessage = error instanceof Error ? error.message : 'Ação inválida.'; }
  }

  async useBonusDisengage(): Promise<void> {
    if (!this.runtime) return;
    try {
      const result = useCombatBonusAction(this.runtime, 'player', 'disengage', this.nextCombatCommand('bonus-disengage'));
      await this.commitCombatState(result.state); this.combatMessage = 'Desengajou usando a ação bônus.';
    } catch (error) { this.combatMessage = error instanceof Error ? error.message : 'Ação bônus inválida.'; }
  }

  async endPlayerTurn(): Promise<void> {
    if (!this.runtime?.combat || getCombatTurnActor(this.runtime) !== 'player') return;
    try {
      const result = endCombatTurn(this.runtime, this.nextCombatCommand('end-turn'), this.combatRandom);
      await this.commitCombatState(result.state);
      if (result.result.deathSave) this.combatMessage = this.deathSaveMessage(result.result.deathSave);
      await this.resolveHostileTurnsUntilPlayer();
      if (this.runtime?.combat?.status === 'active' && getCombatTurnActor(this.runtime) === 'player') this.endMovement();
    } catch (error) { this.combatMessage = error instanceof Error ? error.message : 'Não foi possível encerrar o turno.'; }
  }

  async resolveOpponentTurn(): Promise<void> { await this.resolveHostileTurnsUntilPlayer(); }

  combatHistory(): AdventureRuntimeEvent[] {
    return (this.runtime?.events ?? []).filter((event) => ['combat-started', 'combat-action', 'combat-turn'].includes(event.kind)).slice(-12).reverse();
  }

  combatEventLabel(event: AdventureRuntimeEvent): string {
    const value = event.details['result'];
    if (!value || typeof value !== 'object') return `${this.combatActorName(event.actorId)} · ${event.kind}.`;
    const result = value as Record<string, unknown>;
    if (event.kind === 'combat-started') return `Combate iniciado · rodada ${String(result['round'])}.`;
    if (event.kind === 'combat-action') {
      const attack = result['attack'] as CombatAttackResolution | undefined;
      if (attack) return this.attackMessage(attack);
      const spell = result['spell'] as AdventureSpellResolution | undefined;
      if (spell) {
        const effect = spell.healing ? `${spell.healing.restored} PV restaurados`
          : spell.damage ? `${spell.damage.applied} ${spell.damage.damageType} de dano`
            : spell.attack ? `${spell.attack.hit ? 'acerto mágico' : 'ataque mágico errou'}${spell.attack.rollMode === 'disadvantage' ? ' com desvantagem' : spell.attack.rollMode === 'advantage' ? ' com vantagem' : ''}`
              : spell.save ? spell.save.success ? 'salvaguarda bem-sucedida' : 'salvaguarda falhou'
                : spell.concentrationSave ? spell.concentrationSave.maintained ? 'concentração mantida' : 'concentração encerrada'
                  : spell.effect === 'concentration-mark' ? `concentração em ${this.combatActorName(spell.targetId)}` : 'efeito aplicado';
        return `${spell.spellName} · ${effect}.`;
      }
      if (result['feature'] === 'second-wind') {
        const resolution = result['resolution'] as { healed?: number; usesRemaining?: number } | undefined;
        return `Second Wind · ${resolution?.healed ?? 0} PV restaurados · ${resolution?.usesRemaining ?? 0} uso(s) restante(s).`;
      }
      if (typeof result['movementCostFeet'] === 'number') {
        return `${this.combatActorName(event.actorId)} moveu ${result['movementCostFeet']} pés · ${result['remainingMovementFeet']} pés restantes.`;
      }
      return `${this.combatActorName(event.actorId)} · ${String(result['action'] ?? 'ação')}.`;
    }
    const deathSave = result['deathSave'] as { outcome?: string; roll?: number } | undefined;
    if (deathSave) return `Salvaguarda contra a morte: ${deathSave.roll} · ${deathSave.outcome}.`;
    const steps = (result['steps'] as Array<Record<string, unknown>> | undefined) ?? [];
    const attack = steps.find((step) => step['kind'] === 'attack')?.['result'] as CombatAttackResolution | undefined;
    return attack ? `${this.combatActorName(event.actorId)} · ${this.attackMessage(attack)}`
      : `${this.combatActorName(event.actorId)} concluiu o turno.`;
  }

  async applyCombatHealingEffect(targetId: string, amount: number, source: { id: string; name: string }): Promise<void> {
    if (!this.runtime) return;
    try {
      const result = applyCombatHealing(this.runtime, targetId, amount, source, this.nextCombatCommand('healing'));
      await this.commitCombatState(result.state);
      this.combatMessage = `${source.name}: ${result.result.restored} PV restaurados.`;
    } catch (error) { this.combatMessage = error instanceof Error ? error.message : 'Efeito de cura inválido.'; }
  }

  private async resolvePlayerAttack(attackId: string, asBonusAction: boolean): Promise<void> {
    if (!this.runtime) return;
    const targetId = this.combatTargetId();
    try {
      const result = performCombatAttack(this.runtime, 'player', targetId, attackId, this.nextCombatCommand(asBonusAction ? 'bonus-attack' : 'attack'),
        this.combatRandom, undefined, asBonusAction);
      await this.commitCombatState(result.state);
      this.combatMessage = this.attackMessage(result.result);
    } catch (error) { this.combatMessage = error instanceof Error ? error.message : 'Ataque inválido.'; }
  }

  private async resolveHostileTurnsUntilPlayer(): Promise<void> {
    if (!this.runtime?.combat) return;
    let state = this.runtime;
    let remaining = state.combat!.initiativeOrder.length * 2;
    while (state.combat?.status === 'active' && remaining-- > 0) {
      const actorId = getCombatTurnActor(state);
      if (!actorId || state.combat.participants[actorId].team !== 'hostile') break;
      const opponent = resolveBasicOpponentTurn(state, this.nextCombatCommand('opponent'), this.combatRandom);
      state = opponent.state;
      if (state.combat?.status !== 'active') break;
      const ended = endCombatTurn(state, this.nextCombatCommand('opponent-end'), this.combatRandom);
      state = ended.state;
      if (ended.result.deathSave) this.combatMessage = this.deathSaveMessage(ended.result.deathSave);
    }
    if (state !== this.runtime) {
      await this.commitCombatState(state);
      const latest = state.events.at(-1);
      if (latest && state.combat?.status === 'active') this.combatMessage = this.combatEventLabel(latest);
    }
  }

  private async commitCombatState(state: AdventureRuntimeState): Promise<void> {
    if (!this.character || !state.actors['player']?.hitPoints) throw new Error('PV do personagem ausentes no runtime.');
    const previousExperience = this.character.experience;
    const player = state.actors['player'];
    const changes: Partial<CharacterRecord> = {
      hitPoints: structuredClone(player.hitPoints),
      conditions: { ...structuredClone(player.conditions), creatureId: this.character.id },
      resources: structuredClone(player.restProfile?.resources ?? this.character.resources),
      spellSelections: structuredClone(player.spellSelections ?? this.character.spellSelections ?? []),
      ...(player.restProfile ? { restProgress: { elapsedMinutes: state.elapsedMinutes,
        abilityReductions: structuredClone(player.restProfile.abilityReductions),
        hitPointMaximumReductions: structuredClone(player.restProfile.hitPointMaximumReductions),
        lastLongRestCompletedAt: player.restProfile.lastLongRestCompletedAt,
        appliedRestIds: structuredClone(player.restProfile.appliedRestIds) } } : {}),
    };
    let candidate = { ...this.character, ...changes };
    if (state.combat?.status === 'victory') {
      const hostiles = state.combat.initiativeOrder.filter((id) => state.combat!.participants[id].team === 'hostile').sort();
      const monster = this.combatCatalogIndex?.catalogs.get('monsters')?.records.find((record) => record.id === this.selectedCreatureId);
      const xp = monster?.mechanics['experience_points'];
      if (hostiles.length && Number.isSafeInteger(xp) && (xp as number) >= 0) candidate = applyAdventureReward(candidate, this.combatCatalogIndex!, {
        id: `combat:${this.scene?.id ?? 'encounter'}:${this.selectedCreatureId}:${hostiles.join('+')}`, experience: hostiles.length * (xp as number) });
      if (this.scene?.id === 'scene.sunken-crypt' && state.investigation.resolved) {
        candidate = applyAdventureReward(candidate, this.combatCatalogIndex!, ADVENTURE_REWARDS.hollowBellClimax);
      }
    }
    if (candidate.experience !== this.character.experience) {
      changes.experience = candidate.experience;
      changes.experienceEventIds = candidate.experienceEventIds;
    }
    if (candidate.inventoryEventIds !== this.character.inventoryEventIds) {
      changes.inventory = candidate.inventory; changes.inventoryEventIds = candidate.inventoryEventIds;
    }
    if (candidate.currencyTransactions !== this.character.currencyTransactions) {
      changes.currency = candidate.currency; changes.currencyTransactions = candidate.currencyTransactions; changes.currencyGrants = candidate.currencyGrants;
    }
    this.character = await this.characters.updateProgress(this.character.id, changes);
    if (this.character.experience > previousExperience) this.rewardMessage = `Vitória: ${this.character.experience - previousExperience} XP recebidos.`;
    this.runtime = state;
    if (state.combat?.status === 'victory') this.recordCampaignSignal('combat-victory', `combat-victory:${this.scene?.id}:${this.selectedCreatureId}`);
    else if (state.combat?.status === 'defeat') this.recordCampaignSignal('combat-defeat', `combat-defeat:${this.scene?.id}:${this.selectedCreatureId}`);
    else if (state.combat?.status === 'escaped') this.recordCampaignSignal('combat-fled', `combat-fled:${this.scene?.id}:${this.selectedCreatureId}`);
    if (this.scene) {
      this.scene = this.runtime.scene;
      this.runtimeByScene[this.scene.id] = this.runtime;
      this.cells = this.makeCells(this.scene);
      this.sceneIssues = inspectAdventureBoardScene(this.scene);
    }
    this.changeDetector.detectChanges();
    this.persistCampaignCheckpoint();
  }

  private adventureResourceSnapshot() {
    const resources = structuredClone(this.character?.resources ?? []);
    const fighterLevel = this.character?.classProgression.find((entry) => entry.classId === 'classes.fighter')?.levels ?? 0;
    if (fighterLevel > 0 && !resources.some((entry) => entry.id === 'class-resource:classes.fighter:second-wind')) {
      const maximum = fighterLevel >= 10 ? 4 : fighterLevel >= 4 ? 3 : 2;
      const source = { id: 'class:classes.fighter:second-wind', name: 'Second Wind' };
      resources.push({ id: 'class-resource:classes.fighter:second-wind', name: 'Second Wind', source, current: maximum, maximum,
        recovery: { shortRest: 1, longRest: 'all', source } });
    }
    return this.character ? reconcileClassFeatureResources({ ...this.character, resources }).resources : resources;
  }

  private isCombatAttackInRange(attackerId: string, targetId: string, attackId: string): boolean {
    const state = this.runtime, combat = state?.combat;
    const attack = combat?.participants[attackerId]?.attacks.find((item) => item.id === attackId);
    const attacker = state?.scene.entities.find((item) => item.id === attackerId);
    const target = state?.scene.entities.find((item) => item.id === targetId);
    if (!state || !combat || !attack || !attacker || !target || (state.actors[targetId]?.hitPoints?.current ?? 0) <= 0
      || !hasClearBoardLineOfSight(state.scene, attacker, target)) return false;
    const distance = measureBoardReach(state.scene, attacker, target).distanceFeet;
    return !!(attack.melee && distance <= attack.melee.reachFeet)
      || !!(attack.ranged && distance <= attack.ranged.longRangeFeet && hasClearBoardLineOfSight(state.scene, attacker, target));
  }

  private isSpellTargetInRange(targetId: string, rangeFeet: number): boolean {
    const state = this.runtime;
    const caster = state?.scene.entities.find((item) => item.id === 'player');
    const target = state?.scene.entities.find((item) => item.id === targetId);
    return !!(state?.combat?.participants['player'] && caster && target && state.actors[targetId]?.hitPoints?.current! > 0
      && measureBoardReach(state.scene, caster, target).distanceFeet <= rangeFeet && hasClearBoardLineOfSight(state.scene, caster, target));
  }

  private canActInCombat(actorId: string): boolean {
    const actor = this.runtime?.actors[actorId];
    return !!actor?.hitPoints && actor.hitPoints.current > 0 && !actor.hitPoints.dead
      && !activeConditions(actor.conditions).has('incapacitated');
  }

  private attackMessage(attack: CombatAttackResolution): string {
    const effect = attack.hit ? attack.critical ? 'acerto crítico' : 'acerto' : 'errou';
    const loss = attack.hitPointsBefore - attack.hitPointsAfter;
    const failures = attack.deathSaveFailuresAdded ? ` · +${attack.deathSaveFailuresAdded} falha(s) contra a morte` : '';
    return `${this.combatActorName(attack.attackerId)} ${effect} com ${attack.attackName} contra ${this.combatActorName(attack.targetId)}${loss > 0 ? ` e causou ${loss} de dano` : ''}${attack.hitPointsAfter === 0 ? ' · alvo a 0 PV' : ''}${failures}.`;
  }

  private deathSaveMessage(save: { roll: number; outcome: string }): string {
    return `Salvaguarda contra a morte: ${save.roll} · ${save.outcome}.`;
  }

  private nextCombatCommand(action: string): string {
    return `${this.character?.id ?? 'adventure'}:${this.scene?.id ?? 'scene'}:combat:${action}:${++this.combatSequence}`;
  }

  getCharacterLevel(character: CharacterRecord): number { return getCharacterLevel(character); }
  nextLevelThreshold(): number {
    const level = this.character ? getCharacterLevel(this.character) : 1;
    try { return level < 20 ? experienceRequiredForLevel(level + 1) : 355000; } catch { return 300; }
  }
  canAdvanceLevel(): boolean { return !!this.character && canAdvanceCharacterLevel(this.character); }
  className(classId: string): string { return this.combatCatalogIndex?.catalogs.get('classes')?.records.find((item) => item.id === classId)?.name ?? classId; }
  private selectedClassEntry() { return this.character?.classProgression.find((entry) => entry.classId === (this.selectedLevelClass || this.character?.classProgression[0]?.classId)); }
  levelUpSubclassOptions() { const entry = this.selectedClassEntry(); return entry && this.combatCatalogIndex && entry.levels === 2
    ? getCharacterSubclassOptions(this.combatCatalogIndex, entry.classId) : []; }
  levelUpNeedsSubclass(): boolean { return this.levelUpSubclassOptions().length > 0; }
  levelUpNeedsASI(): boolean {
    const entry = this.selectedClassEntry(), record = entry && this.combatCatalogIndex?.catalogs.get('classes')?.records.find((item) => item.id === entry.classId);
    const features = record?.mechanics['features'];
    return !!entry && Array.isArray(features) && features.some((feature) => typeof feature === 'object' && feature !== null
      && (feature as Record<string, unknown>)['name'] === 'Ability Score Improvement'
      && Array.isArray((feature as Record<string, unknown>)['gained_at'])
      && ((feature as Record<string, unknown>)['gained_at'] as unknown[]).some((row) => typeof row === 'object' && row !== null
        && (row as Record<string, unknown>)['level'] === entry.levels + 1));
  }
  abilityLabel(ability: AbilityName): string { return ({ strength: 'Força', dexterity: 'Destreza', constitution: 'Constituição',
    intelligence: 'Inteligência', wisdom: 'Sabedoria', charisma: 'Carisma' })[ability]; }
  async advanceLevel(): Promise<void> {
    if (!this.character || !this.combatCatalogIndex || !this.canAdvanceLevel() || this.progressionBusy) return;
    this.progressionBusy = true;
    try {
      const classId = this.selectedLevelClass || this.character.classProgression[0]?.classId;
      const increases = this.levelUpNeedsASI() ? this.asiMode === 'two' ? [{ ability: this.asiFirst, amount: 2 as const }]
        : [{ ability: this.asiFirst, amount: 1 as const }, { ability: this.asiSecond, amount: 1 as const }] : undefined;
      const result = advanceCharacterLevel(this.character, this.combatCatalogIndex, classId ?? '', this.levelHitPointMethod, this.combatRandom,
        { ...(this.selectedSubclassId ? { subclassId: this.selectedSubclassId } : {}), ...(increases ? { abilityIncreases: increases } : {}) });
      this.character = await this.characters.updateProgress(this.character.id, {
        classProgression: result.character.classProgression, hitPoints: result.character.hitPoints,
        ...(result.character.abilities ? { abilities: result.character.abilities } : {}),
      });
      this.reconcileCharacterSnapshot();
      this.recordCampaignSignal('level-up', `level-up:${this.character.id}:${result.newLevel}`);
      this.lastLevelUp = result;
      this.rewardMessage = `Nível ${result.newLevel} alcançado; a ficha foi atualizada.`;
      this.persistCampaignCheckpoint();
    } catch (error) { this.rewardMessage = error instanceof Error ? error.message : 'Não foi possível avançar de nível.'; }
    finally { this.progressionBusy = false; this.changeDetector.detectChanges(); }
  }
  private async grantAdventureReward(reward: { id: string; experience: number; copper?: number; item?: { reference: { id: string; category: 'equipment' }; quantity: number } }): Promise<void> {
    if (!this.character || !this.combatCatalogIndex) return;
    const before = this.character.experience;
    const candidate = applyAdventureReward(this.character, this.combatCatalogIndex, reward);
    if (candidate === this.character) {
      if (reward.id === ADVENTURE_REWARDS.hollowBellObjective.id) this.recordCampaignSignal('reward', `reward:${reward.id}`);
      return;
    }
    this.character = await this.characters.updateProgress(this.character.id, {
      experience: candidate.experience, experienceEventIds: candidate.experienceEventIds,
      ...(candidate.currency !== this.character.currency ? { currency: candidate.currency, currencyTransactions: candidate.currencyTransactions,
        currencyGrants: candidate.currencyGrants } : {}),
      ...(candidate.inventory !== this.character.inventory ? { inventory: candidate.inventory, inventoryEventIds: candidate.inventoryEventIds } : {}),
    });
    this.reconcileCharacterSnapshot();
    this.rewardMessage = `Recompensa recebida: +${this.character.experience - before} XP${reward.copper ? ` · +${reward.copper} CP` : ''}${reward.item ? ' · equipamento registrado no inventário' : ''}.`;
    if (reward.id === ADVENTURE_REWARDS.hollowBellObjective.id) this.recordCampaignSignal('reward', `reward:${reward.id}`);
    this.changeDetector.detectChanges();
    this.persistCampaignCheckpoint();
  }

  private openReachableDoor(): BoardObject | undefined {
    if (!this.scene || !this.exploration) return undefined;
    const actor = this.scene.entities.find((entity) => entity.id === 'player');
    if (!actor) return undefined;
    return this.scene.objects.find((object) => object.kind === 'door' && this.exploration?.objects[object.id]?.open
      && measureBoardObjectReach(this.scene!, actor, object).adjacent && isBoardObjectAccessible(this.scene!, actor, object, 5));
  }

  gridColumns(): string { return `repeat(${this.scene?.columns ?? 1}, minmax(0, 1fr))`; }
  boardAccessibleDescription(): string {
    if (!this.scene) return 'Tabuleiro de aventura';
    return `${this.scene.name}, grade de ${this.scene.columns} colunas por ${this.scene.rows} linhas, escala de cinco pés por célula. ${this.scene.entities.length} entidades posicionadas. Consulte as listas de entidades e objetos ao lado.`;
  }
  cellClass(cell: BoardCellView): string {
    return ['board-cell', cell.terrain ? `terrain-${cell.terrain}` : 'terrain-floor', cell.obstacle ? 'has-obstacle' : ''].filter(Boolean).join(' ');
  }
  objectLeft(column: number): number { return ((column + 0.5) / (this.scene?.columns ?? 1)) * 100; }
  objectTop(row: number): number { return ((row + 0.5) / (this.scene?.rows ?? 1)) * 100; }
  objectShortLabel(kind: string): string { return ({ door: 'PORTA', altar: 'ALTAR', chest: 'ARCA', marker: 'MARCA' } as Record<string, string>)[kind] ?? 'OBJETO'; }
  objectKindLabel(kind: string): string { return ({ door: 'Passagem', altar: 'Marco do cenário', chest: 'Objeto', marker: 'Marco visual' } as Record<string, string>)[kind] ?? 'Objeto'; }
  npcEntities(): BoardEntity[] { return this.scene?.entities.filter((entity) => entity.kind === 'npc') ?? []; }
  activeNpcDialogue(): AdventureDialogueDefinition | undefined {
    const npcId = this.runtime?.dialogue.activeNpcId;
    return this.scene && npcId ? findAdventureDialogue(this.scene, npcId) : undefined;
  }
  currentNpcDialogueNode(dialogue: AdventureDialogueDefinition) {
    return this.runtime ? currentAdventureDialogueNode(this.runtime.dialogue, dialogue) : undefined;
  }
  npcDialogueChoices(dialogue: AdventureDialogueDefinition): DialogueChoiceDefinition[] {
    return this.runtime ? availableAdventureDialogueChoices(this.runtime.dialogue, dialogue) : [];
  }
  npcInteractionStatus(npc: BoardEntity): string {
    if (!this.runtime || !this.scene) return 'Diálogo indisponível';
    const definition = findAdventureDialogue(this.scene, npc.id);
    if (!definition) return 'Sem conversa disponível nesta etapa';
    if (this.runtime.dialogue.conversations[npc.id]?.completed) return 'Conversa concluída nesta sessão';
    if (this.runtime.dialogue.activeNpcId) return this.runtime.dialogue.activeNpcId === npc.id ? 'Conversa em andamento' : 'Encerre a conversa atual primeiro';
    if (this.runtime.combat?.status === 'active') return 'Indisponível durante combate';
    if (activeConditions(this.runtime.actors['player'].conditions).has('incapacitated')) return 'Personagem Incapacitado';
    const player = this.scene.entities.find((entity) => entity.id === 'player');
    if (!player) return 'Personagem ausente da cena';
    const distance = measureBoardReach(this.scene, player, npc).distanceFeet;
    if (distance > 5) return `Fora de alcance · ${distance} pés`;
    if (!hasClearBoardLineOfSight(this.scene, player, npc)) return 'Passagem obstruída';
    return 'Ao alcance · conversa disponível';
  }
  canTalkToNpc(npc: BoardEntity): boolean { return this.npcInteractionStatus(npc) === 'Ao alcance · conversa disponível'; }
  beginNpcDialogue(npc: BoardEntity): void {
    if (!this.runtime || !this.canTalkToNpc(npc)) return;
    try {
      const result = startRuntimeDialogue(this.runtime, 'player', npc.id, this.nextDialogueCommand('start'));
      this.updateDialogueRuntime(result.state);
      this.dialogueMessage = '';
      this.selectedEntityId = npc.id;
      this.endMovement();
    } catch (error) { this.dialogueMessage = error instanceof Error ? error.message : 'Não foi possível iniciar a conversa.'; }
  }
  chooseNpcDialogueChoice(dialogue: AdventureDialogueDefinition, choice: DialogueChoiceDefinition): void {
    if (!this.runtime || this.runtime.dialogue.activeNpcId !== dialogue.npcId
      || !this.npcDialogueChoices(dialogue).some((item) => item.id === choice.id)) return;
    try {
      const result = chooseRuntimeDialogueOption(this.runtime, 'player', dialogue.npcId, choice.id,
        this.nextDialogueCommand('choice'));
      this.updateDialogueRuntime(result.state);
      this.dialogueMessage = `${result.result.response} ${result.result.consequence}`;
    } catch (error) { this.dialogueMessage = error instanceof Error ? error.message : 'Escolha de diálogo indisponível.'; }
  }
  closeNpcDialogue(): void {
    if (!this.runtime?.dialogue.activeNpcId) return;
    try {
      const result = closeRuntimeDialogue(this.runtime, 'player', this.nextDialogueCommand('close'));
      this.updateDialogueRuntime(result.state);
      this.dialogueMessage = 'Conversa pausada. Você poderá retomá-la ao se aproximar novamente.';
    } catch (error) { this.dialogueMessage = error instanceof Error ? error.message : 'Não foi possível fechar a conversa.'; }
  }
  private updateDialogueRuntime(state: AdventureRuntimeState): void {
    this.dialogueProgress = structuredClone(state.dialogue);
    this.investigationProgress = structuredClone(state.investigation);
    for (const runtime of Object.values(this.runtimeByScene)) {
      runtime.dialogue = structuredClone(this.dialogueProgress);
      runtime.investigation = structuredClone(this.investigationProgress);
    }
    this.runtime = state;
    if (this.scene) this.runtimeByScene[this.scene.id] = state;
    if (state.dialogue.flags.length) this.recordCampaignSignal('dialogue', `dialogue:${state.dialogue.flags.slice().sort().join('.')}`);
    else this.persistCampaignCheckpoint();
  }
  private updateInvestigationRuntime(state: AdventureRuntimeState): void {
    this.updateDialogueRuntime(state);
    for (const clueId of state.investigation.clueIds) this.recordCampaignSignal('clue', `clue:${clueId}`);
    for (const attempt of state.investigation.attempts) this.recordCampaignSignal(attempt.correct ? 'deduction-correct' : 'deduction-wrong',
      `${attempt.correct ? 'deduction-correct' : 'deduction-wrong'}:${attempt.commandId}`);
  }
  private recordCampaignSignal(signal: AdventureCampaignSignal, eventId: string): void {
    if (!this.runtime) return;
    const updated = recordRuntimeCampaignSignal(this.runtime, signal, eventId);
    this.runtime = updated;
    this.campaignProgress = structuredClone(updated.campaign);
    for (const runtime of Object.values(this.runtimeByScene)) runtime.campaign = structuredClone(this.campaignProgress);
    if (this.scene) this.runtimeByScene[this.scene.id] = updated;
    this.persistCampaignCheckpoint();
    if (this.campaignProgress && this.campaignProgress.status !== 'active' && this.character?.status === 'in-adventure' && !this.finishingCampaign) {
      this.finishingCampaign = true;
      void this.characters.finishAdventure(this.character.id, this.campaignId).then((character) => {
        this.character = character;
        this.persistCampaignCheckpoint();
      }).catch((error) => {
        this.campaignSaveError = error instanceof Error ? error.message : 'Não foi possível finalizar o vínculo do personagem.';
      }).finally(() => { this.finishingCampaign = false; this.changeDetector.detectChanges(); });
    }
  }
  chapterIntroduction(): string {
    const chapterId = this.scene?.id === 'scene.sunken-crypt' && this.campaignProgress?.completedObjectiveIds.includes('identify-echo')
      ? 'climax' : this.scene?.id === 'scene.sunken-crypt' ? 'investigation' : 'arrival';
    const chapter = this.adventureDefinition.chapters.find((item) => item.id === chapterId);
    return chapter?.introduction ?? this.adventureDefinition.chapters[0].introduction;
  }
  private nextDialogueCommand(action: string): string {
    return `${this.character?.id ?? 'character'}:${this.scene?.id ?? 'scene'}:dialogue:${action}:${++this.interactionSequence}`;
  }
  objectStatus(object: BoardObject): BoardObjectExplorationStatus {
    return this.exploration?.objects[object.id] ?? { discovery: object.hidden ? 'unknown' : 'discovered', investigated: false, open: false, activated: false };
  }
  objectIsDiscovered(object: BoardObject): boolean { return this.objectStatus(object).discovery === 'discovered'; }
  objectReach(object: BoardObject) {
    const player = this.scene?.entities.find((entity) => entity.id === 'player');
    return this.scene && player ? measureBoardObjectReach(this.scene, player, object) : { distanceFeet: Infinity, adjacent: false };
  }
  objectInteractionAccessibility(object: BoardObject): string {
    const player = this.scene?.entities.find((entity) => entity.id === 'player');
    const actions = this.availableObjectActions(object);
    if (this.runtime?.combat?.status === 'active') return 'interaÃ§Ã£o indisponÃ­vel durante combate';
    if (!this.scene || !player) return 'indisponível';
    if (!actions.length) {
      const status = this.objectStatus(object);
      return status.open ? 'aberto' : status.activated ? 'ativado' : status.investigated ? 'investigado' : 'sem ação disponível';
    }
    if (this.runtime && activeConditions(this.runtime.actors['player'].conditions).has('incapacitated')) return 'personagem Incapacitado';
    if (!actions.some((action) => this.objectReach(object).distanceFeet <= action.rangeFeet)) return 'fora de alcance';
    if (!actions.some((action) => isBoardObjectAccessible(this.scene!, player, object, action.rangeFeet))) return 'obstruído';
    return 'acessível';
  }
  availableObjectActions(object: BoardObject): BoardObjectActionDefinition[] {
    return (object.actions ?? []).filter((action) => action.outcome === 'discover'
      ? !this.objectIsDiscovered(object)
      : this.objectIsDiscovered(object) && !(action.outcome === 'investigate' && this.objectStatus(object).investigated)
        && !(action.outcome === 'open' && this.objectStatus(object).open)
        && !(action.outcome === 'activate' && this.objectStatus(object).activated));
  }
  canPerformObjectAction(object: BoardObject, action: BoardObjectActionDefinition): boolean {
    const player = this.scene?.entities.find((entity) => entity.id === 'player');
    if (!this.scene || !player || !this.character || !this.exploration || !this.character.abilities
      || getCharacterProficiencyBonus(this.character) === null || this.sceneIssues.length > 0
      || this.objectReach(object).distanceFeet > action.rangeFeet || !isBoardObjectAccessible(this.scene, player, object, action.rangeFeet)) return false;
    if (action.requires === 'discovered' && !this.objectIsDiscovered(object)) return false;
    if (action.requires === 'investigated' && !this.objectStatus(object).investigated) return false;
    if (this.runtime?.combat?.status === 'active') return false;
    if (activeConditions(this.runtime?.actors['player'].conditions ?? this.character.conditions).has('incapacitated')) return false;
    return true;
  }
  checkLabel(action: BoardObjectActionDefinition): string {
    if (!action.check) return '';
    const check = action.check;
    const name = check.type === 'skill' ? ({ perception: 'Percepção', investigation: 'Investigação', arcana: 'Arcanismo', athletics: 'Atletismo' } as Record<string, string>)[check.skill] ?? check.skill
      : `teste de ${check.ability}`;
    return `${name} · CD ${check.difficultyClass.kind === 'category' ? check.difficultyClass.category : check.difficultyClass.value}`;
  }
  async performObjectAction(object: BoardObject, action: BoardObjectActionDefinition): Promise<void> {
    if (!this.scene || !this.character || !this.exploration || !this.character.abilities || !this.canPerformObjectAction(object, action)) return;
    this.selectedObjectId = object.id;
    const proficiencyBonus = getCharacterProficiencyBonus(this.character);
    if (proficiencyBonus === null) { this.explorationMessage = 'Bônus de proficiência indisponível para este personagem.'; return; }
    try {
      const result = resolveBoardObjectAction(this.scene, this.exploration, 'player', object.id, action.id,
        `${this.character.id}:${this.scene.id}:interaction:${++this.interactionSequence}`,
        { scores: this.character.abilities, proficiencyBonus, proficiencyGrants: this.character.proficiencies,
          conditionState: this.runtime?.actors['player'].conditions ?? this.character.conditions }, this.interactionRandom);
      this.exploration = result.state;
      this.explorationByScene[this.scene.id] = this.exploration;
      if (this.runtime) {
        const runtimeEvent = emitRuntimeWorldEvent(this.runtime, `exploration:${this.scene.id}:${result.event.commandId}`,
          `${this.character.id}:${this.scene.id}:runtime-event:${++this.runtimeSequence}`);
        this.runtime = runtimeEvent.state;
        this.runtimeByScene[this.scene.id] = this.runtime;
        if (result.event.success && result.event.outcomeApplied
          && cluesForExplorationAction(this.scene.id, object.id, action.id).length) {
          const evidence = recordRuntimeExplorationEvidence(this.runtime, this.scene, this.exploration, result.event,
            this.nextDialogueCommand('exploration-evidence'));
          this.updateInvestigationRuntime(evidence.state);
          this.investigationMessage = evidence.result.clueIds.length
            ? `Nova evidência no diário: ${evidence.result.clueIds.map((id) => INVESTIGATION_CLUES.find((clue) => clue.id === id)?.title ?? id).join('; ')}.`
            : 'Esta evidência já consta no diário.';
        }
      }
      const status = this.objectStatus(object);
      this.explorationMessage = result.event.success
        ? `${object.name}: ${action.label.toLocaleLowerCase()} concluído${status.open ? ' — aberto' : status.activated ? ' — ativado' : status.investigated ? ' — investigado' : status.discovery === 'discovered' ? ' — descoberto' : ''}.`
        : `${action.label}: teste não atingiu a CD. É possível tentar novamente.`;
      if (result.event.success && result.event.outcomeApplied && this.scene.id === 'scene.moonlit-grove'
        && object.id === 'moon-altar' && action.id === 'activate') {
        await this.grantAdventureReward(ADVENTURE_REWARDS.moonAltar);
      }
      this.persistCampaignCheckpoint();
    } catch (error) {
      this.explorationMessage = error instanceof Error ? error.message : 'Interação inválida.';
    }
  }
  investigationClues(): InvestigationClueDefinition[] {
    return (this.runtime?.investigation.clueIds ?? []).map((id) => INVESTIGATION_CLUES.find((clue) => clue.id === id))
      .filter((clue): clue is InvestigationClueDefinition => !!clue);
  }
  investigationChecksInScene(): Array<InvestigationCheckDefinition> {
    if (!this.scene || !this.runtime) return [];
    return Object.values(INVESTIGATION_CHECKS).filter((check) => {
      const targetObject = this.scene!.objects.find((object) => object.id === check.targetId);
      if (targetObject?.hidden && !this.objectIsDiscovered(targetObject)) return false;
      return cluesForInvestigationCheck(this.scene!, check.targetId, check.skill).length > 0;
    });
  }
  canAttemptInvestigationCheck(targetId: string): boolean {
    if (!this.runtime || !this.scene || !this.character?.abilities || this.runtime.combat?.status === 'active'
      || this.runtime.investigation.resolved || !INVESTIGATION_CHECKS[targetId] || !this.character.proficiencies
      || getCharacterProficiencyBonus(this.character) === null
      || activeConditions(this.runtime.actors['player'].conditions).has('incapacitated')) return false;
    const check = INVESTIGATION_CHECKS[targetId];
    if (!cluesForInvestigationCheck(this.scene, targetId, check.skill).some((clue) => !this.runtime!.investigation.clueIds.includes(clue.id))) return false;
    const actor = this.scene.entities.find((entity) => entity.id === 'player');
    if (!actor) return false;
    const entity = this.scene.entities.find((item) => item.id === targetId);
    if (entity) return measureBoardReach(this.scene, actor, entity).distanceFeet <= 5 && hasClearBoardLineOfSight(this.scene, actor, entity);
    const object = this.scene.objects.find((item) => item.id === targetId);
    return !!object && (!object.hidden || this.objectIsDiscovered(object)) && isBoardObjectAccessible(this.scene, actor, object, 5);
  }
  attemptInvestigationCheck(targetId: string): void {
    if (!this.runtime || !this.character?.abilities || !this.canAttemptInvestigationCheck(targetId)) return;
    const proficiencyBonus = getCharacterProficiencyBonus(this.character);
    if (proficiencyBonus === null) return;
    try {
      const result = resolveRuntimeInvestigationCheck(this.runtime, 'player', targetId, this.character.abilities,
        proficiencyBonus, this.character.proficiencies, this.nextDialogueCommand('investigation-check'), this.interactionRandom);
      this.updateInvestigationRuntime(result.state);
      this.investigationMessage = result.result.passed
        ? `Teste de ${this.investigationSkillLabel(result.result.skill)} bem-sucedido. ${result.result.clueIds.length
          ? `Registrado: ${result.result.clueIds.map((id) => INVESTIGATION_CLUES.find((clue) => clue.id === id)?.title ?? id).join('; ')}.`
          : 'As evidências relevantes já estavam no diário.'}`
        : `Teste de ${this.investigationSkillLabel(result.result.skill)} não atingiu a CD. A tentativa foi registrada; você pode tentar novamente.`;
    } catch (error) { this.investigationMessage = error instanceof Error ? error.message : 'Não foi possível examinar a pista.'; }
  }
  hypothesesFor(category: InvestigationCategory) {
    return this.runtime ? runtimeInvestigationHypotheses(this.runtime, category) : availableInvestigationHypotheses(this.investigationProgress, category);
  }
  setInvestigationHypothesis(category: InvestigationCategory, value: string): void {
    this.selectedHypotheses = { ...this.selectedHypotheses, [category]: value };
    this.persistCampaignCheckpoint();
  }
  canSubmitInvestigationDeduction(): boolean {
    if (!this.runtime || this.runtime.investigation.resolved || this.runtime.combat?.status === 'active'
      || activeConditions(this.runtime.actors['player'].conditions).has('incapacitated')) return false;
    return (['identity', 'motive', 'location'] as const).every((category) =>
      this.hypothesesFor(category).some((option) => option.id === this.selectedHypotheses[category]));
  }
  async submitInvestigationDeduction(): Promise<void> {
    if (!this.runtime || !this.canSubmitInvestigationDeduction()) return;
    try {
      const result = resolveRuntimeInvestigationDeduction(this.runtime, 'player', this.selectedHypotheses,
        this.nextDialogueCommand('investigation-deduction'));
      this.updateInvestigationRuntime(result.state);
      this.investigationMessage = result.result.correct
        ? 'A dedução estava correta: o Eco Sem Nome buscava recuperar o nome apagado e estava preso ao sarcófago da Cripta. A presença se dispersou.'
        : 'A hipótese não fecha com as evidências. A voz repete a acusação e deixa a presença alerta; nenhuma pista foi perdida e você pode rever a dedução.';
      if (result.result.correct) {
        await this.grantAdventureReward(ADVENTURE_REWARDS.hollowBellInvestigation);
        await this.grantAdventureReward(ADVENTURE_REWARDS.hollowBellObjective);
      }
    } catch (error) { this.investigationMessage = error instanceof Error ? error.message : 'Dedução indisponível.'; }
  }
  clueCategoryLabel(clue: InvestigationClueDefinition): string {
    return clue.categories.map((category) => ({ identity: 'identidade', motive: 'motivação', location: 'localização' })[category]).join(' · ');
  }
  clueSourceLabel(clueId: string): string {
    const evidence = this.runtime?.investigation.evidence.find((item) => item.clueId === clueId);
    if (!evidence) return 'origem desconhecida';
    if (evidence.source.type === 'dialogue') return `conversa · ${evidence.source.flag}`;
    if (evidence.source.type === 'exploration') return `exploração · ${evidence.source.objectId}`;
    return `perícia · ${evidence.source.skill}`;
  }
  investigationSkillLabel(skill: string): string { return ({ insight: 'Intuição', arcana: 'Arcanismo', investigation: 'Investigação' } as Record<string, string>)[skill] ?? skill; }
  kindLabel(kind: string): string { return ({ character: 'Personagem', npc: 'NPC', creature: 'Criatura' } as Record<string, string>)[kind] ?? kind; }
  coordinateLabel(value: number): string { return Number.isInteger(value) ? String(value) : String(value).replace('.', ','); }

  effectiveMovementFeet(): number {
    if (this.runtime?.combat?.status === 'active') {
      return getCombatTurnActor(this.runtime) === 'player' ? this.runtime.combat.turnResources['player']?.movementRemainingFeet ?? 0 : 0;
    }
    const conditions = this.runtime?.actors['player'].conditions ?? this.character?.conditions;
    const effects = conditions ? deriveConditionMovementEffects(conditions) : undefined;
    if (!this.character || effects?.speedIsZero) return 0;
    return Math.max(0, (this.character.movement?.walk ?? 0) - (effects?.speedReductionFeet ?? 0));
  }

  beginMovement(): void {
    if (this.runtime?.combat?.status === 'active' && (getCombatTurnActor(this.runtime) !== 'player' || !this.canActInCombat('player'))) {
      this.movementMessage = 'O personagem não pode se deslocar durante este turno.'; return;
    }
    if (!this.scene || !this.character || this.effectiveMovementFeet() <= 0) {
      this.movementMessage = 'O personagem não tem deslocamento disponível.'; return;
    }
    this.selectedEntityId = 'player';
    this.explorationMessage = '';
    this.movementMode = true;
    this.preview = undefined;
    this.showAllDestinations = false;
    this.movementMessage = '';
    const conditions = this.runtime?.actors['player'].conditions ?? this.character.conditions;
    const effects = deriveConditionMovementEffects(conditions);
    const speed = this.runtime?.combat?.status === 'active'
      ? this.runtime.combat.turnResources['player'].movementRemainingFeet + effects.speedReductionFeet
      : this.character.movement?.walk ?? 0;
    this.reachablePositions = findReachableBoardPositions(this.scene, 'player', { speedFeet: speed,
      conditionState: conditions, cannotApproachEntityIds: effects.cannotApproachSourceIds });
  }

  cancelMovement(): void { this.endMovement(); this.movementMessage = 'Movimento cancelado.'; }
  isReachable(candidate: BoardMovementPath): boolean { return this.reachablePositions.some((item) => this.destinationKey(item) === this.destinationKey(candidate)); }
  destinationKey(candidate: BoardMovementPath): string { const end = candidate.path.at(-1)!; return `${end.column},${end.row}`; }
  destinationLabel(candidate: BoardMovementPath): string {
    const end = candidate.path.at(-1)!; return `${this.coordinateLabel(end.column)}, ${this.coordinateLabel(end.row)}`;
  }
  isPreview(candidate: BoardMovementPath): boolean { return !!this.preview && this.destinationKey(this.preview) === this.destinationKey(candidate); }
  pathLabel(candidate: BoardMovementPath): string { return candidate.path.map((point) => `(${this.coordinateLabel(point.column)}, ${this.coordinateLabel(point.row)})`).join(' → '); }
  visibleReachablePositions(): BoardMovementPath[] { return this.showAllDestinations ? this.reachablePositions : this.reachablePositions.slice(0, 8); }

  isReachableCell(cell: BoardCellView): boolean {
    const actor = this.scene?.entities.find((item) => item.id === 'player');
    if (!this.scene || !actor) return false;
    const footprint = getTacticalCellFootprint(actor.size, this.scene.feetPerCell);
    const cellBounds = { left: cell.column, top: cell.row, right: cell.column + 1, bottom: cell.row + 1 };
    return this.reachablePositions.some((candidate) => {
      const point = candidate.path.at(-1)!;
      return this.overlaps(cellBounds, { left: point.column - footprint.widthCells / 2, top: point.row - footprint.heightCells / 2,
        right: point.column + footprint.widthCells / 2, bottom: point.row + footprint.heightCells / 2 });
    });
  }
  isPreviewPathCell(cell: BoardCellView): boolean {
    if (!this.preview || !this.scene) return false;
    const actor = this.scene.entities.find((item) => item.id === 'player')!;
    const size = getTacticalCellFootprint(actor.size, this.scene.feetPerCell);
    const cellBounds = { left: cell.column, top: cell.row, right: cell.column + 1, bottom: cell.row + 1 };
    return this.preview.path.some((point) => this.overlaps(cellBounds, { left: point.column - size.widthCells / 2,
      top: point.row - size.heightCells / 2, right: point.column + size.widthCells / 2, bottom: point.row + size.heightCells / 2 }));
  }
  cellAccessibleLabel(cell: BoardCellView): string {
    const terrain = cell.obstacle ? 'obstáculo' : cell.terrain === 'shallow-water' ? 'água rasa' : cell.terrain === 'moss' ? 'musgo' : cell.terrain ?? 'piso';
    return `Célula ${cell.column + 1}, ${cell.row + 1}: ${terrain}${this.isReachableCell(cell) ? ', alcançável' : ''}`;
  }
  previewCell(cell: BoardCellView): void {
    const found = this.reachablePositions.find((candidate) => this.isReachableCellFor(candidate, cell));
    if (found) this.previewMovement(found);
  }
  previewMovement(candidate: BoardMovementPath): void { if (this.isReachable(candidate)) this.preview = candidate; }
  async confirmMovement(): Promise<void> {
    if (!this.scene || !this.preview) return;
    this.explorationMessage = '';
    try {
      if (!this.runtime) throw new Error('Runtime da aventura indisponível.');
      if (this.runtime.combat?.status === 'active') {
        const moved = moveCombatant(this.runtime, 'player', this.preview.path, this.nextCombatCommand('move'), this.combatRandom);
        await this.commitCombatState(moved.state);
        this.scene = moved.state.scene;
        this.cells = this.makeCells(this.scene);
        this.endMovement();
        this.movementMessage = `Movimento confirmado: ${moved.result.movementCostFeet} pés gastos; restam ${moved.result.remainingMovementFeet} pés.`
          + (moved.result.opportunityAttacks.length ? ` ${moved.result.opportunityAttacks.length} ataque(s) de oportunidade.` : '');
        return;
      }
      const result = resolveRuntimeMovement(this.runtime, 'player', this.preview.path, this.character!.movement?.walk ?? 0,
        `${this.character!.id}:${this.scene.id}:movement:${++this.runtimeSequence}`);
      this.runtime = result.state;
      this.runtimeByScene[this.scene.id] = this.runtime;
      this.scene = result.state.scene;
      this.cells = this.makeCells(this.scene);
      this.endMovement();
      this.movementMessage = `Movimento confirmado: ${result.result.distanceTravelledFeet} pés percorridos, custo de ${result.result.movementCostFeet} pés.`;
      this.persistCampaignCheckpoint();
    } catch (error) {
      this.movementMessage = error instanceof Error ? error.message : 'Movimento inválido.';
      this.endMovement();
    }
  }

  otherEntities(): BoardEntity[] { return this.scene?.entities.filter((entity) => entity.id !== this.selectedEntityId) ?? []; }
  reachTo(entity: BoardEntity) {
    const source = this.scene?.entities.find((item) => item.id === this.selectedEntityId);
    return this.scene && source ? measureBoardReach(this.scene, source, entity) : { distanceFeet: 0, distanceSquares: 0, adjacent: false };
  }

  appearanceFor(entity: BoardEntity): CharacterMiniatureAppearance {
    const character = entity.kind === 'character' ? this.character : undefined;
    const cached = this.miniatureAppearances.get(entity);
    if (cached && cached.character === character && cached.catalog === this.miniatureCatalog) return cached.appearance;
    const base = entity.kind === 'character'
      ? this.character?.miniatureAppearance ?? createCharacterMiniatureAppearance()
      : createCharacterMiniatureAppearance();
    if (!this.miniatureCatalog) {
      this.miniatureAppearances.set(entity, { character, catalog: undefined, appearance: base });
      return base;
    }
    const equipped = entity.kind === 'character' && this.character ? this.equippedItems(this.character) : [];
    const appearance = reconcileMiniatureEquipment(base, this.miniatureCatalog, equipped, entity.kind === 'character' ? this.character?.species?.id : undefined).appearance;
    this.miniatureAppearances.set(entity, { character, catalog: this.miniatureCatalog, appearance });
    return appearance;
  }

  bodyTypeFor(entity: BoardEntity): string {
    const appearance = this.appearanceFor(entity);
    return appearance.bodyTypeId ?? this.miniatureCatalog?.bodyTypes[0]?.id ?? 'humanoid-standard';
  }

  hasMissingMiniatureArtwork(): boolean {
    if (!this.miniatureCatalog || !this.scene) return false;
    return this.scene.entities.some((entity) => !this.appearanceFor(entity).layers.some((layer) => layer.component === 'body'
      && this.miniatureCatalog?.categories.body.some((component) => component.id === layer.asset.id
        && component.availability === 'available' && component.artworkStatus === 'available')));
  }

  private characterSize(): BoardEntity['size'] {
    const speciesId = this.character?.species?.id;
    const mechanics = this.speciesIndex?.records.find((record) => record.id === speciesId)?.mechanics;
    return getCreatureSizeCategory(mechanics) ?? 'Medium';
  }

  private makeCells(scene: AdventureBoardScene): BoardCellView[] {
    const terrain = new Map(scene.terrain.map((tile) => [`${tile.column},${tile.row}`, tile.kind]));
    const obstacles = new Set(scene.obstacles.map((item) => `${item.column},${item.row}`));
    return Array.from({ length: scene.columns * scene.rows }, (_, index) => {
      const column = index % scene.columns, row = Math.floor(index / scene.columns), key = `${column},${row}`;
      return { key, column, row, terrain: terrain.get(key), obstacle: obstacles.has(key) };
    });
  }

  private endMovement(): void { this.movementMode = false; this.reachablePositions = []; this.preview = undefined; this.showAllDestinations = false; }
  private isReachableCellFor(candidate: BoardMovementPath, cell: BoardCellView): boolean {
    if (!this.scene) return false;
    const actor = this.scene.entities.find((item) => item.id === 'player');
    if (!actor) return false;
    const footprint = getTacticalCellFootprint(actor.size, this.scene.feetPerCell);
    const point = candidate.path.at(-1)!;
    return this.overlaps({ left: cell.column, top: cell.row, right: cell.column + 1, bottom: cell.row + 1 },
      { left: point.column - footprint.widthCells / 2, top: point.row - footprint.heightCells / 2,
        right: point.column + footprint.widthCells / 2, bottom: point.row + footprint.heightCells / 2 });
  }
  private overlaps(a: { left: number; top: number; right: number; bottom: number }, b: { left: number; top: number; right: number; bottom: number }): boolean {
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  }

  private measureGrid(): void {
    const grid = this.gridElement;
    if (!grid || !this.scene) return;
    const next = grid.getBoundingClientRect().width / this.scene.columns;
    if (Number.isFinite(next) && next > 0 && Math.abs(next - this.cellSizePx) > 0.5) {
      this.zone.run(() => { this.cellSizePx = next; this.changeDetector.detectChanges(); });
    }
  }

  private equippedItems(character: CharacterRecord): MiniatureEquippedItem[] {
    return (['armor', 'shield', 'mainHand', 'offHand'] as const).flatMap((slot) => {
      const item = character.equipment[slot];
      return item ? [{ ...item, slot } as MiniatureEquippedItem] : [];
    });
  }
}
