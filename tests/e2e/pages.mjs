import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { mountPagesFiles, pagesFile } from './pages-files.mjs';

const dir = resolve('dist/pages');
const base = process.env.PAGES_BASE_PATH || '/future-city-planner/';
assert.match(base, /^\/(?:[A-Za-z0-9._-]+\/)*$/);
const routed = !!process.env.FUTURE_CITY_PAGES_FILES;
const output = await readdir(dir);
assert.deepEqual(output.sort(), ['assets','index.html','spatial-d32.html']);
const faults = [];
const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const file = await pagesFile(url.pathname,base);
  if (!file) {
    if (url.pathname === '/favicon.ico') return response.writeHead(204).end();
    faults.push(url.pathname);
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'content-type': file.contentType }).end(file.body);
});
if (!routed) await new Promise((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', ok); });
const site = routed ? `https://pages-test.invalid${base}` : `http://127.0.0.1:${server.address().port}${base}`;
const executablePath = process.env.CHROMIUM_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync);

function desktopRegression() {
  return new Promise((ok, fail) => {
    const { FUTURE_CITY_TEST_FILE: _ignore, ...env } = process.env;
    const child = spawn(process.execPath, ['tests/e2e/chromium.mjs'], {
      stdio: 'inherit', env: { ...env, FUTURE_CITY_TEST_URL: site },
    });
    child.once('error', fail);
    child.once('exit', (code) => code === 0 ? ok() : fail(new Error(`Chromium regression exited ${code}`)));
  });
}

async function checkMobile(engine, webKit = false) {
  const browser = await engine.launch(webKit ? {} : {executablePath});
  try {
    for (const viewport of [{width:1180,height:820},{width:390,height:844}]) {
      const context = await browser.newContext({ viewport, hasTouch:true, isMobile:true, deviceScaleFactor:2 });
      if (routed) await mountPagesFiles(context,site,(path)=>faults.push(path));
      const page = await context.newPage();
      page.setDefaultTimeout(7000);
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('response', (response) => { if (response.status() >= 400) errors.push(response.url()); });
      await page.goto(site);
      const map = page.getByTestId('city-map');
      const canvas = map.locator('canvas');
      await canvas.waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width);
      assert.equal(await canvas.evaluate((node) => getComputedStyle(node).touchAction), 'none');
      const fit = async () => {
        await page.getByRole('button',{name:'适应地图'}).tap();
        const b = await canvas.boundingBox();
        const z = Math.min((b.width - 18) / 1308, (b.height - 82) / 684);
        return (x,y) => ({ x:b.x+b.width/2+(x-y)*32*z, y:b.y+b.height/2+((x+y+1)*16-314)*z });
      };
      const pick = async (name) => {
        const drawer = page.getByRole('button',{name:'打开建设工具'});
        if (await drawer.isVisible()) await drawer.tap();
        await page.getByTestId(`tool-${name}`).tap();
      };
      const budget = (value) => page.getByTestId('budget').filter({hasText:new RegExp(`^${value}\\s*点$`)}).waitFor();
      let cell = await fit();
      const coords = cell(16,4);
      await pick('home_small');
      await page.touchscreen.tap(coords.x,coords.y);
      await budget(88);
      await pick('select');
      await page.touchscreen.tap(coords.x,coords.y);
      const detail = page.getByRole('button',{name:'打开地块信息'});
      if (await detail.isVisible()) await detail.tap();
      await page.getByRole('heading',{name:'小住宅',exact:true}).waitFor();
      await page.getByRole('button',{name:'旋转',exact:true}).tap();
      await page.getByRole('button',{name:'拆除 · 返还 6 点'}).tap();
      await budget(94);
      const close = page.getByRole('button',{name:'关闭地块信息'});
      if (await close.isVisible()) await close.tap();
      if (!webKit) {
        const cdp = await context.newCDPSession(page);
        const drag = async (start,end) => {
          await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
          for (let i=1;i<=8;i++) await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',
            touchPoints:[{x:start.x+(end.x-start.x)*i/8,y:start.y+(end.y-start.y)*i/8}]});
          await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        };
        cell = await fit();
        await pick('road');
        const start = cell(13,9), end = cell(15,9);
        await drag(start,end);
        await budget(90);
        await pick('select');
        const shifted = {x:end.x-28,y:end.y-24};
        await drag(end,shifted);
        await page.touchscreen.tap(shifted.x,shifted.y);
        if (await detail.isVisible()) await detail.tap();
        await page.getByRole('heading',{name:'道路端头',exact:true}).waitFor();
        if (await close.isVisible()) await close.tap();
      }
      const zoom = page.locator('.view-controls output');
      const formerZoom = await zoom.innerText();
      await page.getByRole('button',{name:'放大'}).tap();
      assert.notEqual(await zoom.innerText(), formerZoom);
      assert.equal(await page.evaluate(() => window.scrollY),0);
      await page.reload();
      await budget(webKit ? 94 : 90);
      await Promise.all([
        page.waitForURL((url) => url.pathname === base+'spatial-d32.html'),
        page.getByRole('link',{name:'空间规划'}).tap(),
      ]);
      await page.getByRole('button',{name:'D3.2 空间规划试验'}).waitFor();
      await canvas.waitFor();
      assert.deepEqual(errors,[]);
      await context.close();
      console.log(`${webKit ? 'WebKit' : 'Chromium'} touch ${viewport.width}×${viewport.height} at ${base}: passed`);
    }
  } finally { await browser.close(); }
}

try {
  const document = routed ? (await pagesFile(base,base)).body.toString('utf8') : await (await fetch(site)).text();
  const assets = [...document.matchAll(/(?:src|href)="([^"]*assets\/[^"]+)"/g)].map((match) => match[1]);
  assert.ok(assets.length >= 2);
  for (const asset of assets) {
    const url = new URL(asset,site);
    assert.ok(url.pathname.startsWith(base+'assets/'));
    assert.ok(routed ? await pagesFile(url.pathname,base) : (await fetch(url)).ok);
  }
  await desktopRegression();
  await checkMobile(chromium);
  if (process.env.FUTURE_CITY_WEBKIT === '1') await checkMobile(webkit,true);
  assert.deepEqual(faults,[]);
} finally { if (!routed) await new Promise((done)=>server.close(done)); }
