// The whole page, with a finger on every button.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openPage } from '../tools/page.mjs';
import { decode, encode, settingsFromSeed, SLIDERS } from '../src/planet/settings.js';

// Drawn small to be quick; the page is told that its window is an ordinary one.
const small = { width: 200, height: 140, before: (window) => { Object.defineProperty(window, 'innerWidth', { value: 1280 }); Object.defineProperty(window, 'innerHeight', { value: 800 }); } };
async function open(options = {}) {
  const page = await openPage({ ...small, ...options });
  const { window, document } = page, at = (id) => document.getElementById(id);
  await page.run(3);
  const click = (id) => at(id).click();
  const slide = (id, value) => { at(id).value = value; at(id).dispatchEvent(new window.Event('input', { bubbles: true })); };
  const key = (k, target = document.body, more = {}) => target.dispatchEvent(new window.KeyboardEvent('keydown', { key: k, code: `Key${k.toUpperCase()}`, bubbles: true, cancelable: true, ...more }));
  const code = () => at('code').value;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const done = () => { assert.deepEqual(page.errors, []); page.close(); };
  return { ...page, page, at, click, slide, key, code, wait, done };
}

test('every slider changes the planet, is shown as moved, and goes back by its arrow', async () => {
  const p = await open({ hash: '#abc' });
  assert.equal(p.code(), 'abc'); assert.ok(p.at('reset').disabled && p.at('back').disabled);
  for (const s of SLIDERS) {
    const input = p.at(`slider-${s.id}`), before = Number(input.value), to = before === s.max ? s.min : s.max;
    p.slide(`slider-${s.id}`, to);
    assert.equal(decode(p.code())[s.id], to, s.id);
    const row = input.closest('.slider');
    assert.ok(row.classList.contains('moved'));
    row.querySelector('button').click();
    assert.equal(p.code(), 'abc', s.id); assert.ok(!row.classList.contains('moved')); assert.equal(Number(input.value), before);
  }
  await p.run(3);
  p.slide('slider-sea', 10); p.slide('slider-cloud', 90); p.click('reset');
  assert.equal(p.code(), 'abc');
  p.done();
});

test('a dragged slider is one step back, and Back goes all the way', async () => {
  const p = await open({ hash: '#abc' });
  for (let v = 20; v < 40; v++) p.slide('slider-sea', v);
  p.click('new');
  const fresh = p.code();
  assert.notEqual(fresh, 'abc');
  p.click('back'); assert.equal(p.code(), 'abc~sea:39');
  p.click('back'); assert.equal(p.code(), 'abc'); assert.ok(p.at('back').disabled);
  p.done();
});

test('a new planet is of any kind, of the same kind, or keeps the sliders', async () => {
  const p = await open({ hash: '#abc' });
  const kinds = [...p.at('kinds').children];
  assert.equal(kinds.length, 7);
  kinds[4].click(); assert.equal(decode(p.code()).kind, 'lava'); assert.equal(kinds[4].getAttribute('aria-pressed'), 'true');
  p.at('keep').value = 'kind';
  for (let i = 0; i < 6; i++) { p.click('new'); assert.equal(decode(p.code()).kind, 'lava'); }
  p.at('keep').value = 'all';
  const { seed: _, ...kept } = decode(p.code());
  p.click('new');
  const { seed, ...now } = decode(p.code());
  assert.deepEqual(now, kept);
  p.done();
});

test('the seed box takes seeds, share codes and links', async () => {
  const p = await open();
  const enter = (text) => { p.at('seed').value = text; p.at('seed-form').dispatchEvent(new p.window.Event('submit', { cancelable: true })); };
  enter('hello world'); assert.equal(p.code(), encode(settingsFromSeed('hello world'))); assert.equal(p.at('name').textContent, 'hello world');
  enter('one~kind:ice~sea:12'); assert.equal(decode(p.code()).sea, 12);
  enter('https://planet.test/x.html#two~cld%3A77'); assert.equal(p.code(), 'two~cld:77');
  enter('   '); assert.equal(p.code(), 'two~cld:77'); assert.match(p.at('toast').textContent, /seed/); assert.equal(p.at('seed').value, 'two');
  enter('<img src=x onerror=alert(1)>'); assert.equal(p.at('name').children.length, 0);
  p.done();
});

