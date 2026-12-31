/** Ślad obliczeń stopy w kolejności z zajęć. Kroki dopisują te same funkcje, które liczą, a tu są tylko ułożone w rozdziały. */
import { pl, tex, texKrotko as t } from '../sgn/wspolne.ts';
import { wgNormy, type IdNormy } from '../normy.ts';
import type { Krok } from '../wyniki.ts';
import { KIERUNKI_STOPY, type DaneStopy, type RozdzialStopy, type SilyStopy } from './dane.ts';
import { nosnoscGruntu, obrot, podanyOpor, przesuw } from './grunt.ts';
import { krokiGlebokosci, krokiSztywnosci, parametryWarstw, type CzescRachunku } from './kroki-danych.ts';
import { krokiCiezaru, krokiPodstawy } from './obciazenia.ts';
import type { WynikStopy } from './ocena.ts';
import { krokiPrzyjetego } from './grunt-przyjety.ts';
import { krokiOsiadania } from './osiadanie.ts';
import { podlozeStopy } from './podloze.ts';
import { nazwaWarstwy, nosnoscWarstwy } from './slabsza.ts';
import { wyparcieDna } from './wyparcie.ts';
import { czegoNieObejmuje, czegoNieObejmujeNosnosc } from './zakres.ts';
import { czesciPolaczenia } from './polaczenie-kroki.ts';
import { przebicieStopy } from './przebicie.ts';
import { KIERUNKI_PRACY, materialyStopy } from './przekroje.ts';
import { krokiRys } from './rysy-kroki.ts';
import { zakotwienieStopy } from './zakotwienie.ts';
import { scinanieStopy, zginanieStopy } from './zginanie.ts';

const kroki = (nazwa: string, zapisz: (slad: Krok[]) => void): CzescRachunku => {
  const slad: Krok[] = [];
  zapisz(slad);
  return { nazwa, kroki: slad };
};

const NORMA_ROZDZIALU: Readonly<Record<RozdzialStopy['id'], IdNormy>> = {
  dane: 'EC2-1-1:2008', obciazenia: 'EC7-1:2008', naprezenia: 'EC7-1:2008', grunt: 'EC7-1:2008', warstwy: 'EC7-1:2008', osiadanie: 'EC7-1:2008', przesuw: 'EC7-1:2008',
  zginanie: 'EC2-1-1:2008', zakotwienie: 'EC2-1-1:2008', przebicie: 'EC2-1-1:2008', scinanie: 'EC2-1-1:2008', rysy: 'EC2-1-1:2008', polaczenie: 'EC2-1-1:2008',
};

