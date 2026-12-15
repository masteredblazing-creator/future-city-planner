import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mountPagesFiles } from './pages-files.mjs';
import { mkdir } from 'node:fs/promises';
const base='https://city.invalid/future-city-planner/preview/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
  const page=await browser.newPage({viewport:{width:1440,height:880}});
  await mountPagesFiles(page.context(),base);
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
  page.setDefaultTimeout(8000);
  await mkdir('test-results',{recursive:true});
  const shot=async name=>{
    await page.waitForTimeout(900);
    await page.screenshot({path:'test-results/'+name+'.jpg',quality:76,fullPage:true});
  };
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  for(const [i,id] of ['plain','ridge','snow','rain'].entries()){
    if(i===2)await page.setViewportSize({width:390,height:844});
    if(i===3)await page.setViewportSize({width:1180,height:820});
    await page.goto(base+'spatial-d32.html?lab=atlas');
    await page.locator('.map-canvas canvas').waitFor();
    if(i===0||i===2)await shot('atlas'+i);
    if(i===0){
      const frame=()=>page.screenshot({clip:{x:600,y:170,width:510,height:300}});
      const start=await frame();
      await page.waitForTimeout(750);
      assert.ok(!start.equals(await frame()),'city flyover should move');
      await click('暂停街景');
      await page.waitForTimeout(400);
      const paused=await frame();
      await page.waitForTimeout(350);
      assert.ok(paused.equals(await frame()),'city flyover should freeze');
      await click('播放街景');
    }
    await page.locator('.atlas-cards a').nth(i).click();
    await page.locator('.map-canvas canvas').waitFor();
    await page.locator('.prediction').first().click();
    if(i===1)await shot('predict');
    await click('跟着建第一步');
    if(i===0 || i===2)await shot('build'+i);
    await click('确认建造');
    for(let j=1;j<(i===3?2:3);j++){
      await click('看选址建议');
      await click('确认建造');
    }
    for(let day=1;day<=6;day++){
      await click('运行一天');
      const report=page.locator('.lab-dialog[open]');
      await report.waitFor();
      if((await report.innerText()).includes('★★★')){
        console.log(id,day,'3 stars');
        if(i===1 || i===2)await shot('award'+i);
        await page.locator('.viva button').first().click();
        await page.locator('.viva [role=status]').waitFor();
        const download=page.waitForEvent('download');
        await click('导出成果卡');
        const file=await download;
        assert.match(file.suggestedFilename(),/\.png$/);
        if(i===1)await file.saveAs('test-results/studio-card.png');
        break;
      }
      await click('返回街区');
    }
    await page.reload();
    await page.getByTestId('simulation-day').waitFor();
    await click('实验报告');
    await page.locator('.lab-dialog[open]').getByText(/★★★/).waitFor();
    await click('定位受影响街区');
    await click('退出对照');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
