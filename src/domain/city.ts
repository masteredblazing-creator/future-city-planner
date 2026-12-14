import type { BridgeSite } from '../content/riverbanks.ts';
import { WORLDS, type Mode } from '../content/worlds.ts';
import { buildingFootprint, type Building } from './buildings/geometry.ts';
import { key } from './map/grid.ts';
import { buildNetwork, roadDistance, type Road } from './roads/network.ts';

export interface Bridge {
  readonly siteId: BridgeSite['id'];
  readonly paid: number;
}

export interface City {
  readonly mode: Mode;
  readonly day: number;
  readonly steadyDays?: number;
  readonly completed: boolean;
  readonly previousResidents: Readonly<Record<string, number>> | null;
  readonly budget: number;
  readonly nextId: number;
  readonly buildings: readonly Building[];
  readonly roads: readonly Road[];
  readonly bridges: readonly Bridge[];
  readonly spatial?: true;
}

export function initialCity(mode: Mode = 'challenge', spatial?: true): City {
  const world = WORLDS[mode];
  return { mode, day: world.day, completed: false, previousResidents: null,
    budget: world.budget, nextId: 1, buildings: world.buildings, roads: world.roads, bridges: [],
    ...(spatial ? { spatial } : {}) };
}

export function deriveCity(city: City) {
  const occupancy = new Map<string, Building>();
  for (const building of city.buildings) {
    for (const c of buildingFootprint(building).cells) {
      occupancy.set(key(c), building);
    }
  }
  const world = WORLDS[city.mode];
  const bridges = world.sites.flatMap((site) => {
    const instance = city.bridges.find((bridge) => bridge.siteId === site.id);
    return instance ? [{ site, instance }] : [];
  });
  const network = buildNetwork(city.roads, bridges.map(({ site }) => site));
  return { world, occupancy, bridges, network,
    banksConnected: world.sites.some(({ west, east }) => roadDistance(network, west, east) !== null) };
}

export type CityIndex = ReturnType<typeof deriveCity>;
