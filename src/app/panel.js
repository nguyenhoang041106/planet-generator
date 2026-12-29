// The buttons, sliders and texts round the picture.

import { SLIDERS, KINDS, KIND, RADIUS_KM, encode, decode, randomSeed, settingsFromSeed } from '../planet/settings.js';
import { fromHash, fromText, hashOf, linkTo, pictureName } from './share.js';
import { clock, degrees, distance, position, sliderText } from './words.js';
import { listenToKeys } from './keys.js';
import { listenToStick } from './stick.js';

const GROUPS = ['Land', 'Climate', 'Sky'];
const STEPS_BACK = 100;
const HINTS = {
  fly: ['W A S D to fly, E and Q to rise and sink, drag to look round', 'Stick to fly, drag to look round'],
  tour: ['The tour flies by itself. Drag or press a key to take over.', 'The tour flies by itself. Drag to take over.'],
};

export function startPanel({ window, app, first }) {
  const { document } = window;
  const at = (id) => document.getElementById(id);
  const make = (tag, more = {}, ...children) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(more)) if (k in e) e[k] = v; else e.setAttribute(k, v); e.append(...children); return e; };
  const text = (node, words) => { if (node.textContent !== words) node.textContent = words; };
  const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const narrow = () => window.innerHeight <= 480 || window.innerWidth <= 480 || (window.innerWidth <= 760 && window.innerHeight > window.innerWidth); // As in style.css.

  // ---- The planet and its history ----
  let settings = first;
  const past = []; // Share codes of what was on show before.
  let lastChange = null, writing = null;

  const own = () => settingsFromSeed(settings.seed, settings.kind);

  /** Shows a planet. `change` names what was changed: a slider dragged for a while counts as one step. */
  function show(next, change = null) {
    if (encode(next) === encode(settings)) { refresh(); return; }
    if (change === null || change !== lastChange) { past.push(encode(settings)); if (past.length > STEPS_BACK) past.shift(); }
    lastChange = change;
    settings = next;
    app.show(settings);
    refresh();
  }

  function back() {
    if (!past.length) return;
    settings = decode(past.pop());
    lastChange = null;
    app.show(settings);
    refresh();
  }

  function newPlanet() {
    const seed = randomSeed(), keep = at('keep').value;
    show(keep === 'all' ? { ...settings, seed } : settingsFromSeed(seed, keep === 'kind' ? settings.kind : undefined));
  }

  /** Writes the planet into the page's address. Not at every step of a slider: browsers stop pages that do so. */
  function writeAddress() {
    window.clearTimeout(writing);
    writing = window.setTimeout(() => {
      writing = null;
      // Some browsers do not allow this for a page opened from disk. Everything else still works.
      try { window.history.replaceState(null, '', hashOf(settings)); } catch { /* no address to write to */ }
    }, 400);
  }

  // ---- Sliders and kinds ----
  const rows = new Map();
  for (const group of GROUPS) {
    const list = SLIDERS.filter((s) => s.group === group).map((slider) => {
      const input = make('input', { type: 'range', id: `slider-${slider.id}`, min: slider.min, max: slider.max, step: slider.step });
      const output = make('span', { className: 'value' }), undo = make('button', { type: 'button', textContent: '\u21ba', title: `Put ${slider.label.toLowerCase()} back`, 'aria-label': `Put ${slider.label.toLowerCase()} back` });
      input.addEventListener('input', () => show({ ...settings, [slider.id]: Number(input.value) }, slider.id));
      input.addEventListener('change', () => { lastChange = null; }); // Let go: the next drag is a step of its own.
      undo.addEventListener('click', () => { show({ ...settings, [slider.id]: own()[slider.id] }); input.focus(); });
      const row = make('div', { className: 'slider' }, make('label', { htmlFor: input.id, textContent: slider.label }), output, undo, input);
      if (slider.hint) { row.append(make('small', { id: `${input.id}-hint`, textContent: slider.hint })); input.setAttribute('aria-describedby', `${input.id}-hint`); }
      rows.set(slider, { row, input, output });
      return row;
    });
    at('sliders').append(make('details', { open: group === 'Land' || !narrow() }, make('summary', { textContent: group }), ...list));
  }
  const kinds = KINDS.map((kind) => {
    const button = make('button', { type: 'button', textContent: kind.name });
    button.addEventListener('click', () => show(settingsFromSeed(settings.seed, kind.id)));
    at('kinds').append(button);
    return [kind, button];
  });

  /** Brings every control in line with the settings. */
  function refresh() {
    const mine = own();
    let moved = false;
    for (const [slider, { row, input, output }] of rows) {
      const value = settings[slider.id], words = sliderText(slider, value);
      if (Number(input.value) !== value) input.value = value;
      text(output, words);
      input.setAttribute('aria-valuetext', words);
      row.classList.toggle('moved', value !== mine[slider.id]);
      moved ||= value !== mine[slider.id];
    }
    for (const [kind, button] of kinds) button.setAttribute('aria-pressed', String(kind.id === settings.kind));
    if (document.activeElement !== at('seed')) at('seed').value = settings.seed;
    at('code').value = encode(settings);
    at('reset').disabled = !moved;
    at('back').disabled = past.length === 0;
    text(at('name'), settings.seed);
    text(at('kind'), KIND[settings.kind].name + (settings.ring > 0 ? ' with rings' : ''));
    document.title = `${settings.seed} \u00b7 Planet generator`;
    at('planet').setAttribute('aria-label', `The planet ${settings.seed}, ${KIND[settings.kind].name}`);
    writeAddress();
  }

  // ---- Seeds, sharing and pictures ----
  let fading = null;
  function say(words) {
    text(at('toast'), words);
    at('toast').classList.add('on');
    window.clearTimeout(fading);
    fading = window.setTimeout(() => at('toast').classList.remove('on'), 2600);
  }

  at('seed-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const next = fromText(at('seed').value);
    at('seed').blur();
    if (next) show(next); else say('Type a seed first, any word will do');
    at('seed').value = settings.seed;
  });
  at('seed').addEventListener('focus', () => at('seed').select());
  at('code').addEventListener('focus', () => at('code').select());

  async function copy(words, done) {
    try { await window.navigator.clipboard.writeText(words); say(done); return; } catch { /* not allowed here: the old way below */ }
    const box = make('textarea', { value: words, readOnly: true });
    box.style.position = 'fixed'; box.style.opacity = '0';
    const { activeElement } = document;
    document.body.append(box);
    box.focus();
    box.select();
    let worked = false;
    try { worked = document.execCommand('copy'); } catch { /* neither */ }
    box.remove();
    activeElement?.focus?.();
    if (worked) say(done); else { at('code').focus(); say('Your browser did not allow it. Copy the marked code by hand.'); }
  }
  at('copy').addEventListener('click', () => copy(encode(settings), 'Share code copied'));
  at('copy-link').hidden = linkTo(settings, window.location.href) === null;
  at('copy-link').addEventListener('click', () => copy(linkTo(settings, window.location.href), 'Link copied'));

  function save() {
    app.snap((blob) => {
      if (!blob) { say('The picture could not be made'); return; }
      const address = window.URL.createObjectURL(blob), link = make('a', { href: address, download: pictureName(settings) });
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(address), 30000);
      say('Picture saved');
    });
  }

  // ---- The camera and the day ----
  let hinting = null;
  function mode(name) {
    for (const button of at('modes').children) button.setAttribute('aria-pressed', String(button.dataset.mode === name));
    document.body.classList.toggle('fly', name === 'fly');
    at('speed-row').hidden = name !== 'fly';
    stick.free();
    if (name !== 'orbit' && narrow()) panel(false); // Room to fly.
    window.clearTimeout(hinting);
    at('hint').hidden = !HINTS[name];
    if (!HINTS[name]) return;
    text(at('hint'), HINTS[name][touch ? 1 : 0]);
    hinting = window.setTimeout(() => { at('hint').hidden = true; }, 7000);
  }
  let byKeys = {}, byStick = {};
  const hold = () => { app.hold = { ...byKeys }; for (const k of ['forward', 'right', 'up']) if (byStick[k]) app.hold[k] = byStick[k]; };
  const stick = listenToStick({ stick: at('stick'), rise: at('rise'), sink: at('sink') }, (moves) => { byStick = moves; hold(); });
  app.onMode = mode;
  for (const button of at('modes').children) button.addEventListener('click', () => app.go(button.dataset.mode));
  // After a mouse click the space bar is for rising again, and does not press the button once more.
  document.addEventListener('click', (event) => { if (event.detail > 0) event.target.closest?.('button, summary')?.blur(); });

  function play(on = !app.running) {
    app.running = on;
    at('play').setAttribute('aria-pressed', String(on));
    text(at('play'), on ? 'Pause day' : 'Play day');
  }
  at('play').addEventListener('click', () => play());
  let dragging = false;
  at('hour').addEventListener('input', () => { dragging = true; app.setLocalHour(Number(at('hour').value)); tell(); });
  for (const type of ['change', 'blur', 'pointerup']) at('hour').addEventListener(type, () => { dragging = false; });

  // ---- The words in the corner ----
  function tell() {
    const here = app.here();
    text(at('place'), here.name);
    text(at('position'), position(here.latitude, here.longitude));
    text(at('altitude'), distance(here.altitude));
    text(at('clock'), clock(here.hour));
    text(at('warmth'), settings.air > 0 ? degrees(here.celsius) : 'None');
    if (app.mode === 'fly') text(at('speed'), `${distance(Math.hypot(...app.camera.speed) * RADIUS_KM)}/s`);
    if (!dragging) at('hour').value = here.hour;
    at('hour').setAttribute('aria-valuetext', clock(here.hour));
  }
  let told = -Infinity;
  /** To be called for every picture. */
  const tick = (time) => { if (time - told >= 150) { told = time; tell(); } };

  // ---- Showing, hiding, guide, keys ----
  function panel(open) {
    document.body.classList.toggle('closed', !open);
    at('toggle-panel').setAttribute('aria-expanded', String(open));
    text(at('toggle-panel'), open ? 'Hide controls' : 'Controls');
  }
  const isOpen = () => !document.body.classList.contains('closed');
  panel(!narrow());
  at('toggle-panel').addEventListener('click', () => panel(!isOpen()));
  function bare(on, byButton = false) {
    document.body.classList.toggle('bare', on);
    at('show-all').hidden = !on;
    if (on && byButton) at('show-all').focus({ preventScroll: true });
  }
  at('hide-all').addEventListener('click', (event) => bare(true, event.detail === 0));
  at('show-all').addEventListener('click', () => bare(false));

  const guide = at('guide');
  const openGuide = () => { if (guide.open) return; keys.free(); stick.free(); if (guide.showModal) guide.showModal(); else guide.setAttribute('open', ''); };
  const closeGuide = () => { if (guide.close) guide.close(); else guide.removeAttribute('open'); };
  at('open-guide').addEventListener('click', openGuide);
  at('close-guide').addEventListener('click', closeGuide);
  guide.addEventListener('click', (event) => { if (event.target === guide) closeGuide(); });

  at('new').addEventListener('click', newPlanet);
  at('back').addEventListener('click', back);
  at('reset').addEventListener('click', () => show(own()));
  at('save').addEventListener('click', save);
  const north = () => { if (app.mode !== 'orbit') app.go('orbit'); app.orbit.northUp(); };
  at('north').addEventListener('click', north);
  at('quality').addEventListener('change', () => { const { value } = at('quality'); app.sharpness.fixed = value === '' ? null : Number(value); });
  at('reload').addEventListener('click', () => window.location.reload());

  const actions = { __proto__: null,
    o: () => app.go('orbit'), f: () => app.go('fly'), t: () => app.go('tour'), n: newPlanet, b: back, p: () => play(), r: north, i: save,
    m: () => { bare(false); panel(!isOpen()); }, h: () => bare(!document.body.classList.contains('bare')), g: () => (guide.open ? closeGuide() : openGuide()),
  };
  const keys = listenToKeys(window, {
    hold: (moves) => { byKeys = moves; hold(); },
    press: (key) => { if (guide.open && key !== 'g') return false; actions[key]?.(); return key in actions; },
    busy: () => guide.open,
  });
  window.addEventListener('hashchange', () => { const next = fromHash(window.location.hash); if (next) show(next); });

  refresh();
  return { tick, say };
}

/** Covers the page with a message, for when there is no picture to show. */
export function trouble(document, title, words) {
  document.getElementById('trouble-title').textContent = title;
  document.getElementById('trouble-text').textContent = words;
  document.getElementById('trouble').hidden = false;
}
