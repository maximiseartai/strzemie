import { readFileSync } from 'node:fs';

import { betonKlasy, PARAMETRY_PL, stalGatunku, type KlasaBetonu, type PretySlupa } from '@strzemie/silnik';
import { odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';

import { OPCJE_STOPY, policzStope, WSPOLCZYNNIKI_GRUNTU_PL, zGrunt, zStopa } from '../pakiety/silnik/src/stopa/index.ts';
import { silaRozszczepiajaca } from '../pakiety/silnik/src/stopa/slup-na-stopie.ts';

const TOLERANCJE = {
  'pole docisku': 1e-2, 'nacisk słupa': 1.5e-2, 'wytrzymałość na docisk': 1e-2, 'siła rozpychająca': 1.5e-2, 'beton w styku': 1e-6, 'ściskanie pręta': 1e-6, 'moment styku': 1e-2, 'zakotwienie': 3e-2, 'zakład': 1e-6,
} as const;

type Wielkosc = keyof typeof TOLERANCJE;

const zNaObu = z.object({ L: z.number(), B: z.number() });

const zPrzypadek = z.object({
  id: z.string(),
  stopa: zNaObu.extend({ h: z.number(), przesuniecie: zNaObu, otulina: z.number(), siatka: z.number() }),
  slup: z.discriminatedUnion('ksztalt', [z.object({ ksztalt: z.literal('kolo'), srednica: z.number() }), zNaObu.extend({ ksztalt: z.literal('prostokat') })]),
  prety: z.union([z.object({ liczba: z.number(), srednica: z.number() }), z.object({ wzdluzL: z.number(), wzdluzB: z.number(), srednica: z.number() })]),
  otulina: z.number(), strzemie: z.number(), fck: z.number(), fckSlupa: z.number(), N: z.number(), M: zNaObu,
  wynik: z.object({
    zPretami: z.boolean(), Ac0: z.number(), sigma: z.number(), granica: z.number(), T: z.number(), fcdStyku: z.number(), sciskanie: z.number(), MRd: z.number(), ciagniony: z.number(), sciskany: z.number(), zaklad: z.number(),
  }),
});

type Przypadek = z.output<typeof zPrzypadek>;

const KLASY = new Map<number, KlasaBetonu>([[20, 'C20/25'], [25, 'C25/30'], [30, 'C30/37'], [40, 'C40/50'], [50, 'C50/60']]);

const beton = (fck: number) => betonKlasy(KLASY.get(fck) ?? 'C25/30');

const wpisy: { readonly wielkosc: Wielkosc; readonly id: string; readonly odchylka: number }[] = [];

function pretySlupa({ prety }: Przypadek): PretySlupa {
  const { srednica } = prety;

  if ('liczba' in prety) return { uklad: 'okrag', liczba: prety.liczba, srednica };

  const [rzad, bok] = [{ liczba: prety.wzdluzB, srednica }, { liczba: prety.wzdluzL - 2, srednica }];

  return { uklad: 'boki', dol: rzad, gora: rzad, przod: bok, tyl: bok };
}

function porownaj(q: Przypadek): void {
  const { stopa: { L, B, h, przesuniecie, otulina, siatka }, slup, N, M, wynik } = q;

  const [stal, zera] = [stalGatunku('B500SP'), { L: 0, B: 0 }];

  const prety = { liczba: 12, srednica: siatka };

  const { polaczenie: { docisk, styk, zakotwienie, zaklad } } = policzStope({
    stopa: zStopa.parse({ rodzaj: 'stopa', stopnie: [{ L, B, h }], slup, przesuniecie, glebokosc: h, zasypka: 0, zbrojenie: { otulina, dolem: 'L', L: prety, B: prety } }),
    grunt: zGrunt.parse({ rodzaj: 'opor', q: 1000, wartosc: 'obliczeniowy' }), beton: beton(q.fck), stal, ciezar: 25, kruszywo: 16, parametry: PARAMETRY_PL, wspolczynniki: WSPOLCZYNNIKI_GRUNTU_PL, opcje: OPCJE_STOPY,
    zestawy: [{ id: 'z', nazwa: 'z', sytuacja: 'trwala', sily: { rodzaj: 'obliczeniowe', razem: { V: N, H: zera, M }, srednia: 1.4 } }],
    slupNaStopie: {
      wzdluzL: 'h',
      dane: {
        beton: beton(q.fckSlupa), stal, parametry: PARAMETRY_PL, przekroj: slup.ksztalt === 'kolo' ? slup : { ksztalt: 'prostokat', h: slup.L, b: slup.B },
        zbrojenie: { otulina: q.otulina, prety: pretySlupa(q), strzemiona: { srednica: q.strzemie, rozstaw: 150, rozstawPrzyKoncach: 100, spinki: true } },
      },
    },
  });

  if (!docisk) throw new Error(`${q.id}: silnik nie policzył docisku.`);

  const dodaj = (wielkosc: Wielkosc, silnik: number, odniesienie: number): void => {
    wpisy.push({ wielkosc, id: q.id, odchylka: Number.isFinite(silnik) ? Math.abs(silnik - odniesienie) / Math.max(Math.abs(odniesienie), 1e-9) : Infinity });
  };

  const rozpychanie = (['L', 'B'] as const).map((k) => silaRozszczepiajaca({ F: docisk.F, a: docisk.boki[k], b: 2 * docisk.krawedz[k], h }).T);

  dodaj('pole docisku', docisk.Ac0, wynik.Ac0);
  dodaj('nacisk słupa', docisk.sigma, wynik.sigma);
  dodaj('wytrzymałość na docisk', docisk.granica, wynik.granica);
  dodaj('siła rozpychająca', Math.max(...rozpychanie), wynik.T);
  dodaj('beton w styku', styk.fcd, wynik.fcdStyku);
  dodaj('ściskanie pręta', styk.sciskanie, wynik.sciskanie);
  dodaj('moment styku', styk.MRd, wynik.MRd);

  dodaj('zakotwienie', zakotwienie.potrzeba, zakotwienie.rozciagany ? wynik.ciagniony : wynik.sciskany);

  dodaj('zakład', zaklad.jest, wynik.zaklad);
}

const odniesienie = odczytajJson(z.array(zPrzypadek).min(1), readFileSync(new URL('./odniesienie/slup-na-stopie.json', import.meta.url), 'utf8'));

if (!odniesienie.ok) throw new Error(odniesienie.powod);

const { dane: przypadki } = odniesienie;

przypadki.forEach(porownaj);

let zle = 0;

for (const [wielkosc, wolno] of Object.entries(TOLERANCJE)) {
  const te = wpisy.filter((w) => w.wielkosc === wielkosc);

  const najgorszy = te.reduce((a, b) => (b.odchylka > a.odchylka ? b : a), { id: 'brak', odchylka: te.length === 0 ? Infinity : 0 });

  if (najgorszy.odchylka > wolno) zle++;

  console.log(`${najgorszy.odchylka <= wolno ? 'zgodne ' : 'BŁĄD   '} ${wielkosc.padEnd(24)} ${String(te.length).padStart(4)} porównań, największa odchyłka ${najgorszy.odchylka.toExponential(1)} (${najgorszy.id}), wolno ${wolno}`);
}

console.log(`${przypadki.length} połączeń słupa ze stopą, w ${przypadki.filter((q) => q.wynik.zPretami).length} beton niesie siłę razem z prętami.`);

process.exitCode = zle > 0 ? 1 : 0;
