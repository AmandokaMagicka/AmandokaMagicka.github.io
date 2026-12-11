import { AdventureBoardScene } from './board';

/** Small fixed scenes exercise distinct dimensions, terrain, obstacles and creature footprints. */
export const ADVENTURE_BOARD_SCENES: readonly AdventureBoardScene[] = [
  {
    formatVersion: 1, id: 'scene.moonlit-grove', name: 'Bosque do Luar',
    description: 'Clareira de pedra entre musgo, água rasa e ruínas antigas.',
    columns: 14, rows: 10, feetPerCell: 5,
    terrain: [
      { column: 5, row: 1, kind: 'moss' }, { column: 6, row: 1, kind: 'moss' },
      { column: 5, row: 2, kind: 'moss' }, { column: 6, row: 2, kind: 'moss' },
      { column: 10, row: 1, kind: 'shallow-water', difficult: true }, { column: 11, row: 1, kind: 'shallow-water', difficult: true },
      { column: 10, row: 2, kind: 'shallow-water', difficult: true }, { column: 11, row: 2, kind: 'shallow-water', difficult: true },
      { column: 2, row: 7, kind: 'stone' }, { column: 3, row: 7, kind: 'stone' },
      { column: 2, row: 8, kind: 'stone' }, { column: 3, row: 8, kind: 'stone' },
      { column: 8, row: 8, kind: 'wall' }, { column: 9, row: 8, kind: 'wall' },
    ],
    obstacles: [{ column: 8, row: 8 }, { column: 9, row: 8 }],
    entities: [
      { id: 'player', name: 'Personagem', kind: 'character', size: 'Medium', position: { column: 2.5, row: 2.5 } },
      { id: 'goblin-minion', name: 'Goblin Minion', kind: 'creature', size: 'Small', position: { column: 4.5, row: 2.5 } },
      { id: 'grove-guide', name: 'Guia da Clareira', kind: 'npc', size: 'Medium', position: { column: 7.5, row: 4.5 } },
      { id: 'stone-sentinel', name: 'Sentinela de Pedra', kind: 'creature', size: 'Large', position: { column: 11, row: 6 } },
    ],
    objects: [
      { id: 'moon-altar', name: 'Altar lunar', kind: 'altar', position: { column: 4, row: 5 }, hidden: true,
        actions: [
          { id: 'perceive', label: 'Procurar sinais', rangeFeet: 30, outcome: 'discover',
            check: { type: 'skill', skill: 'perception', difficultyClass: { kind: 'custom', value: 12, label: 'Perceber o altar' } } },
          { id: 'investigate', label: 'Investigar o altar', rangeFeet: 5, requires: 'discovered', outcome: 'investigate',
            check: { type: 'skill', skill: 'investigation', difficultyClass: { kind: 'custom', value: 12, label: 'Investigar o altar' } } },
          { id: 'activate', label: 'Ativar o altar', rangeFeet: 5, requires: 'investigated', outcome: 'activate',
            check: { type: 'skill', skill: 'arcana', difficultyClass: { kind: 'custom', value: 12, label: 'Ativar o altar' } } },
        ] },
      { id: 'grove-gate', name: 'Portão em ruínas', kind: 'door', position: { column: 9, row: 4 },
        actions: [{ id: 'open', label: 'Forçar o portão', rangeFeet: 5, outcome: 'open',
          check: { type: 'skill', skill: 'athletics', ability: 'strength', difficultyClass: { kind: 'custom', value: 12, label: 'Forçar o portão' } } }] },
    ],
  },
  {
    formatVersion: 1, id: 'scene.sunken-crypt', name: 'Cripta Afundada',
    description: 'Galeria subterrânea em pedra, com pilares, poças e sarcófago.',
    columns: 10, rows: 12, feetPerCell: 5,
    terrain: [
      { column: 1, row: 1, kind: 'stone' }, { column: 2, row: 1, kind: 'stone' },
      { column: 7, row: 1, kind: 'stone' }, { column: 8, row: 1, kind: 'stone' },
      { column: 1, row: 2, kind: 'stone' }, { column: 8, row: 2, kind: 'stone' },
      { column: 2, row: 9, kind: 'shallow-water', difficult: true }, { column: 3, row: 9, kind: 'shallow-water', difficult: true },
      { column: 2, row: 10, kind: 'shallow-water', difficult: true }, { column: 3, row: 10, kind: 'shallow-water', difficult: true },
      { column: 6, row: 5, kind: 'wall' }, { column: 6, row: 6, kind: 'wall' },
    ],
    obstacles: [{ column: 6, row: 5 }, { column: 6, row: 6 }],
    entities: [
      { id: 'player', name: 'Personagem', kind: 'character', size: 'Medium', position: { column: 2.5, row: 3.5 } },
      { id: 'crypt-warden', name: 'Guardião da Cripta', kind: 'npc', size: 'Small', position: { column: 7.5, row: 3.5 } },
      { id: 'crypt-wisp', name: 'Fagulha espectral', kind: 'creature', size: 'Tiny', position: { column: 4.25, row: 8.25 } },
      { id: 'goblin-minion', name: 'Vigia do Sarcófago', kind: 'creature', size: 'Medium', position: { column: 5.5, row: 9.5 } },
    ],
    objects: [
      { id: 'crypt-sarcophagus', name: 'Sarcófago selado', kind: 'chest', position: { column: 7, row: 8 },
        actions: [{ id: 'open', label: 'Abrir o sarcófago', rangeFeet: 5, outcome: 'open',
          check: { type: 'ability', ability: 'strength', difficultyClass: { kind: 'custom', value: 14, label: 'Abrir o sarcófago' } } }] },
      { id: 'crypt-door', name: 'Porta de bronze', kind: 'door', position: { column: 4, row: 2 },
        actions: [{ id: 'open', label: 'Abrir a porta', rangeFeet: 5, outcome: 'open' }] },
    ],
  },
];
