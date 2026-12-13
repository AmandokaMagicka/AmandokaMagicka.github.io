const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const folder = path.join(root, 'docs/f5-production-pack');
const captures = path.join(root, 'artifacts/f5-production-pack');
const bases = ['masculina', 'feminina', 'androgina'];

(async () => {
  const browser = await chromium.launch({ headless: true });
  await fs.mkdir(captures, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1500, height: 800 }, deviceScaleFactor: 1 });
  const cards = [];
  for (const name of bases) {
    const svg = await fs.readFile(path.join(folder, `${name}-molde-anatomico.svg`), 'utf8');
    const url = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
    const single = await browser.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
    await single.setContent(`<img style="display:block;width:1024px;height:1024px" src="${url}">`);
    await single.locator('img').evaluate((image) => image.decode());
    await single.screenshot({ path: path.join(captures, `${name}-molde-corpo-inteiro.png`) });
    const closeupSvg = svg.replace('width="1024" height="1024" viewBox="0 0 1024 1024"', 'width="1160" height="960" viewBox="380 0 290 240"');
    const closeup = await browser.newPage({ viewport: { width: 1160, height: 960 }, deviceScaleFactor: 1 });
    await closeup.setContent(`<img style="display:block;width:1160px;height:960px" src="data:image/svg+xml;base64,${Buffer.from(closeupSvg).toString('base64')}">`);
    await closeup.locator('img').evaluate((image) => image.decode());
    await closeup.screenshot({ path: path.join(captures, `${name}-molde-rosto-ampliado.png`) });
    await closeup.close();
    cards.push(`<figure><figcaption>Base ${name} · âncoras reais</figcaption><img src="${url}"></figure>`);
    await single.close();
  }
  await page.setContent(`<style>body{margin:18px;background:#140f19;color:#f3e9f3;font:18px Georgia,serif}main{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}figure{margin:0;border:1px solid #795886;padding:8px}figcaption{margin:0 0 8px;text-transform:capitalize}img{display:block;width:100%;height:auto}</style><main>${cards.join('')}</main>`);
  await page.locator('img').last().evaluate((image) => image.decode());
  await page.screenshot({ path: path.join(captures, 'prancha-moldes-3-bases.png'), fullPage: true });
  await browser.close();
  console.log(`Prancha e ampliações Chromium exportadas · ${pathToFileURL(captures).href}`);
})().catch((error) => { console.error(error); process.exitCode = 1; });
