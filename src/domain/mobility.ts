import { BUILDINGS } from '../content/buildings.ts';
import { buildingFootprint, type Building } from './buildings/geometry.ts';
import type { City, CityIndex } from './city.ts';
import { key, type Cell } from './map/grid.ts';
import { BRIDGE_CAPACITY, ROAD_CAPACITY, roadEdgeId, roadPath, roadPaths } from './roads/network.ts';

export const JOB_RANGE = 24;
export const SCHOOL_RANGE = 18;
export const DEMAND_RATIO = 0.5;

function facility(building: Building, network: CityIndex['network']) {
  const footprint = buildingFootprint(building);
  const accessId = key(footprint.access);
  return { building, definition: BUILDINGS[building.kind], footprint,
    access: network.get(accessId)?.kind === 'road' ? accessId : null };
}
type Facility = ReturnType<typeof facility>;
type Route = { to: Facility; path: string[]; distance: number };

export function analyzeAccess(city: City, network: CityIndex['network'], closedEdge?: string) {
  const facilities = city.buildings.map((building) => facility(building, network));
  const shops = facilities.filter(({ definition }) => definition.jobs > 0);
  const schools = facilities.filter(({ definition }) => definition.students > 0);
  const cached = new Map<string, ReturnType<typeof roadPaths>>();
  const homes = facilities.filter(({ definition }) => definition.residents > 0).map((home) => {
    const parents = home.access ? (cached.get(home.access) ?? roadPaths(network, home.access, closedEdge)) : null;
    if (home.access && parents) cached.set(home.access, parents);
    const routes = (targets: Facility[]): Route[] => {
      if (!parents) return [];
      return targets.flatMap((to) => {
        const path = to.access ? roadPath(parents, to.access) : null;
        return path ? [{ to, path, distance: path.length + 1 }] : [];
      });
    };
    return { ...home, jobRoutes: routes(shops), schoolRoutes: routes(schools) };
  });
  return { facilities, homes, schools, shops };
}

type Access = ReturnType<typeof analyzeAccess>;

function footprintDistance(a: readonly Cell[], b: readonly Cell[]) {
  return Math.min(...a.flatMap((x) => b.map((y) => Math.abs(x.x - y.x) + Math.abs(x.y - y.y))));
}

// Preserve the actual split assignments so animations never infer trips from proximity.
export interface Journey {
  from:string; to:string; path:readonly string[]; count:number;
  origin:Cell; destination:Cell;
}
function journey(home:Facility,to:Facility,path:string[],count:number):Journey{
  return {from:home.building.id,to:to.building.id,path,count,
    origin:home.footprint.entrance,destination:to.footprint.entrance};
}

export function allocateSchools(access: Access) {
  const journeys:Journey[]=[];
  const assigned = new Map<string, number>();
  const used = new Map<string, number>();
  const pairs = access.homes.flatMap((home) => home.schoolRoutes.filter((route) => route.distance <= SCHOOL_RANGE)
    .map((route) => ({ home, ...route })));
  pairs.sort((a, b) => a.distance - b.distance || a.to.building.id.localeCompare(b.to.building.id)
    || a.home.building.id.localeCompare(b.home.building.id));
  for (const { home, to, path } of pairs) {
    const served = assigned.get(home.building.id) ?? 0;
    const seats = used.get(to.building.id) ?? 0;
    const count = Math.min(home.building.residents - served, to.definition.students - seats);
    if(count>0) journeys.push(journey(home,to,path,count));
    assigned.set(home.building.id, served + count);
    used.set(to.building.id, seats + count);
  }
  let affected = 0;
  const homes = new Map(access.homes.map((home) => {
    const served = assigned.get(home.building.id) ?? 0;
    const nearest = home.schoolRoutes.reduce<Route | null>((best, route) => !best || route.distance < best.distance
      || (route.distance === best.distance && route.to.building.id < best.to.building.id) ? route : best, null);
    const distance = nearest?.distance ?? Infinity;
    const nearSchools = access.schools.filter((school) => footprintDistance(home.footprint.cells, school.footprint.cells) <= SCHOOL_RANGE);
    const status = distance <= SCHOOL_RANGE ? (served < home.building.residents ? 'capacity'
      : home.building.residents > 0 ? 'covered' : 'potential')
      : !access.schools.length ? 'missing' : !nearSchools.length ? 'far'
      : home.schoolRoutes.some(({ to }) => nearSchools.includes(to)) ? 'detour' : 'disconnected';
    affected += home.building.residents - served;
    return [home.building.id, { served, distance: nearest?.distance ?? null, route: nearest?.path ?? [], status }] as const;
  }));
  const total = access.homes.reduce((sum, { building }) => sum + building.residents, 0);
  const served = total - affected;
  const schools = new Map(access.schools.map(({ building, definition, access }) => [building.id, {
    served: used.get(building.id) ?? 0, capacity: definition.students, connected: access !== null,
  }]));
  return { journeys, homes, schools, total, served, ratio: total ? served / total : null };
}

