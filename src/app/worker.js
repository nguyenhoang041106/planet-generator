// The program of a background worker: it makes patches of ground.

import { createWorkerBody } from '../planet/maker.js';

const work = createWorkerBody((message, transfer) => self.postMessage(message, transfer));
self.onmessage = ({ data }) => work(data);
