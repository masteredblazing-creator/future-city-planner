import { useEffect, useRef, type RefObject } from 'react';
import Phaser from 'phaser';
import type { Session } from '../../application/session.ts';
import type { ArtTrial } from '../isometric/assets.ts';
import { PlanningScene, type MapFeedback, type StudyLayer } from './PlanningScene.ts';

export function MapCanvas({ surround, session, controller, feedback, layer, artTrial }: {
  surround: RefObject<HTMLCanvasElement | null>;
  session: Session;
  controller: RefObject<PlanningScene | null>;
  feedback: (value: MapFeedback) => void;
  layer: StudyLayer;
  artTrial?: ArtTrial;
}) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!host.current) return;
    const container = host.current;
    const scene = new PlanningScene(session, feedback, artTrial, surround.current);
    controller.current = scene;
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: container,
      transparent: true,
      backgroundColor: '#e8efe5',
      antialias: true,
      scale: { mode: Phaser.Scale.RESIZE, width: container.clientWidth, height: container.clientHeight },
      scene,
      banner: false,
      audio: { noAudio: true },
    });
    return () => {
      controller.current = null;
      game.destroy(true);
    };
  }, [session, controller, feedback, artTrial, surround]);
  useEffect(() => { controller.current?.setStudyLayer(layer); }, [controller, layer]);

  return <div className="map-canvas" ref={host} data-testid="city-map" aria-label="等轴测城市地图" />;
}
