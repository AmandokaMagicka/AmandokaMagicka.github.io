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
  rotation: number;
  opacity: number;
  sourceColors: Record<string, string>;
  colorSlotModes: Record<string, 'exact' | 'shaded-skin' | 'shaded-iris'>;
  colorMasks?: Record<string, string>;
  occlusionMask?: string;
  occlusionMasks?: string[];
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

interface SimilarityFit {
  scale: number;
  rotation: number;
  left: number;
  top: number;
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
  const selectedSkinColor = baseBody?.appearanceLayer.colors?.['skin'] ?? baseBody?.component.colorSlots?.['skin'];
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
    const studio = baseBody && component.studioAdjustments?.[baseBody.component.id];
    if (studio?.visible === false) continue;
    if (studio?.compatible === false) {
      composition.issues.push({ code: 'incompatible', message: `${component.name} está marcado como incompatível com esta base no Estúdio.`,
        layerId: appearanceLayer.id, componentId: component.id });
      continue;
    }
    const automaticFit = baseBody ? resolveSimilarityFit(component, baseBody.component, catalog) : undefined;
    const width = (component.dimensions.width / composition.width) * 100 * (automaticFit?.scale ?? headFit?.scale ?? component.scale ?? 1) * (studio?.scale ?? 1);
    const height = (component.dimensions.height / composition.height) * 100 * (automaticFit?.scale ?? headFit?.scale ?? component.scale ?? 1) * (studio?.scale ?? 1);
    let left = component.position.x;
    let top = component.position.y;
    if (automaticFit) {
      left = automaticFit.left + (studio?.offsetX ?? 0);
      top = automaticFit.top + (studio?.offsetY ?? 0);
    } else if (component.category !== 'body' && baseBody) {
      const anchor = studio?.anchor ?? headFit?.anchor ?? catalog.standardAnchors.find((name) => component.anchors[name] && baseBody.component.anchors[name]);
      if (anchor) {
        const bodyAnchor = baseBody.component.anchors[anchor];
        const layerAnchor = component.anchors[anchor];
        const bodyWidth = (baseBody.component.dimensions.width / composition.width) * 100;
        const bodyHeight = (baseBody.component.dimensions.height / composition.height) * 100;
        left = component.position.x + baseBody.component.position.x + (bodyAnchor.x * bodyWidth - layerAnchor.x * width) / 100 + (headFit?.offsetX ?? 0) + (studio?.offsetX ?? 0);
        top = component.position.y + baseBody.component.position.y + (bodyAnchor.y * bodyHeight - layerAnchor.y * height) / 100 + (headFit?.offsetY ?? 0) + (studio?.offsetY ?? 0);
      } else {
        composition.issues.push({ code: 'anchor-unavailable', message: `${component.name} não compartilha pontos de ancoragem com o corpo.`,
          layerId: appearanceLayer.id, componentId: component.id });
      }
    }
    if (component.category === 'body') {
      left += studio?.offsetX ?? 0;
      top += studio?.offsetY ?? 0;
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
    const bodyOcclusionMasks = component.category === 'body' && baseBody
      ? [...ready].filter((selected) => selected.component.category !== 'body').flatMap(({ component: overlay }) => {
        const byBody = overlay.studioMasksByBody?.[baseBody.component.id];
        const path = byBody && Object.hasOwn(byBody, 'bodyOcclusionMask') ? byBody.bodyOcclusionMask ?? undefined : overlay.bodyOcclusionMask;
        return path ? [path] : [];
      })
      : [];
    const bodyColorMasks = baseBody && component.studioMasksByBody?.[baseBody.component.id]?.colorMasks;
    const makeupColorMatchesSkin = component.category === 'makeup' && selectedSkinColor
      && colors['liner']?.toLowerCase() === selectedSkinColor.toLowerCase();
    composition.layers.push({ layerId: appearanceLayer.id, componentId: component.id, component: component.category,
      source: headFit?.assetPath ?? component.asset.path, sourceWidth: component.dimensions.width, sourceHeight: component.dimensions.height,
      order: studio?.order ?? appearanceLayer.order, left, top, width, height, rotation: studio?.rotation ?? automaticFit?.rotation ?? 0,
      opacity: makeupColorMatchesSkin ? 0 : studio?.opacity ?? 1, sourceColors,
      colorSlotModes: component.colorSlotModes ?? {}, colorMasks: bodyColorMasks ? { ...component.colorMasks, ...bodyColorMasks } : component.colorMasks,
      occlusionMask: bodyOcclusionMasks.length === 1 ? bodyOcclusionMasks[0] : undefined,
      occlusionMasks: bodyOcclusionMasks.length ? bodyOcclusionMasks : undefined,
      colors });
  }
  const bodyLayer = composition.layers.find((layer) => layer.component === 'body');
  const facialLayers = composition.layers.filter((layer) => ['face', 'eyes', 'eyebrows', 'nose', 'mouth', 'makeup'].includes(layer.component));
  if (bodyLayer && facialLayers.length) {
    const firstFacialOrder = Math.min(...facialLayers.map((layer) => layer.order));
    bodyLayer.order = Math.min(bodyLayer.order, firstFacialOrder - 1);
  }
  return composition;
}

