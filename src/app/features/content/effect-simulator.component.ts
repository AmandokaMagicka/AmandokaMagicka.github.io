import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ABILITY_NAMES, AbilityName } from '../../../engine/rules/abilities';
import { CONDITION_IDS, ConditionId } from '../../../engine/rules/conditions';
import {
  ContentPackEffectDsl, EffectDslValidationResult, EffectPrecondition, validateContentPackEffectDsl,
} from '../../../engine/catalog/content-pack-effects';
import { ContentPack, ContentPackRecord } from '../../../engine/catalog/content-pack-schema';
import {
  EffectRuntimeExpiry, EffectRuntimeSource, assessContentPackEffectCapability,
} from '../../../engine/catalog/content-pack-effect-runtime';
import {
  ContentPackEffectSimulationResult, ContentPackEffectSimulationScenario, simulateContentPackEffect,
} from '../../../engine/catalog/content-pack-effect-simulator';

interface SimulationChoice {
  key: string;
  label: string;
  record: ContentPackRecord;
  raw: unknown;
  validation: EffectDslValidationResult;
  source: EffectRuntimeSource;
}

@Component({
  selector: 'app-effect-simulator',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './effect-simulator.component.html',
  styleUrl: './effect-simulator.component.css',
})
export class EffectSimulatorComponent implements OnChanges {
  @Input({ required: true }) pack!: ContentPack;
  @Input() advanced = false;

  selectedEffectKey = '';
  ability: AbilityName = 'strength';
  testType: 'ability' | 'saving-throw' = 'ability';
  scores: Record<AbilityName, number> = {
    strength: 10, dexterity: 10, constitution: 10, intelligence: 10, wisdom: 10, charisma: 10,
  };
  level = 1;
  conditions: ConditionId[] = [];
  resourceValues: Record<string, number> = {};
  difficultyClass = 15;
  d20 = 10;
  activationCount = 1;
  activationTurn = 0;
  testTurn = 0;
  activationMinute = 0;
  testMinute = 0;
  simulation: ContentPackEffectSimulationResult | null = null;
  error = '';

