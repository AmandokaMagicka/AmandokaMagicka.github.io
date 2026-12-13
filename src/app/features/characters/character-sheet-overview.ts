import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { CatalogLocaleBundle, CatalogRecord } from '../../../engine/catalog/catalog-types';
import { localizedCatalogEntry, localizedCatalogName } from '../../../engine/catalog/catalog-localization';
import { CharacterCatalogIndex, CharacterRecord, getCharacterLevel, getCharacterSpellcastingStats } from '../../../engine/characters/character';
import { deriveCharacterAbilityValues } from '../../../engine/characters/ability-distribution';
import { MiniatureCatalog } from '../../../engine/characters/miniature-catalog';
import { CharacterMiniatureAppearance, createCharacterMiniatureAppearance } from '../../../engine/characters/miniature-appearance';
import { MiniatureEquippedItem, reconcileMiniatureEquipment } from '../../../engine/characters/miniature-equipment';
import { MiniatureCompositionComponent } from '../../shared/components/miniature-composition/miniature-composition';
import { AbilityName } from '../../../engine/rules/abilities';

const ABILITY_NAMES: AbilityName[] = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'];

@Component({
  selector: 'app-character-sheet-overview',
  standalone: true,
  imports: [MiniatureCompositionComponent],
  template: `
    <section class="sheet-overview" aria-labelledby="sheet-title">
      <header class="overview-hero">
        @if (miniatureCatalog && miniatureAppearance.layers.length) {
          <figure class="overview-portrait" aria-label="Miniatura do personagem">
            <app-miniature-composition [appearance]="miniatureAppearance" [catalog]="miniatureCatalog"
              [speciesId]="character.species?.id ?? '__unknown_species__'" [bodyTypeId]="bodyTypeId"
              [label]="'Miniatura de ' + character.name" />
          </figure>
        }
        <div class="overview-identity">
          <p class="eyebrow">FICHA DE PERSONAGEM</p>
          <h2 id="sheet-title">{{ character.name || 'Personagem sem nome' }}</h2>
          <p>{{ speciesName }}@if (classes.length) { · {{ classes.join(' / ') }} }@if (backgroundName) { · {{ backgroundName }} }</p>
          @if (identityLine) { <p class="identity-details">{{ identityLine }}</p> }
          @if (character.identity?.appearance) { <p class="identity-appearance">{{ character.identity?.appearance }}</p> }
          <div class="identity-metrics">
            @if (level) { <span><b>Nível</b>{{ level }}</span> }
            @if (derived?.proficiencyBonus !== null && derived?.proficiencyBonus !== undefined) { <span><b>Proficiência</b>+{{ derived!.proficiencyBonus }}</span> }
            @if (derived?.armorClass) { <span><b>Classe de Armadura</b>{{ derived!.armorClass!.total }}</span> }
            @if (derived?.passivePerception !== null && derived?.passivePerception !== undefined) { <span><b>Percepção passiva</b>{{ derived!.passivePerception }}</span> }
          </div>
          @if (editable) { <button class="overview-edit" type="button" (click)="editStep.emit(1)">Editar identidade</button> }
        </div>
      </header>

      <div class="overview-grid">
        @if (narrativeLines.length) { <section class="overview-panel narrative-panel"><h3>História e personalidade</h3>@for (line of narrativeLines; track line.label) { <p class="detail-line"><b>{{ line.label }}:</b> {{ line.value }}</p> }</section> }
        @if (character.hitPoints || derived?.hitPoints || character.armorClassSetup || character.movement) {
          <section class="overview-panel vital-panel"><h3>Vitalidade e combate</h3>
            @if (character.hitPoints || derived?.hitPoints) { <p><b>Pontos de vida</b><span>{{ character.hitPoints?.current ?? derived?.hitPoints?.current ?? '—' }} / {{ character.hitPoints?.maximum ?? derived?.hitPoints?.maximum ?? '—' }} PV</span></p> }
            @if (character.hitPoints?.temporary) { <p><b>PV temporários</b><span>{{ character.hitPoints?.temporary }}</span></p> }
            @if (derived?.armorClass) { <p><b>Classe de Armadura</b><span>{{ derived!.armorClass!.total }} · {{ derived!.armorClass!.formula.name }}</span></p> }
            @for (movement of movementEntries; track movement[0]) { <p><b>{{ movementName(movement[0]) }}</b><span>{{ movement[1] }} pés</span></p> }
            @if (character.experience) { <p><b>Experiência</b><span>{{ character.experience }} XP</span></p> }
          </section>
        }

        @if (character.abilities) {
          <section class="overview-panel ability-panel"><h3>Atributos</h3><div class="ability-list">
            @for (ability of abilities; track ability.id) { <div><span>{{ ability.label }}</span><b>{{ ability.score }}</b><small>{{ signed(ability.modifier) }}</small></div> }
          </div>@if (editable) { <button class="overview-edit" type="button" (click)="editStep.emit(4)">Editar atributos</button> }</section>
        }

        @if (derived?.skills?.length) {
          <section class="overview-panel skill-panel"><h3>Perícias</h3><ul class="compact-list">
            @for (skill of derived!.skills; track skill.skill) { <li><span>{{ skillName(skill.skill) }} <small>({{ abilityLabel(skill.ability) }})</small></span><b>{{ signed(skill.total) }}</b></li> }
          </ul>@if (editable) { <button class="overview-edit" type="button" (click)="editStep.emit(5)">Editar perícias</button> }</section>
        }

        @if (proficientSaves.length) {
          <section class="overview-panel"><h3>Testes de resistência</h3><ul class="compact-list">
            @for (save of proficientSaves; track save.ability) { <li><span>{{ abilityLabel(save.ability) }}</span><b>{{ signed(save.total) }}</b></li> }
          </ul></section>
        }

        @if (proficiencyLines.length || character.languages.length) {
          <section class="overview-panel"><h3>Proficiências e idiomas</h3>
            @for (line of proficiencyLines; track line) { <p class="detail-line">{{ line }}</p> }
            @if (character.languages.length) { <p class="detail-line"><b>Idiomas:</b> {{ languageNames.join(', ') }}</p> }
            @if (editable) { <button class="overview-edit" type="button" (click)="editStep.emit(character.languages.length ? 3 : 5)">Editar escolhas</button> }
          </section>
        }

        @if (featureLines.length || character.feats.length) {
          <section class="overview-panel"><h3>Características e talentos</h3>
            @for (feature of featureLines; track feature) { <p class="detail-line">{{ feature }}</p> }
            @for (feat of character.feats; track feat.id) { <p class="detail-line">{{ referenceName(feat) }}</p> }
            @if (editable) { <button class="overview-edit" type="button" (click)="editStep.emit(3)">Editar características</button> }
          </section>
        }

        @if (spellcasting.length || spellNames.length || spellResources.length) {
          <section class="overview-panel spell-panel"><h3>Magias e conjuração</h3>
            @for (casting of spellcasting; track casting.source) { <p class="detail-line"><b>{{ casting.source }}</b> · {{ abilityLabel(casting.ability) }} · CD {{ casting.saveDC }} · ataque {{ signed(casting.attackBonus) }}</p> }
            @if (spellResources.length) { <p class="detail-line">{{ spellResources.map(resource => resource.name + ' ' + resource.current + '/' + resource.maximum).join(' · ') }}</p> }
            @if (spellNames.length) { <ul class="compact-list">@for (spell of spellNames; track $index) { <li><span>{{ spell.name }} <small>· {{ spell.kind }} · {{ spell.source }}</small></span></li> }</ul> }
            @if (editable) { <button class="overview-edit" type="button" (click)="editStep.emit(7)">Editar magias</button> }
          </section>
        }

        @if (character.inventory.length || hasCurrency || equipmentLines.length) {
          <section class="overview-panel inventory-panel"><h3>Equipamentos e inventário</h3>
            @for (item of equipmentLines; track item.slot) { <p class="detail-line"><b>{{ item.slot }}:</b> {{ item.name }}</p> }
            @for (item of inventoryLines; track $index) { <p class="detail-line">{{ item.name }} <span>× {{ item.quantity }}</span></p> }
            @if (hasCurrency) { <p class="detail-line"><b>Moedas</b> · {{ currencyLine }}</p> }
            @if (editable) { <button class="overview-edit" type="button" (click)="editStep.emit(6)">Editar equipamentos</button> }
          </section>
        }
      </div>
    </section>
  `,
  styleUrl: './character-sheet-overview.css',
})
export class CharacterSheetOverviewComponent implements OnChanges {
  @Input({ required: true }) character!: CharacterRecord;
  @Input({ required: true }) index!: CharacterCatalogIndex;
  @Input() locale?: CatalogLocaleBundle;
  @Input() miniatureCatalog?: MiniatureCatalog;
  @Input() editable = false;
  @Output() editStep = new EventEmitter<number>();
  private derivedValues: ReturnType<typeof deriveCharacterAbilityValues> = null;

