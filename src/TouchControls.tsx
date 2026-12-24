import { PointerEvent, useEffect, useRef, useState } from 'react';
import type { GullyEngine } from './game/GullyEngine';

export default function TouchControls({ engine }: { engine: GullyEngine }) {
  const [stick, setStick] = useState({ x: 0, y: 0 });
  const move = useRef<{ id: number; x: number; y: number } | null>(null);
  const look = useRef<{ id: number; x: number; y: number } | null>(null);

  const drive = (x: number, y: number) => {
    engine.setKey('KeyW', y < -14);
    engine.setKey('KeyS', y > 14);
    engine.setKey('KeyA', x < -18);
    engine.setKey('KeyD', x > 18);
    engine.setKey('ShiftLeft', y < -48); // push the stick fully forward to sprint
    setStick({ x, y });
  };
  useEffect(() => () => { drive(0, 0); engine.trigger(false); }, []);

  const start = (ref: typeof move) => (e: PointerEvent<HTMLDivElement>) => {
    if (ref.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    ref.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const onMove = (e: PointerEvent) => {
    const m = move.current;
    if (!m || m.id !== e.pointerId) return;
    const dx = e.clientX - m.x;
    const dy = e.clientY - m.y;
    const s = Math.min(1, 60 / (Math.hypot(dx, dy) || 1));
    drive(dx * s, dy * s);
  };
  const onLook = (e: PointerEvent) => {
    const l = look.current;
    if (!l || l.id !== e.pointerId) return;
    engine.look((e.clientX - l.x) * 2.2, (e.clientY - l.y) * 2.2);
    l.x = e.clientX;
    l.y = e.clientY;
  };
  const endMove = () => { move.current = null; drive(0, 0); };
  const endLook = () => { look.current = null; };

  return (
    <div className="touch-layer" onContextMenu={(e) => e.preventDefault()}>
      <div className="touch-half left" onPointerDown={start(move)} onPointerMove={onMove} onPointerUp={endMove} onPointerCancel={endMove}>
        <div className="stick"><div className="knob" style={{ transform: `translate(${stick.x}px, ${stick.y}px)` }} /></div>
      </div>
      <div className="touch-half right" onPointerDown={start(look)} onPointerMove={onLook} onPointerUp={endLook} onPointerCancel={endLook} />
      <button className="tbtn fire" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); engine.trigger(true); }} onPointerUp={() => engine.trigger(false)} onPointerCancel={() => engine.trigger(false)}>FIRE</button>
      <button className="tbtn jump" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); engine.setKey('Space', true); }} onPointerUp={() => engine.setKey('Space', false)} onPointerCancel={() => engine.setKey('Space', false)} onLostPointerCapture={() => engine.setKey('Space', false)}>JUMP</button>
      <button className="tbtn reload" onPointerDown={() => engine.reload()}>RELOAD</button>
    </div>
  );
}
