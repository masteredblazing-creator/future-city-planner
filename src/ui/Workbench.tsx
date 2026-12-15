import { isPreview } from '../persistence/browser.ts';
import { InspectorSwitch, ModelBadge, Contours } from './Glass.tsx';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { type Session, type SessionState, type Tool } from '../application/session.ts';
import { BUILDINGS } from '../content/buildings.ts';
import { BRIDGE_SITES, bridgeCost, bridgeSiteAt } from '../content/riverbanks.ts';
import { DISTRICTS, districtAt, type Mode } from '../content/worlds.ts';
import { FACINGS, buildingFootprint, geometry, hasExpandedLot } from '../domain/buildings/geometry.ts';
import { key, landAt } from '../domain/map/grid.ts';
import { ROAD_COST, roadShape } from '../domain/roads/network.ts';
import { MapCanvas } from '../rendering/phaser/MapCanvas.tsx';
import { D3_REGION, type ArtTrial } from '../rendering/isometric/assets.ts';
import type { MapFeedback, PlanningScene, StudyLayer } from '../rendering/phaser/PlanningScene.ts';
import { Icon, type IconName } from './Icon.tsx';
import { CityPanel, CityReview, EcologyDetails, pct, schoolStatuses, signed, workStatuses } from './CityReview.tsx';
import { SCHOOL_RANGE } from '../domain/mobility.ts';
import { assessCity } from '../domain/simulation.ts';
import { LayerExplanation, StudyPanel } from './StudyPanel.tsx';
import { LandUsePanel } from './LandUsePanel.tsx';

import { MotionButton } from './Atlas.tsx';
import { inStudio, StudioControls, StudioScore } from './Studio.tsx';
type WorkbenchTool = Tool | 'browse';
const tools: { id: WorkbenchTool; name: string; icon: IconName; cost?: number }[] = [
  { id: 'select', name: '地图选择', icon: 'select' },
  { id: 'browse', name: '平移浏览', icon: 'hand' },
  { id: 'demolish', name: '拆除', icon: 'demolish' },
  { id: 'road', name: '基础道路', icon: 'road', cost: ROAD_COST },
  { id: 'bridge', name: '道路桥梁', icon: 'bridge', cost: bridgeCost(BRIDGE_SITES[0]) },
  { id: 'home_small', name: BUILDINGS.home_small.name, icon: 'home', cost: BUILDINGS.home_small.cost },
  { id: 'home_row', name: BUILDINGS.home_row.name, icon: 'row', cost: BUILDINGS.home_row.cost },
  { id: 'home_midrise', name: BUILDINGS.home_midrise.name, icon: 'row', cost: BUILDINGS.home_midrise.cost },
  { id: 'shop_local', name: BUILDINGS.shop_local.name, icon: 'shop', cost: BUILDINGS.shop_local.cost },
  { id: 'school_local', name: BUILDINGS.school_local.name, icon: 'school', cost: BUILDINGS.school_local.cost },
  { id: 'park_local', name: BUILDINGS.park_local.name, icon: 'park', cost: BUILDINGS.park_local.cost },
];
const groups = [
  { name: '地图操作', layout: 'mode-tools', ids: ['select', 'browse', 'demolish'] },
  { name: '道路建设', layout: 'build-tools', ids: ['road', 'bridge'] },
  { name: '住宅与商业', layout: 'build-tools', ids: ['home_small', 'home_row', 'home_midrise', 'shop_local'] },
  { name: '公共设施', layout: 'build-tools', ids: ['school_local', 'park_local'] },
] as const;
const modeLabels: Partial<Record<WorkbenchTool, string>> = { select: '选择', browse: '平移' };
const buildingTypes = {
  home_small: '住宅建筑', home_row: '住宅建筑', home_midrise: '多层住宅建筑', shop_local: '商业建筑',
  school_local: '公共教育设施', park_local: '公共绿地',
};
const directionNames = { north: '北', east: '东', south: '南', west: '西' };
import { FieldMenu, Objectives } from './Expedition.tsx';
import { expedition } from '../content/expedition.ts';
const terrainNames = { grass: '自然草地', sand: '沙地', water: '河流' };

