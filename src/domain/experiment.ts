import type { Level } from '../content/expedition.ts';
import { buildingFootprint } from './buildings/geometry.ts';
import type { City } from './city.ts';
import { buildNetwork } from './roads/network.ts';
import { analyzeAccess, allocateSchools, allocateJobs } from './mobility.ts';
import type { CityAssessment } from './simulation.ts';
import { WORLDS } from '../content/worlds.ts';
import type { Command } from './construction.ts';
import type { BuildingId } from '../content/buildings.ts';

export const studioKey=(level:Level)=>'future-city:studio:stars:'+level.id;
const place=(kind:BuildingId,x:number,y:number):Command=>({type:'build',kind,anchor:{x,y},facing:y>20?2:0});
export const chapters={
  plain:{
    title:'给麦田留一条边界',theme:'紧凑城市',concept:'用地效率',event:'人口迁入',
    question:'新家庭进城，沿街空地只剩 4 格。哪种设计能多住人，又不挤占农田？',
    options:['沿原街加建住宅，补足附近岗位','先把道路延伸到城外'],answer:0,
    lesson:'道路也占地。沿旧街填空可复用设施，但学校和就业都有容量上限。试着把一栋多层住宅换成两栋联排，比较入住人数。',
    model:'新增住宅和新增道路合计最多 4 格。商铺、学校、公园单独核算。未来人口取决于各家到岗位、学校的路程及周边环境。',
    plan:[place('home_row',8,19),place('home_row',14,19),place('shop_local',14,21)],
    target:62, fund:60,
  },
  ridge:{
    title:'桥断了，还能上学吗',theme:'山谷双城',concept:'服务冗余',event:'市心桥检修',
    question:'东岸的孩子每天过桥上学。市心桥停用时，怎样保住他们的上学路？',
    options:['在西岸原校旁再办一所学校','在东岸设置也能独立运行的社区'],answer:1,
    lesson:'路网连通让两岸共享资源，也可能带来对单座桥的依赖。先建桥，看平日和封桥时的覆盖率，再把服务放到东岸。',
    model:'模拟检修时只移除市心桥，沿剩余路网重新分配学位和岗位。两岸各需至少 18 名居民。桥梁本身会保留。',
    plan:[{type:'bridge',cell:{x:18,y:20}} as Command,place('school_local',23,21),place('shop_local',26,18)],
    target:36, fund:50,
  },
  snow:{
    title:'风雪中的最后几步',theme:'暖冬街坊',concept:'步行可达性',event:'暴雪通勤',
    question:'校舍还有空位，街尾的孩子却到不了学校。应该先看什么？',
    options:['从住宅入口沿路走到校门的距离','学校屋顶的面积'],answer:0,
    lesson:'直线距离会忽略入口和绕路。把学校放在街尾，或安排一条更短的连接。点选住宅可检查入口朝向。',
    model:'雪天只保留 6 步内的学校和岗位，再分别分配容量。出门与进门各 1 步，每经过一段道路加 1 步。',
    plan:[place('school_local',6,21),place('shop_local',9,18),place('home_row',13,19)],
    target:60, fund:60,
  },
  rain:{
    title:'给一场大雨留空间',theme:'云泽水城',concept:'源头调蓄',event:'连续暴雨',
    question:'河流两侧各有一处低洼路段。两座公园都建在同一岸，另一岸会怎样？',
    options:['总绿量足够，两岸都安全','另一岸仍可能积水断路'],answer:1,
    lesson:'同样的绿地面积，位置不同，保护的街区也不同。比较两座公园集中在西岸与分置两岸时的积水缺口。',
    model:'两岸分开核算。各有 6 点待调蓄，每新增 4 格硬地再加 1 点（向下取整）。每格公园在西岸 x=11–16 或东岸 x=21–26、y=16–24 内抵消 1 点。溢出时分别关闭 (12,20)、(26,20) 路段。',
    plan:[place('park_local',14,21),place('park_local',21,21)],
    target:38, fund:96,
  },
};

export function experiment(level:Level,city:City,sim:CityAssessment) {
  const id=level.id,chapter=chapters[id];
  const checks:{name:string,value:string,ok:boolean}[]=[];
  const goal=(name:string,value:string,ok:boolean)=>checks.push({name,value,ok});
  const people=sim.population;
  const east=[...sim.homes.values()].reduce((n,h)=>n+(h.east?h.residents:0),0);
  const newRoads=city.roads.filter(r=>!r.locked);
  let lots=newRoads.length;
  const load=[0,0],green=[0,0];
  function collect(x:number,y:number,park:boolean){
    if(y<16 || y>24 || x<11 || x>26 || (x>16 && x<21))return;
    (park?green:load)[Number(x>=21)]++;
  }
  for(const c of newRoads) collect(c.x,c.y,false);
  for(const b of city.buildings) if(!b.locked){
    const cells=buildingFootprint(b).cells;
    if(b.kind.startsWith('home'))lots+=cells.length;
    for(const c of cells) collect(c.x,c.y,b.kind==='park_local');
  }
  const deficit=load.map((n,i)=>Math.max(0,6+Math.floor(n/4)-green[i]));
  const closed=[12,26].filter((_,i)=>id==='rain' && deficit[i]>0);
  const sites=WORLDS.free.sites.filter(s=>city.bridges.some(b=>b.siteId===s.id) && !(id==='ridge' && s.id==='district-bridge-1'));
  const net=buildNetwork(city.roads.filter(c=>c.y!==20||!closed.includes(c.x)),sites);
  const access=analyzeAccess(city,net);
  if(id==='snow') for(const h of access.homes){
    h.schoolRoutes=h.schoolRoutes.filter(r=>r.distance<=6);
    h.jobRoutes=h.jobRoutes.filter(r=>r.distance<=6);
  }
  const school=allocateSchools(access),jobs=allocateJobs(access,net);
  const service=school.ratio??0,work=jobs.demand?jobs.employed/jobs.demand:0;
  const affected=access.homes.filter(h=>(school.homes.get(h.building.id)?.served??0)<h.building.residents ||
    (jobs.unfilledByHome.get(h.building.id)??0)>0).map(h=>h.building.anchor);
  if(id==='plain')goal('住宅与道路增地',lots+' / ≤4 格',lots<=4);
  if(id==='ridge'){
    goal('市心桥通车',city.bridges.some(b=>b.siteId==='district-bridge-1')?'已通':'待建',city.bridges.some(b=>b.siteId==='district-bridge-1'));
    goal('两岸各 ≥18 人',(people-east)+' · '+east,Math.min(people-east,east)>=18);
  }
  if(id==='rain')deficit.forEach((n,i)=>goal((i?'东':'西')+'岸调蓄缺口',n+' 点',n===0));
  goal('常住人口',people+' / '+chapter.target+' 人',people>=chapter.target);
  const threshold=id==='plain'?.9:1;
  goal('就学 ≥'+threshold*100+'%',school.served+' / '+people+' 人',service>=threshold);
  goal('就业 ≥'+threshold*100+'%',jobs.employed+' / '+jobs.demand+' 人',work>=threshold);
  const ready=checks.every(c=>c.ok);
  const stars=ready && city.steadyDays===3 && city.previousResidents ?
    1+Number(city.budget>=chapter.fund)+Number(service===1 && work===1 && city.day<=6) : 0;
  return {checks,ready,stars,school,jobs,affected,closed,deficit,lots};
}