test('the address follows the planet, and a changed address changes the planet', async () => {
  const p = await open({ hash: '#abc' });
  p.slide('slider-sea', 33);
  await p.wait(500);
  assert.equal(p.window.location.hash, '#abc~sea%3A33');
  p.window.location.hash = '#second'; await p.wait(50);
  assert.equal(p.code(), 'second');
  p.done();
});

test('the share code is copied, also where the clipboard is closed to pages', async () => {
  const p = await open({ hash: '#abc' });
  let got = null;
  Object.defineProperty(p.window.navigator, 'clipboard', { value: { writeText: async (t) => { got = t; } }, configurable: true });
  p.click('copy'); await p.wait(5); assert.equal(got, 'abc'); assert.match(p.at('toast').textContent, /copied/);
  p.click('copy-link'); await p.wait(5); assert.equal(got, 'https://planet.test/planet-generator.html#abc');
  Object.defineProperty(p.window.navigator, 'clipboard', { value: undefined });
  p.document.execCommand = () => { got = p.document.activeElement.value; return true; };
  got = null; p.click('copy'); await p.wait(5); assert.equal(got, 'abc'); assert.equal(p.document.querySelectorAll('textarea').length, 0);
  p.document.execCommand = () => false;
  p.click('copy'); await p.wait(5); assert.equal(p.document.activeElement.id, 'code'); assert.match(p.at('toast').textContent, /by hand/);
  p.done();
});

test('the time slider sets the time at the place in view, and the day plays and stops', async () => {
  const p = await open({ hash: '#abc' });
  p.slide('hour', 20.5); assert.equal(p.at('clock').textContent, '20:30');
  p.at('hour').dispatchEvent(new p.window.Event('change'));
  await p.run(5, 100); assert.equal(p.at('clock').textContent, '20:30');
  p.click('play'); await p.run(20, 100);
  const later = p.at('clock').textContent; assert.notEqual(later, '20:30'); assert.equal(p.at('play').textContent, 'Pause day');
  p.click('play'); await p.run(3, 100); const still = p.at('clock').textContent; await p.run(10, 100); assert.equal(p.at('clock').textContent, still);
  p.done();
});

test('camera buttons and letters agree, and typing a letter in the seed box does nothing else', async () => {
  const p = await open({ hash: '#abc' });
  const pressed = () => [...p.at('modes').children].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.mode).join();
  p.at('modes').children[1].click(); assert.equal(pressed(), 'fly'); assert.ok(!p.at('hint').hidden && !p.at('speed-row').hidden);
  await p.run(4, 50); assert.match(p.at('speed').textContent, /\/s$/);
  p.key('t'); assert.equal(pressed(), 'tour'); p.key('o'); assert.equal(pressed(), 'orbit'); assert.ok(p.at('hint').hidden);
  for (const k of 'nbtfpmhg') p.key(k, p.at('seed'));
  assert.equal(p.code(), 'abc'); assert.equal(pressed(), 'orbit');
  p.key('n'); assert.notEqual(p.code(), 'abc'); p.key('b'); assert.equal(p.code(), 'abc');
  p.key('n', p.document.body, { ctrlKey: true }); assert.equal(p.code(), 'abc');
  p.done();
});

