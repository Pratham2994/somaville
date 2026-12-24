// Usage: node scripts/shot.mjs "<url>" out.png [waitMs=2500] [width=1100] [height=900] ["js to run before the shot"]
import { chromium } from 'playwright-core';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const [url, out, wait = '2500', w = '1100', h = '900', js] = process.argv.slice(2);
const root = join(process.env.LOCALAPPDATA, 'ms-playwright');
const dir = readdirSync(root).filter((d) => d.startsWith('chromium-')).sort().pop();
const exe = join(root, dir, 'chrome-win64', 'chrome.exe');
if (!existsSync(exe)) throw new Error('chromium not found at ' + exe);

const browser = await chromium.launch({
  executablePath: exe,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
await page.goto(url);
await page.waitForTimeout(+wait);
if (js) {
  const r = await page.evaluate(js);
  if (r !== undefined) console.log('js result:', JSON.stringify(r));
  await page.waitForTimeout(800);
}
await page.screenshot({ path: out });
const fps = await page.evaluate(
  () =>
    new Promise((res) => {
      let n = 0;
      const t0 = performance.now();
      const f = () => (++n < 60 ? requestAnimationFrame(f) : res(Math.round((60 * 1000) / (performance.now() - t0))));
      requestAnimationFrame(f);
    }),
);
console.log('fps', fps);
for (const l of logs.slice(0, 20)) console.log(l);
await browser.close();
