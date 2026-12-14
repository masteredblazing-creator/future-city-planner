import { BUILDINGS } from '../content/buildings.ts';
import { deriveCity, initialCity, type CityIndex } from './city.ts';
import { key, landAt } from './map/grid.ts';
import { analyzeAccess, allocateSchools } from './mobility.ts';
import type { CityAssessment } from './simulation.ts';
import type { Building } from './buildings/geometry.ts';

export function landUse(index: CityIndex, simulation: CityAssessment) {
  let buildable=0, housing=0, commerce=0, schools=0, parks=0, roads=0;
  for (let y=0;y<index.world.size;y++) for (let x=0;x<index.world.size;x++) {
    const c={x,y};
    const land=landAt(c,index.world.size);
    if (land.terrain==='water'||land.buffer||land.reserve) continue;
    buildable++;
    const kind=index.occupancy.get(key(c))?.kind;
    if (kind==='school_local') schools++;
    else if (kind==='park_local') parks++;
    else if (kind==='shop_local') commerce++;
    else if (kind) housing++;
    else if (index.network.get(key(c))?.kind==='road') roads++;
  }
  const buildings=housing+commerce+schools;
  const {population,capacity,school}=simulation;
  return {
    population,buildable,housing,commerce,schools,parks,roads,buildings,
    coverage:buildable ? buildings/buildable : 0,
    density:buildable ? population/buildable : 0,
    parkPerPerson:population ? parks/population : null,
    serviceLand:buildable ? schools/buildable : 0,
    served:school.served,schoolCapacity:[...school.schools.values()].reduce((n,s)=>n+s.capacity,0),
    schoolCoverage:school.ratio,housingEfficiency:housing ? capacity/housing : null,
  };
}

// Two layouts on the same dry 10×10 plot, with the same school, park and street.
function example(compact:boolean) {
  const houses: Building[]=[];
  const add=(kind:Building['kind'],x:number,y:number,facing:Building['facing'],expanded?:true) => {
    houses.push({id:`example-${houses.length}`,kind,anchor:{x:x+29,y},facing,paid:0,locked:true,residents:BUILDINGS[kind].residents,expanded});
  };
  add('school_local',0,0,0,true);
  add('park_local',7,6,2,true);
  if (compact) {
    for (const x of [4,6,8]) add('home_midrise',x,2,0);
    for (const x of [0,2,4]) add('home_row',x,5,2);
  } else {
    for (let x=4;x<10;x++) add('home_small',x,3,0);
    for (let x=0;x<10;x++) add('home_small',x,5,2);
  }
  const roads=Array.from({length:10},(_,x)=>({x:x+29,y:4,locked:true,paid:0}));
  const city={...initialCity('free',true),roads,buildings:houses};
  const school=allocateSchools(analyzeAccess(city,deriveCity(city).network));
  const housing=compact ? 18 : 16;
  return {housing,capacity:school.total,served:school.served,coverage:school.ratio,
    park:9,road:roads.length,school:16,unserved:school.total-school.served,unused:100-housing-16-9-roads.length};
}

export const landUseExamples=[example(false),example(true)] as const;
