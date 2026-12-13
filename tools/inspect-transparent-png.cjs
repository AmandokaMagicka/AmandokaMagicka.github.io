const fs = require('node:fs');
const { chromium } = require('playwright');

(async () => {
  const file = process.argv[2];
  if (!file) throw new Error('Uso: node tools/inspect-transparent-png.cjs <arquivo.png>');
  const data = fs.readFileSync(file).toString('base64');
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent(`<img id="source" src="data:image/png;base64,${data}">`);
  const result = await page.evaluate(async () => {
    const image = document.querySelector('#source');
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let left = canvas.width, top = canvas.height, right = -1, bottom = -1, visible = 0;
    for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
      if (pixels[(y * canvas.width + x) * 4 + 3] <= 8) continue;
      visible++; left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y);
    }
    return { width: canvas.width, height: canvas.height, alphaPixelsAbove8: visible,
      bounds: right < 0 ? null : { left, top, right, bottom, width: right - left + 1, height: bottom - top + 1 } };
  });
  console.log(JSON.stringify({ file, ...result }));
  await browser.close();
})().catch((error) => { console.error(error); process.exitCode = 1; });
