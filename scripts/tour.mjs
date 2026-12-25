import { chromium } from 'playwright-core';
import { existsSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const URL = process.argv[2] ?? 'http://localhost:5173/';
const OUT = process.argv[3] ?? 'shots/tour';
mkdirSync(OUT, { recursive: true });

const root = join(process.env.LOCALAPPDATA, 'ms-playwright');
const dir = readdirSync(root).filter((d) => d.startsWith('chromium-')).sort().pop();
const exe = join(root, dir, 'chrome-win64', 'chrome.exe');
if (!existsSync(exe)) throw new Error('chromium not found at ' + exe);

const browser = await chromium.launch({
  executablePath: exe,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

const problems = [];

async function scene(name, { w = 1440, h = 900, settle = 5000, drive }) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`${name}: ${m.text()}`));
  await page.goto(URL);
  await page.waitForTimeout(settle);
  if (drive) await page.evaluate(drive);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
  const fps = await page.evaluate(
    () =>
      new Promise((res) => {
        let n = 0;
        const t0 = performance.now();
        const f = () => (++n < 60 ? requestAnimationFrame(f) : res(Math.round((60 * 1000) / (performance.now() - t0))));
        requestAnimationFrame(f);
      }),
  );
  console.log(`${name}  fps ${fps}`);
  await page.close();
}

const hold = (sel, ms) => `(async()=>{
  const b = document.querySelector(${JSON.stringify(sel)});
  const o = { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, button: 0 };
  b.dispatchEvent(new PointerEvent('pointerdown', o));
  await new Promise(r => setTimeout(r, ${ms}));
  return 'held';
})()`;

const tap = (sel, after = 1500) => `(async()=>{
  const b = document.querySelector(${JSON.stringify(sel)});
  const o = { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, button: 0 };
  b.dispatchEvent(new PointerEvent('pointerdown', o));
  b.dispatchEvent(new PointerEvent('pointerup', o));
  b.click();
  await new Promise(r => setTimeout(r, ${after}));
  return 'tapped';
})()`;

// Hold the fast forward arrow, which is how the player makes time fly.
const fast = (ms) => hold('.fast', ms);

await scene('1-open', { settle: 4200 });
await scene('2-pour', { settle: 6000, drive: hold('[data-drink="coffee"]', 2600) });
await scene('3-inside', {
  settle: 6000,
  drive: `(async()=>{
    const b = document.querySelector('[data-drink="coffee"]');
    const o = { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, button: 0 };
    b.dispatchEvent(new PointerEvent('pointerdown', o));
    await new Promise(r => setTimeout(r, 2800));
    b.dispatchEvent(new PointerEvent('pointerup', o));
    const f = document.querySelector('.fast');
    f.dispatchEvent(new PointerEvent('pointerdown', o));
    await new Promise(r => setTimeout(r, 2600));
    f.dispatchEvent(new PointerEvent('pointerup', o));
    await new Promise(r => setTimeout(r, 1800));
    return 'coffee is in him';
  })()`,
});
await scene('4-run', { settle: 6000, drive: tap('.run', 4000) });
await scene('5-night', { settle: 6000, drive: fast(7000) });
await scene('6-flu', {
  settle: 6000,
  drive: `(async()=>{
    const o = { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, button: 0 };
    const fl = document.querySelector('.flu');
    fl.dispatchEvent(new PointerEvent('pointerdown', o));
    fl.dispatchEvent(new PointerEvent('pointerup', o));
    fl.click();
    await new Promise(r => setTimeout(r, 800));
    const f = document.querySelector('.fast');
    f.dispatchEvent(new PointerEvent('pointerdown', o));
    await new Promise(r => setTimeout(r, 9000));
    f.dispatchEvent(new PointerEvent('pointerup', o));
    await new Promise(r => setTimeout(r, 2200));
    return 'flu is running';
  })()`,
});
await scene('7-phone', { w: 390, h: 844, settle: 6000, drive: hold('[data-drink="juice"]', 2400) });

await browser.close();
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'no page errors');
