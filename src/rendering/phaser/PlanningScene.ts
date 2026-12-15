import { housePivot, renderHome, residence } from '../isometric/residences.ts';
import districtModels from '../../visual-d2/architecture-d2.webp?inline';
import Phaser from 'phaser';
import type { Session, Tool } from '../../application/session.ts';
import { BUILDING_IDS, type BuildingId } from '../../content/buildings.ts';
import { bridgeSiteAt, type BridgeSite } from '../../content/riverbanks.ts';
import { DISTRICTS, districtAt } from '../../content/worlds.ts';
import { buildingFootprint, geometry, hasExpandedLot, type Facing } from '../../domain/buildings/geometry.ts';
import type { Command, Evaluation } from '../../domain/construction.ts';
import { cell, inside, key, landAt, type Cell } from '../../domain/map/grid.ts';
import { roadStroke } from '../../domain/roads/network.ts';
import { ART_ORIGIN, BRIDGE_ART, MAP_ORIGIN, bridgeDeckTile, paintBridge, paintMap } from '../isometric/illustration.ts';
import architecture from '../isometric/architecture.webp?inline';
import { pickCell, project, tileCenter, tileCorners } from '../isometric/projection.ts';
import { animateCity } from './life.ts';
import type { Movement } from '../isometric/journeys.ts';
import { D3_REGION, PRODUCTION_SHEET, SPATIAL_SHEET, productionFrame, type ArtTrial } from '../isometric/assets.ts';
import { BRIDGE_TEXTURE, paintPlant, paintProductionBridge, PLANT_FRAME, PLANTS, productionMap, vegetation } from '../isometric/production.ts';

export interface MapFeedback {
  cell: Cell | null;
  text: string;
  tone: 'normal' | 'valid' | 'invalid' | 'warning';
}
export type StudyLayer = 'none' | 'school' | 'roads' | 'ecology' | 'resilience';

type Gesture =
  | { kind: 'pan'; x: number; y: number; scrollX: number; scrollY: number; click: boolean }
  | { kind: 'road'; start: Cell; axis: 'x' | 'y' | null }
  | { kind: 'click'; x: number; y: number };

const architectureKey = 'architecture-models';
const architectureFrame = (kind: BuildingId, facing: Facing, anchor: Cell) =>
  (BUILDING_IDS.findIndex((id) => id === kind) * 2 + ((anchor.x + anchor.y) & 1)) * 4 + facing;
const bridgeTexture = 'structure:bridge';
import { expedition } from '../../content/expedition.ts';
import { startWeather } from './weather.ts';

const depthAt = ({ x, y }: { x: number; y: number }) => 10 + y + x * 0.0001;

function canvas(width: number, height: number) {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  return element;
}

export class PlanningScene extends Phaser.Scene {
  private get world() { return this.session.get().index.world; }
  private get canvasSize() { return { width: this.world.size * 64 + 28, height: this.world.size * 32 + 44 }; }
  private get centerY() { return this.world.size * 16 - 6; }
  private ground!: Phaser.Textures.CanvasTexture;
  private outlines!: Phaser.GameObjects.Graphics;
  private schoolOverlay!: Phaser.GameObjects.Graphics;
  private studyRoutes!: Phaser.GameObjects.Graphics;
  private studyLayer: StudyLayer = 'none';
  private ghost!: Phaser.GameObjects.Image;
  private refreshLife?:ReturnType<typeof animateCity>;
  setTraffic(flow?:Movement){this.refreshLife?.(flow,false);}
  private structures = new Map<string, Phaser.GameObjects.Image>();
  private grid?: Phaser.GameObjects.Graphics;
  private bridgeGhosts: Phaser.GameObjects.Image[] = [];
  private hovered: Cell | null = null;
  private gesture: Gesture | null = null;
  private fit = 1;
  private lastFeedback = '';
  private browseMode = false;

  constructor(private readonly session: Session, private readonly feedback: (value: MapFeedback) => void,
    private readonly trial?: ArtTrial, private readonly surround?: HTMLCanvasElement | null) {
    super('riverbanks');
  }

