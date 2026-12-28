// Starts everything.

import { App } from './app.js';
import { startPanel, trouble } from './panel.js';
import { fromHash } from './share.js';
import { settingsFromSeed } from '../planet/settings.js';

const FIRST = 'silent-lagoon-915';

const program = () => URL.createObjectURL(new Blob([document.getElementById('worker').textContent], { type: 'text/javascript' }));

function start() {
  const first = fromHash(window.location.hash) ?? settingsFromSeed(FIRST);
  let address = null;
  const app = new App({
    canvas: document.getElementById('planet'),
    startWorker: () => new Worker(address ??= program()),
    cores: navigator.hardwareConcurrency || 2,
    ratio: () => window.devicePixelRatio || 1,
  }, first);
  app.onLost = (lost) => { document.getElementById('trouble').hidden = true; if (lost) trouble(document, 'The graphics card was reset', 'The picture should come back by itself in a moment. If it does not, reload the page: your planet is kept in its address.'); };
  const panel = startPanel({ window, app, first });
  const next = (time) => {
    try { app.frame(time); panel.tick(time); } catch (error) {
      trouble(document, 'Something went wrong', `Reload the page to go on: your planet is kept in its address. The error was: ${error.message}`);
      throw error;
    }
    requestAnimationFrame(next);
  };
  requestAnimationFrame(next);
}

try { start(); } catch (error) {
  const known = /^no (WebGL2|float pictures)$/.test(error.message);
  trouble(document, 'This browser cannot draw the planet', known
    ? 'It needs WebGL 2, which every current browser has. Update the browser, or turn on "hardware acceleration" (also called "graphics acceleration") in its settings and restart it.'
    : `Something went wrong at the start: ${error.message}`);
  if (!known) throw error;
}
