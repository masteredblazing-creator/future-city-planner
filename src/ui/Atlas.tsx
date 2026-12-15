import {isPlaying,setPlaying} from '../rendering/phaser/life.ts';
import {useRef,useState} from 'react';
import {levels,type Level} from '../content/expedition.ts';
import {chapters,studioKey} from '../domain/experiment.ts';
import {browserStorage} from '../persistence/browser.ts';
import type {Session} from '../application/session.ts';
import {MapCanvas} from '../rendering/phaser/MapCanvas.tsx';
import type {PlanningScene} from '../rendering/phaser/PlanningScene.ts';
import type {ArtTrial} from '../rendering/isometric/assets.ts';
import {defenseKey} from '../domain/defense.ts';
import {Icon} from './Icon.tsx';
import './studio.css';

export function MotionButton(){
  const [on,setOn]=useState(isPlaying);
  const label=on?'暂停街景':'播放街景';
  return <button type="button" className="icon-button life-switch" aria-label={label} title={label} onClick={()=>{setPlaying(!on);setOn(!on);}}>
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d={on?'M3 2H6V14H3ZM10 2H13V14H10Z':'M3 1L14 8L3 15Z'}/></svg>
  </button>;
}
export const chapterURL=(level:Level)=>'?lab='+level.id;
export function Landscape({level}:{level:Level}){
  const {id}=level;
  const [sky,sun,far,near,land]={
    plain:['#f6d696','#fffae0','#ccb36b','#a38941','#756527'],
    ridge:['#eeaf88','#fff1c7','#b4755b','#805553','#413e49'],
    snow:['#b1d5e3','#f9fbf0','#89adca','#577995','#264059'],
    rain:['#93c3be','#d4ede1','#5e9b94','#307475','#164950'],
  }[id];
  const peaks=id==='snow'||id==='ridge';
  return <svg viewBox="0 0 300 110" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="300" height="110" fill={sky}/><circle cx="211" cy="38" r="24" fill={sun}/>
    <path fill={far} d={peaks?'M0 73L49 30L82 63L132 14L188 66L240 40L300 77V110H0Z':'M0 55Q54 36 115 66T236 54T300 52V110H0Z'}/>
    {id==='snow' && <path fill="#f6fcff" d="M99 46L132 14L168 48L137 32L131 42L123 33Z M31 46L49 30L65 46L47 39Z"/>}
    <path fill={near} d="M0 52L67 65L139 85L230 69L300 42V110H0Z"/>
    <path fill={land} d="M0 69Q93 104 177 86T300 66V110H0Z"/>
    <path fill={sun} opacity=".8" d="M162 82Q68 93 147 98T111 110H183Q209 101 154 96T162 82"/>
    <g fill={land}>{[13,29,48,53,232,266,247,282,292].map((x,i)=>
      <path key={x} transform={'translate('+x+' '+(79+(i%3)*4)+') scale('+(1+(i%4)*.24)+')'} d={id==='plain'?'M-7 0V-11L0-17L7-11V0Z':'M-6 0L-2-9H-5L0-24L5-9H2L6 0Z'}/>)}</g>
    {id==='ridge'&&<path fill="none" stroke={land} strokeWidth="3" d="M48 68H242M80 79Q147 57 214 79"/>}
    {id==='plain'&&<path fill="none" stroke={sky} strokeWidth="2" d="M0 90L91 87L22 110M62 110L98 88L79 110M240 88L279 110M246 86L300 103"/>}
    {(id==='snow'||id==='rain')&&Array.from({length:45},(_,i)=>
      <path key={i} stroke="white" opacity=".65" strokeWidth={id==='rain'?1:2.5} strokeLinecap="round" d={'M'+(i*97%301)+' '+(i*i*7%103)+(id==='rain'?'l-3 7':'v.1')}/>)}
  </svg>;
}

function stars(level:Level){
  try {return Number(browserStorage()?.getItem(studioKey(level)))||0;} catch {return 0;}
}
export function Atlas({session,art}:{session:Session;art:ArtTrial}){
  const scene=useRef<PlanningScene>(null),bg=useRef<HTMLCanvasElement>(null),guide=useRef<HTMLDialogElement>(null);
  const defended=levels.filter(l=>{
    try{return browserStorage()?.getItem(defenseKey(l))==='1';}catch{return false;}
  });
  const next=levels.find(l=>!stars(l))??levels[0];
  return <main className="atlas">
    <div className="atlas-city"><MapCanvas session={session} controller={scene} surround={bg} feedback={()=>{}} layer="none" artTrial={art}/></div>
    <header><strong><Icon name="logo" size={30}/> 城市规划师</strong>
      <nav><MotionButton/><a href="?lab=free">自由探索</a><button onClick={()=>guide.current?.showModal()}>玩法与依据</button></nav></header>
    <section className="atlas-title">
      <div className="atlas-label">城市规划实验室　 /　 01 — 04</div>
      <h1>未来之城<span>。</span></h1>
      <h2>一座城市，经得起什么？</h2>
      <p>如果明天封桥，孩子还能到校吗？<br/>用一张地图，验证你的城市设计。</p>
      <a href={chapterURL(next)}>{levels.some(stars)?'继续探索':'开始第一场实验'}　→</a>
    </section>
    <section className="atlas-shelf">
      <div><b>选择场地</b><span>{defended.length===4?'四城规划师':'答辩 '+defended.length+' / 4'}　 ·　 ★ {levels.reduce((n,l)=>n+stars(l),0)} / 12</span></div>
      <div className="atlas-cards">{levels.map((l,i)=><a key={l.id} href={chapterURL(l)}>
        <Landscape level={l}/><section><small>0{i+1}　{l.name.split(' ')[0]} / {chapters[l.id].concept}</small>
        <h3>{chapters[l.id].title}</h3><span>{stars(l)?'★'.repeat(stars(l))+'　'+l.medal+(defended.includes(l)?' ✓':''):chapters[l.id].event+'　↗'}</span></section></a>)}</div>
    </section>
    <dialog className="lab-dialog" ref={guide}>
      <small>方法与边界</small><h2>在同一座城里做对照实验</h2>
      <p>先预测，再选择建筑和位置。看不懂地图时试试「看选址建议」。点击运行一天，观察居民搬迁。改变一处设施，比较常态和压力下谁还能得到服务。</p>
      <p>拖动地图平移，滚轮或加减按钮调整视野。选择建筑后按 R 或点旋转，入口要朝向道路。点撤销可退回上一步。重开只清除本关建设进度。</p>
      <p>街上的车和行人抽样展示通勤和就学路线。看看桥上有多少车，再进入山地关，试试封桥后谁还能到达目的地。暂停街景可定格观察。</p>
      <p>每关连续三次结算达标获得勋章。每关独立保存在当前浏览器。切换设备不会同步。</p>
      <p>灵感来源　<a href="https://mcharg.upenn.edu/book" target="_blank" rel="noreferrer">麦克哈格《设计结合自然》</a>，以场地约束引导选址。<a href="https://www.ciria.org/CIRIA/CIRIA/Item_Detail.aspx?iProductCode=C753" target="_blank" rel="noreferrer">CIRIA《可持续排水系统手册》</a>，启发分区调蓄实验。</p>
      <p>模拟把道路抽象为网格，按最短路和剩余容量分配服务。就学以居民服务当量计。所有阈值、预算和水量点数均为教学假设，不能用于工程设计。</p>
      <button onClick={()=>guide.current?.close()}>回到地图册</button>
    </dialog>
  </main>;
}
