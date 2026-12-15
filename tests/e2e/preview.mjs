import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { mountPagesFiles } from './pages-files.mjs';

const routed = !!process.env.FUTURE_CITY_PAGES_FILES;
const root = routed ? 'https://pages-test.invalid/future-city-planner/' : process.env.SITE_URL;
assert.ok(root?.startsWith('https://') && root.endsWith('/'));
const preview = root + 'preview/';
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
  const page = await browser.newPage({viewport:{width:1440,height:880}});
  page.setDefaultTimeout(12000);
  if (routed) await mountPagesFiles(page.context(),preview);
  const faults = [];
  page.on('pageerror', e => faults.push(e.message));
  const open = async (url, trial) => {
    const response = await page.goto(url);
    assert.equal(response.status(), 200);
    await page.locator('.map-canvas canvas').waitFor();
    assert.equal(await page.locator('.brand p').innerText(),trial ? '开发试玩' : '城市规划师');
    console.log('Loaded',url);
  };
  if (!routed) {
    await open(root,false);
    await open(root+'spatial-d32.html',false);
  }
  await open(preview,true);
  const keys = ['future-city:riverbanks','future-city:district-studio','future-city:d32:river-district-studio','future-city:mode'];
  await page.evaluate(keys=>keys.forEach(k=>localStorage.setItem(k,'protected')),keys);
  await page.reload();
  for(const [index, mode] of ['首关挑战','自由规划','空间规划'].entries()) {
    if(index===1) await page.getByRole('button',{name:mode}).click();
    if(index===2) await open(preview+'spatial-d32.html',true);
    await page.getByRole('button',{name:'运行一天'}).click();
    const snapshot = await page.evaluate(keys=>Object.fromEntries(keys.flatMap(k=>[k,'preview:'+k]).map(k=>[k,localStorage.getItem(k)])),keys);
    for(const k of keys) assert.equal(snapshot[k],'protected');
    assert.equal(JSON.parse(snapshot['preview:'+keys[index]]).day,1);
    if(index===1) assert.equal(snapshot['preview:future-city:mode'],'free');
    await page.reload();
    await page.getByTestId('simulation-day').filter({hasText:'第 1 天'}).waitFor();
    console.log(mode,'isolated save and reload OK');
  }
  // Check a real close-up after a fresh load. This is intentionally outside the
  // gameplay canvas so decorative scenery cannot receive construction input.
  await open(preview+'spatial-d32.html?view=oldtown',true);
  const surround = page.locator('.map-surround canvas');
  await page.waitForFunction(() => document.querySelector('.map-surround canvas')?.style.transform.includes('scale('));
  const transform = () => surround.evaluate(el=>el.style.transform);
  const before = await transform();
  assert.equal(await surround.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
  assert.equal(await page.locator('.map-canvas canvas').count(),1);
  const paint = () => page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  await paint();
  assert.ok(await surround.evaluate(el=>el.width > 1500 && el.height > 900));
  if (routed) {
    await page.screenshot({path:'dist/pages/riverfront.jpg',type:'jpeg',quality:91,animations:'disabled'});
  }
  await page.getByRole('button',{name:'缩小'}).click();
  assert.notEqual(await transform(),before);
  await page.getByRole('button',{name:'适应地图'}).click();
  await paint();
  if (routed) {
    await page.screenshot({path:'dist/pages/overview.jpg',type:'jpeg',quality:91,animations:'disabled'});
  }
  console.log('Riverfront glass, background tracking and overview OK');
  assert.deepEqual(faults,[]);
  if (routed) {
    await import('./studio.mjs');
    const {studioKit}=await import('../../scripts/studio-kit.mjs');
    await studioKit(browser);
  } else {
    await page.goto(preview+'spatial-d32.html?lab=atlas');
    await page.locator('.atlas-cards a').nth(1).click();
    await page.locator('.map-canvas canvas').waitFor();
    await page.getByRole('button',{name:'跟着建第一步'}).click();
    await page.getByRole('button',{name:'确认建造'}).click();
    await page.getByTestId('budget').filter({hasText:'86'}).waitFor();
    await page.getByRole('button',{name:'实验报告'}).click();
    await page.locator('dialog[open] table').getByText('50%',{exact:true}).first().waitFor();
    for(const [asset,prefix] of [['Guide.pdf','%PDF'],['Future-City.zip','PK']]){
      const response=await page.request.get(preview+asset);
      assert.equal(response.status(),200);
      assert.equal((await response.body()).subarray(0,prefix.length).toString(),prefix);
    }
    assert.deepEqual(faults,[]);
  }
} finally { await browser.close(); }