function resolveSimilarityFit(component: MiniatureCatalogComponent, body: MiniatureCatalogComponent, catalog: MiniatureCatalog): SimilarityFit | undefined {
  const shared = catalog.standardAnchors.flatMap((name) => {
    const source = component.anchors[name];
    const target = body.anchors[name];
    return source && target ? [{ source, target, name }] : [];
  });
  if (shared.length < 2) return undefined;

  const width = (component.dimensions.width / catalog.coordinateSystem.canvasWidth) * 100;
  const height = (component.dimensions.height / catalog.coordinateSystem.canvasHeight) * 100;
  const targetWidth = (body.dimensions.width / catalog.coordinateSystem.canvasWidth) * 100;
  const targetHeight = (body.dimensions.height / catalog.coordinateSystem.canvasHeight) * 100;
  const points = shared.map(({ source, target }) => ({
    sx: component.position.x + source.x * width,
    sy: component.position.y + source.y * height,
    tx: body.position.x + target.x * targetWidth,
    ty: body.position.y + target.y * targetHeight,
  }));
  const sourceCenter = { x: mean(points.map((point) => point.sx)), y: mean(points.map((point) => point.sy)) };
  const targetCenter = { x: mean(points.map((point) => point.tx)), y: mean(points.map((point) => point.ty)) };
  let dot = 0;
  let cross = 0;
  let sourceVariance = 0;
  for (const point of points) {
    const sx = point.sx - sourceCenter.x;
    const sy = point.sy - sourceCenter.y;
    const tx = point.tx - targetCenter.x;
    const ty = point.ty - targetCenter.y;
    dot += sx * tx + sy * ty;
    cross += sx * ty - sy * tx;
    sourceVariance += sx * sx + sy * sy;
  }
  if (sourceVariance < 1e-8) return undefined;
  const a = dot / sourceVariance;
  const b = cross / sourceVariance;
  const scale = Math.hypot(a, b);
  if (!Number.isFinite(scale) || scale < 0.05 || scale > 10) return undefined;
  const rotation = Math.atan2(b, a) * 180 / Math.PI;
  const radians = rotation * Math.PI / 180;
  const sourceImageCenter = { x: component.position.x + width / 2, y: component.position.y + height / 2 };
  const sourceOffset = { x: (sourceCenter.x - sourceImageCenter.x) * scale, y: (sourceCenter.y - sourceImageCenter.y) * scale };
  const rotatedOffset = {
    x: sourceOffset.x * Math.cos(radians) - sourceOffset.y * Math.sin(radians),
    y: sourceOffset.x * Math.sin(radians) + sourceOffset.y * Math.cos(radians),
  };
  const left = targetCenter.x - rotatedOffset.x - width * scale / 2;
  const top = targetCenter.y - rotatedOffset.y - height * scale / 2;
  return { scale, rotation, left, top };
}

function mean(values: number[]): number { return values.reduce((sum, value) => sum + value, 0) / values.length; }
