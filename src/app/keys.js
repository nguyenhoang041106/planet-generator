// The keyboard. Keys that move the camera work for as long as they are held.

const MOVES = {
  KeyW: ['forward', 1], KeyS: ['forward', -1], KeyD: ['right', 1], KeyA: ['right', -1],
  ArrowUp: ['tip', 1], ArrowDown: ['tip', -1], ArrowRight: ['turn', 1], ArrowLeft: ['turn', -1],
  KeyE: ['up', 1], Space: ['up', 1], KeyQ: ['up', -1], KeyC: ['up', -1], KeyZ: ['roll', 1], KeyX: ['roll', -1],
};

/**
 * `hold(moves)` gets what is held down each time it changes; `press(key)` gets
 * other keys, by the letter they stand for, and answers true if it used one.
 * While `busy()` is true no key moves the camera: the guide is open, and scrolls with them.
 */
export function listenToKeys(window, { hold, press, busy = () => false }) {
  const down = new Set();
  let fast = false;
  const tell = () => {
    const moves = { fast };
    for (const code of down) { const [name, by] = MOVES[code]; moves[name] = Math.max(-1, Math.min(1, (moves[name] ?? 0) + by)); }
    hold(moves);
  };
  const free = () => { if (down.size || fast) { down.clear(); fast = false; tell(); } };
  // A key typed into a box, or meant for a slider or button, is not for the camera.
  const taken = ({ target, code }) => {
    const tag = target?.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && target.type !== 'range' && target.type !== 'checkbox')) return true;
    if (tag === 'INPUT' && target.type === 'range') return /^Arrow/.test(code);
    return ['BUTTON', 'SUMMARY', 'INPUT', 'A'].includes(tag) && code === 'Space';
  };
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Shift') { fast = true; tell(); return; }
    if (event.ctrlKey || event.metaKey || event.altKey || taken(event)) return;
    if (MOVES[event.code]) {
      if (busy()) return;
      event.preventDefault();
      if (!down.has(event.code)) { down.add(event.code); tell(); }
    } else if (!event.repeat && press(event.key.toLowerCase())) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (event.key === 'Meta') { free(); return; } // Of keys let go while Cmd is down, a Mac tells nothing.
    if (event.key === 'Shift') fast = false;
    else if (!down.delete(event.code)) return;
    tell();
  });
  window.addEventListener('blur', free);
  return { free };
}
