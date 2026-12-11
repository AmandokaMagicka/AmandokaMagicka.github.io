import { CharacterMiniatureAppearance, MINIATURE_COMPONENT_TYPES, MiniatureComponentType, validateCharacterMiniatureAppearance } from './miniature-appearance';
import { MiniatureCatalog, MiniatureCatalogComponent } from './miniature-catalog';

export type MiniatureCompositionIssueCode = 'invalid-configuration' | 'component-missing' | 'reference-mismatch'
  | 'artwork-pending' | 'component-pending' | 'incompatible' | 'required-component-missing'
  | 'duplicate-component' | 'multiple-bodies' | 'anchor-unavailable' | 'unsupported-color-slot' | 'image-load-failed';

export interface MiniatureCompositionIssue {
  code: MiniatureCompositionIssueCode;
  message: string;
  layerId?: string;
  componentId?: string;
}

export interface MiniatureCompositionLayer {
  layerId: string;
  componentId: string;
  component: MiniatureComponentType;
  source: string;
  sourceWidth: number;
  sourceHeight: number;
  order: number;
  left: number;
  top: number;
  width: number;
  height: number;
  sourceColors: Record<string, string>;
  colorSlotModes: Record<string, 'exact' | 'shaded-skin' | 'shaded-iris'>;
  colorMasks?: Record<string, string>;
  occlusionMask?: string;
  colors: Record<string, string>;
}

export interface MiniatureComposition {
  width: number;
  height: number;
  layers: MiniatureCompositionLayer[];
  issues: MiniatureCompositionIssue[];
}

interface Candidate {
  appearanceLayer: CharacterMiniatureAppearance['layers'][number];
  component: MiniatureCatalogComponent;
}

