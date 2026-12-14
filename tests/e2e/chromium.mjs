import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { mountPagesFiles } from './pages-files.mjs';

const testPort = 5176;
const testFile = process.env.FUTURE_CITY_TEST_FILE;
const address = testFile ? pathToFileURL(resolve(testFile)).href
  : process.env.FUTURE_CITY_TEST_URL || `http://127.0.0.1:${testPort}`;
const server = testFile || process.env.FUTURE_CITY_TEST_URL ? undefined : spawn(process.execPath, [
  'node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(testPort), '--strictPort',
], { stdio: ['ignore', 'inherit', 'inherit'] });
const browserExecutable = process.env.CHROMIUM_PATH ||
  (process.platform === 'win32' ? [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ].find((candidate) => existsSync(candidate)) : undefined);

async function awaitServer() {
  if (process.env.FUTURE_CITY_PAGES_FILES) return;
  if (testFile) {
    assert.ok(existsSync(resolve(testFile)), 'Build the standalone page first');
    return;
  }
  for (let i = 0; i < 50; i++) {
    if (server?.exitCode !== null && server?.exitCode !== undefined) throw new Error('Vite exited before startup');
    try {
      if ((await fetch(address, { signal: AbortSignal.timeout(250) })).ok) return;
    } catch { /* server still starting */ }
    await wait(200);
  }
  throw new Error('Vite did not respond');
}

