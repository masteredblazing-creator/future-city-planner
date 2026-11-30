import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { createSession } from '../../src/application/session.ts';
import { decode, encode } from '../../src/persistence/save.ts';
import { D3_SAVE_KEY } from '../../src/rendering/isometric/assets.ts';

const file = resolve(process.env.FUTURE_CITY_D3_FILE || 'dist/d3/prototype-d3.html');
const legacyFile = resolve(process.env.FUTURE_CITY_TEST_FILE || 'dist/prototype-a.html');
const screenshots = process.env.FUTURE_CITY_D3_SCREENSHOTS;
const executablePath = process.env.CHROMIUM_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true });

function measureZoom(canvas) {
  return canvas.evaluate(async (element) => {
    const {x,y,width,height} = element.getBoundingClientRect();
    const center = {clientX:x+width/2,clientY:y+height/2,bubbles:true,cancelable:true};
    const intervals = [];
    let previous;
    for (let i=0;i<121;i++) {
      const now = await new Promise(requestAnimationFrame);
      if (previous !== undefined) intervals.push(now-previous);
      previous=now;
      element.dispatchEvent(new WheelEvent('wheel',{...center,deltaY:i%2?-60:60}));
    }
    intervals.sort((a,b)=>a-b);
    return {frames:intervals.length,p50:intervals[Math.floor(intervals.length*.5)],p95:intervals[Math.floor(intervals.length*.95)]};
  });
}

