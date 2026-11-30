import { WORLDS } from '../content/worlds.ts';
import { deriveCity, type City, type CityIndex } from './city.ts';
import { calculateEcology } from './ecology.ts';
import { allocateJobs, allocateSchools, analyzeAccess, DEMAND_RATIO, JOB_RANGE, SCHOOL_RANGE } from './mobility.ts';

export const LEVEL_TARGETS = {
  eastCapacity: 48, eastResidents: 32, schoolCoverage: 0.90, bufferRetention: 0.95, budget: 0,
};

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

function residentialPotential(access: ReturnType<typeof analyzeAccess>, ecology: ReturnType<typeof calculateEcology>, eastEdge: number) {
  return access.homes.map((home) => {
    const { building, footprint } = home;
    const eligible = home.jobRoutes.filter((route) => route.distance <= JOB_RANGE);
    const reachableJobs = eligible.reduce((sum, { to }) => sum + to.definition.jobs, 0);
    const closestJob = Math.min(...eligible.map(({ distance }) => distance));
    const capacity = home.definition.residents;
    const jobFactor = Math.min(1, reachableJobs / (DEMAND_RATIO * capacity));
    const accessFactor = reachableJobs ? 1 - closestJob / 120 : 0;
    const localQuality = ecology.localQuality(footprint.cells);
    const schoolReachable = home.schoolRoutes.some(({ distance }) => distance <= SCHOOL_RANGE);
    const target = Math.floor(capacity * jobFactor * accessFactor * (0.85 + 0.10 * localQuality + 0.05 * Number(schoolReachable)));
    const workIssue = !home.access || !home.jobRoutes.length ? 'disconnected' : !reachableJobs ? 'far'
      : jobFactor < 1 ? 'limited' : 'available';
    return { id: building.id, residents: building.residents, capacity, target, localQuality, reachableJobs,
      closestJob: Number.isFinite(closestJob) ? closestJob : null, jobFactor, accessFactor, schoolReachable,
      workIssue, connected: home.access !== null, east: footprint.entrance.x >= eastEdge } as const;
  });
}

function taskProgress(city: City, access: ReturnType<typeof analyzeAccess>, homes: ReturnType<typeof residentialPotential>,
  school: ReturnType<typeof allocateSchools>, ecology: ReturnType<typeof calculateEcology>) {
  const east = homes.filter((home) => home.east);
  const eastCapacity = east.reduce((total, home) => total + (home.connected ? home.capacity : 0), 0);
  const eastResidents = east.reduce((total, home) => total + home.residents, 0);
  const eastIds = new Set(east.map(({ id }) => id));
  const eastOccupied = access.homes.filter(({ building }) => eastIds.has(building.id) && building.residents > 0);
  const linkedHomes = eastOccupied.filter(({ schoolRoutes }) => schoolRoutes.some(({ to }) => to.building.id === 'west-school')).length;
  const checks = {
    eastCapacity: eastCapacity >= LEVEL_TARGETS.eastCapacity,
    eastResidents: eastResidents >= LEVEL_TARGETS.eastResidents,
    school: school.ratio !== null && school.ratio >= LEVEL_TARGETS.schoolCoverage,
    access: eastOccupied.length > 0 && linkedHomes === eastOccupied.length,
    buffer: ecology.bufferRatio >= LEVEL_TARGETS.bufferRetention,
    budget: city.budget >= LEVEL_TARGETS.budget,
  };
  return { eastCapacity, eastResidents, linkedHomes, occupiedHomes: eastOccupied.length, checks,
    ready: city.mode === 'challenge' && Object.values(checks).every(Boolean) };
}

