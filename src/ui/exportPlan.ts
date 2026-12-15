import type {SessionState} from '../application/session.ts';
import type {Level} from '../content/expedition.ts';
import { chapters,type experiment } from '../domain/experiment.ts';

export function exportPlan(map:HTMLCanvasElement,state:SessionState,level:Level,result:ReturnType<typeof experiment>,rows:string[][]){
  const sheet=document.createElement('canvas');
  sheet.width=1400;sheet.height=1080;
  const pen=sheet.getContext('2d')!;
  const chapter=chapters[level.id];
  const text=(s:string,x:number,y:number,size:number,color='#183e35',weight=600)=>{
    pen.font=weight+' '+size+'px "PingFang SC","Microsoft YaHei",sans-serif';
    pen.fillStyle=color;pen.fillText(s,x,y);
  };
  pen.fillStyle='#f4f4e7';pen.fillRect(0,0,1400,1080);
  text('城市规划师   /   未来之城                                     '+level.name,56,63,24);
  text(chapter.title,52,144,58);
  text(result.stars?'★'.repeat(result.stars)+' '+level.medal:'实验记录 · 方案推演中',942,135,32,'#1a6758');
  // The surround canvas is the game's composited map, with 100 px of roof clearance.
  const center=level.id==='plain'||level.id==='snow'?12:18;
  const scale=map.width/(52*64+28);
  const x=map.width/2+(center-20)*32*scale,y=(120+(center+21)*16)*scale;
  pen.fillStyle='#acc496';pen.fillRect(56,190,1288,444);
  pen.drawImage(map,x-644*scale,y-222*scale,1288*scale,444*scale,56,190,1288,444);
  text('第 '+state.city.day+' 天    /    '+state.simulation.population+' 位居民    /    结余 '+state.city.budget+' 点    /    连续稳定 '+(state.city.steadyDays??0)+' 天',56,695,28);
  rows.forEach((row,i)=>row.forEach((s,j)=>text(s,56+195*j,766+i*51,23,i===0?'#487666':'#183e35')));
  result.checks.forEach((g,i)=>text((g.ok?'✓  ':'○  ')+g.name+'    '+g.value,760,766+i*40,22,g.ok?'#176657':'#8b431f'));
  text('街区局部   ·   '+chapter.concept+'    /    采用简化教学模型，数值不可用于实际工程设计。',56,1032,20,'#496d60');
  const link=document.createElement('a');
  link.href=sheet.toDataURL('image/png');
  link.download='未来之城-'+level.id+'-D'+state.city.day+'.png';
  link.click();
}
