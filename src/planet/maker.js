// Makes patches of ground, in the background where the browser allows it. The
// same code runs in the background workers and, without them, on the page itself.

import { Terrain } from './terrain.js';
import { buildPatch } from './patch.js';
import { createClimate } from './climate.js';

/** What a worker does with each message. `post(message, transfer)` sends the answer. */
export function createWorkerBody(post) {
  let planet = null;
  return (message) => {
    if (message.settings) {
      const terrain = new Terrain(message.settings, message.known);
      planet = { id: message.id, terrain, climate: createClimate(message.settings) };
    } else if (planet && planet.id === message.id) {
      const patch = buildPatch(planet.terrain, planet.climate, message.face, message.level, message.i, message.j);
      post({ ...message, patch }, [patch.buffer]);
    }
  };
}

export class Maker {
  /** `startWorker()` gives a new worker, or throws; `count` is how many to start. */
  constructor(startWorker, count) {
    this.workers = [];
    this.planet = null;
    this.asked = new Map();
    this.onPatch = () => {};
    try {
      for (let n = 0; n < count; n++) this.add(startWorker());
    } catch { this.giveUp(); }
  }

  add(worker) {
    const entry = { worker, busy: 0, answered: false };
    worker.onmessage = ({ data }) => {
      entry.busy--; entry.answered = true;
      this.finish(data);
    };
    worker.onerror = (event) => { event?.preventDefault?.(); this.giveUp(); };
    this.workers.push(entry);
  }

  /** Without working workers everything is made on the page, a few milliseconds per picture. */
  giveUp() {
    for (const { worker } of this.workers) { try { worker.terminate(); } catch { /* it is gone already */ } }
    this.workers = [];
    this.asked.clear();
  }

  setPlanet(planet) {
    this.planet = planet;
    this.asked.clear();
    for (const { worker } of this.workers) worker.postMessage({ id: planet.id, settings: planet.settings, known: planet.terrain.known });
  }

  finish(data) {
    // An answer about a planet that has been replaced meanwhile is thrown away.
    if (!this.planet || data.id !== this.planet.id) return;
    this.asked.delete(data.key);
    this.onPatch(this.planet, data);
  }

  /** Starts on the most urgent of the missing patches. `now` and `budget` are in milliseconds. */
  work(want, now, budget = 7) {
    const { planet } = this;
    if (!planet) return;
    if (this.workers.length) {
      for (const job of want) {
        if (this.asked.has(job.key)) continue;
        const free = this.workers.reduce((a, b) => (b.busy < a.busy ? b : a));
        if (free.busy >= 3) break;
        free.busy++;
        this.asked.set(job.key, now());
        free.worker.postMessage({ id: planet.id, key: job.key, face: job.face, level: job.level, i: job.i, j: job.j });
      }
      // Workers that never answer at all are as good as none.
      for (const at of this.asked.values()) if (now() - at > 6000 && !this.workers.some((w) => w.answered)) { this.giveUp(); break; }
      return;
    }
    const start = now();
    for (const { key, face, level, i, j } of want) {
      this.finish({ id: planet.id, key, face, level, i, j, patch: buildPatch(planet.terrain, planet.climate, face, level, i, j) });
      if (now() - start > budget) break;
    }
  }
}
