import { useEffect, useMemo, useRef } from 'react';
import type { SessionState } from '../application/session.ts';
import { initialCity } from '../domain/city.ts';
import { JOB_RANGE } from '../domain/mobility.ts';
import { assessCity, assessPreviousRound, budgetSpent, compareWithoutBridges, LEVEL_TARGETS } from '../domain/simulation.ts';
import { Icon } from './Icon.tsx';

const openings = { challenge: assessCity(initialCity()), free: assessCity(initialCity('free')) };

export const schoolStatuses = {
  covered: '已覆盖', potential: '空住宅 · 潜在可达', capacity: '学校容量不足',
  missing: '缺少学校', far: '距离过远', detour: '道路绕行，超过服务范围', disconnected: '近处有学校，道路不通',
} as const;

export const workStatuses = {
  disconnected: '没有通往岗位的道路', far: `最近岗位超过 ${JOB_RANGE} 道路步`,
  limited: '可达岗位偏少', available: '可达岗位充足',
} as const;

export const pct = (ratio: number | null) => ratio === null ? '暂无居民' : `${(ratio * 100).toFixed(1).replace(/\.0$/, '')}%`;
export const signed = (value: number, digits = 0) => value === 0 ? '0' : `${value > 0 ? '+' : '−'}${Math.abs(value).toFixed(digits)}`;
const steps = (distance: number | null) => distance === null ? '无可达路径' : `${distance.toFixed(1).replace(/\.0$/, '')} 步`;

function nextActions(state: SessionState) {
  if (state.city.mode === 'free') return [];
  const { task, homes, school } = state.simulation;
  const tips: string[] = [];
  if (!task.checks.buffer) tips.push('拆除一座桥，释放两个桥台的缓冲带占地。');
  if (!state.index.banksConnected) tips.push('在任一候选桥位建桥，连通两岸的预设道路。');
  if (!task.checks.eastCapacity) tips.push('在东岸增加住宅容量，并把住宅入口朝向道路。');
  if (task.occupiedHomes && !task.checks.access) tips.push('检查东岸已入住住宅的入口，补接通往西岸学校的道路。');
  const outcomes = [...school.homes.values()];
  if (!task.checks.school && outcomes.some(({ status }) => status === 'capacity')) tips.push('在可达位置增加学校容量。');
  if (!task.checks.school && outcomes.some(({ status }) => status === 'far' || status === 'detour')) tips.push('缩短到学校的道路，或把学校设在未受服务的住宅附近。');
  if (!task.checks.eastResidents && task.checks.eastCapacity && state.index.banksConnected) {
    const target = [...homes.values()].filter(({ east }) => east).reduce((sum, home) => sum + home.target, 0);
    tips.push(target >= LEVEL_TARGETS.eastResidents ? '继续运行城市，让可达住宅逐步入住。'
      : '检查东岸住宅是否能在 24 步内到达足量岗位，必要时补路或增设商铺。');
  }
  if (task.ready) tips.push(state.city.completed ? '已满足全部首关条件，可以复盘两岸和生态的变化。' : '全部目标达成，可以提交规划。');
  return tips.slice(0, 2);
}

export function EcologyDetails({ state }: { state: SessionState }) {
  const { ecology: now } = state.simulation;
  const before = openings[state.city.mode].ecology;
  return <dl className="metric-list">
    <div><dt>绿地比例</dt><dd>{pct(now.greenRatio)} <small>{signed((now.greenRatio - before.greenRatio) * 100, 1)} 个百分点</small></dd></div>
    <div><dt>不透水比例</dt><dd>{pct(now.sealedRatio)} <small>{signed((now.sealedRatio - before.sealedRatio) * 100, 1)} 个百分点</small></dd></div>
    <div><dt>调蓄量</dt><dd>{now.retention.toFixed(2)} 点 <small>{signed(now.retention - before.retention, 2)} 点</small></dd></div>
    <div><dt>缓冲带占用</dt><dd>{now.bufferOccupied} / {now.bufferTotal} 格</dd></div>
    <div><dt>桥台调蓄损失</dt><dd>{now.bridgeRetentionLoss.toFixed(2)} 点</dd></div>
  </dl>;
}