export function composeCharacterMiniature(
  appearanceValue: unknown,
  catalog: MiniatureCatalog,
  speciesId: string,
  bodyTypeId: string,
): MiniatureComposition {
  const composition: MiniatureComposition = {
    width: catalog.coordinateSystem.canvasWidth,
    height: catalog.coordinateSystem.canvasHeight,
    layers: [],
    issues: [],
  };
  let appearance: CharacterMiniatureAppearance;
  try { appearance = validateCharacterMiniatureAppearance(appearanceValue); }
  catch {
    composition.issues.push({ code: 'invalid-configuration', message: 'A configuração visual do personagem é inválida.' });
    return composition;
  }

  const componentIndex = new Map<string, MiniatureCatalogComponent>();
  for (const category of MINIATURE_COMPONENT_TYPES) for (const component of catalog.categories[category]) componentIndex.set(component.id, component);
  const candidates: Candidate[] = [];
  for (const layer of appearance.layers) {
    const component = componentIndex.get(layer.asset.id);
    if (!component) {
      composition.issues.push({ code: 'component-missing', message: `O componente ${layer.asset.id} não existe no catálogo.`, layerId: layer.id, componentId: layer.asset.id });
      continue;
    }
    if (component.category !== layer.component || component.asset.path !== layer.asset.path
      || layer.asset.format !== component.asset.format || layer.asset.transparency !== component.asset.transparency) {
      composition.issues.push({ code: 'reference-mismatch', message: `A referência visual ${layer.asset.id} não corresponde ao catálogo.`, layerId: layer.id, componentId: component.id });
      continue;
    }
    if (component.availability !== 'available') {
      composition.issues.push({ code: 'component-pending', message: `${component.name} ainda não está disponível.`, layerId: layer.id, componentId: component.id });
      continue;
    }
    if (component.artworkStatus !== 'available') {
      composition.issues.push({ code: 'artwork-pending', message: `A arte de ${component.name} ainda está pendente.`, layerId: layer.id, componentId: component.id });
      continue;
    }
    candidates.push({ appearanceLayer: layer, component });
  }

  const selectedIds = new Set<string>();
  const ready = new Set<Candidate>();
  for (const candidate of candidates) {
    if (selectedIds.has(candidate.component.id)) {
      composition.issues.push({ code: 'duplicate-component', message: `${candidate.component.name} foi selecionado mais de uma vez.`,
        layerId: candidate.appearanceLayer.id, componentId: candidate.component.id });
      continue;
    }
    selectedIds.add(candidate.component.id);
    ready.add(candidate);
  }

  for (const candidate of [...ready]) {
    const { component, appearanceLayer } = candidate;
    if ((!component.compatibility.speciesIds.includes('*') && !component.compatibility.speciesIds.includes(speciesId))
      || !component.compatibility.bodyTypeIds.includes(bodyTypeId)) {
      composition.issues.push({ code: 'incompatible', message: `${component.name} não é compatível com esta espécie ou tipo de corpo.`,
        layerId: appearanceLayer.id, componentId: component.id });
      ready.delete(candidate);
    }
  }

  for (const pair of catalog.incompatibilities) {
    const first = [...ready].find((candidate) => candidate.component.id === pair.componentIds[0]);
    const second = [...ready].find((candidate) => candidate.component.id === pair.componentIds[1]);
    if (!first || !second) continue;
    for (const candidate of [first, second]) {
      composition.issues.push({ code: 'incompatible', message: `${candidate.component.name} conflita com outro componente selecionado.`,
        layerId: candidate.appearanceLayer.id, componentId: candidate.component.id });
      ready.delete(candidate);
    }
  }

  const bodyCandidates = [...ready].filter((candidate) => candidate.component.category === 'body')
    .sort((a, b) => a.appearanceLayer.order - b.appearanceLayer.order || a.appearanceLayer.id.localeCompare(b.appearanceLayer.id));
  for (const candidate of bodyCandidates.slice(1)) {
    composition.issues.push({ code: 'multiple-bodies', message: 'A composição pode conter apenas uma camada de corpo base.',
      layerId: candidate.appearanceLayer.id, componentId: candidate.component.id });
    ready.delete(candidate);
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const candidate of [...ready]) {
      const missing = candidate.component.compatibility.requiresComponentIds.find((id) =>
        ![...ready].some((selected) => selected.component.id === id));
      if (!missing) continue;
      composition.issues.push({ code: 'required-component-missing', message: `${candidate.component.name} exige um componente que não está disponível na composição.`,
        layerId: candidate.appearanceLayer.id, componentId: candidate.component.id });
      ready.delete(candidate);
      changed = true;
    }
  }

  const baseBody = [...ready].find((candidate) => candidate.component.category === 'body');
  const selectedHead = [...ready].find((candidate) => candidate.component.category === 'face'
    && (!candidate.component.headFits || !!baseBody && !!candidate.component.headFits[baseBody.component.id]));
  const selectedSkinColor = baseBody?.appearanceLayer.colors?.['skin'];
  const orderedCandidates = [...ready].sort((a, b) => a.appearanceLayer.order - b.appearanceLayer.order
    || a.appearanceLayer.id.localeCompare(b.appearanceLayer.id));
  for (const candidate of orderedCandidates) {
    if (!ready.has(candidate)) continue;
    const { appearanceLayer, component } = candidate;
    const headFit = baseBody && component.headFits?.[baseBody.component.id];
    if (component.headFits && !headFit) {
      composition.issues.push({ code: 'incompatible', message: `${component.name} não possui encaixe para esta base.`, layerId: appearanceLayer.id, componentId: component.id });
      continue;
    }
    const width = (component.dimensions.width / composition.width) * 100 * (headFit?.scale ?? component.scale ?? 1);
    const height = (component.dimensions.height / composition.height) * 100 * (headFit?.scale ?? component.scale ?? 1);
    let left = component.position.x;
    let top = component.position.y;
    if (component.category !== 'body' && baseBody) {
      const anchor = headFit?.anchor ?? catalog.standardAnchors.find((name) => component.anchors[name] && baseBody.component.anchors[name]);
      if (anchor) {
        const bodyAnchor = baseBody.component.anchors[anchor];
        const layerAnchor = component.anchors[anchor];
        const bodyWidth = (baseBody.component.dimensions.width / composition.width) * 100;
        const bodyHeight = (baseBody.component.dimensions.height / composition.height) * 100;
        left = component.position.x + baseBody.component.position.x + (bodyAnchor.x * bodyWidth - layerAnchor.x * width) / 100 + (headFit?.offsetX ?? 0);
        top = component.position.y + baseBody.component.position.y + (bodyAnchor.y * bodyHeight - layerAnchor.y * height) / 100 + (headFit?.offsetY ?? 0);
      } else {
        composition.issues.push({ code: 'anchor-unavailable', message: `${component.name} não compartilha pontos de ancoragem com o corpo.`,
          layerId: appearanceLayer.id, componentId: component.id });
      }
    }
    const sourceColors = component.colorSlots ?? {};
    const colors: Record<string, string> = {};
    for (const [slot, color] of Object.entries(appearanceLayer.colors ?? {})) {
      if (!Object.hasOwn(sourceColors, slot)) {
        composition.issues.push({ code: 'unsupported-color-slot', message: `${component.name} não oferece a variação de cor “${slot}”.`,
          layerId: appearanceLayer.id, componentId: component.id });
        continue;
      }
      colors[slot] = color;
    }
    if (component.category !== 'body' && selectedSkinColor && Object.hasOwn(sourceColors, 'skin')) {
      colors['skin'] = selectedSkinColor;
    }
    composition.layers.push({ layerId: appearanceLayer.id, componentId: component.id, component: component.category,
      source: headFit?.assetPath ?? component.asset.path, sourceWidth: component.dimensions.width, sourceHeight: component.dimensions.height,
      order: appearanceLayer.order, left, top, width, height, sourceColors,
      colorSlotModes: component.colorSlotModes ?? {}, colorMasks: component.colorMasks,
      occlusionMask: component.category === 'body' ? selectedHead?.component.bodyOcclusionMask : undefined, colors });
  }
  return composition;
}