function cityScore(city: City, index: CityIndex, access: ReturnType<typeof analyzeAccess>,
  eco: ReturnType<typeof calculateEcology>, school: ReturnType<typeof allocateSchools>, jobs: ReturnType<typeof allocateJobs>) {
  const worstEdge = jobs.traffic[0];
  const overload = jobs.traffic.length ? jobs.traffic.filter(({ load }) => load > 1).length / jobs.traffic.length : 0;
  const traffic = jobs.demand === 0 ? null : jobs.averageDistance === null ? 0
    : 0.50 * jobs.employed / jobs.demand + 0.30 * clamp(1 - jobs.averageDistance / JOB_RANGE) + 0.20 * (1 - overload);
  const ecoBase = 0.35 * clamp(eco.greenRatio / 0.30) + 0.25 * (1 - eco.sealedRatio) + 0.15;
  const ecology = eco.bufferTotal ? ecoBase + 0.25 * eco.bufferRatio : ecoBase / 0.75;
  const connectedHomes = access.homes.filter(({ access }) => access !== null);
  const connectedCapacity = connectedHomes.reduce((sum, { definition }) => sum + definition.residents, 0);
  const connectedResidents = connectedHomes.reduce((sum, { building }) => sum + building.residents, 0);
  const relevant = access.facilities.filter(({ building }) => building.kind !== 'park_local');
  const totalFootprint = relevant.reduce((sum, { footprint }) => sum + footprint.cells.length, 0);
  const connectedFootprint = relevant.reduce((sum, { footprint, access }) => sum + (access ? footprint.cells.length : 0), 0);
  const landUse = 0.60 * (connectedCapacity ? connectedResidents / connectedCapacity : 0)
    + 0.40 * (totalFootprint ? connectedFootprint / totalFootprint : 0);
  const stressSchools = worstEdge ? allocateSchools(analyzeAccess(city, index.network, worstEdge.id)) : school;
  const stress = stressSchools.ratio;
  const stressHomes = [...school.homes].filter(([id, outcome]) => outcome.served > (stressSchools.homes.get(id)?.served ?? 0))
    .map(([id]) => id);
  const resilience = stress === null ? null : 0.60 * eco.retentionRatio + 0.40 * stress;
  const total = traffic === null || school.ratio === null || resilience === null ? null
    : 100 * (0.25 * traffic + 0.25 * ecology + 0.20 * school.ratio + 0.15 * landUse + 0.15 * resilience);
  return { total, traffic, ecology, services: school.ratio, landUse, resilience, stress, worstEdge, stressHomes };
}

export function assessCity(city: City, index = deriveCity(city)) {
  const access = analyzeAccess(city, index.network);
  const ecology = calculateEcology(index);
  const homes = residentialPotential(access, ecology, index.world.sites[0].east.x);
  const school = allocateSchools(access);
  const jobs = allocateJobs(access, index.network);
  const task = taskProgress(city, access, homes, school, ecology);
  const score = cityScore(city, index, access, ecology, school, jobs);
  return { homes: new Map(homes.map((home) => [home.id, home])), population: school.total,
    capacity: homes.reduce((sum, home) => sum + home.capacity, 0), targetPopulation: homes.reduce((sum, home) => sum + home.target, 0),
    school, jobs, ecology, task, score };
}

export type CityAssessment = ReturnType<typeof assessCity>;

export function advanceCity(city: City, assessment: CityAssessment): City {
  const previousResidents = Object.fromEntries([...assessment.homes].map(([id, home]) => [id, home.residents]));
  const buildings = city.buildings.map((building) => {
    const home = assessment.homes.get(building.id);
    if (!home) return building;
    const residents = clamp(home.residents + clamp(home.target - home.residents, -3, 6), 0, home.capacity);
    return residents === building.residents ? building : { ...building, residents };
  });
  return { ...city, buildings, day: city.day + 1, previousResidents, completed: false };
}

export function assessPreviousRound(city: City) {
  const previous = city.previousResidents;
  return previous ? assessCity({ ...city, buildings: city.buildings.map((building) => ({
    ...building, residents: previous[building.id] ?? 0,
  })) }) : null;
}

export function compareWithoutBridges(city: City) {
  if (!city.bridges.length) return null;
  return assessCity({ ...city, bridges: [] });
}

export function budgetSpent(city: City) { return WORLDS[city.mode].budget - city.budget; }
