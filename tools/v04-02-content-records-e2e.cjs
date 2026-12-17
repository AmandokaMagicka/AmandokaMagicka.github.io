const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { strict: assert } = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const port = Number(process.env.V04_02_E2E_PORT || 4332);
const baseUrl = process.env.V04_02_E2E_BASE_URL || 'http://127.0.0.1:' + port;
const artifactDir = path.join(process.cwd(), 'artifacts', 'v04-02');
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
  server.stdout.on('data', data => { output = (output + data.toString()).slice(-7000); });
  server.stderr.on('data', data => { output = (output + data.toString()).slice(-7000); });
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

async function createPackage(page, name, nickname) {
  await page.getByRole('button', { name: 'Criar pacote' }).first().click();
  await page.getByLabel('Nome do pacote').fill(name);
  await page.getByLabel(/Autoria/).fill(nickname);
  assert.equal(await page.locator('#content-pack-name').inputValue(), name, 'O formulário deve reter o nome do pacote.');
}

async function createRecord(page, category, name) {
  await page.getByRole('button', { name: 'Criar registro' }).click();
  await page.locator('#record-category').selectOption(category);
  await page.locator('#record-name').fill(name);
  assert.equal(await page.locator('#record-name').inputValue(), name, 'O formulário deve reter o nome digitado.');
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
    const nickname = 'Catalogo' + suffix;
    const password = 'A local catalog authoring passphrase ' + suffix;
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

    await createPackage(page, 'Compêndio das marés', nickname);
    await createRecord(page, 'species', 'Povo das marés');
    const mechanics = page.locator('.record-group app-record-json-node').first();
    await mechanics.locator('input[id$="-new-key"]').fill('speed');
    await mechanics.locator('select[id$="-new-kind"]').selectOption('number');
    await mechanics.getByRole('button', { name: 'Adicionar campo' }).click();
    await page.locator('input[id$="-number"]').fill('30');
    await page.getByRole('button', { name: 'Adicionar ao pacote' }).click();
    await page.getByRole('heading', { name: 'Povo das marés' }).waitFor();

    await createRecord(page, 'spells', 'Sopro da maré');
    await page.getByRole('button', { name: 'Adicionar referência' }).click();
    await page.locator('#record-ref-category-0').selectOption('species');
    await page.locator('#record-ref-search-0').fill('Povo das marés');
    await page.locator('#record-ref-record-0').selectOption('povo-das-mares@1');
    assert.equal(await page.locator('#record-name').inputValue(), 'Sopro da maré', 'As referências não devem apagar outros campos do registro.');
    await page.getByRole('button', { name: 'Adicionar ao pacote' }).click();
    try { await page.getByRole('heading', { name: 'Sopro da maré' }).waitFor({ timeout: 5000 }); }
    catch {
      await capture(page, 'record-save-failure');
      throw new Error('Registro com referência não foi adicionado: ' + await page.locator('.record-form').innerText());
    }
    const recordCards = page.locator('.record-card');
    assert.equal(await recordCards.count(), 2);

    for (const viewport of viewports) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await checkOverflow(page, 'record-list-' + viewport.name);
      await capture(page, 'record-list-' + viewport.name);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await scanAccessibility(page, 'record-list-desktop');

    await page.getByRole('button', { name: 'Excluir', exact: true }).first().click();
    const deleteReferenced = page.getByRole('button', { name: 'Excluir registro' }).first();
    assert.equal(await deleteReferenced.isDisabled(), true, 'A exclusão referenciada deve ser bloqueada pela interface.');
    await page.getByText(/ainda tem 1 referência\(s\) interna\(s\)/).waitFor();
    assert.equal(await recordCards.count(), 2, 'A exclusão não deve remover um registro referenciado.');
    await page.getByRole('button', { name: 'Manter registro' }).click();

    await page.getByRole('button', { name: 'Validar pacote' }).click();
    await page.getByText(/Estrutura v1 válida/).waitFor();
    await page.getByRole('button', { name: 'Salvar pacote' }).click();
    await page.getByRole('heading', { name: 'Compêndio das marés' }).waitFor();
    await page.getByRole('button', { name: 'Fechar editor' }).click();

    const sourceCard = page.locator('.package-card').filter({ hasText: 'Compêndio das marés' }).first();
    assert.match(await sourceCard.innerText(), /Registros\s+2/);
    await sourceCard.getByRole('button', { name: 'Abrir / nova versão' }).click();
    await page.locator('.record-card').first().waitFor();
    const reopenedCount = await page.locator('.record-card').count();
    if (reopenedCount !== 2) {
      await capture(page, 'reopen-record-failure');
      throw new Error('Os registros não reabriram. Editor: ' + await page.locator('.package-editor').innerText());
    }
    await scanAccessibility(page, 'saved-record-editor-desktop');
    const [sourceDownload] = await Promise.all([
      page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar JSON' }).last().click(),
    ]);
    const sourcePath = await sourceDownload.path();
    const sourcePack = JSON.parse(fs.readFileSync(sourcePath, 'utf8'));
    assert.equal(sourcePack.records.length, 2);
    assert.deepEqual(sourcePack.records.find(record => record.id === 'povo-das-mares').mechanics, { speed: 30 });
    assert.equal(sourcePack.records.find(record => record.id === 'sopro-da-mare').references[0].recordId, 'povo-das-mares');
    await page.getByRole('button', { name: 'Fechar editor' }).click();

    await createPackage(page, 'Caderno importado', nickname);
    await page.locator('.record-import input[type=file]').setInputFiles(sourcePath);
    await page.getByRole('status').filter({ hasText: /registro\(s\) importado\(s\)/ }).first().waitFor();
    assert.equal(await page.locator('.record-card').count(), 2);
    await page.getByRole('button', { name: 'Salvar pacote' }).click();
    try { await page.getByRole('heading', { name: 'Caderno importado' }).waitFor({ timeout: 8000 }); }
    catch {
      await capture(page, 'import-save-failure');
      throw new Error('O pacote importado não foi salvo. Erro: ' + await page.locator('.page-message.error').allInnerTexts()
        + ' Editor: ' + await page.locator('.package-editor').innerText());
    }
    const importCard = page.locator('.package-card').filter({ hasText: 'Caderno importado' }).first();
    const [targetDownload] = await Promise.all([
      page.waitForEvent('download'), importCard.getByRole('button', { name: 'Exportar JSON' }).click(),
    ]);
    const targetPack = JSON.parse(fs.readFileSync(await targetDownload.path(), 'utf8'));
    assert.equal(targetPack.records.length, 2);
    assert.equal(targetPack.records.find(record => record.id === 'sopro-da-mare').references[0].packageId, targetPack.id,
      'Referências locais importadas devem acompanhar a identidade do pacote de destino.');
    assert.deepEqual(targetPack.records.find(record => record.id === 'povo-das-mares').mechanics, { speed: 30 });

    await page.goto(baseUrl + '/perfil?tab=settings', { waitUntil: 'networkidle' });
    await page.getByRole('main', { name: 'Conteúdo principal' }).getByRole('radio', { name: /Avançado/ }).check();
    await page.goto(baseUrl + '/pacotes', { waitUntil: 'networkidle' });
    await page.locator('.package-card').filter({ hasText: 'Caderno importado' }).first().getByRole('button', { name: 'Abrir / nova versão' }).click();
    await createRecord(page, 'equipment', 'Amuleto móvel');
    await page.getByLabel('Identificador local').first().waitFor();
    await page.locator('#record-id').fill('amuletumovel');
    for (const viewport of viewports) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await checkOverflow(page, 'advanced-record-form-' + viewport.name);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await scanAccessibility(page, 'advanced-record-form-desktop');
    await capture(page, 'advanced-record-form-desktop');

    const state = await context.storageState();
    const reducedContext = await browser.newContext({
      viewport: { width: 390, height: 844 }, storageState: state, reducedMotion: 'reduce',
    });
    const reducedPage = await reducedContext.newPage();
    reducedPage.on('pageerror', error => browserErrors.push('reduced pageerror: ' + error.message));
    await reducedPage.goto(baseUrl + '/pacotes', { waitUntil: 'networkidle' });
    await reducedPage.locator('.package-card').first().waitFor();
    assert.equal(await reducedPage.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true);
    await scanAccessibility(reducedPage, 'mobile-reduced-motion-library');
    const focusTarget = reducedPage.locator('.package-card button').first();
    await focusTarget.focus();
    await reducedPage.keyboard.press('Tab');
    assert.equal(await reducedPage.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'solid');
    await reducedPage.locator('.package-card').filter({ hasText: 'Caderno importado' }).first().getByRole('button', { name: 'Abrir / nova versão' }).click();
    await reducedPage.getByRole('button', { name: 'Criar registro' }).click();
    await scanAccessibility(reducedPage, 'mobile-record-form-reduced-motion');
    await checkOverflow(reducedPage, 'mobile-record-form-reduced-motion');
    await capture(reducedPage, 'mobile-record-form-reduced-motion');
    await reducedContext.close();

    assert.deepEqual(browserErrors, [], 'Erros no navegador: ' + JSON.stringify(browserErrors));
    fs.writeFileSync(path.join(artifactDir, 'report.json'), JSON.stringify({
      status: 'passed', accountCreated: true,
      lifecycle: ['create-package', 'create-typed-species', 'create-spell', 'select-internal-reference', 'block-referenced-delete',
        'save', 'close', 'reopen', 'export', 'import-package-records', 'remap-internal-references', 'export-round-trip'],
      standardMode: 'typed guided record forms passed', advancedMode: 'local identifiers and typed record forms passed',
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
