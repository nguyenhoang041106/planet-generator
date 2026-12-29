import test from 'node:test';
import assert from 'node:assert/strict';
import { Sharpness, LEVELS } from '../src/app/sharpness.js';
import { listenToKeys } from '../src/app/keys.js';

test('slow pictures make it less sharp, quick ones sharper again, and it does not swing', () => {
  const s = new Sharpness();
  for (let i = 0; i < 400; i++) s.saw(50, false);
  assert.equal(s.level, 0);
  for (let i = 0; i < 600; i++) s.saw(16.7, false);
  assert.ok(s.level > 0);
  // A computer that can just not keep up with the sharpest picture.
  const t = new Sharpness(); let changes = 0, last = t.level;
  for (let i = 0; i < 20000; i++) { t.saw(t.level === 3 ? 34 : 16.7, false); if (t.level !== last) { changes++; last = t.level; } }
  assert.ok(changes < 14, `changed ${changes} times in five minutes`);
  assert.equal(t.level, 2);
});

test('a choice by hand stays, and huge screens are not drawn in full', () => {
  const s = new Sharpness(); s.fixed = 3;
  for (let i = 0; i < 400; i++) s.saw(80, false);
  assert.equal(s.at(800, 600).part, 1);
  const { part } = s.at(7680, 4320);
  assert.ok(Math.abs(part * part * 7680 * 4320 - 2560 * 1440) < 1);
  assert.equal(LEVELS.length, 4);
});

function keyboard() {
  const on = {}, held = [], pressed = [];
  const keys = listenToKeys({ addEventListener: (type, f) => { on[type] = f; } }, { hold: (m) => held.push(m), press: (k) => { pressed.push(k); return k === 'f'; } });
  const send = (type, code, more = {}) => { let stopped = false; on[type]({ code, key: code.replace('Key', ''), target: { tagName: 'BODY' }, preventDefault: () => { stopped = true; }, ...more }); return stopped; };
  return { on, held, pressed, send, keys, now: () => held.at(-1) };
}

test('held keys move, opposite ones cancel, and letting go stops', () => {
  const k = keyboard();
  assert.ok(k.send('keydown', 'KeyW')); assert.equal(k.now().forward, 1);
  k.send('keydown', 'KeyW'); assert.equal(k.held.length, 1, 'repeats change nothing');
  k.send('keydown', 'KeyS'); assert.equal(k.now().forward, 0);
  k.send('keyup', 'KeyS'); k.send('keydown', 'Shift', { key: 'Shift' });
  assert.deepEqual({ ...k.now() }, { fast: true, forward: 1 });
  k.on.blur(); assert.deepEqual({ ...k.now() }, { fast: false });
});

test('typing in a box or pressing Ctrl does not fly the camera', () => {
  const k = keyboard();
  k.send('keydown', 'KeyW', { target: { tagName: 'INPUT', type: 'text' } });
  k.send('keydown', 'KeyF', { target: { tagName: 'INPUT', type: 'text' } });
  k.send('keydown', 'KeyS', { ctrlKey: true });
  k.send('keydown', 'ArrowLeft', { target: { tagName: 'INPUT', type: 'range' } });
  k.send('keydown', 'Space', { target: { tagName: 'BUTTON' } });
  assert.equal(k.held.length, 0); assert.equal(k.pressed.length, 0);
  assert.ok(k.send('keydown', 'KeyF')); assert.deepEqual(k.pressed, ['f']);
  k.send('keydown', 'KeyW', { target: { tagName: 'INPUT', type: 'range' } }); assert.equal(k.now().forward, 1);
});

test('a very slow computer gets a lighter picture too, but one long gap proves nothing', () => {
  const s = new Sharpness();
  for (let i = 0; i < 60; i++) s.saw(500, false);
  assert.equal(s.level, 0);
  const t = new Sharpness(); // Someone looks at another page now and then.
  for (let i = 0; i < 3000; i++) t.saw(i % 200 === 0 ? 5000 : 20, false);
  assert.equal(t.level, 2);
});

test('a key held together with Cmd does not stay down: a Mac never tells that it was let go', () => {
  const k = keyboard();
  k.send('keydown', 'KeyW'); assert.equal(k.now().forward, 1);
  k.send('keydown', 'MetaLeft', { key: 'Meta', metaKey: true });
  k.send('keyup', 'MetaLeft', { key: 'Meta' });
  assert.equal(k.now().forward ?? 0, 0);
});
