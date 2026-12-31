import { readFileSync } from 'node:fs';

import { analizuj, nowyProjekt, RODZAJE_PODPOR, sladObliczen, zProjekt, type Projekt } from '@strzemie/silnik';
import { odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';

const MOMENT_W_PRZESLE_ZE_STACJI = 2e-3;

const TOLERANCJE = {
  'moment nad podporą': 1e-4, 'wykorzystanie ściągu': MOMENT_W_PRZESLE_ZE_STACJI, 'ściskanie krzyżulca': MOMENT_W_PRZESLE_ZE_STACJI, 'wytrzymałość krzyżulca': 1e-6, 'wytrzymałość węzła': 1e-6, 'siła do zakotwienia': MOMENT_W_PRZESLE_ZE_STACJI,
  'siatka z normy': 1e-9, 'siatka ze strzemion': 1e-6, 'odstęp siatki': 1e-9,
} as const;

type Wielkosc = keyof typeof TOLERANCJE;

const zPrety = z.object({ liczba: z.number(), srednica: z.number() });

const zBelka = z.object({
  id: z.string(), h: z.number(), b: z.number(), beton: zProjekt.shape.materialy.shape.beton, podpora: z.number(), g: z.number(), dlugosc: z.number(), osie: z.array(z.number()), silaX: z.number().nullable(),
  sila: z.object({ P: z.number() }).nullable(), dol: zPrety, gora: zPrety, strzemiona: z.object({ srednica: z.number(), rozstaw: z.number() }),
  wyniki: z.object({
    momentNadPodpora: z.number(), sciag: z.number(), krzyzulec: z.number(), granicaKrzyzulca: z.number(), granicaWezla: z.number(), kotwione: z.array(z.number()), siatka: z.number(), strzemiona: z.number(), odstep: z.number(),
  }),
});

type Belka = z.output<typeof zBelka>;

const odczytane = odczytajJson(z.object({ belki: z.array(zBelka).min(1) }), readFileSync(new URL('odniesienie/tarcze.json', import.meta.url), 'utf8'));

if (!odczytane.ok) throw new Error(`Uruchom najpierw tarcze.py: ${odczytane.powod}`);

function projekt(b: Belka): Projekt {
  const p = nowyProjekt();
  const wspolne = { nazwa: '', mimosrod: 0, dzialanie: 'G' } as const;

  return {
    ...p, ciezarWlasny: false, przekroj: { ksztalt: 'prostokat', b: b.b, h: b.h }, materialy: { ...p.materialy, beton: b.beton },
    belka: {
      ...p.belka, dlugosc: b.dlugosc,
      podpory: b.osie.map((x, i) => ({ id: `P${i}`, x, szerokosc: b.podpora, osiadanie: 0, blokujeSkrecanie: true, wiezy: { ...RODZAJE_PODPOR[i === 0 ? 'przegubowaNieprzesuwna' : 'przegubowaPrzesuwna'].wiezy } })),
    },
    zbrojenie: {
      ...p.zbrojenie, strzemiona: [{ id: 's', odX: 0, doX: b.dlugosc, ramiona: 2, ...b.strzemiona }],
      prety: (['dol', 'gora'] as const).map((polozenie) => ({ id: polozenie, polozenie, warstwa: 1, odX: 0, doX: b.dlugosc, ...b[polozenie] })),
    },
    obciazenia: [
      { ...wspolne, id: 'g', rodzaj: 'liniowe', x1: 0, x2: b.dlugosc, q1: b.g, q2: b.g },
      ...(b.sila && b.silaX !== null ? [{ ...wspolne, id: 'P', rodzaj: 'sila', x: b.silaX, P: b.sila.P } as const] : []),
    ],
  };
}

const wpisy = odczytane.dane.belki.flatMap((b): { wielkosc: Wielkosc; gdzie: string; odchylka: number }[] => {
  const w = analizuj(projekt(b));

  if (!w.ok) throw new Error(`${b.id}: ${w.uwagi[0]?.tresc}`);
  const warunek = (id: string) => w.analiza.sprawdzenia.find((s) => s.id === id);
  const krok = (id: string, symbol: string): number => sladObliczen(w, id).find((k) => k.symbol === symbol)?.wynik ?? Number.NaN;
  const { wyniki } = b;
  const nadPodporami = b.osie.slice(1, -1).map((x) => -(w.analiza.sgn.Mmin[w.analiza.x.indexOf(Math.round(x * 1e6) / 1e6)] ?? Number.NaN));
  const krzyzulec = warunek('krzyzulecTarczy');
  const zakotwiona = krok('zakotwienieNaPodporze', 'F_{Ed}');
  const [najblizsza = Number.NaN] = wyniki.kotwione.toSorted((a, c) => Math.abs(a - zakotwiona) - Math.abs(c - zakotwiona));

  const pary: readonly (readonly [Wielkosc, number, number])[] = [
    ['moment nad podporą', Math.max(0, ...nadPodporami), wyniki.momentNadPodpora], ['wykorzystanie ściągu', warunek('zginanie')?.wytezenie ?? Number.NaN, wyniki.sciag],
    ['ściskanie krzyżulca', krzyzulec?.wartosc ?? Number.NaN, wyniki.krzyzulec], ['wytrzymałość krzyżulca', krzyzulec?.granica ?? Number.NaN, wyniki.granicaKrzyzulca],
    ...(b.osie.length === 2 ? [['wytrzymałość węzła', warunek('docisk')?.granica ?? Number.NaN, wyniki.granicaWezla] as const] : []),
    ['siła do zakotwienia', zakotwiona, najblizsza], ['siatka z normy', krok('siatkaPionowa', 'A_{s,dbmin}'), wyniki.siatka],
    ['siatka ze strzemion', krok('siatkaPionowa', 'A_{s,db}'), wyniki.strzemiona], ['odstęp siatki', krok('siatkaPionowa', 's_{max}'), wyniki.odstep],
  ];

  return pary.map(([wielkosc, silnik, odniesienie]) => ({ wielkosc, gdzie: b.id, odchylka: Number.isFinite(silnik) ? Math.abs(silnik - odniesienie) / Math.max(Math.abs(odniesienie), 1e-3) : Infinity }));
});

console.log(`\nBelka jako tarcza: ${odczytane.dane.belki.length} belek krótszych niż trzy wysokości, siły z elementów Timoszenki, reszta z tekstu normy w Pythonie`);

for (const [nazwa, tolerancja] of Object.entries(TOLERANCJE)) {
  const [najgorszy, ...reszta] = wpisy.filter((q) => q.wielkosc === nazwa).toSorted((p, q) => q.odchylka - p.odchylka);
  const zle = !najgorszy || najgorszy.odchylka > tolerancja;

  if (zle) process.exitCode = 1;
  const poza = [najgorszy, ...reszta].filter((q) => q && q.odchylka > tolerancja).length;
  console.log(`  ${zle ? 'ŹLE ' : 'ok  '} ${nazwa.padEnd(26)} ${reszta.length + 1} porównań, największa różnica ${((najgorszy?.odchylka ?? Number.NaN) * 100).toFixed(5)}% w ${najgorszy?.gdzie}, poza tolerancją ${poza}`);
}
