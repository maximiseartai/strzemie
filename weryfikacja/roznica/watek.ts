import { parentPort } from 'node:worker_threads';

import { znajdzBelkeZPowodem, type Zadanie } from './szukaj.ts';

parentPort!.on('message', (zadanie: Zadanie) => {
  parentPort!.postMessage(znajdzBelkeZPowodem(zadanie));
});
