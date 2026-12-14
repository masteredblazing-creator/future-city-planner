import { BUILDINGS, type BuildingId } from '../content/buildings.ts';
import { bridgeCost } from '../content/riverbanks.ts';
import { WORLDS, type Mode } from '../content/worlds.ts';
import { hasExpandedLot, type Facing } from '../domain/buildings/geometry.ts';
import { deriveCity, initialCity, type City } from '../domain/city.ts';
import { evaluate } from '../domain/construction.ts';
import { inside, key, type Cell } from '../domain/map/grid.ts';
import { assessCity } from '../domain/simulation.ts';

export const SAVE_KEY = 'future-city:riverbanks';
export const saveKey = (mode: Mode) => mode === 'free' ? 'future-city:district-studio' : SAVE_KEY;
export const SAVE_VERSION = 3;
export const SPATIAL_SAVE_VERSION = 4;
export const spatialSaveKey = (mode: Mode) => `future-city:d32:${WORLDS[mode].id}`;
type StoragePort = Pick<Storage, 'getItem' | 'setItem'>;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function integer(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

function coordinate(value: unknown, size: number): value is Cell {
  return record(value) && integer(value.x) && integer(value.y) && inside({ x: value.x, y: value.y }, size);
}

export function encode(city: City): string {
  return JSON.stringify({
    schemaVersion: city.spatial ? SPATIAL_SAVE_VERSION : SAVE_VERSION,
    scenarioId: WORLDS[city.mode].id, budget: city.budget, nextId: city.nextId,
    buildings: city.buildings.filter((b) => !b.locked).map(({ id, kind, anchor, facing, expanded }) => ({
      id,kind,anchor,facing,...(city.spatial ? { footprint:expanded ? 'expanded' : 'classic' } : {}),
    })),
    roads: city.roads.filter((r) => !r.locked).map(({ x, y }) => ({ x, y })),
    bridges: city.bridges.map(({ siteId, paid }) => ({ siteId, paid })),
    ...(city.steadyDays !== undefined ? {steadyDays:city.steadyDays} : {}),
    day: city.day, completed: city.completed, previousResidents: city.previousResidents,
    residents: Object.fromEntries(city.buildings.filter((b) => BUILDINGS[b.kind].residents > 0)
      .map(({ id, residents }) => [id, residents])),
  });
}

export function decode(raw: string, mode: Mode = 'challenge', spatial?: true): City {
  const world = WORLDS[mode];
  const data: unknown = JSON.parse(raw);
  if (!record(data) || (data.schemaVersion !== 1 && data.schemaVersion !== 2 && data.schemaVersion !== SAVE_VERSION &&
      !(spatial && data.schemaVersion === SPATIAL_SAVE_VERSION))
      || data.scenarioId !== world.id
      || !integer(data.budget) || data.budget < 0 || data.budget > world.budget
      || !integer(data.nextId) || data.nextId < 1 || !Array.isArray(data.buildings) || !Array.isArray(data.roads)
      || data.buildings.length + data.roads.length > world.size ** 2) {
    throw new Error('存档版本或结构不兼容');
  }
  const bridges: unknown = data.schemaVersion === 1 ? [] : data.bridges;
  if (!Array.isArray(bridges) || bridges.length > world.sites.length) throw new Error('桥梁存档损坏');
  let city = initialCity(mode);
  const ids = new Set<string>();
  for (const entry of data.buildings as unknown[]) {
    if (!record(entry) || typeof entry.id !== 'string' || !/^b-[1-9][0-9]*$/.test(entry.id)
        || Number(entry.id.slice(2)) >= data.nextId || ids.has(entry.id)
        || typeof entry.kind !== 'string' || !Object.hasOwn(BUILDINGS, entry.kind)
        || !coordinate(entry.anchor, world.size) || !integer(entry.facing) || entry.facing < 0 || entry.facing > 3) {
      throw new Error('建筑存档损坏，无法核对类型、编号或坐标');
    }
    const kind=entry.kind as BuildingId;
    const current=data.schemaVersion===SPATIAL_SAVE_VERSION;
    const expanded=current && entry.footprint==='expanded';
    if ((current && entry.footprint!=='classic' && !expanded) || (expanded && !hasExpandedLot(kind))
        || (!current && kind==='home_midrise')) throw new Error(`建筑 ${entry.id} 的占地规格不兼容`);
    const rules=expanded || kind==='home_midrise' ? {...city,spatial:true as const} : city;
    const result = evaluate(rules, deriveCity(city), {
      type: 'build', kind, anchor: entry.anchor, facing: entry.facing as Facing,
    });
    if (!result.ok) throw new Error(`建筑 ${entry.id}（${entry.anchor.x}, ${entry.anchor.y}）· ${result.reason}`);
    const last = result.city.buildings.at(-1)!;
    const { spatial: _replayProfile, ...replayed } = result.city;
    city = { ...replayed, buildings: [...city.buildings, { ...last, id: entry.id }] };
    ids.add(entry.id);
  }
  for (const entry of data.roads as unknown[]) {
    if (!coordinate(entry, world.size)) throw new Error('道路坐标损坏');
    const index = deriveCity(city);
    if (index.network.has(key(entry))) throw new Error('道路存档重复');
    const result = evaluate(city, index, { type: 'roads', cells: [entry] });
    if (!result.ok) throw new Error(`道路（${entry.x}, ${entry.y}）· ${result.reason}`);
    city = result.city;
  }
  for (const entry of bridges as unknown[]) {
    if (!record(entry)) throw new Error('桥梁存档损坏');
    const site = world.sites.find(({ id }) => id === entry.siteId);
    if (!site || entry.paid !== bridgeCost(site)) throw new Error('桥位或建设成本损坏');
    const result = evaluate(city, deriveCity(city), { type: 'bridge', cell: site.cells[0] });
    if (!result.ok) throw new Error(result.reason);
    city = result.city;
  }
  if (data.budget > city.budget) throw new Error('存档预算与建造记录不符');
  city = { ...city, budget: data.budget, nextId: data.nextId, ...(spatial ? {spatial} : {}) };
  if (data.schemaVersion === 1 || data.schemaVersion === 2) return city;
  if (!integer(data.day) || data.day < 0 || typeof data.completed !== 'boolean') throw new Error('回合存档损坏');
  const residents = validateResidents(data.residents, city);
  const previousResidents = data.previousResidents === null ? null : validateResidents(data.previousResidents, city);
  if (data.day === 0 && previousResidents !== null) throw new Error('回合记录与天数不符');
  city = { ...city, day: data.day, completed: data.completed, previousResidents,
    buildings: city.buildings.map((building) => ({ ...building, residents: residents[building.id] ?? 0 })) };
  if (world.id.startsWith('field-') && data.steadyDays !== undefined) {
    if (!integer(data.steadyDays) || data.steadyDays<0 || data.steadyDays>Math.min(city.day,3)) throw new Error('稳定天数异常');
    city={...city,steadyDays:data.steadyDays};
  }
  if (city.completed && !assessCity(city).task.ready) throw new Error('通关记录与规划状态不符');
  return city;
}

function validateResidents(value: unknown, city: City): Readonly<Record<string, number>> {
  const homes = city.buildings.filter((b) => BUILDINGS[b.kind].residents > 0);
  if (!record(value) || Object.keys(value).length !== homes.length) throw new Error('人口存档损坏');
  return Object.fromEntries(homes.map(({ id, kind }) => {
    const count = value[id];
    if (!integer(count) || count < 0 || count > BUILDINGS[kind].residents) throw new Error('住宅人口超出容量');
    return [id, count];
  }));
}

export function loadSave(storage: StoragePort, mode: Mode = 'challenge', spatial?: true) {
  try {
    const raw = storage.getItem(spatial ? spatialSaveKey(mode) : saveKey(mode));
    return { city: raw === null ? initialCity(mode,spatial) : decode(raw, mode, spatial),
      status: raw === null ? '未保存' : '已恢复本地进度', blocked:false };
  } catch (error) {
    return { city: initialCity(mode,spatial), blocked:!!spatial,
      status: spatial ? `存档无法读取，原件已保留 · ${error instanceof Error ? error.message : '无法访问存档'}`
        : '存档无法读取，已打开初始地图' };
  }
}
