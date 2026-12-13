const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'public/data/character/miniature-components.json'), 'utf8'));
const output = path.join(root, 'docs/f5-production-pack');
const bases = [
  { key: 'masculina', id: 'miniature.body.humanoid-masculine', path: 'assets/miniatures/components/body/humanoid-masculine-faceless.png' },
  { key: 'feminina', id: 'miniature.body.humanoid-feminine', path: 'assets/miniatures/components/body/humanoid-feminine-faceless.png' },
  { key: 'androgina', id: 'miniature.body.humanoid-androgynous', path: 'assets/miniatures/components/body/humanoid-androgynous-faceless.png' },
];
const facialAnchors = new Set(['head-top', 'head-center', 'face-center', 'scalp', 'eyes', 'eyebrows', 'nose', 'mouth',
  'hair-front', 'hair-back', 'ear-left', 'ear-right', 'jaw-neck', 'chin', 'neck']);

fs.mkdirSync(output, { recursive: true });
const exportedAnchors = {};
for (const base of bases) {
  const component = catalog.categories.body.find((item) => item.id === base.id);
  if (!component) throw new Error(`Base ausente no catálogo: ${base.id}`);
  const source = fs.readFileSync(path.join(root, 'public', base.path));
  const pngWidth = source.readUInt32BE(16);
  const pngHeight = source.readUInt32BE(20);
  if (pngWidth !== catalog.coordinateSystem.canvasWidth || pngHeight !== catalog.coordinateSystem.canvasHeight) {
    throw new Error(`Canvas inesperado em ${base.path}: ${pngWidth}×${pngHeight}`);
  }
  const rows = Object.entries(component.anchors).map(([name, point]) => ({ name, ...point, scope: facialAnchors.has(name) ? 'facial' : 'body' }));
  exportedAnchors[base.id] = { source: base.path, width: pngWidth, height: pngHeight, coordinateSystem: catalog.coordinateSystem, anchors: component.anchors };
  const markers = rows.map(({ name, x, y, scope }) => {
    const color = scope === 'facial' ? '#ffca66' : '#d89bff';
    return `<g id="anchor-${name}" data-anchor="${name}" data-x="${x}" data-y="${y}"><title>${name} · (${x}, ${y})</title><circle cx="${x * pngWidth}" cy="${y * pngHeight}" r="5" fill="${color}" fill-opacity=".86" stroke="#241529" stroke-width="2"/><path d="M${x * pngWidth - 9} ${y * pngHeight}h18 M${x * pngWidth} ${y * pngHeight - 9}v18" stroke="${color}" stroke-width="1"/></g>`;
  }).join('\n');
  const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" width="${pngWidth}" height="${pngHeight}" viewBox="0 0 ${pngWidth} ${pngHeight}"><title>Molde anatômico ${base.key} · base original bloqueada</title><g id="base-original-bloqueada" inkscape:groupmode="layer" inkscape:label="Base original bloqueada" sodipodi:insensitive="true"><image x="0" y="0" width="${pngWidth}" height="${pngHeight}" href="data:image/png;base64,${source.toString('base64')}"/></g><g id="ancoras-anatomicas" inkscape:groupmode="layer" inkscape:label="Âncoras do catálogo">${markers}</g></svg>`;
  fs.writeFileSync(path.join(output, `${base.key}-molde-anatomico.svg`), svg, 'utf8');
}
fs.writeFileSync(path.join(output, 'ancoras-anatomicas.json'), `${JSON.stringify(exportedAnchors, null, 2)}\n`, 'utf8');
console.log(`3 moldes standalone exportados · canvas ${catalog.coordinateSystem.canvasWidth}×${catalog.coordinateSystem.canvasHeight} · ${output}`);
