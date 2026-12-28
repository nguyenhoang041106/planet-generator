import { App } from './app.js';
import { listenToKeys } from './keys.js';
import { settingsFromSeed } from '../planet/settings.js';

const canvas = document.getElementById('planet');
const program = URL.createObjectURL(new Blob([document.getElementById('worker').textContent], { type: 'text/javascript' }));
const app = new App({
  canvas,
  startWorker: () => new Worker(program),
  cores: navigator.hardwareConcurrency || 2,
  ratio: () => window.devicePixelRatio || 1,
}, settingsFromSeed('quiet-heron-512'));
listenToKeys(window, {
  hold: (moves) => { app.hold = moves; },
  press: (key) => { const mode = { o: 'orbit', f: 'fly', t: 'tour' }[key]; if (mode) app.go(mode); return Boolean(mode); },
});
const next = (time) => { app.frame(time); requestAnimationFrame(next); };
requestAnimationFrame(next);
