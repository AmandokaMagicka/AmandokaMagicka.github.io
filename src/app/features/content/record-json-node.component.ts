import { Component, EventEmitter, forwardRef, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SafeJsonObject, SafeJsonValue } from '../../../engine/catalog/content-pack-schema';

type JsonKind = 'text' | 'number' | 'boolean' | 'object' | 'array' | 'null';
interface ObjectEntry { key: string; value: SafeJsonValue; }

@Component({
  selector: 'app-record-json-node',
  standalone: true,
  imports: [FormsModule, forwardRef(() => RecordJsonNodeComponent)],
  template: `
    <div class="json-node" [class.json-node--nested]="depth > 0">
      @if (kind === 'object') {
        <fieldset class="json-structure">
          <legend>{{ label }} · objeto</legend>
          @for (entry of objectEntries; track entry.key) {
            <div class="json-entry">
              <label class="json-key" [for]="controlId + '-key-' + $index">Nome do campo
                <input [id]="controlId + '-key-' + $index" [ngModel]="entry.key" (ngModelChange)="renameProperty(entry.key, $event)"
                  [ngModelOptions]="standalone" maxlength="64" autocomplete="off" />
              </label>
              <button class="json-remove" type="button" (click)="removeProperty(entry.key)" [attr.aria-label]="'Remover campo ' + entry.key">Remover</button>
              <app-record-json-node [label]="entry.key" [value]="entry.value" [depth]="depth + 1"
                (valueChange)="setProperty(entry.key, $event)" />
            </div>
          }
          <div class="json-add-row">
            <label class="json-key" [for]="controlId + '-new-key'">Novo campo
              <input [id]="controlId + '-new-key'" [(ngModel)]="newPropertyName" [ngModelOptions]="standalone" maxlength="64" autocomplete="off" />
            </label>
            <label class="json-kind" [for]="controlId + '-new-kind'">Tipo
              <select [id]="controlId + '-new-kind'" [(ngModel)]="newValueKind" [ngModelOptions]="standalone">
                <option value="text">Texto</option><option value="number">Número</option><option value="boolean">Sim/não</option>
                <option value="object">Grupo</option><option value="array">Lista</option><option value="null">Vazio</option>
              </select>
            </label>
            <button class="json-add" type="button" (click)="addProperty()" [disabled]="depth >= 8 || objectEntries.length >= 128">Adicionar campo</button>
          </div>
          @if (error) { <p class="json-error" role="alert">{{ error }}</p> }
        </fieldset>
      } @else if (kind === 'array') {
        <fieldset class="json-structure">
          <legend>{{ label }} · lista</legend>
          @for (item of arrayItems; track $index) {
            <div class="json-entry json-entry--array">
              <span class="json-index" aria-hidden="true">{{ $index + 1 }}</span>
              <app-record-json-node [label]="label + ' · item ' + ($index + 1)" [value]="item" [depth]="depth + 1"
                (valueChange)="setArrayItem($index, $event)" />
              <button class="json-remove" type="button" (click)="removeArrayItem($index)" [attr.aria-label]="'Remover item ' + ($index + 1) + ' de ' + label">Remover</button>
            </div>
          }
          <div class="json-add-row">
            <label class="json-kind" [for]="controlId + '-item-kind'">Novo item
              <select [id]="controlId + '-item-kind'" [(ngModel)]="newValueKind" [ngModelOptions]="standalone">
                <option value="text">Texto</option><option value="number">Número</option><option value="boolean">Sim/não</option>
                <option value="object">Grupo</option><option value="array">Lista</option><option value="null">Vazio</option>
              </select>
            </label>
            <button class="json-add" type="button" (click)="addArrayItem()" [disabled]="depth >= 8 || arrayItems.length >= 256">Adicionar item</button>
          </div>
        </fieldset>
      } @else {
        <div class="json-scalar">
          <label class="json-kind" [for]="controlId + '-type'">{{ label }} · tipo
            <select [id]="controlId + '-type'" [ngModel]="kind" (ngModelChange)="changeKind($event)" [ngModelOptions]="standalone" [disabled]="lockKind">
              <option value="text">Texto</option><option value="number">Número</option><option value="boolean">Sim/não</option>
              <option value="object">Grupo</option><option value="array">Lista</option><option value="null">Vazio</option>
            </select>
          </label>
          @if (kind === 'text') {
            <label class="json-value" [for]="controlId + '-text'">Valor de {{ label }}
              <input [id]="controlId + '-text'" [ngModel]="value" (ngModelChange)="setValue($event)" [ngModelOptions]="standalone" maxlength="16000" />
            </label>
          } @else if (kind === 'number') {
            <label class="json-value" [for]="controlId + '-number'">Valor numérico de {{ label }}
              <input [id]="controlId + '-number'" type="number" [ngModel]="value" (ngModelChange)="setNumber($event)" [ngModelOptions]="standalone" />
            </label>
          } @else if (kind === 'boolean') {
            <label class="json-check" [for]="controlId + '-boolean'">
              <input [id]="controlId + '-boolean'" type="checkbox" [ngModel]="value" (ngModelChange)="setValue($event)" [ngModelOptions]="standalone" />
              {{ label }}
            </label>
          } @else { <span class="json-null">Valor vazio</span> }
        </div>
      }
    </div>
  `,
  styleUrl: './record-json-node.component.css',
})
export class RecordJsonNodeComponent {
  private static sequence = 0;
  @Input({ required: true }) value: SafeJsonValue = null;
  @Input() label = 'Campo';
  @Input() depth = 0;
  @Input() lockKind = false;
  @Output() readonly valueChange = new EventEmitter<SafeJsonValue>();

