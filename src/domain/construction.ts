import { BUILDINGS, type BuildingId } from '../content/buildings.ts';
import { bridgeCost, bridgeSiteAt } from '../content/riverbanks.ts';
import { buildingFootprint, hasExpandedLot, nextFacing, type Building, type Facing } from './buildings/geometry.ts';
import { type City, type CityIndex } from './city.ts';
import { inside, key, landAt, type Cell } from './map/grid.ts';
import { ROAD_COST, type Road } from './roads/network.ts';

export type Command =
  | { type: 'build'; kind: BuildingId; anchor: Cell; facing: Facing }
  | { type: 'roads'; cells: readonly Cell[] }
  | { type: 'bridge'; cell: Cell }
  | { type: 'demolish'; cell: Cell }
  | { type: 'rotate'; id: string };

type Failure = { ok: false; cells: readonly Cell[]; cost: number; reason: string };
type Success = {
  ok: true;
  cells: readonly Cell[];
  cost: number;
  city: City;
  changed: boolean;
  reason: string;
};
export type Evaluation = Failure | Success;

function fail(cells: readonly Cell[], reason: string, cost = 0): Failure {
  return { ok: false, cells, reason, cost };
}

function success(city: City, cells: readonly Cell[], cost: number, reason: string, changed = true): Success {
  return { ok: true, cells, cost, city, reason, changed };
}

function obstacle(c: Cell, index: CityIndex, ignoredBuilding?: string, allowRoad = false): string | undefined {
  if (!inside(c, index.world.size)) return '超出地图边界';
  if (index.network.get(key(c))?.kind === 'bridge') return '此处已有桥梁';
  const land = landAt(c, index.world.size);
  if (land.terrain === 'water') return '河面暂不可施工';
  if (land.reserve) return land.reserve + ' · 请绕行，禁止建设';
  if (land.buffer) return '请保留河岸缓冲带';
  const occupant = index.occupancy.get(key(c));
  if (occupant && occupant.id !== ignoredBuilding) return '与建筑占地重叠';
  if (!allowRoad && index.network.has(key(c))) return '此处已有道路';
}

function evaluateBuilding(city: City, index: CityIndex, building: Building, rotating: boolean): Evaluation {
  const footprint = buildingFootprint(building);
  const cost = rotating ? 0 : building.paid;
  for (const c of footprint.cells) {
    const reason = obstacle(c, index, rotating ? building.id : undefined);
    if (reason) return fail(footprint.cells, reason, cost);
  }
  if (cost > city.budget) return fail(footprint.cells, '建设点不足', cost);
  const connected = index.network.get(key(footprint.access))?.kind === 'road';
  const name = BUILDINGS[building.kind].name;
  const action = rotating ? '已旋转' : '已建造';
  return success({
    ...city,
    budget: city.budget - cost,
    nextId: city.nextId + (rotating ? 0 : 1),
    buildings: rotating
      ? city.buildings.map((b) => b.id === building.id ? building : b)
      : [...city.buildings, building],
  }, footprint.cells, cost, `${action}${name}${connected || building.kind === 'park_local' ? '' : ' · 入口尚未接路'}`);
}

function evaluateRoads(city: City, index: CityIndex, cells: readonly Cell[]): Evaluation {
  if (cells.length === 0) return fail([], '请选择道路地块');
  const axis = cells.every((c) => c.x === cells[0].x) ? 'y' : 'x';
  const cross = axis === 'x' ? 'y' : 'x';
  const continuous = cells.every((c, i) => c[cross] === cells[0][cross]
    && (i === 0 || Math.abs(c[axis] - cells[i - 1][axis]) === 1));
  const unique = [...new Map(cells.map((c) => [key(c), c])).values()];
  if (!continuous || unique.length !== cells.length) return fail(cells, '道路须沿一条网格轴连续铺设');
  const missing = cells.filter((c) => index.network.get(key(c))?.kind !== 'road');
  const cost = missing.length * ROAD_COST;
  for (const c of cells) {
    const reason = obstacle(c, index, undefined, true);
    if (reason) return fail(cells, reason, cost);
  }
  if (cost > city.budget) return fail(cells, '建设点不足', cost);
  if (missing.length === 0) return success(city, cells, 0, '道路已铺设', false);
  const roads: Road[] = missing.map((c) => ({ ...c, locked: false, paid: ROAD_COST }));
  return success({ ...city, roads: [...city.roads, ...roads], budget: city.budget - cost },
    cells, cost, `已铺设 ${roads.length} 格道路`);
}