  preload() {
    this.load.spritesheet(architectureKey, architecture, { frameWidth: 188, frameHeight: 184 });
    this.load.spritesheet(PRODUCTION_SHEET.id, this.trial?.architecture ?? districtModels, {
      frameWidth: PRODUCTION_SHEET.frameWidth, frameHeight: PRODUCTION_SHEET.frameHeight,
    });
    if (this.trial?.spatialArchitecture) {
      const {id,frameWidth,frameHeight} = SPATIAL_SHEET;
      this.load.spritesheet(id,this.trial.spatialArchitecture,{frameWidth,frameHeight});
    }
  }

  create() {
    const dimensions = this.canvasSize;
    const ground = this.textures.addCanvas('riverbank-terrain', canvas(dimensions.width, dimensions.height));
    if (!ground) throw new Error('Could not create terrain texture');
    this.ground = ground;
    this.add.image(-dimensions.width / 2, -MAP_ORIGIN.y, ground.key).setOrigin(0);
    if (!this.textures.exists(bridgeTexture)) {
      const art = canvas(BRIDGE_ART.width, BRIDGE_ART.height);
      paintBridge(art);
      this.textures.addCanvas(bridgeTexture, art);
    }
    this.createStreetArt();
    if (expedition?.id==='snow' || expedition?.id==='rain') startWeather(this,expedition.id,this.world.size);
    this.outlines = this.add.graphics().setDepth(10_000);
    this.schoolOverlay = this.add.graphics().setDepth(5);
    this.studyRoutes = this.add.graphics().setDepth(9_850);
    this.ghost = this.add.image(0, 0, architectureKey, 0).setOrigin(0).setDepth(9_900).setVisible(false);
    this.bridgeGhosts = this.world.sites.map((site) => this.bridgeSprite(site).setDepth(9_900).setVisible(false));
    this.input.mouse?.disableContextMenu();

    this.input.on('pointerdown', this.pointerDown, this);
    this.input.on('pointermove', this.pointerMove, this);
    this.input.on('pointerup', this.pointerUp, this);
    this.input.on('pointerupoutside', this.cancelGesture, this);
    this.input.on('gameout', this.leaveMap, this);
    this.input.on('wheel', (_pointer: Phaser.Input.Pointer, _objects: unknown[], _dx: number, dy: number) => {
      if (!dy || this.gesture) return;
      const { x, y } = _pointer;
      this.changeZoom(dy < 0 ? 1.16 : 1 / 1.16, x, y);
      this.hoverAt(x, y);
    });
    const resize = () => this.fitMap();
    this.scale.on('resize', resize);
    const getState = this.session.get;
    let previous = getState();
    const unsubscribe = this.session.subscribe(() => {
      const next = getState();
      if (next.city !== previous.city) {
        if (next.city.roads !== previous.city.roads || next.city.bridges !== previous.city.bridges
            || (next.city.buildings !== previous.city.buildings &&
              (next.city.buildings.length !== previous.city.buildings.length ||
                next.city.buildings.some((building, i) => {
                  const before = previous.city.buildings[i];
                  return building.id !== before.id || building.kind !== before.kind || building.facing !== before.facing || building.expanded !== before.expanded
                    || key(building.anchor) !== key(before.anchor);
                })))) this.drawCity();
        this.refreshLife?.(next.simulation);
      }
      if (next.city !== previous.city || next.selection !== previous.selection) this.drawStudyLayer();
      if (next.tool !== previous.tool) this.gesture = null;
      const redraw = next.tool !== previous.tool || next.facing !== previous.facing
        || next.selection !== previous.selection || next.city !== previous.city;
      previous = next;
      if (redraw) this.drawCursor();
    });
    this.events.once('shutdown', () => {
      this.scale.off('resize', resize);
      unsubscribe();
      this.structures.clear();
    });
    this.drawCity();
    if(this.trial?.spatialArchitecture)this.refreshLife=animateCity(this,this.session,this.structures,!!this.game.canvas.closest('.atlas'));
    this.drawStudyLayer();
    this.fitMap();
    if (this.trial) {
      const oldTown = new URLSearchParams(window.location.search).get('view') === 'oldtown';
      this.visitDistrict(oldTown ? DISTRICTS[0].center : D3_REGION.center);
      if (oldTown) this.stepZoom(1.65);
      if(this.game.canvas.closest('.atlas')){
        this.visitDistrict({x:10,y:13});
        this.stepZoom(1.6);
      }
      if(this.world.id.startsWith('field-studio-')){
        this.visitDistrict({x:expedition?.id==='plain'||expedition?.id==='snow'?12:18,y:20});
      }
    }
  }

