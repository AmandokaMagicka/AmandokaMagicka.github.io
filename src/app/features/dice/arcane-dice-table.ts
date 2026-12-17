import { ChangeDetectorRef, Component, Input, OnDestroy } from '@angular/core';

interface DiceBoxDieResult { value: number; rollId: number | string; }
interface DiceBoxInstance {
  init(): Promise<unknown>;
  roll(notation: string): Promise<DiceBoxDieResult[]>;
  onDieComplete: (result: DiceBoxDieResult) => void;
  clear(): unknown;
  hide(): unknown;
}

@Component({
  selector: 'app-arcane-dice-table',
  standalone: true,
  template: `
    <div class="arcane-dice-scene" role="group" aria-label="Mesa tridimensional de dados">
      <div id="dice-canvas-host" class="dice-box-host"></div>
      @if (showReadyMessage && !initializing && !failed) { <p class="scene-note">A mesa aguarda sua rolagem.</p> }
      @if (failed) { <p class="scene-note" role="status">Mesa 3D indisponível. O resultado será calculado sem a animação física.</p> }
    </div>
  `,
  styleUrl: './arcane-dice-table.css',
})
export class ArcaneDiceTableComponent implements OnDestroy {
  @Input() showReadyMessage = true;
  initialized = false;
  initializing = false;
  failed = false;
  private box: DiceBoxInstance | null = null;
  private initialization: Promise<void> | null = null;
  private destroyed = false;

  constructor(private readonly changeDetector: ChangeDetectorRef) {}

  async roll(sides: number, count: number): Promise<number[]> {
    await this.initialize();
    if (this.destroyed || !this.box) throw new Error('A mesa tridimensional não está disponível.');
    return new Promise<number[]>((resolve, reject) => {
      const results = new Map<number, number>();
      let settled = false;
      const finish = (error?: unknown): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        this.box!.onDieComplete = () => undefined;
        if (error) reject(error);
        else resolve([...results.entries()].sort(([a], [b]) => a - b).map(([, value]) => value));
      };
      const timeout = setTimeout(() => finish(new Error('A física não concluiu todos os dados.')), 10_000);
      this.box!.onDieComplete = (die) => {
        const rollId = Number(die.rollId);
        if (!Number.isInteger(rollId) || !Number.isInteger(die.value)) return finish(new Error('A mesa retornou uma face inválida.'));
        results.set(rollId, die.value);
        if (results.size === count) finish();
      };
      void this.box!.roll(`${count}d${sides}`).catch(finish);
    });
  }

  clear(): void { this.box?.clear(); }

  private initialize(): Promise<void> {
    if (this.initialization) return this.initialization;
    this.initializing = true;
    this.initialization = this.createBox().then(async (box) => {
      if (this.destroyed) return;
      this.box = box;
      await box.init();
      if (!this.destroyed) { this.initialized = true; this.changeDetector.detectChanges(); }
    }).catch((error: unknown) => {
      this.failed = true;
      this.initialization = null;
      if (!this.destroyed) this.changeDetector.detectChanges();
      throw error;
    }).finally(() => {
      this.initializing = false;
    });
    return this.initialization;
  }

  private async createBox(): Promise<DiceBoxInstance> {
    const probe = document.createElement('canvas');
    if (!probe.getContext('webgl2') && !probe.getContext('webgl')) throw new Error('WebGL indisponível.');
    const module = await import('@3d-dice/dice-box');
    const DiceBox = module.default as unknown as new (config: Record<string, unknown>) => DiceBoxInstance;
    const assetPath = new URL('assets/dice-box/', document.baseURI).pathname;
    return new DiceBox({
      container: '#dice-canvas-host',
      assetPath,
      theme: 'ametista-arcana',
      themeColor: '#56376e',
      scale: 9,
      enableShadows: window.innerWidth > 700,
      gravity: 4.5,
      friction: 0.72,
      restitution: 0.32,
      linearDamping: 0.42,
      angularDamping: 0.48,
      throwForce: 5,
      spinForce: 6,
    });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.box?.clear();
    this.box?.hide();
    document.querySelector('#dice-canvas-host')?.replaceChildren();
    this.box = null;
  }
}
