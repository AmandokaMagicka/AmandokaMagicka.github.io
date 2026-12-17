const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { strict: assert } = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const port = Number(process.env.V04_01_E2E_PORT || 4331);
const baseUrl = process.env.V04_01_E2E_BASE_URL || 'http://127.0.0.1:' + port;
const artifactDir = path.join(process.cwd(), 'artifacts', 'v04-01');
const browserErrors = [];
const responsiveResults = [];
const accessibilityResults = [];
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
  server.stdout.on('data', data => { output = (output + data.toString()).slice(-6000); });
  server.stderr.on('data', data => { output = (output + data.toString()).slice(-6000); });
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

async function assertNoHorizontalOverflow(page, name) {
  const sizes = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  responsiveResults.push({ name, ...sizes });
  assert.ok(sizes.document <= sizes.viewport + 1 && sizes.body <= sizes.viewport + 1,
    'Overflow horizontal em ' + name + ': ' + JSON.stringify(sizes));
}

async function capture(page, name) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(artifactDir, name + '.png'), fullPage: true, animations: 'disabled' });
}

async function scanAccessibility(page, name) {
  if (!await page.evaluate(() => !!window.axe)) await page.addScriptTag({ path: require.resolve('axe-core') });
  const violations = await page.evaluate(async () => {
    const target = document.querySelector('.content-pack-page');
    const result = await window.axe.run(target, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'] },
      resultTypes: ['violations'],
    });
    return result.violations.map(({ id, impact, nodes }) => ({
      id, impact, nodes: nodes.map(node => ({ target: node.target, summary: node.failureSummary })),
    }));
  });
  accessibilityResults.push({ name, violations });
  assert.deepEqual(violations, [], 'Axe encontrou violações em ' + name + ': ' + JSON.stringify(violations));
}

