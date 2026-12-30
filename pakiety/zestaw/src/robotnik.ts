/** Wątek, który liczy kawałki ciągu. Zleca mu je `generujZestaw`. */
import { parentPort } from 'node:worker_threads';
import { policzPorcje, type Porcja } from './losowanie.ts';

const port = parentPort!;
port.on('message', (porcja: Porcja) => port.postMessage(policzPorcje(porcja)));
