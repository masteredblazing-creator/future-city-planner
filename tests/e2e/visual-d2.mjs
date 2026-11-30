import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const file = resolve(process.env.FUTURE_CITY_VISUAL_FILE || 'dist/visual/prototype-d2.html');
const screenshots = process.env.FUTURE_CITY_VISUAL_SCREENSHOTS;
const executablePath = process.env.CHROMIUM_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.setOffline(true);
  await context.addInitScript(() => {
    for (const method of ['getItem', 'setItem', 'removeItem', 'clear']) {
      Storage.prototype[method] = () => { throw new Error('D2 touched browser storage'); };
    }
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(pathToFileURL(file).href);
  const canvas = page.locator('canvas');
  const tabs = page.getByRole('navigation', { name: '预设街景' }).getByRole('button');
  const settle = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const bitmap = () => canvas.evaluate((c) => c.toDataURL());
  assert.equal(await tabs.count(), 6);
  if (screenshots) await mkdir(screenshots, { recursive: true });
  const captures = new Set();
  for (let index = 0; index < 6; index++) {
    const tab = tabs.nth(index);
    await tab.click();
    await settle();
    assert.equal(await tab.getAttribute('aria-pressed'), 'true');
    captures.add(await bitmap());
    if (screenshots) await page.screenshot({ path: resolve(screenshots, `view-${index + 1}.png`) });
  }
  assert.equal(captures.size, 6, 'all six camera views are distinct');
  await tabs.nth(1).click();
  await settle();
  const box = await canvas.boundingBox();
  const fit = Math.min(box.width / 1192, box.height / 636) * .95;
  const scale = Math.max(fit, Math.min(1.84, fit * 2.55));
  const clickWorld = (x, y) => page.mouse.click(box.x + box.width / 2 + (x - 32) * scale, box.y + box.height / 2 + (y - 160) * scale);
  await clickWorld(32, 98);
  await page.getByTestId('selection').getByText('独栋住宅', { exact: true }).waitFor({ timeout: 3000 });
  await clickWorld(84, 135);
  await page.getByTestId('selection').getByText('红砖联排住宅', { exact: true }).waitFor({ timeout: 3000 });
  const first = await bitmap();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -160);
  await settle();
  assert.notEqual(await bitmap(), first, 'wheel zoom redraws the camera');
  const zoomed = await bitmap();
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 80, { steps: 10 });
  await page.mouse.up();
  await settle();
  assert.notEqual(await bitmap(), zoomed, 'drag pans the camera');

  const frames = await page.evaluate(async () => {
    const canvas = document.querySelector('canvas');
    const timings = [];
    for (let i = 0; i < 90; i++) {
      canvas.dispatchEvent(new WheelEvent('wheel', {
        deltaY: i % 2 ? 40 : -40, clientX: 720, clientY: 500, cancelable: true,
      }));
      const now = await new Promise(requestAnimationFrame);
      timings.push(now);
    }
    return timings.slice(1).map((time, i) => time - timings[i]).sort((a, b) => a - b);
  });
  const percentile = (fraction) => Number(frames[Math.floor(frames.length * fraction)].toFixed(1));
  console.log(`Desktop camera frame interval (89 intervals) p50 ${percentile(.5)}ms, p95 ${percentile(.95)}ms`);
  await page.setViewportSize({ width: 390, height: 740 });
  await tabs.nth(4).click();
  await settle();
  assert.equal(await tabs.nth(4).getAttribute('aria-pressed'), 'true');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no narrow-screen horizontal overflow');
  assert.deepEqual(errors, []);
  console.log('D2 offline preview, six cameras, picking, zoom, pan and narrow viewport passed.');
} finally {
  await browser.close();
}