export function CityPanel({ state, report, submit }: {
  state: SessionState; report: () => void; submit: () => void;
}) {
  const { task, school, ecology, jobs, capacity, targetPopulation, population } = state.simulation;
  const rows = [
    ['东岸接路容量', `${task.eastCapacity} / ${LEVEL_TARGETS.eastCapacity} 人`, task.checks.eastCapacity],
    ['东岸实际入住', `${task.eastResidents} / ${LEVEL_TARGETS.eastResidents} 人`, task.checks.eastResidents],
    ['全城学校覆盖', `${pct(school.ratio)} / 90%`, task.checks.school],
    ['东岸住宅接通西岸学校', task.occupiedHomes ? `${task.linkedHomes} / ${task.occupiedHomes} 栋` : '尚无入住', task.checks.access],
    ['河岸缓冲带保留', `${pct(ecology.bufferRatio)} / 95%`, task.checks.buffer],
    ['建设预算', `余 ${state.city.budget} 点`, task.checks.budget],
  ] as const;
  return <div className="city-panel">
    {state.city.mode === 'challenge' ? <>
    <div className="city-panel-title">
      <h3>首关目标</h3>
      <span className={`connection ${task.ready ? 'connected' : 'unconnected'}`} data-testid="mission-progress">
        {state.city.completed ? '已通关' : `${rows.filter(([, , pass]) => pass).length} / ${rows.length} 达成`}
      </span>
    </div>
    <ul className="mission-list">
      {rows.map(([label, value, pass]) => <li key={label}>
        <Icon name={pass ? 'check' : 'info'} size={14} /><span>{label}<small>{pass ? '已达成' : '待达成'}</small></span><strong>{value}</strong>
      </li>)}
    </ul>
    <div className="city-actions">
      <button type="button" className="primary-action" disabled={!task.ready} onClick={submit}>{state.city.completed ? '查看通关评价' : '提交规划'}</button>
      {!state.city.completed && <button type="button" className="secondary-action" onClick={report}>查看方案评价</button>}
    </div>
    {nextActions(state).map((tip) => <p className="detail-copy" key={tip}>{tip}</p>)}
    </> : <>
      <h3>自由规划</h3>
      <p className="detail-copy">从六个街区布置住宅、商铺和公共设施。比较三处桥位，再观察学校服务和河岸调蓄如何变化。</p>
      <div className="city-actions"><button type="button" className="secondary-action" onClick={report}>查看方案评价</button></div>
    </>}
    <details className="city-fold">
      <summary>人口、就业与学校</summary>
      <dl className="metric-list">
        <div><dt>入住 / 目标 / 容量</dt><dd>{population} / {targetPopulation} / {capacity} 人</dd></div>
        <div><dt>就业 / 需求</dt><dd>{jobs.employed} / {jobs.demand} 人</dd></div>
        <div><dt>可用岗位 / 缺口</dt><dd>{jobs.jobs} / {jobs.gap} 人</dd></div>
        <div><dt>学校实配</dt><dd>{school.served} / {school.total} 人</dd></div>
      </dl>
    </details>
    <details className="city-fold"><summary>生态指标 · 相对开局</summary><EcologyDetails state={state} /></details>
  </div>;
}

