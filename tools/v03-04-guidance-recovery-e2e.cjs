const { chromium } = require('playwright');
const { spawn, spawnSync } = require('node:child_process');
const { strict: assert } = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');

const port = Number(process.env.V03_04_E2E_PORT || 4326);
const baseUrl = process.env.V03_04_E2E_BASE_URL || `http://127.0.0.1:${port}`;
const artifactDir = path.join(process.cwd(), 'artifacts', 'v03-04-guidance-recovery');
const browserErrors = [];
const axeResults = [];
fs.mkdirSync(artifactDir, { recursive: true });

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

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

async function scanAccessibility(page, label) {
  await page.addScriptTag({ path: require.resolve('axe-core') });
  const violations = await page.evaluate(async () => {
    const scan = await window.axe.run(document, { resultTypes: ['violations'] });
    return scan.violations.map(({ id, impact, nodes }) => ({ id, impact, nodes: nodes.length }));
  });
  axeResults.push({ label, violations });
  assert.deepEqual(violations, [], `Axe encontrou violações em ${label}: ${JSON.stringify(violations)}`);
}

async function readCharacterEntries(page) {
  return page.evaluate(() => Object.fromEntries(Object.keys(localStorage)
    .filter(key => key.startsWith('amandoka-magicka.characters.'))
    .sort()
    .map(key => [key, localStorage.getItem(key)])));
}

async function readGuidanceEntries(page) {
  return page.evaluate(() => Object.fromEntries(Object.keys(localStorage)
    .filter(key => key.startsWith('amandoka-magicka.contextual-guidance.v1.'))
    .sort()
    .map(key => [key, localStorage.getItem(key)])));
}

