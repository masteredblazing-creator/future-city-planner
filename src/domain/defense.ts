import { BUILDINGS } from '../content/buildings.ts';
import type { Level } from '../content/expedition.ts';
import type { City } from './city.ts';
import { assessCity } from './simulation.ts';
import { experiment } from './experiment.ts';

export const defenseKey=(level:Level)=>'future-city:studio:review:'+level.id;

// Hold residents, street geometry and all other facilities constant.
export function defense(level:Level,city:City){
  const kinds={plain:'shop_local',ridge:'school_local',snow:'school_local',rain:'park_local'};
  const items=city.buildings.filter(b=>b.kind===kinds[level.id]);
  const measure=(snapshot:City)=>{
    const out=experiment(level,snapshot,assessCity(snapshot));
    return level.id==='plain'?out.jobs.gap:out.school.total-out.school.served;
  };
  const base=measure(city);
  const candidates=items.map(item=>{
    const after=measure({...city,buildings:city.buildings.filter(b=>b.id!==item.id)});
    return {item,after};
  }).sort((a,b)=>b.after-a.after||Number(a.item.locked)-Number(b.item.locked));
  if(!candidates.length)return null;
  const {item,after}=candidates[0];
  const count=city.buildings.reduce((sum,b)=>sum+b.residents,0);
  const label=level.id==='plain'?'待就业人数':'未获学位人数';
  const choices=[...new Set([after,0,Math.min(count,Math.floor(count/2)),Math.ceil(count/3),count,1])].slice(0,3).sort((a,b)=>a-b);
  const mechanism={
    plain:'商铺提供的岗位有上限。住宅相邻不代表每个家庭都能找到工作。',
    ridge:'桥检修后，只有沿剩余道路仍可到达的学校才能提供学位。',
    snow:'只统计 6 步内能到达的学校，远处的空位补不上街尾的缺口。',
    rain:'公园减少会改变本岸调蓄余量。低洼道路一旦关闭，去学校的路径也要重算。',
  }[level.id];
  return {item,base,after,choices,label,mechanism,
    name:BUILDINGS[item.kind].name+'（'+item.anchor.x+', '+item.anchor.y+'）'};
}