  private createStreetArt() {
    if (!this.textures.exists(BRIDGE_TEXTURE)) {
      const bridge = canvas(BRIDGE_ART.width, BRIDGE_ART.height);
      paintProductionBridge(bridge);
      this.textures.addCanvas(BRIDGE_TEXTURE, bridge);
    }
    for (const kind of PLANTS) {
      const texture = `d3-plant:${kind}`;
      if (this.textures.exists(texture)) continue;
      const art = canvas(PLANT_FRAME.width*2, PLANT_FRAME.height*2);
      paintPlant(art, kind);
      this.textures.addCanvas(texture, art);
    }
    const grid = this.add.graphics().setDepth(2).setVisible(false);
    grid.lineStyle(1, 0xdedfc6, .24);
    const minX=0, minY=0, maxX=this.world.size-1, maxY=maxX;
    for (let x = minX; x <= maxX + 1; x++) {
      const a = project(x,minY), b = project(x,maxY+1);
      grid.lineBetween(a.x,a.y,b.x,b.y);
    }
    for (let y = minY; y <= maxY + 1; y++) {
      const a = project(minX,y), b = project(maxX+1,y);
      grid.lineBetween(a.x,a.y,b.x,b.y);
    }
    this.grid = grid;
  }

  private buildingSprite(sprite: Phaser.GameObjects.Image, kind: BuildingId, anchor: Cell, facing: Facing, expanded?: true) {
    const p = project(anchor.x,anchor.y);
    const style = residence(kind,anchor);
    if (style) {
      const warm = ((anchor.x*3+anchor.y) & 2) !== 0;
      const id = ['home',style,facing,Number(warm)].join(':');
      if (!this.textures.exists(id)) this.textures.addCanvas(id,renderHome(kind,facing,style,warm));
      return sprite.setTexture(id).setOrigin(0).setScale(1/3).setPosition(p.x-housePivot.x,p.y-housePivot.y);
    }
    if ((expanded || kind === 'home_midrise') && this.textures.exists(SPATIAL_SHEET.id)) {
      const { id, rows, anchor: pivot, scale } = SPATIAL_SHEET;
      const row = rows[kind as keyof typeof rows];
      return sprite.setTexture(id,row*4+facing).setOrigin(0).setScale(scale).setPosition(p.x-pivot.x,p.y-pivot.y);
    }
    const production = this.textures.exists(PRODUCTION_SHEET.id);
    const pivot = production ? PRODUCTION_SHEET.anchor : ART_ORIGIN;
    return sprite.setTexture(production ? PRODUCTION_SHEET.id : architectureKey,
      production ? productionFrame(kind,anchor,facing) : architectureFrame(kind,facing,anchor))
      .setOrigin(0).setScale(production ? PRODUCTION_SHEET.scale : 1).setPosition(p.x-pivot.x,p.y-pivot.y);
  }

  private drawCity() {
    const { city, index } = this.session.get();
    paintMap(this.ground.getCanvas(), index, this.world.size, productionMap(index,city.spatial));
    this.ground.refresh();
    const used = new Set<string>();
    const image = (id: string, create: () => Phaser.GameObjects.Image) => {
      used.add(id);
      const existing = this.structures.get(id);
      if (existing) return existing;
      const sprite = create();
      this.structures.set(id,sprite);
      return sprite;
    };
    for (const building of city.buildings) {
      const { kind, anchor, facing } = building;
      const front = buildingFootprint(building);
      const foot = project(anchor.x+front.width,anchor.y+front.height);
      this.buildingSprite(image(building.id, () => this.add.image(0,0,architectureKey)), kind,anchor,facing,building.expanded).setDepth(depthAt(foot));
    }
    for (const { site } of index.bridges) image(`bridge:${site.id}`,() => this.bridgeSprite(site));
    for (const plant of vegetation(index)) {
      const texture = `d3-plant:${plant.kind}`;
      const foot = project(plant.at.x,plant.at.y);
      image(`plant:${plant.id}`,() => this.add.image(0,0,texture)).setTexture(texture).setOrigin(0)
        .setScale(.5).setPosition(foot.x-PLANT_FRAME.anchor.x,foot.y-PLANT_FRAME.anchor.y).setDepth(depthAt(foot));
    }
    for (const [id,sprite] of this.structures) {
      if (used.has(id)) continue;
      sprite.destroy();
      this.structures.delete(id);
    }
    this.paintSurround();
  }