async function run() {
  const server = await startServer();
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 }, acceptDownloads: true, reducedMotion: 'no-preference',
  });
  const page = await context.newPage();
  page.on('pageerror', error => browserErrors.push('pageerror: ' + error.message));
  page.on('console', message => { if (message.type() === 'error') browserErrors.push('console: ' + message.text()); });
  page.on('requestfailed', request => {
    const failure = request.failure()?.errorText || '';
    if (failure !== 'net::ERR_ABORTED') browserErrors.push('request: ' + request.method() + ' ' + request.url() + ' ' + failure);
  });

  try {
    const suffix = String(Date.now()).slice(-6);
    const nickname = 'Homebrew' + suffix;
    const password = 'A local package authoring passphrase ' + suffix;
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
    assert.equal(await page.getByText('Somente leitura', { exact: true }).count(), 1);
    assert.equal(await page.getByText(/872 registros/).count(), 1);

    await page.getByRole('button', { name: 'Criar pacote' }).first().click();
    await page.getByLabel('Nome do pacote').fill('Caderno de sonhos');
    await page.getByLabel('Autoria uma pessoa ou organização por linha').fill(nickname);
    await page.getByLabel('Descrição').fill('Uma coleção local para histórias de teste.');
    await page.getByLabel('Identificador SPDX').fill('CC-BY-4.0');
    await page.getByLabel('Texto de atribuição').fill('Conteúdo fictício usado para validação do editor.');
    await page.getByLabel('Documento ou origem').fill('Caderno de teste');
    await page.getByLabel('Referência').fill('https://example.invalid/diario');
    await page.getByRole('button', { name: 'Validar pacote' }).click();
    await page.getByText(/Estrutura v1 válida/).waitFor();
    for (const viewport of viewports) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await assertNoHorizontalOverflow(page, 'standard-editor-' + viewport.name);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.getByRole('button', { name: 'Salvar pacote' }).click();
    try { await page.getByRole('heading', { name: 'Caderno de sonhos' }).waitFor({ timeout: 8000 }); }
    catch {
      await capture(page, 'save-failure');
      throw new Error('Pacote não apareceu após salvar. Console: ' + JSON.stringify(browserErrors)
        + ' Editor: ' + await page.locator('.package-editor').innerText());
    }
    await assertNoHorizontalOverflow(page, 'desktop-saved-package');
    await scanAccessibility(page, 'desktop-saved-package');
    await capture(page, 'package-desktop');

    await page.getByRole('button', { name: 'Fechar editor' }).click();
    let card = page.locator('.package-card').filter({ hasText: 'Caderno de sonhos' });
    await card.getByRole('button', { name: 'Renomear' }).click();
    await page.getByLabel('Nome do pacote').fill('Caderno de sonhos editado');
    await page.getByRole('button', { name: 'Salvar nova versão' }).click();
    await page.getByText('0.1.1', { exact: true }).waitFor();
    assert.equal(await page.locator('.package-card').filter({ hasText: 'Caderno de sonhos' }).count(), 2);
    await page.getByRole('button', { name: 'Fechar editor' }).click();

    card = page.locator('.package-card').filter({ hasText: 'Caderno de sonhos editado' });
    await card.getByRole('button', { name: 'Duplicar' }).click();
    await page.getByRole('button', { name: 'Salvar pacote' }).click();
    await page.getByRole('heading', { name: 'Caderno de sonhos editado (cópia)' }).waitFor();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('.package-card').filter({ hasText: 'Caderno de sonhos editado (cópia)' })
        .getByRole('button', { name: 'Exportar JSON' }).click(),
    ]);
    assert.match(download.suggestedFilename(), /\.am-content-pack\.json$/);
    const exportedPackage = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
    assert.equal(exportedPackage.format, 'amandoka-magicka.content-pack');
    assert.equal(exportedPackage.schemaVersion, 1);
    assert.equal(exportedPackage.name, 'Caderno de sonhos editado (cópia)');
    await page.getByRole('button', { name: 'Fechar editor' }).click();

    card = page.locator('.package-card').filter({ hasText: 'Caderno de sonhos editado' }).first();
    await card.getByRole('button', { name: 'Arquivar' }).click();
    await page.getByText('Arquivado', { exact: true }).waitFor();
    await page.locator('.package-card').filter({ hasText: 'Caderno de sonhos editado' }).first()
      .getByRole('button', { name: 'Restaurar' }).click();
    await page.getByText('Versão restaurada.', { exact: false }).waitFor();

    for (const viewport of viewports) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await wait(80);
      await assertNoHorizontalOverflow(page, viewport.name);
      await capture(page, 'library-' + viewport.name);
    }

    await page.goto(baseUrl + '/perfil?tab=settings', { waitUntil: 'networkidle' });
    await page.getByRole('main', { name: 'Conteúdo principal' })
      .getByRole('radio', { name: /Avançado/ }).check();
    await page.goto(baseUrl + '/pacotes', { waitUntil: 'networkidle' });
    await page.getByText('Modo Avançado', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Criar pacote' }).first().click();
    await page.getByLabel('Nome do pacote').fill('Compêndio avançado');
    await page.getByLabel(/Autoria/).fill(nickname);
    await page.getByRole('button', { name: 'Adicionar dependência' }).click();
    const srdOption = await page.locator('#dependency-0 option').nth(1).getAttribute('value');
    assert.ok(srdOption);
    await page.locator('#dependency-0').selectOption(srdOption);
    await page.getByRole('button', { name: 'Adicionar conflito' }).click();
    const conflictOption = await page.locator('#conflict-0 option').filter({ hasText: 'Caderno de sonhos' }).first().getAttribute('value');
    assert.ok(conflictOption);
    await page.locator('#conflict-0').selectOption(conflictOption);
    await page.locator('#conflict-reason-0').fill('Use somente uma coleção narrativa por conjunto.');
    await page.getByRole('button', { name: 'Adicionar campo' }).click();
    await page.locator('#metadata-key-0').fill('classification');
    await page.locator('#metadata-value-0').fill('narrativa');
    await page.getByRole('button', { name: 'Validar pacote' }).click();
    await page.getByText(/Estrutura v1 válida/).waitFor();
    const advancedDiagnostics = await page.locator('.validation-panel').innerText();
    assert.match(advancedDiagnostics, /resolução disponível/);
    assert.doesNotMatch(advancedDiagnostics, /dependency\.builtin-unavailable/);
    for (const viewport of viewports) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await assertNoHorizontalOverflow(page, 'advanced-editor-' + viewport.name);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await scanAccessibility(page, 'advanced-editor-desktop');
    await capture(page, 'editor-advanced-desktop');
    await page.getByRole('button', { name: 'Salvar pacote' }).click();
    await page.getByRole('heading', { name: 'Compêndio avançado' }).waitFor();
    await page.getByRole('button', { name: 'Fechar editor' }).click();
    for (const viewport of viewports) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await wait(80);
      await assertNoHorizontalOverflow(page, 'advanced-' + viewport.name);
      await capture(page, 'library-advanced-' + viewport.name);
    }

    const state = await context.storageState();
    const reducedContext = await browser.newContext({
      viewport: { width: 390, height: 844 }, storageState: state, reducedMotion: 'reduce',
    });
    const reducedPage = await reducedContext.newPage();
    reducedPage.on('pageerror', error => browserErrors.push('reduced pageerror: ' + error.message));
    await reducedPage.goto(baseUrl + '/pacotes', { waitUntil: 'networkidle' });
    await reducedPage.locator('.package-card').first().waitFor();
    assert.equal(await reducedPage.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true);
    assert.equal(await reducedPage.evaluate(() => getComputedStyle(document.querySelector('.package-card')).animationDuration), '0s');
    const keyboardTarget = reducedPage.locator('.package-card button').first();
    await keyboardTarget.focus();
    await reducedPage.keyboard.press('Tab');
    assert.equal(await reducedPage.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'solid');
    await reducedPage.locator('#content-pack-name').count().then(count => assert.equal(count, 0));
    await scanAccessibility(reducedPage, 'mobile-reduced-motion-library');
    await capture(reducedPage, 'library-mobile-reduced-motion');
    await reducedContext.close();

    assert.deepEqual(browserErrors, [], 'Erros no navegador: ' + JSON.stringify(browserErrors));
    fs.writeFileSync(path.join(artifactDir, 'report.json'), JSON.stringify({
      status: 'passed', accountCreated: true,
      lifecycle: ['create', 'save', 'close', 'reopen', 'rename', 'duplicate', 'export-and-parse-json', 'archive', 'restore'],
      standardMode: 'guided metadata form passed',
      advancedMode: 'compatibility, exact dependency, conflict and string metadata forms passed',
      responsiveResults, accessibilityResults, browserErrors, reducedMotion: 'prefers-reduced-motion respected',
    }, null, 2));
    process.stdout.write(JSON.stringify({ responsiveResults, accessibilityResults, browserErrors }, null, 2) + '\n');
  } finally {
    await context.close();
    await browser.close();
    server.kill();
  }
}

run().catch(error => {
  fs.writeFileSync(path.join(artifactDir, 'failure.txt'), error.stack || String(error));
  process.stderr.write((error.stack || String(error)) + '\n');
  process.exitCode = 1;
});
