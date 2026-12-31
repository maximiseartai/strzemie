/** Pierwsze rozdziały każdego zadania: ile brakuje równań, równowaga całości i równowaga każdego węzła. */
import { Z_MECHANIKI, type Krok, type RozdzialSlupa } from '@strzemie/silnik';
import type { Policzony } from '../wyniki.ts';
import { czysty, razem, zapisz, type Wyraz } from './zapis.ts';
import { dzialaniaNaWezel, miejsceWezla, momentWzgledem, reakcjeUkladu, wypadkoweObciazen, type Dzialanie, type Rachunek, type Trojka } from './sily.ts';

/** Kroki dotyczące jednej rzeczy, którą ekran podświetla. */
export interface Czesc {
  nazwa: string;
  wezly: string[];
  prety: string[];
  /** Siły do narysowania na wyciętej części. */
  sily: Dzialanie[];
  kroki: Krok[];
}

export interface Rozdzial {
  /** Później dojdą `metodaSil` i `metodaPrzemieszczen`. */
  id: 'wyznaczalnosc' | 'calosc' | 'wezly' | 'metodaWezlow' | 'ritter' | 'silaKrytyczna' | 'drugiRzad' | 'przechyl' | 'dlugoscWyboczeniowa' | `slup-${RozdzialSlupa['id']}`;
  tytul: string;
  /** Dlaczego rozdział jest pusty albo niepełny. null = nic nie brakuje. */
  uwaga: string | null;
  czesci: Czesc[];
}

const suma = (n: number, forma1: string, forma2: string, forma5: string): string =>
  `${n} ${n === 1 ? forma1 : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? forma2 : forma5}`;

/** Czy każdy pręt przenosi tylko siłę podłużną. */
export const jestKratownica = ({ model: { prety } }: Policzony): boolean => prety.every((p) => [4, 5, 10, 11].every((k) => p.konce[k] === 0 || !(k % 2 ? p.dziala.pion : p.dziala.bok)));

export function rozdzialWyznaczalnosci(wynik: Policzony): Rozdzial {
  const { model: policzony, modelWPlaszczyznie: model = policzony, wyznaczalnosc: { sily, reakcje, rownania, stopien } } = wynik;
  const p = model.prety.length;
  const w = new Set([...model.prety.flatMap((q) => [q.od, q.do]), ...model.laczniki.flatMap((l) => [l.a, l.b])]).size;
  const laczniki = model.laczniki.reduce((s, l) => s + l.sztywnosci.filter((k, i) => k > 0 && model.ruchy[i]).length, 0);
  const ruchy = model.ruchy.filter(Boolean).length;
  const kratownica = jestKratownica(wynik) && sily - laczniki === p;
  const naWezel = kratownica ? model.ruchy.slice(0, 3).filter(Boolean).length : ruchy;
  // Rama płaska ma w pręcie trzy siły, przestrzenna sześć, a pręt rusztu dwie na zginanie i jedną na skręcanie.
  const naPret = kratownica ? 1 : ruchy;
  const przeguby = naPret * p - (sily - laczniki) + (rownania - naWezel * w);
  const zPrzegubami = przeguby > 0;
  const wzor = `n = ${naPret === 1 ? '' : naPret}p + r ${laczniki > 0 ? '+ l ' : ''}- ${naWezel}w${zPrzegubami ? ' - s' : ''}`;
  const podstawienie = `${naPret === 1 ? '' : String.raw`${naPret} \cdot `}${p} + ${reakcje} ${laczniki > 0 ? `+ ${laczniki} ` : ''}- ${naWezel} \\cdot ${w}${zPrzegubami ? ` - ${przeguby}` : ''}`;
  const krok: Krok = {
    symbol: 'n', ...Z_MECHANIKI, jednostka: '', wynik: stopien, wzor, podstawienie,
    nazwa: stopien === 0 ? 'Statycznie wyznaczalny' : `Statycznie niewyznaczalny, ${suma(stopien, 'raz', 'razy', 'razy')}`,
    opis: `Stopień statycznej niewyznaczalności: niewiadome minus równania równowagi. ${suma(p, 'pręt', 'pręty', 'prętów')} p, ${suma(reakcje, 'reakcja', 'reakcje', 'reakcji')} r, ${suma(w, 'węzeł', 'węzły', 'węzłów')} w.${
      laczniki > 0 ? ` Łączniki przekazują ${suma(laczniki, 'siłę', 'siły', 'sił')} l.` : ''}${zPrzegubami ? ' Przeguby s: ten, w którym schodzi się k prętów, liczy się k − 1 razy.' : ''} ${
      stopien === 0 ? 'Zero znaczy, że wszystkie siły wynikają z samej równowagi.' : 'Tylu sił nie da się znaleźć z samej równowagi, więc program liczy też odkształcenia prętów.'}`,
  };
  return { id: 'wyznaczalnosc', tytul: 'Statyczna wyznaczalność', uwaga: null, czesci: [{ nazwa: 'Cały układ', wezly: [], prety: [], sily: [], kroki: [krok] }] };
}

