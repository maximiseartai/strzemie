import { readFileSync } from 'node:fs';

import { betonKlasy, PARAMETRY_PL, stalGatunku, type KlasaBetonu } from '@strzemie/silnik';
import { odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';

import { OPCJE_STOPY, policzStope, WSPOLCZYNNIKI_GRUNTU_PL, zGrunt, zStopa, type SilyStopy } from '../pakiety/silnik/src/stopa/index.ts';

const WOLNO = 2e-3;

const zNaObu = z.object({ L: z.number(), B: z.number() });

const zPrety = z.object({ liczba: z.number(), srednica: z.number() });

const zSily = z.object({ V: z.number(), M: zNaObu });

const zRysa = z.object({ w: z.number(), sigma: z.number() });

const zPrzypadek = z.object({
  id: z.string(), stopnie: z.array(zNaObu.extend({ h: z.number() })), slup: zNaObu, otulina: z.number(), dolem: z.enum(['L', 'B']), L: zPrety, B: zPrety, wGlebi: z.boolean(), fck: z.number(),
  stale: zSily, zmienne: zSily, psi2: z.number(), wynik: z.object({ L: zRysa, B: zRysa }),
});

const KLASY = new Map<number, KlasaBetonu>([[20, 'C20/25'], [25, 'C25/30'], [30, 'C30/37'], [40, 'C40/50']]);

const wSpodzie = ({ V, M }: z.output<typeof zSily>): SilyStopy => ({ V, M, H: { L: 0, B: 0 } });

const odniesienie = odczytajJson(z.array(zPrzypadek).min(1), readFileSync(new URL('./odniesienie/rysy-stopy.json', import.meta.url), 'utf8'));

if (!odniesienie.ok) throw new Error(odniesienie.powod);

const odchylki = odniesienie.dane.flatMap((q) => {
  const glebokosc = q.stopnie.reduce((s, { h }) => s + h, 0);

  const { rysy } = policzStope({
    stopa: zStopa.parse({ rodzaj: 'stopa', stopnie: q.stopnie, slup: { ksztalt: 'prostokat', ...q.slup }, przesuniecie: { L: 0, B: 0 }, glebokosc, zasypka: 18, zbrojenie: { otulina: q.otulina, dolem: q.dolem, L: q.L, B: q.B } }),
    grunt: zGrunt.parse({ rodzaj: 'opor', q: 1000, wartosc: 'obliczeniowy' }), beton: betonKlasy(KLASY.get(q.fck) ?? 'C25/30'), stal: stalGatunku('B500SP'), ciezar: 25, kruszywo: 16, parametry: PARAMETRY_PL,
    wspolczynniki: WSPOLCZYNNIKI_GRUNTU_PL, opcje: { ...OPCJE_STOPY, przekroj: q.wGlebi ? 'wGlebi' : 'lico' },
    zestawy: [{ id: 'z', nazwa: 'z', sytuacja: 'trwala', sily: { rodzaj: 'charakterystyczne', stale: wSpodzie(q.stale), zmienne: wSpodzie(q.zmienne), psi2: q.psi2 } }],
  });

  return (['L', 'B'] as const).flatMap((k) => {
    const [silnik, python] = [rysy[k], q.wynik[k]];

    return [['szerokość rysy', silnik?.w ?? NaN, python.w] as const, ['naprężenie w prętach', silnik?.rysa?.sigmaS ?? 0, python.sigma] as const].map(([wielkosc, a, b]) => ({ id: `${q.id}-${k}`, wielkosc, odchylka: a === b ? 0 : Math.abs(a - b) / Math.max(b, 1e-9) }));
  });
});

for (const wielkosc of ['szerokość rysy', 'naprężenie w prętach']) {
  const te = odchylki.filter((w) => w.wielkosc === wielkosc);

  const najgorsza = te.reduce((a, b) => (b.odchylka <= a.odchylka ? a : b));

  const zgodne = najgorsza.odchylka <= WOLNO;

  if (!zgodne) process.exitCode = 1;

  console.log(`${zgodne ? 'zgodne ' : 'BŁĄD   '} ${wielkosc.padEnd(22)} ${te.length} porównań, największa odchyłka ${najgorsza.odchylka.toExponential(1)} (${najgorsza.id}), wolno ${WOLNO}`);
}