import { Objectives } from './Expedition.tsx';
import { expedition } from '../content/expedition.ts';
function RoundReview({ state }: { state: SessionState }) {
  const { city, simulation: now } = state;
  const before = useMemo(() => assessPreviousRound(city), [city]);
  if (!before) return <p className="detail-copy">运行一天后，这里会显示人口、就业和学校服务的变化。</p>;
  const migration = now.population - before.population;
  const coverage = now.school.ratio === null || before.school.ratio === null ? null : (now.school.ratio - before.school.ratio) * 100;
  const gap = now.jobs.gap - before.jobs.gap;
  return <>
    <dl className="review-stats">
      <div><dt>城市人口</dt><dd>{now.population} 人 <small>{signed(migration)}</small></dd></div>
      <div><dt>就业缺口</dt><dd>{now.jobs.gap} 人 <small>{signed(gap)}</small></dd></div>
      <div><dt>学校服务</dt><dd>{now.school.served} / {now.school.total} 人</dd></div>
    </dl>
    <p className="review-note">
      {migration > 0 ? '可达住宅开始入住，新增居民也带来就业和学校需求。' : migration < 0
        ? '部分住宅的入住人口超过当前目标，居民按回合逐步迁出。' : '全城人口总量与前一天相同。'}
      {coverage !== null && coverage !== 0 ? `学校覆盖率${coverage > 0 ? '提高' : '下降'} ${Math.abs(coverage).toFixed(1)} 个百分点。` : ''}
      {gap ? `岗位缺口${gap > 0 ? '增加' : '减少'} ${Math.abs(gap)} 人。` : ''}
    </p>
    <h3>住宅变化原因</h3>
    <ul className="review-list">
      {city.buildings.filter(({ id }) => now.homes.has(id)).map(({ id, anchor }) => {
        const home = now.homes.get(id)!;
        const delta = home.residents - (city.previousResidents?.[id] ?? home.residents);
        return <li key={id}>
          <strong>住宅 ({anchor.x}, {anchor.y}) · {home.residents} / {home.capacity} 人 <small>{signed(delta)}</small></strong>
          <span>{workStatuses[home.workIssue]}{home.closestJob !== null ? ` · 最近 ${home.closestJob} 步` : ''} · {schoolStatuses[now.school.homes.get(id)!.status]} · 局部生态 {pct(home.localQuality)} · 入住目标 {home.target} 人</span>
        </li>;
      })}
    </ul>
    {nextActions(state).map((tip) => <p className="review-note" key={tip}>{tip}</p>)}
  </>;
}

