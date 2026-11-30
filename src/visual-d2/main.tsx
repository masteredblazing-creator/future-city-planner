import { createRoot } from 'react-dom/client';
import { useEffect, useRef, useState } from 'react';
import { HEIGHT, WIDTH, views } from './district.ts';
import { project, tileCorners, type Point } from '../rendering/isometric/projection.ts';
import { bounds, makeStage } from './stage.ts';
import { fill } from './materials.ts';
import './visual.css';

type Stage = Awaited<ReturnType<typeof makeStage>>;
type Selection = ReturnType<Stage['select']>;

function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const actions = useRef<{ go: (index: number) => void; zoom: (factor: number) => void }>(null);
  const [active, setActive] = useState(0);
  const [status, setStatus] = useState('载入街区');
  const [selected, setSelected] = useState<Selection>();

  useEffect(() => {
    const element = canvas.current!;
    const ctx = element.getContext('2d')!;
    let cancelled = false;
    let cleanup: (() => void) | undefined;
    makeStage().then((stage) => {
      if (cancelled) return;
      let view = 0;
      let pick: Selection;
      let width = 0, height = 0, ratio = 1, scale = 1, fit = 1;
      let center = { x: 0, y: 0 };
      let drag: { id: number; start: Point; center: Point; moved: boolean } | undefined;
      let frame = 0;
      const world = (p: Point) => ({ x: center.x + (p.x - width / 2) / scale, y: center.y + (p.y - height / 2) / scale });
      const paint = () => {
        frame = 0;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, element.width, element.height);
        ctx.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * (width / 2 - center.x * scale), ratio * (height / 2 - center.y * scale));
        ctx.drawImage(stage.image, bounds.left, bounds.top, bounds.right - bounds.left, bounds.bottom - bounds.top);
        if (pick) for (const c of pick.lot?.footprint.cells ?? [pick.cell]) {
          fill(ctx, tileCorners(c), '#f6e6a518');
          ctx.strokeStyle = '#fff0ad';
          ctx.lineWidth = 1.6 / scale;
          ctx.stroke();
        }
      };
      const invalidate = () => { if (!frame) frame = requestAnimationFrame(paint); };
      const clampCamera = () => {
        const clamp = (value: number, low: number, high: number, span: number) =>
          Math.max(low - span * .22, Math.min(high + span * .22, value));
        center.x = clamp(center.x, bounds.left, bounds.right, width / scale);
        center.y = clamp(center.y, bounds.top, bounds.bottom, height / scale);
      };
      const go = (index: number) => {
        view = index;
        const target = views[index];
        scale = target.zoom ? Math.max(fit, Math.min(target.zoom, fit * 2.55)) : fit;
        center = target.zoom ? project(target.focus.x + .5, target.focus.y + .5) :
          { x: (bounds.left + bounds.right) / 2, y: (bounds.top + bounds.bottom) / 2 };
        pick = undefined;
        setSelected(undefined);
        setActive(index);
        invalidate();
      };
      const zoom = (factor: number, p = { x: width / 2, y: height / 2 }) => {
        const before = world(p);
        scale = Math.min(Math.max(3, fit * 2.6), Math.max(fit * .72, scale * factor));
        const after = world(p);
        center = { x: center.x + before.x - after.x, y: center.y + before.y - after.y };
        clampCamera();
        setActive(-1);
        invalidate();
      };
      const resize = () => {
        const rect = element.getBoundingClientRect();
        width = rect.width; height = rect.height;
        if (!width || !height) return;
        ratio = Math.min(window.devicePixelRatio || 1, 2);
        element.width = Math.round(width * ratio);
        element.height = Math.round(height * ratio);
        fit = Math.min(width / (bounds.right - bounds.left), height / (bounds.bottom - bounds.top)) * .95;
        go(view);
      };
      const pointer = (event: MouseEvent) => {
        const rect = element.getBoundingClientRect();
        return { x: event.clientX - rect.left, y: event.clientY - rect.top };
      };
      const down = (event: PointerEvent) => {
        if (event.button !== 0 || drag) return;
        element.setPointerCapture(event.pointerId);
        drag = { id: event.pointerId, start: pointer(event), center: { ...center }, moved: false };
      };
      const move = (event: PointerEvent) => {
        if (!drag || drag.id !== event.pointerId) return;
        const p = pointer(event), dx = p.x - drag.start.x, dy = p.y - drag.start.y;
        if (!drag.moved && Math.hypot(dx, dy) < 5) return;
        drag.moved = true;
        center = { x: drag.center.x - dx / scale, y: drag.center.y - dy / scale };
        clampCamera();
        setActive(-1);
        invalidate();
      };
      const end = (event: PointerEvent) => {
        if (!drag || drag.id !== event.pointerId) return;
        if (!drag.moved && event.type === 'pointerup') {
          pick = stage.select(world(pointer(event)));
          setSelected(pick);
          invalidate();
        }
        drag = undefined;
      };
      const wheel = (event: WheelEvent) => {
        event.preventDefault();
        if (event.deltaY) zoom(event.deltaY > 0 ? 1 / 1.13 : 1.13, pointer(event));
      };
      const keyboard = (event: KeyboardEvent) => {
        const vectors: Record<string, Point> = { ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 }, ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 } };
        const vector = vectors[event.key];
        if (!vector) return;
        event.preventDefault();
        center = { x: center.x + vector.x * 44 / scale, y: center.y + vector.y * 44 / scale };
        clampCamera();
        setActive(-1);
        invalidate();
      };
      element.addEventListener('pointerdown', down);
      element.addEventListener('pointermove', move);
      element.addEventListener('pointerup', end);
      element.addEventListener('pointercancel', end);
      element.addEventListener('lostpointercapture', end);
      element.addEventListener('wheel', wheel, { passive: false });
      element.addEventListener('keydown', keyboard);
      const observer = new ResizeObserver(resize);
      observer.observe(element);
      actions.current = { go, zoom };
      resize();
      setStatus('');
      cleanup = () => {
        actions.current = null;
        observer.disconnect();
        cancelAnimationFrame(frame);
        element.removeEventListener('pointerdown', down);
        element.removeEventListener('pointermove', move);
        element.removeEventListener('pointerup', end);
        element.removeEventListener('pointercancel', end);
        element.removeEventListener('lostpointercapture', end);
        element.removeEventListener('wheel', wheel);
        element.removeEventListener('keydown', keyboard);
      };
    }).catch(() => { if (!cancelled) setStatus('街区素材载入失败，请重新打开页面。'); });
    return () => { cancelled = true; cleanup?.(); };
  }, []);

  return <main className="studio">
    <header className="heading">
      <div><p className="project">城市规划师 · 未来之城</p><h1>滨河街区</h1></div>
      <p className="stage-label">D2 美术测试 · {WIDTH} × {HEIGHT}</p>
    </header>
    <nav aria-label="预设街景" className="views">
      {views.map((view, index) => <button key={view.name} type="button" disabled={!!status}
        aria-pressed={active === index} onClick={() => actions.current?.go(index)}>{view.name}</button>)}
    </nav>
    <section className="viewport" aria-label="滨河街区模型">
      <canvas tabIndex={0} aria-label="交互地图。拖动或按方向键平移，滚轮缩放，点击查看建筑。" ref={canvas} />
      {status && <p className="notice" role="status">{status}</p>}
      <div className="camera-controls" aria-label="地图缩放">
        <button type="button" aria-label="缩小" disabled={!!status} onClick={() => actions.current?.zoom(1 / 1.2)}>−</button>
        <button type="button" aria-label="放大" disabled={!!status} onClick={() => actions.current?.zoom(1.2)}>+</button>
      </div>
    </section>
    <footer className="readout">
      <span>拖动平移 · 滚轮缩放 · 点击查看建筑</span>
      <output aria-live="polite" data-testid="selection">{selected ? <><strong>{selected.label}</strong> <span>({selected.cell.x}, {selected.cell.y})</span></> : '请选择地块'}</output>
    </footer>
  </main>;
}

createRoot(document.getElementById('root')!).render(<App />);
