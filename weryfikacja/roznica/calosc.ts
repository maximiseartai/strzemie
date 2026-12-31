import { parseArgs } from 'node:util';

import { BELEK_W_GRUPIE } from './czesc.ts';
import { pozaProgiem, wypisz, zmierz } from './pomiar.ts';
import { GRUPY } from './szukaj.ts';

const WATKOW_CALOSCI = 4;

const { values: opcje } = parseArgs({
  options: {
    belki: { type: 'string', default: String(BELEK_W_GRUPIE) },
    ziarno: { type: 'string', default: '0' },
    pomylki: { type: 'boolean', default: false },
  },
});

const numery = Array.from({ length: Number(opcje.belki) }, (_, nr) => nr);

const pomiary = await zmierz(GRUPY.flatMap((grupa) => numery.map((nr) => ({ grupa, nr, ziarno: Number(opcje.ziarno) }))), WATKOW_CALOSCI);

wypisz(pomiary);

if (opcje.pomylki) {
  for (const { grupa, zestaw, zapis, wynik } of pomiary) {
    if (wynik.wniosek === 'jeden' && wynik.obcy) {
      console.log(`${grupa}, ${zestaw}, ${zapis}: ${wynik.prawdziwe.join('+')} → ${wynik.pierwszy} ${(100 * wynik.szansa).toFixed(0)}%, ziarno ${wynik.belka}`);
    }
  }
}

const bledy = pozaProgiem(pomiary);

for (const blad of bledy) {
  console.log(blad);
}

process.exitCode = bledy.length === 0 ? 0 : 1;
