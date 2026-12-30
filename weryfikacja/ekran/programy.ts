/** Biblioteki innych autorów: 165 belek z `porownaj.ts`, zebranych w tematy o wspólnej tolerancji. */
import { readFileSync } from 'node:fs';
import { analizuj } from '@strzemie/silnik';
import type { DaneSprawdzenia, Zrodlo } from '../../aplikacja/web/src/sprawdzenie/typy.ts';
import { porownaj, TOLERANCJE, wczytaj, type Wpis } from '../porownaj.ts';
import { temat } from './temat.ts';

type Wielkosc = keyof typeof TOLERANCJE;

/** Położenie prętów nie wchodzi do żadnego tematu: to sprawdzenie, że obie strony liczą tę samą belkę, a nie wynik. */
const TEMATY: readonly { nazwa: string; jednostka: string; biblioteki: string[]; wielkosci: Partial<Record<Wielkosc, string>> }[] = [
  { nazwa: 'Siły w belce', jednostka: '', biblioteki: ['PyNiteFEA', 'anastruct'], wielkosci: { M: 'Moment zginający, kNm', V: 'Siła poprzeczna, kN', T: 'Moment skręcający, kNm' } },
  {
    nazwa: 'Reakcje podpór', jednostka: '', biblioteki: ['PyNiteFEA'],
    wielkosci: {
      'reakcje R': 'Reakcja, kN', 'reakcje M': 'Moment utwierdzenia, kNm', 'reakcje T': 'Reakcja skrętna, kNm',
      'obwiednia reakcji R': 'Największa i najmniejsza reakcja, kN', 'obwiednia reakcji M': 'Największy moment utwierdzenia, kNm',
    },
  },
  { nazwa: 'Ugięcie bez rys', jednostka: 'mm', biblioteki: ['PyNiteFEA'], wielkosci: { 'ugięcie bez rys': 'Ugięcie' } },
  { nazwa: 'Ugięcie z rysami', jednostka: 'mm', biblioteki: ['structuralcodes'], wielkosci: { 'ugięcie z rysami': 'Ugięcie' } },
  { nazwa: 'Nośność na zginanie', jednostka: 'kNm', biblioteki: ['structuralcodes', 'concreteproperties'], wielkosci: { MRd: 'Nośność na zginanie' } },
  {
    nazwa: 'Nośność na ścinanie', jednostka: 'kN', biblioteki: ['structuralcodes', 'blue-prints'],
    wielkosci: { VRdc: 'Beton bez strzemion', VRds: 'Strzemiona', VRdmax: 'Beton ściskany ukośnie', VRd: 'Nośność na ścinanie' },
  },
  { nazwa: 'Nośność na skręcanie', jednostka: 'kNm', biblioteki: ['blue-prints'], wielkosci: { TRdc: 'Beton przed zarysowaniem', TRdmax: 'Beton ściskany ukośnie', TRd: 'Nośność na skręcanie' } },
  { nazwa: 'Kąt ściskanych pasm', jednostka: '', biblioteki: ['structuralcodes'], wielkosci: { cotTheta: 'cot θ' } },
  { nazwa: 'Naprężenie w prętach', jednostka: 'MPa', biblioteki: ['structuralcodes', 'concreteproperties'], wielkosci: { 'σ stali': 'Naprężenie w pręcie' } },
  { nazwa: 'Naprężenie w betonie', jednostka: 'MPa', biblioteki: ['structuralcodes', 'concreteproperties'], wielkosci: { 'σ betonu': 'Naprężenie na krawędzi' } },
  { nazwa: 'Szerokość rysy', jednostka: 'mm', biblioteki: ['structuralcodes', 'blue-prints'], wielkosci: { wk: 'Szerokość rysy' } },
];

/** Generator nazwał belki skrótem schematu i numerem. */
const SCHEMATY: Record<string, string> = {
  wolnopodparta: 'Swobodnie podparta', wspornik: 'Wspornik', ciagla2: 'Dwa przęsła', ciagla3: 'Trzy przęsła', przewieszona: 'Ze wspornikiem',
  utwierdzona: 'Utwierdzona', 'utwierdzona-przegub': 'Utwierdzona z przegubem',
};

function nazwaBelki(opis: string): string {
  const [schemat = '', nr] = opis.split(' ');
  const nazwa = SCHEMATY[schemat];
  return nazwa ? `${nazwa}, nr ${nr}` : `${opis[0]!.toUpperCase()}${opis.slice(1)}`;
}

/** Tyle najgorszych belek widać w każdym temacie. */
const NAJGORSZYCH = 5;

const najblizsza = (w: Wpis): number => Math.min(Math.max(w.silnik, w.od), w.do);

export function zbierzProgramy(): { programy: Zrodlo; projekty: DaneSprawdzenia['projekty'] } {
  const { belki, odniesienie } = wczytaj();
  const raport = porownaj(analizuj, belki, odniesienie);
  if (raport.bledy.length > 0) throw new Error(raport.bledy.join('\n'));
  const wersje = JSON.parse(readFileSync(new URL('../odniesienie/zgodnosc.json', import.meta.url), 'utf8')).biblioteki as Record<string, string>;
  const projekty: DaneSprawdzenia['projekty'] = {};

  const tematy = TEMATY.map(({ nazwa, jednostka, biblioteki, wielkosci }) => {
    const wpisy = raport.wpisy.filter((w) => w.wielkosc in wielkosci);
    const pomiary = wpisy.map((w) => {
      const [wielkosc, j = jednostka] = wielkosci[w.wielkosc]!.split(', ');
      const x = /x=([\d.]+)/.exec(w.miejsce)?.[1];
      const zrodlo = najblizsza(w);
      return {
        tolerancja: TOLERANCJE[w.wielkosc][0],
        porownanie: {
          opis: nazwaBelki(belki.find((b) => b.id === w.belka)!.opis), wielkosc: x ? `${wielkosc!}, x = ${x.replace('.', ',')} m` : wielkosc!, jednostka: j,
          // Znak różnicy, a wielkość taka, jaką ocenia porównanie: względem największej wartości w belce.
          zrodlo, program: w.silnik, roznica: Math.sign(w.silnik - zrodlo) * w.odchylka, projekt: w.belka,
        },
      };
    });
    // Najgorsze miejsca leżą zwykle obok siebie w jednej belce, więc do pokazania bierzemy po jednym z każdej.
    const zKazdej = new Map<string, (typeof pomiary)[number]>();
    for (const p of [...pomiary].sort((a, b) => Math.abs(b.porownanie.roznica) - Math.abs(a.porownanie.roznica))) if (!zKazdej.has(p.porownanie.projekt)) zKazdej.set(p.porownanie.projekt, p);
    const { porownania } = temat(nazwa, [...zKazdej.values()], NAJGORSZYCH);
    for (const { projekt } of porownania) {
      const { opis, projekt: dokument } = belki.find((b) => b.id === projekt)!;
      projekty[projekt!] = { ...dokument, nazwa: nazwaBelki(opis) };
    }
    return { ...temat(nazwa, pomiary, 0), porownania, biblioteki: biblioteki.map((b) => `${b} ${wersje[b]}`) };
  });
  return {
    projekty,
    programy: {
      liczba: belki.length, tematy, zrodla: [],
      pominiete: [...raport.pominiete].map(([powod, liczba]) => ({ powod, liczba })).sort((a, b) => b.liczba - a.liczba),
    },
  };
}