  // Static scenery continues below the glass. Cursor, grid and hit testing
  // stay in Phaser. Rebuild only after edits, moving the layer via CSS on pan.
  private readonly surroundPad = 100;
  private paintSurround() {
    const layer = this.surround;
    if (!layer) return;
    const ground = this.ground.getCanvas();
    const scale = .75;
    const pad = this.surroundPad;
    const width = ground.width * scale;
    const height = (ground.height + pad) * scale;
    if (layer.width !== width || layer.height !== height) {
      layer.width = width;
      layer.height = height;
    }
    const ctx = layer.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(scale,0,0,scale,0,0);
    ctx.clearRect(0,0,ground.width,ground.height+pad);
    ctx.drawImage(ground,0,pad);
    for (const sprite of [...this.structures.values()].sort((a,b)=>a.depth-b.depth)) {
      const f = sprite.frame;
      ctx.drawImage(f.source.image as CanvasImageSource, f.cutX,f.cutY,f.cutWidth,f.cutHeight,
        sprite.x+ground.width/2,sprite.y+MAP_ORIGIN.y+pad,sprite.displayWidth,sprite.displayHeight);
    }
    layer.style.width = ground.width+'px';
    layer.style.height = (ground.height+pad)+'px';
  }

  private alignSurround() {
    const layer = this.surround;
    const host = layer?.parentElement;
    if (!layer || !host) return;
    const {zoom,width,height,scrollX,scrollY} = this.cameras.main;
    const view = this.game.canvas.getBoundingClientRect();
    const outer = host.getBoundingClientRect();
    const x = view.left-outer.left + width/2 - (scrollX + width/2 + this.canvasSize.width/2)*zoom;
    const y = view.top-outer.top + height/2 - (scrollY + height/2 + MAP_ORIGIN.y + this.surroundPad)*zoom;
    layer.style.transform = 'translate3d('+x+'px,'+y+'px,0) scale('+zoom+')';
  }

  private bridgeSprite(site: BridgeSite) {
    const { x, y } = project(site.cells[0].x, site.cells[0].y);
    const foot = project(site.east.x, site.east.y + 1);
    const texture = site.cells.length === 4 ? BRIDGE_TEXTURE : bridgeTexture;
    return this.add.image(x - BRIDGE_ART.x, y - BRIDGE_ART.y, texture).setOrigin(0).setDepth(depthAt(foot));
  }

  private fitMap() {
    const camera = this.cameras.main;
    this.fit = Math.min((camera.width - 18) / this.canvasSize.width, (camera.height - 82) / this.canvasSize.height);
    camera.setZoom(Math.max(0.08, this.fit));
    camera.centerOn(0, this.centerY);
    this.alignSurround();
    this.session.setZoom(camera.zoom);
    this.hovered = null;
    this.drawCursor();
  }

  resetView() { if (this.outlines) this.fitMap(); }

  visitDistrict(cell: Cell) {
    if (!this.outlines) return;
    const camera = this.cameras.main;
    const center = tileCenter(cell);
    camera.setZoom(Math.max(this.fit, Math.min(1.10, camera.width / 720)));
    camera.centerOn(center.x, center.y);
    this.alignSurround();
    this.session.setZoom(camera.zoom);
    this.hovered = null;
    this.drawCursor();
  }

  setStudyLayer(layer: StudyLayer) {
    this.studyLayer = layer;
    if (this.schoolOverlay) this.drawStudyLayer();
  }

