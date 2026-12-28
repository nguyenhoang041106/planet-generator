// The round stick and the two buttons for flying by touch.

/** `hold(moves)` gets { forward, right } from the stick and { up } from the buttons, whenever they change. */
export function listenToStick({ stick, rise, sink }, hold) {
  const knob = stick.querySelector('i'), moves = { forward: 0, right: 0, up: 0 };
  let finger = null;
  const set = (more) => { Object.assign(moves, more); hold({ ...moves }); };
  const move = (event) => {
    const box = stick.getBoundingClientRect(), reach = Math.max(1, box.width / 2 - 14);
    let x = (event.clientX - box.left - box.width / 2) / reach, y = (event.clientY - box.top - box.height / 2) / reach;
    const far = Math.hypot(x, y);
    if (far > 1) { x /= far; y /= far; }
    knob.style.transform = `translate(${(x * reach).toFixed(1)}px, ${(y * reach).toFixed(1)}px)`;
    // Nothing happens close to the middle, and halfway out is gentle.
    const push = Math.min(1, far) < 0.12 ? 0 : Math.min(1, far);
    set({ forward: -y * push || 0, right: x * push || 0 });
  };
  const free = () => { finger = null; knob.style.transform = ''; set({ forward: 0, right: 0 }); };
  stick.addEventListener('pointerdown', (event) => {
    if (finger !== null) return;
    finger = event.pointerId;
    stick.setPointerCapture?.(finger);
    event.preventDefault();
    move(event);
  });
  stick.addEventListener('pointermove', (event) => { if (event.pointerId === finger) move(event); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(type, (event) => { if (event.pointerId === finger) free(); });
  for (const [button, up] of [[rise, 1], [sink, -1]]) {
    button.addEventListener('pointerdown', (event) => { button.setPointerCapture?.(event.pointerId); set({ up }); });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, () => { if (moves.up === up) set({ up: 0 }); });
    button.addEventListener('contextmenu', (event) => event.preventDefault());
  }
  return { free: () => { free(); set({ up: 0 }); } };
}
