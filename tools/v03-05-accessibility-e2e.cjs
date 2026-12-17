const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { strict: assert } = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');

const port = Number(process.env.V03_05_E2E_PORT || 4328);
const baseUrl = process.env.V03_05_E2E_BASE_URL || `http://127.0.0.1:${port}`;
const artifactDir = path.join(process.cwd(), 'artifacts', 'v03-05-accessibility');
const browserErrors = [];
const axeResults = [];
const responsiveResults = [];
const widths = [
  { name: 'desktop-1440', width: 1440, height: 1000 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'mobile-390', width: 390, height: 844 },
  { name: 'mobile-narrow-320', width: 320, height: 800 },
];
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

async function noHorizontalOverflow(page, label) {
  const sizes = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  responsiveResults.push({ label, ...sizes });
  assert.ok(sizes.document <= sizes.viewport + 1 && sizes.body <= sizes.viewport + 1,
    `Overflow horizontal em ${label}: ${JSON.stringify(sizes)} (${page.url()})`);
}

async function capture(page, name) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(artifactDir, `${name}.png`), fullPage: true, animations: 'disabled' });
}

async function captureResponsive(page, name) {
  for (const viewport of widths) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await wait(80);
    await noHorizontalOverflow(page, `${name}-${viewport.name}`);
    await capture(page, `${name}-${viewport.name}`);
  }
}

async function scanAccessibility(page, label) {
  if (!await page.evaluate(() => !!window.axe)) await page.addScriptTag({ path: require.resolve('axe-core') });
  const violations = await page.evaluate(async () => {
    const result = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'] },
      resultTypes: ['violations'],
    });
    return result.violations.map(({ id, impact, nodes }) => ({
      id, impact, nodes: nodes.map(node => ({ target: node.target, summary: node.failureSummary?.slice(0, 420) })),
    }));
  });
  axeResults.push({ label, violations });
  assert.deepEqual(violations, [], `Axe/WCAG 2.2 encontrou violações em ${label}: ${JSON.stringify(violations)}`);
}

async function assertPrimaryTargets(page, label) {
  const small = await page.evaluate(() => [...document.querySelectorAll('button, input, select, textarea')]
    .filter(element => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return !element.classList.contains('visually-hidden') && rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden'
        && (rect.width < 24 || rect.height < 24);
    })
    .map(element => ({ tag: element.tagName, label: element.getAttribute('aria-label') || element.textContent?.trim().slice(0, 50),
      width: Math.round(element.getBoundingClientRect().width), height: Math.round(element.getBoundingClientRect().height) })));
  assert.deepEqual(small, [], `Controle menor que 24x24 CSS px em ${label}: ${JSON.stringify(small)}`);
}

