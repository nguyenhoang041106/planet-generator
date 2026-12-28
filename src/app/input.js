// Turns the mouse, fingers and wheel into movements of the camera.

import { clamp } from '../core/math.js';

/**
 * Listens on the picture. `moves` has: drag(dx, dy, pixelsPerSecond | null), turn(dx, dy),
 * zoom(factor), spin(angle), and press() for the moment something touches the planet.
 */
export function listenToPointers(element, moves) {
  const held = new Map();
  let speed = [0, 0], last = 0, turning = false;

  const middle = () => {
    const list = [...held.values()];
    return [list.reduce((s, p) => s + p[0], 0) / list.length, list.reduce((s, p) => s + p[1], 0) / list.length];
  };
  const pair = () => {
    const [a, b] = [...held.values()];
    return { far: Math.max(8, Math.hypot(a[0] - b[0], a[1] - b[1])), angle: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  };

  element.addEventListener('pointerdown', (event) => {
    element.setPointerCapture?.(event.pointerId);
    held.set(event.pointerId, [event.clientX, event.clientY]);
    turning = event.button === 2 || event.shiftKey || event.ctrlKey;
    speed = [0, 0]; last = event.timeStamp;
    moves.press();
  });

  element.addEventListener('pointermove', (event) => {
    if (!held.has(event.pointerId)) return;
    const from = middle(), before = held.size === 2 ? pair() : null;
    held.set(event.pointerId, [event.clientX, event.clientY]);
    const to = middle(), dx = to[0] - from[0], dy = to[1] - from[1];
    if (before) {
      const after = pair();
      moves.zoom(before.far / after.far);
      let angle = after.angle - before.angle;
      if (angle > Math.PI) angle -= 2 * Math.PI; else if (angle < -Math.PI) angle += 2 * Math.PI;
      moves.spin(-angle);
      moves.turn(0, dy);
      return;
    }
    if (held.size > 2) return;
    if (turning) { moves.turn(dx, dy); return; }
    moves.drag(dx, dy);
    const time = Math.max(1, event.timeStamp - last), part = Math.min(1, time / 60);
    speed = [speed[0] + (dx / time * 1000 - speed[0]) * part, speed[1] + (dy / time * 1000 - speed[1]) * part];
    last = event.timeStamp;
  });

  const release = (event) => {
    if (!held.delete(event.pointerId)) return;
    // Let go while moving, and the planet glides on. A hand that had stopped leaves it still.
    if (held.size === 0 && !turning && event.type === 'pointerup' && event.timeStamp - last < 80) moves.glide(speed.map((v) => clamp(v, -2500, 2500)));
    speed = [0, 0];
  };
  element.addEventListener('pointerup', release);
  element.addEventListener('pointercancel', release);

  element.addEventListener('wheel', (event) => {
    event.preventDefault();
    const lines = event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? 400 : 1;
    moves.zoom(Math.exp(clamp(event.deltaY * lines, -240, 240) * 0.0016));
  }, { passive: false });
  element.addEventListener('contextmenu', (event) => event.preventDefault());
}