export function allocateJobs(access: Access, network: CityIndex['network']) {
  const journeys:Journey[]=[];
  const demandByHome = new Map(access.homes.map(({ building }) => [building.id, Math.ceil(DEMAND_RATIO * building.residents)]));
  const jobsByShop = new Map<string, number>(access.shops.map(({ building, definition, access }) => [building.id, access ? definition.jobs : 0]));
  const demand = [...demandByHome.values()].reduce((sum, value) => sum + value, 0);
  const jobs = [...jobsByShop.values()].reduce((sum, value) => sum + value, 0);
  const pairs = access.homes.flatMap((home) => home.jobRoutes.filter((route) => route.distance <= JOB_RANGE)
    .map((route) => ({ home, ...route })));
  pairs.sort((a, b) => a.distance - b.distance || a.home.building.id.localeCompare(b.home.building.id)
    || a.to.building.id.localeCompare(b.to.building.id));
  const flows = new Map<string, { a: string; b: string; count: number; capacity: number }>();
  let employed = 0;
  let distanceSum = 0;
  for (const { home, to, path, distance } of pairs) {
    const homeId = home.building.id, shopId = to.building.id;
    const needed = demandByHome.get(homeId)!, available = jobsByShop.get(shopId)!;
    const count = Math.min(needed, available);
    if (count === 0) continue;
    journeys.push(journey(home,to,path,count));
    demandByHome.set(homeId, needed - count);
    jobsByShop.set(shopId, available - count);
    employed += count;
    distanceSum += count * distance;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      const edge = roadEdgeId(a, b);
      const flow = flows.get(edge);
      if (flow) flow.count += count;
      else flows.set(edge, { a, b, count, capacity: network.get(a)?.kind === 'bridge'
        || network.get(b)?.kind === 'bridge' ? BRIDGE_CAPACITY : ROAD_CAPACITY });
    }
  }
  const traffic = [...flows].map(([id, flow]) => ({ id, ...flow, load: flow.count / flow.capacity }));
  traffic.sort((a, b) => b.load - a.load || a.id.localeCompare(b.id));
  const peakByBridge = new Map<string, number>();
  for (const edge of traffic) {
    const first = network.get(edge.a), second = network.get(edge.b);
    const bridge = first?.kind === 'bridge' ? first : second?.kind === 'bridge' ? second : null;
    if (bridge && !peakByBridge.has(bridge.site.id)) peakByBridge.set(bridge.site.id, edge.load);
  }
  const shops = new Map(access.shops.map(({ building, definition, access }) => [building.id, {
    jobs: access ? definition.jobs : 0, filled: access ? definition.jobs - jobsByShop.get(building.id)! : 0,
  }]));
  return { journeys, jobs, demand, employed, gap: demand - employed, averageDistance: employed ? distanceSum / employed : null,
    unfilledByHome: demandByHome, shops, traffic, peakByBridge };
}
