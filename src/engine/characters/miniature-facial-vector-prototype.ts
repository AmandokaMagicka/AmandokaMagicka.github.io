import { CharacterMiniatureAppearance } from './miniature-appearance';
import { MiniatureCatalog, MiniatureCatalogComponent, MiniaturePoint } from './miniature-catalog';
import { MiniatureComposition, MiniatureCompositionLayer, composeCharacterMiniature } from './miniature-composition';

export const FACIAL_VECTOR_VARIANTS = {
  eyes: [
    { id: 'almond', name: 'Amendoado sereno' },
    { id: 'lifted', name: 'Canto elevado' },
    { id: 'open', name: 'Aberto e suave' },
  ],
  eyebrows: [
    { id: 'natural', name: 'Arco natural' },
    { id: 'arched', name: 'Arco definido' },
    { id: 'straight', name: 'Traço reto' },
  ],
  nose: [
    { id: 'soft', name: 'Sombra suave' },
    { id: 'defined', name: 'Ponte definida' },
    { id: 'upturned', name: 'Ponta delicada' },
  ],
  mouth: [
    { id: 'closed', name: 'Lábios naturais' },
    { id: 'smile', name: 'Sorriso leve' },
    { id: 'open-smile', name: 'Sorriso aberto' },
  ],
} as const;

export type FacialVectorCategory = keyof typeof FACIAL_VECTOR_VARIANTS;
export type FacialVectorSelection = Record<FacialVectorCategory, string>;
export interface FacialVectorPalette {
  iris: string;
  skin: string;
  lipstick: string;
}

const HEX_COLOR = /^#[\da-f]{6}$/i;
const CATEGORY_ORDER: Record<FacialVectorCategory, number> = { eyes: 40, eyebrows: 45, nose: 50, mouth: 55 };

/** Composes private vector studies with the existing PNG body, using its registered facial anchors. */
export function composeFacialVectorPrototype(
  appearance: CharacterMiniatureAppearance,
  catalog: MiniatureCatalog,
  body: MiniatureCatalogComponent,
  speciesId: string,
  bodyTypeId: string,
  selection: FacialVectorSelection,
  palette: FacialVectorPalette,
): MiniatureComposition {
  const base = composeCharacterMiniature(appearance, catalog, speciesId, bodyTypeId);
  const anchors = body.anchors;
  const entries: Array<{ category: FacialVectorCategory; anchorName: string }> = [
    { category: 'eyebrows', anchorName: 'eyebrows' },
    { category: 'eyes', anchorName: 'eyes' },
    { category: 'nose', anchorName: 'nose' },
    { category: 'mouth', anchorName: 'mouth' },
  ];
  for (const { category, anchorName } of entries) {
    const anchor = anchors[anchorName];
    if (!anchor) {
      base.issues.push({ code: 'anchor-unavailable', message: `A base masculina não fornece a âncora ${anchorName}.`, componentId: `f5c.vector.${category}` });
      continue;
    }
    const variant = FACIAL_VECTOR_VARIANTS[category].find((item) => item.id === selection[category]);
    if (!variant) continue;
    const svg = renderFacialVector(category, variant.id, anchor, palette);
    const layer: MiniatureCompositionLayer = {
      layerId: `f5c-vector-${category}`,
      componentId: `f5c.vector.${category}.${variant.id}`,
      component: category,
      source: svgDataUrl(svg),
      sourceWidth: catalog.coordinateSystem.canvasWidth,
      sourceHeight: catalog.coordinateSystem.canvasHeight,
      order: CATEGORY_ORDER[category],
      left: 0,
      top: 0,
      width: 100,
      height: 100,
      rotation: 0,
      opacity: 1,
      sourceColors: {},
      colorSlotModes: {},
      colors: {},
    };
    base.layers.push(layer);
  }
  base.layers.sort((a, b) => a.order - b.order);
  return base;
}

/** Renders one independently replaceable feature as a full-canvas transparent SVG. */
export function renderFacialVector(
  category: FacialVectorCategory,
  variant: string,
  anchor: MiniaturePoint,
  palette: FacialVectorPalette,
): string {
  const iris = safeColor(palette.iris, '#8b5437');
  const skin = safeColor(palette.skin, '#ffb46f');
  const lipstick = safeColor(palette.lipstick, '');
  const origin = `translate(${(anchor.x * 1024).toFixed(2)} ${(anchor.y * 1024).toFixed(2)})`;
  const art = category === 'eyes' ? eyes(variant, iris)
    : category === 'eyebrows' ? eyebrows(variant)
      : category === 'nose' ? nose(variant, skin)
        : mouth(variant, lipstick);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024" role="img"><g transform="${origin}">${art}</g></svg>`;
}