try {
  const context = await browser.newContext({ viewport:{ width:1600,height:920 },offline:true });
  await context.addInitScript(() => {
    const originalGet = Storage.prototype.getItem;
    const originalSet = Storage.prototype.setItem;
    const protectedKeys = ['future-city:riverbanks','future-city:district-studio','future-city:mode'];
    const unexpected = [];
    window.readD3StorageAudit = () => ({unexpected, values:protectedKeys.map((key)=>originalGet.call(localStorage,key))});
    for (const key of protectedKeys) if (originalGet.call(localStorage,key) === null) originalSet.call(localStorage,key,`protected:${key}`);
    Storage.prototype.getItem = function (key) {
      if (protectedKeys.includes(key)) unexpected.push(['read',key]);
      return originalGet.call(this,key);
    };
    Storage.prototype.setItem = function (key,value) {
      if (protectedKeys.includes(key)) unexpected.push(['write',key]);
      return originalSet.call(this,key,value);
    };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(6500);
  const errors = [];
  page.on('pageerror',(error)=>errors.push(error.message));
  await page.goto(pathToFileURL(file).href);
  const map = page.getByTestId('city-map');
  const focus = page.getByRole('button',{name:'D3 市心滨河测试区'});
  const panel = page.getByRole('complementary',{name:'地块信息'});
  const feedback = page.getByTestId('map-feedback');
  const bank = page.getByTestId('bank-connectivity');
  const canvas = map.locator('canvas');
  await canvas.waitFor();
  const model = createSession(undefined,'free');
  const toCell = (xy) => ({x:xy[0],y:xy[1]});
  const settle = () => page.evaluate(() => new Promise((done)=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  const align = async () => {
    await focus.click();
    await settle();
    const box = await canvas.boundingBox();
    const zoom = Math.min(1.10,box.width/720);
    return ([x,y]) => ({x:box.x+box.width/2+((x-y)*32+32)*zoom,
      y:box.y+box.height/2+((x+y+1)*16-640)*zoom});
  };
  let point = await align();
  const capture = async (name) => {
    if (!screenshots) return;
    await mkdir(screenshots,{recursive:true});
    await settle();
    await page.screenshot({path:resolve(screenshots,`${name}.png`),animations:'disabled'});
  };
  const pick = (id) => page.getByTestId(`tool-${id}`).click();
  const click = async (xy) => {
    const p = point(xy);
    await page.mouse.click(p.x,p.y);
  };
  const inspect = async (xy,name) => {
    await click(xy);
    await panel.getByRole('heading',{name,exact:true}).waitFor();
  };
  const drag = async (start,end) => {
    const a=point(start), b=point(end);
    await page.mouse.move(a.x,a.y);
    await page.mouse.down();
    await page.mouse.move(b.x,b.y,{steps:10});
    await page.mouse.up();
  };
  const snapshot = async () => {
    const expected = encode(model.get().city);
    await page.waitForFunction(({key,expected})=>localStorage.getItem(key)===expected,{key:D3_SAVE_KEY,expected});
    await page.getByTestId('budget').filter({hasText:new RegExp(`^${model.get().city.budget}\\s*点$`)}).waitFor();
  };
  const commit = async (command) => {
    assert.equal(model.commit(command).ok,true);
    await snapshot();
  };
  const history = async (undo, name=undo?'撤销':'重做') => {
    await page.getByRole('button',{name,exact:true}).click();
    if(undo) model.undo();
    else model.redo();
    await snapshot();
  };
  async function build(kind, at, facing=0) {
    await pick(kind);
    for(let i=0;i<facing;i++) await page.keyboard.press('r');
    await click(at);
    await commit({type:'build',kind,anchor:toCell(at),facing});
  }

  await page.getByText(/40 × 40 格/).waitFor();
  await bank.filter({hasText:'两岸道路未连通'}).waitFor();
  assert.equal(await page.evaluate((key)=>localStorage.getItem(key),D3_SAVE_KEY),null);
  await capture('01-city-centre');
  await pick('road');
  await drag([24,22],[27,22]);
  await commit({type:'roads',cells:[[24,22],[25,22],[26,22],[27,22]].map(toCell)});
  await drag([24,22],[24,24]);
  await commit({type:'roads',cells:[[24,22],[24,23],[24,24]].map(toCell)});
  await pick('select');
  await inspect([24,22],'弯道路口');
  await inspect([27,22],'T 字路口');
  await capture('02-road-corner-and-junction');
  await history(true);
  await history(false);
  await build('home_small',[22,19]);
  await build('home_small',[23,19]);
  await build('home_row',[25,23]);
  await pick('select');
  await inspect([26,23],'联排住宅');
  assert.match(await panel.innerText(),/2 × 1 格/);
  await capture('03-row-built-two-cell-selection');
  await history(true);
  await inspect([26,23],'自然草地');
  await history(false);
  await inspect([25,23],'联排住宅');
  await page.getByRole('button',{name:'旋转',exact:true}).click();
  await commit({type:'rotate',id:model.get().index.occupancy.get('25,23').id});
  await inspect([25,24],'联排住宅');
  assert.match(await panel.innerText(),/1 × 2 格/);
  assert.equal(model.get().index.occupancy.get('25,24').facing,1);
  await capture('04-row-rotated-entrance');
  await pick('demolish');
  await click([25,24]);
  await commit({type:'demolish',cell:toCell([25,24])});
  await history(true);
  await history(false);
  await build('home_row',[25,23],1);
  await build('shop_local',[23,21],2);
  await build('school_local',[26,19]);
  await build('park_local',[29,21],2);
  await pick('demolish');
  await click([24,24]);
  await commit({type:'demolish',cell:toCell([24,24])});
  await history(true);
  await pick('bridge');
  const bridgePoint = point([18,20]);
  await page.mouse.move(bridgePoint.x,bridgePoint.y);
  await feedback.filter({hasText:'市心桥位 · 可建桥'}).waitFor();
  await capture('05-centre-bridge-preview');
  await click([18,20]);
  await commit({type:'bridge',cell:toCell([18,20])});
  await bank.filter({hasText:'两岸道路已连通'}).waitFor();
  await pick('select');
  await inspect([18,20],'市心桥');
  await capture('06-bridge-and-quays');
  await pick('demolish');
  await click([18,20]);
  await commit({type:'demolish',cell:toCell([18,20])});
  await bank.filter({hasText:'两岸道路未连通'}).waitFor();
  await history(true);
  await bank.filter({hasText:'两岸道路已连通'}).waitFor();

  await page.getByRole('button',{name:'运行一天'}).click();
  model.advanceDay();
  await snapshot();
  await page.getByRole('dialog',{name:'第 1 天 · 城市运行结果'}).waitFor();
  await page.getByRole('button',{name:'返回工作台'}).click();
  await page.reload();
  await canvas.waitFor();
  await page.getByText('已恢复本地进度',{exact:true}).waitFor();
  await snapshot();
  point = await align();
  await inspect([25,24],'联排住宅');
  await bank.filter({hasText:'两岸道路已连通'}).waitFor();
  const saved = await page.evaluate((key)=>localStorage.getItem(key),D3_SAVE_KEY);
  const loaded = decode(saved,'free');
  assert.equal(loaded.day,1);
  assert.deepEqual(loaded,model.get().city);
  assert.doesNotMatch(saved,/d3-architecture|home-courtyard|Asset ID/);
  assert.equal(await page.evaluate(()=>localStorage.length),4);
  assert.deepEqual(await page.evaluate(()=>window.readD3StorageAudit()), {
    unexpected: [], values:['protected:future-city:riverbanks','protected:future-city:district-studio','protected:future-city:mode'],
  });
  const simulation = model.get().simulation;
  const population = page.getByTestId('population');
  assert.match(await population.innerText(),new RegExp(`${simulation.population}\\s*/\\s*${simulation.capacity}`));
  const indicatorNames = ['道路可达性','公共设施服务','生态保护','城市韧性'];
  const indicators = [];
  await page.getByRole('button',{name:'城市分析'}).click();
  for (const name of indicatorNames) {
    const layer = page.getByRole('button',{name:new RegExp(name)});
    indicators.push(await layer.innerText());
    await layer.click();
    await page.getByRole('status').filter({hasText:name}).waitFor();
    await layer.click();
  }
  await page.getByRole('button',{name:'查看方案评价'}).click();
  const rating = await page.getByRole('dialog',{name:'城市规划评价'}).innerText();
  await page.getByRole('button',{name:'返回工作台'}).click();
  await pick('select');
  await inspect([29,21],'社区公园');
  await capture('07-park-school-and-restored-district');
  const detail = point([25,22]);
  await page.mouse.move(detail.x,detail.y);
  await page.mouse.wheel(0,-120);
  await page.mouse.wheel(0,-120);
  await capture('09-east-bank-close-up');

  await page.getByRole('button',{name:'适应地图'}).click();
  await capture('08-full-40x40');
  const benchmark = await measureZoom(canvas);
  await focus.click();
  const crop = point([19,20]);
  await page.mouse.move(crop.x,crop.y);
  await page.mouse.wheel(0,-120);
  await settle();
  const beforeDrag = point([29,21]);
  await focus.click();
  await drag([19,20],[20,20]);
  const {x,y}=point([20,20]);
  await page.mouse.click(beforeDrag.x+x-crop.x,beforeDrag.y+y-crop.y);
  await panel.getByRole('heading',{name:'社区公园',exact:true}).waitFor();
  assert.equal(await canvas.count(),1);
  assert.deepEqual(errors,[]);

  const legacyContext = await browser.newContext({viewport:{width:1600,height:920},offline:true});
  await legacyContext.addInitScript((copy) => {
    localStorage.setItem('future-city:mode','free');
    localStorage.setItem('future-city:district-studio',copy);
  },saved);
  const legacy = await legacyContext.newPage();
  await legacy.goto(pathToFileURL(legacyFile).href);
  await legacy.getByText('已恢复本地进度',{exact:true}).waitFor();
  assert.equal(await legacy.getByTestId('population').innerText(),await population.innerText());
  assert.equal(await legacy.getByTestId('budget').innerText(),await page.getByTestId('budget').innerText());
  assert.equal(await legacy.getByTestId('bank-connectivity').innerText(),await bank.innerText());
  await legacy.getByRole('button',{name:'城市分析'}).click();
  for (const [i,name] of indicatorNames.entries()) {
    assert.equal(await legacy.getByRole('button',{name:new RegExp(name)}).innerText(),indicators[i]);
  }
  await legacy.getByRole('button',{name:'查看方案评价'}).click();
  assert.equal(await legacy.getByRole('dialog',{name:'城市规划评价'}).innerText(),rating);
  await legacy.getByRole('button',{name:'返回工作台'}).click();
  await legacy.getByRole('button',{name:'适应地图'}).click();
  const baseline = await measureZoom(legacy.getByTestId('city-map').locator('canvas'));
  await legacyContext.close();
  console.log(JSON.stringify({status:'passed',saveVersion:3,
    city:{budget:loaded.budget,day:loaded.day,population:simulation.population,capacity:simulation.capacity},
    simulationMatchesLegacy:true,viewport:'1600×920',zoomFrameIntervalsMs:{d3:benchmark,legacy:baseline}}));
} finally {
  await browser.close();
}