  private drawStudyLayer() {
    const graphic = this.schoolOverlay;
    graphic.clear();
    const routes = this.studyRoutes;
    routes.clear();
    if (this.studyLayer === 'none') return;
    const { city, index, simulation, selection } = this.session.get();
    const segment = (from: string, to: string, color: number, width: number) => {
      const a = index.network.get(from), b = index.network.get(to);
      if (!a || !b) return;
      const p = tileCenter(a.cell), q = tileCenter(b.cell);
      routes.lineStyle(width + 2, 0xf5f2d8, 0.74).lineBetween(p.x, p.y, q.x, q.y);
      routes.lineStyle(width, color, .98).lineBetween(p.x, p.y, q.x, q.y);
    };
    const shade = (lot: Cell, color: number) => {
      const corners = tileCorners(lot);
      graphic.fillStyle(color, .42).fillPoints(corners, true);
      graphic.lineStyle(2, color, .9).strokePoints(corners, true);
    };
    if (this.studyLayer === 'roads') {
      for (const edge of simulation.jobs.traffic) segment(edge.a, edge.b, edge.load > 1 ? 0xb94530 : edge.load >= .7 ? 0xb66a20 : 0x21766d, 3 + 5 * Math.min(1, edge.load));
      return;
    }
    if (this.studyLayer === 'ecology') {
      for (let y = 0; y < this.world.size; y++) for (let x = 0; x < this.world.size; x++) {
        const lot = cell(x, y);
        if (!landAt(lot, this.world.size).buffer) continue;
        shade(lot, index.network.get(key(lot))?.kind === 'bridge' ? 0xbf551e : 0x287841);
      }
      for (const building of city.buildings) {
        if (building.kind === 'park_local') for (const lot of buildingFootprint(building).cells) shade(lot, 0x287841);
      }
      return;
    }
    if (this.studyLayer === 'resilience') {
      const edge = simulation.score.worstEdge;
      for (const building of city.buildings) {
        if (simulation.score.stressHomes.includes(building.id)) {
          for (const lot of buildingFootprint(building).cells) shade(lot, 0xd2552e);
        }
      }
      if (edge) segment(edge.a, edge.b, 0xc32f2a, 7);
      return;
    }
    const selected = selection ? index.occupancy.get(key(selection)) : undefined;
    const route = selected ? simulation.school.homes.get(selected.id)?.route : undefined;
    if (route) for (let i = 1; i < route.length; i++) segment(route[i - 1], route[i], 0x225b8d, 4);
    for (const building of city.buildings) {
      const service = simulation.school.homes.get(building.id);
      const school = simulation.school.schools.get(building.id);
      if (!service && !school) continue;
      const reachable = school?.connected || service?.status === 'covered' || service?.status === 'potential';
      const color = school?.connected ? 0x225b8d : reachable ? 0x156849 : 0xa14428;
      for (const cell of buildingFootprint(building).cells) {
        const corners = tileCorners(cell);
        graphic.fillStyle(color, 0.34).fillPoints(corners, true);
        graphic.lineStyle(3, color, 1);
        if (reachable) graphic.strokePoints(corners, true);
        else corners.forEach((a, i) => {
          const b = corners[(i + 1) % corners.length];
          for (const t of [0, 0.34, 0.67]) {
            graphic.lineBetween(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t,
              a.x + (b.x - a.x) * (t + 0.2), a.y + (b.y - a.y) * (t + 0.2));
          }
        });
      }
    }
  }

  setBrowseMode(active: boolean) {
    this.browseMode = active;
    this.gesture = null;
  }

  stepZoom(factor: number) {
    if (!this.outlines) return;
    const { width, height } = this.cameras.main;
    this.changeZoom(factor, width / 2, height / 2);
  }

  // With Phaser's centered camera origin and zero rotation, scroll + half the viewport is the world center.
  private worldAt(x: number, y: number) {
    const camera = this.cameras.main;
    const midX = camera.width / 2;
    const midY = camera.height / 2;
    return {
      x: camera.scrollX + midX + (x - midX) / camera.zoom,
      y: camera.scrollY + midY + (y - midY) / camera.zoom,
    };
  }