function evaluateBridge(city: City, index: CityIndex, target: Cell): Evaluation {
  const { size, sites } = index.world;
  const site = bridgeSiteAt(target, sites);
  if (!site) return fail([target], city.mode === 'challenge' ? '只能在标出的北桥位或南桥位建桥' : '只能在三个标明的桥位建桥');
  const { cells, west, east, abutments, water } = site;
  const cost = bridgeCost(site);
  if (index.bridges.some(({ site: built }) => built.id === site.id)) return fail(cells, '此桥位已建桥', cost);
  const continuous = cells.every((c, i) => inside(c, size) && c.x === west.x + i + 1 && c.y === west.y)
    && east.x === west.x + cells.length + 1 && east.y === west.y;
  if (!continuous || abutments.some((c) => !landAt(c, size).buffer || landAt(c, size).terrain === 'water')
      || water.some((c) => landAt(c, size).terrain !== 'water')) {
    return fail(cells, '桥面须连续跨越河流，桥台须落在指定河岸', cost);
  }
  if (cells.some((c) => index.occupancy.has(key(c)) || index.network.has(key(c)))) {
    return fail(cells, '桥台或桥面与现有设施重叠', cost);
  }
  const endpoints = [[west, '西岸'], [east, '东岸']] as const;
  const disconnected = endpoints.filter(([c]) => index.network.get(key(c))?.kind !== 'road');
  if (disconnected.length) return fail(cells, `${disconnected.map(([, name]) => name).join('、')}端点缺少道路`, cost);
  if (cost > city.budget) return fail(cells, '建设点不足', cost);
  return success({
    ...city, budget: city.budget - cost, bridges: [...city.bridges, { siteId: site.id, paid: cost }],
  }, cells, cost, `已建成${site.bridgeName} · 两端道路已接通`);
}

function evaluateDemolition(city: City, index: CityIndex, c: Cell): Evaluation {
  const building = index.occupancy.get(key(c));
  if (building) {
    const { cells } = buildingFootprint(building);
    if (building.locked) return fail(cells, '预设建筑受保护');
    const refund = Math.floor(building.paid / 2);
    return success({
      ...city, budget: city.budget + refund, buildings: city.buildings.filter((b) => b.id !== building.id),
    }, cells, -refund, `已拆除${BUILDINGS[building.kind].name} · 返还 ${refund} 点`);
  }
  const node = index.network.get(key(c));
  if (!node) return fail([c], '这格没有可拆除的对象');
  if (node.kind === 'bridge') {
    const { site, instance } = index.bridges.find(({ site }) => site.id === node.site.id)!;
    const refund = Math.floor(instance.paid / 2);
    return success({
      ...city, budget: city.budget + refund, bridges: city.bridges.filter((bridge) => bridge.siteId !== site.id),
    }, site.cells, -refund, `已拆除${site.bridgeName} · 返还 ${refund} 点`);
  }
  if (node.road.locked) return fail([c], '预设道路受保护');
  const refund = Math.floor(node.road.paid / 2);
  return success({
    ...city, budget: city.budget + refund, roads: city.roads.filter((r) => key(r) !== key(c)),
  }, [c], -refund, `已拆除道路 · 返还 ${refund} 点`);
}

export function evaluate(city: City, index: CityIndex, command: Command): Evaluation {
  switch (command.type) {
    case 'build': {
      if (command.kind === 'home_midrise' && !city.spatial) return fail([command.anchor], '此场景未开放多层住宅');
      return evaluateBuilding(city, index, {
      id: `b-${city.nextId}`, kind: command.kind, anchor: command.anchor, facing: command.facing,
      paid: BUILDINGS[command.kind].cost, locked: false, residents: 0,
      ...(city.spatial && hasExpandedLot(command.kind) ? { expanded: true } : {}),
      }, false);
    }
    case 'roads': return evaluateRoads(city, index, command.cells);
    case 'bridge': return evaluateBridge(city, index, command.cell);
    case 'demolish': return evaluateDemolition(city, index, command.cell);
    case 'rotate': {
      const building = city.buildings.find((b) => b.id === command.id);
      if (!building) return fail([], '请选择建筑');
      if (building.locked) return fail([building.anchor], '预设建筑受保护');
      return evaluateBuilding(city, index, { ...building, facing: nextFacing(building.facing) }, true);
    }
  }
}
