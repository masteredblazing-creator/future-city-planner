import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { type Session, type SessionState, type Tool } from '../application/session.ts';
import { expedition, levels } from '../content/expedition.ts';
import { BUILDINGS } from '../content/buildings.ts';
import { chapters,experiment } from '../domain/experiment.ts';
import { advanceCity,assessCity } from '../domain/simulation.ts';
import type { PlanningScene } from '../rendering/phaser/PlanningScene.ts';
import { weatherEnabled,toggleWeather } from '../rendering/phaser/weather.ts';
import { Landscape,chapterURL } from './Atlas.tsx';
import { Defense } from './Defense.tsx';
import { exportPlan } from './exportPlan.ts';

export const inStudio=(state:SessionState)=>state.index.world.id.startsWith('field-studio-');
type Outcome=ReturnType<typeof experiment>;
const pct=(n:number,d:number)=>d?Math.floor(n*100/d)+'%':'—';
function readings(state:SessionState,out:Outcome) {
  const {simulation:s}=state;
  const chapter=chapters[expedition!.id];
  const rows=[
    ['就学覆盖',pct(s.school.served,s.population),pct(out.school.served,s.population)],
    ['就业满足',pct(s.jobs.employed,s.jobs.demand),pct(out.jobs.employed,out.jobs.demand)]
  ];
  if(expedition!.id==='plain'){
    const future=assessCity(advanceCity(state.city,s));
    return [['指标','今天','次日预测'],['常住人口',String(s.population),String(future.population)],
      ['待就业',String(s.jobs.gap),String(future.jobs.gap)],['未获学位',String(s.population-s.school.served),String(future.population-future.school.served)]];
  }
  return [['指标','平日',chapter.event],...rows,['未获学位',String(s.population-s.school.served),String(s.population-out.school.served)]];
}

function StreetReport({state,out}:{state:SessionState;out:Outcome}){
  const base=state.simulation;
  const plain=expedition!.id==='plain';
  const after=plain?assessCity(advanceCity(state.city,base)):out;
  function crossing(flow:Pick<Outcome,'jobs'>){
    return flow.jobs.journeys.reduce((n,j)=>n+(j.path.some(id=>state.index.network.get(id)?.kind==='bridge')?j.count:0),0);
  }
  const load=(s:Pick<Outcome,'jobs'>)=>Math.round((s.jobs.traffic[0]?.load??0)*100)+'%';
  return <details className="street-report">
    <summary>街头观察　跨桥通勤 {crossing(base)} → {crossing(after)} 人</summary>
    <p>从今天到{plain?'次日预测':chapters[expedition!.id].event}，成功通勤 {base.jobs.employed} → {after.jobs.employed} 人，最忙路段的负荷率 {load(base)} → {load(after)}。</p>
    <p>负荷率用经过路段的通勤人数除以通行容量。{after.jobs.employed<base.jobs.employed?'车少了也可能是因为有人到不了工作地点。':'如果住处和岗位在同一岸，跨桥需求会怎样变化？'}</p>
    <p>车辆代表通勤，行人代表就学服务和同一格内的短途通勤。按人数抽样、双向循环，最多显示 96 个符号。速度随路线最高负荷变化，仅作示意。{plain?'运行一天后可观察变化。':'点「定位受影响街区」切换到压力情景。'}</p>
  </details>;
}
function diagnosis(state:SessionState,out:Outcome) {
  const id=expedition!.id;
  if(out.ready)return '本次达标。保持布局，继续运行至连续 3 天。';
  if(id==='plain' && out.lots>4)return '新增住宅和道路已经越过用地上限。试试复用沿街空地。';
  if(id==='rain' && out.closed.length)return out.closed.map(x=>x===12?'西岸':'东岸').join('、')+'低洼路段积水。把公园放进该岸的汇水区。';
  if(id==='ridge' && !state.city.bridges.some(b=>b.siteId==='district-bridge-1'))return '先连接两段已有道路，再看检修期间谁会失去服务。';
  if(out.school.served<state.simulation.population)return '有居民无法获得学位。检查学校入口、容量和道路距离。';
  if(out.jobs.gap)return '还有 '+out.jobs.gap+' 人找不到合适岗位。试着把商铺放到住宅附近。';
  if(state.simulation.targetPopulation<chapters[id].target)return '按现有岗位和住宅，预计只能住下 '+state.simulation.targetPopulation+' 人。查看沿街空地，补足住宅或附近岗位。';
  if(state.simulation.targetPopulation>state.simulation.population)return '仍有家庭准备搬入。运行一天，看服务能否跟上人口增长。';
  return '沿已有道路增加住宅，入口朝街。观察入住后学校和商铺的余量。';
}

