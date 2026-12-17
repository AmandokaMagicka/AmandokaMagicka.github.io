const { chromium } = require('playwright');
const { spawn, spawnSync } = require('node:child_process');
const { strict: assert } = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const baseUrl = process.env.F00_E2E_BASE_URL || 'http://127.0.0.1:4321';
const artifactPrefix = process.env.F00_E2E_ARTIFACT_PREFIX || '';
const artifactPath = name => path.join('artifacts', `${artifactPrefix ? `${artifactPrefix}-` : ''}${name}`);
const widths = (process.env.F00_E2E_WIDTHS || '320,390,768,1024,1440').split(',').map(Number);
assert.ok(widths.length > 0 && widths.every(width => [320, 390, 768, 1024, 1440, 1920].includes(width)), 'Larguras parametrizadas inválidas.');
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

async function runCreatorMatrix(runSheet = false) {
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
    const childEnv = runSheet ? { ...process.env, P2_SHEET_E2E: 'true', F00_E2E_ARTIFACT_PREFIX: process.env.F00_E2E_ARTIFACT_PREFIX || 'p2-sheet' } : process.env;
    const result = spawnSync(process.execPath, [__filename, 'creator-roundtrip', '1440'], {
      cwd: process.cwd(), stdio: 'inherit', env: childEnv, windowsHide: true, maxBuffer: 8 * 1024 * 1024,
    });
    if (result.error) throw result.error;
    assert.equal(result.status, 0, runSheet ? 'Jornada da ficha e do personagem P1 falharam.' : 'Jornada completa do criador e round-trip do personagem falharam.');
    console.log(runSheet ? 'SHEET_ROUNDTRIP_PASS class=classes.wizard width=1440' : 'CREATOR_ROUNDTRIP_PASS class=classes.wizard width=1440');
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
    await page.waitForURL(url => url.pathname === '/');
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
    await page.waitForURL(url => url.pathname === '/personagens/criar');
    assert.match(await page.locator('.user-menu-trigger').innerText(), new RegExp(nickname));
    await page.reload();
    assert.match(await page.locator('.user-menu-trigger').innerText(), new RegExp(nickname));

    const second = `Outra${width}`;
    await logout();
    await openAuth('register');
    await fillAuth(second, true);
    await page.waitForURL(url => url.pathname === '/');
    await logout();
    await openAuth('login');
    await fillAuth(nickname, false);
    await page.waitForURL(url => url.pathname === '/');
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
  const verifyPersistence = process.env.F00_E2E_P3_PERSIST === 'true';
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
  if (!verifyPersistence) await skinInput.fill(initialColor);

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
  return payload.appearance;
}

