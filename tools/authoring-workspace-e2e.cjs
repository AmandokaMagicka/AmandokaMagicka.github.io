const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { strict: assert } = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');

const port = Number(process.env.AUTHORING_E2E_PORT || 4322);
const baseUrl = process.env.AUTHORING_E2E_BASE_URL || `http://127.0.0.1:${port}`;
const artifactDir = path.join(process.cwd(), 'artifacts', 'v04-07');
const browserErrors = [];
fs.mkdirSync(artifactDir, { recursive: true });

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function click(locator) { await locator.waitFor({ state: 'visible', timeout: 15000 }); await locator.click(); }
async function capture(page, name) { await page.screenshot({ path: path.join(artifactDir, name), fullPage: true, animations: 'disabled' }); }
async function assertMainAxeClean(page, label) {
  if (!await page.evaluate(() => Boolean(window.axe))) await page.addScriptTag({ path: require.resolve('axe-core') });
  const violations = await page.evaluate(async () => {
    const root = document.querySelector('main');
    const result = await window.axe.run(root);
    return result.violations.map(item => ({ id: item.id, impact: item.impact, help: item.help, nodes: item.nodes.map(node => node.target) }));
  });
  assert.deepEqual(violations, [], `Axe encontrou violações em ${label}: ${JSON.stringify(violations)}`);
}
async function assertNoHorizontalOverflow(page, width) {
  const sizes = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  assert.ok(sizes.document <= sizes.viewport + 1 && sizes.body <= sizes.viewport + 1,
    `Overflow horizontal em ${width}px: ${JSON.stringify(sizes)} (${page.url()})`);
}
async function startServer() {
  const cli = path.join(process.cwd(), 'node_modules', '@angular', 'cli', 'bin', 'ng.js');
  const server = spawn(process.execPath, [cli, 'serve', '--host=127.0.0.1', `--port=${port}`, '--no-open'], {
    cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  let output = '';
  server.stdout.on('data', data => { output = (output + data.toString()).slice(-6000); });
  server.stderr.on('data', data => { output = (output + data.toString()).slice(-6000); });
  const deadline = Date.now() + 120000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`ng serve encerrou antes de responder.\n${output}`);
    try { if ((await fetch(baseUrl)).ok) return server; } catch {}
    await wait(500);
  }
  server.kill();
  throw new Error(`ng serve não respondeu em ${baseUrl}.\n${output}`);
}