test('controls, all buttons and the guide open and close', async () => {
  const p = await open({ hash: '#abc' });
  const { classList } = p.document.body;
  assert.ok(!classList.contains('closed'));
  p.click('toggle-panel'); assert.ok(classList.contains('closed')); assert.equal(p.at('toggle-panel').getAttribute('aria-expanded'), 'false');
  p.key('m'); assert.ok(!classList.contains('closed'));
  p.click('hide-all'); assert.ok(classList.contains('bare') && !p.at('show-all').hidden);
  p.click('show-all'); assert.ok(!classList.contains('bare') && p.at('show-all').hidden);
  p.key('h'); p.key('m'); assert.ok(!classList.contains('bare'), 'M brings the buttons back');
  p.key('g'); assert.ok(p.at('guide').open);
  p.key('n'); assert.equal(p.code(), 'abc', 'no planet changes behind the guide');
  assert.ok(p.key('w'), 'the guide keeps its scrolling keys');
  p.click('close-guide'); assert.ok(!p.at('guide').open);
  p.done();
});

test('a picture is saved under the name of the seed', async () => {
  const p = await open({ hash: '#abc' });
  let saved = null;
  p.window.HTMLAnchorElement.prototype.click = function click() { saved = [this.download, this.href]; };
  p.click('save'); await p.run(2); await p.wait(10);
  assert.equal(saved[0], 'planet-abc.png'); assert.match(saved[1], /^blob:/);
  p.done();
});

test('the stick and the two buttons fly the planet by touch', async () => {
  const p = await open({ hash: '#abc', coarse: true });
  const { window } = p, stick = p.at('stick');
  stick.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 });
  const send = (target, type, x = 50, y = 50, id = 1) => { const e = new window.MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true }); Object.defineProperty(e, 'pointerId', { value: id }); target.dispatchEvent(e); };
  p.at('modes').children[1].click(); assert.match(p.at('hint').textContent, /Stick/);
  await p.run(40, 100);
  const speed = () => p.at('speed').textContent, height = () => parseFloat(p.at('altitude').textContent.replace(/,/g, '')) * (/km/.test(p.at('altitude').textContent) ? 1 : 0.001);
  assert.equal(speed(), '0 m/s');
  send(stick, 'pointerdown', 50, 50); send(stick, 'pointermove', 50, 5); send(stick, 'pointermove', 90, 90, 2);
  await p.run(15, 100); assert.notEqual(speed(), '0 m/s');
  send(stick, 'pointerup', 50, 5); await p.run(30, 100); assert.equal(speed(), '0 m/s');
  const low = height(); send(p.at('rise'), 'pointerdown'); await p.run(15, 100); send(p.at('rise'), 'pointerup'); await p.run(20, 100);
  assert.ok(height() > low * 1.1, `${low} to ${height()}`);
  p.done();
});

test('picture quality by hand: the highest shows more detail than the lowest', async () => {
  // No stars in it: a planet that fills the picture.
  const p = await open({ hash: '#abc' }), detail = {};
  for (let i = 0; i < 6; i++) p.at('planet').dispatchEvent(new p.window.WheelEvent('wheel', { deltaY: -200, cancelable: true }));
  await p.run(20);
  for (const v of ['0', '3']) {
    p.at('quality').value = v; p.at('quality').dispatchEvent(new p.window.Event('change')); await p.run(10);
    const { data } = p.pixels();
    detail[v] = 0;
    // Fine detail only: how far each point is from the middle of its neighbours.
    for (let i = 4; i < data.length - 4; i += 4) detail[v] += Math.abs(2 * data[i] - data[i - 4] - data[i + 4]);
  }
  assert.ok(detail[3] > detail[0] * 1.1, JSON.stringify(detail));
  p.done();
});

test('without WebGL 2 the page says so and does not fall over', async () => {
  const page = await openPage({ ...small, webgl: false });
  await page.run(2);
  assert.ok(!page.document.getElementById('trouble').hidden);
  assert.match(page.document.getElementById('trouble-text').textContent, /WebGL 2/);
  assert.deepEqual(page.errors, []);
  page.close();
});