function useOutcome(state:SessionState){
  return useMemo(()=>experiment(expedition!,state.city,state.simulation),[state.city,state.simulation]);
}

export function StudioScore({state}:{state:SessionState}){
  const l=expedition!,c=chapters[l.id],days=state.city.steadyDays??0;
  const out=useOutcome(state);
  const rows=useMemo(()=>readings(state,out),[state.city,out]);
  return <div className="studio-score">
    <small>{c.concept}　 /　 连续稳定 {days} / 3 天</small>
    <h3>{out.stars?'★'.repeat(out.stars)+' '+l.medal:c.title}</h3>
    <div className="track">{[1,2,3].map(i=><i key={i} className={i<=days?'done':''}/>)}</div>
    {out.checks.map(g=><div key={g.name} className={'meter '+(g.ok?'ok':'')}><span>{g.ok?'✓':'○'} {g.name}</span><b>{g.value}</b></div>)}
    <table aria-label="同一布局对照"><thead><tr>{rows[0].map(s=><th key={s}>{s}</th>)}</tr></thead>
      <tbody>{rows.slice(1).map(row=><tr key={row[0]}>{row.map((v,i)=><td key={i}>{v}</td>)}</tr>)}</tbody></table>
    <p className="callout">{out.stars?'实验完成。试试换一种布局，看看能否用更少的资金达到同样的覆盖率。':diagnosis(state,out)}</p>
    <details><summary>怎么算？ · {c.event}</summary>{c.model} 压力测试只用于验收，日常人口仍按平日路网变化。</details>
    <details><summary>三星条件与奖励</summary>连续 3 天达标得勋章和 1 星，结余 ≥{c.fund} 点加 1 星，6 天内通关且压力下就业和就学都达到 100% 再加 1 星。修改布局重新计天，重开保留最高星。</details>
  </div>;
}