function Connection({ active, children }: { active: boolean; children: string }) {
  return <span className={`connection ${active ? 'connected' : 'unconnected'}`}>{children}</span>;
}

function BridgeTools({ state, session }: { state: SessionState; session: Session }) {
  const candidates = useMemo(() => state.index.world.sites.map((site) => {
    const command = { type: 'bridge', cell: site.cells[0] } as const;
    const result = session.preview(command);
    return { site, command, result, projected: result.ok ? assessCity(result.city) : null };
  }), [session, state.city, state.index.world]);
  return <>
    <div className="inspector-symbol bridge"><Icon name="bridge" size={28} /></div>
    <h3>道路桥梁</h3>
    <p className="detail-copy">点击地图上标出的桥位建桥。施工前，两端必须接上同轴道路。</p>
    <div className="bridge-candidates">
      {candidates.map(({ site, command, result, projected }) => {
        const built = state.index.bridges.some((bridge) => bridge.site.id === site.id);
        return <section key={site.id} className="bridge-candidate">
          <div><h4>{site.name}</h4><span>{result.cost} 点</span></div>
          <p>{result.ok ? `两端已接路 · 建成后余 ${result.city.budget} 点` : built ? '已建成' : result.reason}</p>
          {projected && <details className="city-fold">
            <summary>比较施工前后</summary>
            <dl>
              <div><dt>两岸</dt><dd>{state.index.banksConnected ? '已连通' : '断开 → 连通'}</dd></div>
              <div><dt>学校实配</dt><dd>{state.simulation.school.served} → {projected.school.served} 人</dd></div>
              <div><dt>就业实配</dt><dd>{state.simulation.jobs.employed} → {projected.jobs.employed} 人</dd></div>
              <div><dt>平均通勤</dt><dd>{state.simulation.jobs.averageDistance?.toFixed(1) ?? '—'} → {projected.jobs.averageDistance?.toFixed(1) ?? '—'} 步</dd></div>
              <div><dt>本桥负荷</dt><dd>{pct(projected.jobs.peakByBridge.get(site.id) ?? 0)}</dd></div>
              <div><dt>缓冲带保留</dt><dd>{pct(state.simulation.ecology.bufferRatio)} → {pct(projected.ecology.bufferRatio)}</dd></div>
              <div><dt>调蓄量变化</dt><dd>{signed(projected.ecology.retention - state.simulation.ecology.retention, 2)} 点</dd></div>
            </dl>
            <p>按当前人口估算。空住宅要等运行回合后才会产生实际需求。</p>
          </details>}
          <button type="button" disabled={!result.ok} onClick={() => {
            if (session.commit(command).ok) {
              session.choose('select');
              session.select(command.cell);
            }
          }}>建设{site.name}</button>
        </section>;
      })}
    </div>
  </>;
}

