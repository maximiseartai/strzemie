import { puscNaraz, TYPY_I_LINT } from './naraz.ts';

process.exitCode = (await puscNaraz(...TYPY_I_LINT)) ? 0 : 1;
