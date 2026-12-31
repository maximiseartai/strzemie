import { PRZED_COMMITEM, puscNaraz } from './naraz.ts';

process.exitCode = (await puscNaraz(...PRZED_COMMITEM)) ? 0 : 1;
