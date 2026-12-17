const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline/promises');

const port = Number(process.env.V03_06_DEMO_PORT || 4306);
const baseUrl = process.env.V03_06_DEMO_BASE_URL || `http://127.0.0.1:${port}`;
const profilePrefix = 'amandoka-v03-06-demo-';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
let server;
let context;
let profileDir;
let stopping = false;

function assertLocalUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(url.hostname)) {
    throw new Error('A demonstração aceita somente uma URL HTTP local (localhost/127.0.0.1).');
  }
}

async function startServerIfNeeded() {
  if (process.env.V03_06_DEMO_BASE_URL) {
    const response = await fetch(baseUrl);
    if (!response.ok) throw new Error(`O servidor local respondeu ${response.status} em ${baseUrl}.`);
    return;
  }

  const cli = path.join(process.cwd(), 'node_modules', '@angular', 'cli', 'bin', 'ng.js');
  let output = '';
  server = spawn(process.execPath, [cli, 'serve', '--host=127.0.0.1', `--port=${port}`, '--no-open'], {
    cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  server.stdout.on('data', data => { output = (output + data.toString()).slice(-6000); });
  server.stderr.on('data', data => { output = (output + data.toString()).slice(-6000); });

  const deadline = Date.now() + 120000;
  while (Date.now() < deadline) {
    if (stopping) throw new Error('Inicialização interrompida.');
    if (server.exitCode !== null) throw new Error(`ng serve encerrou antes de responder.\n${output}`);
    try {
      if ((await fetch(baseUrl)).ok) return;
    } catch {}
    await wait(500);
  }
  throw new Error(`ng serve não respondeu em ${baseUrl}.\n${output}`);
}

async function openIsolatedSession(headless = false) {
  context = await chromium.launchPersistentContext(profileDir, {
    headless,
    viewport: { width: 1440, height: 960 },
    args: ['--no-first-run', '--no-default-browser-check'],
  });
  const page = context.pages()[0] || await context.newPage();
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  console.log(`Demonstração aberta em ${baseUrl}. O perfil temporário está isolado em ${profileDir}.`);
}

async function cleanup() {
  if (context) await context.close().catch(() => {});
  if (server && server.exitCode === null) server.kill();
  if (server && server.exitCode === null) {
    await Promise.race([new Promise(resolve => server.once('exit', resolve)), wait(3000)]);
  }
  if (profileDir) {
    const root = path.resolve(os.tmpdir());
    const target = path.resolve(profileDir);
    const relative = path.relative(root, target);
    const owned = path.basename(target).startsWith(profilePrefix)
      && relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
    if (owned && fs.existsSync(target)) fs.rmSync(target, { recursive: true, force: true });
  }
  rl.close();
}

async function run() {
  const smokeCheck = process.argv.includes('--smoke-check');
  if (!smokeCheck && (!process.stdin.isTTY || !process.stdout.isTTY)) {
    throw new Error('Use um terminal interativo para abrir e retomar a demonstração.');
  }
  assertLocalUrl(baseUrl);
  profileDir = fs.mkdtempSync(path.join(os.tmpdir(), profilePrefix));
  await startServerIfNeeded();

  if (smokeCheck) {
    await openIsolatedSession(true);
    const initialStorage = await context.pages()[0].evaluate(() => ({
      account: localStorage.getItem('amandoka-magicka.local-account'),
      characters: Object.keys(localStorage).filter(key => key.startsWith('amandoka-magicka.characters.')),
    }));
    if (initialStorage.account !== null || initialStorage.characters.length !== 0) {
      throw new Error('O perfil temporário não abriu limpo: dados de conta/personagem já existiam.');
    }
    await context.pages()[0].evaluate(() => localStorage.setItem('__v03_06_demo_probe__', 'retained'));
    await context.close();
    context = undefined;
    await openIsolatedSession(true);
    const recoveredMarker = await context.pages()[0].evaluate(() => localStorage.getItem('__v03_06_demo_probe__'));
    if (recoveredMarker !== 'retained') throw new Error('O perfil temporário não recuperou os dados após reabertura.');
    await context.pages()[0].evaluate(() => localStorage.removeItem('__v03_06_demo_probe__'));
    await context.close();
    context = undefined;
    console.log('V03_06_DEMO_ISOLATION_PASS: perfil novo limpo, persistência e retomada verificadas.');
    return;
  }

  while (!stopping) {
    await openIsolatedSession();
    await new Promise(resolve => context.once('close', resolve));
    context = undefined;
    if (stopping) break;
    const answer = (await rl.question('Janela fechada. Pressione Enter para reabrir e retomar; digite q para encerrar e apagar o perfil temporário: '))
      .trim().toLocaleLowerCase();
    if (answer === 'q') break;
  }
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    stopping = true;
    if (context) void context.close();
  });
}

run().catch(error => {
  console.error(error.message || error);
  process.exitCode = 1;
}).finally(cleanup);
