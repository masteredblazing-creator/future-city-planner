import { useEffect, useRef } from 'react';
import { expedition, levels, protectedZone, type Level } from '../content/expedition.ts';
import type { SessionState } from '../application/session.ts';
import { medalKey, mission } from '../domain/mission.ts';
import { browserStorage } from '../persistence/browser.ts';
import './expedition.css';

import { toggleWeather, weatherEnabled } from '../rendering/phaser/weather.ts';

function Terrain({level}:{level:Level}) {
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const ctx=ref.current!.getContext('2d')!;
    for(let y=0;y<52;y++) for(let x=0;x<52;x++){
      const edge=y>=38?23:y>=35?21:y>=33?20:19;
      ctx.fillStyle=x>=18 && x<=edge?'#407c9c':x===17||x===edge+1?'#619474':
        y===20 && x>=6 && x<=33?'#fffbe5':protectedZone(x,y,level)?level.color:
        level.id==='snow'?'#e5f1f6':'#b3c88e';
      ctx.fillRect(x*3,y*3,3,3);
    }
  },[level]);
  return <canvas ref={ref} width="156" height="156" aria-hidden="true"/>;
}

export function FieldMenu({state}:{state:SessionState}) {
  const dialog=useRef<HTMLDialogElement>(null);
  function best(level:Level){
    if(level===expedition) return state.best;
    try {return Number(browserStorage()?.getItem(medalKey(level)))||0;} catch {return 0;}
  }
  return <>
    <button type="button" aria-pressed={!!expedition} onClick={()=>dialog.current?.showModal()}>
      {expedition?'目标与换关 · '+(state.city.steadyDays??0)+'/3 天':'地形挑战'}
    </button>
    <dialog className="field-book" ref={dialog} aria-label="地形挑战">
      <button type="button" className="field-close" onClick={()=>dialog.current?.close()}>关闭</button>
      <small>城市规划师　 /　 52 × 52</small>
      <h2>四境规划挑战</h2>
      {(expedition?.id==='rain' || expedition?.id==='snow') &&
        <label style={{display:'flex',alignItems:'center',gap:8,minHeight:40,cursor:'pointer',fontSize:14}}>
          <input type="checkbox" style={{accentColor:'#24664d',width:18,height:18}} defaultChecked={weatherEnabled()}
            onChange={e=>toggleWeather(e.currentTarget.checked)} />
          {expedition.id==='snow'?'飘雪动效':'降雨与水面涟漪'}
        </label>}
      {expedition && <Objectives state={state}/>}
      <p><a href="./spatial-d32.html?lab=atlas" style={{color:'#125e4d',fontWeight:700}}>进入城市规划实验室　→</a></p>
      <p>任选一地，连续 3 天达标即可获得勋章。各关独立保存，重开保留最高星级。</p>
      <div className="field-grid">{levels.map((level,i)=>
        <a href={'./spatial-d32.html?campaign='+level.id} key={level.id}>
          <Terrain level={level}/><div><small>0{i+1}　{'★★★'.slice(0,best(level))}{'☆☆☆'.slice(best(level))}</small>
          <h3>{level.name}</h3><span>{['集约用地','跨河联通','短途生活圈','双岸调蓄'][i]} · {best(level)?level.medal:'未通关'}</span></div>
        </a>)}</div>
      <p>规划读本　《设计结合自然》·《可持续排水系统手册》<br/>关卡数值为教学试设，地形与气候影响经过简化。</p>
    </dialog>
  </>;
}

export function Objectives({state}:{state:SessionState}) {
  if(!expedition) return null;
  const {checks,ready,stars}=mission(expedition,state.city,state.simulation);
  const days=state.city.steadyDays??0;
  const next=levels[(levels.indexOf(expedition)+1)%levels.length];
  const won=stars>0 && !!state.city.previousResidents;
  return <section className="field-goals">
    <small>{expedition.name}　{state.best?'最高 '+state.best+' 星':'稳定发展挑战'}</small>
    <h3>{won?'★'.repeat(stars)+' '+expedition.medal:'连续稳定 '+days+' / 3 天'}</h3>
    <p>{expedition.tip}</p>
    {checks.map(c=><div key={c.name} className={c.ok?'met':''}><span>{c.ok?'✓':'○'} {c.name}</span><b>{c.value}</b></div>)}
    <p>{won?<a href={'./spatial-d32.html?campaign='+next.id}>前往{next.name} →</a>:
      ready?'已达标，运行一天进行结算。':'运行一天后若有未达标项，连续天数归零。'}</p>
    <small>通关得 1 星 · 余款 ≥100 点、就业与就学均 ≥95% 各加 1 星</small>
  </section>;
}