async function enterAccount(page, nickname, password) {
  await page.getByRole('button', { name: /Criar conta local para criar personagem/ }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Criar uma conta' });
  await dialog.waitFor({ state: 'visible' });
  await dialog.getByLabel('Nickname').fill(nickname);
  await dialog.getByLabel('Senha', { exact: true }).fill(password);
  await dialog.getByLabel('Confirmar senha').fill(password);
  await dialog.getByRole('button', { name: 'Cadastrar', exact: true }).last().click();
  await page.locator('.personal-home').waitFor({ state: 'visible' });
  await page.waitForFunction(() => !document.querySelector('.dashboard-loading'));
}

async function run() {
  const server = await startServer();
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  page.on('pageerror', error => browserErrors.push(`pageerror: ${error.message}`));
  page.on('console', message => { if (message.type() === 'error') browserErrors.push(`console: ${message.text()}`); });
  page.on('requestfailed', request => {
    const failure = request.failure()?.errorText || '';
    if (failure !== 'net::ERR_ABORTED') browserErrors.push(`request: ${request.method()} ${request.url()} ${failure}`);
  });

  const accountA = { nickname: 'JourneyAccessA', password: 'A long journey passphrase 01' };
  const accountB = { nickname: 'JourneyAccessB', password: 'A long journey passphrase 02' };
  try {
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.className), 'skip-link', 'O primeiro foco deve ser o link de salto.');
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'main-content', 'O link de salto deve levar ao conteúdo principal.');
    await captureResponsive(page, 'guest-home');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await scanAccessibility(page, 'home-guest-desktop');
    await page.setViewportSize({ width: 320, height: 800 });
    await scanAccessibility(page, 'home-guest-mobile-320');

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.getByRole('button', { name: /Criar conta local para criar personagem/ }).first().click();
    const auth = page.getByRole('dialog', { name: 'Criar uma conta' });
    await auth.waitFor({ state: 'visible' });
    const authClose = auth.getByRole('button', { name: 'Fechar' });
    await authClose.focus();
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), 'Entrar', 'O foco deve circular dentro do diálogo de acesso.');
    await scanAccessibility(page, 'registration-dialog-desktop');
    await capture(page, 'registration-dialog-desktop-1440');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label')?.startsWith('Criar conta local'));
    assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim().startsWith('Criar conta local')), true,
      'Fechar o diálogo deve devolver o foco ao controle que o abriu.');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Criar conta local' }).first().click();
    await capture(page, 'registration-dialog-mobile-390');
    await noHorizontalOverflow(page, 'registration-dialog-mobile-390');
    await scanAccessibility(page, 'registration-dialog-mobile-390');
    await page.keyboard.press('Escape');

    await page.setViewportSize({ width: 1440, height: 1000 });
    await enterAccount(page, accountA.nickname, accountA.password);
    assert.equal(await page.locator('.app-shell').getAttribute('data-experience-mode'), 'standard');
    assert.equal(await page.locator('.personal-home').getByText(/perfil é opcional/).count(), 1);
    assert.equal(await page.getByRole('link', { name: 'Criar seu primeiro personagem' }).count(), 1,
      'Cadastro deve terminar num painel que recomenda o primeiro personagem.');
    await captureResponsive(page, 'personal-dashboard-empty');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await scanAccessibility(page, 'dashboard-empty-desktop');
    await assertPrimaryTargets(page, 'dashboard-empty-desktop');
    await page.setViewportSize({ width: 320, height: 800 });
    await scanAccessibility(page, 'dashboard-empty-mobile-320');

    await page.goto(`${baseUrl}/perfil`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Seu perfil pode esperar' }).waitFor({ state: 'visible' });
    assert.equal(await page.getByRole('link', { name: 'Criar personagem' }).count(), 1);
    await captureResponsive(page, 'profile-optional-standard');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await scanAccessibility(page, 'profile-optional-standard-desktop');
    await assertPrimaryTargets(page, 'profile-optional-standard-desktop');

    await page.goto(`${baseUrl}/personagens`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Sua coleção começa aqui' }).waitFor({ state: 'visible' });
    assert.equal(await page.getByRole('link', { name: 'Criar seu primeiro personagem' }).count(), 1);
    await captureResponsive(page, 'character-library-empty-standard');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await scanAccessibility(page, 'character-library-empty-desktop');
    await assertPrimaryTargets(page, 'character-library-empty-desktop');

    await page.goto(`${baseUrl}/personagens/criar`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Iniciar novo rascunho/ }).waitFor({ state: 'visible' });
    await captureResponsive(page, 'character-creator-shelf-empty');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await scanAccessibility(page, 'character-creator-shelf-desktop');
    await page.getByRole('button', { name: /Iniciar novo rascunho/ }).click();
    await page.locator('.step-panel').waitFor({ state: 'visible' });
    const standardGuide = page.locator('app-contextual-guidance').first();
    await standardGuide.getByRole('button', { name: 'Dispensar esta orientação' }).focus();
    await page.keyboard.press('Enter');
    await standardGuide.getByRole('button', { name: 'Consultar orientação' }).waitFor({ state: 'visible' });
    await standardGuide.getByRole('button', { name: 'Consultar orientação' }).focus();
    await page.keyboard.press('Enter');
    await standardGuide.getByRole('button', { name: 'Recolher' }).waitFor({ state: 'visible' });
    await page.getByLabel('Nome do personagem').fill('Nerissa');
    await page.waitForFunction(() => [...document.querySelectorAll('input')].some(input => input.value === 'Nerissa'));
    await page.waitForTimeout(500);
    const draftUrl = new URL(page.url());
    const draftId = draftUrl.searchParams.get('draft');
    assert.ok(draftId, 'O fluxo deve abrir um rascunho com identificador local recuperável.');
    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('.step-panel').waitFor({ state: 'visible' });
    assert.equal(await page.getByLabel('Nome do personagem').inputValue(), 'Nerissa', 'O rascunho deve retomar após recarregar.');
    await captureResponsive(page, 'character-creator-standard-resumed');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await scanAccessibility(page, 'character-creator-standard-resumed');
    await page.setViewportSize({ width: 320, height: 800 });
    await scanAccessibility(page, 'character-creator-standard-mobile-320');
    await assertPrimaryTargets(page, 'character-creator-standard-mobile-320');

    await page.goto(`${baseUrl}/perfil?tab=settings`, { waitUntil: 'networkidle' });
    const advanced = page.locator('.experience-mode-selector:not(.onboarding) input[value="advanced"]');
    await advanced.focus();
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.querySelector('.app-shell')?.getAttribute('data-experience-mode') === 'advanced');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('amandoka-magicka.local-account') || 'null')
      ?.payload?.accounts?.find(account => account.nickname === 'JourneyAccessA')?.experienceMode === 'advanced');
    await captureResponsive(page, 'experience-settings-advanced');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await scanAccessibility(page, 'experience-settings-advanced-desktop');
    await page.goto(`${baseUrl}/perfil`, { waitUntil: 'networkidle' });
    const advancedProfileGuidance = page.locator('app-contextual-guidance');
    await advancedProfileGuidance.waitFor({ state: 'visible' });
    assert.equal(await advancedProfileGuidance.getByRole('button', { name: 'Ler orientação' }).isVisible(), true,
      'O modo avançado começa recolhido, com consulta manual disponível.');
    assert.equal(await advancedProfileGuidance.locator('.guidance-body').count(), 0);
    await advancedProfileGuidance.getByRole('button', { name: 'Ler orientação' }).focus();
    await page.keyboard.press('Enter');
    await advancedProfileGuidance.locator('.guidance-body').waitFor({ state: 'visible' });
    await captureResponsive(page, 'profile-optional-advanced-consulted');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await scanAccessibility(page, 'profile-optional-advanced-consulted');

    await page.goto(`${baseUrl}/perfil?mode=create`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Criar perfil' }).waitFor({ state: 'visible' });
    assert.equal(await page.getByRole('button', { name: /Pular personalização e ir ao painel/ }).count(), 1);
    assert.equal(await page.getByRole('button', { name: 'Etapa 1 de 3: Foto e capa' }).count(), 1);
    await page.getByRole('button', { name: 'Continuar para a identidade' }).click();
    await page.getByRole('button', { name: /Escolha um signo/ }).waitFor({ state: 'visible' });
    await page.getByRole('button', { name: /Escolha um signo/ }).focus();
    await page.keyboard.press('Enter');
    const symbolDialog = page.getByRole('dialog', { name: /Escolha seu símbolo/ });
    await symbolDialog.waitFor({ state: 'visible' });
    const symbolClose = symbolDialog.getByRole('button', { name: 'Fechar seleção de símbolo' });
    await symbolClose.focus();
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), 'Voltar', 'O foco deve permanecer no diálogo de símbolos.');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.activeElement?.textContent?.includes('Escolha um signo'));
    assert.equal(await page.evaluate(() => document.activeElement?.textContent?.includes('Escolha um signo')), true,
      'Fechar o diálogo de símbolos deve restaurar o foco no acionador.');
    await captureResponsive(page, 'optional-profile-creation');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await scanAccessibility(page, 'optional-profile-creation');

    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await noHorizontalOverflow(page, 'profile-text-resize-200-percent');
    await capture(page, 'profile-text-resize-200-percent');
    await page.addStyleTag({ content: `
      *,*::before,*::after{letter-spacing:.12em!important;word-spacing:.16em!important;line-height:1.5!important}
      p{margin-bottom:2em!important}
    ` });
    await noHorizontalOverflow(page, 'profile-text-spacing-adjustment');
    await capture(page, 'profile-text-spacing-adjustment');
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });

    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true);
    const activeAnimationDurations = await page.evaluate(() => [...document.querySelectorAll('*')]
      .map(element => getComputedStyle(element).animationDuration)
      .filter(duration => duration !== '0s' && duration.split(',').some(value => Number.parseFloat(value) > 0.001)));
    assert.deepEqual(activeAnimationDurations, [], 'Movimento reduzido deve suspender animações não essenciais.');

    const accountAData = await page.evaluate(() => ({
      account: JSON.parse(localStorage.getItem('amandoka-magicka.local-account') || 'null')?.payload?.accounts
        ?.find(account => account.nickname === 'JourneyAccessA'),
      draftKeys: Object.keys(localStorage).filter(key => key.startsWith('amandoka-magicka.character-draft-progress.v1.')),
      guidanceKeys: Object.keys(localStorage).filter(key => key.startsWith('amandoka-magicka.contextual-guidance.v1.')),
    }));
    assert.ok(accountAData.account, 'A conta de origem deve continuar registrada.');
    assert.equal(accountAData.account.experienceMode, 'advanced');
    assert.ok(accountAData.draftKeys.length > 0, 'A etapa recuperável do criador deve permanecer salva.');
    assert.ok(accountAData.guidanceKeys.length > 0, 'Preferências de orientação devem permanecer locais à conta.');

    await page.getByRole('button', { name: /Abrir menu do usuário/ }).click();
    await page.getByRole('button', { name: 'Sair' }).click();
    await page.waitForSelector('.guest-actions');
    await enterAccount(page, accountB.nickname, accountB.password);
    assert.equal(await page.locator('.app-shell').getAttribute('data-experience-mode'), 'standard');
    await page.goto(`${baseUrl}/personagens/criar`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Iniciar novo rascunho/ }).waitFor({ state: 'visible' });
    assert.equal(await page.locator('.draft-card').count(), 0, 'A segunda conta não deve retomar o rascunho da primeira.');
    await page.getByRole('button', { name: /Iniciar novo rascunho/ }).click();
    await page.locator('.step-panel').waitFor({ state: 'visible' });
    assert.notEqual(await page.getByLabel('Nome do personagem').inputValue(), 'Nerissa', 'O formulário da segunda conta não deve receber escolhas da primeira.');

    assert.deepEqual(browserErrors, [], `Erros de navegador: ${browserErrors.join('\n')}`);
    console.log(JSON.stringify({
      result: 'V03_05_ACCESSIBILITY_PASS',
      registration: 'skip link, keyboard dialog trap/return, local signup to dashboard, optional profile and first-character actions',
      guidance: 'standard dismiss/reconsult; advanced collapsed by default and manually available',
      profile: 'optional state; skippable creation; symbol dialog focus trap and restoration',
      recovery: 'character name and draft stage restored after reload',
      accountIsolation: 'advanced mode, guidance preferences and character draft checked against a second account',
      zoom: '200% root text resize and WCAG text-spacing override without horizontal overflow',
      reducedMotion: 'emulated and nonessential animations checked',
      responsiveViewports: widths.map(({ name, width }) => ({ name, width })),
      responsiveChecks: responsiveResults,
      axeResults,
      screenshots: fs.readdirSync(artifactDir).filter(name => name.endsWith('.png')).sort(),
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
