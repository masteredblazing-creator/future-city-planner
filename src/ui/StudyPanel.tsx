import type { SessionState } from '../application/session.ts';
import type { StudyLayer } from '../rendering/phaser/PlanningScene.ts';
import { Icon, type IconName } from './Icon.tsx';

const percent = (value: number | null) => value === null ? '暂无数据' : `${(value * 100).toFixed(1).replace(/\.0$/, '')}%`;

function rows(state: SessionState) {
  const { school, ecology, jobs, score } = state.simulation;
  return [
    { id: 'roads', label: '道路可达性', icon: 'road', value: `${jobs.employed} / ${jobs.demand}`,
      context: '已匹配的通勤需求', map: '高亮道路显示实际通勤，线宽随负荷增加。' },
    { id: 'school', label: '公共设施服务', icon: 'school', value: percent(school.ratio),
      context: `${school.served} / ${school.total} 人获得学校服务`, map: '住宅实线表示可达，虚线表示受阻或容量不足。点选住宅可追踪最近学校路径。' },
    { id: 'ecology', label: '生态保护', icon: 'park', value: percent(ecology.bufferRatio),
      context: `河岸保留 · 调蓄 ${ecology.retention.toFixed(2)} 点`, map: '绿色为保留的缓冲带和公园，橙色标记被桥台占用的缓冲带。' },
    { id: 'resilience', label: '城市韧性', icon: 'bridge', value: percent(score.stress),
      context: score.worstEdge ? '最繁忙路段失效后学校覆盖' : '现状覆盖 · 尚无路段可测试',
      map: score.worstEdge ? '红线是模拟关闭的路段，橙色住宅在该情景下失去部分或全部学校服务。' : '当前没有产生通勤流量的路段。' },
  ] satisfies { id: StudyLayer; label: string; icon: IconName; value: string; context: string; map: string }[];
}

export function StudyPanel({ state, layer, change }: {
  state: SessionState; layer: StudyLayer; change: (layer: StudyLayer) => void;
}) {
  return <section className="study-panel" aria-label="城市规划观察">
    <h3>城市规划观察</h3>
    <div className="study-rows">{rows(state).map(({ id, label, icon, value, context }) =>
      <button key={id} type="button" aria-pressed={layer === id} onClick={() => change(id)}>
        <Icon name={icon} size={17} /><span>{label}<small>{context}</small></span><strong>{value}</strong>
      </button>)}</div>
  </section>;
}

export function LayerExplanation({ state, layer }: { state: SessionState; layer: StudyLayer }) {
  const row = rows(state).find(({ id }) => id === layer);
  return row ? <div className="school-layer-key" role="status"><strong>{row.label}</strong> {row.map}</div> : null;
}
