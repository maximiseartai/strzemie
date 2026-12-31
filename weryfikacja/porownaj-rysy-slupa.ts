import { readFileSync } from 'node:fs';

import { betonKlasy, geometriaSlupa, nowyProjekt, OPCJE_SLUPA, PARAMETRY_PL, stalGatunku, type DaneSlupa, type KlasaBetonu } from '@strzemie/silnik';
import { odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';

import { pelzanie } from '../pakiety/silnik/src/sgu/reologia.ts';
import { rysaSlupa, skrocenieSlupa } from '../pakiety/silnik/src/slup/uzytkowanie.ts';

const TOLERANCJE = { 'szerokość rysy': 1.5e-2, 'naprężenie w pręcie': 5e-3, 'skrócenie': 1e-6 } as const;

const zPrzypadek = z.object({
  id: z.string(), kolo: z.boolean(), h: z.number(), b: z.number(), otulina: z.number(), strzemie: z.number(), fck: z.number(), l: z.number(), RH: z.number(), t0: z.number(), N: z.number(), M: z.number(), Mbok: z.number(),
  prety: z.union([z.object({ liczba: z.number(), srednica: z.number() }), z.object({ dol: z.number(), gora: z.number(), boki: z.number(), srednica: z.number() })]),
  wynik: z.object({ w: z.number(), sigmaPoLatach: z.number(), skrocenie: z.number() }),
});

type Przypadek = z.output<typeof zPrzypadek>;

const KLASY = new Map<number, KlasaBetonu>([[25, 'C25/30'], [30, 'C30/37'], [40, 'C40/50']]);

const ZERO = { poczatek: 0, koniec: 0, miedzy: null };

function daneSlupa({ kolo, h, b, prety, otulina, strzemie, fck, l, RH, t0 }: Przypadek): DaneSlupa {
  const [beton, stal] = [betonKlasy(KLASY.get(fck) ?? 'C25/30'), stalGatunku('B500SP')];

  const rzad = (liczba: number) => ({ liczba, srednica: prety.srednica });

  return {
    przekroj: kolo ? { ksztalt: 'kolo', srednica: h } : { ksztalt: 'prostokat', h, b },
    zbrojenie: {
      otulina, strzemiona: { srednica: strzemie, rozstaw: 150, rozstawPrzyKoncach: 100, spinki: true },
      prety: 'liczba' in prety ? { uklad: 'okrag', ...prety } : { uklad: 'boki', dol: rzad(prety.dol), gora: rzad(prety.gora), przod: rzad(prety.boki), tyl: rzad(prety.boki) },
    },
    beton, beton28: beton, stal, stalStrzemion: stal, kruszywo: 16, cement: 'N', srodowisko: { ...nowyProjekt().srodowisko, wilgotnosc: RH, wiekObciazenia: t0 }, parametry: PARAMETRY_PL, l,
    kierunki: { pion: { l0: l, stezony: true, nazwa: 'y' }, bok: { l0: l, stezony: true, nazwa: 'z' } }, opcje: OPCJE_SLUPA, zestawy: [{ id: 'z', nazwa: 'z', sytuacja: 'trwala', N: 0, T: 0, pion: ZERO, bok: ZERO, prawieStale: null }],
  };
}

const odniesienie = odczytajJson(z.array(zPrzypadek).min(1), readFileSync(new URL('./odniesienie/rysy-slupa.json', import.meta.url), 'utf8'));

if (!odniesienie.ok) throw new Error(odniesienie.powod);

const odchylki = odniesienie.dane.flatMap((q) => {
  const dane = daneSlupa(q);

  const g = geometriaSlupa(dane);

  const { phi } = pelzanie({ fcm: dane.beton28.fcm, t0: q.t0, RH: q.RH, h0: (2 * g.A) / g.u, cement: 'N' });

  const sily = { N: q.N, pion: q.M, bok: q.Mbok };

  const rysa = rysaSlupa(dane, g, phi, sily);

  return ([
    ['szerokość rysy', rysa.w, q.wynik.w, 0.01], ['skrócenie', skrocenieSlupa(dane, g, phi, [sily]).skrocenie, q.wynik.skrocenie, 0],
    ...(rysa.phi > 0 ? [['naprężenie w pręcie', rysa.sigmaS, q.wynik.sigmaPoLatach, 10] as const] : []),
  ] as const).map(([wielkosc, silnik, python, najmniej]) => ({ id: q.id, wielkosc, odchylka: Math.abs(silnik - python) / Math.max(Math.abs(python), najmniej) }));
});

for (const [wielkosc, wolno] of Object.entries(TOLERANCJE)) {
  const te = odchylki.filter((w) => w.wielkosc === wielkosc);

  const najgorsza = te.reduce((a, b) => (b.odchylka <= a.odchylka ? a : b));

  const zgodne = najgorsza.odchylka <= wolno;

  if (!zgodne) process.exitCode = 1;

  console.log(`${zgodne ? 'zgodne ' : 'BŁĄD   '} ${wielkosc.padEnd(22)} ${te.length} porównań, największa odchyłka ${najgorsza.odchylka.toExponential(1)} (${najgorsza.id}), wolno ${wolno}`);
}