async function run() {
  const server = await startServer();
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const accountA = { nickname: 'V03Guidance', createdAt: '2026-12-15T12:00:00.000Z' };
  const accountB = { nickname: 'V03GuidanceOther', createdAt: '2026-12-15T12:01:00.000Z' };
  await page.addInitScript(({ accountA, accountB }) => {
    const envelope = payload => JSON.stringify({ schemaVersion: 1, payload });
    if (localStorage.getItem('amandoka-magicka.local-account')) return;
    const makeAccount = ({ nickname, createdAt }) => ({
      nickname, createdAt, salt: 'AA==', passwordHash: 'AA==', experienceMode: 'standard',
    });
    localStorage.setItem('amandoka-magicka.local-account', envelope({ accounts: [makeAccount(accountA), makeAccount(accountB)] }));
    localStorage.setItem('amandoka-magicka.local-account-session', envelope({ active: true, nickname: accountA.nickname }));
    localStorage.setItem(`amandoka-magicka.local-profile.${accountA.nickname.toLocaleLowerCase()}`, envelope({
      username: accountA.nickname, avatar: 'neutral', createdAt: accountA.createdAt, profileVersion: 2,
      avatarSource: 'preset', creatorIdentity: null, zodiacId: 'zodiac-leo', arcanaId: null,
    }));
    localStorage.setItem(`amandoka-magicka.local-profile-session.${accountA.nickname.toLocaleLowerCase()}`, envelope(true));
    localStorage.setItem(`amandoka-magicka.local-profile.${accountB.nickname.toLocaleLowerCase()}`, envelope({
      username: accountB.nickname, avatar: 'neutral', createdAt: accountB.createdAt, profileVersion: 2,
      avatarSource: 'preset', creatorIdentity: null, zodiacId: 'zodiac-leo', arcanaId: null,
    }));
    localStorage.setItem(`amandoka-magicka.local-profile-session.${accountB.nickname.toLocaleLowerCase()}`, envelope(true));
  }, { accountA, accountB });

  page.on('pageerror', error => browserErrors.push(`pageerror: ${error.message}`));
  page.on('console', message => { if (message.type() === 'error') browserErrors.push(`console: ${message.text()}`); });
  page.on('requestfailed', request => {
    const failure = request.failure()?.errorText || '';
    if (failure !== 'net::ERR_ABORTED') browserErrors.push(`request: ${request.method()} ${request.url()} ${failure}`);
  });

  let draftId;
  try {
    await page.goto(`${baseUrl}/personagens/criar`, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('.app-shell').getAttribute('data-experience-mode'), 'standard');
    await page.getByRole('button', { name: /Iniciar novo rascunho/ }).click();
    const guidance = page.locator('app-contextual-guidance');
    await guidance.waitFor({ state: 'visible' });
    assert.equal(await guidance.getByRole('heading', { name: /O que é opcional nesta ficha/ }).count(), 1);
    assert.equal(await guidance.getByRole('button', { name: 'Recolher' }).isVisible(), true,
      'No modo padrão, a orientação do estágio atual deve começar aberta.');
    await scanAccessibility(page, 'criador-padrao-orientacao-aberta');

    await guidance.getByRole('button', { name: 'Dispensar esta orientação' }).focus();
    await page.keyboard.press('Enter');
    await guidance.getByRole('button', { name: 'Consultar orientação' }).waitFor({ state: 'visible' });
    await scanAccessibility(page, 'orientacao-dispensada');
    const dismissedEntries = await readGuidanceEntries(page);
    assert.equal(Object.keys(dismissedEntries).length, 1, 'A preferência de orientação deve ser registrada na conta atual.');
    await guidance.getByRole('button', { name: 'Consultar orientação' }).focus();
    await page.keyboard.press('Enter');
    await guidance.getByRole('button', { name: 'Recolher' }).waitFor({ state: 'visible' });
    assert.equal(await guidance.getByRole('button', { name: 'Recolher' }).isVisible(), true,
      'A orientação dispensada deve poder ser consultada novamente pelo teclado.');

    await capture(page, 'guidance-standard-desktop-1440.png');
    await page.locator('input[name="name"]').fill('Aelyra');
    await page.waitForFunction(() => Object.keys(localStorage).some(key => key.startsWith('amandoka-magicka.characters.')
      && localStorage.getItem(key)?.includes('Aelyra')), null, { timeout: 10000 });
    await page.waitForFunction(() => document.querySelector('.step-panel')?.getAttribute('aria-busy') === 'false');
    await page.locator('.step-tab').filter({ hasText: 'Atributos' }).click();
    await page.locator('.step-tab[aria-current="step"]').filter({ hasText: 'Atributos' }).waitFor({ state: 'visible' });
    await page.getByLabel(/Método/).selectOption('standard-array');
    const abilitySelectors = page.locator('.ability-grid select');
    await abilitySelectors.first().waitFor({ state: 'visible' });
    await abilitySelectors.first().selectOption({ label: '15' });
    await page.getByText('Na Matriz padrão, use cada valor uma vez. Escolha valores diferentes para completar os seis atributos.', { exact: true })
      .waitFor({ state: 'visible' });
    await page.waitForTimeout(600);
    await page.waitForFunction(() => Object.keys(localStorage)
      .filter(key => key.startsWith('amandoka-magicka.character-draft-progress.v1.'))
      .some(key => JSON.parse(localStorage.getItem(key) || 'null')?.payload?.abilityAssignment?.strength === 15));
    const draftUrl = new URL(page.url());
    draftId = draftUrl.searchParams.get('draft');
    assert.ok(draftId, 'O rascunho deve ter identificador recuperável.');
    const checkpointKeys = await page.evaluate(() => Object.keys(localStorage)
      .filter(key => key.startsWith('amandoka-magicka.character-draft-progress.v1.')));
    assert.ok(checkpointKeys.length > 0, 'A etapa temporária do criador deve ter checkpoint.');
    const characterBeforeReload = await readCharacterEntries(page);
    const savedStepBeforeReload = await page.locator('.step-tab[aria-current="step"] .step-name').innerText();
    assert.match(savedStepBeforeReload, /Atributos/);
    await capture(page, 'guidance-recovery-desktop-1440.png');
    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('.ability-grid select').first().waitFor({ state: 'visible' });
    assert.match(await page.locator('.step-tab[aria-current="step"] .step-name').innerText(), /Atributos/,
      'A etapa ativa deve ser retomada após recarregar.');
    assert.equal(await page.locator('.ability-grid select').first().locator('option:checked').textContent(), '15',
      'A seleção parcial da etapa deve ser recuperada.');
    assert.deepEqual(await readCharacterEntries(page), characterBeforeReload,
      'A retomada de escolhas temporárias não deve regravar o registro mecânico mais recente.');
    await scanAccessibility(page, 'criador-padrao-retomado');

    await page.setViewportSize({ width: 768, height: 1024 });
    await assertNoHorizontalOverflow(page, 768);
    await capture(page, 'guidance-standard-tablet-768.png');
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page, 390);
    await capture(page, 'guidance-standard-mobile-390.png');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true);

    await page.goto(`${baseUrl}/perfil?tab=settings`, { waitUntil: 'networkidle' });
    const advancedRadio = page.locator('.experience-mode-selector input[value="advanced"]');
    await advancedRadio.waitFor({ state: 'visible' });
    await advancedRadio.focus();
    await page.keyboard.press('Space');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('amandoka-magicka.local-account') || 'null')
      ?.payload?.accounts?.find(account => account.nickname === 'V03Guidance')?.experienceMode === 'advanced');
    const characterInAdvancedMode = await readCharacterEntries(page);
    assert.deepEqual(characterInAdvancedMode, characterBeforeReload, 'Alternar de modo não pode alterar o personagem.');
    await scanAccessibility(page, 'configuracoes-modo-avancado');

    await page.goto(`${baseUrl}/personagens/criar?draft=${encodeURIComponent(draftId)}`, { waitUntil: 'networkidle' });
    await page.locator('.ability-grid select').first().waitFor({ state: 'visible' });
    assert.equal(await page.locator('.app-shell').getAttribute('data-experience-mode'), 'advanced');
    const advancedGuidance = page.locator('app-contextual-guidance');
    assert.equal(await advancedGuidance.getByRole('button', { name: 'Ler orientação' }).isVisible(), true,
      'No modo avançado, a orientação fica recolhida e continua disponível.');
    assert.equal(await advancedGuidance.locator('.guidance-body').count(), 0);
    await advancedGuidance.getByRole('button', { name: 'Ler orientação' }).focus();
    await page.keyboard.press('Enter');
    await advancedGuidance.locator('.guidance-body').waitFor({ state: 'visible' });
    assert.equal(await advancedGuidance.locator('.guidance-body').isVisible(), true);
    await capture(page, 'guidance-advanced-desktop-1440.png');
    await scanAccessibility(page, 'criador-avancado-orientacao-consultada');

    const characterBeforeAccountSwitch = await readCharacterEntries(page);
    const accountAEntries = await readGuidanceEntries(page);
    await page.evaluate(({ nickname }) => {
      localStorage.setItem('amandoka-magicka.local-account-session', JSON.stringify({
        schemaVersion: 1, payload: { active: true, nickname },
      }));
    }, { nickname: accountB.nickname });
    await page.goto(`${baseUrl}/personagens/criar`, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('.app-shell').getAttribute('data-experience-mode'), 'standard');
    await page.locator('.empty-state').waitFor({ state: 'visible' });
    assert.equal(await page.locator('.draft-card').count(), 0, 'A segunda conta não pode ver o rascunho da primeira.');
    await page.getByRole('button', { name: /Iniciar novo rascunho/ }).click();
    const guidanceB = page.locator('app-contextual-guidance');
    await guidanceB.waitFor({ state: 'visible' });
    const guidanceBExpanded = await guidanceB.getByRole('button', { name: 'Recolher' }).isVisible();
    const accountBDiagnostics = await page.evaluate(() => ({
      url: location.href,
      mode: document.querySelector('.app-shell')?.getAttribute('data-experience-mode'),
      accountStore: JSON.parse(localStorage.getItem('amandoka-magicka.local-account') || 'null')?.payload?.accounts?.map(account => ({ nickname: account.nickname, experienceMode: account.experienceMode })),
      session: JSON.parse(localStorage.getItem('amandoka-magicka.local-account-session') || 'null')?.payload,
      preferenceKeys: Object.keys(localStorage).filter(key => key.startsWith('amandoka-magicka.contextual-guidance.v1.')),
      guidanceButtons: [...document.querySelectorAll('app-contextual-guidance button')].map(button => button.textContent?.trim()),
      body: document.body.innerText.slice(-1200),
    }));
    assert.equal(guidanceBExpanded, true,
      `A segunda conta deve receber sua própria preferência padrão de orientação: ${JSON.stringify(accountBDiagnostics)}`);
    await guidanceB.getByRole('button', { name: 'Dispensar esta orientação' }).click();
    const entriesForB = await readGuidanceEntries(page);
    assert.ok(Object.keys(entriesForB).some(key => key.includes(encodeURIComponent(accountB.createdAt))),
      'A preferência da segunda conta deve usar seu namespace account-scoped.');
    assert.notDeepEqual(entriesForB, accountAEntries, 'A segunda conta deve escrever uma preferência isolada.');
    const charactersForBothAccounts = await readCharacterEntries(page);
    assert.ok(Object.keys(charactersForBothAccounts).length > Object.keys(characterBeforeAccountSwitch).length,
      'O segundo rascunho deve ser persistido em uma loja própria da conta.');
    await page.evaluate(({ nickname }) => {
      localStorage.setItem('amandoka-magicka.local-account-session', JSON.stringify({
        schemaVersion: 1, payload: { active: true, nickname },
      }));
    }, { nickname: accountA.nickname });
    await page.goto(`${baseUrl}/personagens/criar?draft=${encodeURIComponent(draftId)}`, { waitUntil: 'networkidle' });
    await page.locator('.ability-grid select').first().waitFor({ state: 'visible' });
    assert.equal(await page.locator('.app-shell').getAttribute('data-experience-mode'), 'advanced');
    const charactersAfterAccountSwitch = await readCharacterEntries(page);
    const originalAccountCharacterEntries = Object.fromEntries(Object.entries(charactersAfterAccountSwitch)
      .filter(([key]) => Object.hasOwn(characterBeforeAccountSwitch, key)));
    assert.deepEqual(originalAccountCharacterEntries, characterBeforeAccountSwitch,
      'Alternar contas e retomar deve preservar os bytes do rascunho da conta original.');
    await page.goto(`${baseUrl}/personagens/criar`, { waitUntil: 'networkidle' });
    await page.locator('.draft-card').waitFor({ state: 'visible' });
    assert.equal(await page.locator('.draft-card').count(), 1, 'A biblioteca da conta original deve mostrar somente seu rascunho.');
    await page.locator('.draft-card').getByRole('button', { name: 'Retomar' }).click();
    await page.locator('.ability-grid select').first().waitFor({ state: 'visible' });
    assert.match(await page.locator('.step-tab[aria-current="step"] .step-name').innerText(), /Atributos/);
    assert.equal(await page.locator('.ability-grid select').first().locator('option:checked').textContent(), '15');

    const campaignRun = spawnSync(process.execPath, [path.join(process.cwd(), 'tools', 'f00-responsive-e2e.cjs'), 'journey', '390'], {
      cwd: process.cwd(), stdio: 'inherit', windowsHide: true,
      env: { ...process.env, F00_E2E_BASE_URL: baseUrl, F00_E2E_WIDTHS: '390', F00_E2E_ARTIFACT_PREFIX: 'v03-04-campaign' },
      maxBuffer: 8 * 1024 * 1024,
    });
    if (campaignRun.error) throw campaignRun.error;
    assert.equal(campaignRun.status, 0, 'A campanha oficial deve salvar, interromper e retomar o checkpoint no navegador.');

    assert.deepEqual(browserErrors, [], `Erros de navegador: ${browserErrors.join('\n')}`);
    console.log(JSON.stringify({
      result: 'V03_04_GUIDANCE_RECOVERY_PASS',
      draftId,
      guidance: 'keyboard dismiss/reconsult; standard expanded; advanced collapsed by default',
      recovery: 'identity autosave, partial ability selection and creator stage restored after reload',
      campaignRecovery: 'official adventure checkpoint resumed after reload and return to library at 390px',
      accountIsolation: 'guidance preference and character draft separated for two local accounts',
      characterDataPreserved: true,
      reducedMotion: 'prefers-reduced-motion: reduce emulated',
      responsiveViewports: [390, 768, 1440],
      axeResults,
      screenshots: fs.readdirSync(artifactDir).filter(name => name.endsWith('.png')),
      browserErrors: browserErrors.length,
    }, null, 2));
  } finally {
    await browser.close();
    server.kill();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
