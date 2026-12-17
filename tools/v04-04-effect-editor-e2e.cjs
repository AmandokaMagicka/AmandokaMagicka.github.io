const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { strict: assert } = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const port = Number(process.env.V04_04_E2E_PORT || 4334);
const baseUrl = process.env.V04_04_E2E_BASE_URL || 'http://127.0.0.1:' + port;
const artifactDir = path.join(process.cwd(), 'artifacts', 'v04-04');
const results = { responsive: [], accessibility: [], screenshots: [], roundTrip: null, keyboard: null, browserErrors: [] };
const viewports = [
  { name: 'desktop', width: 1440, height: 1000 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 390, height: 844 },
  { name: 'narrow-mobile', width: 320, height: 800 },
];
fs.mkdirSync(artifactDir, { recursive: true });

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function startServer() {
  const cli = path.join(process.cwd(), 'node_modules', '@angular', 'cli', 'bin', 'ng.js');
  const server = spawn(process.execPath, [cli, 'serve', '--host=127.0.0.1', '--port=' + port, '--no-open'], {
    cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  let output = '';
  server.stdout.on('data', data => { output = (output + data.toString()).slice(-8000); });
  server.stderr.on('data', data => { output = (output + data.toString()).slice(-8000); });
  const deadline = Date.now() + 120000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error('ng serve encerrou antes de responder.\n' + output);
    if (output.includes('Application bundle generation failed')) {
      server.kill();
      throw new Error('ng serve não compilou a aplicação.\n' + output);
    }
    try { if ((await fetch(baseUrl)).ok) return server; } catch {}
    await wait(500);
  }
  server.kill();
  throw new Error('ng serve não respondeu em ' + baseUrl + '.\n' + output);
}

async function checkOverflow(page, name) {
  const sizes = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  results.responsive.push({ name, ...sizes });
  assert.ok(sizes.document <= sizes.viewport + 1 && sizes.body <= sizes.viewport + 1,
    'Overflow horizontal em ' + name + ': ' + JSON.stringify(sizes));
}

async function scanAccessibility(page, name, selector = '.effect-editor', enforceClean = true) {
  if (!await page.evaluate(() => !!window.axe)) await page.addScriptTag({ path: require.resolve('axe-core') });
  const violations = await page.evaluate(async selector => {
    const target = document.querySelector(selector);
    const result = await window.axe.run(target, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'] },
      resultTypes: ['violations'],
    });
    return result.violations.map(({ id, impact, nodes }) => ({
      id, impact, nodes: nodes.map(node => ({ target: node.target, summary: node.failureSummary })),
    }));
  }, selector);
  results.accessibility.push({ name, violations });
  if (enforceClean && violations.length) {
    const recordActionTargets = await page.locator('.record-actions > button').evaluateAll(elements => elements.map(element => {
      const bounds = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return { label: element.textContent?.trim(), bounds: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
        minHeight: style.minHeight, height: style.height, display: style.display, gap: getComputedStyle(element.parentElement).gap,
        scrollMarginBlockStart: style.scrollMarginBlockStart, className: element.className,
        centerElement: document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)?.outerHTML.slice(0, 180) };
    }));
    const viewportContext = await page.evaluate(() => ({ scrollY: window.scrollY, activeElement: document.activeElement?.outerHTML.slice(0, 180),
      header: (() => { const element = document.querySelector('.site-header'); const bounds = element?.getBoundingClientRect();
        return bounds && { y: bounds.y, height: bounds.height, position: getComputedStyle(element).position }; })() }));
    assert.deepEqual(violations, [], 'Axe encontrou violações em ' + name + ': '
      + JSON.stringify({ violations, recordActionTargets, viewportContext }));
  }
  return violations;
}

async function capture(page, name) {
  await page.evaluate(() => window.scrollTo(0, 0));
  const target = path.join(artifactDir, name + '.png');
  await page.screenshot({ path: target, fullPage: true, animations: 'disabled' });
  results.screenshots.push(target);
}

async function createRecord(page, category, name) {
  await page.getByRole('button', { name: 'Criar registro' }).click();
  await page.locator('#record-category').selectOption(category);
  await page.locator('#record-name').fill(name);
  await page.getByRole('button', { name: 'Adicionar ao pacote' }).click();
  await page.getByRole('heading', { name }).waitFor();
}

