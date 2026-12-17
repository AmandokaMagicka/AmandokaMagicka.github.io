const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const port = Number(process.env.ARCANO_PHASE3_PORT || 4323);
const baseUrl = `http://127.0.0.1:${port}`;
const outDir = path.join(process.cwd(), 'artifacts', 'arcano-onirico', 'phase-iii');
const viewports = [
  { name: 'desktop', width: 1440, height: 1000 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 390, height: 844 },
];
const failures = [];
const records = [];
fs.mkdirSync(outDir, { recursive: true });

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const safeName = value => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function startServer() {
  const cli = path.join(process.cwd(), 'node_modules', '@angular', 'cli', 'bin', 'ng.js');
  const server = spawn(process.execPath, [cli, 'serve', '--host=127.0.0.1', `--port=${port}`, '--no-open'], {
    cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  let output = '';
  server.stdout.on('data', data => { output = (output + data.toString()).slice(-7000); });
  server.stderr.on('data', data => { output = (output + data.toString()).slice(-7000); });
  const deadline = Date.now() + 120000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`ng serve encerrou antes de responder.\n${output}`);
    try { if ((await fetch(baseUrl)).ok) return server; } catch {}
    await wait(500);
  }
  server.kill();
  throw new Error(`ng serve nÃ£o respondeu em ${baseUrl}.\n${output}`);
}

