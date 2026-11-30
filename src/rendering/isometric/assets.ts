import { BUILDINGS, type BuildingId } from '../../content/buildings.ts';
import type { BridgeSite } from '../../content/riverbanks.ts';
import type { Facing } from '../../domain/buildings/geometry.ts';
import type { Cell } from '../../domain/map/grid.ts';

export const PRODUCTION_SHEET = {
  id: 'd3-architecture',
  path: 'src/visual-d2/architecture-d2.webp',
  width: 1504, height: 3680, frameWidth: 376, frameHeight: 368, scale: 0.5,
  anchor: { x: 94, y: 102 },
  source: 'Prototype D2 · scripts/render-d2-models.py',
  license: '项目原创素材，沿用项目授权；未引入第三方素材',
  facings: [0, 1, 2, 3] as const,
};

export const D3_REGION = { minX: 9, maxX: 31, minY: 16, maxY: 25, center: { x: 19, y: 20 } } as const;
export const D3_BRIDGE = 'district-bridge-1';
export const D3_SAVE_KEY = 'future-city:d3:district-studio';

const d2Source = 'src/visual-d2/materials.ts';
const proceduralLicense = '项目原创程序化素材，沿用项目授权';
export const SCENE_ART = {
  road: { id: 'street-surface', name: '街道与交叉口', path: d2Source, source: 'D2 Canvas 道路',
    license: proceduralLicense, tile: { width:64,height:32 }, anchor: {x:0,y:0}, visualHeight:0,
    masks: 16, depth: 'ground' },
  bridge: { id:'d3-bridge', name:'市心桥', path:d2Source, source:'D2 Canvas 桥面及护栏',
    license:proceduralLicense, width:180,height:114,anchor:{x:40,y:22},visualHeight:13,
    facing:'x',footprint:'bridge-site-cells',depth:'east-end' },
  terrain: { id:'d3-terrain', name:'草地、缓冲带和河道', path:'src/rendering/isometric/production.ts',
    source:'D2 材质与市心地图地表',license:proceduralLicense,tile:{width:64,height:32},
    anchor:{x:0,y:0},visualHeight:0,depth:'ground' },
  plants: { id:'d3-plant', name:'树木、灌木、芦苇和街灯', path:'src/rendering/isometric/production.ts',
    source:'D2 Canvas 植被和街具',license:proceduralLicense,width:68,height:56,anchor:{x:26,y:39},
    visualHeight:30,footprint:'visual-only',depth:'sprite-foot' },
} as const;

export interface ArtTrial {
  readonly architecture: string;
  readonly spatialArchitecture?: string;
}

export function inArtRegion({ x, y }: Cell) {
  return x >= D3_REGION.minX && x <= D3_REGION.maxX && y >= D3_REGION.minY && y <= D3_REGION.maxY;
}

export function usesProductionBridge(site: BridgeSite) {
  return site.id === D3_BRIDGE && site.cells.every(inArtRegion);
}

function model(id: string, name: string, kind: BuildingId, row: number, height: number) {
  const { width, height: depth } = BUILDINGS[kind];
  return {
    ...PRODUCTION_SHEET, id, name, kind, row, visualHeight: height,
    footprint: { width, height: depth }, depth: 'footprint-front-corner',
  } as const;
}

export const BUILDING_ART = {
  home_small: [
    model('home-detached', '坡屋顶独栋住宅', 'home_small', 0, 44),
    model('home-courtyard', '现代庭院住宅', 'home_small', 1, 36),
  ],
  home_row: [
    model('row-brick-slate', '红砖联排 · 灰瓦', 'home_row', 2, 50),
    model('row-brick-clay', '红砖联排 · 棕瓦', 'home_row', 3, 50),
  ],
  shop_local: [
    model('shop-awning-ochre', '社区商铺 · 暖色遮阳棚', 'shop_local', 4, 29),
    model('shop-awning-teal', '街角商铺 · 青绿遮阳棚', 'shop_local', 5, 29),
  ],
  school_local: [
    model('school-civic', '社区学校 · 公共入口', 'school_local', 6, 40),
    model('school-landscaped', '社区学校 · 入口绿化变体', 'school_local', 7, 40),
  ],
  park_local: [
    model('park-court', '社区公园 · 步道水景', 'park_local', 8, 24),
    model('park-grove', '社区公园 · 树冠变体', 'park_local', 9, 24),
  ],
} as const satisfies Record<Exclude<BuildingId,'home_midrise'>, readonly [ReturnType<typeof model>, ReturnType<typeof model>]>;

export function productionFrame(kind: BuildingId, anchor: Cell, facing: Facing) {
  return kind === 'home_midrise' ? facing : BUILDING_ART[kind][(anchor.x + anchor.y) & 1].row * PRODUCTION_SHEET.facings.length + facing;
}

export const SPATIAL_SHEET = {
  id:'d32-sites', path:'src/visual-d32/sites.webp', frameWidth:576, frameHeight:528,
  anchor:{ x:144,y:116 }, scale:.5, facings:PRODUCTION_SHEET.facings,
  visualBounds:{left:-144,top:-116,right:144,bottom:148},
  rows:{ home_midrise:0, shop_local:1, school_local:2, park_local:3 },
  source:'scripts/render-d32-sites.py', license:PRODUCTION_SHEET.license,
} as const;