async function run() {
  const server = await startServer();
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 }, acceptDownloads: true, reducedMotion: 'no-preference',
  });
  const page = await context.newPage();
  page.on('pageerror', error => results.browserErrors.push('pageerror: ' + error.message));
  page.on('console', message => { if (message.type() === 'error') results.browserErrors.push('console: ' + message.text()); });
  page.on('requestfailed', request => {
    const failure = request.failure()?.errorText || '';
    if (failure !== 'net::ERR_ABORTED') results.browserErrors.push('request: ' + request.method() + ' ' + request.url() + ' ' + failure);
  });

  try {
    const suffix = String(Date.now()).slice(-6);
    const nickname = 'Efeito' + suffix;
    const password = 'A local effect authoring passphrase ' + suffix;
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Criar conta', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Criar uma conta' });
    await dialog.getByLabel('Nickname').fill(nickname);
    await dialog.getByLabel('Senha', { exact: true }).fill(password);
    await dialog.getByLabel('Confirmar senha').fill(password);
    await dialog.getByRole('button', { name: 'Cadastrar', exact: true }).last().click();
    await page.locator('.personal-home').waitFor({ state: 'visible' });
    await page.goto(baseUrl + '/pacotes', { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Pacotes Homebrew' }).waitFor();

    await page.getByRole('button', { name: 'Criar pacote' }).first().click();
    await page.getByLabel('Nome do pacote').fill('Compêndio das marés');
    await page.getByLabel(/Autoria/).fill(nickname);
    await createRecord(page, 'feats', 'Marca da aurora');
    await createRecord(page, 'feats', 'Selo das marés');

    await page.locator('#effect-record').selectOption('marca-da-aurora');
    await page.getByRole('button', { name: 'Criar efeito', exact: true }).click();
    await page.locator('#effect-id').fill('manto-lunar');
    await page.locator('#effect-trigger').selectOption('d20-test');
    await page.getByRole('button', { name: 'Adicionar pré-condição' }).click();
    await page.locator('#effect-precondition-kind-0').selectOption('ability-score-at-least');
    await page.locator('#effect-precondition-ability-0').selectOption('wisdom');
    await page.locator('#effect-precondition-value-0').fill('14');
    await page.locator('#effect-operation-amount-0').fill('2');
    await page.locator('#effect-operation-ability-0').selectOption('wisdom');
    assert.equal(await page.locator('.effect-form__advanced').evaluate(element => element.open), false,
      'A duração, os custos e a acumulação começam recolhidos no modo padrão.');
    await page.locator('.effect-form__advanced > summary').click();
    await page.locator('#effect-duration-kind').selectOption('turns');
    await page.locator('#effect-duration-value').fill('3');
    await page.locator('#effect-cost-action').selectOption('reaction');
    await page.locator('#effect-stacking-policy').selectOption('independent');
    await page.locator('#effect-max-stacks').fill('4');
    assert.equal(await page.getByText('Validade estrutural: válido.', { exact: false }).count(), 1);
    for (const viewport of viewports) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await checkOverflow(page, 'effect-form-' + viewport.name);
      if (viewport.name === 'desktop') {
        await scanAccessibility(page, 'formulário desktop', '.effect-editor');
        await capture(page, 'effect-form-desktop');
      }
      if (viewport.name === 'mobile') {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await scanAccessibility(page, 'formulário móvel com movimento reduzido', '.effect-editor');
        await capture(page, 'effect-form-mobile-reduced-motion');
      }
    }
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.getByRole('button', { name: 'Adicionar efeito ao registro' }).click();
    await page.getByRole('heading', { name: 'manto-lunar' }).waitFor();
    await page.getByText('Válido estruturalmente', { exact: true }).waitFor();
    await page.getByText('Prévia mecânica disponível', { exact: true }).waitFor();

    await page.locator('#effect-record').selectOption('selo-das-mares');
    await page.locator('#effect-reuse').selectOption({ label: 'Marca da aurora · manto-lunar' });
    await page.getByRole('button', { name: 'Criar cópia neste registro' }).click();
    assert.equal(await page.locator('#effect-id').inputValue(), 'manto-lunar-copia');
    await page.getByRole('button', { name: 'Adicionar efeito ao registro' }).click();
    await page.getByRole('heading', { name: 'manto-lunar-copia' }).waitFor();

    await page.locator('#effect-record').selectOption('marca-da-aurora');
    await page.locator('#effect-record').focus();
    await page.keyboard.press('Tab');
    results.keyboard = await page.evaluate(() => ({
      label: document.activeElement?.textContent?.trim() || document.activeElement?.getAttribute('aria-label'),
      tag: document.activeElement?.tagName,
      outlineWidth: getComputedStyle(document.activeElement).outlineWidth,
    }));
    assert.ok(Number.parseFloat(results.keyboard.outlineWidth) > 0, 'O foco por teclado deve permanecer visível.');

    for (const viewport of viewports) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await checkOverflow(page, 'effect-list-' + viewport.name);
      if (viewport.name === 'desktop') {
        await scanAccessibility(page, 'página completa desktop', '.content-pack-page');
        await scanAccessibility(page, 'lista de efeitos desktop', '.effect-editor');
        await capture(page, 'effect-editor-desktop');
      }
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const transition = await page.locator('.effect-editor').evaluate(element => getComputedStyle(element).transitionDuration);
    assert.equal(transition, '0s', 'Movimento reduzido deve remover transições do editor.');
    await page.setViewportSize({ width: 390, height: 844 });
    await scanAccessibility(page, 'lista de efeitos móvel com movimento reduzido', '.effect-editor');
    await capture(page, 'effect-editor-mobile-reduced-motion');

    await page.getByRole('button', { name: 'Salvar pacote', exact: true }).click();
    await page.waitForTimeout(1000);
    const saveState = await page.evaluate(() => ({
      statuses: [...document.querySelectorAll('[role="status"]')].map(element => element.textContent?.trim()),
      alerts: [...document.querySelectorAll('[role="alert"]')].map(element => element.textContent?.trim()),
    }));
    assert.ok(saveState.statuses.some(message => message?.includes('Pacote salvo como')),
      'Salvamento sem confirmação. Estado da interface: ' + JSON.stringify(saveState));
    const downloadWaiter = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exportar JSON', exact: true }).last().click();
    const download = await downloadWaiter;
    const exportedPath = path.join(artifactDir, 'round-trip.am-content-pack.json');
    await download.saveAs(exportedPath);
    const exported = JSON.parse(fs.readFileSync(exportedPath, 'utf8'));
    const sourceRecord = exported.records.find(record => record.id === 'marca-da-aurora');
    const copyRecord = exported.records.find(record => record.id === 'selo-das-mares');
    assert.equal(sourceRecord.mechanics.homebrewEffects[0].id, 'manto-lunar');
    assert.deepEqual(sourceRecord.mechanics.homebrewEffects[0], {
      format: 'amandoka-magicka.effect-dsl', schemaVersion: 1, id: 'manto-lunar', trigger: 'd20-test', target: 'self',
      preconditions: [{ kind: 'ability-score-at-least', target: 'self', ability: 'wisdom', value: 14 }],
      operations: [{ op: 'modifier', target: 'ability-score', ability: 'wisdom', amount: 2 }],
      duration: { kind: 'turns', value: 3 }, cost: { action: 'reaction', resources: [] }, stacking: { policy: 'independent', maxStacks: 4 },
    });
    assert.equal(copyRecord.mechanics.homebrewEffects[0].id, 'manto-lunar-copia');
    results.roundTrip = { path: exportedPath, effects: [sourceRecord.mechanics.homebrewEffects[0], copyRecord.mechanics.homebrewEffects[0]] };

    await page.getByRole('button', { name: 'Fechar editor' }).click();
    await page.locator('.package-card').waitFor({ state: 'visible' });
    await page.locator('.package-card').getByRole('button', { name: 'Abrir / nova versão', exact: true }).click();
    await page.locator('#effect-record').selectOption('marca-da-aurora');
    await page.getByRole('heading', { name: 'manto-lunar' }).waitFor();
    await page.locator('#effect-record').selectOption('selo-das-mares');
    await page.getByRole('heading', { name: 'manto-lunar-copia' }).waitFor();
    await checkOverflow(page, 'reopened-mobile');

    assert.deepEqual(results.browserErrors, [], 'Erros de navegador: ' + JSON.stringify(results.browserErrors));
    fs.writeFileSync(path.join(artifactDir, 'report.json'), JSON.stringify(results, null, 2), 'utf8');
    console.log(JSON.stringify(results, null, 2));
  } finally {
    await context.close();
    await browser.close();
    server.kill();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
