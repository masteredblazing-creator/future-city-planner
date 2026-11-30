export const BUILDINGS = {
  home_small: { name: '小住宅', width: 1, height: 1, cost: 12, capacity: '12 人', residents: 12, jobs: 0, students: 0, art: 'cottage' },
  home_row: { name: '联排住宅', width: 2, height: 1, cost: 22, capacity: '24 人', residents: 24, jobs: 0, students: 0, art: 'terrace' },
  shop_local: { name: '社区商铺', width: 1, height: 1, cost: 12, capacity: '24 岗位', residents: 0, jobs: 24, students: 0, art: 'market' },
  school_local: { name: '社区学校', width: 1, height: 1, cost: 22, capacity: '72 人服务当量', residents: 0, jobs: 0, students: 72, art: 'school' },
  park_local: { name: '社区公园', width: 1, height: 1, cost: 10, capacity: '生态设施', residents: 0, jobs: 0, students: 0, art: 'garden' },
  home_midrise: { name: '多层住宅', width: 2, height: 2, cost: 34, capacity: '48 人', residents: 48, jobs: 0, students: 0, art: 'midrise' },
} as const;

export type BuildingId = keyof typeof BUILDINGS;
export const BUILDING_IDS = ['home_small', 'home_row', 'shop_local', 'school_local', 'park_local'] as const;

export const LAND_USE = {
  home_small: '居住用地', home_row: '居住用地', home_midrise: '居住用地',
  shop_local: '商业用地', school_local: '公共服务用地', park_local: '公共绿地',
} as const satisfies Record<BuildingId, string>;
