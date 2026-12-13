const { chromium } = require('playwright');
const fs = require('node:fs/promises');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'artifacts', 'f5b-validation');
const sourceImage = path.join(root, 'docs/f5a-prototypes/classic-complete-face.png');

(async () => {
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1200 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('http://127.0.0.1:4321/dev/estudio-assets', { waitUntil: 'networkidle' });
  await page.locator('.body-select select').selectOption('miniature.body.humanoid-masculine');
  await page.getByRole('button', { name: 'Abrir ferramenta' }).click();
  const fileInput = page.locator('input[type=file][accept="image/png,image/jpeg,image/webp"]');
  await fileInput.setInputFiles(sourceImage);
  const canvas = page.locator('.normalizer-canvas-wrap canvas');
  await canvas.waitFor();
  await page.waitForFunction(() => document.querySelector('.normalizer-canvas-wrap canvas')?.width === 1254);
  const originalBox = await canvas.boundingBox();
  await page.evaluate((bounds) => {
    const lines = [];
    for (let source = 0; source <= 1200; source += 100) {
      const at = source / 1254 * 390;
      lines.push(`<path d="M${at} 0V390M0 ${at}H390"/>`);
      lines.push(`<text x="${at + 2}" y="12">${source}</text><text x="2" y="${at - 2}">${source}</text>`);
    }
    const overlay = document.createElement('div'); overlay.id = 'normalizer-grid';
    overlay.style.cssText = `position:fixed;pointer-events:none;z-index:9999;left:${bounds.x}px;top:${bounds.y}px;width:390px;height:390px`;
    overlay.innerHTML = `<svg width="390" height="390" viewBox="0 0 390 390"><g fill="none" stroke="#ff66ff77" stroke-width="1">${lines.filter(line => line.startsWith('<path')).join('')}</g><g fill="#fff" stroke="#100c16" stroke-width="2" paint-order="stroke" font="9px monospace">${lines.filter(line => line.startsWith('<text')).join('')}</g></svg>`;
    document.body.append(overlay);
  }, originalBox);
  await page.locator('.normalizer-canvas-wrap').screenshot({ path: path.join(output, 'source-classic-imported.png') });
  await page.evaluate(() => {
    const source = document.querySelector('.normalizer-canvas-wrap canvas'); const zoom = document.createElement('canvas');
    zoom.width = 630; zoom.height = 600; zoom.style.cssText = 'position:fixed;left:10px;top:10px;z-index:10000;border:2px solid magenta';
    zoom.getContext('2d').drawImage(source, 700, 750, 210, 200, 0, 0, 630, 600); document.body.append(zoom);
  });
  await page.locator('body').screenshot({ path: path.join(output, 'source-mouth-detail.png') });
  await page.evaluate(() => document.querySelector('body > canvas')?.remove());
  await page.evaluate(() => document.querySelector('#normalizer-grid')?.remove());

  const sourceMousePoint = async (x, y) => {
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox(); const size = await canvas.evaluate((el) => ({ width: el.width, height: el.height }));
    return { x: box.x + x / size.width * box.width, y: box.y + y / size.height * box.height };
  };
  const dragSource = async (x1, y1, x2, y2) => {
    const start = await sourceMousePoint(x1, y1); const end = await sourceMousePoint(x2, y2);
    await page.mouse.move(start.x, start.y); await page.mouse.down(); await page.mouse.move(end.x, end.y, { steps: 6 }); await page.mouse.up();
  };
  const clickSource = async (x, y) => { const point = await sourceMousePoint(x, y); await page.mouse.click(point.x, point.y); };
  await dragSource(700, 750, 910, 950);
  await page.getByRole('button', { name: 'Aplicar recorte' }).click();
  await page.locator('.normalizer-canvas-wrap canvas').waitFor();
  const cropped = page.locator('.normalizer-canvas-wrap canvas');
  await page.waitForFunction(() => { const canvas = document.querySelector('.normalizer-canvas-wrap canvas'); return canvas?.width === 210 && canvas?.height === 200; });
  const cropClick = async (x, y) => {
    await cropped.scrollIntoViewIfNeeded();
    const box = await cropped.boundingBox(); const size = await cropped.evaluate((el) => ({ width: el.width, height: el.height }));
    await page.mouse.click(box.x + x / size.width * box.width, box.y + y / size.height * box.height);
  };
  const cropPoint = async (x, y) => {
    await cropped.scrollIntoViewIfNeeded();
    const box = await cropped.boundingBox(); const size = await cropped.evaluate((el) => ({ width: el.width, height: el.height }));
    return { x: box.x + x / size.width * box.width, y: box.y + y / size.height * box.height };
  };
  const tool = page.locator('.normalizer-tools select').nth(1);
  await tool.selectOption('lip-mask');
  await page.locator('.normalizer-tools input[type=range]').nth(1).fill('8');
  const dragCrop = async (x1, y1, x2, y2) => { const start = await cropPoint(x1, y1); const end = await cropPoint(x2, y2); await page.mouse.move(start.x, start.y); await page.mouse.down(); await page.mouse.move(end.x, end.y, { steps: 6 }); await page.mouse.up(); };
  await dragCrop(38, 34, 98, 34);
  await dragCrop(98, 34, 158, 34);
  await dragCrop(82, 62, 109, 62);
  await dragCrop(109, 62, 136, 62);
  await page.locator('.normalizer-canvas-wrap').screenshot({ path: path.join(output, 'mouth-mask-selection.png') });
  await tool.selectOption('remove-background');
  await page.locator('.normalizer-tools input[type=range]').first().fill('28');
  await cropClick(24, 104);
  await tool.selectOption('erase');
  await page.locator('.normalizer-tools input[type=range]').nth(1).fill('26');
  await dragCrop(190, 0, 196, 130);
  await dragCrop(4, 150, 60, 165);
  await dragCrop(0, 170, 30, 195);
  await page.locator('.normalizer-canvas-wrap').screenshot({ path: path.join(output, 'mouth-after-region-removal.png') });
  await tool.selectOption('anchor-a'); await cropClick(95, 39);
  await tool.selectOption('anchor-b'); await cropClick(130, 170);
  await page.waitForFunction(() => document.querySelector('.transform-readout')?.textContent?.includes('Escala calculada'));
  await page.locator('.normalizer-output').screenshot({ path: path.join(output, 'mouth-registered-natural.png') });
  await page.locator('.normalizer-panel').screenshot({ path: path.join(output, 'lip-mask-editor-session.png') });
  const naturalPng = await page.locator('.normalizer-output').evaluate((canvas) => canvas.toDataURL('image/png'));
  await fs.writeFile(path.join(output, 'mouth-registered-natural-1024.png'), Buffer.from(naturalPng.split(',')[1], 'base64'));
  const [maskDownload] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar máscara 1024×1024' }).click()]);
  await maskDownload.saveAs(path.join(output, 'mouth-lip-color-mask-1024.png'));
  await page.getByRole('button', { name: 'Adicionar camada à prévia' }).click();
  const anchors = page.locator('.studio-preview-tools button').nth(4);
  if (await anchors.evaluate((button) => button.classList.contains('active'))) await anchors.click();
  await page.locator('.studio-stage').screenshot({ path: path.join(output, 'masculine-experimental-face-natural.png') });

  const portrait = page.locator('.studio-preview-tools button').filter({ hasText: 'Retrato' });
  await portrait.click();
  await page.waitForTimeout(180);
  await page.locator('.studio-stage').screenshot({ path: path.join(output, 'masculine-experimental-face-natural-portrait.png') });
  for (const [name, color] of [['red', '#c92843'], ['pink', '#df7896'], ['purple', '#783f9f'], ['black', '#201c23']]) {
    await page.locator('.lip-preview-controls select').selectOption(color);
    await page.waitForTimeout(80);
    await page.locator('.normalizer-output').screenshot({ path: path.join(output, `mouth-registered-${name}.png`) });
    const normalized = await page.locator('.normalizer-output').evaluate((canvas) => canvas.toDataURL('image/png'));
    await fs.writeFile(path.join(output, `mouth-registered-${name}-1024.png`), Buffer.from(normalized.split(',')[1], 'base64'));
    await page.locator('.studio-stage').screenshot({ path: path.join(output, `masculine-experimental-face-${name}-portrait.png`) });
  }

  const extractLayer = async (category, crop, removeSeed, sourceA, sourceB, eraseStrokes) => {
    await page.locator('.normalizer-tools select').first().selectOption(category);
    await fileInput.setInputFiles(sourceImage);
    await page.waitForFunction(() => document.querySelector('.normalizer-canvas-wrap canvas')?.width === 1254);
    await tool.selectOption('crop');
    await dragSource(crop.x, crop.y, crop.x + crop.width, crop.y + crop.height);
    await page.getByRole('button', { name: 'Aplicar recorte' }).click();
    const layerCanvas = page.locator('.normalizer-canvas-wrap canvas');
    await page.waitForTimeout(150);
    const normalizedCropSize = await layerCanvas.evaluate((el) => ({ width: el.width, height: el.height }));
    console.log('crop', category, JSON.stringify(normalizedCropSize));
    await tool.selectOption('remove-background');
    await page.locator('.normalizer-tools input[type=range]').first().fill('26');
    await cropClick(removeSeed.x, removeSeed.y);
    if (eraseStrokes.length) {
      await tool.selectOption('erase'); await page.locator('.normalizer-tools input[type=range]').nth(1).fill('24');
      for (const [x1, y1, x2, y2] of eraseStrokes) await dragCrop(x1, y1, x2, y2);
    }
    await tool.selectOption('anchor-a'); await cropClick(sourceA.x, sourceA.y);
    await tool.selectOption('anchor-b'); await cropClick(sourceB.x, sourceB.y);
    await page.waitForFunction(() => document.querySelector('.transform-readout')?.textContent?.includes('Escala calculada'));
    await page.locator('.normalizer-canvas-wrap').screenshot({ path: path.join(output, `${category}-extracted-source.png`) });
    const raw = await page.locator('.normalizer-output').evaluate((el) => el.toDataURL('image/png'));
    await fs.writeFile(path.join(output, `${category}-registered-1024.png`), Buffer.from(raw.split(',')[1], 'base64'));
    await page.getByRole('button', { name: 'Adicionar camada à prévia' }).click();
    await page.locator('.studio-stage').screenshot({ path: path.join(output, `masculine-preview-after-${category}.png`) });
  };
  await extractLayer('eyes', { x: 590, y: 545, width: 360, height: 175 }, { x: 190, y: 125 }, { x: 175, y: 45 }, { x: 265, y: 150 }, [[4, 45, 35, 120], [335, 45, 355, 135], [245, 130, 300, 164]]);
  await extractLayer('eyebrows', { x: 570, y: 470, width: 380, height: 130 }, { x: 180, y: 88 }, { x: 180, y: 50 }, { x: 190, y: 115 }, [[125, 105, 260, 128]]);
  await extractLayer('nose', { x: 760, y: 620, width: 165, height: 200 }, { x: 22, y: 90 }, { x: 90, y: 80 }, { x: 40, y: 180 }, [[18, 173, 125, 175], [60, 185, 100, 185]]);

  await page.locator('.normalizer-tools select').first().selectOption('mouth');
  await page.locator('.lip-preview-controls select').selectOption('natural');
  await page.locator('.studio-preview-tools button').filter({ hasText: 'Corpo inteiro' }).click();
  await page.waitForTimeout(180);
  await page.locator('.studio-stage').screenshot({ path: path.join(output, 'masculine-experimental-face-complete-body.png') });
  await page.locator('.studio-preview-tools button').filter({ hasText: 'Retrato' }).click();
  await page.waitForTimeout(180);
  await page.locator('.studio-stage').screenshot({ path: path.join(output, 'masculine-experimental-face-complete-portrait.png') });
  const colors = ['natural', 'red', 'pink', 'purple', 'black'];
  const images = await Promise.all(colors.map(async (name) => {
    const bytes = await fs.readFile(path.join(output, `masculine-experimental-face-${name}-portrait.png`));
    return `<figure><figcaption>${name}</figcaption><div><img src="data:image/png;base64,${bytes.toString('base64')}"></div></figure>`;
  }));
  const comparison = await browser.newPage({ viewport: { width: 2100, height: 760 }, deviceScaleFactor: 1 });
  await comparison.setContent(`<style>body{margin:0;padding:16px;background:#100c16;color:#f1e7d4;font:20px Georgia,serif}main{display:grid;grid-template-columns:repeat(5,1fr);gap:10px}figure{margin:0;border:1px solid #795886;background:#17111f;overflow:hidden}figcaption{text-align:center;padding:8px;text-transform:capitalize}figure div{height:680px;overflow:hidden;position:relative}img{position:absolute;width:800px;height:800px;max-width:none;left:50%;top:0;transform:translateX(-50%)}</style><main>${images.join('')}</main>`);
  await comparison.evaluate(async () => Promise.all([...document.images].map((image) => image.decode())));
  await comparison.screenshot({ path: path.join(output, 'mouth-color-comparison-portrait.png'), fullPage: true });
  await comparison.close();
  if (errors.length) throw new Error(`Chromium page errors: ${errors.join(' | ')}`);
  console.log(JSON.stringify({ errors, transform: await page.locator('.transform-readout').textContent(), status: await page.locator('.studio-error').textContent(), captures: await fs.readdir(output) }));
  await browser.close();
})().catch((error) => { console.error(error); process.exitCode = 1; });