function Inspector({ state, session }: { state: SessionState; session: Session }) {
  const selected = state.selection;
  const building = selected ? state.index.occupancy.get(key(selected)) : undefined;
  const road = selected ? state.index.network.get(key(selected)) : undefined;
  const active = tools.find(({ id }) => id === state.tool)!;
  if (road?.kind === 'bridge') {
    const { site, instance } = state.index.bridges.find(({ site }) => site.id === road.site.id)!;
    const west = state.index.network.get(key(site.cells[0]))?.neighbors.get('west') === key(site.west);
    const east = state.index.network.get(key(site.cells[3]))?.neighbors.get('east') === key(site.east);
    return <>
      <div className="inspector-symbol bridge"><Icon name="bridge" size={28} /></div>
      <h3>{site.bridgeName}</h3>
      <p className="coordinate">端点 ({site.west.x}, {site.west.y}) → ({site.east.x}, {site.east.y})</p>
      <h4>桥梁参数</h4>
      <dl>
        <div><dt>类型</dt><dd>直线道路桥梁</dd></div>
        <div><dt>建设成本</dt><dd>{instance.paid} 点</dd></div>
        <div><dt>跨越水面</dt><dd>{site.water.length} 格</dd></div>
        <div><dt>本桥通行</dt><dd><Connection active={west && east}>{west && east ? '已贯通' : '未贯通'}</Connection></dd></div>
        <div><dt>最高通勤负荷</dt><dd>{pct(state.simulation.jobs.peakByBridge.get(site.id) ?? 0)}</dd></div>
      </dl>
      <h4>桥头接路</h4>
      <dl>
        <div><dt>西岸</dt><dd><Connection active={west}>{west ? '已接路' : '未接路'}</Connection></dd></div>
        <div><dt>东岸</dt><dd><Connection active={east}>{east ? '已接路' : '未接路'}</Connection></dd></div>
      </dl>
      <div className="planning-note">
        <Icon name="river" size={19} />
        <div><h4>跨河连接</h4><p>{west && east ? '这座桥让道路跨过河流，桥台占用了两格河岸缓冲带。' : '桥面仍跨在河上，补齐缺失的端点道路后，两岸才能经本桥通行。'}</p></div>
      </div>
      <div className="inspector-actions">
        <button className="danger" onClick={() => session.commit({ type: 'demolish', cell: road.cell })}>
          <Icon name="demolish" size={16} />拆除桥梁 · 返还 {Math.floor(instance.paid / 2)} 点
        </button>
      </div>
    </>;
  }
  if (building) {
    const definition = BUILDINGS[building.kind];
    const home = state.simulation.homes.get(building.id);
    const service = state.simulation.school.homes.get(building.id);
    const school = state.simulation.school.schools.get(building.id);
    const shop = state.simulation.jobs.shops.get(building.id);
    const { width, height, direction, access, entrance, landUse } = buildingFootprint(building);
    const connected = state.index.network.get(key(access))?.kind === 'road';
    return <>
      <ModelBadge anchor={building.anchor} kind={building.kind} facing={building.facing} expanded={building.expanded} />
      <h3>{definition.name}</h3>
      <p className="coordinate">地块 {building.anchor.x}, {building.anchor.y}</p>
      <h4>建筑参数</h4>
      <dl>
        <div><dt>建筑类型</dt><dd>{buildingTypes[building.kind]}</dd></div>
        <div><dt>占地</dt><dd>{width} × {height} 格</dd></div>
        {state.city.spatial && <><div><dt>占用地块</dt><dd>{width*height} 格</dd></div><div><dt>土地利用</dt><dd>{landUse}</dd></div></>}
        <div><dt>建设成本</dt><dd>{definition.cost} 点</dd></div>
        <div><dt>{building.kind === 'shop_local' ? '岗位' : building.kind === 'park_local' ? '用途' : '容量'}</dt><dd>{definition.capacity}</dd></div>
      </dl>
      <h4>入口与接路</h4>
      <dl>
        <div><dt>入口朝向</dt><dd>{directionNames[direction]}</dd></div>
        {state.city.spatial && <div><dt>入口地块</dt><dd>{entrance.x}, {entrance.y}</dd></div>}
        {building.kind !== 'park_local' && <div><dt>道路接入</dt><dd><span className={`connection ${connected ? 'connected' : 'unconnected'}`}>{connected ? '已接路' : '尚未接路'}</span></dd></div>}
      </dl>
      {home && service && <>
        <h4>入住与学校</h4>
        <dl>
          <div><dt>实际入住 / 潜在入住</dt><dd>{home.residents} / {home.target} 人</dd></div>
          {state.city.previousResidents && <div><dt>本回合人口变化</dt><dd>{signed(home.residents - (state.city.previousResidents[building.id] ?? 0))} 人</dd></div>}
          <div><dt>可达岗位</dt><dd>{home.reachableJobs} 人</dd></div>
          <div><dt>学校获配</dt><dd>{service.served} / {home.residents} 人</dd></div>
          <div><dt>距最近可达学校</dt><dd>{service.distance === null ? '无道路路径' : `${service.distance} 步`}</dd></div>
        </dl>
        <p className="detail-copy">{schoolStatuses[service.status]} · {workStatuses[home.workIssue]}。容量是入住上限，路网、岗位、学校和局部环境共同决定入住目标。</p>
      </>}
      {school && <>
        <h4>学校服务</h4>
        <dl><div><dt>服务半径</dt><dd>{SCHOOL_RANGE} 道路步</dd></div>
          <div><dt>实配 / 容量</dt><dd>{school.served} / {school.capacity} 人</dd></div>
          <div><dt>剩余容量</dt><dd>{school.capacity - school.served} 人</dd></div></dl>
        <p className="detail-copy">学校沿路网分配服务。即使地图上离得近，缺路或绕行也可能进不了服务范围。</p>
      </>}
      {shop && <><h4>岗位使用</h4><dl><div><dt>实际就业 / 有效岗位</dt><dd>{shop.filled} / {shop.jobs} 人</dd></div></dl></>}
      {building.kind === 'park_local' && <>
        <h4>生态指标 · 相对开局</h4><EcologyDetails state={state} />
        <p className="detail-copy">公园替代草地时，两者都计入绿地。公园的有效不透水比例更低，调蓄能力更高。</p>
      </>}
      {building.locked ? <p className="lock-label"><Icon name="lock" size={15} />预设建筑受保护</p> :
        <div className="inspector-actions">
          <button onClick={() => session.commit({ type: 'rotate', id: building.id })}><Icon name="rotate" size={16} />旋转</button>
          <button className="danger" onClick={() => session.commit({ type: 'demolish', cell: building.anchor })}>
            <Icon name="demolish" size={16} />拆除 · 返还 {Math.floor(building.paid / 2)} 点
          </button>
        </div>}
    </>;
  }
  if (selected) {
    const land = landAt(selected, state.index.world.size);
    const site = bridgeSiteAt(selected, state.index.world.sites);
    return <>
      <div className="inspector-symbol"><Icon name={road ? 'road' : land.terrain === 'water' ? 'river' : 'map'} size={28} /></div>
      <h3>{road ? roadShape(road.mask) : land.buffer ? '河岸缓冲带' : land.reserve ?? terrainNames[land.terrain]}</h3>
      <p className="coordinate">地块 {selected.x}, {selected.y} · {districtAt(selected, state.city.mode)}</p>
      <h4>{road ? '道路参数' : '建设条件'}</h4>
      <dl>
        <div><dt>基础地形</dt><dd>{land.reserve ?? (expedition?.id==='snow' && land.terrain!=='water'?'雪地':terrainNames[land.terrain])}</dd></div>
        {road ? <><div><dt>道路类型</dt><dd>基础道路</dd></div>
          <div><dt>建设成本</dt><dd>{ROAD_COST} 点</dd></div>
          <div><dt>相邻连接</dt><dd>{[...road.neighbors.keys()].map((d) => directionNames[d]).join('、') || '无'}</dd></div></>
          : <><div><dt>可建设</dt><dd>{land.terrain === 'water' || land.buffer || land.reserve ? '否' : '是'}</dd></div>
            <div><dt>河岸缓冲带</dt><dd>{land.buffer ? '是' : '否'}</dd></div>
            <div><dt>占用状态</dt><dd>未占用</dd></div></>}
        {site && <div><dt>候选桥位</dt><dd>{site.name}</dd></div>}
      </dl>
      {road && (road.road.locked ? <p className="lock-label"><Icon name="lock" size={15} />预设道路受保护</p> :
        <div className="inspector-actions"><button className="danger" onClick={() => session.commit({ type: 'demolish', cell: selected })}>
          <Icon name="demolish" size={16} />拆除 · 返还 {Math.floor(road.road.paid / 2)} 点</button></div>)}
      {land.buffer && <p className="detail-copy">河岸的预留生态空间，普通建筑和道路不可占用。</p>}
    </>;
  }
  if (state.tool === 'bridge') return <BridgeTools state={state} session={session} />;
  if (state.tool !== 'select') {
    const kind = state.tool in BUILDINGS ? state.tool as keyof typeof BUILDINGS : undefined;
    const definition = kind && BUILDINGS[kind];
    const footprint = kind && state.city.spatial ? geometry(kind,{x:0,y:0},state.facing,hasExpandedLot(kind) ? true : undefined) : undefined;
    return <>
      {kind ? <ModelBadge kind={kind} facing={state.facing} expanded={!!footprint} /> : <div className={`inspector-symbol ${state.tool}`}><Icon name={active.icon} size={28} /></div>}
      <h3>{active.name}</h3>
      {definition ? <>
        <dl>
          <div><dt>建设成本</dt><dd>{definition.cost} 点</dd></div>
          <div><dt>容量</dt><dd>{definition.capacity}</dd></div>
          {footprint && <><div><dt>占地</dt><dd>{footprint.width} × {footprint.height} 格</dd></div><div><dt>土地利用</dt><dd>{footprint.landUse}</dd></div></>}
          <div><dt>入口朝向</dt><dd>{directionNames[FACINGS[state.facing]]}</dd></div>
        </dl>
        <div className="inspector-actions"><button onClick={session.rotateTool}><Icon name="rotate" size={16} />旋转预览 <kbd>R</kbd></button></div>
      </> : state.tool === 'road' ? <>
        <p className="detail-copy">点击铺一格，沿同一网格轴拖动可连续铺设。松开鼠标提交预览。</p>
        <h4>道路参数</h4>
        <dl><div><dt>新增道路</dt><dd>{ROAD_COST} 点 / 格</dd></div><div><dt>已建道路</dt><dd>不重复扣费</dd></div></dl>
      </> : <p className="detail-copy">点击玩家建造的设施或道路，返还原建设成本的 50%。</p>}
    </>;
  }
  return <div className="empty-inspector">
    <div className="inspector-symbol"><Icon name="select" size={28} /></div>
    <h3>选择一个地块</h3>
    <p className="detail-copy">点击地图上的建筑、道路或地形，查看占地、用途与接路情况。</p>
    <details><summary>场地概况与河岸保护</summary>
    <dl>
      <div><dt>规划网格</dt><dd>{state.index.world.size} × {state.index.world.size}</dd></div>
      <div><dt>河岸缓冲带</dt><dd>禁止普通建设</dd></div>
    </dl>
    <div className="planning-note">
      <Icon name="river" size={19} />
      <div><h4>为什么要留出河岸？</h4><p>河岸缓冲带为雨水径流留出渗透空间，也为沿河动植物保留栖息地。</p></div>
    </div></details>
  </div>;
}

