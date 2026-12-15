import { BRIDGE_SITES, SCENARIO, SEED_BUILDINGS, SEED_ROADS, type BridgeSite } from './riverbanks.ts';
import type { Building } from '../domain/buildings/geometry.ts';
import { cell, FREE_SIZE, key, landAt, SIZE, type Cell } from '../domain/map/grid.ts';
import type { Road } from '../domain/roads/network.ts';

export type Mode = 'challenge' | 'free';
export const DISTRICTS = [
  { name: '北湾老城', center: cell(10, 9) },
  { name: '东岸拓展区', center: cell(27, 8) },
  { name: '西岸公共服务区', center: cell(10, 20) },
  { name: '东岸混合街区', center: cell(28, 20) },
  { name: '南岸公园社区', center: cell(12, 30) },
  { name: '湿地门户', center: cell(25, 32) },
] as const;

const freeSites: BridgeSite[] = [
  ['北湾', 8], ['市心', 20], ['南岸', 30],
].map(([label, row], index) => {
  const y = Number(row);
  const abutments = [cell(17, y), cell(20, y)] as const;
  const water = [cell(18, y), cell(19, y)] as const;
  return { id: `district-bridge-${index}`, name: `${label}桥位`, bridgeName: `${label}桥`,
    west: cell(16, y), east: cell(21, y), abutments, water, cells: [abutments[0], ...water, abutments[1]] };
});

const row = (y: number, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => cell(from + i, y));
const column = (x: number, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => cell(x, from + i));
const streets = [
  ...column(16, 5, 32), ...column(21, 6, 32), ...column(7, 8, 20), ...column(11, 20, 34),
  ...column(27, 8, 30), ...column(34, 20, 35),
  ...row(8, 4, 16), ...row(20, 3, 16), ...row(30, 8, 16), ...row(34, 5, 13),
  ...row(8, 21, 33), ...row(20, 21, 36), ...row(30, 21, 37), ...row(35, 29, 34),
];

function seed(id: string, kind: Building['kind'], x: number, y: number, facing: Building['facing'], residents = 0): Building {
  return { id, kind, anchor: cell(x, y), facing, residents, locked: true, paid: 0 };
}

const freeBuildings = [
  seed('west-school', 'school_local', 10, 9, 2),
  seed('old-home', 'home_row', 8, 7, 0, 12),
  seed('old-town-row', 'home_row', 5, 7, 0, 10),
  seed('old-town-bakery', 'shop_local', 10, 7, 0),
  seed('old-town-residence', 'home_small', 14, 7, 0, 6),
  seed('old-town-south', 'home_row', 4, 9, 2, 8),
  seed('old-shop', 'shop_local', 12, 7, 0),
  seed('old-court', 'home_row', 11, 9, 2, 10),
  seed('market-square', 'park_local', 13, 9, 2),
  seed('old-house', 'home_small', 6, 11, 3, 6),
  seed('old-lane-house', 'home_row', 8, 10, 1, 10),
  seed('old-lane-park', 'park_local', 8, 13, 1),
  seed('market-west', 'shop_local', 9, 19, 0),
  seed('market-corner', 'shop_local', 12, 21, 2),
  seed('west-court', 'home_row', 7, 21, 2, 10),
  seed('market-east', 'shop_local', 24, 19, 0),
  seed('east-school', 'school_local', 28, 21, 2),
  seed('east-home', 'home_row', 30, 19, 0, 12),
  seed('east-court', 'home_row', 25, 21, 2, 10),
  seed('east-market-park', 'park_local', 31, 21, 2),
  seed('north-east-home', 'home_small', 26, 7, 0, 6),
  seed('south-home', 'home_row', 13, 29, 0, 10),
  seed('south-park', 'park_local', 12, 29, 0),
  seed('east-park', 'park_local', 32, 31, 2),
  seed('wetland-home', 'home_row', 35, 29, 0, 10),
  seed('wetland-shop', 'shop_local', 33, 31, 2),
];

export const WORLDS = {
  challenge: { ...SCENARIO, size: SIZE, buildings: SEED_BUILDINGS, roads: SEED_ROADS, sites: BRIDGE_SITES as readonly BridgeSite[] },
  free: { id: 'river-district-studio', name: '滨河城市规划区', size: FREE_SIZE, budget: 920, day: 0,
    buildings: freeBuildings, sites: freeSites as readonly BridgeSite[],
    roads: [...new Map(streets.map((c) => [key(c), c])).values()].map((c): Road => ({ ...c, locked: true, paid: 0 })) },
};

import { FIELD_SIZE, selectField, type Level } from './expedition.ts';

// Only invoked at bootstrap in the dedicated spatial document, before loading its save.
export function startExpedition(level:Level, studio=false) {
  selectField(level);
  if(studio){
    const block=(kind:Building['kind'],x:number,y:number,residents=0):Building=>({
      ...seed('site-'+x+'-'+y,kind,x,y,y>20?2:0,residents),
      ...(kind.startsWith('home')?{}:{expanded:true as const}),
    });
    const school=block('school_local',10,21), shop=block('shop_local',12,18);
    const home=block('home_row',10,19,20);
    const east=block('home_row',24,19,20);
    const sites={
      plain:[school,shop,home,block('park_local',6,21)],
      ridge:[school,shop,block('home_row',14,19,20),east],
      snow:[school,block('shop_local',11,18),block('home_row',7,19,20),block('home_row',15,19,20),block('park_local',14,21)],
      rain:[school,shop,home,east,block('school_local',24,21),block('shop_local',26,18)],
    };
    WORLDS.free={id:'field-studio-'+level.id,name:level.name,size:FIELD_SIZE,budget:120,day:0,sites:freeSites,
      buildings:sites[level.id],roads:[...row(20,6,16),...row(20,21,33)].map(c=>({...c,locked:true,paid:0}))};
    return;
  }
  WORLDS.free = {
    id:'field-v1-'+level.id, name:level.name, size:FIELD_SIZE, budget:240, day:0, sites:freeSites,
    buildings:[seed('village','home_row',10,19,0,10),
      {...seed('village-market','shop_local',12,18,0),expanded:true}],
    roads:[...row(20,6,16),...row(20,21,33)].map(c=>({...c,locked:true,paid:0})),
  };
}

export function districtAt(c: Cell, mode: Mode) {
  const land = landAt(c, WORLDS[mode].size);
  if (land.terrain === 'water') return '河流';
  if (land.buffer) return '河岸缓冲带';
  if (land.reserve) return land.reserve;
  if (WORLDS[mode].size===FIELD_SIZE) return c.x<18?'西岸':'东岸';
  if (mode === 'challenge') return c.x <= 7 ? '西岸街区' : '东岸街区';
  const band = c.y < 14 ? 0 : c.y < 26 ? 2 : 4;
  return DISTRICTS[band + Number(c.x >= 18)].name;
}
