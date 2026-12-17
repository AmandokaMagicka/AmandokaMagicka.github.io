const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');

const projectRoot = path.resolve(__dirname, '..');
const dataRoot = path.join(projectRoot, 'public', 'data');
const outputPath = path.join(projectRoot, 'docs', 'V02_LEGACY_ID_MAP.json');
const tempRoot = path.resolve(os.tmpdir());
const tempDirectory = fs.mkdtempSync(path.join(tempRoot, 'amandoka-legacy-id-map-'));

try {
  const sourceNames = [
    'src/engine/catalog/catalog-types.ts',
    'src/engine/catalog/content-pack-schema.ts',
    'src/engine/catalog/legacy-id-aliases.ts',
    'src/engine/rules/abilities.ts',
    'src/engine/rules/conditions.ts',
    'src/engine/rules/hit-points-armor.ts',
    'src/engine/rules/proficiencies.ts',
    'src/engine/dice/dice-engine.ts',
  ];
  for (const sourceName of sourceNames) {
    const sourcePath = path.join(projectRoot, sourceName);
    const sourceText = fs.readFileSync(sourcePath, 'utf8');
    const output = ts.transpileModule(sourceText, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      fileName: sourcePath,
    }).outputText;
    const outputPathInTemp = path.join(tempDirectory, sourceName.replace(/\.ts$/, '.js'));
    fs.mkdirSync(path.dirname(outputPathInTemp), { recursive: true });
    fs.writeFileSync(outputPathInTemp, output, 'utf8');
  }

  const { validateCatalogFile, validateCatalogManifest, CATALOG_CATEGORIES } = require(path.join(tempDirectory, 'src', 'engine', 'catalog', 'catalog-types.js'));
  const { buildOfficialLegacyIdMap } = require(path.join(tempDirectory, 'src', 'engine', 'catalog', 'legacy-id-aliases.js'));
  const manifest = validateCatalogManifest(JSON.parse(fs.readFileSync(path.join(dataRoot, 'manifest.json'), 'utf8')));
  const files = CATALOG_CATEGORIES.map((category) => {
    const entry = manifest.catalogs[category];
    if (!entry) throw new Error(`Missing official catalog: ${category}.`);
    return validateCatalogFile(JSON.parse(fs.readFileSync(path.join(dataRoot, entry.path), 'utf8')), category);
  });
  const mapping = buildOfficialLegacyIdMap(files);
  if (mapping.recordCount !== 872 || mapping.relationshipCount !== 12) throw new Error('The official alias map differs from the V02-01 baseline.');
  fs.writeFileSync(outputPath, `${JSON.stringify(mapping, null, 2)}\n`, 'utf8');
  process.stdout.write(`Wrote ${path.relative(projectRoot, outputPath)}: ${mapping.recordCount} aliases, ${mapping.relationshipCount} qualified relationships.\n`);
} finally {
  const resolved = path.resolve(tempDirectory);
  if (resolved.startsWith(`${tempRoot}${path.sep}`) && path.basename(resolved).startsWith('amandoka-legacy-id-map-')) {
    fs.rmSync(resolved, { recursive: true, force: true });
  }
}