/** Każdy warunek opisany w kombinacji, która dla niego decyduje. Jej nazwa stoi w nazwie części. */
export function krokiStopy(dane: DaneStopy, wynik: WynikStopy): RozdzialStopy[] {
  const { ciezar, kombinacje, grunt: g } = wynik;
  const { grunt } = dane;
  const podloze = podlozeStopy(dane);
  const praca = KIERUNKI_PRACY(dane);

  const rozdzial = (id: RozdzialStopy['id'], tytul: string, czesci: CzescRachunku[], ...wlasne: readonly (string | null)[]): RozdzialStopy => {
    const zdania = [...wlasne, ...uwagiRozdzialu(wynik, id)].filter((zdanie) => zdanie !== null && zdanie !== '');

    return { id, tytul, uwaga: zdania.length > 0 ? zdania.join(' ') : null, czesci: czesci.map((c) => ({ ...c, kroki: wgNormy(NORMA_ROZDZIALU[id], c.kroki) })) };
  };

  const w = (tytul: string, nr: number) => `${tytul}, ${dane.zestawy.length > 1 ? `${dane.zestawy[kombinacje[nr]!.zestaw]!.nazwa}, ` : ''}${kombinacje[nr]!.nazwa}`;

  const dlugotrwale = (tytul: string, nr: number) => [tytul, ...(dane.zestawy.length > 1 ? [dane.zestawy[kombinacje[nr]?.zestaw ?? 0]?.nazwa] : []), 'obciążenia prawie stałe'].join(', ');

  const nosnosci = [g.zOdplywem, g.bezOdplywu].filter((n) => n !== null);

  const obl = kombinacje[wynik.miarodajna]!;
  return [
    rozdzial('dane', 'Dane i materiały', [
      kroki('Materiały', (slad) => materialyStopy(dane, obl.sytuacja, slad)),
      ...parametryWarstw(dane),
      { nazwa: 'Głębokość posadowienia', kroki: krokiGlebokosci(dane) },
      { nazwa: 'Wysokość i sztywność', kroki: krokiSztywnosci(dane, podloze) },
      { nazwa: 'Ciężar stopy i gruntu', kroki: krokiCiezaru(dane, ciezar) },
    ]),
    rozdzial('obciazenia', 'Siły ze słupa', dane.zestawy.flatMap((z) => (z.sily.rodzaj === 'charakterystyczne'
      ? [{ nazwa: `${z.nazwa}, stałe`, kroki: krokiSil(z.sily.stale, 'G') }, { nazwa: `${z.nazwa}, zmienne`, kroki: krokiSil(z.sily.zmienne, 'Q') }]
      : [{ nazwa: `${z.nazwa}, obliczeniowe`, kroki: krokiSil(z.sily.razem, 'Ed') }])).filter((c) => c.kroki.length > 0)),
    rozdzial('naprezenia', 'Mimośród i naprężenia pod stopą', [
      { nazwa: `Wartości charakterystyczne${obl.mnozniki?.Q === 0 ? ', same stałe' : ''}`, kroki: krokiPodstawy(dane, ciezar, obl, 'charakterystyczne', true) },
      { nazwa: w('Wartości obliczeniowe', wynik.miarodajna), kroki: krokiPodstawy(dane, ciezar, obl, 'obliczeniowe', true) },
    ], obl.obliczeniowe.efektywne.odpor ? null : 'Siła wypada poza podstawę. Stopa się przewraca, więc naprężeń nie ma.'),
    rozdzial('grunt', 'Nośność gruntu', podloze === null || grunt.rodzaj === 'opor'
      ? [kroki(w('Podany opór', g.opor!.kombinacja), (slad) => podanyOpor(dane, grunt as Extract<typeof grunt, { rodzaj: 'opor' }>, kombinacje[g.opor!.kombinacja]!, slad))]
      : [
        ...nosnosci.map((n) => kroki(w(n.warunki === 'zOdplywem' ? 'Z odpływem' : 'Bez odpływu', n.kombinacja), (slad) => nosnoscGruntu(dane, podloze, kombinacje[n.kombinacja]!, n.warunki, slad))),
        ...(g.wyparcie ? [kroki('Wyparcie dna wykopu', (slad) => wyparcieDna(dane, podloze, slad))] : []),
      ], czegoNieObejmujeNosnosc(wynik.sprawdzenia)),
    ...(g.warstwy.length > 0 && podloze ? [rozdzial(
      'warstwy', 'Głębsze warstwy, fundament zastępczy',
      g.warstwy.map((n) => kroki(w(nazwaWarstwy(n), n.kombinacja), (slad) => nosnoscWarstwy(dane, podloze, n.warstwa, kombinacje[n.kombinacja]!, n.warunki, slad))),
      czegoNieObejmuje(wynik.sprawdzenia, 'nosnoscWarstwy'),
    )] : []),
    ...(wynik.osiadanie ? [rozdzial('osiadanie', 'Osiadanie', [
      ...(wynik.osiadanie.przyjete.length > 0 ? [{ nazwa: 'Grunt przyjęty z tablic', kroki: krokiPrzyjetego(dane, wynik.osiadanie) }] : []),
      { nazwa: w('Metoda naprężeń', wynik.osiadanie.kombinacja), kroki: krokiOsiadania(dane, wynik.osiadanie) },
    ], czegoNieObejmuje(wynik.sprawdzenia, 'osiadanieStopy'))] : []),
    rozdzial('przesuw', 'Przesuw i obrót', [
      ...(g.przesuw ? [kroki(w('Przesuw', g.przesuw.kombinacja), (slad) => przesuw(dane, kombinacje[g.przesuw!.kombinacja]!, g.przesuw!.warunki, slad))] : []),
      kroki(w('Obrót przez krawędź', g.obrot.kombinacja), (slad) => obrot(dane, kombinacje[g.obrot.kombinacja]!, slad)),
    ].filter((c) => c.kroki.length > 0), g.przesuw ? null : 'Siły poziomej nie ma albo nie podano kąta tarcia pod stopą.'),
    rozdzial('zginanie', 'Zbrojenie na zginanie', praca.flatMap((q) => {
      const r = wynik.zginanie[q];
      return r ? [kroki(w(`Kierunek ${q}`, r.kombinacja), (slad) => zginanieStopy(dane, ciezar, kombinacje[r.kombinacja]!, q, slad)), { nazwa: `Kierunek ${q}, inne sposoby`, kroki: porownanie(r.inaczej, dane.opcje.przekroj) }] : [];
    })),
    rozdzial('zakotwienie', 'Zakotwienie prętów przy krawędzi', praca.flatMap((q) => {
      const r = wynik.zakotwienie[q];
      return r ? [kroki(w(`Kierunek ${q}`, r.kombinacja), (slad) => zakotwienieStopy(dane, ciezar, kombinacje[r.kombinacja]!, q, slad))] : [];
    })),
    rozdzial('przebicie', 'Przebicie', wynik.przebicie ? [kroki(w(wynik.przebicie.podparcie.nazwa, wynik.przebicie.kombinacja), (slad) => przebicieStopy(dane, ciezar, kombinacje[wynik.przebicie!.kombinacja]!, wynik.przebicie!.podparcie, slad))] : [],
      dane.stopa.rodzaj === 'lawa' ? 'Ściana stoi na ławie na całej długości, więc jej nie przebije.' : null),
    rozdzial('scinanie', 'Ścinanie na całej szerokości', wynik.scinanie ? [kroki(w(`Kierunek ${wynik.scinanie.kierunek}`, wynik.scinanie.kombinacja), (slad) => scinanieStopy(dane, ciezar, kombinacje[wynik.scinanie!.kombinacja]!, wynik.scinanie!.kierunek, slad))] : [],
      wynik.scinanie ? null : 'Przekrój w odległości d od słupa wypada już poza stopą.'),
    rozdzial('rysy', 'Rysy od spodu', praca.flatMap((q) => {
      const r = wynik.rysy[q];

      return r ? [{ nazwa: dlugotrwale(`Kierunek ${q}`, r.kombinacja), kroki: krokiRys(dane, r) }] : [];
    })),
    rozdzial('polaczenie', 'Połączenie ze słupem', czesciPolaczenia(dane, wynik.polaczenie, kombinacje, w)),
  ];
}