test('a lost graphics card is told about, and the planet comes back', async () => {
  const p = await open({ hash: '#abc' });
  await p.run(20);
  const canvas = p.at('planet'), sum = () => p.pixels().data.reduce((s, v) => s + v, 0), before = sum();
  canvas.dispatchEvent(new p.window.Event('webglcontextlost', { cancelable: true })); await p.run(3);
  assert.ok(!p.at('trouble').hidden);
  canvas.dispatchEvent(new p.window.Event('webglcontextrestored')); await p.run(40);
  assert.ok(p.at('trouble').hidden);
  assert.ok(Math.abs(sum() / before - 1) < 0.05, `${before} ${sum()}`);
  p.done();
});

test('on a phone the controls start closed, and flying closes them', async () => {
  const p = await open({ hash: '#abc', width: 180, height: 320, coarse: true, before: null });
  const { classList } = p.document.body;
  assert.ok(classList.contains('closed')); assert.equal(p.at('toggle-panel').textContent, 'Controls');
  p.click('toggle-panel'); assert.ok(!classList.contains('closed'));
  p.key('t'); assert.ok(classList.contains('closed'));
  p.done();
});

test('every control has a name, and every id is used once', async () => {
  const p = await open();
  const ids = [...p.document.querySelectorAll('[id]')].map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const e of p.document.querySelectorAll('input, select, button')) {
    const name = e.getAttribute('aria-label') || (e.tagName === 'BUTTON' ? e.textContent : [...(e.labels ?? [])].map((l) => l.textContent).join(''));
    assert.ok(name.trim(), e.outerHTML);
  }
  p.done();
});

test('dragging one slider twice makes two steps back', async () => {
  const p = await open({ hash: '#abc' }), drag = (to) => { for (const v of to) p.slide('slider-sea', v); p.at('slider-sea').dispatchEvent(new p.window.Event('change', { bubbles: true })); };
  drag([20, 25, 30]); drag([40, 45]);
  p.click('back'); assert.equal(p.code(), 'abc~sea:30');
  p.click('back'); assert.equal(p.code(), 'abc');
  p.done();
});

test('after a mouse click on a button the space bar flies, after a key press the button keeps it', async () => {
  const p = await open({ hash: '#abc' });
  const press = (id, detail) => { p.at(id).focus(); p.at(id).dispatchEvent(new p.window.MouseEvent('click', { bubbles: true, detail })); };
  for (const id of ['play', 'new', 'toggle-panel', 'north']) {
    press(id, 1); assert.notEqual(p.document.activeElement, p.at(id), `${id} by mouse`);
    press(id, 0); assert.equal(p.document.activeElement, p.at(id), `${id} by key`);
  }
  p.document.activeElement.blur();
  p.key('h'); assert.ok(p.document.body.classList.contains('bare'));
  assert.notEqual(p.document.activeElement, p.at('show-all'), 'the letter H leaves the space bar alone');
  p.key('h'); press('hide-all', 0);
  assert.equal(p.document.activeElement, p.at('show-all'), 'whoever uses the buttons by key finds the way back');
  p.done();
});

test('the guide scrolls by key, and moving a slider does not make a screen reader read every number', async () => {
  const p = await open({ hash: '#abc' });
  assert.equal(p.at('guide-body').getAttribute('tabindex'), '0');
  assert.equal(p.document.querySelectorAll('output:not([aria-live=off])').length, 0);
  p.done();
});

const kilometres = (p) => parseFloat(p.at('altitude').textContent.replace(/,/g, '')) * (/km/.test(p.at('altitude').textContent) ? 1 : 0.001);
const finger = (p, type, x, y, id = 1) => {
  const event = new p.window.MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true });
  Object.defineProperty(event, 'pointerId', { value: id });
  p.at('planet').dispatchEvent(event);
};