  readonly controlId = 'record-json-' + ++RecordJsonNodeComponent.sequence;
  readonly standalone = { standalone: true };
  newPropertyName = '';
  newValueKind: JsonKind = 'text';
  error = '';

  get kind(): JsonKind {
    if (this.value === null) return 'null';
    if (Array.isArray(this.value)) return 'array';
    if (typeof this.value === 'object') return 'object';
    if (typeof this.value === 'number') return 'number';
    if (typeof this.value === 'boolean') return 'boolean';
    return 'text';
  }

  get objectEntries(): ObjectEntry[] {
    return this.kind === 'object' ? Object.entries(this.value as SafeJsonObject).map(([key, value]) => ({ key, value })) : [];
  }

  get arrayItems(): SafeJsonValue[] { return this.kind === 'array' ? [...this.value as SafeJsonValue[]] : []; }

  setValue(value: SafeJsonValue): void { this.valueChange.emit(value); }

  setNumber(value: number | null): void {
    if (value !== null && Number.isFinite(value)) this.setValue(value);
  }

  changeKind(kind: JsonKind): void { this.setValue(defaultValue(kind)); }

  setProperty(key: string, value: SafeJsonValue): void {
    if (this.kind !== 'object') return;
    this.setValue({ ...(this.value as SafeJsonObject), [key]: value });
  }

  renameProperty(previous: string, next: string): void {
    const key = next.trim();
    const object = this.value as SafeJsonObject;
    if (!key || key === previous) return;
    if (!safeKey(key)) { this.error = 'Use um nome com até 64 caracteres. Chaves reservadas para código não são aceitas.'; return; }
    if (Object.prototype.hasOwnProperty.call(object, key)) { this.error = 'Já existe um campo com esse nome.'; return; }
    const entries = Object.entries(object).map(([entryKey, value]) => [entryKey === previous ? key : entryKey, value]);
    this.error = '';
    this.setValue(Object.fromEntries(entries) as SafeJsonObject);
  }

  removeProperty(key: string): void {
    const next = { ...(this.value as SafeJsonObject) };
    delete next[key];
    this.error = '';
    this.setValue(next);
  }

  addProperty(): void {
    const key = this.newPropertyName.trim();
    const object = this.value as SafeJsonObject;
    if (!key) { this.error = 'Informe o nome do campo.'; return; }
    if (!safeKey(key)) { this.error = 'Use um nome com até 64 caracteres. Chaves reservadas para código não são aceitas.'; return; }
    if (Object.prototype.hasOwnProperty.call(object, key)) { this.error = 'Já existe um campo com esse nome.'; return; }
    if (Object.keys(object).length >= 128) { this.error = 'O objeto atingiu o limite de 128 campos.'; return; }
    this.error = '';
    this.setValue({ ...object, [key]: defaultValue(this.newValueKind) });
    this.newPropertyName = '';
  }

  setArrayItem(index: number, value: SafeJsonValue): void {
    const items = [...this.value as SafeJsonValue[]];
    items[index] = value;
    this.setValue(items);
  }

  addArrayItem(): void {
    const items = [...this.value as SafeJsonValue[]];
    if (items.length >= 256) return;
    items.push(defaultValue(this.newValueKind));
    this.setValue(items);
  }

  removeArrayItem(index: number): void {
    this.setValue((this.value as SafeJsonValue[]).filter((_item, itemIndex) => itemIndex !== index));
  }
}

function defaultValue(kind: JsonKind): SafeJsonValue {
  switch (kind) {
    case 'text': return '';
    case 'number': return 0;
    case 'boolean': return false;
    case 'object': return {};
    case 'array': return [];
    case 'null': return null;
  }
}

function safeKey(value: string): boolean {
  const normalized = value.toLowerCase().replace(/[-_]/g, '');
  return value.length <= 64 && !['eval', 'javascript', 'script', 'scriptcode', 'sourcecode', 'code', 'function', 'functionbody'].includes(normalized)
    && !['__proto__', 'prototype', 'constructor'].includes(value);
}
