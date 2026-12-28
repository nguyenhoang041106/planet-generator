import test from 'node:test';
import assert from 'node:assert/strict';
import { openPage } from '../tools/page.mjs';

const lit = ({ data }) => { let n = 0; for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] > 60) n++; return n / (data.length / 4); };

for (const workers of [true, false]) {
  test(`the page opens and draws a planet ${workers ? 'with' : 'without'} background workers`, async () => {
    const page = await openPage({ workers });
    await page.run(60);
    assert.deepEqual(page.errors, []);
    assert.ok(lit(page.pixels()) > 0.1);
    page.close();
  });
}

test('F, T and O change the camera, and the keys fly it', async () => {
  const page = await openPage({ width: 240, height: 160 });
  const { window } = page;
  const key = (type, code, k) => window.dispatchEvent(new window.KeyboardEvent(type, { code, key: k, bubbles: true, cancelable: true }));
  await page.run(20);
  const seen = [];
  for (const k of ['f', 't', 'o']) {
    key('keydown', `Key${k.toUpperCase()}`, k); key('keyup', `Key${k.toUpperCase()}`, k);
    if (k === 'f') key('keydown', 'KeyW', 'w');
    await page.run(12, 100);
    if (k === 'f') { await page.run(20, 100); key('keyup', 'KeyW', 'w'); }
    seen.push(page.pixels().data);
  }
  assert.ok(!seen[0].equals(seen[1]) && !seen[1].equals(seen[2]));
  assert.deepEqual(page.errors, []);
  page.close();
});