if (process.argv[2] === '--matrix') {
  runViewportMatrix().catch(error => { console.error(error); process.exitCode = 1; });
} else if (process.argv[2] === '--combat-matrix') {
  runCombatMatrix().catch(error => { console.error(error); process.exitCode = 1; });
} else if (process.argv[2] === '--edit-matrix') {
  runEditMatrix().catch(error => { console.error(error); process.exitCode = 1; });
} else if (process.argv[2] === '--creator-matrix') {
  runCreatorMatrix().catch(error => { console.error(error); process.exitCode = 1; });
} else if (process.argv[2] === '--sheet-matrix') {
  runCreatorMatrix(true).catch(error => { console.error(error); process.exitCode = 1; });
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
  rogue: ['classes.rogue', 'Ladino'], f05j: ['classes.rogue', 'Ladino'], journey: ['classes.fighter', 'Guerreiro'], 'creator-roundtrip': ['classes.wizard', 'Mago'], sorcerer: ['classes.sorcerer', 'Feiticeiro'],
  'combat-wizard': ['classes.wizard', 'Mago'], 'combat-cleric': ['classes.cleric', 'Clérigo'],
  'combat-ranger': ['classes.ranger', 'Patrulheiro'], 'combat-fighter': ['classes.fighter', 'Guerreiro'],
  warlock: ['classes.warlock', 'Bruxo'], wizard: ['classes.wizard', 'Mago']
};
const key = process.argv[2];
const [classId, classLabel] = classes[key] ?? [];
if (!classId) throw new Error(`Classe não mapeada: ${key}`);
const targetWidth = Number(process.argv[3] || 1440);
const allowedWidths = key === 'f05j' ? [1024, 390] : widths;
assert.ok(allowedWidths.includes(targetWidth), `Largura não parametrizada: ${targetWidth}`);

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
  const browserConsoleErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') browserConsoleErrors.push(message.text()); });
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
  const currentStepNumber = async () => {
    const activeTab = page.locator('.step-tab[aria-current="step"]');
    assert.equal(await activeTab.count(), 1, 'A navegaÃ§Ã£o deve expor exatamente uma etapa ativa.');
    return activeTab.evaluate(element => [...document.querySelectorAll('.step-tab')].indexOf(element) + 1);
  };
  const waitForStep = async expected => page.waitForFunction(step => {
    const tabs = [...document.querySelectorAll('.step-tab')];
    const active = tabs.filter(tab => tab.getAttribute('aria-current') === 'step');
    return active.length === 1 && tabs.indexOf(active[0]) === step - 1;
  }, expected, { timeout: 8000 });
  const captureSheetPreviewState = async state => {
    if (process.env.P2_SHEET_E2E !== 'true') return;
    const returnStep = await currentStepNumber();
    await click(page.locator('.step-tab').nth(8));
    await waitForStep(9);
    assert.equal(await page.locator('.overview-grid .overview-panel').count(), 9,
      'A prévia da criação deve preservar os nove painéis mecânicos.');
    assert.equal(await page.locator('.narrative-panel').count(), 1, 'A narrativa permanece em seu painel próprio.');
    for (const width of [1920, 1440, 1024, 768, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.waitForTimeout(120);
      const layout = await page.evaluate(() => {
        const cards = [...document.querySelectorAll('.overview-grid .overview-panel')];
        const contents = [...document.querySelectorAll('.overview-panel-content')];
        const bottom = [...document.querySelectorAll('.overview-bottom>.overview-panel')]
          .map(panel => Math.round(panel.getBoundingClientRect().height));
        const board = document.querySelector('.sheet-board')?.getBoundingClientRect();
        const profile = document.querySelector('.sheet-profile')?.getBoundingClientRect();
        const metrics = document.querySelector('.combat-band')?.getBoundingClientRect();
        const main = document.querySelector('.sheet-main')?.getBoundingClientRect();
        const resourceTracks = [...document.querySelectorAll('.resource-track')].map(track => Math.round(track.getBoundingClientRect().height));
        const indicators = [...document.querySelectorAll('.combat-band .resource-card, .combat-metrics > span')]
          .map(element => element.getBoundingClientRect().toJSON());
        const metricOverlaps = [];
        for (let i = 0; i < indicators.length; i++) for (let j = i + 1; j < indicators.length; j++) {
          const a = indicators[i], b = indicators[j];
          if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1
            && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) metricOverlaps.push([i, j]);
        }
        return {
          width: innerWidth,
          documentWidth: document.documentElement.scrollWidth,
          bodyWidth: document.body.scrollWidth,
          zoom: visualViewport?.scale ?? 1,
          mechanicalPanels: cards.length,
          allPanels: document.querySelectorAll('.overview-panel').length,
          headersOutsideScroll: [...document.querySelectorAll('.overview-panel')]
            .every(panel => panel.querySelector('h3')?.parentElement === panel),
          horizontalPanelScroll: contents.some(content => content.scrollWidth > content.clientWidth + 1),
          innerScrolls: contents.filter(content => content.scrollHeight > content.clientHeight + 1
            && getComputedStyle(content).overflowY === 'auto').length,
          metricFullWidth: !!board && !!metrics && Math.abs(metrics.left - board.left) <= 1 && Math.abs(metrics.right - board.right) <= 1,
          visualSequence: !!profile && !!metrics && !!main && profile.bottom <= metrics.top + 1 && metrics.bottom <= main.top + 1,
          resourceTracks,
          metricOverlaps,
          manaState: document.querySelector('.mana-resource')?.getAttribute('data-resource-state'),
          manaMeterRole: document.querySelector('.mana-track')?.getAttribute('role'),
          combatMetricCount: document.querySelectorAll('.combat-metrics > span:not(.xp-metric)').length,
          bottomPanelHeights: bottom,
        };
      });
      assert.equal(layout.documentWidth, width, `${state}: overflow horizontal no documento em ${width}px.`);
      assert.equal(layout.bodyWidth, width, `${state}: overflow horizontal no body em ${width}px.`);
      assert.equal(layout.zoom, 1, `${state}: navegador deve permanecer em zoom de 100%.`);
      assert.equal(layout.mechanicalPanels, 9, `${state}: os nove painéis mecânicos devem permanecer visíveis.`);
      assert.equal(layout.allPanels, 10, `${state}: o painel narrativo também deve permanecer visível.`);
      assert.equal(layout.headersOutsideScroll, true, `${state}: cada título deve ficar fora da área rolável.`);
      assert.equal(layout.horizontalPanelScroll, false, `${state}: os painéis não devem criar rolagem horizontal.`);
      assert.equal(layout.metricFullWidth, true, `${state}: a faixa de indicadores deve ocupar a largura da ficha.`);
      assert.equal(layout.visualSequence, true, `${state}: identidade, indicadores e mecânica devem seguir a ordem visual.`);
      assert.equal(layout.resourceTracks.length, 2, `${state}: a faixa deve mostrar vida e mana.`);
      assert.equal(new Set(layout.resourceTracks).size, 1, `${state}: barras de vida e mana devem ter altura igual.`);
      assert.deepEqual(layout.metricOverlaps, [], `${state}: os indicadores não devem se sobrepor.`);
      assert.equal(layout.manaState, 'undefined', `${state}: mana sem trilha deve continuar indefinida.`);
      assert.equal(layout.manaMeterRole, null, `${state}: mana indefinida não deve expor um medidor fictício.`);
      assert.equal(layout.combatMetricCount, 6, `${state}: os seis indicadores de combate devem permanecer visíveis.`);
      if (width >= 768) assert.ok(layout.innerScrolls > 0, `${state}: listas extensas devem rolar dentro dos painéis.`);
      if (width >= 768) assert.equal(Math.max(...layout.bottomPanelHeights) - Math.min(...layout.bottomPanelHeights), 0,
        `${state}: ataques, magias e inventário devem ter alturas iguais em ${width}px.`);
      await page.evaluate(() => {
        window.scrollTo({ top: 0, behavior: 'instant' });
        for (const element of document.querySelectorAll('*')) {
          if (element.scrollHeight > element.clientHeight) element.scrollTop = 0;
        }
      });
      await page.screenshot({ path: artifactPath(`ficha-${state}-${width}.png`), fullPage: true });
      await page.locator('.step-panel').evaluate(element => { element.scrollTop = element.scrollHeight; });
      await page.waitForTimeout(100);
      await page.screenshot({ path: artifactPath(`ficha-${state}-${width}-inferior.png`), fullPage: true });
      await page.locator('.step-panel').evaluate(element => { element.scrollTop = 0; });
      console.log(`SHEET_PREVIEW_STATE_PASS state=${state} width=${width} layout=${JSON.stringify(layout)}`);
    }
    await page.setViewportSize({ width: targetWidth, height: 900 });
    await click(page.locator('.step-tab').nth(returnStep - 1));
    await waitForStep(returnStep);
  };
  const advance = async () => {
    const current = await currentStepNumber();
    const button = page.getByRole('button', { name: 'Avançar', exact: true });
    if (!keyboardAdvanceUsed) {
      await button.focus();
      await page.keyboard.press('Enter');
      keyboardAdvanceUsed = true;
    } else {
      await click(button);
    }
    await waitForStep(current + 1);
    await verifyViewport(`wizard-step-${current + 1}`);
  };
  const chooseSpellChoices = async (progressLabel, preferredNames = []) => {
    const progressRows = await page.locator('.spell-progress p').allInnerTexts();
    const text = progressRows.find(row => row.trim().startsWith(`${progressLabel}:`)) ?? '';
    const count = text.match(/:\s*(\d+)\s*\/\s*(\d+)/);
    assert.ok(count, `Spell progress for ${progressLabel} is missing a selected/required count: ${JSON.stringify(progressRows)}`);
    const selected = Number(count[1]);
    const limit = Number(count[2]);
    for (let i = selected; i < limit; i++) {
      console.log('spell choice click', i + 1, 'of', limit, text);
      const available = page.locator('button.spell-card:not([disabled]):not(.selected)');
      if (!await available.count()) throw new Error(`Só há ${i - selected} escolhas elegíveis; orçamento indica ${limit - selected}. ${text}`);
      const preferred = preferredNames[i - selected];
      const preferredCard = preferred ? available.filter({ hasText: preferred }) : null;
      if (preferred && (!preferredCard || !await preferredCard.count())) throw new Error(`Magia obrigatória ${preferred} não está disponível na seleção real.`);
      await click(preferredCard && await preferredCard.count() ? preferredCard.first() : available.first());
      await page.waitForFunction(({ label, previous }) => {
        const row = [...document.querySelectorAll('.spell-progress p')].find(item => item.textContent?.trim().startsWith(`${label}:`))?.textContent ?? '';
        return Number(row.match(/:\s*(\d+)\s*\/\s*(\d+)/)?.[1] ?? 0) > previous;
      }, { label: progressLabel, previous: selected + i }, { timeout: 6000 });
    }
    console.log('spell choices', text, '=>', (await page.locator('.spell-progress p').allInnerTexts()).find(row => row.trim().startsWith(`${progressLabel}:`)));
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
    await page.waitForURL(url => url.pathname === '/');
    await click(page.getByRole('link', { name: 'Criar seu primeiro personagem', exact: true }));
    await page.waitForURL('**/personagens/criar');
    await click(page.getByRole('button', { name: 'Iniciar novo rascunho' }));
    await verifyViewport('creator');
    await auditAccessibility('creator');
    if (key === 'rogue') {
      await page.screenshot({ path: artifactPath(`f00-e2e-creator-${targetWidth}.png`), fullPage: true });
    }
    if (key === 'creator-roundtrip') {
      await captureSheetPreviewState('incompleto');
      const warningSummary = page.locator('.warning-summary');
      await warningSummary.waitFor({ state: 'visible', timeout: 8000 });
      assert.ok((await warningSummary.innerText()).trim(), 'O rascunho incompleto deve exibir avisos antes de salvar.');
      const saveDraft = page.getByRole('button', { name: 'Salvar rascunho', exact: true });
      assert.equal(await saveDraft.isEnabled(), true, 'Avisos de preenchimento nÃ£o devem bloquear o salvamento do rascunho.');
      await click(saveDraft);
      await page.waitForURL('**/personagens', { timeout: 8000 });
      await page.reload();
      const savedDraft = page.locator('.character-card').filter({ hasText: 'Novo personagem' });
      await savedDraft.waitFor({ state: 'visible', timeout: 8000 });
      assert.match(await savedDraft.innerText(), /Rascunho/, 'O registro salvo deve permanecer como rascunho na biblioteca.');
      await click(savedDraft.getByRole('button', { name: 'Continuar rascunho', exact: true }));
      await page.waitForFunction(() => location.pathname === '/personagens/criar' && new URL(location.href).searchParams.has('draft'), null, { timeout: 8000 });
      await page.locator('input[name="name"]').waitFor({ state: 'visible', timeout: 8000 });
      assert.equal(await page.locator('input[name="name"]').inputValue(), 'Novo personagem');
      await page.reload();
      await page.locator('input[name="name"]').waitFor({ state: 'visible', timeout: 8000 });
      assert.equal(await page.locator('input[name="name"]').inputValue(), 'Novo personagem', 'Retomar e recarregar deve reabrir o rascunho persistido.');
      assert.equal(await currentStepNumber(), 1, 'O rascunho retomado deve abrir na primeira etapa salva.');
      const draftId = new URL(page.url()).searchParams.get('draft');
      assert.ok(draftId, 'O rascunho retomado deve ter um identificador persistido.');
      await page.goto(`${baseUrl}/personagens/${draftId}/ficha`);
      await page.locator('.draft-sheet-notice').waitFor({ state: 'visible', timeout: 8000 });
      assert.equal(await page.locator('.overview-panel').count(), 0, 'Rascunho não deve receber painéis de jogo incompletos.');
      assert.equal(await page.getByRole('link', { name: 'Continuar edição', exact: true }).count(), 1);
      await page.screenshot({ path: artifactPath('p2-sheet-draft.png'), fullPage: true });
      await click(page.getByRole('link', { name: 'Continuar edição', exact: true }));
      await page.waitForURL('**/personagens/criar?draft=*', { timeout: 8000 });
      await page.locator('input[name="name"]').waitFor({ state: 'visible', timeout: 8000 });
      console.log('DRAFT_SAVE_RESUME_PASS warningsAllowSave=true reload=true');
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
    if (key === 'creator-roundtrip') await captureSheetPreviewState('parcial');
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
    const equipmentGroups = page.locator('.equipment-package-group');
    assert.equal(await equipmentGroups.count(), 2, 'Class and background starting equipment must both be available.');
    for (let i = 0; i < await equipmentGroups.count(); i++) {
      const packageOptions = equipmentGroups.nth(i).locator('input[type="radio"]');
      assert.ok(await packageOptions.count(), `Equipment group ${i + 1} must expose package options.`);
      if (await packageOptions.count() > 1) await packageOptions.last().check();
      const packageChoice = packageOptions.first();
      await packageChoice.check();
      assert.equal(await packageChoice.isChecked(), true, `Equipment group ${i + 1} must record the selected package.`);
    }
    await page.waitForFunction(() => document.querySelectorAll('.equipment-package-card.selected').length === 2, null, { timeout: 5000 });
    const equipmentChoices = page.locator('.equipment-item-choice select');
    await equipmentChoices.first().waitFor({ state: 'visible', timeout: 5000 });
    for (let i = 0; i < await equipmentChoices.count(); i++) {
      const values = await equipmentChoices.nth(i).locator('option').evaluateAll(options => options.map(option => option.value).filter(Boolean));
      assert.ok(values.length, `Equipment choice ${i + 1} must expose a selectable catalog option.`);
      await equipmentChoices.nth(i).selectOption(values[0]);
      await page.waitForFunction(({ index, value }) => document.querySelectorAll('.equipment-item-choice select')[index]?.value === value,
        { index: i, value: values[0] }, { timeout: 5000 });
    }
    const confirmEquipment = page.getByRole('button', { name: 'Confirmar escolhas e receber itens', exact: true });
    await page.waitForFunction(() => {
      const button = document.querySelector('.equipment-package-groups ~ button.secondary-action');
      return !!button && !button.disabled;
    }, null, { timeout: 5000 });
    const equipmentState = await equipmentGroups.evaluateAll(groups => groups.map(group => ({
      heading: group.querySelector('h3')?.textContent,
      selected: [...group.querySelectorAll('input[type="radio"]')].map(input => ({ value: input.value, checked: input.checked })),
      choices: [...document.querySelectorAll('.equipment-item-choice select')].map(select => ({ value: select.value, options: [...select.options].map(option => option.value) })),
    })));
    const confirmState = await confirmEquipment.evaluate(button => ({ disabled: button.disabled, html: button.outerHTML }));
    assert.equal(await confirmEquipment.isEnabled(), true, `Valid starting packages must allow confirming equipment: ${JSON.stringify({ equipmentState, confirmState, panel: await page.locator('.step-panel').innerText() })}`);
    await click(confirmEquipment);
    await page.locator('.inventory-list article').first().waitFor({ state: 'visible', timeout: 8000 });
    const startingInventoryCount = await page.locator('.inventory-list article').count();
    assert.ok(startingInventoryCount > 0, 'Confirming the real starting packages must award inventory.');
    console.log(`STARTING_EQUIPMENT_PASS items=${startingInventoryCount}`);
    await advance();
    const sourceTabs = page.locator('.spell-source-tabs button');
    const sourceNames = await sourceTabs.allInnerTexts();
    const sourceIndices = new Map();
    const classSource = `class:${classId}`;
    const classSourceIndex = sourceNames.findIndex(label => label.split('\n')[0].trim() === classLabel);
    if (classSourceIndex >= 0) sourceIndices.set(classSource, classSourceIndex);
    for (let index = 0; index < sourceNames.length; index++) {
      if (index !== classSourceIndex) sourceIndices.set(`feat:magic-initiate:${index}`, index);
    }
    const sources = [...sourceIndices.keys()];
    const selectSpellSource = async sourceId => {
      const index = sourceIndices.get(sourceId);
      assert.notEqual(index, undefined, `Spell source ${sourceId} must be available as a visible tab.`);
      await click(sourceTabs.nth(index));
      await page.waitForFunction(expected => {
        const tabs = [...document.querySelectorAll('.spell-source-tabs button')];
        return tabs.filter(tab => tab.classList.contains('active')).length === 1
          && tabs.findIndex(tab => tab.classList.contains('active')) === expected;
      }, index, { timeout: 5000 });
    };
    console.log('available spell sources', JSON.stringify(sourceNames));
    if (sources.includes(classSource)) {
      await selectSpellSource(classSource);
      const secondaryFilters = page.locator('.spell-secondary-filters');
      if (!await secondaryFilters.evaluate(details => details.open)) await click(secondaryFilters.locator('summary'));
      const spellType = secondaryFilters.locator('label').filter({ hasText: 'Tipo de escolha' }).locator('select');
      for (const type of (classId === 'classes.wizard' ? ['cantrip', 'prepared', 'spellbook'] : ['cantrip', 'prepared'])) {
        await spellType.selectOption(type);
        const spellPreferences = key === 'combat-wizard' || key === 'creator-roundtrip' ? { cantrip: ['Raio de Fogo'] }
          : key === 'combat-cleric' ? { cantrip: ['Chama Sagrada'], prepared: ['Curar Ferimentos', 'Palavra Curativa'] } : {};
        const progressLabel = type === 'cantrip' ? 'Truques' : type === 'prepared' ? 'Magias preparadas' : 'Magias no grimório';
        await chooseSpellChoices(progressLabel, spellPreferences[type] ?? []);
      }
    }
    for (const featSource of sources.filter(value => value.startsWith('feat:magic-initiate:'))) {
      await selectSpellSource(featSource);
      console.log('SPECIAL_SPELL_SOURCE_STATE', JSON.stringify({ source: featSource, active: await page.locator('.spell-source-tabs button.active').innerText(), progress: await page.locator('.spell-progress').innerText() }));
      const spellCircle = page.locator('.spell-filter-primary label').filter({ hasText: 'Círculo' }).locator('select');
      await spellCircle.selectOption('0');
      await chooseSpellChoices('Truques');
      await spellCircle.selectOption('1');
      await chooseSpellChoices('Magias de 1º círculo');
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
    await waitForStep(9);
    assert.equal(await currentStepNumber(), 9, 'The wizard must reach its ninth stage before completion.');
    if (key === 'creator-roundtrip') await captureSheetPreviewState('completo');
    const complete = page.locator('.wizard-actions button.finish-character');
    await complete.waitFor({ state: 'visible', timeout: 8000 });
    const completionLabel = await complete.innerText();
    if (!completionLabel.includes('Concluir personagem')) {
      const summary = page.locator('.warning-summary summary');
      if (await summary.count()) await click(summary);
      throw new Error(`Character completion is blocked: ${(await page.locator('.warning-summary').innerText().catch(() => completionLabel)).slice(0, 1000)}`);
    }
    if (await complete.isDisabled()) {
      const summary = page.locator('.warning-summary summary');
      if (await summary.count()) await click(summary);
      throw new Error(`Conclusão bloqueada: ${(await page.locator('.warning-summary').innerText().catch(() => 'sem resumo')).slice(0, 1000)}`);
    }
    await auditAccessibility('character-review');
    await page.screenshot({ path: artifactPath(`f00-e2e-review-${targetWidth}.png`), fullPage: true });
    console.log('CHARACTER_COMPLETE_CLICK_START', completionLabel, `disabled=${await complete.isDisabled()}`);
    await click(complete);
    console.log('CHARACTER_COMPLETE_CLICK_DONE', page.url());
    await page.waitForFunction(() => location.pathname === '/personagens', null, { timeout: 8000 }).catch(async () => { throw new Error('A cria??o n?o retornou ? biblioteca. URL=' + page.url() + ' BODY=' + (await page.locator('body').innerText()).slice(-900)); });
    console.log('CREATION_LIBRARY', (await page.locator('body').innerText()).slice(-1000));
    await page.waitForFunction(expectedName => document.body.innerText.includes(expectedName), name, { timeout: 8000 });
    const runEditRoundTrip = key === 'rogue' || key === 'creator-roundtrip' || process.env.F04_EDIT_ALL === 'true';
    if (runEditRoundTrip) {
      await verifyViewport('character-library');
      await auditAccessibility('character-library');
      const exportFile = async (card = page.locator('.character-card').filter({ hasText: name }).first()) => {
        const [download] = await Promise.all([
          page.waitForEvent('download'),
          click(card.getByRole('button', { name: 'Exportar JSON', exact: true })),
        ]);
        const content = await fs.promises.readFile(await download.path(), 'utf8');
        const exported = JSON.parse(content);
        assert.equal(exported.format, 'amandoka-magicka.character');
        assert.equal(exported.formatVersion, 1);
        return { content, character: exported.character };
      };
      const beforeEdit = (await exportFile()).character;
      assert.equal(beforeEdit.classProgression.length, 1, 'A ficha deve manter uma única classe durante a edição.');
      assert.equal(beforeEdit.classProgression[0].classId, classId, 'A classe original deve ser persistida antes da edição.');
      const editButton = page.getByRole('button', { name: 'Editar personagem', exact: true });
      await editButton.focus();
      await page.keyboard.press('Enter');
      await page.waitForSelector('input[name="name"]', { timeout: 8000 });
      await page.locator('input[name="name"]').fill(`${name} Revisado`);
      const saveButton = page.getByRole('button', { name: 'Salvar rascunho', exact: true });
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
      const editedExport = await exportFile(page.locator('.character-card').filter({ hasText: `${name} Revisado` }).first());
      const afterEdit = editedExport.character;
      assert.equal(afterEdit.name, `${name} Revisado`, 'O nome editado deve sobreviver ao reload.');
      assert.deepEqual(afterEdit.classProgression, beforeEdit.classProgression, 'Classe, níveis e escolhas de progressão devem ser preservados.');
      const omitEditFields = character => Object.fromEntries(Object.entries(character).filter(([field]) => !['name', 'updatedAt'].includes(field)));
      assert.deepEqual(omitEditFields(afterEdit), omitEditFields(beforeEdit),
        'Perícias, magias, equipamentos, características, recursos, itens, miniatura e progresso devem permanecer idênticos.');
      console.log(`EDIT_SAVE_REOPEN_PASS class=${classId} id=${afterEdit.id} resources=${afterEdit.resources.length} items=${afterEdit.inventory.length} spells=${afterEdit.spellSelections?.length ?? 0}`);
      if (key === 'creator-roundtrip') {
        assert.equal(afterEdit.status, 'complete');
        assert.equal(afterEdit.classProgression.length, 1);
        assert.equal(afterEdit.classProgression[0].classId, classId);
        assert.ok(afterEdit.species?.id);
        assert.ok(afterEdit.abilities);
        assert.ok(afterEdit.inventory.length > 0);
        assert.ok(afterEdit.spellSelections?.length);
        await click(page.getByRole('button', { name: 'Importar JSON', exact: true }));
        await page.locator('input[aria-label="Escolher arquivo de personagem JSON"]').setInputFiles({
          name: 'p1-creator-character.json', mimeType: 'application/json', buffer: Buffer.from(editedExport.content, 'utf8'),
        });
        await page.locator('.library-message.success').waitFor({ state: 'visible', timeout: 10000 });
        assert.ok((await page.locator('.library-message.success').innerText()).includes(afterEdit.name));
        await page.waitForFunction(() => document.querySelectorAll('.character-card').length === 2, null, { timeout: 10000 });
        const cards = page.locator('.character-card');
        let importedCharacter;
        for (let index = 0; index < await cards.count(); index++) {
          const candidate = (await exportFile(cards.nth(index))).character;
          if (candidate.id !== afterEdit.id) { importedCharacter = candidate; break; }
        }
        assert.ok(importedCharacter, 'The imported file must create a distinct library record.');
        const transferEssentials = character => ({
          name: character.name, status: character.status, experience: character.experience,
          identity: character.identity, species: character.species, classProgression: character.classProgression,
          background: character.background, feats: character.feats, languages: character.languages,
          abilities: character.abilities, proficiencyChoices: character.proficiencyChoices,
          proficiencies: character.proficiencies, startingEquipment: character.startingEquipment,
          hitPoints: character.hitPoints, inventory: character.inventory, equipment: character.equipment, currency: character.currency,
          spellSelections: character.spellSelections, spells: character.spells, resources: character.resources, restProgress: character.restProgress,
        });
        assert.equal(importedCharacter.status, 'complete');
        assert.notEqual(importedCharacter.id, afterEdit.id);
        assert.deepEqual(transferEssentials(importedCharacter), transferEssentials(afterEdit),
          'The JSON round-trip must preserve identity, lineage, class, abilities, choices, inventory, spells, resources, and status.');
        console.log(`CHARACTER_JSON_ROUNDTRIP_PASS id=${importedCharacter.id} species=${importedCharacter.species.id} class=${classId} items=${importedCharacter.inventory.length} spells=${importedCharacter.spellSelections.length} status=${importedCharacter.status}`);

        if (process.env.P2_SHEET_E2E === 'true') {
          const sheetPath = `/personagens/${importedCharacter.id}/ficha`;
          await click(page.locator(`.character-card a[href="${sheetPath}"]`).first());
          await page.waitForURL(`**${sheetPath}`, { timeout: 8000 });
          await page.locator('#sheet-title').waitFor({ state: 'visible', timeout: 10000 });
          assert.equal(await page.locator('.overview-panel').count(), 10, 'A ficha deve manter os nove painéis mecânicos e o painel narrativo.');
          assert.equal(await page.locator('.skill-panel .compact-list li').count(), 18, 'As 18 perícias devem permanecer visíveis.');
          assert.ok(await page.locator('.proficiency-category h4').count() >= 1, 'Cada categoria de proficiência deve ter seu título.');
          assert.match(await page.locator('.spell-panel').innerText(), /\d+ magias selecionadas/);
          assert.ok(await page.locator('section[aria-labelledby="spells-title"] .spell-details li').count() > 0,
            'O conjurador P1 deve trazer os detalhes das magias selecionadas.');
          assert.ok(await page.locator('section[aria-labelledby="resources-title"] .resource-list li').count() > 0,
            'O conjurador P1 deve trazer espaços de magia utilizáveis.');
          assert.equal(await page.locator('.sheet-overview-links a[href^="/personagens/criar?draft="]').count(), 1,
            'A ficha deve manter acesso à edição do personagem.');
          const selectedSpells = page.locator('.selected-spells');
          await selectedSpells.locator(':scope > summary').click();
          const description = page.locator('.spell-details .catalog-description').first();
          await description.waitFor({ state: 'attached', timeout: 8000 });
          await description.locator('summary').click();
          assert.ok((await description.locator('p').first().innerText()).trim(), 'Descrição de magia deve vir do catálogo.');
          await description.locator('summary').click();
          await selectedSpells.locator(':scope > summary').click();

          const sheetBrowserErrors = [];
          page.on('pageerror', error => sheetBrowserErrors.push(`page: ${error.message}`));
          page.on('console', message => { if (message.type() === 'error') sheetBrowserErrors.push(`console: ${message.text()}`); });
          page.on('requestfailed', request => sheetBrowserErrors.push(`request: ${request.url()} (${request.failure()?.errorText ?? 'falha'})`));
          await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
          for (const width of [320, 390, 768, 1024, 1440, 1920]) {
            await page.setViewportSize({ width, height: 1000 });
            await page.waitForTimeout(150);
            const layout = await page.evaluate(() => {
              const panels = [...document.querySelectorAll('.overview-panel')].map(panel => panel.getBoundingClientRect().toJSON());
              const overlaps = [];
              for (let i = 0; i < panels.length; i++) for (let j = i + 1; j < panels.length; j++) {
                const a = panels[i], b = panels[j];
                if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1
                  && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) overlaps.push([i, j]);
              }
              const controls = [...document.querySelectorAll('.game-sheet button:not([disabled]),.game-sheet input:not([disabled]),.game-sheet select:not([disabled])')]
                .filter(element => { const style = getComputedStyle(element), rect = element.getBoundingClientRect();
                  return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0; })
                .map(element => ({ rect: element.getBoundingClientRect().toJSON(),
                  label: `${element.tagName.toLowerCase()}#${element.id}.${String(element.className).replaceAll(' ', '.')}:${(element.innerText?.trim() || element.getAttribute('aria-label') || element.value || '').slice(0, 50)}` }));
              const controlOverlaps = [];
              for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
                const a = controls[i].rect, b = controls[j].rect;
                if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1
                  && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) controlOverlaps.push([controls[i].label, controls[j].label]);
              }
              const controlBounds = controls.filter(control => control.rect.left < -1 || control.rect.right > innerWidth + 1);
              return { width: innerWidth, documentWidth: document.documentElement.scrollWidth,
                bodyWidth: document.body.scrollWidth, panelCount: panels.length, overlaps, controlOverlaps, controlBounds: controlBounds.length };
            });
            assert.equal(layout.documentWidth, width, `Overflow horizontal da ficha em ${width}px.`);
            assert.equal(layout.bodyWidth, width, `Overflow horizontal do body em ${width}px.`);
            assert.equal(layout.panelCount, 10, `Painéis ausentes em ${width}px.`);
            assert.deepEqual(layout.overlaps, [], `Sobreposição entre painéis em ${width}px.`);
            assert.deepEqual(layout.controlOverlaps, [], `Sobreposição entre controles em ${width}px.`);
            assert.equal(layout.controlBounds, 0, `Controles fora da tela em ${width}px.`);
            const violations = await page.evaluate(async () => (await window.axe.run(document, {
              runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
            })).violations.map(({ id, impact, help, nodes }) => ({ id, impact, help,
              nodes: nodes.map(node => ({ target: node.target, summary: node.failureSummary, html: node.html })) })));
            assert.deepEqual(violations, [], `Falhas WCAG na ficha a ${width}px.`);
            await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
            await page.screenshot({ path: artifactPath(`p2-sheet-${width}.png`), fullPage: true });
            console.log(`P2_SHEET_VIEWPORT_PASS width=${width} layout=${JSON.stringify(layout)} axe=0`);
          }
          await page.setViewportSize({ width: 1440, height: 1000 });
          const initiativeAction = page.locator('.initiative-metric .roll-action');
          await initiativeAction.focus();
          await page.keyboard.press('Tab');
          await page.keyboard.press('Shift+Tab');
          const initiativeFocus = await initiativeAction.evaluate(element => ({
            active: document.activeElement === element,
            visible: element.matches(':focus-visible'),
            outlineStyle: getComputedStyle(element).outlineStyle,
            outlineWidth: getComputedStyle(element).outlineWidth,
          }));
          assert.equal(initiativeFocus.active, true, 'A iniciativa deve manter foco pelo teclado.');
          assert.equal(initiativeFocus.visible, true, 'O foco de teclado da iniciativa deve ficar visível.');
          assert.notEqual(initiativeFocus.outlineStyle, 'none', 'O foco da iniciativa deve exibir contorno.');
          assert.notEqual(initiativeFocus.outlineWidth, '0px', 'O contorno da iniciativa deve ter espessura visível.');
          await page.keyboard.press('Enter');
          await page.locator('.roll-result').waitFor({ state: 'visible', timeout: 5000 });
          assert.match(await page.locator('.roll-result').innerText(), /Iniciativa/);
          await click(page.locator('.ability-panel .ability-roll-actions .roll-action').first());
          assert.match(await page.locator('.check-result:not(.roll-result)').innerText(), /contra CD/);
          await click(page.locator('.ability-panel .ability-roll-actions .roll-action:nth-child(2)').first());
          assert.match(await page.locator('.check-result:not(.roll-result)').innerText(), /contra CD/);
          await click(page.locator('.skill-column .skill-roll').first());
          assert.match(await page.locator('.check-result:not(.roll-result)').innerText(), /contra CD/);
          await click(page.locator('.attack-panel .weapon-actions .roll-action').first());
          await page.waitForFunction(() => document.querySelector('.roll-result')?.textContent?.includes('Ataque'), null, { timeout: 5000 });
          const targetlessAttackMessage = await page.locator('.roll-result').innerText();
          assert.match(targetlessAttackMessage, /Acerto, alcance e efeitos do alvo não foram determinados/);
          await click(page.locator('.attack-panel .weapon-actions .roll-action:nth-child(2)').first());
          await page.waitForFunction(() => document.querySelector('.roll-result')?.textContent?.includes('Dano'), null, { timeout: 5000 });
          assert.match(await page.locator('.roll-result').innerText(), /Dano .* total/);

          const currentHp = async () => Number((await page.locator('.vitals-panel .hp-total').innerText()).match(/^\s*(\d+)/)?.[1]);
          const initialHp = await currentHp();
          await page.locator('#sheet-damage').fill('3');
          await click(page.getByRole('button', { name: 'Aplicar dano', exact: true }));
          await page.locator('.sheet-message.success').filter({ hasText: 'Dano contundente:' }).waitFor({ state: 'visible', timeout: 8000 });
          assert.equal(await currentHp(), initialHp - 3, 'Dano deve atualizar os PV atuais.');
          await page.locator('#sheet-temporary').fill('5');
          await click(page.getByRole('button', { name: 'Receber novos', exact: true }));
          await page.locator('.sheet-message.success').filter({ hasText: 'PV temporários atualizados.' }).waitFor({ state: 'visible', timeout: 8000 });
          await page.locator('#sheet-damage').fill('2');
          const hpBeforeTempDamage = await currentHp();
          await click(page.getByRole('button', { name: 'Aplicar dano', exact: true }));
          await page.locator('.sheet-message.success').filter({ hasText: 'Dano contundente:' }).waitFor({ state: 'visible', timeout: 8000 });
          assert.equal(await currentHp(), hpBeforeTempDamage, 'Dano deve consumir PV temporários antes dos PV atuais.');
          assert.match(await page.locator('.vitals-panel .hp-details').innerText(), /PV temporários\s+3/);
          await page.reload();
          await page.locator('#sheet-title').waitFor({ state: 'visible', timeout: 10000 });
          assert.equal(await currentHp(), hpBeforeTempDamage, 'PV atuais devem sobreviver ao reload.');
          assert.match(await page.locator('.vitals-panel .hp-details').innerText(), /PV temporários\s+3/, 'PV temporários devem sobreviver ao reload.');
          await page.locator('#sheet-healing').fill('1');
          await click(page.getByRole('button', { name: 'Curar PV', exact: true }));

          const slot = page.locator('section[aria-labelledby="resources-title"] .resource-list li').first();
          const slotBefore = (await slot.innerText()).match(/(\d+)\s*\/\s*(\d+)/);
          assert.ok(slotBefore, 'Espaço de magia deve expor usos atuais e máximos.');
          await click(slot.getByRole('button', { name: 'Gastar espaço', exact: true }));
          await page.locator('.sheet-message.success').filter({ hasText: 'Espaço de 1º círculo gasto.' }).waitFor({ state: 'visible', timeout: 8000 });
          const slotAfterSpend = (await slot.innerText()).match(/(\d+)\s*\/\s*(\d+)/);
          assert.ok(slotAfterSpend && Number(slotAfterSpend[1]) === Number(slotBefore[1]) - 1, 'Gastar espaço deve atualizar o contador.');
          await page.locator('#rest-wait-minutes').fill('1000');
          await click(page.getByRole('button', { name: 'Descanso longo · 8 horas', exact: true }));
          await page.locator('.sheet-message.success').filter({ hasText: 'Descanso longo concluído:' }).waitFor({ state: 'visible', timeout: 8000 });
          await page.locator('.rest-result').waitFor({ state: 'visible', timeout: 8000 });
          assert.match(await page.locator('.rest-result').innerText(), /Descanso longo concluído/);
          assert.match(await page.locator('.rest-panel').innerText(), /Tempo registrado:\s*1480 min/);
          await page.reload();
          await page.locator('#sheet-title').waitFor({ state: 'visible', timeout: 10000 });
          assert.match(await page.locator('.rest-panel').innerText(), /Tempo registrado:\s*1480 min/);
          const slotAfterRest = (await page.locator('section[aria-labelledby="resources-title"] .resource-list li').first().innerText()).match(/(\d+)\s*\/\s*(\d+)/);
          assert.ok(slotAfterRest && Number(slotAfterRest[1]) === Number(slotAfterRest[2]), 'Descanso longo deve recuperar espaços de magia e persistir.');

          const currencyBefore = importedCharacter.currency ?? { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
          await page.locator('#coin-amount').fill('5');
          await click(page.getByRole('button', { name: 'Receber moedas', exact: true }));
          await page.locator('.sheet-message.success').filter({ hasText: 'Moedas recebidas.' }).waitFor({ state: 'visible', timeout: 8000 });
          await page.locator('#coin-amount').fill('2');
          await click(page.getByRole('button', { name: 'Gastar moedas', exact: true }));
          await page.locator('.sheet-message.success').filter({ hasText: 'Moedas gastas.' }).waitFor({ state: 'visible', timeout: 8000 });
          const itemRow = page.locator('.inventory-row').first();
          await itemRow.locator('.item-actions summary').click();
          await itemRow.locator('select').selectOption({ index: 1 });
          await click(itemRow.getByRole('button', { name: 'Equipar', exact: true }));
          await page.locator('.sheet-message.success').filter({ hasText: 'atualizado.' }).waitFor({ state: 'visible', timeout: 8000 });
          if (!await itemRow.locator('.item-actions').evaluate(details => details.open)) {
            await click(itemRow.locator('.item-actions summary'));
          }
          await itemRow.getByRole('button', { name: 'Desequipar', exact: true }).waitFor({ state: 'visible', timeout: 5000 });
          await click(itemRow.getByRole('button', { name: 'Desequipar', exact: true }));
          await page.locator('.sheet-message.success').filter({ hasText: 'removido.' }).waitFor({ state: 'visible', timeout: 8000 });
          assert.equal(await itemRow.getByRole('button', { name: 'Desequipar', exact: true }).count(), 0,
            'Desequipar deve remover o vínculo mecânico do espaço escolhido.');
          const itemSelect = page.locator('#catalog-item');
          const existingRefs = new Set(importedCharacter.inventory.map(entry => `${entry.item.category}:${entry.item.id}`));
          const newItem = await itemSelect.locator('option').evaluateAll(options => options.map(option => option.value).filter(Boolean));
          const lootId = newItem.find(value => !existingRefs.has(value));
          assert.ok(lootId, 'Catálogo deve oferecer ao menos um item ainda ausente no inventário.');
          await itemSelect.selectOption(lootId);
          await click(page.getByRole('button', { name: 'Registrar achado', exact: true }));
          await page.locator('.sheet-message.success').filter({ hasText: 'Achado adicionado ao inventário.' }).waitFor({ state: 'visible', timeout: 8000 });
          await page.reload();
          await page.locator('#sheet-title').waitFor({ state: 'visible', timeout: 10000 });

          await page.goto(`${baseUrl}/personagens`);
          const changedCard = page.locator('.character-card').filter({ has: page.locator(`a[href="${sheetPath}"]`) }).first();
          const [changedDownload] = await Promise.all([
            page.waitForEvent('download'), click(changedCard.getByRole('button', { name: 'Exportar JSON', exact: true })),
          ]);
          const changedExport = JSON.parse(await fs.promises.readFile(await changedDownload.path(), 'utf8')).character;
          assert.equal(changedExport.status, 'complete');
          assert.equal(changedExport.hitPoints.temporary, 0, 'Descanso longo deve expirar PV temporários conforme o motor de descanso.');
          assert.equal(changedExport.restProgress.elapsedMinutes, 1480);
          assert.equal(changedExport.currency.cp, currencyBefore.cp + 3);
          assert.ok(changedExport.resources.some(resource => resource.id.startsWith('spell-slot:') && resource.current === resource.maximum));
          assert.ok(changedExport.inventory.some(entry => `${entry.item.category}:${entry.item.id}` === lootId));
          await click(page.getByRole('button', { name: 'Importar JSON', exact: true }));
          await page.locator('input[aria-label="Escolher arquivo de personagem JSON"]').setInputFiles({
            name: 'p2-sheet-roundtrip.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({
              format: 'amandoka-magicka.character', formatVersion: 1, exportedAt: new Date().toISOString(), character: changedExport,
            }), 'utf8'),
          });
          await page.locator('.library-message.success').waitFor({ state: 'visible', timeout: 10000 });
          await page.waitForFunction(() => document.querySelectorAll('.character-card').length === 3, null, { timeout: 8000 }).catch(async error => {
            console.log('P2_IMPORT_DIAGNOSTIC', JSON.stringify({ url: page.url(), cards: await page.locator('.character-card').count(),
              body: (await page.locator('body').innerText()).slice(-1600),
              characters: await page.evaluate(() => window.ng?.getComponent?.(document.querySelector('app-character-library-page'))?.characters?.length) }));
            throw error;
          });
          const importedAfterSheet = await page.locator('.character-card').count();
          assert.equal(importedAfterSheet, 3, 'Exportar e importar o estado modificado deve adicionar uma nova cópia à biblioteca.');
          const exportedAgain = async card => {
            const [download] = await Promise.all([page.waitForEvent('download'), click(card.getByRole('button', { name: 'Exportar JSON', exact: true }))]);
            return JSON.parse(await fs.promises.readFile(await download.path(), 'utf8')).character;
          };
          let transferred;
          for (let i = 0; i < await page.locator('.character-card').count(); i++) {
            const candidate = await exportedAgain(page.locator('.character-card').nth(i));
            if (candidate.id !== changedExport.id && candidate.restProgress?.elapsedMinutes === 1480) { transferred = candidate; break; }
          }
          assert.ok(transferred, 'O personagem importado deve preservar o descanso realizado na ficha.');
          for (const key of ['hitPoints', 'restProgress', 'resources', 'inventory', 'equipment', 'currency']) {
            assert.deepEqual(transferred[key], changedExport[key], `Exportação/importação da ficha deve preservar ${key}.`);
          }
          assert.deepEqual(sheetBrowserErrors, [], `Erros do navegador durante o fluxo da ficha: ${sheetBrowserErrors.join('; ')}`);
          console.log(`P2_SHEET_ACTIONS_PASS id=${importedCharacter.id} hp=${changedExport.hitPoints.current}/${changedExport.hitPoints.maximum}+${changedExport.hitPoints.temporary} slots=${changedExport.resources.length} inventory=${changedExport.inventory.length} rest=${changedExport.restProgress.elapsedMinutes} currency=${changedExport.currency.cp}`);
        }
      }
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
      await page.screenshot({ path: artifactPath(`f00-e2e-board-${targetWidth}.png`), fullPage: true });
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
        await page.screenshot({ path: artifactPath(`f00-e2e-movement-stalled-${targetWidth}.png`), fullPage: true });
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
      await page.screenshot({ path: artifactPath(`f00-e2e-dialogue-${targetWidth}.png`), fullPage: true });
    }
    if (key === 'f05j') {
      const savedCard = page.locator('.character-card').first();
      await savedCard.waitFor({ state: 'visible', timeout: 12000 });
      await click(page.getByRole('button', { name: 'Personalizar miniatura', exact: true }));
      await page.waitForSelector('.appearance-editor', { timeout: 8000 });
      await verifyViewport('f05j-editor');
      await auditAccessibility('f05j-editor');
      const reviewedAppearance = await reviewAppearanceThroughUi(page, targetWidth);
      await page.screenshot({ path: artifactPath(`f05j-editor-${targetWidth}.png`), fullPage: true });
      if (process.env.F00_E2E_P3_PERSIST === 'true') {
        await click(page.getByRole('button', { name: 'Salvar apar\u00eancia', exact: true }));
        await page.locator('.appearance-editor').waitFor({ state: 'detached', timeout: 12000 });
        await page.reload();
        const persistedCard = page.locator('.character-card').filter({ hasText: name }).first();
        await persistedCard.waitFor({ state: 'visible', timeout: 12000 });
        await click(persistedCard.getByRole('button', { name: 'Personalizar miniatura', exact: true }));
        await page.locator('.appearance-editor').waitFor({ state: 'visible', timeout: 8000 });
        const [persistedAppearanceDownload] = await Promise.all([
          page.waitForEvent('download', { timeout: 12000 }),
          click(page.getByRole('button', { name: 'Exportar', exact: true })),
        ]);
        const persistedAppearance = JSON.parse((await fs.promises.readFile(await persistedAppearanceDownload.path())).toString('utf8'));
        assert.deepEqual(persistedAppearance.appearance, reviewedAppearance, 'Save, reload and reopen must preserve the edited appearance.');
        await page.screenshot({ path: artifactPath(`p3-miniature-persisted-${targetWidth}.png`), fullPage: true });
        await click(page.getByRole('button', { name: 'Voltar', exact: true }));
        await page.locator('.appearance-editor').waitFor({ state: 'detached', timeout: 8000 });

        const [characterDownload] = await Promise.all([
          page.waitForEvent('download', { timeout: 12000 }),
          click(persistedCard.getByRole('button', { name: 'Exportar JSON', exact: true })),
        ]);
        const characterBytes = await fs.promises.readFile(await characterDownload.path());
        const characterPayload = JSON.parse(characterBytes.toString('utf8'));
        assert.equal(characterPayload.format, 'amandoka-magicka.character');
        assert.deepEqual(characterPayload.character.miniatureAppearance, reviewedAppearance, 'Full character export must preserve the verified appearance.');
        await click(page.getByRole('button', { name: 'Importar JSON', exact: true }));
        await page.locator('input[aria-label="Escolher arquivo de personagem JSON"]').setInputFiles({
          name: 'character-roundtrip.amandoka.json', mimeType: 'application/json', buffer: characterBytes,
        });
        const importedCard = page.locator('.character-card').filter({ hasText: name }).nth(1);
        await importedCard.waitFor({ state: 'visible', timeout: 12000 });
        await page.reload();
        const persistedImportedCard = page.locator('.character-card').filter({ hasText: name }).nth(1);
        await persistedImportedCard.waitFor({ state: 'visible', timeout: 12000 });
        const [importedCharacterDownload] = await Promise.all([
          page.waitForEvent('download', { timeout: 12000 }),
          click(persistedImportedCard.getByRole('button', { name: 'Exportar JSON', exact: true })),
        ]);
        const importedPayload = JSON.parse((await fs.promises.readFile(await importedCharacterDownload.path())).toString('utf8'));
        assert.deepEqual(importedPayload.character.miniatureAppearance, reviewedAppearance, 'Full character import and reload must preserve the appearance.');
        await page.screenshot({ path: artifactPath(`p3-miniature-character-import-${targetWidth}.png`), fullPage: true });
        console.log(`P3_MINIATURE_PERSISTENCE_PASS width=${targetWidth} appearanceSaveReload=true fullCharacterImportExport=true`);
        await click(persistedCard.getByRole('button', { name: 'Personalizar miniatura', exact: true }));
        await page.locator('.appearance-editor').waitFor({ state: 'visible', timeout: 8000 });
      }
      await click(page.getByRole('button', { name: 'Voltar', exact: true }));
      await page.locator('.appearance-editor').waitFor({ state: 'detached', timeout: 8000 });
      const exportedPngs = [];
      for (const [buttonName, output] of [['PNG sem moldura', 'f05j-miniature-no-frame'], ['PNG com moldura', 'f05j-miniature-framed']]) {
        const [miniatureDownload] = await Promise.all([
          page.waitForEvent('download', { timeout: 15000 }),
          savedCard.getByRole('button', { name: buttonName, exact: true }).click({ timeout: 7000, force: true }),
        ]);
        const miniatureBytes = await fs.promises.readFile(await miniatureDownload.path());
        assert.deepEqual([...miniatureBytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], `${buttonName} deve produzir PNG íntegro.`);
        const pngDetails = await page.evaluate(async base64 => {
          const image = new Image(); image.src = `data:image/png;base64,${base64}`; await image.decode();
          const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
          const context = canvas.getContext('2d', { willReadFrequently: true }); if (!context) return { width: 0, height: 0, transparent: false };
          context.drawImage(image, 0, 0); const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
          let transparent = false;
          for (let index = 3; index < pixels.length; index += 4) if (pixels[index] < 255) { transparent = true; break; }
          return { width: image.naturalWidth, height: image.naturalHeight, transparent };
        }, miniatureBytes.toString('base64'));
        assert.deepEqual(pngDetails, { width: 1024, height: 1024, transparent: true }, `${buttonName} must be 1024px with transparent pixels outside the miniature.`);
        exportedPngs.push(miniatureBytes);
        await miniatureDownload.saveAs(artifactPath(`${output}-${targetWidth}.png`));
      }
      assert.notDeepEqual(exportedPngs[0], exportedPngs[1], 'The framed export must add its frame to the transparent miniature.');
      assert.deepEqual(pageErrors, [], `JavaScript errors occurred in the miniature browser flow: ${pageErrors.join('; ')}`);
      assert.deepEqual(browserConsoleErrors, [], `Browser console errors occurred in the miniature flow: ${browserConsoleErrors.join('; ')}`);
      console.log(`F05J_UI_REVIEW_PASS width=${targetWidth} importExportAppearance=true miniaturePngs=2`);
      return;
    }
    if (key === 'journey') {
      const pressEnter = async locator => { await locator.focus({ timeout: 8000 }); await page.keyboard.press('Enter'); };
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
      console.log('JOURNEY_SHEET_OPEN_START');
      await pressEnter(sheetLink);
      await page.waitForURL('**/ficha', { timeout: 8000 });
      console.log('JOURNEY_SHEET_OPEN_PASS');
      const weaponRow = page.locator('.inventory-row:has(select option[value="mainHand"])').first();
      await pressEnter(weaponRow.locator('details.item-actions summary'));
      const weaponSlot = weaponRow.locator('select').first();
      await weaponSlot.selectOption('mainHand');
      await pressEnter(weaponRow.getByRole('button', { name: 'Equipar', exact: true }));
      await page.waitForFunction(() => document.querySelector('.sheet-message.success')?.textContent?.includes('Mão principal atualizado'), null, { timeout: 8000 });
      console.log('JOURNEY_WEAPON_EQUIP_PASS');
      const armorRow = page.locator('.inventory-row:has(select option[value="armor"])').first();
      await pressEnter(armorRow.locator('details.item-actions summary'));
      await armorRow.locator('select').first().selectOption('armor');
      await pressEnter(armorRow.getByRole('button', { name: 'Equipar', exact: true }));
      await page.waitForFunction(() => document.querySelector('.sheet-message.success')?.textContent?.includes('Armadura atualizado'), null, { timeout: 8000 });
      console.log('JOURNEY_ARMOR_EQUIP_PASS');
      await pressEnter(page.getByRole('link', { name: /Meus personagens/ }).first());
      await page.waitForURL('**/personagens', { timeout: 8000 });

      const startAdventure = page.getByRole('link', { name: 'Iniciar O Eco Sem Nome' });
      console.log('JOURNEY_ADVENTURE_START');
      await pressEnter(startAdventure);
      await page.waitForURL('**/tabuleiro', { timeout: 12000 });
      console.log('JOURNEY_BOARD_ROUTE_PASS', page.url());
      await page.waitForFunction(() => {
        const status = document.querySelector('.campaign-save-status')?.textContent?.trim();
        const error = document.querySelector('.board-error')?.textContent?.trim();
        return !!status || !!error;
      }, null, { timeout: 12000 }).catch(async error => {
        console.log('CAMPAIGN_START_DIAGNOSTIC', (await page.locator('body').innerText()).slice(-1800));
        throw error;
      });
      const campaignLoadError = (await page.locator('.board-error').textContent().catch(() => ''))?.trim();
      assert.equal(campaignLoadError, '', `A campanha deve iniciar e salvar: ${campaignLoadError}`);
      await assertNoOverflow('campaign-start');
      if (process.env.F00_E2E_P3_BOARD_ONLY === 'true') {
        const tokens = page.locator('app-tactical-miniature-token .tactical-token');
        await tokens.first().waitFor({ state: 'visible', timeout: 8000 });
        const tokenDetails = await tokens.evaluateAll(elements => elements.map(element => ({
          label: element.getAttribute('aria-label') ?? '',
          size: element.getAttribute('data-size') ?? '',
          width: Number.parseFloat(getComputedStyle(element).width),
          height: Number.parseFloat(getComputedStyle(element).height),
          hasComposition: !!element.querySelector('app-miniature-composition'),
        })));
        assert.ok(tokenDetails.some(token => token.label.includes(name)), 'O personagem criado deve ser representado por token no tabuleiro.');
        assert.ok(tokenDetails.every(token => token.hasComposition), 'Todos os tokens devem usar o compositor compartilhado.');
        assert.ok(tokenDetails.every(token => ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'].includes(token.size)),
          'Cada token deve manter a categoria mecânica de tamanho.');
        assert.ok(tokenDetails.every(token => token.width > 0 && token.height > 0), 'Cada token deve ter dimensões renderizadas.');
        await page.screenshot({ path: artifactPath(`p3-board-token-${targetWidth}.png`), fullPage: true });
        assert.deepEqual(pageErrors, [], `Erros de execução ao renderizar tokens em ${targetWidth}px.`);
        assert.deepEqual(browserConsoleErrors, [], `Erros de console ao renderizar tokens em ${targetWidth}px.`);
        console.log(`P3_MINIATURE_BOARD_PASS width=${targetWidth} tokens=${tokenDetails.length} sharedComposition=true`);
        return;
      }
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
      await page.waitForFunction(before => {
        const text = document.querySelector('.progression-section')?.textContent ?? '';
        return Number(text.match(/·\s*(\d+)\s*XP/)?.[1] ?? 0) > before;
      }, xpBeforeAltar, { timeout: 8000 });
      const xpAfterAltar = Number((await page.locator('.progression-section').innerText()).match(/·\s*(\d+)\s*XP/)?.[1] ?? 0);
      assert.ok(xpAfterAltar > xpBeforeAltar, 'A ativação do altar concede sua recompensa uma vez.');
      await reloadAndWaitForCampaign('exploration-altar-activated-restored');
      assert.equal(Number((await page.locator('.progression-section').innerText()).match(/·\s*(\d+)\s*XP/)?.[1] ?? 0), xpAfterAltar,
        'Reload não reaplica XP da ativação do altar.');
      const altarClues = await page.locator('.clue-list li').allInnerTexts();
      assert.ok(altarClues.length > 0, 'Investigar um objeto deve integrar pistas ao diário.');
      assert.equal(new Set(altarClues).size, altarClues.length, 'A exploração não duplica registros de pista.');
      await page.screenshot({ path: artifactPath(`f09-grove-altar-restored-${targetWidth}.png`), fullPage: true });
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
      await page.screenshot({ path: artifactPath(`f00-e2e-clues-grove-${targetWidth}.png`), fullPage: true });
      await moveTo('Célula 6,5, 3,5');
      await moveTo('Célula 7,5, 3,5');
      await moveTo('Célula 8,5, 3,5');
      await performObjectAction('Portão em ruínas', 'Forçar o portão', 'Aberto');
      await reloadAndWaitForCampaign('exploration-gate-restored');
      await page.screenshot({ path: artifactPath(`f09-grove-gate-restored-${targetWidth}.png`), fullPage: true });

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
      await page.screenshot({ path: artifactPath(`f09-crypt-door-restored-${targetWidth}.png`), fullPage: true });
      // Walk through shallow water and assert its extra movement cost in the live preview.
      for (const step of ['Célula 2,5, 2,5', 'Célula 2,5, 3,5', 'Célula 2,5, 4,5',
        'Célula 2,5, 5,5', 'Célula 2,5, 6,5', 'Célula 2,5, 7,5', 'Célula 2,5, 8,5']) await moveTo(step);
      await moveTo('Célula 2,5, 9,5');
      assert.match(await page.locator('.board-status').innerText(), /custo de 10 pés/,
        'O movimento confirmado pela UI dobra o custo ao atravessar água rasa difícil.');
      await reloadAndWaitForCampaign('exploration-crypt-water-restored');
      assert.match(await page.locator('.entity-choice').filter({ hasText: name }).innerText(), /célula 2,5, 9,5/,
        'A posição alcançada no terreno difícil persiste no checkpoint.');
      await page.screenshot({ path: artifactPath(`f09-crypt-water-restored-${targetWidth}.png`), fullPage: true });
      // Cross the lower corridor around the wall, wisp and sarcophagus sentinel.
      for (const step of ['Célula 2,5, 10,5', 'Célula 3,5, 10,5', 'Célula 4,5, 10,5',
        'Célula 5,5, 10,5', 'Célula 6,5, 10,5', 'Célula 7,5, 9,5']) await moveTo(step);
      await performObjectAction('Sarcófago selado', 'Abrir o sarcófago', 'Aberto');
      await reloadAndWaitForCampaign('exploration-crypt-sarcophagus-restored');
      await page.screenshot({ path: artifactPath(`f09-crypt-sarcophagus-restored-${targetWidth}.png`), fullPage: true });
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
      await page.screenshot({ path: artifactPath(`f00-e2e-deduction-${targetWidth}.png`), fullPage: true });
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
      // The queued initiative rolls put the player first; subsequent attacks and enemy
      // turns are fixed per action so the smoke test does not depend on random outcomes.
      await page.evaluate(() => window.__enableDeterministicCombat());
      await pressEnter(startCombat);
      await page.waitForFunction(() => document.querySelector('.combat-current')?.textContent?.includes('turno de F00'), null, { timeout: 12000 });
      await page.evaluate(() => window.__forceCombatRoll(0.7));
      await assertNoOverflow('combat-active');
      await page.screenshot({ path: artifactPath(`f00-e2e-combat-active-${targetWidth}.png`), fullPage: true });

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
      await page.screenshot({ path: artifactPath(`f00-e2e-combat-resumed-${targetWidth}.png`), fullPage: true });

      let secondWindUsed = false;
      for (let turn = 0; turn < 16; turn++) {
        const status = (await page.locator('.combat-status').innerText()).trim();
        if (status.startsWith('Vitória:')) break;
        if (status.startsWith('Derrota:')) throw new Error(`O combate encerrou em derrota na largura ${targetWidth}px.`);
        const playerTurn = page.locator('.combat-current');
        await page.evaluate(() => { delete window.__f00PlayerTurnSince; });
        await page.waitForFunction(() => {
          const current = document.querySelector('.combat-current')?.textContent ?? '';
          if (!current.includes('turno de F00')) { delete window.__f00PlayerTurnSince; return false; }
          window.__f00PlayerTurnSince ??= Date.now();
          return Date.now() - window.__f00PlayerTurnSince >= 80;
        }, null, { timeout: 10000 });
        assert.match(await playerTurn.innerText(), /turno de F00/);
        await page.evaluate(() => window.__forceCombatRoll(0.999));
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
        await page.evaluate(value => window.__forceCombatRoll(value), secondWindUsed ? 0.001 : 0.7);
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
      if (key === 'combat-fighter') assert.equal(secondWindUsed, true, 'O fluxo de Guerreiro deve consumir Second Wind durante o combate.');
      await page.waitForFunction(() => document.querySelector('.adventure-quest')?.textContent?.includes('Conclusão · sucesso'), null, { timeout: 8000 });
      await page.waitForFunction(() => document.querySelector('.campaign-save-status')?.textContent?.includes('Salvamento automático ativo'), null, { timeout: 8000 });
      assert.ok((await page.locator('.adventure-quest').innerText()).includes('cai'), 'O final de sucesso deve ser mostrado.');
      const xpBeforeLevelUp = await page.locator('.progression-section').innerText();
      const experience = Number(xpBeforeLevelUp.match(/·\s*(\d+)\s*XP/)?.[1] ?? 0);
      assert.ok(experience > 0, 'A recompensa deve atualizar a experiência persistida.');
      assert.match(xpBeforeLevelUp, /XP recebidos|Recompensa recebida/, 'A interface deve confirmar a aplicação da recompensa.');
      await assertNoOverflow('combat-victory-reward');
      await page.screenshot({ path: artifactPath(`f00-e2e-victory-reward-${targetWidth}.png`), fullPage: true });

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
      if (key === 'combat-fighter') assert.match(await page.locator('#resources-title').locator('xpath=../../..').innerText(), /Second Wind · aventura[\s\S]*1\/2/,
        'A ficha reaberta deve preservar o uso consumido de Second Wind.');
      assert.match(await page.locator('#class-features-title').locator('xpath=../../..').innerText(), /Surto de Ação[\s\S]*Executável/,
        'A ficha deve informar Action Surge como executável.');
      await page.screenshot({ path: artifactPath(`f17b-level2-fighter-${targetWidth}.png`), fullPage: true });
      await page.screenshot({ path: artifactPath(`f00-e2e-campaign-success-${targetWidth}.png`), fullPage: true });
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
      await page.screenshot({ path: artifactPath(`f11-f12-f13-${spellCase}-${targetWidth}.png`), fullPage: true });
      assert.deepEqual(pageErrors, [], `Erros de execução no caso mecânico ${spellCase}.`);
      console.log('COMBAT_CASE_PASS', spellCase, creatureId, targetWidth);
    }
    const row = page.locator('body');
    if (!(await row.innerText()).includes(name)) throw new Error(`Personagem concluído mas não localizado na biblioteca: ${(await row.innerText()).slice(-900)}`);
    await page.screenshot({ path: artifactPath(`f00-e2e-final-${targetWidth}.png`), fullPage: true });
    assert.deepEqual(pageErrors, [], `Erros de execução no navegador em ${targetWidth}px.`);
    console.log('RESPONSIVE_ESSENTIAL_FLOW_PASS', targetWidth, 'create/edit/reopen/explore/dialogue/keyboard/axe/reduced-motion');
  } finally {
    await context.close();
    await browser.close();
  }
})().catch(error => { console.error('CLASS_FAIL', key, error); process.exit(1); });
}
