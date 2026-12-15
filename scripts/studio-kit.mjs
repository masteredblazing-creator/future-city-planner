import { copyFile, mkdir,readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

export async function studioKit(browser){
  const dest='dist/entry';
  const url='https://masteredblazing-creator.github.io/future-city-planner/preview/spatial-d32.html?lab=atlas';
  await mkdir(dest,{recursive:true});
  await copyFile('dist/d32/Future-City.html',dest+'/Future-City.html');
  await copyFile('STUDIO.md',dest+'/STUDIO.md');
  await copyFile('test-results/studio-card.png',dest+'/Result.png');
  const tab=await browser.newPage({offline:true,viewport:{width:1440,height:880}});
  await tab.goto(pathToFileURL(resolve(dest,'Future-City.html')).href);
  await tab.locator('.atlas-cards a').nth(1).click();
  await tab.getByRole('button',{name:'进入街区 →'}).click();
  await tab.locator('.map-canvas canvas').waitFor();
  await tab.getByRole('button',{name:'看选址建议'}).click();
  await tab.getByRole('button',{name:'确认建造'}).click();
  await tab.getByTestId('budget').filter({hasText:'86'}).waitFor();
  await tab.getByRole('button',{name:'实验报告'}).click();
  assert.match(await tab.locator('dialog[open] table').innerText(),/50%/);
  const picture=(await readFile(dest+'/Result.png')).toString('base64');
  await tab.setViewportSize({width:794,height:1122});
  await tab.setContent(`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
  <style>
  @page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;background:#f6f5e9;color:#133f37;font:15px/1.65 "Microsoft YaHei","WenQuanYi Zen Hei",sans-serif}
  main{padding:46px 54px}h1{margin:12px 0 8px;font-size:42px;line-height:1.3}h2{font-size:21px;margin:18px 0 6px}p{margin:4px 0}
  header,footer{display:flex;justify-content:space-between;border-bottom:1px solid #95a693;padding:0 0 12px;letter-spacing:2px;font-size:13px}
  .shot{width:100%;height:224px;background:url(data:image/png;base64,${picture}) center -105px/100% auto no-repeat;margin:18px 0;border-radius:16px}
  section{display:grid;grid-template-columns:1fr 1fr;gap:8px 26px}article{border-top:1px solid #90aa98;padding:9px 0;font-size:14px}b{color:#116653}
  aside{background:#194b40;color:#f9faef;padding:17px 21px;margin:18px 0;border-radius:15px;font-size:14px}
  footer{border:none;padding:8px 0 0;letter-spacing:0;font-size:12px}a{color:#12664d;text-decoration:none}small{font-size:12px}</style>
  <main><header><strong>未来之城　 /　 城市规划师</strong><span>互动科普作品　·　体验指南</span></header>
  <h1>如果明天封桥，孩子还能到校吗？</h1>
  <p>在四座虚拟小城，玩家用有限的资金安排住宅、道路、学校和公园。先预测，亲手改造街区，再让同一批居民经历一次压力测试。每一项规划决策，都可以回到地图上核对。</p>
  <div class="shot"></div>
  <h2>四个场地，四个可以动手验证的问题</h2>
  <section>
  <article><b>01　平原 · 用地效率</b><br/>新增住宅和道路共用四格土地。沿街补建和向外延伸，哪种方案能接纳更多家庭？</article>
  <article><b>02　山地 · 服务冗余</b><br/>保留当前居民，暂时关闭市心桥。东岸的孩子还能沿道路走到有空位的学校吗？</article>
  <article><b>03　雪原 · 步行可达性</b><br/>雪天只保留六步以内的路径。房子和学校看起来很近，从门口出发要绕多远？</article>
  <article><b>04　多雨 · 分区调蓄</b><br/>同样两座公园，集中在一岸和分置两岸，哪一种更能保护两岸的低洼道路？</article>
  </section>
  <aside><strong>三分钟演示　 /　 推荐从山地开始</strong>
  <p>①　预测后建市心桥，打开实验报告。平日覆盖全部 40 人，检修时只有 20 人能得到服务。</p>
  <p>②　在东岸补建学校和商铺，入口朝路。再看同一张表。可点「看选址建议」预览位置。</p>
  <p>③　运行三天，完成方案答辩，导出街区成果卡。试着撤销改造，观察数据变化。</p></aside>
  <small>模型边界　常态人口与压力测试分开计算。居民代表服务需求，学位按居民服务当量统计。最短路、设施容量与调蓄点数用于教学，不能用于实际工程决策。规划读本见游戏内「玩法与依据」。</small>
  <footer><a href="${url}">在线体验　↗　城市规划实验室</a><span>离线体验　/　用电脑浏览器打开 Future-City.html</span></footer>
  </main></html>`);
  await tab.evaluate(()=>document.fonts.ready);
  assert.ok(await tab.locator('main').evaluate(el=>el.offsetHeight<1122),'Guide should fit one A4 page');
  await tab.pdf({path:dest+'/Guide.pdf',preferCSSPageSize:true,printBackground:true});
  await tab.screenshot({path:'test-results/guide.jpg',clip:{x:0,y:0,width:794,height:1122}});
  await tab.close();
  await copyFile(dest+'/Guide.pdf','dist/pages/Guide.pdf');
  const files=['Future-City.html','Guide.pdf','Result.png','STUDIO.md'];
  if(process.platform==='win32'){
    execFileSync('tar.exe',['-a','-cf','../pages/Future-City.zip',...files],{cwd:dest});
  }else{
    execFileSync('python3',['-m','zipfile','-c','../pages/Future-City.zip',...files],{cwd:dest});
  }
}
