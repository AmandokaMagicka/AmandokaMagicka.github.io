const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'artifacts', 'f5c-validation');
const url = process.env.F5C_BASE_URL || 'http://127.0.0.1:4321/dev/estudio-assets';
fs.mkdirSync(output, { recursive: true });

let browser;
async function main() {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1320 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(url, { waitUntil: 'networkidle' });
  const bench = page.locator('.facial-prototype');
  await bench.waitFor({ state: 'visible' });
  await waitForArtwork(page);
  assert.equal(await page.locator('.prototype-stage').count(), 2, 'comparison must show the old face and the SVG composition');
  assert.equal(await bench.locator('.prototype-card img').count(), 6, 'the shared compositor must render two PNG and four SVG layers');

  await save(bench, 'f5c-comparacao-corpo-inteiro.png');
  await page.getByRole('button', { name: 'Retrato ampliado' }).click();
  await save(bench, 'f5c-comparacao-retrato.png');
  await page.getByRole('button', { name: 'Corpo inteiro' }).click();

  const selects = bench.locator('select');
  await selects.nth(0).selectOption('lifted');
  await selects.nth(1).selectOption('arched');
  await selects.nth(2).selectOption('defined');
  await selects.nth(3).selectOption('smile');
  await waitForArtwork(page);
  await save(bench, 'f5c-combinacao-canto-arqueado-sorriso.png');
  await page.getByRole('button', { name: 'Retrato ampliado' }).click();
  await save(bench, 'f5c-combinacao-canto-arqueado-sorriso-retrato.png');
  await selects.nth(0).selectOption('open');
  await selects.nth(1).selectOption('straight');
  await selects.nth(2).selectOption('upturned');
  await selects.nth(3).selectOption('open-smile');
  await waitForArtwork(page);
  await save(bench, 'f5c-combinacao-aberto-reto-sorriso-aberto.png');

  const colors = bench.locator('input[type="color"]');
  await setColor(colors.nth(0), '#568664');
  await selects.nth(4).selectOption('#b77a4c');
  await waitForArtwork(page);
  await save(bench, 'f5c-iris-verde-pele-mel.png');
  await setColor(colors.nth(0), '#9166b0');
  await selects.nth(4).selectOption('#f8e5d1');
  await waitForArtwork(page);
  await save(bench, 'f5c-iris-violeta-pele-porcelana.png');

  await selects.nth(3).selectOption('closed');
  await page.getByRole('button', { name: 'Natural · remover' }).click();
  await save(bench, 'f5c-batom-natural-removido.png');
  for (const [name, label] of [['vermelho', 'Vermelho'], ['rosa', 'Rosa'], ['roxo', 'Roxo'], ['preto', 'Preto']]) {
    await page.getByRole('button', { name: label, exact: true }).click();
    await waitForArtwork(page);
    await save(bench, `f5c-batom-${name}.png`);
  }
  await setColor(colors.nth(2), '#a34b90');
  await waitForArtwork(page);
  await save(bench, 'f5c-batom-cor-personalizada.png');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportar composição PNG transparente' }).click(),
  ]);
  const png = path.join(output, download.suggestedFilename());
  await download.saveAs(png);
  const header = fs.readFileSync(png).subarray(0, 24);
  assert.equal(header.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'composition export must be a PNG');
  assert.equal(header.readUInt32BE(16), 1024);
  assert.equal(header.readUInt32BE(20), 1024);
  assert.deepEqual(errors, [], `browser errors: ${errors.join('; ')}`);
  console.log(`F5C_BROWSER_PASS ${JSON.stringify({ captures: fs.readdirSync(output).filter((file) => file.endsWith('.png')).length, export: path.basename(png), width: 1024, height: 1024, browserErrors: errors.length })}`);
  await browser.close();
}

async function waitForArtwork(page) {
  await page.waitForFunction(() => [...document.querySelectorAll('.prototype-card img')].every((image) => image.complete && image.naturalWidth === 1024));
  await page.waitForTimeout(180);
}

async function setColor(locator, value) {
  await locator.evaluate((element, next) => {
    element.value = next;
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

async function save(locator, name) { await locator.screenshot({ path: path.join(output, name), animations: 'disabled' }); }

main().catch(async (error) => { console.error(error); await browser?.close(); process.exitCode = 1; });