function rotateCurrent(session: Session) {
  const state = session.get();
  if (state.tool in BUILDINGS) session.rotateTool();
  else if (state.tool === 'select') {
    const building = session.selectedBuilding();
    if (building) session.commit({ type: 'rotate', id: building.id });
  }
}

export function Workbench({ session, switchMode, artTrial }: {
  session: Session; switchMode?: (mode: Mode) => void; artTrial?: ArtTrial;
}) {
  const state = useSyncExternalStore(session.subscribe, session.get);
  const free = state.city.mode === 'free';
  const world = state.index.world;
  const studio=inStudio(state);
  const frame = useRef<HTMLDivElement>(null);
  const surround = useRef<HTMLCanvasElement>(null);
  const scene = useRef<PlanningScene>(null);
  const [browsing, setBrowsing] = useState(false);
  const [drawer, setDrawer] = useState<'tools' | 'details' | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [analysis, setAnalysis] = useState(false);
  const [layer, setLayer] = useState<StudyLayer>('none');
  const [review, setReview] = useState<'round' | 'evaluation' | 'restart' | null>(null);
  const [feedback, setFeedback] = useState<MapFeedback>({ cell: null, text: '', tone: 'normal' });
  function choose(tool: WorkbenchTool) {
    setBrowsing(tool === 'browse');
    scene.current?.setBrowseMode(tool === 'browse');
    session.choose(tool === 'browse' ? 'select' : tool);
    setAnalysis(false);
    setDrawer(null);
  }
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement === frame.current) await document.exitFullscreen();
      else await frame.current?.requestFullscreen();
    } catch {
      frame.current?.querySelector('.map-stage')?.scrollIntoView({ block: 'nearest' });
    }
  }
  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === frame.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  useEffect(() => {
    const shortcuts = (e: KeyboardEvent) => {
      if (frame.current?.querySelector('dialog[open]')) return;
      if (e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) return;
      const lower = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (lower === 'z' || lower === 'y')) {
        e.preventDefault();
        if (lower === 'y' || e.shiftKey) session.redo();
        else session.undo();
      } else if (e.key === 'Escape') {
        setDrawer(null);
        setBrowsing(false);
        scene.current?.setBrowseMode(false);
        session.choose('select');
      }
      else if (lower === 'r' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) rotateCurrent(session);
    };
    window.addEventListener('keydown', shortcuts);
    return () => window.removeEventListener('keydown', shortcuts);
  }, [session]);
  useEffect(() => {
    if (state.selection) setAnalysis(false);
  }, [state.selection]);

  const { population, capacity } = state.simulation;
  const showStudy = analysis || (!state.selection && state.tool === 'select');
  const toggleLayer = (next: StudyLayer) => setLayer((current) => current === next ? 'none' : next);
  const active = tools.find(({ id }) => id === (browsing ? 'browse' : state.tool))!;
  const toolHint = browsing ? '拖动平移地图' : state.tool === 'select' ? '点击选择 · 拖动平移'
    : state.tool === 'road' ? '点击或沿一条网格轴拖动铺路'
    : state.tool === 'bridge' ? `点击高亮桥位建桥 · ${active.cost} 点`
    : state.tool === 'demolish' ? '点击待拆除的建筑或道路'
    : '点击建造 · R 旋转预览';
  const toolStatus = state.tool === 'bridge' && feedback.tone === 'valid' ? toolHint : state.notice || toolHint;
  return <div className={studio?'workbench studio-work':'workbench'} ref={frame} onPointerMove={(event) => {
    if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    const bounds = button.getBoundingClientRect();
    button.style.setProperty('--shine-x', (event.clientX - bounds.left) + 'px');
    button.style.setProperty('--shine-y', (event.clientY - bounds.top) + 'px');
  }}>
    <Contours />
    <div className="map-surround" aria-hidden="true"><canvas ref={surround} /></div>
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark"><Icon name="logo" size={26} /></span>
        <div><p>{studio||document.body.dataset.explore==='true'?'城市规划师':isPreview ? '开发试玩' : '城市规划师'}</p><h1>未来之城</h1></div>
      </div>
      <nav className="mode-switch" aria-label="游戏模式">
        {document.body.dataset.explore==='true'?<a href="?lab=atlas">← 返回地图册</a>:studio ? <><a href="?lab=atlas">地图册</a><button onClick={()=>setReview('round')}>实验报告</button></> : expedition ? <a href="./">返回首页</a> : artTrial ? <button type="button" aria-pressed="true" onClick={() => scene.current?.visitDistrict(D3_REGION.center)}>{state.city.spatial ? 'D3.2 空间规划试验' : 'D3 市心滨河测试区'}</button> : <>
          <button type="button" aria-pressed={!free} onClick={() => switchMode?.('challenge')}>首关挑战</button>
          <button type="button" aria-pressed={free} onClick={() => switchMode?.('free')}>自由规划</button>
          {import.meta.env.MODE === 'pages' && <a href="./spatial-d32.html">空间规划</a>}
        </>}
        {!studio && document.body.dataset.explore!=='true' && (expedition || import.meta.env.MODE==='pages' || import.meta.env.DEV) && <FieldMenu state={state}/>}
      </nav>
      <div className="resources">
        <div className={`resource budget ${state.city.budget < ROAD_COST ? 'low-budget' : ''}`}><span className="resource-icon"><Icon name="money" /></span>
          <span><small>建设资金</small><strong data-testid="budget"><span className="value-change" key={state.city.budget}>{state.city.budget}</span><i> 点</i></strong></span>
        </div>
        <div className="resource"><span className="resource-icon"><Icon name="people" /></span>
          <span><small>人口 / 容量</small><strong data-testid="population">{population}<i> / {capacity} 人</i></strong></span>
        </div>
        <div className="resource"><span className="resource-icon"><Icon name="calendar" /></span>
          <span><small>当前回合</small><strong data-testid="simulation-day">第 {state.city.day} 天</strong></span>
        </div>
      </div>
      <div className="save-pill"><span className={state.saveStatus.includes('失败') || state.saveStatus.includes('无法') ? 'dot warn' : 'dot'} />
        <span>{state.saveStatus}</span></div>
    </header>

    <main className="workspace">
      <aside id="planning-tools" className={`panel palette ${drawer === 'tools' ? 'is-open' : ''}`} aria-label="建设工具栏">
        <div className="panel-heading"><Icon name="tools" size={17} /><h2>建设工具</h2>
          <button className="icon-button drawer-close" aria-label="关闭建设工具" onClick={() => setDrawer(null)}><Icon name="close" size={16}/></button>
        </div>
        {groups.map((group) => <section className={`tool-group ${group.layout}`} key={group.name}>
          <h3>{group.name}</h3>
          <div className="tool-grid">
            {group.ids.filter((id) => id !== 'home_midrise' || state.city.spatial).map((id) => {
              const tool = tools.find((item) => item.id === id)!;
              return <button key={id} type="button"
                className={`tool ${tool.id} ${active.id === id ? 'active' : ''}`}
                aria-pressed={active.id === id} title={tool.name} data-testid={`tool-${tool.id}`} onClick={() => choose(tool.id)}>
                {id in BUILDINGS ? <ModelBadge kind={id as keyof typeof BUILDINGS} expanded={!!state.city.spatial} />
                  : <span className="tool-icon"><Icon name={tool.icon} size={18} /></span>}
                <span>{modeLabels[id] ?? tool.name}</span>
                {tool.cost !== undefined && <small>{tool.cost}<span> 点</span></small>}
              </button>;
            })}
          </div>
        </section>)}
      </aside>

      <section className="map-stage" aria-label={world.name} data-tool={state.tool}>
        <MapCanvas surround={surround} session={session} controller={scene} feedback={setFeedback} layer={layer} artTrial={artTrial} />
        {studio && <StudioControls session={session} state={state} scene={scene} surround={surround} choose={choose}
          report={review==='round'} close={()=>setReview(null)}/>}
        <div className="map-title">
          <span className="map-icon"><Icon name="map" size={21}/></span>
          <div><p>规划场地 <span>·</span> {world.size} × {world.size} 格</p><h2>{world.name}</h2></div>
        </div>
        <div className="orientation" aria-label="地图北向"><b>北</b><Icon name="compass" size={23}/></div>
        <output className={`bank-status ${state.index.banksConnected ? 'is-connected' : ''}`} data-testid="bank-connectivity">
          <Icon name={state.index.banksConnected ? 'check' : 'bridge'} size={15} />
          两岸道路{state.index.banksConnected ? '已连通' : '未连通'}
        </output>
        <button type="button" className="school-layer-toggle" aria-pressed={layer === 'school'} onClick={() => toggleLayer('school')}>
          <Icon name="school" size={15} />学校图层
        </button>
        {free && !expedition && <select aria-label="定位街区" className="district-select" defaultValue="" onChange={(event) => {
          const district = DISTRICTS.find(({ name }) => name === event.target.value);
          if (district) scene.current?.visitDistrict(district.center);
          else scene.current?.resetView();
          event.target.value = '';
        }}><option value="">定位街区</option>{DISTRICTS.map(({ name }) => <option key={name}>{name}</option>)}</select>}
        <LayerExplanation state={state} layer={layer} />
        <div className="legend" aria-label="地形图例">
          <span><i className="swatch grass"/>{expedition?.id==='snow'?'雪地':'草地'}</span>
          {expedition && <span><i className="swatch" style={{background:expedition.color}}/>{expedition.reserve}</span>}
          <span><i className="swatch sand"/>沙地</span>
          <span><i className="swatch water"/>河流</span>
          <span><i className="swatch buffer"/>缓冲带</span>
          <span><i className="swatch road"/>道路</span>
          {state.city.bridges.length > 0 && <span><i className="swatch bridge"/>桥梁</span>}
        </div>
        {feedback.cell && <span className={`map-feedback ${feedback.tone}`} data-testid="map-feedback">
          <Icon name={feedback.tone === 'valid' ? 'check' : feedback.tone === 'invalid' ? 'info' : 'select'} size={15}/>
          <span className="map-coord">{feedback.cell.x}, {feedback.cell.y}</span>{feedback.text}
        </span>}
      </section>

      <aside id="planning-details" className={`panel inspector ${drawer === 'details' ? 'is-open' : ''}`} aria-label="地块信息">
        <div className="panel-heading"><Icon name="info" size={17}/><h2>地块信息</h2>
          <button className="icon-button drawer-close" aria-label="关闭地块信息" onClick={() => setDrawer(null)}><Icon name="close" size={16}/></button>
        </div>
        <InspectorSwitch analysis={analysis} change={setAnalysis} />
        <div className="inspector-content" key={state.selection ? key(state.selection) : active.id}>
          {!state.selection && (studio ? !analysis && <StudioScore state={state}/> : <Objectives state={state}/>)}
          {showStudy && <StudyPanel state={state} layer={layer} change={toggleLayer} />}
          {analysis ? <>{state.city.spatial && <LandUsePanel state={state} />}<CityPanel state={state} report={() => setReview('evaluation')} submit={() => {
            if (session.submitPlan()) setReview('evaluation');
          }} /></> : <>
            <Inspector session={session} state={state} />
            {!state.selection && state.tool === 'select' && <button type="button" className="secondary-action mission-shortcut" onClick={() => setAnalysis(true)}>{free ? '查看规划分析' : '查看首关目标'}</button>}
          </>}
        </div>
      </aside>
      {drawer && <button className="drawer-scrim" aria-label="关闭侧栏" onClick={() => setDrawer(null)} />}
    </main>

    <footer className="bottom-bar">
      <div className="history">
        <button className="icon-button drawer-trigger" aria-label="打开建设工具" aria-controls="planning-tools" aria-expanded={drawer === 'tools'} onClick={() => setDrawer('tools')}><Icon name="tools" size={17}/><span>建设</span></button>
        <button className="icon-button drawer-trigger" aria-label="打开地块信息" aria-controls="planning-details" aria-expanded={drawer === 'details'} onClick={() => setDrawer('details')}><Icon name="info" size={17}/><span>详情</span></button>
        <button className="toolbar-button" disabled={!state.canUndo} onClick={session.undo} title="Ctrl + Z" aria-label="撤销">
          <Icon name="undo" size={17}/>撤销</button>
        <button className="toolbar-button" disabled={!state.canRedo} onClick={session.redo} title="Ctrl + Shift + Z" aria-label="重做">
          <Icon name="redo" size={17}/>重做</button>
      </div>
      <div className="run-controls">
        <div className="tool-status" aria-live="polite">
          <strong><Icon name={active.icon} size={14}/>{active.name}</strong><span>{toolStatus}</span>
        </div>
        <button type="button" className="primary-action run-action" onClick={() => {
          choose('select');
          session.advanceDay();
          setReview('round');
          setAnalysis(!studio);
        }}><svg aria-hidden="true" width="11" height="12" viewBox="0 0 11 12"><path fill="currentColor" d="M1 1Q1 0 2 .5L10 5.2Q11 6 10 6.8L2 11.5Q1 12 1 11Z"/></svg>运行一天</button>
        {state.city.previousResidents && <button type="button" className="secondary-action last-round" onClick={() => setReview('round')}>回合报告</button>}
        <button type="button" className="secondary-action" onClick={() => setReview('restart')}>重开<span className="restart-suffix">{free ? '规划' : '首关'}</span></button>
      </div>
      <div className="view-controls">
          {artTrial?.spatialArchitecture && <MotionButton/>}
        <button className="icon-button" onClick={() => scene.current?.stepZoom(1 / 1.2)} aria-label="缩小"><Icon name="minus" size={17}/></button>
        <output aria-label="地图缩放">{Math.round(state.zoom * 100)}%</output>
        <button className="icon-button" onClick={() => scene.current?.stepZoom(1.2)} aria-label="放大"><Icon name="plus" size={17}/></button>
        <button className="icon-button fit-button" onClick={() => scene.current?.resetView()} aria-label="适应地图"><Icon name="fit" size={17}/></button>
        <button className="icon-button fullscreen-button" onClick={toggleFullscreen} aria-label={fullscreen ? '退出全屏' : '全屏'} aria-pressed={fullscreen}><Icon name="fullscreen" size={17}/></button>
      </div>
    </footer>
    <CityReview state={state} mode={studio && review==='round'?null:review} close={() => setReview(null)} restart={session.restart} />
  </div>;
}