function EvaluationReview({ state }: { state: SessionState }) {
  const { city, simulation: now } = state;
  const noBridges = useMemo(() => compareWithoutBridges(city), [city]);
  const opening = openings[city.mode];
  const { score, school, jobs, task } = now;
  const measures = [
    ['人口 / 住宅容量', `${opening.population} / ${opening.capacity} 人`, `${now.population} / ${now.capacity} 人`, noBridges && `${noBridges.population} / ${noBridges.capacity} 人`],
    ['就业 / 需求', `${opening.jobs.employed} / ${opening.jobs.demand} 人`, `${jobs.employed} / ${jobs.demand} 人`, noBridges && `${noBridges.jobs.employed} / ${noBridges.jobs.demand} 人`],
    ['学校覆盖', `${opening.school.served} / ${opening.school.total} · ${pct(opening.school.ratio)}`, `${school.served} / ${school.total} · ${pct(school.ratio)}`, noBridges && `${noBridges.school.served} / ${noBridges.school.total} · ${pct(noBridges.school.ratio)}`],
    ['平均通勤 / 缺口', `${steps(opening.jobs.averageDistance)} / ${opening.jobs.gap} 人`, `${steps(jobs.averageDistance)} / ${jobs.gap} 人`, noBridges && `${steps(noBridges.jobs.averageDistance)} / ${noBridges.jobs.gap} 人`],
    ['绿地 / 不透水', `${pct(opening.ecology.greenRatio)} / ${pct(opening.ecology.sealedRatio)}`, `${pct(now.ecology.greenRatio)} / ${pct(now.ecology.sealedRatio)}`, noBridges && `${pct(noBridges.ecology.greenRatio)} / ${pct(noBridges.ecology.sealedRatio)}`],
    ['河岸保留 / 调蓄量', `${pct(opening.ecology.bufferRatio)} / ${opening.ecology.retention.toFixed(2)} 点`, `${pct(now.ecology.bufferRatio)} / ${now.ecology.retention.toFixed(2)} 点`, noBridges && `${pct(noBridges.ecology.bufferRatio)} / ${noBridges.ecology.retention.toFixed(2)} 点`],
    ['建设预算', `余 ${state.index.world.budget} 点`, `支出 ${budgetSpent(city)} · 余 ${city.budget} 点`, '固定方案'],
  ];
  const ratings = [['交通', score.traffic], ['生态', score.ecology], ['服务', score.services], ['土地利用', score.landUse], ['韧性', score.resilience]] as const;
  return <>
    <div className="review-score"><strong>{score.total === null ? '数据不足' : score.total.toFixed(1)}</strong>
      <span>{score.total === null ? '综合评分' : '综合评分 / 100'}</span></div>
    <dl className="review-ratings">{ratings.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value === null ? '待评估' : (value * 100).toFixed(1)}</dd></div>)}</dl>
    <div className="review-table-wrap"><table className="review-table">
      <thead><tr><th>指标</th><th>开局</th><th>当前</th>{noBridges && <th>同人口无桥</th>}</tr></thead>
      <tbody>{measures.map(([label, start, current, without]) => <tr key={label}><th scope="row">{label}</th>
        <td>{start}</td><td>{current}</td>{noBridges && <td>{without}</td>}</tr>)}</tbody>
    </table></div>
    <p className="review-note">{state.index.banksConnected ? '两岸道路已经连通' : '两岸道路仍断开'}。
      {city.mode === 'challenge' && (task.occupiedHomes ? `东岸 ${task.linkedHomes} / ${task.occupiedHomes} 栋已入住住宅接入西岸学校路网。` : '东岸目前没有已入住住宅。')}
      {noBridges && `保持同一批居民，桥梁使学校获配人数改变 ${signed(school.served - noBridges.school.served)} 人，桥台减少 ${now.ecology.bridgeRetentionLoss.toFixed(2)} 点调蓄。`}
    </p>
    <p className="review-note">{score.worstEdge
      ? `关闭最繁忙路段 (${score.worstEdge.a}) ↔ (${score.worstEdge.b}) 后，学校覆盖从 ${pct(school.ratio)} 变为 ${pct(score.stress)}。`
      : '当前没有产生路段通勤流量，韧性评分采用现状覆盖。'}</p>
    {state.index.bridges.length > 0 && <p className="review-note">
      {state.index.bridges.map(({ site }) => `${site.bridgeName}最高通勤负荷 ${pct(jobs.peakByBridge.get(site.id) ?? 0)}`).join(' · ')}
    </p>}
    {nextActions(state).map((tip) => <p className="review-note" key={tip}>{tip}</p>)}
  </>;
}

export function CityReview({ state, mode, close, restart }: {
  state: SessionState; mode: 'round' | 'evaluation' | 'restart' | null; close: () => void; restart: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    if (mode && node && !node.open) node.showModal();
    else if (!mode && node?.open) node.close();
  }, [mode]);
  const isRound = mode === 'round';
  const isRestart = mode === 'restart';
  return <dialog className="city-review" ref={dialog} aria-labelledby="city-review-title"
    onCancel={(event) => { event.preventDefault(); event.stopPropagation(); close(); }}>
    <header className="review-header">
      <div><p>{state.index.world.name}</p><h2 id="city-review-title">{isRestart ? (expedition ? '重开本关 · 保留勋章' : state.city.mode === 'free' ? '重新开始自由规划' : '重新开始首关') : isRound ? `第 ${state.city.day} 天 · 城市运行结果`
        : state.city.completed ? '首关完成 · 规划评价' : '城市规划评价'}</h2></div>
      <button type="button" className="icon-button" aria-label="关闭报告" autoFocus onClick={close}><Icon name="close" size={18} /></button>
    </header>
    <div className="review-body">{mode && (isRestart ? <p className="review-note">重新开始会清除本局建设和回合进度，并以初始地图覆盖当前存档。</p>
      : isRound ? <><Objectives state={state}/><RoundReview state={state} /></> : <EvaluationReview state={state} />)}</div>
    <footer className="review-footer">
      {isRestart && <button type="button" className="secondary-action restart-confirm" onClick={() => { restart(); close(); }}>确认重开</button>}
      <button type="button" className="primary-action" onClick={close}>返回工作台</button>
    </footer>
  </dialog>;
}