async function run() {
  const server = await startServer();
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage();
  page.on('pageerror', error => browserErrors.push(`pageerror: ${error.message}`));
  page.on('console', message => { if (message.type() === 'error') browserErrors.push(`console: ${message.text()}`); });
  page.on('requestfailed', request => {
    const failure = request.failure()?.errorText || '';
    if (failure !== 'net::ERR_ABORTED') browserErrors.push(`request: ${request.method()} ${request.url()} ${failure}`);
  });

  try {
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await click(page.getByRole('button', { name: 'Criar conta', exact: true }));
    const nickname = `Mapa${Date.now().toString().slice(-7)}`;
    await page.locator('#account-nickname').fill(nickname);
    await page.locator('#account-password').fill('Amandoka!E2E-2026');
    await page.locator('#account-confirm').fill('Amandoka!E2E-2026');
    await click(page.locator('form').getByRole('button', { name: 'Cadastrar', exact: true }));
    await page.getByRole('link', { name: 'Aventuras' }).waitFor({ state: 'visible', timeout: 15000 });

    await page.goto(`${baseUrl}/aventuras`, { waitUntil: 'networkidle' });
    await assertMainAxeClean(page, 'biblioteca inicial');
    assert.equal(await page.locator('.adventure-library-card').count(), 1, 'A campanha oficial deve aparecer preservada.');
    const officialCard = page.locator('.official-card');
    assert.equal(await officialCard.getByRole('button', { name: 'Editar', exact: true }).count(), 0, 'Aventura oficial não deve oferecer edição direta.');
    await click(officialCard.getByRole('button', { name: 'Duplicar para editar', exact: true }));
    await page.waitForURL(/\/aventuras\/[^/]+\/editar$/);
    assert.equal(await page.locator('#chapters .authored-item').count(), 3, 'A cópia inicial da campanha oficial deve preservar as três cenas.');
    await page.goto(`${baseUrl}/aventuras`, { waitUntil: 'networkidle' });
    const officialCopy = page.locator('.adventure-library-card').filter({ hasText: 'O Eco Sem Nome (cópia)' });
    assert.equal(await officialCopy.count(), 1);
    page.once('dialog', dialog => dialog.accept());
    await click(officialCopy.getByRole('button', { name: 'Excluir', exact: true }));
    await page.getByRole('status').filter({ hasText: 'Aventura excluída.' }).waitFor({ state: 'visible' });
    await page.waitForFunction(() => document.querySelectorAll('.adventure-library-card').length === 1);
    assert.equal(await page.locator('.adventure-library-card').count(), 1, 'Excluir deve remover somente a cópia após confirmação.');
    await page.getByRole('button', { name: 'Criar aventura', exact: false }).click();
    await page.waitForURL(/\/aventuras\/[^/]+\/editar$/);
    const adventureUrl = page.url();
    const adventureId = adventureUrl.split('/').at(-2);
    const adventureName = 'A Travessia da Lua Azul';
    await page.locator('#general input[type="text"]').first().fill(adventureName);
    await page.locator('#general textarea').fill('Uma aventura de validação do editor, guardada como rascunho.');
    await page.locator('#introduction summary').click();
    await page.locator('#introduction textarea').fill('A jornada começa ao entardecer, junto ao velho caminho.');
    await page.locator('#chapters').scrollIntoViewIfNeeded();
    await page.locator('#chapters .authored-item input').first().fill('Prólogo');
    await page.locator('#chapters .add-action').click();
    await page.locator('#chapters .authored-item').nth(1).locator('input').first().fill('Ruínas');
    await page.locator('#chapters .authored-item').nth(1).getByRole('button', { name: 'Mover capítulo para cima' }).click();
    await page.locator('#objectives summary').click();
    await page.locator('#objectives .add-action').click();
    await page.locator('#objectives article input').first().fill('Encontrar a passagem oculta');
    await page.locator('#objectives article textarea').first().fill('Investigue os sinais entre as ruínas.');
    await click(page.getByRole('button', { name: 'Salvar rascunho', exact: true }).first());
    await page.getByText('Rascunho salvo neste dispositivo.').waitFor({ state: 'visible' });
    await page.goto(`${baseUrl}/aventuras`, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('.adventure-library-card').count(), 2);
    assert.ok(await page.locator('.custom-runtime').innerText().then(text => text.includes('Pronta para sessão local de teste')));
    await assertMainAxeClean(page, 'biblioteca com aventura personalizada');
    await capture(page, 'adventure-library-desktop.png');
    const originalCard = page.locator('.adventure-library-card').filter({ hasText: adventureName });
    await click(originalCard.getByRole('button', { name: 'Duplicar', exact: true }));
    await page.waitForURL(/\/aventuras\/[^/]+\/editar$/);
    assert.ok((await page.locator('.topbar-title').innerText()).includes(`${adventureName} (cópia)`));
    await page.goto(`${baseUrl}/aventuras`, { waitUntil: 'networkidle' });
    const customCopy = page.locator('.adventure-library-card').filter({ hasText: `${adventureName} (cópia)` });
    assert.equal(await customCopy.count(), 1, 'A aventura duplicada deve ser salva como uma cópia local.');
    page.once('dialog', dialog => dialog.accept());
    await click(customCopy.getByRole('button', { name: 'Excluir', exact: true }));
    await page.getByRole('status').filter({ hasText: 'Aventura excluída.' }).waitFor({ state: 'visible' });
    await page.waitForFunction(() => document.querySelectorAll('.adventure-library-card').length === 2);

    await click(page.getByRole('link', { name: 'Mapas', exact: true }));
    await click(page.getByRole('button', { name: 'Criar mapa', exact: false }));
    await page.waitForURL(/\/mapas\/[^/]+\/editar$/);
    const mapUrl = page.url();
    const mapId = mapUrl.split('/').at(-2);
    await assertMainAxeClean(page, 'editor de mapas');
    const mapName = 'Ruínas da Lua Azul';
    await page.locator('.map-properties input[type="text"]').first().fill(mapName);
    await page.locator('.map-properties textarea').first().fill('Tabuleiro reutilizável para a aventura de teste.');
    await page.locator('.map-properties input[type="number"]').nth(0).fill('10');
    await page.locator('.map-properties input[type="number"]').nth(1).fill('9');
    const toolSummaries = page.locator('.map-tool-sidebar .tool-group summary');
    for (let index = 0; index < await toolSummaries.count(); index++) {
      const group = toolSummaries.nth(index);
      if (!(await group.evaluate(node => node.parentElement.open))) await group.click();
    }
    await click(page.getByRole('button', { name: 'Musgo', exact: true }));
    const mossCell = page.getByRole('button', { name: /Coluna 2, linha 2/ });
    await mossCell.click();
    await page.waitForFunction(() => [...document.querySelectorAll('.map-cell')].some(cell => cell.getAttribute('data-terrain') === 'moss'));
    await click(page.locator('.map-tool-sidebar .tool-group button').filter({ hasText: 'Ponto de entrada' }));
    await page.getByRole('button', { name: /Coluna 1, linha 1/ }).click();
    await page.waitForFunction(() => [...document.querySelectorAll('.map-properties input[type="text"]')].some(input => input.value === 'Entrada'));
    await click(page.locator('.map-tool-sidebar .tool-group button').filter({ hasText: 'Ponto de saída' }));
    await page.getByRole('button', { name: /Coluna 10, linha 9/ }).click();
    await page.waitForFunction(() => [...document.querySelectorAll('.map-properties input[type="text"]')].some(input => input.value === 'Saída'));
    await click(page.locator('.map-tool-sidebar .tool-group button').filter({ hasText: 'NPC' }));
    await page.getByRole('button', { name: /Coluna 4, linha 4/ }).click();
    await page.waitForFunction(() => [...document.querySelectorAll('.map-properties input[type="text"]')].some(input => input.value === 'NPC'));
    await page.locator('.map-properties input[type="text"]').last().fill('Guardiã da ponte');
    await click(page.locator('.map-tool-sidebar .tool-group button').filter({ hasText: 'Ponto de interesse' }));
    await page.getByRole('button', { name: /Coluna 6, linha 5/ }).click();
    await page.waitForFunction(() => [...document.querySelectorAll('.map-properties input[type="text"]')].some(input => input.value === 'Ponto de interesse'));
    await page.locator('.map-properties input[type="text"]').last().fill('Selo antigo');
    await click(page.getByRole('button', { name: 'Pré-visualizar tabuleiro', exact: true }));
    await capture(page, 'map-editor-desktop.png');
    await click(page.getByRole('button', { name: 'Voltar ao editor', exact: true }));
    await click(page.getByRole('button', { name: 'Desfazer', exact: true }));
    await click(page.getByRole('button', { name: 'Refazer', exact: true }));
    const [mapDownload] = await Promise.all([
      page.waitForEvent('download'),
      click(page.getByRole('button', { name: 'Exportar JSON', exact: true })),
    ]);
    const mapExportPath = path.join(artifactDir, 'map-export.json');
    await mapDownload.saveAs(mapExportPath);
    const mapBundle = JSON.parse(fs.readFileSync(mapExportPath, 'utf8'));
    assert.equal(mapBundle.format, 'amandoka-map-export');
    assert.equal(mapBundle.map.id, mapId);
    assert.ok(mapBundle.map.entryPoints.length && mapBundle.map.exitPoints.length && mapBundle.map.scene.entities.some(entity => entity.name === 'Guardiã da ponte'));
    assert.ok(mapBundle.map.scene.objects.some(object => object.name === 'Selo antigo'));
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => [...document.querySelectorAll('.map-cell')].some(cell => cell.getAttribute('data-terrain') === 'moss'));
    assert.equal(await page.locator('#map-editor-title').innerText(), mapName);

    await page.goto(`${baseUrl}/mapas`, { waitUntil: 'networkidle' });
    await assertMainAxeClean(page, 'biblioteca de mapas');
    await page.locator('[aria-label="Filtrar mapas"]').selectOption('custom');
    assert.equal(await page.locator('.map-library-card').count(), 1);
    await capture(page, 'map-library-desktop.png');
    await page.locator('input[aria-label="Escolher exportação de mapa"]').setInputFiles(mapExportPath);
    await page.getByRole('status').filter({ hasText: 'importado como' }).waitFor({ state: 'visible', timeout: 10000 });
    assert.equal(await page.locator('.map-library-card').count(), 2, 'Importar mapa deve criar outra cópia editável.');
    await page.locator('[aria-label="Filtrar mapas"]').selectOption('custom');
    await click(page.locator('.map-library-card').first().getByRole('button', { name: 'Duplicar', exact: true }));
    await page.waitForURL(/\/mapas\/[^/]+\/editar$/);
    await page.goto(`${baseUrl}/mapas`, { waitUntil: 'networkidle' });
    await page.locator('[aria-label="Filtrar mapas"]').selectOption('custom');
    const mapCopy = page.locator('.map-library-card').filter({ hasText: `${mapName} (cópia)` });
    assert.equal(await mapCopy.count(), 1);
    page.once('dialog', dialog => dialog.accept());
    await click(mapCopy.getByRole('button', { name: 'Excluir', exact: true }));
    await page.getByRole('status').filter({ hasText: 'Mapa excluído.' }).waitFor({ state: 'visible' });
    await page.waitForFunction(() => document.querySelectorAll('.map-library-card').length === 2);
    assert.equal(await page.locator('.map-library-card').count(), 2, 'Excluir deve remover a cópia confirmada.');

    await page.goto(adventureUrl, { waitUntil: 'networkidle' });
    const firstChapter = page.locator('#chapters .authored-item').first();
    assert.equal(await firstChapter.locator('input').first().inputValue(), 'Ruínas', 'A ordem editada precisa persistir.');
    await firstChapter.locator('select').selectOption({ label: mapName });
    await click(page.getByRole('button', { name: 'Salvar rascunho', exact: true }).first());
    await page.getByText('Rascunho salvo neste dispositivo.').waitFor({ state: 'visible' });
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await page.locator('#general input[type="text"]').first().inputValue(), adventureName);
    assert.ok((await page.locator('#chapters .authored-item').first().locator('select').inputValue()).includes(mapId));
    await page.locator('#dialogues summary').click();
    await page.locator('#dialogues .add-action').click();
    const authoredDialogue = page.locator('#dialogues .authored-item').last();
    await authoredDialogue.locator('input[type="text"]').first().fill('A guardiã explica o selo');
    await authoredDialogue.locator('select').nth(1).selectOption({ label: 'Guardiã da ponte' });
    await authoredDialogue.locator('textarea').last().fill('A passagem se abre ao anoitecer.');
    await page.locator('#objectives summary').click();
    const authoredObjective = page.locator('#objectives .authored-item').first();
    await authoredObjective.locator('select').selectOption({ label: 'Ruínas' });
    await click(page.getByRole('button', { name: 'Salvar rascunho', exact: true }).first());
    await page.getByText('Rascunho salvo neste dispositivo.').waitFor({ state: 'visible' });
    await assertMainAxeClean(page, 'editor de aventura');
    await click(page.getByRole('button', { name: 'Abrir sessão de teste', exact: true }));
    await page.waitForURL(/\/aventuras\/[^/]+\/testar$/);
    await page.getByRole('heading', { name: mapName, exact: true }).waitFor({ state: 'visible' });
    await page.getByText('A guardiã explica o selo').waitFor({ state: 'visible' });
    await page.getByText('Encontrar a passagem oculta').waitFor({ state: 'visible' });
    await page.getByText('Selo antigo').waitFor({ state: 'visible' });
    await assertMainAxeClean(page, 'sessão local de teste');
    const nextChapter = page.locator('.chapter-navigation button').last();
    await nextChapter.focus();
    await page.keyboard.press('Enter');
    await page.getByText('Cena 2 de 2').waitFor({ state: 'visible' });
    const previousChapter = page.locator('.chapter-navigation button').first();
    await previousChapter.focus();
    await page.keyboard.press('Enter');
    await page.getByText('Cena 1 de 2').waitFor({ state: 'visible' });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true);
    await capture(page, 'adventure-test-session-desktop.png');

    await page.goto(adventureUrl, { waitUntil: 'networkidle' });
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page, 390);
    await capture(page, 'adventure-editor-mobile-390.png');
    await page.goto(`${baseUrl}/aventuras/${adventureId}/testar`, { waitUntil: 'networkidle' });
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page, 390);
    await capture(page, 'adventure-test-session-mobile-390.png');
    await page.setViewportSize({ width: 768, height: 1024 });
    await assertNoHorizontalOverflow(page, 768);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(adventureUrl, { waitUntil: 'networkidle' });

    const [adventureDownload] = await Promise.all([
      page.waitForEvent('download'),
      click(page.getByRole('button', { name: 'Exportar', exact: true })),
    ]);
    const adventureExportPath = path.join(artifactDir, 'adventure-export.json');
    await adventureDownload.saveAs(adventureExportPath);
    const adventureBundle = JSON.parse(fs.readFileSync(adventureExportPath, 'utf8'));
    assert.equal(adventureBundle.format, 'amandoka-adventure-export');
    assert.equal(adventureBundle.adventure.id, adventureId);
    assert.equal(adventureBundle.adventure.chapters[0].mapId, mapId);
    assert.equal(adventureBundle.maps.length, 1);
    const exportedSpeaker = adventureBundle.adventure.dialogues[0].speakerId;
    assert.equal(adventureBundle.maps[0].scene.entities.find(entity => entity.id === exportedSpeaker)?.name, 'Guardiã da ponte');

    await page.goto(`${baseUrl}/aventuras`, { waitUntil: 'networkidle' });
    await page.locator('input[aria-label="Escolher exportação de aventura"]').setInputFiles(adventureExportPath);
    await page.getByRole('status').filter({ hasText: 'foram importados como cópias' }).waitFor({ state: 'visible', timeout: 10000 });
    assert.equal(await page.locator('.adventure-library-card').count(), 3, 'A importação de aventura deve criar uma nova aventura.');
    const importedAdventure = JSON.parse(await page.evaluate(() => localStorage.getItem(Object.keys(localStorage).find(key => key.startsWith('amandoka-magicka.authoring.')) || 'null')));
    assert.ok(importedAdventure.payload.maps.some(map => map.scene.name === mapName));
    assert.ok(importedAdventure.payload.adventures.some(adventure => adventure.title === adventureName && adventure.id !== adventureId
      && adventure.chapters[0].mapId !== mapId));
    const importedAdventureRecord = importedAdventure.payload.adventures.find(adventure => adventure.title === adventureName && adventure.id !== adventureId);
    const importedMapRecord = importedAdventure.payload.maps.find(map => map.id === importedAdventureRecord.chapters[0].mapId);
    assert.equal(importedMapRecord.scene.entities.find(entity => entity.name === 'Guardiã da ponte')?.id,
      importedAdventureRecord.dialogues[0].speakerId, 'A importação precisa remapear a referência de NPC.');
    await page.goto(`${baseUrl}/aventuras/${importedAdventureRecord.id}/testar`, { waitUntil: 'networkidle' });
    await page.getByText('A guardiã explica o selo').waitFor({ state: 'visible' });
    await page.getByText('Selo antigo').waitFor({ state: 'visible' });
    await assertMainAxeClean(page, 'sessão importada');

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`${baseUrl}/aventuras`, { waitUntil: 'networkidle' });
    await capture(page, 'adventure-library-desktop.png');
    await page.goto(`${baseUrl}/mapas`, { waitUntil: 'networkidle' });
    await page.locator('[aria-label="Filtrar mapas"]').selectOption('custom');
    const usedMap = page.locator('.map-library-card').filter({ hasText: 'Associado a:' });
    assert.ok(await usedMap.count() >= 1, 'A biblioteca deve mostrar quais aventuras usam cada mapa.');
    assert.equal(await usedMap.first().getByRole('button', { name: 'Excluir', exact: true }).isDisabled(), true, 'Mapas associados não podem ser excluídos.');
    await capture(page, 'map-library-desktop.png');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await assertNoHorizontalOverflow(page, 390);
    await capture(page, 'adventure-library-mobile-390.png');
    await page.goto(`${baseUrl}/mapas`, { waitUntil: 'networkidle' });
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page, 390);
    await capture(page, 'map-library-mobile-390.png');
    await page.goto(adventureUrl, { waitUntil: 'networkidle' });
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page, 390);
    await capture(page, 'adventure-editor-mobile-390.png');
    await page.goto(mapUrl, { waitUntil: 'networkidle' });
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page, 390);
    await capture(page, 'map-editor-mobile-390.png');
    await page.setViewportSize({ width: 768, height: 1024 });
    await assertNoHorizontalOverflow(page, 768);

    assert.deepEqual(browserErrors, [], `Erros de navegador: ${browserErrors.join('\n')}`);
    console.log(JSON.stringify({
      result: 'AUTHORING_E2E_PASS', nickname, adventureId, mapId,
      importedMaps: 1, importedAdventures: 1, exports: ['map-export.json', 'adventure-export.json'],
      screenshots: fs.readdirSync(artifactDir).filter(name => name.endsWith('.png')),
      responsiveViewports: [390, 768, 1440], browserErrors: browserErrors.length,
    }, null, 2));
  } finally {
    await browser.close();
    server.kill();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
