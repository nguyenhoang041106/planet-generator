// Opens the finished page without a browser: jsdom for the document, and WebGL2
// from the "gl" package for the canvas. Frames are drawn on request, not by a clock.

import { JSDOM, VirtualConsole } from 'jsdom';
import vm from 'node:vm';
import { openGL } from './stage.mjs';
import { buildPage } from './build.mjs';

/** options: width, height, ratio, hash, webgl: false, workers: true, storage */
export async function openPage({ width = 480, height = 320, ratio = 1, hash = '', webgl = true, workers = false, coarse = false, before } = {}) {
  const errors = [];
  const console = new VirtualConsole();
  console.on('jsdomError', (e) => { if (!/Not implemented/.test(e.message)) errors.push(e.stack ?? e.message); });
  console.on('error', (...a) => errors.push(a.join(' ')));
  let frames = [], gl = null, clock = 1000, count = 0;
  const live = new Set();
  const dom = new JSDOM(buildPage(), {
    runScripts: 'dangerously', url: `https://planet.test/planet-generator.html${hash}`, virtualConsole: console,
    beforeParse(window) {
      window.addEventListener('error', (e) => errors.push(e.error?.stack ?? e.message));
      window.requestAnimationFrame = (f) => { frames.push([++count, f]); return count; };
      window.cancelAnimationFrame = (id) => { frames = frames.filter(([n]) => n !== id); };
      Object.defineProperty(window, 'innerWidth', { get: () => width, configurable: true });
      Object.defineProperty(window, 'innerHeight', { get: () => height, configurable: true });
      Object.defineProperty(window, 'devicePixelRatio', { get: () => ratio, configurable: true });
      Object.defineProperty(window.performance, 'now', { value: () => clock + (performance.now() % 1000) / 1e3, configurable: true });
      window.matchMedia = (q) => ({ matches: coarse && /coarse/.test(q), addEventListener() {}, removeEventListener() {} });
      const { prototype } = window.HTMLCanvasElement;
      Object.defineProperty(prototype, 'clientWidth', { get: () => width });
      Object.defineProperty(prototype, 'clientHeight', { get: () => height });
      prototype.getContext = function getContext(type) {
        if (type !== 'webgl2' || !webgl) return null;
        if (!gl) { gl = openGL(width * 2, height * 2); gl.canvas = this; }
        return gl;
      };
      prototype.toBlob = function toBlob(done, type) { const file = new window.Blob([], { type }); setImmediate(() => done(file)); };
      // jsdom knows the element, but not how to open it.
      const { prototype: dialog } = window.HTMLDialogElement;
      dialog.showModal = function showModal() { this.setAttribute('open', ''); };
      dialog.close = function close() { this.removeAttribute('open'); this.dispatchEvent(new window.Event('close')); };
      window.Element.prototype.setPointerCapture = () => {};
      window.URL.createObjectURL = (blob) => { live.add(blob); return `blob:${live.size}`; };
      window.URL.revokeObjectURL = () => {};
      window.Blob = class { constructor(parts, options) { this.parts = parts; this.type = options?.type; } };
      window.Worker = class {
        constructor() {
          if (!workers) throw new Error('no workers here');
          const self = { postMessage: (m, t) => { const data = structuredClone(m, { transfer: t }); setImmediate(() => this.dead || this.onmessage({ data })); } };
          vm.runInNewContext(window.document.getElementById('worker').textContent, { self, structuredClone, ArrayBuffer, Float32Array, Int16Array, Uint8Array });
          this.self = self;
        }
        postMessage(m) { const data = structuredClone(m); setImmediate(() => this.dead || this.self.onmessage({ data })); }
        terminate() { this.dead = true; }
      };
      before?.(window);
    },
  });
  const { window } = dom;
  /** Lets `n` pictures be drawn, `step` milliseconds apart. */
  const run = async (n = 1, step = 16) => {
    for (let i = 0; i < n; i++) {
      clock += step;
      const now = frames; frames = [];
      for (const [, f] of now) f(clock);
      await new Promise((r) => setImmediate(r));
    }
  };
  const pixels = () => {
    const c = window.document.getElementById('planet'), w = c.width, h = c.height;
    const upside = new Uint8Array(w * h * 4), out = Buffer.alloc(w * h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, upside);
    for (let y = 0; y < h; y++) out.set(upside.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    return { width: w, height: h, data: out };
  };
  return { window, document: window.document, errors, run, pixels, get gl() { return gl; }, close: () => window.close() };
}
