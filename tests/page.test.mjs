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
