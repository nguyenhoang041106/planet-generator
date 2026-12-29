import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/planet/world.js';
import { Maker, createWorkerBody } from '../src/planet/maker.js';
import { Orbit, lookFrom } from '../src/planet/camera.js';
import { settingsFromSeed } from '../src/planet/settings.js';

const base = settingsFromSeed('world', 'terra');
let clock = 0;
const now = () => clock;

// A worker without a browser: messages are copied and come later, as in a real one.
class FakeWorker {
  static all = [];
  constructor() { FakeWorker.all.push(this); this.sent = 0; this.body = createWorkerBody((m, t) => { const data = structuredClone(m, { transfer: t }); setImmediate(() => this.dead || this.onmessage({ data })); }); }
  postMessage(m) { this.sent++; const copy = structuredClone(m); setImmediate(() => this.dead || this.body(copy)); }
  terminate() { this.dead = true; }
}
const view = () => { const w = world.current ?? world.next; return lookFrom(new Orbit().pose(w.terrain), 500, 500, 0, w.terrain); };
let world, dropped;
const open = (maker) => { dropped = 0; world = new World(maker, () => dropped++); return world; };
const run = async (limit = 3000) => {
  for (let n = 0; n < limit; n++) {
    clock += 16;
    const draw = world.frame(view(), 5, now);
    if (world.missing === 0) return draw;
    await new Promise((r) => setImmediate(r));
  }
  assert.fail('never finished');
};
const points = (draw) => draw.map((p) => [p.key, p.low, p.high]).sort();

test('workers and the page itself make the same planet', async () => {
  open(new Maker(() => new FakeWorker(), 3)).show(base);
  const a = await run();
  assert.equal(world.maker.workers.length, 3);
  open(new Maker(() => { throw new Error('not allowed'); }, 3)).show(base);
  assert.equal(world.maker.workers.length, 0);
  const b = await run();
  assert.deepEqual(points(a), points(b));
  assert.ok(a.length > 30);
});

test('a worker that breaks is replaced by work on the page', async () => {
  FakeWorker.all.length = 0;
  open(new Maker(() => new FakeWorker(), 2)).show(base);
  world.frame(view(), 5, now);
  FakeWorker.all[0].onerror({ preventDefault() {} });
  assert.ok((await run()).length > 30);
  assert.ok(FakeWorker.all.every((w) => w.dead));
});

test('workers that never answer are given up after a while', async () => {
  class Mute extends FakeWorker { postMessage() {} }
  open(new Maker(() => new Mute(), 2)).show(base);
  assert.ok((await run()).length > 30);
});

test('a new planet waits until it covers the view; the old one is cleared away', async () => {
  open(new Maker(() => new FakeWorker(), 2)).show(base);
  await run();
  const old = world.current, count = old.ground.patches.size;
  world.show({ ...base, height: 3 });
  assert.equal(world.current, old);
  assert.ok(world.frame(view(), 5, now).length > 30, 'the old planet is still drawn');
  await run();
  assert.equal(world.current.settings.height, 3);
  assert.equal(dropped, count);
});

test('a dragged slider ends on the last value, without making every value between', async () => {
  open(new Maker(() => new FakeWorker(), 2)).show(base);
  await run();
  const before = world.count;
  for (let h = 1; h <= 15; h += 0.5) { world.show({ ...base, height: h }); clock += 16; world.frame(view(), 5, now); }
  await run();
  assert.equal(world.current.settings.height, 15);
  assert.ok(world.count - before < 6, `${world.count - before} planets made`);
});

test('going back to the first value while the new planet is being made is not lost', async () => {
  open(new Maker(() => new FakeWorker(), 2)).show(base);
  await run();
  world.show({ ...base, height: 2 });
  world.show(base);
  assert.equal(world.settings.height, base.height);
  await run();
  assert.equal(world.current.settings.height, base.height);
});

test('sky and climate sliders take effect at once and make no new ground', async () => {
  open(new Maker(() => new FakeWorker(), 2)).show(base);
  await run();
  const { count, current } = world;
  world.show({ ...base, cloud: 3, temp: 20 });
  assert.equal(world.count, count);
  assert.equal(world.current, current);
  assert.equal(world.current.settings.cloud, 3);
});

test('an answer that comes after the planet was replaced is thrown away', async () => {
  const maker = new Maker(() => new FakeWorker(), 1), got = [];
  open(maker).show(base);
  world.frame(view(), 5, now);
  assert.ok(maker.asked.size > 0);
  maker.onPatch = (planet, job) => got.push([planet.id, job.id]);
  world.start({ ...base, height: 2 });
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
  assert.ok(FakeWorker.all.at(-1).sent > 2);
  assert.deepEqual(got, []);
});

test('when the graphics card is lost while a new planet is being made, the new one comes back', async () => {
  open(new Maker(() => new FakeWorker(), 2)).show(base);
  await run();
  world.show({ ...base, height: 2 });
  world.forget();
  await run();
  assert.equal(world.current.settings.height, 2);
});
