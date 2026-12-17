const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { strict: assert } = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');

const port = Number(process.env.V03_03_E2E_PORT || 4325);
const baseUrl = process.env.V03_03_E2E_BASE_URL || `http://127.0.0.1:${port}`;
const artifactDir = path.join(process.cwd(), 'artifacts', 'v03-03-experience-modes');
const browserErrors = [];
const axeResults = [];
fs.mkdirSync(artifactDir, { recursive: true });

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function capture(page, name) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(artifactDir, name), fullPage: true, animations: 'disabled' });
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
async function scanAccessibility(page, label) {
  await page.addScriptTag({ path: require.resolve('axe-core') });
  const result = await page.evaluate(async () => {
    const scan = await window.axe.run(document, { resultTypes: ['violations'] });
    return scan.violations.map(({ id, impact, nodes }) => ({
      id, impact,
      nodes: nodes.map(node => ({ target: node.target, html: node.html.slice(0, 240), summary: node.failureSummary })),
    }));
  });
  axeResults.push({ label, violations: result });
}
async function readCharacterEntries(page) {
  return page.evaluate(() => Object.fromEntries(Object.keys(localStorage)
    .filter(key => key.startsWith('amandoka-magicka.characters.'))
    .sort()
    .map(key => [key, localStorage.getItem(key)])));
}