let browser;
try {
  await awaitServer();
  browser = await chromium.launch({ executablePath: browserExecutable, headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 880 }, hasTouch: true });
  if (process.env.FUTURE_CITY_PAGES_FILES) await mountPagesFiles(page.context(), address);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(address);
  const map = page.getByTestId('city-map');
  await map.locator('canvas').waitFor();
  const screenshots = process.env.FUTURE_CITY_SCREENSHOTS;
  const capture = async (name) => {
    if (!screenshots) return;
    await mkdir(screenshots, { recursive: true });
    await page.screenshot({ path: resolve(screenshots, name), animations: 'disabled' });
  };
  const budget = async (expected) => {
    await page.waitForFunction((value) => parseInt(document.querySelector('[data-testid="budget"]').textContent, 10) === value, expected);
  };
  const pickTool = (id) => page.getByTestId(`tool-${id}`).click();
  const fit = async () => {
    await page.getByRole('button', { name: '适应地图' }).click();
    const box = await map.boundingBox();
    const zoom = Math.min((box.width - 18) / 1308, (box.height - 82) / 684);
    return (x, y) => ({
      x: box.x + box.width / 2 + (x - y) * 32 * zoom,
      y: box.y + box.height / 2 + ((x + y + 1) * 16 - 314) * zoom,
    });
  };
  let point = await fit();
  async function inspect(x, y, name) {
    const selected = point(x, y);
    await page.mouse.click(selected.x, selected.y);
    await page.getByRole('complementary', { name: '地块信息' }).getByRole('heading', { name, exact: true }).waitFor();
  }
  async function clickCell(x, y) {
    const p = point(x, y);
    await page.mouse.click(p.x, p.y);
  }
  async function drag(from, to) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await page.mouse.up();
  }

  await budget(100);
  await capture('01-initial.png');
  const banks = page.getByTestId('bank-connectivity');
  const feedback = page.getByTestId('map-feedback');
  const bridgePanel = page.getByRole('complementary', { name: '地块信息' });
  const assertBanks = async (connected) => {
    await banks.filter({ hasText: connected ? '两岸道路已连通' : '两岸道路未连通' }).waitFor();
  };
  await assertBanks(false);
  await pickTool('bridge');
  await clickCell(9, 9);
  await feedback.filter({ hasText: '只能在标出的北桥位或南桥位建桥' }).waitFor();
  await budget(100);
  const north = point(9, 8);
  await page.mouse.move(north.x, north.y);
  await feedback.filter({ hasText: '北桥位 · 可建桥 · 两端已接路 · 34 点' }).waitFor();
  await capture('05-bridge-preview.png');
  await page.mouse.click(north.x, north.y);
  await assertBanks(true);
  await budget(66);
  await feedback.filter({ hasText: '此桥位已建桥' }).waitFor();
  await page.mouse.click(north.x, north.y);
  await budget(66);
  await pickTool('select');
  await inspect(10, 8, '北桥');
  assert.match(await bridgePanel.innerText(), /已贯通/);
  assert.equal(await bridgePanel.getByText('已接路', { exact: true }).count(), 2);
  await capture('06-bridge-connected.png');
  await inspect(7, 8, 'T 字路口');
  await page.getByRole('button', { name: '撤销' }).click();
  await assertBanks(false);
  await budget(100);
  await inspect(7, 8, '直线道路');
  await page.getByRole('button', { name: '重做' }).click();
  await assertBanks(true);
  await page.reload();
  await map.locator('canvas').waitFor();
  await assertBanks(true);
  await budget(66);
  point = await fit();
  await inspect(8, 8, '北桥');
  await page.getByRole('button', { name: '拆除桥梁 · 返还 17 点' }).click();
  await assertBanks(false);
  await budget(83);
  await inspect(9, 8, '河流');
  await inspect(8, 8, '河岸缓冲带');
  await page.getByRole('button', { name: '撤销' }).click();
  await assertBanks(true);
  await budget(66);
  const challengeKey = process.env.PAGES_BASE_PATH?.endsWith('/preview/') ? 'preview:future-city:riverbanks' : 'future-city:riverbanks';
  await page.evaluate(key => localStorage.removeItem(key), challengeKey);
  await page.reload();
  await map.locator('canvas').waitFor();
  await budget(100);
  point = await fit();

  await inspect(4, 10, '社区学校');
  await inspect(8, 11, '河岸缓冲带');
  await inspect(10, 11, '河流');
  await pickTool('road');
  await drag(point(13, 9), point(15, 9));
  await budget(96);
  await pickTool('home_row');
  await clickCell(14, 8);
  await budget(74);
  await clickCell(15, 8);
  await budget(74);
  await clickCell(9, 9);
  await budget(74);
  await pickTool('select');
  await inspect(15, 8, '联排住宅');
  assert.match(await page.getByRole('complementary', { name: '地块信息' }).innerText(), /2 × 1 格/);
  await capture('02-row-house.png');
  await page.getByRole('button', { name: '旋转', exact: true }).click();
  await page.getByText('此处已有道路', { exact: true }).waitFor();
  await budget(74);
  await page.getByRole('button', { name: '撤销' }).click();
  await budget(96);
  await page.getByRole('button', { name: '重做' }).click();
  await budget(74);
  await pickTool('home_row');
  await page.keyboard.press('r');
  await clickCell(16, 4);
  await budget(52);
  await pickTool('select');
  await inspect(16, 5, '联排住宅');
  assert.match(await page.getByRole('complementary', { name: '地块信息' }).innerText(), /1 × 2 格/);
  await page.getByRole('button', { name: '旋转', exact: true }).click();
  await inspect(17, 4, '联排住宅');
  await budget(52);

  const school = point(4, 10);
  await page.mouse.move(school.x, school.y);
  await page.mouse.wheel(0, -120);
  await page.waitForFunction(() => document.querySelector('[data-testid="map-feedback"]')?.textContent?.includes('4, 10'));
  await page.mouse.click(school.x, school.y);
  await page.getByRole('heading', { name: '社区学校', exact: true }).waitFor();
  await drag(school, { x: school.x + 35, y: school.y + 27 });
  await page.mouse.click(school.x + 35, school.y + 27);
  await page.getByRole('heading', { name: '社区学校', exact: true }).waitFor();

  await page.reload();
  await map.locator('canvas').waitFor();
  await budget(52);
  point = await fit();
  await inspect(17, 4, '联排住宅');
  await inspect(15, 9, '道路端头');
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), challengeKey);
  assert.equal(saved.schemaVersion, 3);
  assert.equal(saved.scenarioId, 'two-riverbank-communities');
  if (screenshots) {
    await pickTool('road');
    const start = point(15, 9);
    const end = point(18, 9);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 8 });
    await page.getByTestId('map-feedback').filter({ hasText: '6 点' }).waitFor();
    await capture('03-road-preview.png');
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await budget(52);
  }
  await pickTool('demolish');
  await clickCell(17, 4);
  await budget(63);
  await clickCell(15, 9);
  await budget(64);
  await pickTool('select');
  await inspect(14, 9, '道路端头');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '打开建设工具' }).click();
  await pickTool('browse');
  assert.equal(await page.getByRole('button', { name: '打开建设工具' }).getAttribute('aria-expanded'), 'false');
  await page.getByRole('button', { name: '打开地块信息' }).click();
  await page.getByRole('complementary', { name: '地块信息' }).waitFor();
  await page.getByRole('button', { name: '关闭地块信息' }).click();
  await capture('04-mobile.png');
  await page.getByRole('button', { name: '适应地图' }).scrollIntoViewIfNeeded();
  point = await fit();
  assert.ok((await map.boundingBox()).width > 300);
  await page.getByRole('button', { name: '打开建设工具' }).click();
  await pickTool('bridge');
  const south = point(9, 11);
  await page.touchscreen.tap(south.x, south.y);
  await assertBanks(true);
  await budget(30);
  await page.getByRole('button', { name: '打开地块信息' }).click();
  await page.getByRole('button', { name: '建设北桥位' }).waitFor();
  assert.ok(await page.getByRole('button', { name: '建设北桥位' }).isDisabled());
  await page.getByText('建设点不足', { exact: true }).waitFor();

  await page.setViewportSize({ width: 1440, height: 880 });
  await page.reload();
  await map.locator('canvas').waitFor();
  await page.getByRole('button', { name: '重开首关' }).click();
  await page.getByRole('button', { name: '确认重开' }).click();
  await budget(100);
  point = await fit();
  await page.getByRole('button', { name: '城市分析' }).click();
  assert.ok(await page.getByRole('button', { name: '提交规划' }).isDisabled());
  await page.getByRole('button', { name: '查看方案评价' }).click();
  await page.getByRole('dialog', { name: '城市规划评价' }).waitFor();
  await page.getByRole('button', { name: '返回工作台' }).click();
  await page.getByRole('button', { name: '学校图层' }).click();
  await pickTool('road');
  await drag(point(14, 9), point(15, 9));
  await budget(96);
  await pickTool('home_row');
  await clickCell(13, 8);
  await clickCell(15, 8);
  await budget(52);
  await pickTool('select');
  await inspect(13, 8, '联排住宅');
  await bridgePanel.getByText(/近处有学校，道路不通/).waitFor();
  await capture('c-01-school-disconnected.png');
  await pickTool('bridge');
  await clickCell(9, 8);
  await assertBanks(true);
  await budget(18);
  for (const day of [1, 2, 3]) {
    await page.getByRole('button', { name: '运行一天' }).click();
    const report = page.getByRole('dialog', { name: `第 ${day} 天 · 城市运行结果` });
    await report.waitFor();
    await report.getByRole('heading', { name: '住宅变化原因' }).waitFor();
    if (day === 1) await capture('c-02-round-report.png');
    await page.getByRole('button', { name: '返回工作台' }).click();
  }
  await page.getByTestId('mission-progress').filter({ hasText: '6 / 6 达成' }).waitFor();
  await page.getByText('36 / 32 人', { exact: true }).waitFor();
  await capture('c-03-mission-ready.png');
  await page.getByRole('button', { name: '提交规划' }).click();
  const evaluation = page.getByRole('dialog', { name: '首关完成 · 规划评价' });
  await evaluation.getByText('同人口无桥', { exact: true }).waitFor();
  await evaluation.getByText('58 / 58 · 100%', { exact: true }).waitFor();
  await capture('c-04-evaluation.png');
  await page.getByRole('button', { name: '返回工作台' }).click();
  await page.reload();
  await map.locator('canvas').waitFor();
  await page.getByTestId('simulation-day').filter({ hasText: '第 3 天' }).waitFor();
  await assertBanks(true);
  await page.getByRole('button', { name: '城市分析' }).click();
  await page.getByTestId('mission-progress').filter({ hasText: '已通关' }).waitFor();
  await page.getByRole('button', { name: '查看通关评价' }).click();
  await evaluation.waitFor();
  await page.keyboard.press('Escape');
  await evaluation.waitFor({ state: 'hidden' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '回合报告' }).click();
  await page.getByRole('dialog', { name: '第 3 天 · 城市运行结果' }).waitFor();
  await capture('c-05-mobile-round.png');
  await page.getByRole('button', { name: '返回工作台' }).click();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await page.setViewportSize({ width: 1440, height: 880 });
  await page.getByRole('button', { name: '自由规划', exact: true }).click();
  await page.getByRole('heading', { name: '滨河城市规划区' }).waitFor();
  await budget(920);
  await assertBanks(false);
  await capture('d-01-free-overview.png');
  await page.getByRole('combobox', { name: '定位街区' }).selectOption('北湾老城');
  await capture('d-02-architecture.png');
  await pickTool('bridge');
  await page.getByRole('button', { name: '建设北湾桥位' }).click();
  await assertBanks(true);
  await budget(886);
  await page.getByRole('button', { name: '城市分析' }).click();
  for (const layer of ['道路可达性', '公共设施服务', '生态保护', '城市韧性']) {
    const toggle = page.getByRole('button', { name: new RegExp(layer) });
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
    await page.getByRole('status').filter({ hasText: layer }).waitFor();
    if (layer === '生态保护') await capture('d-03-ecology.png');
    if (layer === '城市韧性') await capture('d-04-resilience.png');
  }
  await page.reload();
  await page.getByRole('heading', { name: '滨河城市规划区' }).waitFor();
  await budget(886);
  await page.getByRole('button', { name: '首关挑战', exact: true }).click();
  await budget(18);
  await page.getByTestId('simulation-day').filter({ hasText: '第 3 天' }).waitFor();
  await page.getByRole('button', { name: /城市韧性/ }).click();
  await page.getByRole('status').filter({ hasText: '城市韧性' }).waitFor();
  await page.getByRole('button', { name: /城市韧性/ }).filter({ hasText: '37.9%' }).waitFor();
  await capture('d-05-stress-demonstration.png');
  assert.deepEqual(errors, []);
  console.log('Chromium passed: original interactions, complete first level, independent free-planning save, district navigation and all four analysis layers.');
} finally {
  await browser?.close();
  server?.kill();
}
