const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');

const projectRoot = path.resolve(__dirname, '..');
const tempRoot = path.resolve(os.tmpdir());
const tempDirectory = fs.mkdtempSync(path.join(tempRoot, 'amandoka-content-pack-schema-'));

try {
  const sourceNames = [
    'src/engine/catalog/catalog-types.ts',
    'src/engine/catalog/content-pack-schema.ts',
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
    const outputPath = path.join(tempDirectory, sourceName.replace(/\.ts$/, '.js'));
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, output, 'utf8');
  }

  const { contentPackJsonSchema } = require(path.join(tempDirectory, 'src', 'engine', 'catalog', 'content-pack-schema.js'));
  const schemaPath = path.join(projectRoot, 'docs', 'schemas', 'content-pack-v1.schema.json');
  fs.mkdirSync(path.dirname(schemaPath), { recursive: true });
  fs.writeFileSync(schemaPath, `${JSON.stringify(contentPackJsonSchema(), null, 2)}\n`, 'utf8');
  process.stdout.write(`Wrote ${path.relative(projectRoot, schemaPath)} from the typed schema contract.\n`);
} finally {
  const resolved = path.resolve(tempDirectory);
  if (resolved.startsWith(`${tempRoot}${path.sep}`) && path.basename(resolved).startsWith('amandoka-content-pack-schema-')) {
    fs.rmSync(resolved, { recursive: true, force: true });
  }
}