async function run() {
  const server = await startServer();
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const accountCreatedAt = '2026-12-15T12:00:00.000Z';
  const profile = {
    username: 'V03Mode', avatar: 'neutral', createdAt: accountCreatedAt, profileVersion: 2,
    avatarSource: 'preset', creatorIdentity: null, zodiacId: 'zodiac-leo', arcanaId: null,
  };
  await page.addInitScript(({ createdAt, savedProfile }) => {
    const envelope = payload => JSON.stringify({ schemaVersion: 1, payload });
    if (localStorage.getItem('amandoka-magicka.local-account')) return;
    localStorage.setItem('amandoka-magicka.local-account', envelope({
      accounts: [{ nickname: 'V03Mode', salt: 'AA==', passwordHash: 'AA==', createdAt }],
    }));
    localStorage.setItem('amandoka-magicka.local-account-session', envelope({ active: true, nickname: 'V03Mode' }));
    localStorage.setItem('amandoka-magicka.local-profile.v03mode', envelope(savedProfile));
    localStorage.setItem('amandoka-magicka.local-profile-session.v03mode', envelope(true));
  }, { createdAt: accountCreatedAt, savedProfile: profile });
  page.on('pageerror', error => browserErrors.push(`pageerror: ${error.message}`));
  page.on('console', message => { if (message.type() === 'error') browserErrors.push(`console: ${message.text()}`); });
  page.on('requestfailed', request => {
    const failure = request.failure()?.errorText || '';
    if (failure !== 'net::ERR_ABORTED') browserErrors.push(`request: ${request.method()} ${request.url()} ${failure}`);
  });

  try {
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.locator('.experience-mode-selector.onboarding').waitFor({ state: 'visible' });
    assert.equal(await page.locator('.app-shell').getAttribute('data-experience-mode'), 'standard');
    await capture(page, 'mode-choice-desktop-1440.png');
    await scanAccessibility(page, 'escolha-inicial');

    const standardChoice = page.locator('.experience-mode-selector.onboarding input[value="standard"]');
    await standardChoice.click();
    await page.locator('.experience-mode-selector.onboarding').waitFor({ state: 'detached' });
    assert.equal(await page.locator('.app-shell').getAttribute('data-experience-mode'), 'standard');
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await page.locator('.experience-mode-selector.onboarding').count(), 0, 'A escolha deve persistir após reload.');

    await page.goto(`${baseUrl}/personagens/criar`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Iniciar novo rascunho/ }).click();
    await page.locator('input[name="name"]').fill('Aelyra');
    await page.locator('.step-tab').filter({ hasText: 'Atributos' }).click();
    await page.locator('.step-panel').filter({ hasText: 'Distribuição de atributos' }).waitFor({ state: 'visible' });
    await page.getByLabel('Método').selectOption('standard-array');
    const abilitySelectors = page.locator('.ability-grid select');
    await abilitySelectors.first().waitFor({ state: 'visible' });
    for (const [index, score] of [15, 14, 13, 12, 10, 8].entries()) {
      await abilitySelectors.nth(index).selectOption(String(score));
      await page.waitForFunction(() => {
        const busy = document.querySelector('.step-panel')?.getAttribute('aria-busy');
        return busy === null || busy === 'false';
      });
    }
    await page.locator('.mechanics-details').waitFor({ state: 'visible' });
    assert.equal(await page.locator('app-contextual-guidance .guidance-body').first().isVisible(), true,
      'O modo padrão deve abrir a orientação contextual no criador.');
    assert.equal(await page.locator('.mechanics-details').evaluate(el => el.open), false, 'Detalhes mecânicos começam recolhidos no modo padrão.');
    assert.equal(await page.locator('.context-content').isVisible(), false, 'O resumo secundário começa recolhido no modo padrão.');
    const draftId = new URL(page.url()).searchParams.get('draft');
    assert.ok(draftId, 'O rascunho deve existir antes da alternância.');
    await capture(page, 'mode-standard-desktop-1440.png');
    await scanAccessibility(page, 'criador-padrao');

    await page.locator('.step-tab').filter({ hasText: 'Equipamento' }).click();
    const equipmentCatalog = page.locator('.equipment-catalog');
    await equipmentCatalog.waitFor({ state: 'visible' });
    assert.equal(await equipmentCatalog.evaluate(el => el.open), false, 'O catálogo secundário começa recolhido no modo padrão.');
    await equipmentCatalog.locator('summary').click();
    assert.equal(await equipmentCatalog.evaluate(el => el.open), true, 'O catálogo pode ser expandido no modo padrão.');
    await page.locator('.step-tab').filter({ hasText: 'Magias' }).click();
    const spellFilters = page.locator('.spell-secondary-filters');
    await spellFilters.waitFor({ state: 'visible' });
    assert.equal(await spellFilters.evaluate(el => el.open), false, 'Os filtros secundários começam recolhidos no modo padrão.');
    await spellFilters.locator('summary').click();
    assert.equal(await spellFilters.evaluate(el => el.open), true, 'Os filtros secundários continuam acessíveis no modo padrão.');
    await page.locator('.step-tab').filter({ hasText: 'Atributos' }).click();
    await page.locator('.mechanics-details').waitFor({ state: 'visible' });
    const characterDataBefore = await readCharacterEntries(page);
    assert.ok(Object.keys(characterDataBefore).length, 'A criação deve ter persistido dados do personagem.');

    await page.goto(`${baseUrl}/perfil?tab=settings`, { waitUntil: 'networkidle' });
    await page.locator('.experience-mode-selector:not(.onboarding)').waitFor({ state: 'visible' });
    const standardRadio = page.locator('.experience-mode-selector input[value="standard"]');
    const advancedRadio = page.locator('.experience-mode-selector input[value="advanced"]');
    assert.equal(await standardRadio.isChecked(), true);
    await advancedRadio.focus();
    await page.keyboard.press('Space');
    await page.waitForFunction(() => {
      const envelope = JSON.parse(localStorage.getItem('amandoka-magicka.local-account') || 'null');
      return envelope?.payload?.accounts?.[0]?.experienceMode === 'advanced';
    });
    assert.deepEqual(await readCharacterEntries(page), characterDataBefore, 'Alternar o modo não pode escrever nem remover personagens.');
    assert.equal(await advancedRadio.isChecked(), true, 'O controle de configurações deve refletir o modo avançado.');
    await capture(page, 'mode-settings-advanced-desktop-1440.png');
    await scanAccessibility(page, 'configuracoes-avancado');

    const draftUrl = `${baseUrl}/personagens/criar?draft=${encodeURIComponent(draftId)}&step=4`;
    await page.goto(draftUrl, { waitUntil: 'networkidle' });
    await page.locator('.step-panel').filter({ hasText: 'Distribuição de atributos' }).waitFor({ state: 'visible' });
    assert.equal(await page.locator('.app-shell').getAttribute('data-experience-mode'), 'advanced');
    assert.equal(await page.locator('app-contextual-guidance .guidance-body').count(), 0,
      'No modo avançado, a orientação começa recolhida e continua disponível.');
    assert.equal((await page.locator('app-contextual-guidance .guidance-toggle').first().textContent()).trim(), 'Ler orientação');
    assert.equal(await page.locator('.mechanics-details').evaluate(el => el.open), true, 'O modo avançado abre os valores calculados.');
    assert.equal(await page.locator('.context-content').isVisible(), true, 'O modo avançado mostra o resumo do personagem.');
    assert.deepEqual(await readCharacterEntries(page), characterDataBefore, 'O mesmo rascunho e os mesmos valores devem permanecer após a troca.');
    await capture(page, 'mode-advanced-desktop-1440.png');
    await scanAccessibility(page, 'criador-avancado');

    await page.locator('.step-tab').filter({ hasText: 'Equipamento' }).click();
    assert.equal(await page.locator('.equipment-catalog').evaluate(el => el.open), true, 'O modo avançado abre o catálogo secundário de equipamentos.');
    await page.locator('.step-tab').filter({ hasText: 'Magias' }).click();
    assert.equal(await page.locator('.spell-secondary-filters').evaluate(el => el.open), true, 'O modo avançado abre os filtros adicionais de magias.');
    await page.locator('.step-tab').filter({ hasText: 'Atributos' }).click();
    await page.locator('.mechanics-details').waitFor({ state: 'visible' });
    const characterDataBeforeStandardToggle = await readCharacterEntries(page);

    await page.setViewportSize({ width: 768, height: 1024 });
    await assertNoHorizontalOverflow(page, 768);
    await capture(page, 'mode-advanced-tablet-768.png');
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page, 390);
    await capture(page, 'mode-advanced-mobile-390.png');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true);

    await page.goto(`${baseUrl}/perfil?tab=settings`, { waitUntil: 'networkidle' });
    const savedStandard = page.locator('.experience-mode-selector input[value="standard"]');
    await savedStandard.focus();
    await page.keyboard.press('Space');
    await page.waitForFunction(() => {
      const envelope = JSON.parse(localStorage.getItem('amandoka-magicka.local-account') || 'null');
      return envelope?.payload?.accounts?.[0]?.experienceMode === 'standard';
    });
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await page.locator('.experience-mode-selector input[value="standard"]').isChecked(), true, 'A volta ao padrão deve persistir.');
    assert.deepEqual(await readCharacterEntries(page), characterDataBeforeStandardToggle, 'A segunda alternância também deve preservar os dados do personagem.');

    await page.goto(draftUrl, { waitUntil: 'networkidle' });
    await page.locator('.step-panel').filter({ hasText: 'Distribuição de atributos' }).waitFor({ state: 'visible' });
    assert.equal(await page.locator('app-contextual-guidance .guidance-body').first().isVisible(), true);
    assert.equal(await page.locator('.mechanics-details').evaluate(el => el.open), false);
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page, 390);
    await capture(page, 'mode-standard-mobile-390.png');
    await page.setViewportSize({ width: 768, height: 1024 });
    await assertNoHorizontalOverflow(page, 768);

    assert.deepEqual(browserErrors, [], `Erros de navegador: ${browserErrors.join('\n')}`);
    console.log(JSON.stringify({
      result: 'V03_03_EXPERIENCE_MODES_PASS',
      draftId,
      responsiveViewports: [390, 768, 1440],
      accountSelection: 'non-blocking, keyboard operable, persisted after reload',
      dataPreservation: 'character storage byte strings unchanged across both mode switches',
      reducedMotion: 'prefers-reduced-motion: reduce emulated',
      axeResults,
      screenshots: fs.readdirSync(artifactDir).filter(name => name.endsWith('.png')),
      browserErrors: browserErrors.length,
    }, null, 2));
  } finally {
    await browser.close();
    server.kill();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