export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function eyes(variant: string, iris: string): string {
  const near = variant === 'lifted'
    ? 'M-32 -3 C-22 -12 -8 -13 7 -7 Q1 6 -13 8 Q-26 7 -32 -3Z'
    : variant === 'open'
      ? 'M-31 -4 C-20 -15 -5 -14 8 -5 C6 7 -4 13 -17 10 Q-28 8 -31 -4Z'
      : 'M-32 -4 C-21 -13 -7 -13 8 -6 C4 5 -6 11 -19 9 Q-29 7 -32 -4Z';
  const far = variant === 'lifted'
    ? 'M27 -3 Q37 -10 49 -7 Q46 2 37 5 Q30 4 27 -3Z'
    : variant === 'open'
      ? 'M27 -3 Q38 -12 49 -6 Q48 4 38 6 Q30 5 27 -3Z'
      : 'M27 -3 Q38 -10 49 -6 Q46 3 37 5 Q30 4 27 -3Z';
  const nearIris = variant === 'open' ? 'rx="7.3" ry="9.3"' : 'rx="7.1" ry="8.3"';
  return `
    <g stroke-linejoin="round" stroke-linecap="round">
      <path d="${near.replaceAll('Z', 'Z')} M27 -3 Q38 -10 49 -6 Q46 3 37 5 Q30 4 27 -3Z" fill="#91583f" opacity=".19" transform="translate(0 5)"/>
      <path d="${far}" fill="#301b18" stroke="#301b18" stroke-width="2.5"/>
      <path d="M29 -2 Q38 -7 46 -5 Q43 1 37 2 Q32 1 29 -2Z" fill="#fff5e9"/>
      <path d="${near}" fill="#301b18" stroke="#301b18" stroke-width="2.8"/>
      <path d="${variant === 'open' ? 'M-28 -3 C-19 -11 -8 -11 4 -5 Q1 5 -14 7 Q-24 6 -28 -3Z' : variant === 'lifted' ? 'M-28 -3 C-20 -9 -8 -10 4 -6 Q0 3 -13 5 Q-23 4 -28 -3Z' : 'M-28 -3 C-19 -10 -8 -10 4 -5 Q0 3 -14 6 Q-24 5 -28 -3Z'}" fill="#fff5e9"/>
      <path d="M-25 -2 C-17 -8 -8 -8 1 -5 Q-4 -1 -13 0 Q-21 1 -25 -2Z" fill="#e8c5a5" opacity=".42"/>
      <ellipse cx="-8" cy="0" ${nearIris} fill="${iris}" stroke="#38211c" stroke-width="1.5"/>
      <path d="M-15 -2 C-11 -8 -5 -8 -1 -2 Q-8 1 -15 -2Z" fill="#2e1b19" opacity=".58"/>
      <ellipse cx="-8" cy="2" rx="3.3" ry="5" fill="#241817"/>
      <circle cx="-10.5" cy="-3.6" r="2.3" fill="#fff8e9"/>
      <circle cx="-4.3" cy="2.1" r="1.05" fill="#fff8e9" opacity=".88"/>
      <ellipse cx="38" cy="-1" rx="3.8" ry="5.2" fill="${iris}" stroke="#38211c" stroke-width="1.3"/>
      <path d="M35 -3 Q38 -7 41 -3 L40 0 Q38 -2 35 0Z" fill="#2e1b19" opacity=".55"/>
      <ellipse cx="38" cy="0.5" rx="1.9" ry="3.2" fill="#241817"/>
      <circle cx="36.7" cy="-3" r="1.5" fill="#fff8e9"/>
      <path d="M-29 7 Q-17 14 -4 8 M30 6 Q38 9 45 4" fill="none" stroke="#603626" stroke-width="1.3" opacity=".55"/>
      <path d="M-32 -4 C-21 -13 -7 -13 8 -6 M27 -3 Q38 -10 49 -6" fill="none" stroke="#261716" stroke-width="2.2"/>
      <path d="M-30 -6 Q-20 -14 -10 -13" fill="none" stroke="#fff0dc" stroke-width="1" opacity=".62"/>
    </g>`;
}

