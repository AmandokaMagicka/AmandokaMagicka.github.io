import { Component, input } from '@angular/core';

export const ARCANO_ICON_NAMES = [
  'soul-jewel', 'reliquary', 'destiny-clock', 'grimoire', 'ritual-seal', 'celestial-crest', 'ornate-key', 'occult-eye',
  'achievement-medal', 'arcane-die', 'relic-blade', 'esoteric-compass', 'arcane-quill', 'ritual-gear', 'bell', 'identity-seal',
  'class-crest', 'species-mark', 'specialized-rune', 'condition-seal', 'fragmented-relic', 'crescent-moon', 'rising-star', 'constellation', 'rose-rosette',
] as const;

export type ArcanoIconName = typeof ARCANO_ICON_NAMES[number];
export type ArcanoIconDetail = 'compact' | 'ornate';

@Component({
  selector: 'app-arcano-icon',
  standalone: true,
  template: `
    <svg class="arcano-icon" [class.arcano-icon--ornate]="detail() === 'ornate'"
      viewBox="0 0 48 48" focusable="false"
      [attr.role]="label() ? 'img' : null"
      [attr.aria-label]="label() || null"
      [attr.aria-hidden]="label() ? null : 'true'">
      <use [attr.href]="'assets/artistic/icons/arcano-icons.svg#' + name()"></use>
    </svg>
  `,
  styles: `
    :host { display:inline-flex; flex:0 0 auto; width:1.2em; height:1.2em; vertical-align:-.18em; color:inherit; }
    .arcano-icon { display:block; width:100%; height:100%; overflow:visible; }
    .arcano-icon--ornate { filter:drop-shadow(0 0 3px color-mix(in srgb, currentColor 28%, transparent)); }
  `,
})
export class ArcanoIconComponent {
  readonly name = input.required<ArcanoIconName>();
  readonly label = input('');
  readonly detail = input<ArcanoIconDetail>('compact');
}