  ngOnChanges(_changes: SimpleChanges): void { try { this.derivedValues = this.character && this.index ? deriveCharacterAbilityValues(this.character, this.index) : null; } catch { this.derivedValues = null; } }
  get derived() { return this.derivedValues; }
  get level(): number { return getCharacterLevel(this.character); }
  get classes(): string[] { return (this.character.classProgression ?? []).map(item => `${this.referenceName({ category: 'classes', id: item.classId })} ${item.levels}`); }
  get speciesName(): string { return this.referenceName(this.character.species); }
  get backgroundName(): string { return this.character.background ? this.referenceName(this.character.background) : ''; }
  get identityLine(): string { const identity=this.character.identity; const alignments:Record<string,string>={'lawful-good':'Leal e bom','neutral-good':'Neutro e bom','chaotic-good':'Caótico e bom','lawful-neutral':'Leal e neutro','true-neutral':'Neutro','chaotic-neutral':'Caótico e neutro','lawful-evil':'Leal e mau','neutral-evil':'Neutro e mau','chaotic-evil':'Caótico e mau',unaligned:'Sem alinhamento'}; return [identity?.nickname, identity?.age ? `${identity.age} anos` : '', identity?.gender, identity?.alignment ? alignments[identity.alignment] ?? identity.alignment : '', identity?.height ? `${identity.height} cm` : '', identity?.weight ? `${identity.weight} kg` : ''].filter(Boolean).join(' · '); }
  get narrativeLines(): Array<{label:string;value:string}> { const narrative=this.character.narrative; return narrative ? [{label:'Personalidade',value:narrative.personality},{label:'Ideais',value:narrative.ideals},{label:'Vínculos',value:narrative.bonds},{label:'Defeitos',value:narrative.flaws},{label:'História',value:narrative.backstory},{label:'Objetivos',value:narrative.objectives??''},{label:'Motivações',value:narrative.motivations??''},{label:'Notas',value:narrative.notes}].filter(line=>!!line.value.trim()) : []; }
  get abilities() { const derived = this.derived; return derived ? ABILITY_NAMES.map(id => ({ id, label: ({strength:'Força',dexterity:'Destreza',constitution:'Constituição',intelligence:'Inteligência',wisdom:'Sabedoria',charisma:'Carisma'} as Record<AbilityName,string>)[id], score: derived.scores[id], modifier: derived.modifiers[id] })) : []; }
  get movementEntries(): Array<[string, number]> { return Object.entries(this.character.movement ?? {}).filter((entry): entry is [string, number] => typeof entry[1] === 'number' && entry[1] > 0); }
  get proficiencyLines(): string[] {
    const labels = new Map<string, string>();
    for (const grant of this.character.proficiencies ?? []) {
      const group = grant.kind === 'skill' ? 'Perícias' : grant.kind === 'saving-throw' ? 'Testes de resistência' : grant.kind === 'tool' ? 'Ferramentas' : 'Outras proficiências';
      const name = grant.target.startsWith('skill:') ? this.skillName(grant.target.slice(6)) : grant.target;
      const rank = grant.kind === 'skill' ? grant.rank === 'expertise' ? ' (especialização)' : ' (proficiente)' : '';
      labels.set(group, `${labels.get(group) ? `${labels.get(group)} · ` : `${group}: `}${name}${rank}`);
    }
    return [...labels.values()];
  }
  get languageNames(): string[] { return (this.character.languages ?? []).map(ref => this.referenceName(ref)); }
  get featureLines(): string[] {
    const refs = [this.character.species, ...(this.character.classProgression ?? []).flatMap(item => [
      { category: 'classes' as const, id: item.classId }, ...(item.subclassId ? [{ category: 'subclasses' as const, id: item.subclassId }] : []),
    ]), this.character.background].filter((ref): ref is NonNullable<typeof ref> => !!ref);
    return refs.flatMap(ref => {
      const record = this.findRecord(ref);
      if (!record) return [];
      const key = record.category === 'species' ? 'traits' : record.category === 'backgrounds' ? 'benefits' : 'features';
      const entries = record.mechanics[key];
      if (!Array.isArray(entries)) return [];
      return entries.flatMap(entry => typeof entry === 'object' && entry !== null && typeof (entry as Record<string, unknown>)['name'] === 'string'
        ? [localizedCatalogEntry(record, entry as Record<string, unknown>, 'name', String((entry as Record<string, unknown>)['name']), this.locale)] : []);
    });
  }
  get spellcasting() { try { return getCharacterSpellcastingStats(this.character); } catch { return []; } }
  get spellNames() { return (this.character.spellSelections?.length ? this.character.spellSelections.map(selection => ({ ref: selection.spell, kind: selection.kind, source: selection.source.name })) : (this.character.spells ?? []).map(ref => ({ ref, kind: 'Magia', source: '' }))).map(item => ({ name: this.referenceName(item.ref), kind: item.kind, source: item.source })); }
  get spellResources() { return (this.character.resources ?? []).filter(resource => resource.id.startsWith('spell-slot:')); }
  get inventoryLines() { return (this.character.inventory ?? []).map(item => ({ name: this.referenceName(item.item), quantity: item.quantity })); }
  get equipmentLines() { return Object.entries(this.character.equipment ?? {}).flatMap(([slot, item]) => item ? [{ slot: ({armor:'Armadura',shield:'Escudo',mainHand:'Mão principal',offHand:'Mão secundária'} as Record<string,string>)[slot] ?? slot, name: this.referenceName(item) }] : []); }
  get hasCurrency(): boolean { return !!this.character.currency && (this.character.status !== 'draft' || Object.values(this.character.currency).some(value => value > 0)); }
  get currencyLine(): string { return Object.entries(this.character.currency ?? {}).map(([coin, amount]) => `${amount} ${coin.toUpperCase()}`).join(' · '); }
  get proficientSaves() { return this.derived?.savingThrows.filter(save => save.proficient) ?? []; }
  get miniatureAppearance(): CharacterMiniatureAppearance { return this.miniatureCatalog ? reconcileMiniatureEquipment(this.character.miniatureAppearance ?? createCharacterMiniatureAppearance(), this.miniatureCatalog, this.equippedItems, this.character.species?.id).appearance : this.character.miniatureAppearance ?? createCharacterMiniatureAppearance(); }
  get bodyTypeId(): string { return this.miniatureAppearance.bodyTypeId ?? this.miniatureCatalog?.bodyTypes[0]?.id ?? 'humanoid-standard'; }
  get equippedItems(): MiniatureEquippedItem[] { return (this.character.inventory ?? []).flatMap(item => (item.equippedSlots ?? []).map(slot => ({ slot, category: item.item.category, id: item.item.id })))
    .filter((item): item is MiniatureEquippedItem => ['equipment', 'weapons', 'armor', 'shields', 'tools'].includes(item.category)); }
  referenceName(ref?: { category: string; id: string }): string {
    if (!ref) return 'Não informado';
    const record = this.findRecord(ref);
    return record ? localizedCatalogName(record, this.locale) : ref.id;
  }
  skillName(skill: string): string { const key = skill.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`); return this.locale?.translations[`skills.${key}`] ?? skill; }
  abilityLabel(ability: AbilityName): string { return ({strength:'Força',dexterity:'Destreza',constitution:'Constituição',intelligence:'Inteligência',wisdom:'Sabedoria',charisma:'Carisma'} as Record<AbilityName,string>)[ability]; }
  signed(value: number): string { return value >= 0 ? `+${value}` : String(value); }
  movementName(kind: string): string { return ({walk:'Caminhada',climb:'Escalada',fly:'Voo',swim:'Natação',burrow:'Escavação'} as Record<string,string>)[kind] ?? kind; }
  private findRecord(ref: { category: string; id: string }): CatalogRecord | undefined { return this.index?.catalogs.get(ref.category as never)?.records.find(record => record.id === ref.id); }
}