function eyebrows(variant: string): string {
  const near = variant === 'arched'
    ? 'M-34 -3 Q-18 -14 -2 -10 Q3 -9 7 -7 Q-9 -7 -22 -1 Q-30 2 -34 -3Z'
    : variant === 'straight'
      ? 'M-34 -4 Q-18 -9 -3 -7 Q2 -6 7 -5 Q-9 -4 -24 0 Q-31 1 -34 -4Z'
      : 'M-34 -4 Q-20 -12 -5 -9 Q2 -8 7 -5 Q-9 -6 -23 0 Q-31 1 -34 -4Z';
  const far = variant === 'arched' ? 'M27 -6 Q37 -13 49 -8 L50 -5 Q38 -8 29 -2Z'
    : variant === 'straight' ? 'M27 -7 Q39 -10 49 -7 L49 -4 Q38 -5 29 -3Z'
      : 'M27 -7 Q38 -12 49 -7 L49 -4 Q38 -6 29 -3Z';
  return `<g fill="#30201d" stroke="#211816" stroke-width=".8" stroke-linejoin="round">
    <path d="${near}"/><path d="${far}"/>
    <path d="M-29 -5 Q-18 -11 -7 -9" fill="none" stroke="#76503b" stroke-width="1.3" opacity=".65"/>
    <path d="M31 -7 Q39 -11 46 -7" fill="none" stroke="#76503b" stroke-width="1.1" opacity=".62"/>
    <path d="M-3 -9 Q3 -7 7 -5" fill="none" stroke="#281916" stroke-width="1.2"/>
    <path d="M26 -8 Q28 -6 29 -4" fill="none" stroke="#281916" stroke-width="1"/>
  </g>`;
}

function nose(variant: string, skin: string): string {
  const shadowOpacity = variant === 'defined' ? '.31' : '.22';
  const plane = variant === 'upturned'
    ? 'M-8 -11 C-3 -7 -1 -2 2 2 Q6 5 12 4 Q9 10 2 11 Q-6 9 -9 5'
    : variant === 'defined'
      ? 'M-7 -12 C-5 -5 -2 1 3 5 Q8 7 13 4 Q10 12 2 12 Q-7 10 -11 5'
      : 'M-7 -11 C-4 -4 -1 1 3 4 Q8 6 12 4 Q9 10 2 11 Q-6 9 -10 5';
  const bridge = variant === 'defined' ? 'M-7 -12 Q-4 -3 1 3' : 'M-7 -11 Q-3 -3 1 3';
  return `<g stroke-linecap="round" stroke-linejoin="round">
    <path d="${plane} Z" fill="#6b351f" opacity="${shadowOpacity}"/>
    <path d="M-5 -8 Q-2 -2 2 2 Q5 4 9 3" fill="none" stroke="#ffd39a" stroke-width="2.2" opacity=".66"/>
    <path d="${bridge}" fill="none" stroke="#6b351f" stroke-width="1.55" opacity=".73"/>
    <path d="M4 6 Q8 8 12 5" fill="none" stroke="#3c211b" stroke-width="1.7" opacity=".87"/>
    <path d="M-7 -11 Q-4 -3 1 3" fill="none" stroke="${skin}" stroke-width=".65" opacity=".24"/>
    <path d="M-4 7 Q-1 10 3 10" fill="none" stroke="#8e4d32" stroke-width="1" opacity=".38"/>
  </g>`;
}