  private changeZoom(factor: number, x: number, y: number) {
    const camera = this.cameras.main;
    const before = this.worldAt(x, y);
    const minZoom = Math.max(0.08, this.fit * 0.72);
    camera.setZoom(Phaser.Math.Clamp(camera.zoom * factor, minZoom, Math.max(1.85, minZoom)));
    const after = this.worldAt(x, y);
    this.panTo(camera.scrollX + before.x - after.x, camera.scrollY + before.y - after.y);
    this.session.setZoom(camera.zoom);
  }

  private panTo(x: number, y: number) {
    const camera = this.cameras.main;
    const rangeX = Math.max(180, (this.canvasSize.width - camera.width / camera.zoom) / 2 + 155);
    const rangeY = Math.max(120, (this.canvasSize.height - camera.height / camera.zoom) / 2 + 122);
    camera.setScroll(
      Phaser.Math.Clamp(x, -camera.width / 2 - rangeX, -camera.width / 2 + rangeX),
      Phaser.Math.Clamp(y, this.centerY - camera.height / 2 - rangeY, this.centerY - camera.height / 2 + rangeY),
    );
    this.alignSurround();
  }

  private pointerDown(pointer: Phaser.Input.Pointer) {
    this.hoverAt(pointer.x, pointer.y);
    const tool = this.session.get().tool;
    const camera = this.cameras.main;
    if (pointer.middleButtonDown() || pointer.rightButtonDown() || tool === 'select') {
      this.gesture = { kind: 'pan', x: pointer.x, y: pointer.y, scrollX: camera.scrollX,
        scrollY: camera.scrollY, click: pointer.leftButtonDown() && !this.browseMode };
    } else if (tool === 'road' && this.hovered) {
      this.gesture = { kind: 'road', start: this.hovered, axis: null };
    } else if (pointer.leftButtonDown()) {
      this.gesture = { kind: 'click', x: pointer.x, y: pointer.y };
    }
    this.drawCursor();
  }

  private pointerMove(pointer: Phaser.Input.Pointer) {
    const gesture = this.gesture;
    if (gesture?.kind === 'pan' && Math.hypot(pointer.x - gesture.x, pointer.y - gesture.y) >= 4) {
      gesture.click = false;
      const zoom = this.cameras.main.zoom;
      this.panTo(gesture.scrollX - (pointer.x - gesture.x) / zoom, gesture.scrollY - (pointer.y - gesture.y) / zoom);
    }
    this.hoverAt(pointer.x, pointer.y);
  }

  private roadCells(end: Cell) {
    const gesture = this.gesture;
    if (gesture?.kind !== 'road') return [end];
    if (!gesture.axis && key(gesture.start) !== key(end)) {
      gesture.axis = Math.abs(end.x - gesture.start.x) >= Math.abs(end.y - gesture.start.y) ? 'x' : 'y';
    }
    return roadStroke(gesture.start, end, gesture.axis ?? 'x');
  }

  private command(tool: Tool, selected: Cell): Command | null {
    if (tool === 'select') return null;
    if (tool === 'road') return { type: 'roads', cells: this.roadCells(selected) };
    if (tool === 'bridge') return { type: 'bridge', cell: selected };
    if (tool === 'demolish') return { type: 'demolish', cell: selected };
    return { type: 'build', kind: tool, anchor: selected, facing: this.session.get().facing };
  }

  private pointerUp(pointer: Phaser.Input.Pointer) {
    const gesture = this.gesture;
    const selected = this.cellAt(pointer.x, pointer.y);
    const tool = this.session.get().tool;
    if (gesture?.kind === 'pan') {
      if (gesture.click && Math.hypot(pointer.x - gesture.x, pointer.y - gesture.y) < 4) {
        this.session.select(inside(selected, this.world.size) ? selected : null);
      }
    } else if (gesture && inside(selected, this.world.size)
        && (gesture.kind === 'road' || Math.hypot(pointer.x - gesture.x, pointer.y - gesture.y) < 7)) {
      const command = this.command(tool, selected);
      if (command) this.session.commit(command);
    }
    this.gesture = null;
    this.hoverAt(pointer.x, pointer.y, true);
  }