async function createLocalTestAccount(page) {
  await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
  await page.locator('.guest-actions .create-profile-button').click();
  const nickname = `ArcanoF3${Date.now().toString().slice(-6)}`;
  await page.locator('#account-nickname').fill(nickname);
  await page.locator('#account-password').fill('Amandoka!Fase3-2026');
  await page.locator('#account-confirm').fill('Amandoka!Fase3-2026');
  await page.locator('.auth-submit').click();
  await page.waitForURL('**/perfil?mode=create', { timeout: 15000 });
  await page.getByRole('button', { name: 'Continuar para a identidade' }).click();
  await page.locator('.identity-choice').first().click();
  await page.getByRole('button', { name: 'Áries', exact: true }).click();
  await page.getByRole('button', { name: 'Aplicar', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar para concluir' }).click();
  await page.getByRole('button', { name: 'Finalizar perfil' }).click();
  await page.waitForFunction(() => !document.querySelector('.auth-backdrop'), null, { timeout: 10000 });
}

async function prepareCharacter(page) {
  await page.goto(`${baseUrl}/personagens`, { waitUntil: 'networkidle' });
  await page.locator('a[href="/personagens/criar"]').waitFor({ state: 'visible' });
  await page.locator('button.secondary-action').filter({ hasText: 'Importar JSON' }).click();
  await page.locator('.character-library input[type="file"]').setInputFiles(
    path.join(process.cwd(), 'artifacts', 'f18-success-character-fixture.json'),
  );
  await page.locator('.library-message.success').waitFor({ state: 'visible', timeout: 15000 });
  const sheetLink = page.locator('.character-card a[href*="/ficha"]').first();
  await sheetLink.waitFor({ state: 'visible', timeout: 10000 });
  return new URL(await sheetLink.getAttribute('href'), baseUrl).pathname;
}

async function prepareDraft(page) {
  await page.goto(`${baseUrl}/personagens/criar`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Iniciar novo rascunho' }).click();
  await page.locator('input[name="name"]').waitFor({ state: 'visible', timeout: 10000 });
  const name = await page.locator('input[name="name"]').inputValue();
  await page.locator('input[name="name"]').fill('Névoa da Revisão Visual');
  await page.getByRole('button', { name: 'Salvar rascunho' }).click();
  await page.waitForURL('**/personagens', { timeout: 10000 });
  const draft = page.locator('.character-card').filter({ hasText: 'Névoa da Revisão Visual' });
  await draft.waitFor({ state: 'visible', timeout: 10000 });
  await draft.getByRole('button', { name: 'Continuar rascunho' }).click();
  await page.waitForURL('**/personagens/criar?draft=*', { timeout: 10000 });
  return { originalName: name, id: new URL(page.url()).searchParams.get('draft') };
}

async function prepareAuthoring(page, route, buttonText) {
  await page.goto(`${baseUrl}${route}`, { waitUntil: 'networkidle' });
  const button = page.locator('.authoring-actions button.primary-action').filter({ hasText: buttonText });
  await button.click();
  await page.waitForURL(new RegExp(`${route}/[^/]+/editar$`), { timeout: 12000 });
  return new URL(page.url()).pathname;
}

async function capture(page, id, route, viewport) {
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
  await page.goto(`${baseUrl}${route}`, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await page.evaluate(async () => {
    document.querySelectorAll('img[loading="lazy"]').forEach(image => { image.loading = 'eager'; });
    await Promise.all([...document.images].map(image => image.decode().catch(() => undefined)));
    await document.fonts?.ready;
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  const layout = await page.evaluate(() => ({
    width: innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body.scrollWidth,
    documentHeight: document.documentElement.scrollHeight,
    brokenImages: [...document.images].filter(image => image.currentSrc && image.complete && image.naturalWidth === 0).map(image => image.currentSrc),
    title: document.title,
  }));
  assert.ok(layout.documentWidth <= viewport.width + 1, `${id}/${viewport.name}: overflow ${layout.documentWidth}px > ${viewport.width}px`);
  assert.ok(layout.bodyWidth <= viewport.width + 1, `${id}/${viewport.name}: body overflow ${layout.bodyWidth}px > ${viewport.width}px`);
  assert.deepEqual(layout.brokenImages, [], `${id}/${viewport.name}: imagem quebrada`);
  const file = `${safeName(id)}-${viewport.name}.png`;
  const target = path.join(outDir, file);
  await page.screenshot({ path: target, fullPage: true, animations: 'disabled', caret: 'hide' });
  records.push({ id, route, viewport: viewport.name, width: viewport.width, height: viewport.height, file, documentHeight: layout.documentHeight, title: layout.title });
  console.log(`CAPTURE_PASS ${file} height=${layout.documentHeight}`);
}

async function captureMatrix(page, entries) {
  for (const entry of entries) for (const viewport of viewports) await capture(page, entry.id, entry.route, viewport);
}

async function run() {
  const server = await startServer();
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: viewports[0] });
  const page = await context.newPage();
  page.on('pageerror', error => failures.push(`pageerror: ${error.message}`));
  page.on('console', message => { if (message.type() === 'error') failures.push(`console: ${message.text()}`); });
  page.on('requestfailed', request => {
    const failure = request.failure()?.errorText || '';
    if (failure !== 'net::ERR_ABORTED') failures.push(`request: ${request.method()} ${request.url()} ${failure}`);
  });

  try {
    await captureMatrix(page, [
      { id: 'home-public', route: '/' },
      { id: 'sobre', route: '/sobre' },
      { id: 'legado', route: '/legado' },
      { id: 'dados', route: '/dados' },
      { id: 'catalogo-arcano-onirico-completo', route: '/dev/arcano-onirico' },
      { id: 'estudio-de-assets', route: '/dev/estudio-assets' },
    ]);

    await createLocalTestAccount(page);
    const sheetRoute = await prepareCharacter(page);
    const characterId = sheetRoute.split('/')[2];
    const draft = await prepareDraft(page);
    const adventureRoute = await prepareAuthoring(page, '/aventuras', 'Criar aventura');
    const mapRoute = await prepareAuthoring(page, '/mapas', 'Criar mapa');

    const profileTabs = [
      { id: 'perfil-visao-geral', route: '/perfil?tab=overview' },
      { id: 'perfil-conquistas', route: '/perfil?tab=achievements' },
      { id: 'perfil-colecao', route: '/perfil?tab=collection' },
      { id: 'perfil-historico', route: '/perfil?tab=history' },
      { id: 'perfil-configuracoes', route: '/perfil?tab=settings' },
    ];
    await captureMatrix(page, [
      { id: 'home-painel-pessoal', route: '/' },
      ...profileTabs,
      { id: 'personagens', route: '/personagens' },
      { id: 'criador-personagem', route: `/personagens/criar?draft=${encodeURIComponent(draft.id)}` },
      { id: 'ficha-personagem', route: sheetRoute },
      { id: 'tabuleiro-aventura', route: `/personagens/${characterId}/tabuleiro` },
      { id: 'biblioteca-de-aventuras', route: '/aventuras' },
      { id: 'editor-de-aventura', route: adventureRoute },
      { id: 'biblioteca-de-mapas', route: '/mapas' },
      { id: 'editor-de-mapa', route: mapRoute },
    ]);

    const reducedContext = await browser.newContext({ viewport: viewports[2], reducedMotion: 'reduce' });
    const reducedPage = await reducedContext.newPage();
    await reducedPage.goto(`${baseUrl}/dados`, { waitUntil: 'networkidle' });
    const reducedWheel = reducedPage.locator('.ritual-wheel');
    await reducedWheel.evaluate(element => element.closest('.table-panel').classList.add('rolling'));
    const reducedDice = await reducedWheel.evaluate(element => ({ name: getComputedStyle(element).animationName, duration: getComputedStyle(element).animationDuration }));
    assert.ok(reducedDice.name === 'none' || reducedDice.duration.split(',').every(value => Number.parseFloat(value) === 0), `prefers-reduced-motion deixou animaÃ§Ã£o ativa: ${JSON.stringify(reducedDice)}`);
    const focusTarget = reducedPage.locator('.die-choice').first();
    await focusTarget.focus();
    await reducedPage.keyboard.press('Tab');
    await reducedPage.keyboard.press('Shift+Tab');
    const focusStyle = await focusTarget.evaluate(element => ({
      visible: element.matches(':focus-visible'),
      outlineStyle: getComputedStyle(element).outlineStyle,
      outlineWidth: getComputedStyle(element).outlineWidth,
    }));
    assert.ok(focusStyle.visible && focusStyle.outlineStyle !== 'none' && Number.parseFloat(focusStyle.outlineWidth) >= 2, `Keyboard focus lacks a visible outline: ${JSON.stringify(focusStyle)}`);
    await reducedContext.close();

    assert.deepEqual(failures, [], `Erros de navegador/rede: ${failures.join('\n')}`);
  } finally {
    await browser.close();
    server.kill();
  }

  const index = [
    '# Arcano OnÃ­rico · Fase III · capturas reais',
    '',
    'Chromium local com aplicação em desenvolvimento. Capturas individuais full-page nos viewports desktop 1440×1000, tablet 768×1024 e mobile 390×844. Conta, perfil, personagem e rascunho de teste ficaram somente no contexto temporário do navegador.',
    '',
    '| PÃ¡gina/aba | Rota | Viewport | Captura |',
    '|---|---|---|---|',
    ...records.map(item => `| ${item.id} | \`${item.route}\` | ${item.width} Ã— ${item.height} | [${item.file}](./${item.file}) |`),
    '',
    'Overflow horizontal: nenhum nas vistas capturadas. Imagens: todas carregadas. Movimento reduzido: animação do selo de destino em 0s.',
  ].join('\n');
  fs.writeFileSync(path.join(outDir, 'capture-index.md'), index, 'utf8');
  console.log(`CAPTURE_INDEX ${path.join(outDir, 'capture-index.md')} total=${records.length}`);
}

run().catch(error => { console.error(error); process.exitCode = 1; });