function mouth(variant: string, lipstick: string): string {
  const upper = lipstick || '#a85b4a';
  const lower = lipstick || '#bc7160';
  const upperOpacity = lipstick ? '.84' : '.62';
  const lowerOpacity = lipstick ? '.76' : '.48';
  if (variant === 'open-smile') return `<g stroke-linejoin="round" stroke-linecap="round">
    <path d="M-19 -2 Q-13 -6 -7 -4 Q0 -8 7 -4 Q14 -6 19 -2 Q17 9 9 12 Q0 16 -10 11 Q-17 7 -19 -2Z" fill="#642d2d" stroke="#301b19" stroke-width="1.8"/>
    <path d="M-15 -1 Q-8 -5 -2 -3 Q4 -5 13 -2 Q10 1 4 1 Q-5 0 -15 -1Z" fill="${upper}" opacity="${upperOpacity}"/>
    <path d="M-12 -1 Q-7 -3 -2 -2 Q5 -4 10 -2 Q4 0 -2 0Z" fill="#4b2223" opacity=".24"/>
    <path d="M-14 0 Q0 3 14 0 Q12 6 6 7 Q0 8 -7 6 Q-12 4 -14 0Z" fill="#fff1dd" stroke="#e8d2b8" stroke-width=".7"/>
    <path d="M-13 5 Q-7 8 0 8 Q8 8 13 4 Q11 11 5 12 Q-7 14 -13 5Z" fill="${lower}" opacity="${lowerOpacity}"/>
    <path d="M-10 10 Q0 13 9 9 Q5 13 -1 13 Q-7 13 -10 10Z" fill="#542424" opacity=".24"/>
    <path d="M-8 9 Q-2 11 4 10" fill="none" stroke="#f2b8a5" stroke-width="1.35" opacity=".72"/>
    <path d="M-18 -2 Q-11 -6 -6 -4 Q0 -8 7 -4 Q13 -6 18 -2" fill="none" stroke="#2e1918" stroke-width="1.5"/>
  </g>`;
  if (variant === 'smile') return `<g stroke-linejoin="round" stroke-linecap="round">
    <path d="M-18 -2 Q-10 -6 -4 -4 Q1 -6 7 -4 Q13 -6 18 -2 Q14 6 6 8 Q-4 10 -12 6 Q-17 3 -18 -2Z" fill="#713331" stroke="#301b19" stroke-width="1.65"/>
    <path d="M-14 -1 Q-8 -4 -3 -3 Q2 -5 8 -3 Q12 -4 15 -1 Q11 1 6 1 Q-4 0 -14 -1Z" fill="${upper}" opacity="${upperOpacity}"/>
    <path d="M-10 -1 Q-5 -3 -1 -2 Q5 -4 10 -2 Q4 0 -1 0Z" fill="#4b2223" opacity=".22"/>
    <path d="M-12 1 Q0 3 13 1 Q10 5 5 6 Q-3 7 -9 5Z" fill="#fff0da" stroke="#ead2b8" stroke-width=".6"/>
    <path d="M-12 5 Q0 9 12 4 Q9 8 4 9 Q-6 10 -12 5Z" fill="${lower}" opacity="${lowerOpacity}"/>
    <path d="M-8 8 Q0 10 7 7 Q3 10 -2 10Z" fill="#542424" opacity=".22"/>
    <path d="M-8 7 Q-2 8 3 7" fill="none" stroke="#f2b8a5" stroke-width="1.25" opacity=".72"/>
    <path d="M-17 -2 Q-9 -6 -4 -4 Q1 -6 7 -4 Q13 -6 17 -2" fill="none" stroke="#2c1817" stroke-width="1.45"/>
  </g>`;
  return `<g stroke-linejoin="round" stroke-linecap="round">
    <path d="M-18 -1 Q-11 -5 -5 -3 Q0 -5 5 -3 Q12 -5 18 -1 Q13 2 7 2 Q0 1 -7 2 Q-13 2 -18 -1Z" fill="${upper}" opacity="${upperOpacity}"/>
    <path d="M-13 -1 Q-7 -4 -3 -3 Q1 -4 5 -3 Q0 -1 -5 -1Z" fill="#4b2223" opacity=".22"/>
    <path d="M-15 1 Q-8 3 0 2 Q8 3 15 1 Q11 7 5 8 Q-3 9 -9 6 Q-13 4 -15 1Z" fill="${lower}" opacity="${lowerOpacity}"/>
    <path d="M-10 6 Q0 9 10 5 Q7 9 1 9 Q-6 9 -10 6Z" fill="#542424" opacity=".18"/>
    <path d="M-18 -1 Q-11 -5 -5 -3 Q0 -5 5 -3 Q12 -5 18 -1 Q13 2 7 2 Q0 1 -7 2 Q-13 2 -18 -1Z" fill="none" stroke="#2e1918" stroke-width="1.55"/>
    <path d="M-14 1 Q-7 3 0 2 Q8 3 15 1" fill="none" stroke="#4a2420" stroke-width="1.15"/>
    <path d="M-7 5 Q-1 7 5 6" fill="none" stroke="#f3b9a6" stroke-width="1.45" opacity=".74"/>
    <path d="M-11 -2 Q-6 -4 -2 -3" fill="none" stroke="#e7a89a" stroke-width=".8" opacity=".7"/>
  </g>`;
}

function safeColor(value: string, fallback: string): string { return HEX_COLOR.test(value) ? value : fallback; }