test('the wheel and two fingers bring the planet closer, down to a little above the sea', async () => {
  const p = await open({ hash: '#abc~sea:100' }), wheel = (deltaY) => p.at('planet').dispatchEvent(new p.window.WheelEvent('wheel', { deltaY, cancelable: true }));
  const far = kilometres(p);
  wheel(-240); await p.run(30, 50); const near = kilometres(p); assert.ok(near < far * 0.8, `${far} ${near}`);
  finger(p, 'pointerdown', 80, 70, 1); finger(p, 'pointerdown', 120, 70, 2); finger(p, 'pointermove', 180, 70, 2);
  await p.run(30, 50); const nearer = kilometres(p); assert.ok(nearer < near * 0.7, `${near} ${nearer}`);
  finger(p, 'pointerup', 80, 70, 1); finger(p, 'pointerup', 180, 70, 2);
  for (let i = 0; i < 40; i++) wheel(-240);
  await p.run(60, 100);
  // The sea is what one is above: its floor, kilometres further down, does not count.
  assert.ok(kilometres(p) > 0.1 && kilometres(p) < 0.4, p.at('altitude').textContent);
  p.done();
});

test('dragging while flying takes the picture along with the hand', async () => {
  const p = await open({ hash: '#abc~sea:0~cld:0' });
  p.key('f'); await p.run(60, 100);
  const before = p.pixels();
  finger(p, 'pointerdown', 100, 100); finger(p, 'pointermove', 108, 100); finger(p, 'pointerup', 108, 100);
  await p.run(1);
  const after = p.pixels(), { width, height } = before;
  // Which shift to the side makes the new picture fit the old one?
  let best = 0, least = Infinity;
  for (let shift = -16; shift <= 16; shift++) {
    let sum = 0;
    for (let y = height >> 1; y < height; y++) for (let x = 20; x < width - 20; x++) sum += Math.abs(after.data[(y * width + x) * 4 + 1] - before.data[(y * width + x - shift) * 4 + 1]);
    if (sum < least) { least = sum; best = shift; }
  }
  assert.ok(best >= 6 && best <= 15, `the picture moved by ${best}`);
  p.done();
});

test('opening the guide while flying lets go of the keys', async () => {
  const p = await open({ hash: '#abc' });
  p.key('f'); await p.run(30, 100);
  p.key('w'); await p.run(20, 100); assert.notEqual(p.at('speed').textContent, '0 m/s');
  p.key('g'); await p.run(40, 100); assert.equal(p.at('speed').textContent, '0 m/s');
  p.done();
});

test('after a long pause the day goes on from where it was', async () => {
  const p = await open({ hash: '#abc' });
  p.slide('hour', 12); p.click('play');
  await p.run(1, 40000); await p.run(20, 1);
  const [h, m] = p.at('clock').textContent.split(':').map(Number);
  assert.ok(h === 12 && m < 10, p.at('clock').textContent);
  p.done();
});

test('a saved picture is as fine as it gets, whatever the quality on the screen', async () => {
  const p = await open({ hash: '#abc' });
  for (let i = 0; i < 6; i++) p.at('planet').dispatchEvent(new p.window.WheelEvent('wheel', { deltaY: -200, cancelable: true }));
  await p.run(20);
  p.at('quality').value = '0'; p.at('quality').dispatchEvent(new p.window.Event('change')); await p.run(10);
  const fine = ({ data }) => { let sum = 0; for (let i = 4; i < data.length - 4; i += 4) sum += Math.abs(2 * data[i] - data[i - 4] - data[i + 4]); return sum; };
  let saved = null;
  p.window.HTMLAnchorElement.prototype.click = () => {};
  p.window.HTMLCanvasElement.prototype.toBlob = function toBlob(done) { saved = p.pixels(); done(null); };
  const screen = fine(p.pixels());
  p.click('save'); await p.run(2);
  assert.ok(fine(saved) > screen * 1.1, `${fine(saved)} ${screen}`);
  p.done();
});

test('screens with small pixels get a sharper picture, up to twice as sharp', async () => {
  for (const [ratio, factor] of [[1, 1], [1.5, 1.5], [3, 2]]) {
    const p = await open({ hash: '#abc', ratio });
    assert.equal(p.at('planet').width, 200 * factor);
    p.done();
  }
});
