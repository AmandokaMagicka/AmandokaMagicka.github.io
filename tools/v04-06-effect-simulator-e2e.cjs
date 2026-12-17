const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { strict: assert } = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const port = Number(process.env.V04_06_E2E_PORT || 4336);
const baseUrl = process.env.V04_06_E2E_BASE_URL || 'http://127.0.0.1:' + port;
const artifactDir = path.join(process.cwd(), 'artifacts', 'v04-06');
const results = { responsive: [], accessibility: [], screenshots: [], deterministicRepeat: false,
  gameDataStorageUnchanged: false, controlledDieChangedResult: false, keyboard: null, browserErrors: [] };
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
  const sizes = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
  results.responsive.push({ name, ...sizes });
  assert.ok(sizes.document <= sizes.viewport + 1 && sizes.body <= sizes.viewport + 1,
    'Overflow horizontal em ' + name + ': ' + JSON.stringify(sizes));
}

async function scanAccessibility(page, name, selector) {
  if (!await page.evaluate(() => !!window.axe)) await page.addScriptTag({ path: require.resolve('axe-core') });
  const violations = await page.evaluate(async selector => {
    const target = document.querySelector(selector);
    const report = await window.axe.run(target, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'] },
      resultTypes: ['violations'],
    });
    return report.violations.map(({ id, impact, nodes }) => ({ id, impact,
      nodes: nodes.map(node => ({ target: node.target, summary: node.failureSummary })) }));
  }, selector);
  results.accessibility.push({ name, violations });
  assert.deepEqual(violations, [], 'Axe encontrou violações em ' + name + ': ' + JSON.stringify(violations));
}

async function capture(page, name) {
  await page.evaluate(() => window.scrollTo(0, 0));
  const target = path.join(artifactDir, name + '.png');
  await page.screenshot({ path: target, fullPage: true, animations: 'disabled' });
  results.screenshots.push(target);
}

async function storageSnapshot(page) {
  return page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort()
    .filter(key => !key.startsWith('amandoka-magicka.time-tracking'))
    .map(key => [key, localStorage.getItem(key)])));
}

