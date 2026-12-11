const { chromium } = require('playwright');
const { spawn, spawnSync } = require('node:child_process');
const { strict: assert } = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const baseUrl = process.env.F00_E2E_BASE_URL || 'http://127.0.0.1:4321';
const artifactPrefix = process.env.F00_E2E_ARTIFACT_PREFIX || '';
const artifactPath = name => path.join('artifacts', `${artifactPrefix ? `${artifactPrefix}-` : ''}${name}`);
const widths = (process.env.F00_E2E_WIDTHS || '320,390,768,1024,1440').split(',').map(Number);
assert.ok(widths.length > 0 && widths.every(width => [320, 390, 768, 1024, 1440].includes(width)), 'Larguras parametrizadas inválidas.');
fs.mkdirSync(path.join(process.cwd(), 'artifacts'), { recursive: true });

async function runViewportMatrix() {
  const cli = path.join(process.cwd(), 'node_modules', '@angular', 'cli', 'bin', 'ng.js');
  const server = spawn(process.execPath, [cli, 'serve', '--host=127.0.0.1', '--port=4321', '--no-open'], {
    cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  let serverOutput = '';
  server.stdout.on('data', chunk => { serverOutput = (serverOutput + chunk.toString()).slice(-5000); });
  server.stderr.on('data', chunk => { serverOutput = (serverOutput + chunk.toString()).slice(-5000); });
  try {
    const deadline = Date.now() + 120_000;
    while (Date.now() < deadline) {
      if (server.exitCode !== null) throw new Error(`ng serve terminou antes do HTTP 200.\n${serverOutput}`);
      try {
        const response = await fetch(baseUrl);
        if (response.ok) break;
      } catch {}
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    const ready = await fetch(baseUrl).then(response => response.ok).catch(() => false);
    assert.equal(ready, true, `ng serve não respondeu em ${baseUrl}.\n${serverOutput}`);
    for (const width of widths) {
      console.log(`RESPONSIVE_FLOW_START width=${width}`);
      const result = spawnSync(process.execPath, [__filename, 'journey', String(width)], {
        cwd: process.cwd(), stdio: 'inherit', env: process.env, windowsHide: true, maxBuffer: 8 * 1024 * 1024,
      });
      if (result.error) throw result.error;
      assert.equal(result.status, 0, `Fluxo real de aventura/combate falhou em ${width}px.`);
      console.log(`RESPONSIVE_FLOW_PASS width=${width}`);
    }
    for (const width of [1024, 390]) {
      console.log(`F05J_FLOW_START width=${width}`);
      const result = spawnSync(process.execPath, [__filename, 'f05j', String(width)], {
        cwd: process.cwd(), stdio: 'inherit', env: process.env, windowsHide: true, maxBuffer: 8 * 1024 * 1024,
      });
      if (result.error) throw result.error;
      assert.equal(result.status, 0, `Fluxo de editor F05-J falhou em ${width}px.`);
      console.log(`F05J_FLOW_PASS width=${width}`);
    }
  } finally {
    server.kill();
  }
}

async function runCombatMatrix() {
  const cli = path.join(process.cwd(), 'node_modules', '@angular', 'cli', 'bin', 'ng.js');
  const server = spawn(process.execPath, [cli, 'serve', '--host=127.0.0.1', '--port=4321', '--no-open'], {
    cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  let serverOutput = '';
  server.stdout.on('data', chunk => { serverOutput = (serverOutput + chunk.toString()).slice(-5000); });
  server.stderr.on('data', chunk => { serverOutput = (serverOutput + chunk.toString()).slice(-5000); });
  const allCases = [
    ['combat-wizard', 1440], ['combat-cleric', 1440], ['combat-ranger', 1440], ['combat-ranger', 390], ['combat-fighter', 1440],
  ];
  const selectedCases = (process.env.F11_COMBAT_CASES ?? '').split(',').filter(Boolean);
  const cases = selectedCases.length ? allCases.filter(([testCase]) => selectedCases.includes(testCase)) : allCases;
  try {
    const deadline = Date.now() + 120_000;
    while (Date.now() < deadline) {
      if (server.exitCode !== null) throw new Error(`ng serve terminou antes do HTTP 200.\n${serverOutput}`);
      try { if ((await fetch(baseUrl)).ok) break; } catch {}
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    assert.equal(await fetch(baseUrl).then(response => response.ok).catch(() => false), true,
      `ng serve não respondeu em ${baseUrl}.\n${serverOutput}`);
    for (const [testCase, width] of cases) {
      console.log(`COMBAT_FLOW_START case=${testCase} width=${width}`);
      const result = spawnSync(process.execPath, [__filename, testCase, String(width)], {
        cwd: process.cwd(), stdio: 'inherit', env: process.env, windowsHide: true, maxBuffer: 8 * 1024 * 1024,
      });
      if (result.error) throw result.error;
      assert.equal(result.status, 0, `Fluxo real de combate ${testCase} falhou em ${width}px.`);
      console.log(`COMBAT_FLOW_PASS case=${testCase} width=${width}`);
    }
  } finally { server.kill(); }
}

async function runEditMatrix() {
  const cli = path.join(process.cwd(), 'node_modules', '@angular', 'cli', 'bin', 'ng.js');
  const server = spawn(process.execPath, [cli, 'serve', '--host=127.0.0.1', '--port=4321', '--no-open'], {
    cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  let serverOutput = '';
  server.stdout.on('data', chunk => { serverOutput = (serverOutput + chunk.toString()).slice(-5000); });
  server.stderr.on('data', chunk => { serverOutput = (serverOutput + chunk.toString()).slice(-5000); });
  const cases = [
    ['barbarian', 390], ['bard', 1024], ['cleric', 390], ['druid', 1024], ['fighter', 390],
    ['monk', 390], ['paladin', 1024], ['ranger', 390], ['sorcerer', 390], ['warlock', 1024], ['wizard', 390],
  ];
  const selected = (process.env.F04_EDIT_CASES ?? '').split(',').filter(Boolean);
  const runs = selected.length ? cases.filter(([testCase]) => selected.includes(testCase)) : cases;
  try {
    const deadline = Date.now() + 120_000;
    while (Date.now() < deadline) {
      if (server.exitCode !== null) throw new Error(`ng serve terminou antes do HTTP 200.\n${serverOutput}`);
      try { if ((await fetch(baseUrl)).ok) break; } catch {}
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    assert.equal(await fetch(baseUrl).then(response => response.ok).catch(() => false), true,
      `ng serve não respondeu em ${baseUrl}.\n${serverOutput}`);
    for (const [testCase, width] of runs) {
      console.log(`EDIT_FLOW_START class=${testCase} width=${width}`);
      const result = spawnSync(process.execPath, [__filename, testCase, String(width)], {
        cwd: process.cwd(), stdio: 'inherit', env: { ...process.env, F04_EDIT_ALL: 'true' }, windowsHide: true,
        maxBuffer: 8 * 1024 * 1024,
      });
      if (result.error) throw result.error;
      assert.equal(result.status, 0, `Round-trip de edição falhou para ${testCase} em ${width}px.`);
      console.log(`EDIT_FLOW_PASS class=${testCase} width=${width}`);
    }
  } finally { server.kill(); }
}

async function runAccountMatrix() {
  const cli = path.join(process.cwd(), 'node_modules', '@angular', 'cli', 'bin', 'ng.js');
  const server = spawn(process.execPath, [cli, 'serve', '--host=127.0.0.1', '--port=4321', '--no-open'], {
    cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  let serverOutput = '';
  server.stdout.on('data', chunk => { serverOutput = (serverOutput + chunk.toString()).slice(-5000); });
  server.stderr.on('data', chunk => { serverOutput = (serverOutput + chunk.toString()).slice(-5000); });
  try {
    const deadline = Date.now() + 120_000;
    while (Date.now() < deadline) {
      if (server.exitCode !== null) throw new Error(`ng serve terminou antes do HTTP 200.\n${serverOutput}`);
      try { if ((await fetch(baseUrl)).ok) break; } catch {}
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    assert.equal(await fetch(baseUrl).then(response => response.ok).catch(() => false), true,
      `ng serve nÃ£o respondeu em ${baseUrl}.\n${serverOutput}`);
    for (const width of [1024, 390]) {
      console.log(`ACCOUNT_FLOW_START width=${width}`);
      const result = spawnSync(process.execPath, [__filename, 'account-flow', String(width)], {
        cwd: process.cwd(), stdio: 'inherit', env: process.env, windowsHide: true, maxBuffer: 8 * 1024 * 1024,
      });
      if (result.error) throw result.error;
      assert.equal(result.status, 0, `Fluxo de conta local falhou em ${width}px.`);
      console.log(`ACCOUNT_FLOW_PASS width=${width}`);
    }
  } finally { server.kill(); }
}

async function runAccountFlow() {
  const width = Number(process.argv[3] || 1024);
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.addInitScript(() => {
    window.__accountStorageFault = { key: null, operation: null };
    const get = Storage.prototype.getItem;
    const set = Storage.prototype.setItem;
    const remove = Storage.prototype.removeItem;
    Storage.prototype.getItem = function (key) {
      if (window.__accountStorageFault.key === key && window.__accountStorageFault.operation === 'get') throw new DOMException('storage unavailable', 'SecurityError');
      return get.call(this, key);
    };
    Storage.prototype.setItem = function (key, value) {
      if (window.__accountStorageFault.key === key && window.__accountStorageFault.operation === 'set') throw new DOMException('storage unavailable', 'QuotaExceededError');
      return set.call(this, key, value);
    };
    Storage.prototype.removeItem = function (key) {
      if (window.__accountStorageFault.key === key && window.__accountStorageFault.operation === 'remove') throw new DOMException('storage unavailable', 'SecurityError');
      return remove.call(this, key);
    };
  });
  const click = locator => locator.click({ timeout: 7000 });
  const nickname = `Conta${width}`;
  const password = 'Amandoka!2026';
  const openAuth = async mode => {
    await click(page.locator(mode === 'register' ? '.guest-actions button.create-profile-button' : '.guest-actions button').first());
    if (mode === 'register') await page.getByRole('tab', { name: 'Cadastrar' }).click();
    else await page.getByRole('tab', { name: 'Entrar' }).click();
  };
  const fillAuth = async (name, confirm) => {
    await page.locator('#account-nickname').fill(name);
    await page.locator('#account-password').fill(password);
    if (confirm) await page.locator('#account-confirm').fill(password);
    await click(page.locator('.auth-submit'));
  };
  const logout = async () => { await click(page.locator('#user-menu-trigger')); await click(page.locator('.user-menu-panel button', { hasText: 'Sair' })); };
  try {
    await page.goto(baseUrl);
    assert.equal(await page.evaluate(() => innerWidth), width);
    for (const route of ['/personagens', '/personagens/f00-direto/ficha', '/personagens/f00-direto/tabuleiro', '/personagens/criar']) {
      await page.goto(`${baseUrl}${route}`);
      await page.waitForURL(url => url.pathname === '/');
      console.log(`ACCOUNT_ROUTE_GUARD width=${width} path=${route} destination=${new URL(page.url()).pathname}`);
    }

    await openAuth('register');
    await fillAuth(nickname, true);
    await page.waitForURL('**/perfil?mode=create');
    assert.match(await page.locator('.user-menu-trigger').innerText(), new RegExp(nickname));
    await page.reload();
    assert.match(await page.locator('.user-menu-trigger').innerText(), new RegExp(nickname));
    console.log(`ACCOUNT_SESSION_RESTORE width=${width} nickname=${nickname}`);

    await page.evaluate(() => { window.__accountStorageFault = { key: 'amandoka-magicka.local-account-session', operation: 'remove' }; });
    await logout();
    assert.match(await page.locator('[role="alert"]').innerText(), /sessão atual foi mantida/i);
    assert.match(await page.locator('.user-menu-trigger').innerText(), new RegExp(nickname));
    await page.evaluate(() => { window.__accountStorageFault = { key: null, operation: null }; });
    await logout();
    await page.waitForSelector('.guest-actions');
    await page.reload();
    await page.waitForSelector('.guest-actions');
    console.log(`ACCOUNT_LOGOUT_RECOVERY width=${width} result=guest`);

    await page.goto(`${baseUrl}/personagens/criar`);
    await page.waitForURL(url => url.pathname === '/');
    await openAuth('login');
    await fillAuth(nickname, false);
    await page.waitForURL(url => url.pathname === '/perfil');
    assert.match(await page.locator('.user-menu-trigger').innerText(), new RegExp(nickname));
    await page.reload();
    assert.match(await page.locator('.user-menu-trigger').innerText(), new RegExp(nickname));

    const second = `Outra${width}`;
    await logout();
    await openAuth('register');
    await fillAuth(second, true);
    await page.waitForURL('**/perfil?mode=create');
    await logout();
    await openAuth('login');
    await fillAuth(nickname, false);
    await page.waitForURL(url => url.pathname === '/perfil');
    assert.match(await page.locator('.user-menu-trigger').innerText(), new RegExp(nickname));
    const accountNames = await page.evaluate(() => JSON.parse(localStorage.getItem('amandoka-magicka.local-account') || '{}').payload?.accounts?.map(account => account.nickname));
    assert.deepEqual(accountNames, [nickname, second]);
    console.log(`ACCOUNT_SWITCH width=${width} accounts=${accountNames.join(',')}`);

    await logout();
    const savedStore = await page.evaluate(() => localStorage.getItem('amandoka-magicka.local-account'));
    for (const [label, raw, message] of [
      ['malformed', '{broken', /inválidos ou corrompidos/i],
      ['future', JSON.stringify({ schemaVersion: 99, payload: { accounts: [] } }), /versão incompatível/i],
    ]) {
      await page.evaluate(value => localStorage.setItem('amandoka-magicka.local-account', value), raw);
      await page.reload();
      await openAuth('register');
      await fillAuth(`Recupera${width}`, true);
      await page.waitForSelector('[role="alert"]');
      assert.match(await page.locator('[role="alert"]').innerText(), message);
      assert.equal(await page.evaluate(() => localStorage.getItem('amandoka-magicka.local-account')), raw, `${label}: os dados inválidos devem ser preservados`);
      console.log(`ACCOUNT_CORRUPTION_RECOVERY width=${width} type=${label} preserved=true`);
      await page.evaluate(value => localStorage.setItem('amandoka-magicka.local-account', value), savedStore);
      await page.reload();
    }

    await openAuth('login');
    await fillAuth(nickname, false);
    await page.waitForURL(url => url.pathname === '/perfil');
    assert.match(await page.locator('.user-menu-trigger').innerText(), new RegExp(nickname));
    await logout();

    await openAuth('register');
    await page.evaluate(() => { window.__accountStorageFault = { key: 'amandoka-magicka.local-account', operation: 'get' }; });
    await fillAuth(`Indisp${width}`, true);
    await page.waitForSelector('[role="alert"]');
    assert.match(await page.locator('[role="alert"]').innerText(), /armazenamento local de contas .* indispon/i);
    await page.evaluate(() => { window.__accountStorageFault = { key: null, operation: null }; });
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('amandoka-magicka.local-account') || '{}').payload?.accounts?.length), 2);
    assert.deepEqual(pageErrors, [], `Erros de JavaScript durante conta local: ${pageErrors.join('; ')}`);
    console.log(`ACCOUNT_STORAGE_UNAVAILABLE width=${width} recoverable=true`);
  } finally {
    await context.close();
    await browser.close();
  }
}

async function reviewAppearanceThroughUi(page, width) {
  const base = page.locator('#body-base');
  const initialBody = await base.inputValue();
  const captures = [];
  const faceCaptures = [];
  const expectedBases = ['miniature.body.humanoid-masculine', 'miniature.body.humanoid-feminine', 'miniature.body.humanoid-androgynous'];
  const availableBases = await base.locator('option').evaluateAll(options => options.map(option => option.value));
  for (const id of expectedBases) assert.ok(availableBases.includes(id), `A base corporal ${id} deve estar disponível na interface.`);
  for (const id of expectedBases) {
    await base.selectOption(id);
    await page.waitForTimeout(180);
    const preview = page.locator('.preview-column');
    const image = await preview.screenshot();
    captures.push({ id, image: image.toString('base64') });
    await page.getByRole('button', { name: 'Retrato', exact: true }).click();
    faceCaptures.push({ id, image: (await preview.screenshot()).toString('base64') });
    await page.getByRole('button', { name: 'Corpo inteiro', exact: true }).click();
    console.log(`F05J_BODY_BASE width=${width} id=${id} layers=${await page.locator('app-miniature-composition').count()}`);
  }
  const board = await page.context().newPage();
  await board.setContent(`<html><head><style>body{margin:0;padding:24px;background:#171220;color:#f4e9d5;font:16px Segoe UI,sans-serif}main{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}figure{margin:0;border:1px solid #705c81;border-radius:12px;padding:12px;background:#241c30}figcaption{text-align:center;margin-bottom:10px;font-weight:700}img{display:block;width:100%;height:auto;border-radius:8px}</style></head><body><h1>Prancha comparativa — bases corporais registradas</h1><main>${captures.map(({id,image})=>`<figure><figcaption>${id.replace('miniature.body.humanoid-','')}</figcaption><img src="data:image/png;base64,${image}"></figure>`).join('')}</main></body></html>`);
  await board.screenshot({ path: artifactPath(`f05j-body-comparison-${width}.png`), fullPage: true });
  await board.setContent(`<html><head><style>body{margin:0;padding:24px;background:#171220;color:#f4e9d5;font:16px Segoe UI,sans-serif}main{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}figure{margin:0;border:1px solid #705c81;border-radius:12px;padding:12px;background:#241c30}figcaption{text-align:center;margin-bottom:10px;font-weight:700}img{display:block;width:100%;height:auto;border-radius:8px}</style></head><body><h1>Prancha de revisão — retratos por base corporal</h1><main>${faceCaptures.map(({id,image})=>`<figure><figcaption>${id.replace('miniature.body.humanoid-','')}</figcaption><img src="data:image/png;base64,${image}"></figure>`).join('')}</main></body></html>`);
  await board.screenshot({ path: artifactPath(`f05j-face-comparison-${width}.png`), fullPage: true });
  await board.close();

  await base.selectOption(initialBody);
  const skin = page.getByRole('button', { name: 'Pele', exact: true });
  await skin.click();
  const skinInput = page.locator('.custom-color-control input[type="color"]');
  assert.equal(await skinInput.count(), 1, 'A cor personalizada da pele deve ser editável.');
  const initialColor = await skinInput.inputValue();
  await skinInput.fill(initialColor === '#d77854' ? '#72513f' : '#d77854');
  assert.notEqual(await skinInput.inputValue(), initialColor);
  await page.screenshot({ path: artifactPath(`f05j-skin-tone-${width}.png`), fullPage: true });
  await skinInput.fill(initialColor);

  for (const [label, selector] of [['Olhos','.category-tab'], ['Sobrancelhas','.category-tab'], ['Nariz','.category-tab'], ['Boca','.category-tab'], ['Cabelo','.category-tab']]) {
    await page.locator(selector).filter({ hasText: label }).click();
    const enabled = page.locator('.component-option:not([disabled])');
    const count = await enabled.count();
    if (count) await enabled.first().click();
    console.log(`F05J_LAYER width=${width} category=${label} selectable=${count}`);
    await page.screenshot({ path: artifactPath(`f05j-layer-${label.toLocaleLowerCase('pt-BR')}-${width}.png`), fullPage: true });
  }
  await page.getByRole('button', { name: 'Corpo', exact: true }).click();

  console.log(`F05J_APPEARANCE_EXPORT_START width=${width}`);
  const [appearanceDownload] = await Promise.all([
    page.waitForEvent('download', { timeout: 12000 }),
    page.getByRole('button', { name: 'Exportar', exact: true }).click({ timeout: 7000, force: true }),
  ]);
  const appearanceJson = await fs.promises.readFile(await appearanceDownload.path());
  const payload = JSON.parse(appearanceJson.toString('utf8'));
  assert.equal(payload.formatVersion, 1);
  await page.locator('.import-button input[type="file"]').setInputFiles({ name: 'appearance-roundtrip.json', mimeType: 'application/json', buffer: appearanceJson });
  await page.waitForTimeout(250);
  assert.equal(await page.locator('.editor-error').count(), 0, 'Importar o JSON exportado não deve gerar erro.');
  await page.screenshot({ path: artifactPath(`f05j-import-roundtrip-${width}.png`), fullPage: true });
}

if (process.argv[2] === '--matrix') {
  runViewportMatrix().catch(error => { console.error(error); process.exitCode = 1; });
} else if (process.argv[2] === '--combat-matrix') {
  runCombatMatrix().catch(error => { console.error(error); process.exitCode = 1; });
} else if (process.argv[2] === '--edit-matrix') {
  runEditMatrix().catch(error => { console.error(error); process.exitCode = 1; });
} else if (process.argv[2] === '--account-matrix') {
  runAccountMatrix().catch(error => { console.error(error); process.exitCode = 1; });
} else if (process.argv[2] === 'account-flow') {
  runAccountFlow().catch(error => { console.error(error); process.exitCode = 1; });
} else {
const classes = {
  barbarian: ['classes.barbarian', 'Bárbaro'], bard: ['classes.bard', 'Bardo'],
  cleric: ['classes.cleric', 'Clérigo'], druid: ['classes.druid', 'Druida'],
  fighter: ['classes.fighter', 'Guerreiro'], monk: ['classes.monk', 'Monge'],
  paladin: ['classes.paladin', 'Paladino'], ranger: ['classes.ranger', 'Patrulheiro'],
  rogue: ['classes.rogue', 'Ladino'], f05j: ['classes.rogue', 'Ladino'], journey: ['classes.fighter', 'Guerreiro'], sorcerer: ['classes.sorcerer', 'Feiticeiro'],
  'combat-wizard': ['classes.wizard', 'Mago'], 'combat-cleric': ['classes.cleric', 'Clérigo'],
  'combat-ranger': ['classes.ranger', 'Patrulheiro'], 'combat-fighter': ['classes.fighter', 'Guerreiro'],
  warlock: ['classes.warlock', 'Bruxo'], wizard: ['classes.wizard', 'Mago']
};
const key = process.argv[2];
const [classId, classLabel] = classes[key] ?? [];
if (!classId) throw new Error(`Classe não mapeada: ${key}`);
const targetWidth = Number(process.argv[3] || 1440);
assert.ok(widths.includes(targetWidth), `Largura não parametrizada: ${targetWidth}`);

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: targetWidth, height: 900 } });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const nativeRandom = Math.random.bind(Math);
    const combatRolls = [0.8, 0.2, 0.8, 0.1, 0.1, 0.5, 0.1, 0.9, 0.9, 0.9];
    let combatRollIndex = 0;
    let deterministicCombat = false;
    let fixedCombatRoll;
    let deterministicExploration = false;
    window.__enableDeterministicCombat = () => { deterministicCombat = true; deterministicExploration = false; combatRollIndex = 0; };
    window.__forceCombatRoll = value => { fixedCombatRoll = value; deterministicCombat = true; deterministicExploration = false; };
    window.__enableDeterministicExploration = () => { deterministicExploration = true; };
    Math.random = () => deterministicCombat ? fixedCombatRoll ?? combatRolls[combatRollIndex++ % combatRolls.length]
      : deterministicExploration ? 0.999 : nativeRandom();
  });
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  const click = locator => locator.click({ timeout: 7000 });
  const verifyViewport = async stage => {
    const result = await page.evaluate(() => ({ width: innerWidth, documentWidth: document.documentElement.scrollWidth, bodyWidth: document.body.scrollWidth }));
    console.log(`VIEWPORT_${stage.toUpperCase()}`, JSON.stringify(result));
    assert.equal(result.width, targetWidth, `${stage}: viewport inesperado`);
    assert.equal(result.documentWidth, targetWidth, `${stage}: overflow no documento em ${targetWidth}px`);
    assert.equal(result.bodyWidth, targetWidth, `${stage}: overflow no body em ${targetWidth}px`);
    return result;
  };
  const auditAccessibility = async stage => {
    await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
    const violations = await page.evaluate(async () => {
      const result = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
      return result.violations.map(({ id, impact, help, nodes }) => ({
        id, impact, help, nodes: nodes.map(node => ({ target: node.target, summary: node.failureSummary, html: node.html })),
      }));
    });
    console.log(`AXE_${stage.toUpperCase()}`, JSON.stringify(violations));
    assert.deepEqual(violations, [], `Falhas WCAG em ${stage} (${targetWidth}px)`);
  };
  let keyboardAdvanceUsed = false;
  const advance = async () => {
    const current = Number((await page.locator('.progress-summary strong').innerText()).match(/Etapa (\d+)/)?.[1] ?? 0);
    const button = page.locator('button.primary-action:has-text("Avançar")');
    if (!keyboardAdvanceUsed) {
      await button.focus();
      await page.keyboard.press('Enter');
      keyboardAdvanceUsed = true;
    } else {
      await click(button);
    }
    await page.waitForFunction(step => document.querySelector('.progress-summary strong')?.textContent?.includes('Etapa ' + step + ' de'), current + 1, { timeout: 8000 });
    await verifyViewport(`wizard-step-${current + 1}`);
  };
  const chooseFromBudget = async (preferredNames = []) => {
    const text = await page.locator('.budget-pill').innerText();
    const limit = Number(text.match(/\/\s*(\d+)/)?.[1] ?? 0);
    const selected = Number(text.match(/:\s*(\d+)/)?.[1] ?? 0);
    for (let i = selected; i < limit; i++) {
      console.log('spell choice click', i + 1, 'of', limit, text);
      const available = page.locator('button.spell-card:not([disabled]):not(.selected)');
      if (!await available.count()) throw new Error(`Só há ${i - selected} escolhas elegíveis; orçamento indica ${limit - selected}. ${text}`);
      const preferred = preferredNames[i - selected];
      const preferredCard = preferred ? available.filter({ hasText: preferred }) : null;
      if (preferred && (!preferredCard || !await preferredCard.count())) throw new Error(`Magia obrigatória ${preferred} não está disponível na seleção real.`);
      await click(preferredCard && await preferredCard.count() ? preferredCard.first() : available.first());
      await page.waitForFunction(previous => { const current = document.querySelector('.budget-pill')?.textContent ?? ''; return Number(current.match(/:\s*(\d+)/)?.[1] ?? 0) > previous; }, selected + i, { timeout: 6000 });
    }
    console.log('spell choices', text, '=>', await page.locator('.budget-pill').innerText());
  };
  const name = `F00 ${classLabel} ${targetWidth}`;
  const account = `F00${key.replace(/[^a-z0-9]/gi, '')}${targetWidth}`;
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(baseUrl);
    assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true, 'Browser deve simular movimento reduzido.');
    await auditAccessibility('home');
    await click(page.locator('.guest-actions button').nth(1));
    await auditAccessibility('account-form');
    await page.locator('#account-nickname').fill(account);
    await page.locator('#account-password').fill('Amandoka!2026');
    await page.locator('#account-confirm').fill('Amandoka!2026');
    await click(page.locator('.auth-submit'));
    await page.waitForURL('**/perfil?mode=create');
    await click(page.getByRole('button', { name: 'Continuar para a identidade' }));
    await click(page.locator('.identity-choice').first());
    await click(page.getByRole('button', { name: 'Áries', exact: true }));
    await click(page.getByRole('button', { name: 'Aplicar', exact: true }));
    await click(page.getByRole('button', { name: 'Continuar para concluir' }));
    await click(page.getByRole('button', { name: 'Finalizar perfil' }));
    await click(page.locator('#user-menu-trigger'));
    await click(page.locator('.user-menu-panel a:has-text("Criar personagem")'));
    await click(page.getByRole('button', { name: 'Iniciar novo rascunho' }));
    await verifyViewport('creator');
    await auditAccessibility('creator');
    if (key === 'rogue') {
      await page.screenshot({ path: artifactPath(`f00-e2e-creator-${targetWidth}.png`), fullPage: true });
    }
    await page.locator('input[name="name"]').fill(name);
    await page.locator('input[name="age"]').fill('28');
    await page.locator('input[name="height"]').fill('168');
    await page.locator('input[name="weight"]').fill('65');
    await page.locator('label').filter({ hasText: 'Aparência' }).locator('textarea').fill('Veste roupas de viagem marcadas por pó de estrada.');
    await page.locator('label').filter({ hasText: 'Alinhamento' }).locator('select').selectOption({ label: 'Neutro e bom' });
    for (const [label, value] of [['Personalidade','Observadora e paciente.'],['Ideais','Proteger quem precisa.'],['Vínculos','Procura respostas sobre os ecos antigos.'],['Defeitos','Desconfia de autoridades.'],['História pessoal','Cresceu entre estudiosos e viajantes.'],['Objetivos','Compreender os fenômenos arcanos.'],['Motivações','Impedir que o mistério alcance outras aldeias.']]) {
      await page.locator('label').filter({ hasText: label }).locator('textarea').fill(value);
    }
    await page.locator('input[name="name"]').focus();
    await page.keyboard.press('Tab');
    const tabTarget = await page.evaluate(() => ({ name: document.activeElement?.getAttribute('name'), tag: document.activeElement?.tagName, id: document.activeElement?.id, html: document.activeElement?.outerHTML?.slice(0, 300), inputs: [...document.querySelectorAll('input')].map(element => ({ name: element.name, id: element.id, hidden: !element.getClientRects().length })) }));
    console.log('KEYBOARD_NAME_TO_NEXT', JSON.stringify(tabTarget));
    assert.equal(tabTarget.name, 'nickname', 'Tab deve avançar do nome para nickname em ordem lógica.');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('name')), 'age', 'A ordem de tabulação deve continuar de nickname para idade.');
    await advance();
    const speciesChoice = page.locator('.choice-grid').nth(0).locator('.choice-card').filter({ hasText: 'Humano' });
    await speciesChoice.focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('.choice-grid .choice-card.selected')?.textContent?.includes('Humano'), null, { timeout: 2500 });
    assert.equal(await speciesChoice.evaluate(element => element.classList.contains('selected')), true, 'Enter deve selecionar a espécie focada.');
    await click(page.locator('.choice-grid').nth(1).locator('.choice-card').filter({ hasText: classLabel }).last());
    await advance();
    await click(page.locator('.choice-card').filter({ hasText: 'Acólito' }));
    for (const language of ['Dracônico', 'Anão']) {
      const option = page.locator('.language-choice').filter({ hasText: language });
      if (await option.count()) await click(option);
    }
    await advance();
    await page.locator('select').first().selectOption('standard-array');
    for (const [ability, score] of [['Força','13'],['Destreza','15'],['Constituição','14'],['Inteligência','10'],['Sabedoria','12'],['Carisma','8']]) {
      await page.locator('label').filter({ hasText: ability }).locator('select').first().selectOption(score);
    }
    await page.locator('label').filter({ hasText: 'Aumentar em +2' }).locator('select').selectOption({ label: 'Sabedoria' });
    await page.locator('label').filter({ hasText: 'Aumentar em +1' }).locator('select').selectOption({ label: 'Inteligência' });
    await advance();
    for (const section of await page.locator('.choice-block').all()) {
      const text = await section.innerText();
      const count = Number(text.match(/Escolha\s+(\d+)/)?.[1] ?? 0);
      for (let i = 0; i < count; i++) {
        const option = section.locator('.skill-choice-card:not(.selected)').first();
        if (await option.count()) await click(option);
        await page.waitForTimeout(220);
      }
      const selects = section.locator('select');
      const chosen = new Set();
      for (let i = 0; i < await selects.count(); i++) {
        const values = await selects.nth(i).locator('option').evaluateAll(options => options.map(option => option.value).filter(Boolean));
        const value = values.find(option => !chosen.has(option));
        if (value) { chosen.add(value); await selects.nth(i).selectOption(value); await page.waitForTimeout(180); }
      }
    }
    console.log('proficiency sections', JSON.stringify(await page.locator('.choice-block').evaluateAll(sections => sections.map(section => ({ text: section.querySelector('h3')?.innerText, selects: [...section.querySelectorAll('select')].map(select => ({ value: select.value, options: [...select.options].slice(0, 3).map(option => [option.text, option.value]) })), selected: section.querySelectorAll('.skill-choice-card.selected').length })))));
    console.log('skill pending before advance', (await page.locator('body').innerText()).includes('Escolhas obrigatórias pendentes'));
    await advance();
    const equipment = page.locator('select');
    for (let i = 0; i < await equipment.count(); i++) {
      const select = equipment.nth(i);
      const values = await select.locator('option').evaluateAll(options => options.map(option => option.value).filter(Boolean));
      if (values.length) await select.selectOption(values[0]);
    }
    console.log('equipment selections', JSON.stringify(await page.locator('label').filter({ hasText: /Pacote|Escolha de classe|Escolha do antecedente/ }).evaluateAll(labels => labels.map(label => ({ label: label.innerText.split('\n')[0], select: label.querySelector('select')?.value })))));
    console.log('equipment apply disabled', await page.getByRole('button', { name: 'Aplicar pacotes', exact: true }).isDisabled());
    const applyPackages = page.getByRole('button', { name: 'Aplicar pacotes', exact: true });
    if (await applyPackages.count()) await click(applyPackages);
    await page.waitForTimeout(350);
    console.log('equipment after apply', (await page.locator('body').innerText()).slice(-900));
    await advance();
    const source = page.locator('label').filter({ hasText: 'Fonte' }).locator('select');
    const sources = await source.locator('option').evaluateAll(options => options.map(option => option.value).filter(Boolean));
    console.log('available spell sources', sources);
    const classSource = `class:${classId}`;
    if (sources.includes(classSource)) {
      await source.selectOption(classSource);
      for (const type of (classId === 'classes.wizard' ? ['cantrip', 'prepared', 'spellbook'] : ['cantrip', 'prepared'])) {
        await page.locator('label').filter({ hasText: 'Tipo' }).locator('select').selectOption(type);
        const spellPreferences = key === 'combat-wizard' ? { cantrip: ['Raio de Fogo'] }
          : key === 'combat-cleric' ? { cantrip: ['Chama Sagrada'], prepared: ['Curar Ferimentos', 'Palavra Curativa'] } : {};
        if (type === 'spellbook') {
          await page.waitForTimeout(250);
          for (let i = 0; i < 6; i++) {
            const available = page.locator('button.spell-card:not([disabled]):not(.selected)');
            if (!await available.count()) throw new Error(`Grimório: somente ${i}/6 escolhas elegíveis.`);
            const before = Number((await page.locator('.budget-pill').innerText()).match(/:\s*(\d+)/)?.[1] ?? 0);
            await click(available.first());
            await page.waitForFunction(previous => { const current = document.querySelector('.budget-pill')?.textContent ?? ''; return Number(current.match(/:\s*(\d+)/)?.[1] ?? 0) > previous; }, before, { timeout: 6000 });
          }
        } else {
          const budget = await page.locator('.budget-pill').innerText();
          if (/\/\s*\d+/.test(budget)) await chooseFromBudget(spellPreferences[type] ?? []);
        }
      }
    }
    for (const featSource of sources.filter(value => value.startsWith('feat:magic-initiate:'))) {
      await source.selectOption(featSource);
      await page.locator('label').filter({ hasText: 'Tipo' }).locator('select').selectOption('cantrip');
      await chooseFromBudget();
      await page.locator('label').filter({ hasText: 'Tipo' }).locator('select').selectOption('prepared');
      await page.locator('label').filter({ hasText: 'Círculo' }).locator('select').selectOption('1');
      await chooseFromBudget();
    }
    const incomplete = await page.locator('body').innerText();
    console.log('spell review pending?', /Escolhas obrigatórias pendentes/.test(incomplete), incomplete.slice(-500));
    await page.screenshot({ path: artifactPath(`f00-e2e-spells-${targetWidth}.png`), fullPage: true });
    await advance();
    if (key === 'rogue') {
      await page.waitForSelector('.appearance-editor', { timeout: 15000 });
      await verifyViewport('appearance-editor');
      await auditAccessibility('appearance-editor');
      await page.screenshot({ path: artifactPath(`f00-e2e-editor-${targetWidth}.png`), fullPage: true });
      let foundCategory = false;
      for (let i = 0; i < 80; i++) { await page.keyboard.press('Tab'); if (await page.locator('.category-tab:focus-visible').count()) { foundCategory = true; break; } }
      if (!foundCategory) throw new Error('Teclado n?o alcan?ou as categorias do editor.');
      const focus = await page.locator('.category-tab:focus-visible').evaluate(el => ({ text: el.innerText, outline: getComputedStyle(el).outlineStyle, outlineWidth: getComputedStyle(el).outlineWidth }));
      console.log('KEYBOARD_FOCUS', JSON.stringify(focus));
      await page.keyboard.press('Enter');
      const unnamed = await page.locator('.appearance-editor button:visible').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label') || button.title || button.innerText.trim()).filter(label => !label));
      if (unnamed.length) throw new Error('Controles sem nome acess?vel: ' + JSON.stringify(unnamed));
      console.log('ACCESSIBLE_BUTTON_NAMES', 'all visible editor buttons named');
    }
    await click(page.getByRole('button', { name: 'Próximo →' }));
    await page.waitForTimeout(300);
    const complete = page.getByRole('button', { name: 'Concluir personagem', exact: true });
    if (await complete.isDisabled()) {
      const summary = page.locator('.warning-summary summary');
      if (await summary.count()) await click(summary);
      throw new Error(`Conclusão bloqueada: ${(await page.locator('.warning-summary').innerText().catch(() => 'sem resumo')).slice(0, 1000)}`);
    }
    await auditAccessibility('character-review');
    await page.screenshot({ path: artifactPath(`f00-e2e-review-${targetWidth}.png`), fullPage: true });
    await click(complete);
    await page.waitForFunction(() => location.pathname === '/personagens', { timeout: 8000 }).catch(async () => { throw new Error('A cria??o n?o retornou ? biblioteca. URL=' + page.url() + ' BODY=' + (await page.locator('body').innerText()).slice(-900)); });
    console.log('CREATION_LIBRARY', (await page.locator('body').innerText()).slice(-1000));
    await page.waitForFunction(expectedName => document.body.innerText.includes(expectedName), name, { timeout: 8000 });
    const runEditRoundTrip = key === 'rogue' || process.env.F04_EDIT_ALL === 'true';
    if (runEditRoundTrip) {
      await verifyViewport('character-library');
      await auditAccessibility('character-library');
      const exportSnapshot = async () => {
        const [download] = await Promise.all([
          page.waitForEvent('download'),
          click(page.getByRole('button', { name: 'Exportar JSON', exact: true })),
        ]);
        const exported = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
        assert.equal(exported.format, 'amandoka-magicka.character');
        return exported.character;
      };
      const beforeEdit = await exportSnapshot();
      assert.equal(beforeEdit.classProgression.length, 1, 'A ficha deve manter uma única classe durante a edição.');
      assert.equal(beforeEdit.classProgression[0].classId, classId, 'A classe original deve ser persistida antes da edição.');
      const editButton = page.getByRole('button', { name: 'Editar personagem', exact: true });
      await editButton.focus();
      await page.keyboard.press('Enter');
      await page.waitForSelector('input[name="name"]', { timeout: 8000 });
      await page.locator('input[name="name"]').fill(`${name} Revisado`);
      const saveButton = page.getByRole('button', { name: 'Salvar personagem', exact: true });
      await saveButton.focus();
      await page.keyboard.press('Enter');
      await page.waitForURL('**/personagens');
      await page.waitForFunction(expectedName => document.body.innerText.includes(expectedName), `${name} Revisado`, { timeout: 8000 });
      await click(page.getByRole('button', { name: 'Editar personagem', exact: true }));
      await page.waitForSelector('input[name="name"]', { timeout: 8000 });
      await page.waitForFunction(expectedName => document.querySelector('input[name="name"]')?.value === expectedName, `${name} Revisado`, { timeout: 8000 });
      await page.reload();
      await page.waitForSelector('input[name="name"]', { timeout: 8000 });
      await page.waitForFunction(expectedName => document.querySelector('input[name="name"]')?.value === expectedName, `${name} Revisado`, { timeout: 8000 });
      await page.goto(`${baseUrl}/personagens`);
      await page.waitForFunction(expectedName => document.body.innerText.includes(expectedName), `${name} Revisado`, { timeout: 8000 });
      await verifyViewport('library-reopened');
      const afterEdit = await exportSnapshot();
      assert.equal(afterEdit.name, `${name} Revisado`, 'O nome editado deve sobreviver ao reload.');
      assert.deepEqual(afterEdit.classProgression, beforeEdit.classProgression, 'Classe, níveis e escolhas de progressão devem ser preservados.');
      const omitEditFields = character => Object.fromEntries(Object.entries(character).filter(([field]) => !['name', 'updatedAt'].includes(field)));
      assert.deepEqual(omitEditFields(afterEdit), omitEditFields(beforeEdit),
        'Perícias, magias, equipamentos, características, recursos, itens, miniatura e progresso devem permanecer idênticos.');
      console.log(`EDIT_SAVE_REOPEN_PASS class=${classId} id=${afterEdit.id} resources=${afterEdit.resources.length} items=${afterEdit.inventory.length} spells=${afterEdit.spellSelections?.length ?? 0}`);
    }
    if (key === 'rogue' && process.env.F04_EDIT_ALL !== 'true') {
      await click(page.getByRole('button', { name: 'Personalizar miniatura', exact: true }));
      await page.waitForSelector('.appearance-editor', { timeout: 8000 });
      await verifyViewport('appearance-editor-reopened');
      await auditAccessibility('appearance-editor-reopened');
      let foundCategory = false;
      for (let i = 0; i < 80; i++) {
        await page.keyboard.press('Tab');
        if (await page.locator('.category-tab:focus-visible').count()) { foundCategory = true; break; }
      }
      if (!foundCategory) throw new Error('Teclado n?o alcan?ou as categorias do editor.');
      const focus = await page.locator('.category-tab:focus-visible').evaluate(el => ({ text: el.innerText, outline: getComputedStyle(el).outlineStyle, outlineWidth: getComputedStyle(el).outlineWidth, rect: el.getBoundingClientRect().toJSON() }));
      console.log('KEYBOARD_FOCUS', JSON.stringify(focus));
      await page.keyboard.press('Enter');
      const namedButtons = await page.locator('.appearance-editor button:visible').evaluateAll(buttons => buttons.map(button => ({ label: button.getAttribute('aria-label') || button.title || button.innerText.trim(), disabled: button.disabled })).filter(button => !button.label));
      if (namedButtons.length) throw new Error('Controles sem nome acess?vel: ' + JSON.stringify(namedButtons));
      console.log('ACCESSIBLE_BUTTON_NAMES', 'all visible editor buttons named');
      await page.goto(`${baseUrl}/personagens`);
      await page.waitForFunction(expectedName => document.body.innerText.includes(expectedName), `${name} Revisado`, { timeout: 8000 });
      const startAdventure = page.getByRole('link', { name: 'Iniciar O Eco Sem Nome' });
      await startAdventure.focus();
      await page.keyboard.press('Enter');
      await page.waitForURL('**/tabuleiro', { timeout: 12000 });
      await verifyViewport('adventure-board');
      await auditAccessibility('adventure-board');
      await page.screenshot({ path: `artifacts/f00-e2e-board-${targetWidth}.png`, fullPage: true });
      await page.locator('.movement-action').focus();
      await page.keyboard.press('Enter');
      await page.waitForSelector('.show-destinations', { timeout: 8000 });
      await page.locator('.show-destinations').focus();
      await page.keyboard.press('Enter');
      const guideApproach = page.locator('.destination-choice').filter({ hasText: 'Célula 6,5, 4,5' }).first();
      await guideApproach.focus();
      await page.keyboard.press('Enter');
      const confirmMovement = page.getByRole('button', { name: 'Confirmar movimento', exact: true });
      await page.waitForFunction(() => {
        const button = [...document.querySelectorAll('.movement-preview button')].find(item => item.textContent?.includes('Confirmar movimento'));
        return !!button && !button.disabled;
      }, null, { timeout: 5000 });
      await confirmMovement.focus();
      console.log('KEYBOARD_CONFIRM_BEFORE', JSON.stringify(await page.evaluate(() => ({ focused: document.activeElement?.textContent?.trim(), disabled: document.activeElement?.disabled, status: document.querySelector('.board-status')?.textContent?.trim() }))));
      await page.keyboard.press('Enter');
      let keyboardMovementConfirmed = false;
      try {
        await page.waitForFunction(() => document.querySelector('.board-status')?.textContent?.includes('Movimento confirmado'), null, { timeout: 4000 });
        keyboardMovementConfirmed = true;
      } catch {
        console.log('KEYBOARD_CONFIRM_AFTER', JSON.stringify(await page.evaluate(() => ({ focused: document.activeElement?.textContent?.trim(), disabled: document.activeElement?.disabled, status: document.querySelector('.board-status')?.textContent?.trim(), preview: !!document.querySelector('.movement-preview') }))));
      }
      assert.equal(keyboardMovementConfirmed, true, 'Enter deve confirmar o movimento e atualizar o estado acessível.');
      await page.waitForFunction(() => document.querySelectorAll('.dialogue-action:not([disabled])').length > 0, null, { timeout: 10000 }).catch(async error => {
        console.log('DIALOGUE_AFTER_MOVE', JSON.stringify(await page.locator('.dialogue-action').evaluateAll(buttons => buttons.map(button => ({ text: button.innerText, disabled: button.disabled })))));
        console.log('BOARD_AFTER_MOVE', (await page.locator('body').innerText()).slice(-1800));
        await page.screenshot({ path: `artifacts/f00-e2e-movement-stalled-${targetWidth}.png`, fullPage: true });
        throw error;
      });
      const talk = page.locator('.dialogue-action:not([disabled])').first();
      await talk.focus();
      await page.keyboard.press('Enter');
      await page.waitForSelector('.dialogue-choice', { timeout: 8000 });
      await auditAccessibility('dialogue');
      const firstQuestion = page.locator('.dialogue-choice').filter({ hasText: 'Perguntar sobre as vozes sob a pedra' }).first();
      await firstQuestion.focus();
      await page.keyboard.press('Enter');
      const secondQuestion = page.locator('.dialogue-choice').filter({ hasText: 'Perguntar por que não se deve responder' }).first();
      await secondQuestion.waitFor({ state: 'visible', timeout: 8000 });
      await secondQuestion.focus();
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.querySelectorAll('.clue-list li').length > 0, null, { timeout: 8000 });
      await auditAccessibility('dialogue-clue');
      await verifyViewport('dialogue-clue');
      await page.screenshot({ path: `artifacts/f00-e2e-dialogue-${targetWidth}.png`, fullPage: true });
    }
    if (key === 'f05j') {
      const savedCard = page.locator('.character-card').first();
      await savedCard.waitFor({ state: 'visible', timeout: 12000 });
      await click(page.getByRole('button', { name: 'Personalizar miniatura', exact: true }));
      await page.waitForSelector('.appearance-editor', { timeout: 8000 });
      await verifyViewport('f05j-editor');
      await auditAccessibility('f05j-editor');
      await reviewAppearanceThroughUi(page, targetWidth);
      await page.screenshot({ path: artifactPath(`f05j-editor-${targetWidth}.png`), fullPage: true });
      await click(page.getByRole('button', { name: 'Voltar', exact: true }));
      await page.locator('.appearance-editor').waitFor({ state: 'detached', timeout: 8000 });
      for (const [buttonName, output] of [['PNG sem moldura', 'f05j-miniature-no-frame'], ['PNG com moldura', 'f05j-miniature-framed']]) {
        const [miniatureDownload] = await Promise.all([
          page.waitForEvent('download', { timeout: 15000 }),
          savedCard.getByRole('button', { name: buttonName, exact: true }).click({ timeout: 7000, force: true }),
        ]);
        const miniatureBytes = await fs.promises.readFile(await miniatureDownload.path());
        assert.deepEqual([...miniatureBytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], `${buttonName} deve produzir PNG íntegro.`);
        await miniatureDownload.saveAs(artifactPath(`${output}-${targetWidth}.png`));
      }
      console.log(`F05J_UI_REVIEW_PASS width=${targetWidth} importExportAppearance=true miniaturePngs=2`);
      return;
    }
    if (key === 'journey') {
      const pressEnter = async locator => { await locator.focus(); await page.keyboard.press('Enter'); };
      const assertNextTabStop = async locator => {
        await locator.focus();
        const expected = await page.evaluate(() => {
          const stops = [...document.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]')]
            .filter(element => element.getClientRects().length && getComputedStyle(element).visibility !== 'hidden');
          const activeIndex = stops.indexOf(document.activeElement);
          const next = stops[activeIndex + 1] ?? stops[0];
          window.__f00NextTabStop = next;
          return { index: activeIndex, name: next?.getAttribute('aria-label') || next?.textContent?.trim() || next?.getAttribute('title') || '' };
        });
        await page.keyboard.press('Tab');
        const focus = await page.evaluate(() => ({
          followsOrder: document.activeElement === window.__f00NextTabStop,
          name: document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent?.trim() || document.activeElement?.getAttribute('title') || '',
          outlineStyle: getComputedStyle(document.activeElement).outlineStyle,
          outlineWidth: getComputedStyle(document.activeElement).outlineWidth,
        }));
        assert.ok(expected.index >= 0 && expected.name, 'A ordem de Tab deve avançar para um controle nomeado.');
        assert.equal(focus.followsOrder, true, 'Tab deve seguir a ordem natural dos controles.');
        assert.ok(focus.outlineStyle !== 'none' || parseFloat(focus.outlineWidth) > 0, 'O foco de teclado precisa permanecer visível.');
        await page.keyboard.press('Shift+Tab');
      };
      const pressSpace = async locator => { await locator.focus(); await page.keyboard.press('Space'); };
      const assertNoOverflow = async stage => {
        await verifyViewport(stage);
        await auditAccessibility(stage);
      };
      const objectRow = name => page.locator('.object-section .interactive-object').filter({ hasText: name }).first();
      const objectAction = (_objectName, label) => page.locator('.object-section .object-action').filter({ hasText: label }).first();
      const performObjectAction = async (objectName, label, state) => {
        const button = objectAction(objectName, label);
        await button.waitFor({ state: 'visible', timeout: 8000 });
        assert.equal(await button.isEnabled(), true, `${label} deve estar habilitada por alcance, linha de visao e pre-condicoes.`);
        await pressEnter(button);
        await page.waitForFunction(({ expectedName, expectedState }) => {
          const row = [...document.querySelectorAll('.object-section .interactive-object')]
            .find(item => item.textContent?.includes(expectedName));
          return !!row && [...row.querySelectorAll('.object-state')].some(item => item.textContent?.trim() === expectedState);
        }, { expectedName: objectName, expectedState: state }, { timeout: 8000 }).catch(async error => {
          const row = await objectRow(objectName).innerText().catch(() => 'objeto não encontrado');
          const message = await page.locator('.board-status').innerText().catch(() => '');
          throw new Error(`${label} não chegou a ${state}; objeto=${row}; estado=${message}. ${error.message}`);
        });
        assert.equal(await objectAction(objectName, label).count(), 0, `${label} não pode permanecer disponível após seu resultado terminal.`);
      };
      const reloadAndWaitForCampaign = async stage => {
        await page.reload();
        await page.waitForSelector('.campaign-save-status', { timeout: 12000 });
        await page.waitForFunction(() => {
          const status = document.querySelector('.campaign-save-status')?.textContent ?? '';
          return status.includes('Campanha retomada') || status.includes('Salvamento automático ativo');
        }, null, { timeout: 12000 });
        await page.evaluate(() => window.__enableDeterministicExploration());
        await assertNoOverflow(stage);
      };
      const confirmMovementByKeyboard = async () => {
        const confirm = page.getByRole('button', { name: 'Confirmar movimento', exact: true });
        await page.waitForFunction(() => {
          const button = [...document.querySelectorAll('.movement-preview button')].find(item => item.textContent?.includes('Confirmar movimento'));
          return !!button && !button.disabled;
        }, null, { timeout: 5000 });
        await pressEnter(confirm);
        await page.waitForFunction(() => document.querySelector('.board-status')?.textContent?.includes('Movimento confirmado'), null, { timeout: 6000 });
        await page.waitForFunction(() => [...document.querySelectorAll('.movement-action')]
          .some(button => button.textContent?.trim().startsWith('Mover ')), null, { timeout: 6000 });
      };
      const moveTo = async (label, showAll = false) => {
        await pressEnter(page.locator('.movement-action').first());
        let destination = page.locator('.destination-choice').filter({ hasText: label }).first();
        if (!await destination.count() && await page.locator('.show-destinations').count()) {
          await pressEnter(page.locator('.show-destinations'));
          destination = page.locator('.destination-choice').filter({ hasText: label }).first();
        }
        await destination.waitFor({ state: 'visible', timeout: 6000 }).catch(async error => {
          console.log('DESTINATION_MISSING', label, JSON.stringify(await page.locator('.destination-choice').allInnerTexts()), (await page.locator('body').innerText()).slice(-1200));
          throw error;
        });
        await pressEnter(destination);
        assert.equal(await page.locator('.board-cell-control.preview-path-cell.has-obstacle').count(), 0,
          `Percurso para ${label} não pode atravessar obstáculo/parede.`);
        await confirmMovementByKeyboard();
      };
      const resumeCampaignByKeyboard = async stage => {
        await pressEnter(page.getByRole('link', { name: /Voltar à ficha/ }));
        await page.waitForURL('**/ficha', { timeout: 8000 });
        await pressEnter(page.getByRole('link', { name: /Meus personagens/ }).first());
        await page.waitForURL('**/personagens', { timeout: 8000 });
        const resume = page.getByRole('link', { name: /Retomar O Eco Sem Nome|Rever desfecho de O Eco Sem Nome/ });
        await resume.waitFor({ state: 'visible', timeout: 8000 });
        await pressEnter(resume);
        await page.waitForURL('**/tabuleiro', { timeout: 8000 });
        await page.waitForFunction(() => {
          const text = document.querySelector('.campaign-save-status')?.textContent ?? '';
          return text.includes('Campanha retomada') || text.includes('Salvamento automático ativo');
        }, null, { timeout: 12000 });
        await assertNoOverflow(stage);
      };

      const sheetLink = page.getByRole('link', { name: 'Abrir ficha de jogo', exact: true });
      await pressEnter(sheetLink);
      await page.waitForURL('**/ficha', { timeout: 8000 });
      const weaponRow = page.locator('.inventory-row:has(select option[value="mainHand"])').first();
      const weaponSlot = weaponRow.locator('select').first();
      await weaponSlot.selectOption('mainHand');
      await pressEnter(weaponRow.getByRole('button', { name: 'Equipar', exact: true }));
      await page.waitForFunction(() => document.querySelector('.sheet-message.success')?.textContent?.includes('Mão principal atualizado'), null, { timeout: 8000 });
      const armorRow = page.locator('.inventory-row:has(select option[value="armor"])').first();
      await armorRow.locator('select').first().selectOption('armor');
      await pressEnter(armorRow.getByRole('button', { name: 'Equipar', exact: true }));
      await page.waitForFunction(() => document.querySelector('.sheet-message.success')?.textContent?.includes('Armadura atualizado'), null, { timeout: 8000 });
      await pressEnter(page.getByRole('link', { name: /Meus personagens/ }).first());
      await page.waitForURL('**/personagens', { timeout: 8000 });

      const startAdventure = page.getByRole('link', { name: 'Iniciar O Eco Sem Nome' });
      await pressEnter(startAdventure);
      await page.waitForURL('**/tabuleiro', { timeout: 12000 });
      await page.waitForSelector('.campaign-save-status');
      await assertNoOverflow('campaign-start');
      await page.evaluate(() => window.__enableDeterministicExploration());
      const initialPlayerPosition = await page.locator('.entity-choice').filter({ hasText: name }).innerText();
      await pressEnter(page.locator('.movement-action').first());
      assert.equal(await page.locator('.board-cell-control[aria-label="Célula 9, 9: obstáculo"]').isDisabled(), true,
        'Parede/obstáculo não é destino de movimento.');
      assert.equal(await page.locator('.board-cell-control[aria-label="Célula 5, 3: piso"]').isDisabled(), true,
        'A ocupação do Goblin bloqueia a célula correspondente.');
      await pressEnter(page.locator('.movement-cancel'));
      assert.equal(await page.locator('.entity-choice').filter({ hasText: name }).innerText(), initialPlayerPosition,
        'Uma tentativa por célula bloqueada não altera posição.');
      const distantGateAction = page.locator('.object-section .interactive-object').filter({ hasText: 'Portão em ruínas' })
        .getByRole('button', { name: /Forçar o portão/ }).first();
      assert.equal(await distantGateAction.isDisabled(), true, 'O portão distante deve permanecer inacessível.');
      await performObjectAction('Altar lunar', 'Procurar sinais', 'Descoberto');
      await reloadAndWaitForCampaign('exploration-altar-discovered-restored');
      assert.equal(await page.locator('.object-section .interactive-object').filter({ hasText: 'Altar lunar' }).count(), 1,
        'O altar descoberto continua identificado após reload.');
      await moveTo('Célula 3,5, 3,5');
      await moveTo('Célula 3,5, 4,5');
      const xpBeforeAltar = Number((await page.locator('.progression-section').innerText()).match(/·\s*(\d+)\s*XP/)?.[1] ?? 0);
      await performObjectAction('Altar lunar', 'Investigar o altar', 'Investigado');
      await performObjectAction('Altar lunar', 'Ativar o altar', 'Ativado');
      const xpAfterAltar = Number((await page.locator('.progression-section').innerText()).match(/·\s*(\d+)\s*XP/)?.[1] ?? 0);
      assert.ok(xpAfterAltar > xpBeforeAltar, 'A ativação do altar concede sua recompensa uma vez.');
      await reloadAndWaitForCampaign('exploration-altar-activated-restored');
      assert.equal(Number((await page.locator('.progression-section').innerText()).match(/·\s*(\d+)\s*XP/)?.[1] ?? 0), xpAfterAltar,
        'Reload não reaplica XP da ativação do altar.');
      const altarClues = await page.locator('.clue-list li').allInnerTexts();
      assert.ok(altarClues.length > 0, 'Investigar um objeto deve integrar pistas ao diário.');
      assert.equal(new Set(altarClues).size, altarClues.length, 'A exploração não duplica registros de pista.');
      await page.screenshot({ path: `artifacts/f09-grove-altar-restored-${targetWidth}.png`, fullPage: true });
      await moveTo('Célula 3,5, 3,5');
      await moveTo('Célula 4,5, 3,5');
      await moveTo('Célula 5,5, 4,5');
      await moveTo('Célula 6,5, 4,5');
      const guideTalk = page.locator('.dialogue-action:not([disabled])').first();
      await guideTalk.waitFor({ state: 'visible', timeout: 8000 });
      await pressEnter(guideTalk);
      await page.waitForSelector('.dialogue-choice');
      await pressEnter(page.locator('.dialogue-choice').filter({ hasText: 'Perguntar sobre as vozes sob a pedra' }).first());
      await page.waitForSelector('.dialogue-choice');
      await pressEnter(page.locator('.dialogue-choice').filter({ hasText: 'Perguntar por que não se deve responder' }).first());
      await page.waitForFunction(() => document.querySelectorAll('.clue-list li').length > 0, null, { timeout: 8000 });
      const firstClues = await page.locator('.clue-list li').allInnerTexts();
      await assertNoOverflow('investigation-grove');
      await page.screenshot({ path: `artifacts/f00-e2e-clues-grove-${targetWidth}.png`, fullPage: true });
      await moveTo('Célula 6,5, 3,5');
      await moveTo('Célula 7,5, 3,5');
      await moveTo('Célula 8,5, 3,5');
      await performObjectAction('Portão em ruínas', 'Forçar o portão', 'Aberto');
      await reloadAndWaitForCampaign('exploration-gate-restored');
      await page.screenshot({ path: `artifacts/f09-grove-gate-restored-${targetWidth}.png`, fullPage: true });

      // Leave and resume through the real interface using keyboard-only activation.
      await resumeCampaignByKeyboard('investigation-resumed-grove');
      const resumedClues = await page.locator('.clue-list li').allInnerTexts();
      assert.ok(firstClues.every(clue => resumedClues.includes(clue)), 'Retomar deve conservar as pistas já descobertas.');
      assert.equal(new Set(resumedClues).size, resumedClues.length, 'Retomar não pode duplicar pistas.');

      const cryptScene = page.locator('.scene-option').filter({ hasText: 'Cripta Afundada' }).first();
      await pressEnter(cryptScene);
      await page.waitForFunction(() => document.querySelector('#scene-title')?.textContent?.includes('Cripta Afundada'), null, { timeout: 8000 });
      const cryptDoor = page.locator('.object-section .interactive-object').filter({ hasText: 'Porta de bronze' });
      assert.ok(await cryptDoor.count(), 'A segunda cena deve carregar seus objetos independentes.');
      assert.equal(await page.locator('.board-cell-control[aria-label="Célula 7, 6: obstáculo"]').isDisabled(), true,
        'O muro da cripta não pode ser selecionado como destino.');
      await moveTo('Célula 3,5, 2,5');
      await performObjectAction('Porta de bronze', 'Abrir a porta', 'Aberto');
      await reloadAndWaitForCampaign('exploration-crypt-door-restored');
      await page.screenshot({ path: `artifacts/f09-crypt-door-restored-${targetWidth}.png`, fullPage: true });
      // Walk through shallow water and assert its extra movement cost in the live preview.
      for (const step of ['Célula 2,5, 2,5', 'Célula 2,5, 3,5', 'Célula 2,5, 4,5',
        'Célula 2,5, 5,5', 'Célula 2,5, 6,5', 'Célula 2,5, 7,5', 'Célula 2,5, 8,5']) await moveTo(step);
      await moveTo('Célula 2,5, 9,5');
      assert.match(await page.locator('.board-status').innerText(), /custo de 10 pés/,
        'O movimento confirmado pela UI dobra o custo ao atravessar água rasa difícil.');
      await reloadAndWaitForCampaign('exploration-crypt-water-restored');
      assert.match(await page.locator('.entity-choice').filter({ hasText: name }).innerText(), /célula 2,5, 9,5/,
        'A posição alcançada no terreno difícil persiste no checkpoint.');
      await page.screenshot({ path: `artifacts/f09-crypt-water-restored-${targetWidth}.png`, fullPage: true });
      // Cross the lower corridor around the wall, wisp and sarcophagus sentinel.
      for (const step of ['Célula 2,5, 10,5', 'Célula 3,5, 10,5', 'Célula 4,5, 10,5',
        'Célula 5,5, 10,5', 'Célula 6,5, 10,5', 'Célula 7,5, 9,5']) await moveTo(step);
      await performObjectAction('Sarcófago selado', 'Abrir o sarcófago', 'Aberto');
      await reloadAndWaitForCampaign('exploration-crypt-sarcophagus-restored');
      await page.screenshot({ path: `artifacts/f09-crypt-sarcophagus-restored-${targetWidth}.png`, fullPage: true });
      assert.equal(await page.locator('.scene-option.active').innerText().then(text => text.includes('Cripta Afundada')), true,
        'Reload conserva a cena selecionada.');
      const groveScene = page.locator('.scene-option').filter({ hasText: 'Bosque do Luar' }).first();
      await pressEnter(groveScene);
      await page.waitForFunction(() => document.querySelector('#scene-title')?.textContent?.includes('Bosque do Luar'), null, { timeout: 8000 });
      assert.ok((await page.locator('.object-section').innerText()).includes('Ativado'), 'A troca de cena conserva o estado do altar.');
      assert.ok((await page.locator('.object-section').innerText()).includes('Aberto'), 'A troca de cena conserva o estado do portão.');
      await pressEnter(cryptScene);
      await page.waitForFunction(() => document.querySelector('#scene-title')?.textContent?.includes('Cripta Afundada'), null, { timeout: 8000 });
      assert.ok((await page.locator('.object-section').innerText()).includes('Aberto'), 'A cripta restaura os objetos abertos após transição.');
      for (const step of ['Célula 7,5, 8,5', 'Célula 7,5, 7,5', 'Célula 7,5, 6,5',
        'Célula 7,5, 5,5', 'Célula 7,5, 4,5']) await moveTo(step);
      const wardenTalk = page.locator('.dialogue-action:not([disabled])').first();
      await wardenTalk.waitFor({ state: 'visible', timeout: 8000 });
      await pressEnter(wardenTalk);
      await page.waitForSelector('.dialogue-choice');
      await pressEnter(page.locator('.dialogue-choice').filter({ hasText: 'Perguntar quem mantém a vigília' }).first());
      await page.waitForFunction(() => document.querySelectorAll('.clue-list li').length >= 3, null, { timeout: 8000 });

      const deductionSelects = page.locator('.deduction-grid select');
      const hypotheses = ['nameless-echo', 'reclaim-name', 'crypt-sarcophagus'];
      for (let i = 0; i < hypotheses.length; i++) {
        const select = deductionSelects.nth(i);
        await select.focus();
        for (let attempt = 0; attempt < 8 && await select.inputValue() !== hypotheses[i]; attempt++) await page.keyboard.press('ArrowDown');
        assert.equal(await select.inputValue(), hypotheses[i], 'Setas do teclado devem selecionar somente hipóteses sustentadas pelas pistas.');
      }
      await assertNoOverflow('investigation-deduction-ready');
      await page.screenshot({ path: `artifacts/f00-e2e-deduction-${targetWidth}.png`, fullPage: true });
      await pressEnter(page.getByRole('button', { name: 'Confrontar a hipótese', exact: true }));
      await page.waitForSelector('.investigation-consequence.resolved', { timeout: 8000 });
      assert.ok((await page.locator('.clue-list li').count()) >= 3, 'A dedução correta conserva as evidências.');

      // Close the remaining distance to the encounter using the same keyboard movement controls.
      await moveTo('Célula 6,5, 4,5');
      await moveTo('Célula 5,5, 4,5');
      await moveTo('Célula 5,5, 5,5');
      await moveTo('Célula 5,5, 6,5');
      await moveTo('Célula 5,5, 7,5');
      await moveTo('Célula 5,5, 8,5');
      const startCombat = page.getByRole('button', { name: 'Iniciar combate', exact: true });
      await startCombat.waitFor({ state: 'visible', timeout: 8000 });
      assert.equal(await startCombat.isEnabled(), true, 'Deduzir corretamente deve liberar o encontro.');
      await page.evaluate(() => window.__enableDeterministicCombat());
      await pressEnter(startCombat);
      await page.waitForFunction(() => document.querySelector('.combat-current')?.textContent?.includes('turno de F00'), null, { timeout: 12000 });
      await assertNoOverflow('combat-active');
      await page.screenshot({ path: `artifacts/f00-e2e-combat-active-${targetWidth}.png`, fullPage: true });

      const currentCombatTurn = await page.locator('.combat-current').innerText();
      const initiativeBeforeReload = await page.locator('.initiative-list').innerText();
      const historyBefore = await page.locator('.combat-history li').count();
      const attack = page.locator('.combat-action:not([disabled])').filter({ hasText: 'Atacar Skeleton' }).first();
      if (!(await attack.count())) console.log('ATTACK_DIAGNOSTIC', JSON.stringify(await page.locator('.combat-action').evaluateAll(items => items.map(item => ({ text: item.textContent?.trim(), disabled: item.disabled })))), (await page.locator('body').innerText()).slice(-1200));
      assert.ok(await attack.count(), 'O personagem precisa ter um ataque legal por teclado.');
      const attackFocus = await attack.evaluate(element => ({ label: element.innerText, accessibleName: element.getAttribute('aria-label') || element.innerText.trim() }));
      assert.ok(attackFocus.accessibleName.length > 0, 'O ataque precisa de nome acessível.');
      await assertNextTabStop(attack);
      await page.keyboard.press('Space');
      await page.waitForFunction(before => document.querySelectorAll('.combat-history li').length > before, historyBefore, { timeout: 8000 });
      assert.ok((await page.locator('.combat-resources').innerText()).includes('Ação usada'), 'Enter deve consumir a ação uma única vez.');
      await assertNoOverflow('combat-action-used');

      // Leave and resume from the active combat checkpoint via keyboard, then compare initiative/history/resources.
      const activeResourcesBeforeReload = await page.locator('.combat-resources').innerText();
      const historyAtCheckpoint = await page.locator('.combat-history li').count();
      await resumeCampaignByKeyboard('combat-resumed');
      await page.waitForSelector('.combat-current');
      assert.equal(await page.locator('.combat-current').innerText(), currentCombatTurn, 'A iniciativa e o ator atual persistem após reload.');
      assert.equal(await page.locator('.initiative-list').innerText(), initiativeBeforeReload, 'A ordem de iniciativa não muda ao retomar.');
      assert.equal(await page.locator('.combat-resources').innerText(), activeResourcesBeforeReload, 'O reload não repete a ação nem repõe recursos.');
      assert.equal(await page.locator('.combat-history li').count(), historyAtCheckpoint, 'O ledger de combate não duplica eventos.');
      await page.screenshot({ path: `artifacts/f00-e2e-combat-resumed-${targetWidth}.png`, fullPage: true });

      let secondWindUsed = false;
      for (let turn = 0; turn < 16; turn++) {
        const status = (await page.locator('.combat-status').innerText()).trim();
        if (status.startsWith('Vitória:')) break;
        if (status.startsWith('Derrota:')) throw new Error(`O combate encerrou em derrota na largura ${targetWidth}px.`);
        const playerTurn = page.getByText(/turno de F00/).first();
        await playerTurn.waitFor({ state: 'visible', timeout: 10000 });
        const heal = page.getByRole('button', { name: 'Usar Second Wind', exact: true });
        if (!secondWindUsed && await heal.count() && await heal.isEnabled()) {
          await pressEnter(heal);
          await page.waitForFunction(() => document.querySelector('.combat-message')?.textContent?.includes('Second Wind'), null, { timeout: 6000 });
          secondWindUsed = true;
        }
        const nextAttack = page.locator('.combat-action:not([disabled])').filter({ hasText: 'Atacar Skeleton' }).first();
        if (await nextAttack.count()) {
          const before = await page.locator('.combat-history li').count();
          await pressEnter(nextAttack);
          await page.waitForFunction(count => document.querySelectorAll('.combat-history li').length > count, before, { timeout: 8000 }).catch(async error => {
            console.log('KEYBOARD_ATTACK_NO_EVENT', before, (await page.locator('.combat-current').innerText().catch(() => 'sem turno')),
              await page.locator('.combat-action').evaluateAll(items => items.map(item => ({ text: item.textContent?.trim(), disabled: item.disabled }))),
              (await page.locator('.combat-history').innerText()).slice(-1000));
            throw error;
          });
        }
        const afterAttackStatus = (await page.locator('.combat-status').innerText()).trim();
        if (afterAttackStatus.startsWith('Vitória:')) break;
        const endTurn = page.getByRole('button', { name: 'Encerrar turno', exact: true });
        await pressSpace(endTurn);
        await page.waitForFunction(() => {
          const status = document.querySelector('.combat-status')?.textContent ?? '';
          const turn = document.querySelector('.combat-current')?.textContent ?? '';
          return status.startsWith('Vitória:') || status.startsWith('Derrota:') || turn.includes('turno de F00');
        }, null, { timeout: 10000 });
      }
      const combatEndStatus = (await page.locator('.combat-status').innerText()).trim();
      if (!combatEndStatus.startsWith('Vitória:')) console.log('COMBAT_END_DIAGNOSTIC', combatEndStatus,
        (await page.locator('.combat-history').innerText()).slice(-1500), await page.locator('.combat-current').innerText().catch(() => 'sem turno'));
      assert.ok(combatEndStatus.startsWith('Vitória:'), 'A sequência por teclado deve encerrar o combate com vitória.');
      await page.waitForFunction(() => document.querySelector('.adventure-quest')?.textContent?.includes('Conclusão · sucesso'), null, { timeout: 8000 });
      await page.waitForFunction(() => document.querySelector('.campaign-save-status')?.textContent?.includes('Salvamento automático ativo'), null, { timeout: 8000 });
      assert.ok((await page.locator('.adventure-quest').innerText()).includes('cai'), 'O final de sucesso deve ser mostrado.');
      const xpBeforeLevelUp = await page.locator('.progression-section').innerText();
      const experience = Number(xpBeforeLevelUp.match(/·\s*(\d+)\s*XP/)?.[1] ?? 0);
      assert.ok(experience > 0, 'A recompensa deve atualizar a experiência persistida.');
      assert.match(xpBeforeLevelUp, /XP recebidos|Recompensa recebida/, 'A interface deve confirmar a aplicação da recompensa.');
      await assertNoOverflow('combat-victory-reward');
      await page.screenshot({ path: `artifacts/f00-e2e-victory-reward-${targetWidth}.png`, fullPage: true });

      const advanceLevel = page.getByRole('button', { name: 'Avançar nível', exact: true });
      if (await advanceLevel.count() && await advanceLevel.isEnabled()) {
        await pressEnter(advanceLevel);
        await page.waitForFunction(() => document.querySelector('.progression-section')?.textContent?.includes('Nível 2 alcançado'), null, { timeout: 8000 });
      }
      const progressionBeforeReload = await page.locator('.progression-section > p').first().innerText();
      await resumeCampaignByKeyboard('campaign-success-resumed');
      await page.waitForFunction(() => document.querySelector('.adventure-quest')?.textContent?.includes('Conclusão · sucesso'), null, { timeout: 8000 });
      assert.equal(await page.locator('.progression-section > p').first().innerText(), progressionBeforeReload, 'XP e nível persistem sem duplicação após retomar.');
      assert.match(await page.locator('.progression-section').innerText(), /Action Surge/, 'O nível 2 do Guerreiro deve registrar Action Surge.');
      await pressEnter(page.getByRole('link', { name: /Voltar à ficha/ }));
      await page.waitForURL('**/ficha', { timeout: 8000 });
      assert.match(await page.locator('#resources-title').locator('xpath=../../..').innerText(), /Action Surge[\s\S]*1\/1/,
        'A ficha reaberta deve conter um recurso Action Surge persistido.');
      assert.match(await page.locator('#class-features-title').locator('xpath=../../..').innerText(), /Action Surge[\s\S]*Executável/,
        'A ficha deve informar Action Surge como executável.');
      await page.screenshot({ path: `artifacts/f17b-level2-fighter-${targetWidth}.png`, fullPage: true });
      await page.screenshot({ path: `artifacts/f00-e2e-campaign-success-${targetWidth}.png`, fullPage: true });
      if (process.env.F04_VERIFY_CAMPAIGN_EDIT === 'true') {
        await pressEnter(page.getByRole('link', { name: /Meus personagens/ }).first());
        await page.waitForURL('**/personagens', { timeout: 8000 });
        const campaignSummaryBefore = await page.locator('.campaign-summary').first().innerText();
        const exportSnapshot = async () => {
          const [download] = await Promise.all([
            page.waitForEvent('download'), click(page.getByRole('button', { name: 'Exportar JSON', exact: true })),
          ]);
          return JSON.parse(fs.readFileSync(await download.path(), 'utf8')).character;
        };
        const characterBeforeEdit = await exportSnapshot();
        const edit = page.getByRole('button', { name: 'Editar personagem', exact: true });
        await pressEnter(edit);
        await page.waitForSelector('input[name="name"]', { timeout: 8000 });
        await page.locator('input[name="name"]').fill(`${name} Campanha Preservada`);
        await pressEnter(page.getByRole('button', { name: 'Salvar personagem', exact: true }));
        await page.waitForURL('**/personagens', { timeout: 8000 });
        await page.reload();
        await page.waitForFunction(expectedName => document.body.innerText.includes(expectedName), `${name} Campanha Preservada`, { timeout: 8000 });
        const characterAfterEdit = await exportSnapshot();
        const omitEditFields = character => Object.fromEntries(Object.entries(character).filter(([field]) => !['name', 'updatedAt'].includes(field)));
        assert.deepEqual(omitEditFields(characterAfterEdit), omitEditFields(characterBeforeEdit),
          'Editar ficha concluída não pode restaurar recursos nem alterar XP, inventário ou escolhas após a campanha.');
        assert.equal(await page.locator('.campaign-summary').first().innerText(), campaignSummaryBefore,
          'O progresso de objetivos vinculado ao personagem deve continuar idêntico após a edição/reload.');
        await pressEnter(page.getByRole('link', { name: /Rever desfecho de O Eco Sem Nome/ }));
        await page.waitForURL('**/tabuleiro', { timeout: 8000 });
        await page.waitForFunction(() => document.querySelector('.adventure-quest')?.textContent?.includes('Conclusão · sucesso'), null, { timeout: 8000 });
        assert.equal(await page.locator('.progression-section > p').first().innerText(), progressionBeforeReload,
          'Retomar a campanha depois da edição não deve duplicar XP nem reiniciar o nível.');
        console.log('CAMPAIGN_EDIT_PRESERVATION_PASS', targetWidth, campaignSummaryBefore);
      }
      console.log('RESPONSIVE_CAMPAIGN_PASS', targetWidth, 'clues/keyboard/deduction/combat/keyboard-save-resume/reward/level-up/success');
    }
    if (key.startsWith('combat-')) {
      const pressEnter = async locator => { await locator.focus(); await page.keyboard.press('Enter'); };
      const spellCase = key.slice('combat-'.length);
      const creatureId = spellCase === 'ranger' ? 'monsters.skeleton' : spellCase === 'fighter' ? 'monsters.zombie' : 'monsters.goblin-minion';
      if (spellCase === 'ranger') {
        await pressEnter(page.getByRole('link', { name: 'Abrir ficha de jogo', exact: true }));
        await page.waitForURL('**/ficha', { timeout: 8000 });
        const weaponRow = page.locator('.inventory-row:has(select option[value="mainHand"])').first();
        await weaponRow.locator('select').first().selectOption('mainHand');
        await pressEnter(weaponRow.getByRole('button', { name: 'Equipar', exact: true }));
        await pressEnter(page.getByRole('link', { name: /Meus personagens/ }).first());
        await page.waitForURL('**/personagens', { timeout: 8000 });
      }
      await pressEnter(page.getByRole('link', { name: 'Iniciar O Eco Sem Nome' }));
      await page.waitForURL('**/tabuleiro', { timeout: 12000 });
      await page.waitForSelector('.campaign-save-status');
      const creatureChoice = page.locator('.combat-creature-choice select');
      await creatureChoice.selectOption(creatureId);
      assert.equal(await creatureChoice.inputValue(), creatureId, 'A criatura selecionada deve vir do seletor real da interface.');
      await page.evaluate(() => window.__enableDeterministicCombat());
      await pressEnter(page.getByRole('button', { name: 'Iniciar combate', exact: true }));
      await page.waitForSelector('.combat-current', { timeout: 12000 });
      await page.waitForFunction(() => document.querySelector('.combat-current')?.textContent?.includes('turno de F00'), null, { timeout: 12000 });
      assert.match(await page.locator('.combat-status').innerText(), /Combate em andamento/);
      const initiative = await page.locator('.initiative-list').innerText();
      assert.ok(initiative.includes(name) && initiative.includes('Goblin Minion') || initiative.includes('Skeleton') || initiative.includes('Zombie'),
        'Iniciativa deve listar personagem e o perfil adversário escolhido.');
      await verifyViewport(`combat-${spellCase}`);
      await auditAccessibility(`combat-${spellCase}`);

      const attackHistory = page.locator('.combat-history');
      const forceTurnUntilDamaged = async () => {
        for (let round = 0; round < 5; round++) {
          if (spellCase === 'fighter' && await page.getByRole('button', { name: 'Usar Second Wind', exact: true }).isEnabled()) return;
          const cure = page.locator('.interactive-object').filter({ hasText: 'Cure Wounds' }).filter({ has: page.locator('.object-action') }).last().getByRole('button', { name: /Conjurar em/ });
          const word = page.locator('.interactive-object').filter({ hasText: 'Healing Word' }).filter({ has: page.locator('.object-action') }).last().getByRole('button', { name: /Conjurar em/ });
          if (await cure.count() && await cure.isEnabled() || await word.count() && await word.isEnabled()) return;
          const endTurn = page.getByRole('button', { name: 'Encerrar turno', exact: true });
          if (!await endTurn.isEnabled()) break;
          await pressEnter(endTurn);
          await page.waitForFunction(() => {
            const turn = document.querySelector('.combat-current')?.textContent ?? '';
            const status = document.querySelector('.combat-status')?.textContent ?? '';
            return status !== 'Combate em andamento' || turn.includes('turno de F00');
          }, null, { timeout: 10000 });
          if (!(await page.locator('.combat-status').innerText()).includes('Combate em andamento')) break;
        }
      };
      const cast = async spellName => {
        const row = page.locator('.interactive-object').filter({ hasText: spellName }).filter({ has: page.locator('.object-action') }).last();
        if (!await row.count()) {
          console.log('SPELL_ROW_DIAGNOSTIC', spellName, await page.locator('#adventure-spells-title').locator('..').innerText().catch(() => 'painel de magias ausente'),
            (await page.locator('body').innerText()).slice(-1400));
          throw new Error(`Linha da magia ${spellName} não foi exibida no combate.`);
        }
        const button = row.getByRole('button', { name: /Conjurar em/ });
        await button.waitFor({ state: 'visible', timeout: 6000 });
        assert.equal(await button.isEnabled(), true, `${spellName} deve ser utilizável no contexto atual.`);
        const before = await attackHistory.locator('li').count();
        await pressEnter(button);
        await page.waitForFunction(expected => (document.querySelector('.combat-message')?.textContent ?? '').includes(expected), spellName, { timeout: 8000 });
        assert.ok(await attackHistory.locator('li').count() >= before, 'A ação de magia deve ser registrada no runtime de combate.');
        const stage = `combat-${spellCase}-${spellName.toLowerCase().replaceAll(' ', '-')}`;
        await verifyViewport(stage);
        await auditAccessibility(stage);
      };
      const moveOnCombatTurn = async destinationLabel => {
        const movement = page.locator('.movement-action').first();
        assert.equal(await movement.isEnabled(), true, 'O deslocamento só deve ser iniciado com movimento disponível no turno.');
        await pressEnter(movement);
        let destination = page.locator('.destination-choice').filter({ hasText: destinationLabel }).first();
        if (!await destination.count() && await page.locator('.show-destinations').count()) {
          await pressEnter(page.locator('.show-destinations'));
          destination = page.locator('.destination-choice').filter({ hasText: destinationLabel }).first();
        }
        await destination.waitFor({ state: 'visible', timeout: 6000 }).catch(async error => {
          console.log('COMBAT_DESTINATION_DIAGNOSTIC', destinationLabel,
            await page.locator('.destination-choice').allInnerTexts(),
            await page.locator('.movement-preview').innerText().catch(() => 'sem prévia'),
            (await page.locator('.combat-resources').innerText().catch(() => 'sem recursos')));
          throw error;
        });
        await pressEnter(destination);
        assert.equal(await page.locator('.board-cell-control.preview-path-cell.has-obstacle').count(), 0, 'Movimento de combate não atravessa obstáculos.');
        await click(page.getByRole('button', { name: 'Confirmar movimento', exact: true }));
        await page.waitForFunction(({ expectedName, expectedCell }) => [...document.querySelectorAll('.entity-choice')]
          .some(item => item.textContent?.includes(expectedName) && item.textContent.includes(expectedCell)),
          { expectedName: name, expectedCell: destinationLabel.replace('Célula ', 'célula ') }, { timeout: 6000 }).catch(async error => {
          console.log('COMBAT_MOVEMENT_CONFIRM_DIAGNOSTIC', await page.locator('.board-status').innerText(), await page.locator('.movement-preview').innerText().catch(() => 'sem prévia'),
            await page.locator('.entity-choice').filter({ hasText: name }).innerText(), await page.locator('.combat-resources').first().innerText());
          throw error;
        });
      };

      if (spellCase === 'wizard') {
        await cast('Fire Bolt');
        assert.match(await page.locator('.combat-resources').innerText(), /Ação usada/);
        assert.match(await page.locator('.combat-message').innerText(), /Fire Bolt: (acerto|erro) mágico/);
      } else if (spellCase === 'cleric') {
        await cast('Sacred Flame');
        assert.match(await page.locator('.combat-message').innerText(), /Sacred Flame: salvaguarda dexterity/);
        await forceTurnUntilDamaged();
        const cure = page.locator('.interactive-object').filter({ hasText: 'Cure Wounds' }).filter({ has: page.locator('.object-action') }).last()
          .getByRole('button', { name: /Conjurar em/ });
        assert.equal(await cure.isEnabled(), true, 'Cure Wounds só deve habilitar após dano real e com ação disponível.');
        await cast('Cure Wounds');
        assert.match(await page.locator('.combat-message').innerText(), /Cure Wounds: \d+ PV restaurados/);
        assert.match(await page.locator('.combat-resources').innerText(), /Ação usada/);
        await forceTurnUntilDamaged();
        const healingWord = page.locator('.interactive-object').filter({ hasText: 'Healing Word' }).filter({ has: page.locator('.object-action') }).last()
          .getByRole('button', { name: /Conjurar em/ });
        assert.equal(await healingWord.isEnabled(), true, 'Healing Word deve usar ação bônus, espaço e alvo ferido válidos.');
        await cast('Healing Word');
        assert.match(await page.locator('.combat-message').innerText(), /Healing Word: \d+ PV restaurados/);
        assert.match(await page.locator('.combat-resources').innerText(), /Ação bônus usada/);
      } else if (spellCase === 'ranger') {
        await cast("Hunter's Mark");
        assert.match(await page.locator('.combat-resources').allInnerTexts().then(lines => lines.join(' ')), /Concentração: Hunter's Mark em Skeleton/);
        const turnBeforeReload = await page.locator('.combat-current').innerText();
        const eventsBeforeReload = await attackHistory.locator('li').count();
        await page.reload();
        await page.waitForSelector('.combat-current', { timeout: 12000 });
        assert.equal(await page.locator('.combat-current').innerText(), turnBeforeReload, 'Reload preserva iniciativa e turno ativo.');
        assert.match(await page.locator('body').innerText(), /Concentração: Hunter's Mark em Skeleton/);
        assert.equal(await attackHistory.locator('li').count(), eventsBeforeReload, 'Reload não duplica conjuração nem eventos.');
        await page.evaluate(() => window.__forceCombatRoll(0.65));
        await pressEnter(page.getByRole('button', { name: 'Encerrar turno', exact: true }));
        await page.waitForFunction(() => document.querySelector('.combat-current')?.textContent?.includes('turno de F00'), null, { timeout: 10000 });
        assert.match(await attackHistory.innerText(), /Shortbow/, 'Skeleton usa Shortbow quando mantém distância de combate.');
        await moveOnCombatTurn('Célula 3,5, 1,5');
        const attack = page.locator('.combat-action:not([disabled])').filter({ hasText: /Atacar Skeleton com/ }).first();
        assert.equal(await attack.isEnabled(), true, 'A arma equipada deve ter alcance e linha de visão válidos após retomar.');
        const historyBeforeMarkedAttack = await attackHistory.locator('li').count();
        await pressEnter(attack);
        await page.waitForFunction(before => document.querySelectorAll('.combat-history li').length > before, historyBeforeMarkedAttack, { timeout: 8000 });
        assert.match(await attackHistory.innerText(), /Scimitar contra Skeleton e causou \d+ de dano/,
          'A arma deve atacar o alvo marcado e registrar o resultado após a restauração.');
      } else if (spellCase === 'fighter') {
        await forceTurnUntilDamaged();
        const secondWind = page.getByRole('button', { name: 'Usar Second Wind', exact: true });
        assert.equal(await secondWind.isEnabled(), true, 'Second Wind exige PV faltantes, uso de classe e ação bônus.');
        const resourcesBefore = await page.locator('.combat-resources').innerText();
        await pressEnter(secondWind);
        await page.waitForFunction(() => (document.querySelector('.combat-message')?.textContent ?? '').includes('Second Wind:'), null, { timeout: 8000 });
        assert.match(await page.locator('.combat-message').innerText(), /PV restaurados/);
        const resourcesAfter = await page.locator('.combat-resources').first().innerText();
        assert.notEqual(resourcesAfter, resourcesBefore, 'Second Wind gasta a ação bônus do turno.');
        const featureStatus = page.locator('#adventure-features-title').locator('..');
        assert.match(await featureStatus.innerText(), /usos 1\/2/, 'Second Wind reduz o recurso de classe uma vez.');
        const turnAfterFeature = await page.locator('.combat-current').innerText();
        const eventsAfterFeature = await attackHistory.locator('li').count();
        await page.reload();
        await page.waitForSelector('.combat-current', { timeout: 12000 });
        assert.equal(await page.locator('.combat-current').innerText(), turnAfterFeature, 'A rodada e o turno persistem após Second Wind.');
        assert.match(await page.locator('#adventure-features-title').locator('..').innerText(), /usos 1\/2/,
          'Reload não restaura o uso de Second Wind já gasto.');
        assert.equal(await attackHistory.locator('li').count(), eventsAfterFeature, 'Reload não duplica o evento de Second Wind.');
      }

      const expectedEnemyAttack = spellCase === 'ranger' ? /Shortbow|Arco Curto/i
        : spellCase === 'fighter' ? /Slam|Pancada/i : /Dagger|Adaga/i;
      for (let attempt = 0; attempt < 4 && !expectedEnemyAttack.test(await attackHistory.innerText()); attempt++) {
        if (await page.getByRole('button', { name: 'Encerrar turno', exact: true }).isEnabled()) {
          await pressEnter(page.getByRole('button', { name: 'Encerrar turno', exact: true }));
          await page.waitForFunction(() => {
            const turn = document.querySelector('.combat-current')?.textContent ?? '';
            const status = document.querySelector('.combat-status')?.textContent ?? '';
            return status !== 'Combate em andamento' || turn.includes('turno de F00');
          }, null, { timeout: 10000 });
        }
      }
      assert.match(await attackHistory.innerText(), expectedEnemyAttack, `${creatureId} deve usar o ataque do bloco suportado.`);
      await page.screenshot({ path: `artifacts/f11-f12-f13-${spellCase}-${targetWidth}.png`, fullPage: true });
      assert.deepEqual(pageErrors, [], `Erros de execução no caso mecânico ${spellCase}.`);
      console.log('COMBAT_CASE_PASS', spellCase, creatureId, targetWidth);
    }
    const row = page.locator('body');
    if (!(await row.innerText()).includes(name)) throw new Error(`Personagem concluído mas não localizado na biblioteca: ${(await row.innerText()).slice(-900)}`);
    await page.screenshot({ path: `artifacts/f00-e2e-final-${targetWidth}.png`, fullPage: true });
    assert.deepEqual(pageErrors, [], `Erros de execução no navegador em ${targetWidth}px.`);
    console.log('RESPONSIVE_ESSENTIAL_FLOW_PASS', targetWidth, 'create/edit/reopen/explore/dialogue/keyboard/axe/reduced-motion');
  } finally {
    await context.close();
    await browser.close();
  }
})().catch(error => { console.error('CLASS_FAIL', key, error); process.exit(1); });
}