  private cancelGesture() {
    this.gesture = null;
    this.leaveMap();
  }

  private leaveMap() {
    this.hovered = null;
    this.drawCursor();
  }

  private hoverAt(x: number, y: number, force = false) {
    const target = this.cellAt(x, y);
    const next = inside(target, this.world.size) ? target : null;
    if (!force && next && this.hovered && key(next) === key(this.hovered)) return;
    if (!force && !next && !this.hovered) return;
    this.hovered = next;
    this.drawCursor();
  }

  private cellAt(x: number, y: number) {
    const world = this.worldAt(x, y);
    const { tool, index } = this.session.get();
    if (tool === 'select' || tool === 'demolish' || tool === 'bridge') {
      const sites = tool === 'bridge' ? this.world.sites : index.bridges.map(({ site }) => site);
      for (const site of sites) {
        const anchor = project(site.cells[0].x, site.cells[0].y);
        const offset = site.cells.findIndex((_, i) => Phaser.Geom.Polygon.Contains(
          new Phaser.Geom.Polygon(bridgeDeckTile(i)), world.x - anchor.x, world.y - anchor.y));
        if (offset >= 0) return site.cells[offset];
      }
    }
    return pickCell(world);
  }

  private outline(c: Cell, color: number, alpha: number) {
    const corners = tileCorners(c);
    this.outlines.fillStyle(color, alpha).fillPoints(corners, true);
    this.outlines.lineStyle(2, color, 0.95).strokePoints(corners, true);
  }

  private roadPreview(cells: readonly Cell[], color: number) {
    for (const [i, c] of cells.entries()) {
      const p = tileCenter(c);
      this.outlines.fillStyle(color, 1).fillCircle(p.x, p.y, 2.8);
      const next = cells[i + 1];
      if (!next) continue;
      const q = tileCenter(next);
      this.outlines.lineStyle(2.5, color, 0.95);
      for (const t of [0.12, 0.41, 0.70]) {
        const dx = q.x - p.x, dy = q.y - p.y;
        this.outlines.lineBetween(p.x + dx * t, p.y + dy * t, p.x + dx * (t + 0.14), p.y + dy * (t + 0.14));
      }
    }
  }

  private guidance?: Phaser.GameObjects.Graphics;
  showPlan(cells:readonly Cell[],color=0xffc149) {
    if(!this.outlines) return;
    const g=this.guidance??=this.add.graphics().setDepth(9870);
    g.clear();
    for(const c of cells){
      const corners=tileCorners(c);
      g.fillStyle(color,.35).fillPoints(corners,true);
      g.lineStyle(2,color,1).strokePoints(corners,true);
    }
    if(cells.length){
      const p=tileCenter(cells[0]);
      g.lineStyle(3,0xffffff,1).strokeCircle(p.x,p.y,10);
      g.fillStyle(color,1).fillCircle(p.x,p.y,6);
    }
  }