async function run() {
  const server = await startServer();
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  page.on('pageerror', error => results.browserErrors.push('pageerror: ' + error.message));
  page.on('console', message => { if (message.type() === 'error') results.browserErrors.push('console: ' + message.text()); });
  page.on('requestfailed', request => {
    const failure = request.failure()?.errorText || '';
    if (failure !== 'net::ERR_ABORTED') results.browserErrors.push('request: ' + request.method() + ' ' + request.url() + ' ' + failure);
  });

  try {
    const suffix = String(Date.now()).slice(-6);
    const nickname = 'Simula' + suffix;
    const password = 'A local simulation passphrase ' + suffix;
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Criar conta', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Criar uma conta' });
    await dialog.getByLabel('Nickname').fill(nickname);
    await dialog.getByLabel('Senha', { exact: true }).fill(password);
    await dialog.getByLabel('Confirmar senha').fill(password);
    await dialog.getByRole('button', { name: 'Cadastrar', exact: true }).last().click();
    await page.locator('.personal-home').waitFor({ state: 'visible' });
    const advancedMode = page.getByRole('radio', { name: /Avançado/ });
    if (await advancedMode.count() && !(await advancedMode.isChecked())) await advancedMode.evaluate(input => input.click());
    await page.goto(baseUrl + '/pacotes', { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Pacotes Homebrew' }).waitFor();

    await page.getByRole('button', { name: 'Criar pacote' }).first().click();
    await page.getByLabel('Nome do pacote').fill('Laboratório das marés');
    await page.getByLabel(/Autoria/).fill(nickname);
    await page.getByRole('button', { name: 'Criar registro' }).click();
    await page.locator('#record-category').selectOption('feats');
    await page.locator('#record-name').fill('Mão firme');
    if (await page.locator('#record-id').count()) await page.locator('#record-id').fill('mao-firme');
    await page.getByRole('button', { name: 'Adicionar ao pacote' }).click();
    await page.getByRole('heading', { name: 'Mão firme' }).waitFor();

    await page.locator('#effect-record').selectOption('mao-firme');
    await page.getByRole('button', { name: 'Criar efeito', exact: true }).click();
    await page.locator('#effect-id').fill('maos-firmes');
    await page.locator('#effect-trigger').selectOption('d20-test');
    await page.locator('#effect-operation-target-0').selectOption('test-roll');
    await page.locator('#effect-operation-amount-0').fill('5');

    await page.getByRole('button', { name: 'Adicionar pré-condição' }).click();
    await page.locator('#effect-precondition-kind-0').selectOption('level-at-least');
    await page.locator('#effect-precondition-value-0').fill('3');
    await page.getByRole('button', { name: 'Adicionar pré-condição' }).click();
    await page.locator('#effect-precondition-kind-1').selectOption('ability-score-at-least');
    await page.locator('#effect-precondition-ability-1').selectOption('strength');
    await page.locator('#effect-precondition-value-1').fill('12');
    await page.getByRole('button', { name: 'Adicionar pré-condição' }).click();
    await page.locator('#effect-precondition-kind-2').selectOption('has-condition');
    await page.locator('#effect-precondition-condition-2').selectOption('blinded');
    await page.getByRole('button', { name: 'Adicionar pré-condição' }).click();
    await page.locator('#effect-precondition-kind-3').selectOption('resource-at-least');
    await page.locator('#effect-precondition-resource-3').fill('focus');
    await page.locator('#effect-precondition-value-3').fill('1');

    const advancedFields = page.locator('.effect-form__advanced');
    if (!(await advancedFields.evaluate(element => element.open))) await advancedFields.locator('summary').click();
    await page.locator('#effect-duration-kind').selectOption('turns');
    await page.locator('#effect-duration-value').fill('2');
    await page.locator('#effect-stacking-policy').selectOption('independent');
    await page.locator('#effect-max-stacks').fill('2');
    assert.equal(await page.getByText('Validade estrutural: válido.', { exact: false }).count(), 1,
      await page.locator('.effect-form__summary').innerText() + '\n' + await page.locator('.effect-form__diagnostics').allInnerTexts());
    await page.getByRole('button', { name: 'Adicionar efeito ao registro' }).click();
    await page.getByRole('heading', { name: 'maos-firmes' }).waitFor();

    for (const viewport of viewports) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await checkOverflow(page, 'editor-' + viewport.name);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await scanAccessibility(page, 'editor desktop', '.effect-editor');

    await page.locator('#simulation-d20').fill('17');
    await page.locator('#simulation-score-strength').fill('12');
    await page.locator('#simulation-level').fill('3');
    await page.locator('#simulation-condition-blinded').check();
    await page.locator('#simulation-resource-focus').fill('1');
    await page.locator('#simulation-applications').fill('2');
    await page.getByRole('button', { name: 'Salvar pacote', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'Pacote salvo como' }).first().waitFor();
    const persistedBefore = await storageSnapshot(page);

    await page.getByRole('button', { name: 'Simular com estes valores' }).click();
    await page.locator('.effect-simulator__result-grid').waitFor();
    const firstResult = await page.locator('.effect-simulator__result').innerText();
    assert.match(firstResult, /18 contra CD 15/);
    assert.match(firstResult, /28 contra CD 15/);
    assert.match(firstResult, /Turno 2 de fixture-creature/);
    assert.equal(await page.locator('.effect-simulator__explanation > div:first-child li').count(), 4);
    assert.equal(await page.locator('.effect-simulator__explanation > div:first-child').getByText('Atendida:', { exact: false }).count(), 4);
    const afterFirst = await storageSnapshot(page);
    assert.deepEqual(afterFirst, persistedBefore, 'A simulação alterou conta, pacote ou dados persistidos no navegador.');
    results.gameDataStorageUnchanged = true;

    const runButton = page.getByRole('button', { name: 'Simular com estes valores' });
    await page.locator('#simulation-d20').focus();
    for (let index = 0; index < 40; index += 1) {
      await page.keyboard.press('Tab');
      if (await runButton.evaluate(button => document.activeElement === button)) break;
    }
    results.keyboard = await runButton.evaluate(button => ({ active: document.activeElement === button,
      outlineWidth: getComputedStyle(button).outlineWidth }));
    assert.ok(results.keyboard.active && Number.parseFloat(results.keyboard.outlineWidth) >= 3,
      'O botão de simulação precisa de foco visível por teclado.');
    await page.keyboard.press('Enter');
    await page.locator('.effect-simulator__result-grid').waitFor();
    assert.equal(await page.locator('.effect-simulator__result').innerText(), firstResult,
      'A repetição com fixture e d20 equivalentes deve ser determinística.');
    results.deterministicRepeat = true;
    assert.deepEqual(await storageSnapshot(page), persistedBefore, 'A repetição da simulação alterou conta, pacote ou dados persistidos.');

    await page.locator('#simulation-d20').fill('12');
    await page.locator('#simulation-d20').press('Tab');
    await page.getByRole('button', { name: 'Limpar resultado' }).click();
    await runButton.click();
    const changedResult = await page.locator('.effect-simulator__result').innerText();
    assert.match(changedResult, /23 contra CD 15/, 'D20 preenchido: ' + await page.locator('#simulation-d20').inputValue());
    assert.notEqual(changedResult, firstResult, 'Alterar a entrada d20 deve alterar o resultado reproduzível.');
    results.controlledDieChangedResult = true;
    assert.deepEqual(await storageSnapshot(page), persistedBefore, 'Alterar a entrada d20 persistiu o cenário de teste.');

    await page.locator('#simulation-d20').fill('17');
    await page.getByRole('button', { name: 'Limpar resultado' }).click();
    await runButton.click();
    const capturedResult = await page.locator('.effect-simulator__result').innerText();
    assert.match(capturedResult, /D20 controlado: 17/);
    assert.match(capturedResult, /28 contra CD 15/);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await scanAccessibility(page, 'simulador e resultados desktop', '.effect-simulator');
    await scanAccessibility(page, 'página completa desktop', '.content-pack-page');
    await capture(page, 'effect-simulator-desktop');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await checkOverflow(page, 'simulador mobile com movimento reduzido');
    const motion = await page.locator('.effect-simulator__run').evaluate(element => ({
      transition: getComputedStyle(element).transitionDuration,
      animation: getComputedStyle(element).animationDuration,
    }));
    assert.equal(motion.transition, '0s');
    assert.equal(motion.animation, '0.001s');
    await scanAccessibility(page, 'simulador mobile com movimento reduzido', '.effect-simulator');
    await capture(page, 'effect-simulator-mobile-reduced-motion');
    assert.deepEqual(await storageSnapshot(page), persistedBefore, 'A auditoria visual do simulador alterou conta, pacote ou dados persistidos.');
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
