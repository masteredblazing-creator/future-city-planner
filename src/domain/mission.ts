import { type Level } from '../content/expedition.ts';
import type { City } from './city.ts';
import type { CityAssessment } from './simulation.ts';
import { buildingFootprint } from './buildings/geometry.ts';
import { add, DIRECTIONS, landAt, STEPS } from './map/grid.ts';
import { FIELD_SIZE } from '../content/expedition.ts';

export const medalKey = (level:Level) => 'future-city:medal:v1:'+level.id;

export function mission(level:Level, city:City, sim:CityAssessment) {
  const homes=[...sim.homes.values()].filter(h=>h.residents>0);
  const employment=sim.jobs.demand ? sim.jobs.employed/sim.jobs.demand : 0;
  const school=sim.school.ratio ?? 0;
  const checks:{name:string,value:string,ok:boolean}[]=[];
  function goal(name:string,value:string,ok:boolean){checks.push({name,value,ok});}
  goal('常住人口',sim.population+' / 48 人',sim.population>=48);
  goal('就业满足率',Math.floor(employment*100)+' / 85%',employment>=.85);
  goal('学校覆盖率',Math.floor(school*100)+' / 85%',school>=.85);
  switch(level.id) {
    case 'plain': {
      const roads=city.roads.filter(r=>!r.locked).length;
      goal('入住住宅',homes.length+' / 3 栋',homes.length>=3);
      goal('新增道路',roads+' / 最多 6 格',roads<=6);
      break;
    }
    case 'ridge': {
      const east=homes.filter(h=>h.east && h.connected).reduce((n,h)=>n+h.residents,0);
      const linked=city.bridges.some(b=>b.siteId==='district-bridge-1');
      goal('市心桥',linked?'已接通':'待建',linked);
      goal('东岸接路住宅人口',east+' / 18 人',east>=18);
      break;
    }
    case 'snow': {
      const near=homes.filter(h=>(h.closestJob??Infinity)<=7 && (sim.school.homes.get(h.id)?.distance??Infinity)<=7);
      goal('学校、岗位均在 7 步内',near.length+' / '+homes.length+' 栋',!!homes.length && near.length===homes.length);
      break;
    }
    case 'rain': {
      const parks=city.buildings.filter(b=>b.kind==='park_local' && buildingFootprint(b).cells.some(c=>
        DIRECTIONS.some(d=>landAt(add(c,STEPS[d]),FIELD_SIZE).buffer)));
      for(const west of [true,false]){
        const ok=parks.some(b=>(b.anchor.x<18)===west);
        goal((west?'西':'东')+'岸滨水公园',ok?'已建':'待建',ok);
      }
    }
  }
  const ready=checks.every(c=>c.ok);
  const stars=ready && city.steadyDays===3 ? 1+Number(employment>=.95 && school>=.95)+Number(city.budget>=100) : 0;
  return {checks,ready,stars};
}
