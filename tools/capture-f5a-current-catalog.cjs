const { chromium } = require('playwright');
const fs = require('node:fs/promises');
const path = require('node:path');

const output = path.resolve(process.cwd(), 'artifacts/f5a-validation');
const bases = [
  ['masculina', 'miniature.body.humanoid-masculine'],
  ['feminina', 'miniature.body.humanoid-feminine'],
  ['androgina', 'miniature.body.humanoid-androgynous'],
];

(async () => {
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1536, height: 1080 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('http://127.0.0.1:4321/dev/estudio-assets', { waitUntil: 'networkidle' });
  await page.locator('.asset-studio').waitFor();
  await page.addStyleTag({ content: '.miniature-layer.layer-editable{outline:none!important;cursor:default!important}.anchor-point{display:none!important}' });
  await page.evaluate(async () => Promise.all([...document.images].map((image) => image.decode().catch(() => undefined))));

  for (const [name, bodyId] of bases) {
    await page.locator('.body-select select').selectOption(bodyId);
    await page.waitForTimeout(250);
    await page.locator('.studio-stage').screenshot({ path: path.join(output, `${name}-corpo-inteiro.png`) });
    await page.locator('.studio-sidebar > button').filter({ hasText: 'Olhos' }).click();
    await page.waitForFunction(() => document.querySelector('.studio-stage-content')?.classList.contains('portrait'));
    await page.waitForTimeout(300);
    await page.locator('.studio-stage').screenshot({ path: path.join(output, `${name}-retrato-rosto.png`) });
    await page.locator('.studio-controls').screenshot({ path: path.join(output, `${name}-cards-olhos.png`) });
  }

  const comparisonRows = await Promise.all(bases.map(async ([name]) => {
    const before = await fs.readFile(path.resolve(output, '..', `f2-${name}-retrato-limpo.png`), 'base64');
    const after = await fs.readFile(path.join(output, `${name}-retrato-rosto.png`), 'base64');
    return `<section><h2>${name}</h2><figure><figcaption>Antes Â· retrato anterior</figcaption><img src="data:image/png;base64,${before}"></figure><figure><figcaption>Depois Â· retrato atual</figcaption><img src="data:image/png;base64,${after}"></figure></section>`;
  }));
  const comparisonPage = await browser.newPage({ viewport: { width: 1240, height: 1700 }, deviceScaleFactor: 1 });
  await comparisonPage.setContent(`<style>body{margin:20px;background:#140f19;color:#f1e5f4;font:16px Georgia,serif}h1{margin:0 0 12px}section{display:grid;grid-template-columns:120px 1fr 1fr;gap:12px;align-items:start;border:1px solid #795886;padding:10px;margin:10px 0}h2{font-size:18px;text-transform:capitalize}figure{margin:0}figcaption{margin-bottom:6px}img{display:block;width:100%;height:470px;object-fit:cover;object-position:top;border:1px solid #62496d}</style><h1>Retrato facial Â· antes e depois</h1>${comparisonRows.join('')}`);
  await comparisonPage.screenshot({ path: path.join(output, 'catalogo-atual-comparacao.png'), fullPage: true });
  await comparisonPage.close();

  if (errors.length) throw new Error(`Erros Chromium: ${errors.join(' | ')}`);
  console.log(JSON.stringify({ bases: bases.map(([name]) => name), errors, captures: await fs.readdir(output) }));
  await browser.close();
})().catch((error) => { console.error(error); process.exitCode = 1; });