  readonly abilities = ABILITY_NAMES;
  readonly conditionIds = CONDITION_IDS;
  readonly abilityLabels: Record<AbilityName, string> = {
    strength: 'Força', dexterity: 'Destreza', constitution: 'Constituição', intelligence: 'Inteligência',
    wisdom: 'Sabedoria', charisma: 'Carisma',
  };
  readonly conditionLabels: Record<ConditionId, string> = {
    blinded: 'Cego', charmed: 'Enfeitiçado', deafened: 'Surdo', exhaustion: 'Exaustão', frightened: 'Amedrontado',
    grappled: 'Agarrado', incapacitated: 'Incapacitado', invisible: 'Invisível', paralyzed: 'Paralisado',
    petrified: 'Petrificado', poisoned: 'Envenenado', prone: 'Caído', restrained: 'Contido', stunned: 'Atordoado',
    unconscious: 'Inconsciente',
  };

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['pack']) return;
    this.simulation = null;
    this.error = '';
    const choices = this.choices;
    if (!choices.some((choice) => choice.key === this.selectedEffectKey)) this.selectedEffectKey = choices[0]?.key ?? '';
    this.ensureResourceDefaults();
  }

  get choices(): SimulationChoice[] {
    if (!this.pack) return [];
    const result: SimulationChoice[] = [];
    for (const record of this.pack.records) {
      const rawEffects = record.mechanics['homebrewEffects'];
      if (!Array.isArray(rawEffects)) continue;
      rawEffects.forEach((raw, index) => {
        const validation = validateContentPackEffectDsl(raw);
        const effectId = validation.effect?.id ?? `inválido-${index + 1}`;
        result.push({
          key: `${record.id}:${index}`, label: `${record.name} · ${effectId}`, record, raw, validation,
          source: { packageId: this.pack.id, packageVersion: this.pack.version, category: record.category,
            recordId: record.id, recordRevision: record.revision, effectId: validation.effect?.id ?? 'invalid-effect' },
        });
      });
    }
    return result;
  }

  get selectedChoice(): SimulationChoice | undefined { return this.choices.find((choice) => choice.key === this.selectedEffectKey); }
  get selectedEffect(): ContentPackEffectDsl | undefined { return this.selectedChoice?.validation.effect; }
  get capability(): ReturnType<typeof assessContentPackEffectCapability> | undefined {
    return this.selectedEffect ? assessContentPackEffectCapability(this.selectedEffect, this.selectedChoice?.source) : undefined;
  }
  get resourcePreconditions(): Array<{ resourceId: string; minimum: number }> {
    const requirements = this.selectedEffect?.preconditions.filter((condition) => condition.kind === 'resource-at-least') ?? [];
    const unique = new Map<string, number>();
    for (const condition of requirements) unique.set(condition.resourceId, Math.max(unique.get(condition.resourceId) ?? 0, condition.value));
    return [...unique].map(([resourceId, minimum]) => ({ resourceId, minimum }));
  }
  get conditionOptions(): ConditionId[] {
    const required = this.selectedEffect?.preconditions.filter((condition) => condition.kind === 'has-condition')
      .map((condition) => condition.conditionId) ?? [];
    return [...new Set(required.length ? required : this.conditionIds)];
  }
  get scoreValue(): number { return this.scores[this.ability]; }
  get executionStatus(): string {
    if (!this.selectedChoice) return 'Selecione um efeito salvo no rascunho.';
    if (!this.selectedChoice.validation.valid) return 'DSL inválida';
    return this.capability?.mechanicallyExecutable ? 'Válido e executável neste cenário' : 'Estruturalmente válido · execução indisponível';
  }

  selectEffect(key: string): void {
    this.selectedEffectKey = key;
    this.simulation = null;
    this.error = '';
    this.ensureResourceDefaults();
  }

  setScore(ability: AbilityName, value: number): void { this.scores = { ...this.scores, [ability]: value }; }
  setResource(resourceId: string, value: number): void { this.resourceValues = { ...this.resourceValues, [resourceId]: value }; }

  setCondition(condition: ConditionId, checked: boolean): void {
    this.conditions = checked ? [...new Set([...this.conditions, condition])] : this.conditions.filter((item) => item !== condition);
  }

  isConditionSelected(condition: ConditionId): boolean { return this.conditions.includes(condition); }

  simulate(): void {
    this.error = '';
    const choice = this.selectedChoice;
    if (!choice) { this.error = 'Selecione um efeito do pacote para iniciar a simulação.'; return; }
    const scenario: ContentPackEffectSimulationScenario = {
      ability: this.ability, testType: this.testType, scores: { ...this.scores }, level: this.level,
      conditions: [...this.conditions],
      resources: Object.fromEntries(this.resourcePreconditions.map(({ resourceId }) =>
        [resourceId, this.resourceValues[resourceId] ?? 0])),
      difficultyClass: this.difficultyClass, d20: this.d20, activationCount: this.activationCount,
      activationTurn: this.activationTurn, testTurn: this.testTurn,
      activationMinute: this.activationMinute, testMinute: this.testMinute,
    };
    this.simulation = simulateContentPackEffect(choice.raw, choice.source, choice.record.name, scenario);
  }

  clearSimulation(): void { this.simulation = null; this.error = ''; }

  preconditionLabel(condition: EffectPrecondition): string {
    if (condition.kind === 'has-condition') return `Alvo possui ${this.conditionLabels[condition.conditionId]}`;
    if (condition.kind === 'level-at-least') return `Nível pelo menos ${condition.value}`;
    if (condition.kind === 'ability-score-at-least') return `${this.abilityLabels[condition.ability]} pelo menos ${condition.value}`;
    if (condition.kind === 'resource-at-least') return `${condition.resourceId} pelo menos ${condition.value}`;
    return `Resultado do teste: ${condition.outcome === 'success' ? 'sucesso' : 'falha'}`;
  }

  durationLabel(effect: ContentPackEffectDsl): string {
    switch (effect.duration.kind) {
      case 'instant': return 'Instantânea · consumida no primeiro teste elegível';
      case 'turns': return `${effect.duration.value} turno(s)`;
      case 'minutes': return `${effect.duration.value} minuto(s)`;
      case 'hours': return `${effect.duration.value} hora(s)`;
      case 'until-rest': return `Até descanso ${effect.duration.rest === 'short' ? 'curto' : 'longo'}`;
      case 'indefinite': return 'Indefinida · exige remoção explícita';
    }
  }

  costLabel(effect: ContentPackEffectDsl): string {
    const action = effect.cost.action === 'free' ? 'Livre' : effect.cost.action;
    const resources = effect.cost.resources.map((item) => `${item.amount} ${item.resourceId}`).join(', ');
    return resources ? `${action} · recursos: ${resources}` : action;
  }

  stackingLabel(effect: ContentPackEffectDsl): string {
    const policies: Record<ContentPackEffectDsl['stacking']['policy'], string> = {
      replace: 'Substituir a aplicação anterior', refresh: 'Manter identidade e renovar duração',
      independent: 'Aplicações independentes', highest: 'Maior modificador',
    };
    return `${policies[effect.stacking.policy]} · limite ${effect.stacking.maxStacks}`;
  }

  expiryLabel(expiry: EffectRuntimeExpiry): string {
    switch (expiry.kind) {
      case 'instant': return 'Após um teste elegível';
      case 'indefinite': return 'Sem expiração automática';
      case 'turn': return `Turno ${expiry.turn} de ${expiry.actorId}`;
      case 'time': return `Minuto ${expiry.minute}`;
      case 'rest': return `Após descanso ${expiry.rest === 'short' ? 'curto' : 'longo'}`;
    }
  }

  sourceLabel(choice: SimulationChoice): string {
    const source = choice.source;
    return `${this.pack.name} · ${source.packageVersion} / ${choice.record.name} · revisão ${source.recordRevision} / ${source.effectId}`;
  }

  private ensureResourceDefaults(): void {
    for (const { resourceId } of this.resourcePreconditions) {
      if (this.resourceValues[resourceId] === undefined) this.resourceValues = { ...this.resourceValues, [resourceId]: 0 };
    }
  }
}