function krokiSil(s: SilyStopy, indeks: string): Krok[] {
  const krok = (symbol: string, nazwa: string, opis: string, wynik: number, jednostka: string): Krok => ({ symbol: `${symbol}}`, nazwa, opis, wynik, jednostka, wzor: `${symbol}}`, podstawienie: t(wynik), punkt: '' });
  return [
    krok(`V_{${indeks}`, 'Siła pionowa', 'Dodatnia dociska stopę.', s.V, 'kN'),
    ...KIERUNKI_STOPY.flatMap((k) => [
      ...(s.H[k] ? [krok(`H_{${indeks},${k}`, `Siła pozioma, kierunek ${k}`, 'Przesuwa stopę i zgina ją na ramieniu.', s.H[k], 'kN')] : []),
      ...(s.M[k] ? [krok(`M_{${indeks},${k}`, `Moment, kierunek ${k}`, `Dodatni dociska krawędź po dodatniej stronie ${k}.`, s.M[k], 'kNm')] : []),
    ]),
    krok(`T_{${indeks}`, 'Moment skręcający', 'Obraca stopę w poziomie, wokół osi słupa.', s.T ?? 0, 'kNm'),
  ].filter((k) => k.wynik !== 0);
}

function porownanie({ lico, wGlebi, trapezowe }: { lico: number; wGlebi: number; trapezowe: number }, przekroj: 'lico' | 'wGlebi'): Krok[] {
  const prostokatny = przekroj === 'lico' ? lico : wGlebi;
  const krok = (symbol: string, nazwa: string, opis: string, wynik: number, wzor: string): Krok => ({ symbol, nazwa, opis, wynik, jednostka: 'kNm', wzor, podstawienie: tex(wynik, 1), punkt: '' });
  return [
    krok('M_{lico}', 'Moment w licu słupa', 'Przekrój na krawędzi słupa.', lico, String.raw`x = \frac{c}{2}`),
    krok('M_{0,15}', 'Moment 0,15 szerokości za licem', 'Przekrój głębiej w słupie, więc wspornik jest dłuższy i moment większy.', wGlebi, String.raw`x = 0{,}35 \cdot c`),
    krok('M_{tr}', 'Moment na wsporniku trapezowym', `Każdy wspornik zbiera odpór tylko ze swojego trapezu, więc wychodzi mniej prętów. Prostokątny liczy naroża stopy dwa razy i jest bezpieczniejszy, tu o ${pl(trapezowe > 0 ? (100 * prostokatny) / trapezowe - 100 : 0)}%.`, trapezowe, przekroj === 'lico' ? String.raw`x = \frac{c}{2}` : String.raw`x = 0{,}35 \cdot c`),
  ];
}

const ROZDZIAL_POLA: readonly (readonly [pole: RegExp, id: RozdzialStopy['id']])[] = [
  [/^(?:stopa\.(?:glebokosc|naziom|wysokosc)|grunt\.(?:stan|warstwy))/, 'dane'],
  [/^grunt\.tarcie/, 'przesuw'],
  [/^grunt\.M0/, 'osiadanie'],
  [/^grunt/, 'grunt'],
  [/^stopa\.zbrojenie/, 'zginanie'],
  [/^stopa\.slup/, 'polaczenie'],
  [/^sily\.psi2/, 'rysy'],
];

export const rozdzialUwagi = (pole: string): RozdzialStopy['id'] => ROZDZIAL_POLA.find(([wzor]) => wzor.test(pole))?.[1] ?? 'naprezenia';

function uwagiRozdzialu({ uwagi, sprawdzenia }: WynikStopy, id: RozdzialStopy['id']): string[] {
  const powiedziane = id === 'grunt' ? czegoNieObejmujeNosnosc(sprawdzenia) : '';

  return uwagi.flatMap(({ pole, tresc }) => (rozdzialUwagi(pole) === id && !powiedziane.includes(tresc) ? [tresc] : []));
}
