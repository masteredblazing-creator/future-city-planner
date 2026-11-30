import { type BuildingId } from '../content/buildings.ts';
import { nextFacing, type Facing } from '../domain/buildings/geometry.ts';
import { deriveCity, initialCity, type City } from '../domain/city.ts';
import { evaluate, type Command } from '../domain/construction.ts';
import { key, type Cell } from '../domain/map/grid.ts';
import { advanceCity, assessCity } from '../domain/simulation.ts';
import { encode, loadSave, saveKey, spatialSaveKey } from '../persistence/save.ts';
import type { Mode } from '../content/worlds.ts';

export type Tool = 'select' | 'road' | 'bridge' | 'demolish' | BuildingId;
type StoragePort = Pick<Storage, 'getItem' | 'setItem'>;

export function createSession(storage?: StoragePort, mode: Mode = 'challenge', spatial?: true) {
  const loaded = storage ? loadSave(storage, mode, spatial) : { city: initialCity(mode,spatial), status: '本地存档不可用', blocked:false };
  const index = deriveCity(loaded.city);
  let state = {
    city: loaded.city, index, simulation: assessCity(loaded.city, index), tool: 'select' as Tool,
    facing: 0 as Facing, selection: null as Cell | null, notice: '',
    saveStatus: loaded.status, canUndo: false, canRedo: false, zoom: 1,
  };
  const back: City[] = [];
  const forward: City[] = [];
  const listeners = new Set<() => void>();

  function publish(change: Partial<typeof state>) {
    state = { ...state, ...change };
    listeners.forEach((listener) => listener());
  }

  function updateCity(city: City, notice: string, selection = state.selection) {
    let saveStatus = loaded.blocked ? loaded.status : '本地存档不可用';
    if (storage && !loaded.blocked) {
      try {
        storage.setItem(spatial ? spatialSaveKey(mode) : saveKey(mode), encode(city));
        saveStatus = '已保存至本机';
      } catch {
        saveStatus = '本地写入失败';
      }
    }
    const index = deriveCity(city);
    publish({ city, index, simulation: assessCity(city, index), canUndo: back.length > 0, canRedo: forward.length > 0,
      notice, saveStatus, selection });
  }

  function saveAction(city: City, notice: string, selection = state.selection) {
    back.push(state.city);
    forward.length = 0;
    updateCity(city, notice, selection);
  }

  return {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    choose(tool: Tool) { publish({ tool, selection: null, facing: 0, notice: '' }); },
    select(selection: Cell | null) { publish({ selection, notice: '' }); },
    setZoom(zoom: number) { if (Math.abs(state.zoom - zoom) >= 0.005) publish({ zoom }); },
    rotateTool() { publish({ facing: nextFacing(state.facing), notice: '' }); },
    selectedBuilding() { return state.selection ? state.index.occupancy.get(key(state.selection)) : undefined; },
    preview(command: Command) { return evaluate(state.city, state.index, command); },
    commit(command: Command) {
      const result = evaluate(state.city, state.index, command);
      if (!result.ok || !result.changed) {
        publish({ notice: result.reason });
        return result;
      }
      const previous = command.type === 'rotate' ? state.city.buildings.find((b) => b.id === command.id) : undefined;
      const city = { ...result.city, completed: false, previousResidents: null };
      saveAction(city, result.reason, previous?.anchor ?? state.selection);
      return { ...result, city };
    },
    advanceDay() {
      const city = advanceCity(state.city, state.simulation);
      saveAction(city, `第 ${city.day} 天模拟完成`);
    },
    submitPlan() {
      if (!state.simulation.task.ready) {
        publish({ notice: '完成全部首关目标后才能提交规划' });
        return false;
      }
      if (!state.city.completed) saveAction({ ...state.city, completed: true }, '规划已提交 · 首关完成');
      return true;
    },
    restart() {
      back.length = 0;
      forward.length = 0;
      updateCity(initialCity(mode,spatial), mode === 'free' ? '已重置自由规划' : '已重新开始首关', null);
    },
    undo() {
      const previous = back.pop();
      if (!previous) return;
      forward.push(state.city);
      updateCity(previous, '已撤销上一步', null);
    },
    redo() {
      const next = forward.pop();
      if (!next) return;
      back.push(state.city);
      updateCity(next, '已重做上一步', null);
    },
  };
}

export type Session = ReturnType<typeof createSession>;
export type SessionState = ReturnType<Session['get']>;
