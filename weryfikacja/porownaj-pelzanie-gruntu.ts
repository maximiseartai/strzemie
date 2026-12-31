import { readFileSync } from 'node:fs';

import { odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';

import { zGrunt } from '../pakiety/silnik/src/stopa/index.ts';
import { policzOsiadanie } from '../pakiety/silnik/src/stopa/osiadanie.ts';
import { naprezenieEfektywne, podlozeStopy } from '../pakiety/silnik/src/stopa/podloze.ts';
import { stopa, sily, zestaw } from '../pakiety/silnik/testy/stopa-pomoc.ts';

const WOLNO = 1e-4;

const zPrzypadek = z.object({
  id: z.string(), L: z.number(), B: z.number(), D: z.number(), h: z.number(), nacisk: z.number(), grunt: zGrunt, wynik: z.object({ s: z.number(), zasieg: z.number(), pelzanie: z.number().optional() }),
});

const odniesienie = odczytajJson(z.array(zPrzypadek).min(1), readFileSync(new URL('./odniesienie/pelzanie-gruntu.json', import.meta.url), 'utf8'));

if (!odniesienie.ok) throw new Error(odniesienie.powod);

const odchylki = odniesienie.dane.flatMap(({ id, L, B, D, h, nacisk, grunt, wynik }) => {
  const podloze = podlozeStopy(stopa({ L, B, h, glebokosc: D, slup: { ksztalt: 'kolo', srednica: 300 }, zestawy: [zestaw(sily(100))], grunt }));

  if (!podloze) throw new Error(`${id}: brakuje podłoża.`);

  const przebieg = policzOsiadanie({ podstawa: { L: Math.max(L, B), B: Math.min(L, B), D }, nacisk, pierwotne: (glebokosc) => naprezenieEfektywne(podloze, glebokosc), warstwy: podloze.warstwy, odprezenie: 'sztywne' });

  if ('bezModulu' in przebieg) throw new Error(`${id}: ${przebieg.bezModulu}`);

  return ([['osiadanie razem', przebieg.s, wynik.s], ['pełzanie', przebieg.pelzanie, wynik.pelzanie ?? 0], ['zasięg', przebieg.zasieg, wynik.zasieg]] as const)
    .map(([wielkosc, silnik, python]) => ({ id, wielkosc, odchylka: Math.abs(silnik - python) / Math.max(python, 1e-6) }));
});

for (const wielkosc of ['osiadanie razem', 'pełzanie', 'zasięg']) {
  const te = odchylki.filter((w) => w.wielkosc === wielkosc);

  const najgorsza = te.reduce((a, b) => (b.odchylka <= a.odchylka ? a : b));

  const zgodne = najgorsza.odchylka <= WOLNO;

  if (!zgodne) process.exitCode = 1;

  console.log(`${zgodne ? 'zgodne ' : 'BŁĄD   '} ${wielkosc.padEnd(18)} ${te.length} porównań, największa odchyłka ${najgorsza.odchylka.toExponential(1)} (${najgorsza.id}), wolno ${WOLNO}`);
}