const OSIE = ['X', 'Y', 'Z'] as const;
const KIERUNKI = ['poziomo', 'pionowo', 'w bok'] as const;

/** Równania, które muszą dać zero: sumy sił i sumy momentów w tych kierunkach, które układ ma. */
export function rownania(ruchy: readonly boolean[], sily: readonly Dzialanie[], punkt: Trojka, nazwaPunktu: string): Krok[] {
  const krok = (symbol: string, nazwa: string, opis: string, jednostka: string, wyrazy: Wyraz[]): Krok => {
    // Najmniejsze siły to zaokrąglenia, a w równaniu tylko by przeszkadzały.
    const skala = wyrazy.reduce((s, q) => Math.max(s, Math.abs(razem(q))), 0);
    const istotne = wyrazy.filter((q) => Math.abs(razem(q)) > 1e-7 * skala && Math.abs(razem(q)) > 1e-6);
    return { symbol, nazwa, opis, jednostka, ...Z_MECHANIKI, wzor: `${symbol} = 0`, podstawienie: zapisz(istotne), wynik: czysty(istotne.reduce((s, q) => s + razem(q), 0), istotne) };
  };
  const plaski = !ruchy[2] && !ruchy[3] && !ruchy[4];
  return [
    ...OSIE.flatMap((os, k) => (ruchy[k] ? [krok(String.raw`\sum ${os}`, `Suma sił ${KIERUNKI[k]}`, `Siły dodatnie w stronę osi ${os.toLowerCase()}. Muszą się znosić, inaczej ta część by odjechała.`, 'kN',
      sily.map((s) => ({ symbol: null, wartosc: s.sila[k]!, mnoznik: null })))] : [])),
    ...OSIE.flatMap((os, k) => (ruchy[3 + k] ? [krok(plaski ? String.raw`\sum M_{${nazwaPunktu}}` : String.raw`\sum M_{${os.toLowerCase()}}`, plaski ? 'Suma momentów' : `Suma momentów wokół osi ${os.toLowerCase()}`,
      // W płaszczyźnie rysunku moment dodatni kręci zgodnie z zegarem, jak w całym programie.
      `Momenty wszystkich sił względem jednego punktu muszą się znosić, inaczej ta część by się obróciła.${plaski ? ' Dodatnie zgodnie z ruchem wskazówek zegara.' : ''}`, 'kNm',
      sily.map((s) => ({ symbol: null, wartosc: (plaski ? -1 : 1) * momentWzgledem(s, punkt)[k]!, mnoznik: null })))] : [])),
  ];
}

export function rozdzialCalosci(r: Rachunek): Rozdzial {
  const { model } = r.wynik;
  const reakcje = reakcjeUkladu(r);
  const sily = [...reakcje, ...wypadkoweObciazen(r)];
  const pierwsza = model.wezly.findIndex((w) => w.podpora);
  const punkt = miejsceWezla(model, Math.max(0, pierwsza));
  return {
    id: 'calosc', tytul: 'Równowaga całości', uwaga: null,
    czesci: [{ nazwa: 'Cały układ', wezly: reakcje.map((q) => q.id), prety: [], sily, kroki: rownania(model.ruchy, sily, punkt, model.wezly[Math.max(0, pierwsza)]!.id) }],
  };
}

export function rozdzialWezlow(r: Rachunek): Rozdzial {
  const { model } = r.wynik;
  const zajete = new Set([...model.prety.flatMap((p) => [p.od, p.do]), ...model.laczniki.flatMap((l) => [l.a, l.b])]);
  return {
    id: 'wezly', tytul: 'Równowaga węzłów', uwaga: null,
    czesci: model.wezly.flatMap((w, i): Czesc[] => {
      if (!zajete.has(i)) return [];
      const sily = dzialaniaNaWezel(r, i);
      return [{ nazwa: `Węzeł ${w.id}`, wezly: [w.id], prety: sily.filter((s) => s.co === 'pret').map((s) => s.id), sily, kroki: rownania(model.ruchy, sily, miejsceWezla(model, i), w.id) }];
    }),
  };
}