  private drawCursor() {
    this.outlines.clear();
    this.ghost.setVisible(false);
    this.bridgeGhosts.forEach((ghost) => ghost.setVisible(false));
    const { tool, selection, index } = this.session.get();
    this.grid?.setVisible(tool !== 'select');
    if (selection) {
      this.selectionCells(selection).forEach((c) => this.outline(c, 0x315c4c, 0.17));
    }
    const c = this.hovered;
    if (tool === 'bridge') return this.drawBridgePreview(c);
    if (!c) return this.report({ cell: null, text: '', tone: 'normal' });
    const command = this.command(tool, c);
    if (!command) {
      const cells = this.selectionCells(c);
      const alreadySelected = selection && cells.some((target) => key(target) === key(selection));
      if (!alreadySelected) cells.forEach((target) => this.outline(target, 0xf6f5e0, 0.19));
      const { terrain } = landAt(c, this.world.size);
      const description = terrain === 'sand' ? ' · 沙地' : '';
      const node = index.network.get(key(c));
      const text = node?.kind === 'bridge' ? node.site.bridgeName : districtAt(c, this.session.get().city.mode) + description;
      return this.report({ cell: c, text, tone: 'normal' });
    }
    const result = this.session.preview(command);
    const warning = !!this.session.get().city.spatial && result.ok && result.reason.includes('入口尚未接路');
    const color = warning ? 0xd3a250 : result.ok ? 0x315c4c : 0xb96d68;
    if (command.type === 'build') {
      const expanded = this.session.get().city.spatial && hasExpandedLot(command.kind) ? true : undefined;
      this.buildingSprite(this.ghost,command.kind,c,command.facing,expanded).setVisible(true).setAlpha(result.ok ? 0.64 : 0.35);
      const { entrance, direction } = geometry(command.kind, c, command.facing, expanded);
      if (inside(entrance, this.world.size) && command.kind !== 'park_local') {
        const center = tileCenter(entrance);
        const arrow = { north: { x: 16, y: -8 }, south: { x: -16, y: 8 },
          east: { x: 16, y: 8 }, west: { x: -16, y: -8 } }[direction];
        this.outlines.lineStyle(2, 0xfbf3d8, 0.95).lineBetween(center.x, center.y, center.x + arrow.x, center.y + arrow.y);
      }
    }
    const cells = result.cells.filter((target) => inside(target, this.world.size));
    cells.forEach((target) => this.outline(target, color, 0.26));
    if (command.type === 'roads') this.roadPreview(cells, color);
    const label = this.session.get().city.spatial && command.type === 'build' ? ` · 占地 ${result.cells.length} 格` : '';
    this.report({ cell: c, text: previewText(command, result) + label, tone: warning ? 'warning' : result.ok ? 'valid' : 'invalid' });
  }

  private selectionCells(c: Cell) {
    const { index } = this.session.get();
    const building = index.occupancy.get(key(c));
    if (building) return buildingFootprint(building).cells;
    const node = index.network.get(key(c));
    return node?.kind === 'bridge' ? node.site.cells : [c];
  }

  private drawBridgePreview(hovered: Cell | null) {
    const activeSite = hovered && bridgeSiteAt(hovered, this.world.sites);
    const { index } = this.session.get();
    for (const [i, site] of this.world.sites.entries()) {
      const focused = activeSite?.id === site.id;
      const result = this.session.preview({ type: 'bridge', cell: site.cells[0] });
      const built = index.bridges.some((bridge) => bridge.site.id === site.id);
      const color = result.ok ? 0x24715c : built ? 0x546b66 : 0xc65853;
      site.cells.forEach((c) => this.outline(c, color, focused ? 0.22 : 0.09));
      this.bridgeGhosts[i].setVisible(!built).setAlpha(focused ? 0.88 : 0.44);
      if (focused) {
        for (const end of [site.west, site.east]) {
          const p = tileCenter(end);
          const connected = index.network.get(key(end))?.kind === 'road';
          this.outlines.fillStyle(connected ? 0x24715c : 0xc65853, 1).fillCircle(p.x, p.y, 4);
        }
      }
    }
    if (!hovered) return this.report({ cell: null, text: '', tone: 'normal' });
    const command = { type: 'bridge', cell: hovered } as const;
    const result = this.session.preview(command);
    if (!activeSite) this.outline(hovered, 0xc65853, 0.19);
    this.report({ cell: hovered, text: result.ok && activeSite
      ? `${activeSite.name} · 可建桥 · 两端已接路 · ${result.cost} 点` : previewText(command, result),
    tone: result.ok ? 'valid' : 'invalid' });
  }

  private report(value: MapFeedback) {
    const signature = `${value.cell ? key(value.cell) : ''}${value.text}${value.tone}`;
    if (signature !== this.lastFeedback) {
      this.lastFeedback = signature;
      this.feedback(value);
    }
  }
}

function previewText(command: Command, result: Evaluation) {
  const cost = result.cost === 0 ? '' : result.cost > 0 ? ` · ${result.cost} 点` : ` · 返还 ${-result.cost} 点`;
  if (!result.ok) return result.reason + cost;
  if (command.type === 'roads') return (result.changed ? '可铺设道路' : '道路已铺设') + cost;
  if (command.type === 'demolish') return '可拆除' + cost;
  return (result.reason.includes('尚未接路') ? '可建造 · 入口尚未接路' : '可建造') + cost;
}
