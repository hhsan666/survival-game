// Approximates the judge's view of the screenshots: the cover fitted inside 768×480 on top and the others in
// a row of smaller cells beneath, plus each shot shrunk to 512×320, so small text and thin lines can be checked.
//   node tools/contact-sheet.cjs <screenshots dir> <out dir>
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

(async () => {
  const dir = path.resolve(process.argv[2] ?? 'screenshots');
  const out = path.resolve(process.argv[3] ?? 'tools/out');
  fs.mkdirSync(out, { recursive: true });
  const files = fs.readdirSync(dir).filter((f) => /\.(jpe?g|png)$/i.test(f) && !f.startsWith('.')).sort();
  const urls = files.map((f) => `data:image/${f.endsWith('png') ? 'png' : 'jpeg'};base64,${fs.readFileSync(path.join(dir, f)).toString('base64')}`);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 800, height: 700 } });
  await page.setContent('<canvas id="c"></canvas>');
  const result = await page.evaluate(async (list) => {
    const load = (u) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = u; });
    const imgs = await Promise.all(list.map(load));
    const sheet = document.createElement('canvas');
    const cell = imgs.length > 1 ? 768 / (imgs.length - 1) : 768;
    sheet.width = 768;
    sheet.height = 480 + (imgs.length > 1 ? Math.round(cell * 0.625) : 0);
    const g = sheet.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, sheet.width, sheet.height);
    const fit = (img, x, y, w, h) => {
      const k = Math.min(w / img.width, h / img.height, 1);
      g.drawImage(img, x + (w - img.width * k) / 2, y + (h - img.height * k) / 2, img.width * k, img.height * k);
    };
    fit(imgs[0], 0, 0, 768, 480);
    imgs.slice(1).forEach((img, i) => fit(img, i * cell, 480, cell, cell * 0.625));
    const small = imgs.map((img) => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 320;
      c.getContext('2d').drawImage(img, 0, 0, 512, 320);
      return c.toDataURL('image/png');
    });
    return { sheet: sheet.toDataURL('image/jpeg', 0.85), small };
  }, urls);
  fs.writeFileSync(path.join(out, 'contact-sheet.jpg'), Buffer.from(result.sheet.split(',')[1], 'base64'));
  result.small.forEach((u, i) => fs.writeFileSync(path.join(out, `small-${files[i].replace(/\.\w+$/, '')}.png`), Buffer.from(u.split(',')[1], 'base64')));
  console.log(`contact sheet and ${files.length} small shots in ${out}`);
  await browser.close();
})();