export function StudioControls({session,state,scene,surround,choose,report,close}:{
  session:Session;state:SessionState;scene:RefObject<PlanningScene|null>;surround:RefObject<HTMLCanvasElement|null>;
  choose:(tool:Tool)=>void;report:boolean;close:()=>void;
}){
  const l=expedition!,c=chapters[l.id],out=useOutcome(state);
  const dialog=useRef<HTMLDialogElement>(null);
  const [page,setPage]=useState<'intro'|'results'|null>(!state.city.day&&state.city.nextId===1?'intro':null);
  const [answer,setAnswer]=useState<number>();
  const [hint,setHint]=useState('');
  const [overlay,setOverlay]=useState(false);
  const [pending,setPending]=useState<number>();
  const [notice,setNotice]=useState('');
  const [motion,setMotion]=useState(weatherEnabled);
  const plan=c.plan;
  const next=levels[levels.indexOf(l)+1];
  const focus={x:l.id==='plain'||l.id==='snow'?12:18,y:20};
  useEffect(()=>{
    if(page||report){if(!dialog.current?.open){dialog.current?.showModal();dialog.current?.scrollTo(0,0);}}
    else dialog.current?.close();
  },[page,report]);
  useEffect(()=>{
    if(!guided.current){
      setPending(undefined);setHint('');setOverlay(false);scene.current?.showPlan([]);
    }
    setNotice('');
  },[state.city,state.tool,state.facing,scene]);
  function dismiss(){setPage(null);close();}
  function guide(){
    dismiss();
    const i=plan.findIndex(cmd=>session.preview(cmd).ok);
    if(i<0){guided.current=false;setPage('results');return;}
    const cmd=plan[i];
    const test=session.preview(cmd);
    if(cmd.type!=='build' && cmd.type!=='bridge')return;
    const cell=cmd.type==='build'?cmd.anchor:cmd.cell;
    const label=cmd.type==='build'?BUILDINGS[cmd.kind].name:'市心桥';
    choose(cmd.type==='build'?cmd.kind:'bridge');
    if(cmd.type==='build')for(let t=0;t<cmd.facing;t++)session.rotateTool();
    scene.current?.visitDistrict(cell);
    setPending(i);
    setHint(label+' · '+test.cost+' 点');
    setOverlay(false);
  }
  // Draw after the tool change has cleared the previous selection.
  const guided=useRef(false);
  function suggest(){guided.current=true;guide();}
  useEffect(()=>{
    if(!guided.current || pending===undefined)return;
    guided.current=false;
    scene.current?.showPlan(session.preview(plan[pending]).cells);
  },[pending,scene,session,plan]);
  function inspect(){
    setPending(undefined);
    dismiss();choose('select');scene.current?.visitDistrict(focus);
    guided.current=true;
    setOverlay(true);
  }
  useEffect(()=>{
    if(!overlay)return;
    guided.current=false;
    const cells=out.closed.length?out.closed.map(x=>({x,y:20})):out.affected;
    scene.current?.showPlan(cells,0xd54b25);
    setHint(out.closed.length?'红色 · 积水断路':cells.length?'红色 · 缺少服务的住宅':'现有住户均有服务');
    const view=scene.current;
    view?.setTraffic(l.id==='plain'?assessCity(advanceCity(state.city,state.simulation)):out);
    return ()=>view?.setTraffic();
  },[overlay,out,scene,l,state.city,state.simulation]);
  return <>
    <div className="studio-controls">
      {hint && <strong>{hint}</strong>}
      {pending!==undefined?<><button className="studio-action" onClick={()=>{
        const r=session.commit(plan[pending]);
        if(r.ok){choose('select');scene.current?.visitDistrict(focus);}
        else setHint(r.reason);
      }}>确认建造</button><button className="studio-action alt" onClick={()=>{choose('select');setPending(undefined);setHint('');scene.current?.showPlan([]);}}>取消</button></>:
      overlay?<button className="studio-action" onClick={()=>{setOverlay(false);setHint('');scene.current?.showPlan([]);}}>退出对照</button>:
      <><button className="studio-action" onClick={()=>setPage('results')}>实验台 · {state.city.steadyDays??0}/3</button>
        <button className="studio-action alt" onClick={suggest}>看选址建议</button>
        {state.tool in BUILDINGS && <button className="studio-action alt" onClick={()=>session.rotateTool()}>旋转</button>}</>}
    </div>
    <dialog className="lab-dialog" ref={dialog} onCancel={e=>{e.preventDefault();dismiss();}}>
      {page==='intro'&&!report?<><Landscape level={l}/><small>第 0{levels.indexOf(l)+1} 站　 /　 {l.name}　 ·　 先做预测</small>
        <h2>{c.question}</h2>
        {c.options.map((s,i)=><button key={s} className={'prediction '+(answer!==undefined && i===c.answer?'':'alt')} onClick={()=>setAnswer(i)}>{i?'B':'A'}　{s}</button>)}
        {answer!==undefined && <p className="explain"><b>{answer===c.answer?'预测正确。':'再想一步。'}</b>{c.lesson}</p>}
        <p>在地图上选择工具、点击建造。入口要朝路，按 R 可旋转。不确定位置时，点击「看选址建议」预览落点。</p>
        <button onClick={dismiss}>进入街区 →</button><button className="alt" onClick={suggest}>跟着建第一步</button>
      </>:<>
        <small>{l.name}　 ·　 第 {state.city.day} 天　 /　 余款 {state.city.budget} 点</small>
        <StudioScore state={state}/>
        {out.stars>0 && (page||report) && <Defense city={state.city}/>}
        <p className="explain">{c.lesson}</p>
        <StreetReport state={state} out={out}/>
        <button onClick={dismiss}>返回街区</button>
        <button className="alt" onClick={inspect}>定位受影响街区</button>
        <button className="alt" onClick={()=>{
          if(!surround.current)return;
          try{exportPlan(surround.current,state,l,out,readings(state,out));setNotice('已生成 PNG，可保存到本机');}
          catch{setNotice('当前浏览器无法导出，可使用系统截图保存');}
        }}>导出成果卡</button>
        {notice&&<p role="status">{notice}</p>}
        {out.stars>0 && <p><a href={next?chapterURL(next):'?lab=atlas'}>{next?'下一站 · '+next.name:'查看四城勋章'} →</a></p>}
        <p><a href="?lab=atlas">地图册与勋章</a>　<button className="alt" onClick={()=>{close();setPage('intro');}}>回看问题</button></p>
        {(l.id==='snow'||l.id==='rain')&&<label><input type="checkbox" checked={motion} onChange={e=>{setMotion(e.target.checked);toggleWeather(e.target.checked);}}/> 动态天气</label>}
      </>}
    </dialog>
  </>;
}
