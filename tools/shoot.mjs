// Renders every installed car in a headless browser and saves preview images,
// so each deploy can be checked without opening it by hand.
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import { chromium } from 'playwright';

const root = path.resolve(process.argv[2] || '_site');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.md': 'text/markdown' };
const server = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try {
    const data = await fs.readFile(path.join(root, p === '/' ? 'index.html' : p));
    res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' });
    res.end(data);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}/`;
const out = path.join(root, 'previews');
await fs.mkdir(out, { recursive: true });
const index = JSON.parse(await fs.readFile(path.join(root, 'models/index.json'), 'utf8'));
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
const report = {};
const ready = (page) => page.waitForFunction(() => window.studio && window.studio.ready === true, null, { timeout: 180000 });

for (const id of Object.keys(index)) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  try {
    await page.goto(base + '#' + id);
    await ready(page);
    await page.evaluate(() => window.studio.view('quarter'));
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(out, `${id}.png`) });
    await page.evaluate(() => { window.studio.set({ paint: 'red', spoiler: 'wing', rack: true, tint: 'dark' }); window.studio.view('rear'); });
    await ready(page);
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(out, `${id}-rear.png`) });
    await page.evaluate(() => { window.studio.set({ spoiler: 'lip', rack: false }); window.studio.view('side'); });
    await ready(page);
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(out, `${id}-side.png`) });
    report[id] = await page.evaluate(() => window.studio.info());
  } catch (err) {
    report[id] = { error: String(err) };
    await page.screenshot({ path: path.join(out, `${id}-error.png`) }).catch(() => {});
  }
  report[id].console = errors.slice(0, 8);
  await page.close();
}
const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
await phone.goto(base + '#model-y');
await ready(phone).catch(() => {});
await phone.evaluate(() => window.studio.view('quarter')).catch(() => {});
await phone.waitForTimeout(600);
await phone.screenshot({ path: path.join(out, 'phone.png') });
await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
await browser.close();
server.close();
console.log(JSON.stringify(report, null, 2));
