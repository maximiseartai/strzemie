/** Siły z podstawy słupa dla stopy. Bierze je z reakcji podpory, więc w ramie wchodzą do nich też siły z innych prętów tego węzła. */
import { silyZReakcji, SILY_ZEROWE, type SilyStopy, type Stopa, type ZestawSilStopy } from '@strzemie/silnik';
import { reakcjaWezla, type SlupUkladu, type Uklad } from '@strzemie/uklady';
import { zJednostka } from '../format.ts';
import type { SilyZeSlupa } from '../stan/na-stope.ts';
import { konce, pret } from '@strzemie/edycja/uklad';
import { betonSlupa, przekrojSlupa } from '@strzemie/edycja/slup';
import type { PoliczonySlup } from './wynik.ts';

/** Węzeł pod słupem, gdy stoi w nim podpora. null = słup stoi na innym słupie. */
export function podstawa(u: Uklad, prety: readonly string[]): string | null {
  const wezly = prety.flatMap((id) => konce(u, pret(u, id)));
  const najnizszy = wezly.reduce((a, b) => (b.y < a.y ? b : a));
  return najnizszy.podpora ? najnizszy.id : null;
}

const suma = (lista: readonly { sily: SilyStopy; k: number }[]): SilyStopy => lista.reduce((s, { sily, k }) => ({
  V: s.V + k * sily.V, H: { L: s.H.L + k * sily.H.L, B: s.H.B + k * sily.H.B }, M: { L: s.M.L + k * sily.M.L, B: s.M.B + k * sily.M.B },
}), SILY_ZEROWE);

/** Siły przypadków w podstawie, w kolejności z rachunku ramy. */
const zPrzypadkow = ({ rama }: SlupUkladu, wezel: string): SilyStopy[] => rama.stany.map((s) => silyZReakcji(reakcjaWezla(s, rama.model.numerWezla.get(wezel)!)));

/** Obliczeniowe siły na stopę w każdym zestawie słupa. */
export const silyWPodstawie = (s: SlupUkladu, wezel: string): SilyStopy[] => { const p = zPrzypadkow(s, wezel); return s.mnozniki.map((m) => suma(p.map((sily, i) => ({ sily, k: m[i]! })))); };

/** Przekrój słupa widziany z góry. Wysokość przekroju leży wzdłuż x, chyba że pręt jest obrócony. */
function wRzucie(u: Uklad, idPreta: string): Stopa['slup'] {
  const p = pret(u, idPreta);
  const s = przekrojSlupa(u, p)!;
  if (s.ksztalt === 'kolo') return s;
  return Math.round((p.obrot ?? 0) / 90) % 2 === 0 ? { ksztalt: 'prostokat', L: s.h, B: s.b } : { ksztalt: 'prostokat', L: s.b, B: s.h };
}

export function silyNaStope({ u, e, s }: PoliczonySlup, nazwa: string, wroc: () => void): SilyZeSlupa | null {
  const wezel = podstawa(u, e.prety);
  if (wezel === null) return null;
  const przypadki = zPrzypadkow(s, wezel);
  const { zestawy } = s.dane;
  const wpisane = e.zestawy === 'wpisane';
  // Rachunek ramy dzieli obciążenia zmienne na przęsła, a każdy kawałek pamięta, skąd jest.
  const zrodla = wpisane ? [] : s.rama.model.uklad.przypadki.map((p) => p.dzialanie === 'G');
  const stale = suma(przypadki.flatMap((sily, i) => (zrodla[i] ? [{ sily, k: 1 }] : [])));
  const wszystkie = zestawy.map((z, nr): ZestawSilStopy => {
    const wspolne = { id: z.id, nazwa: z.nazwa, sytuacja: z.sytuacja };
    if (wpisane) return { ...wspolne, sily: { rodzaj: 'obliczeniowe', razem: suma(przypadki.map((sily, i) => ({ sily, k: s.mnozniki[nr]![i]! }))) } };
    const { gammaQ } = e.parametry;
    const zmienne = suma(przypadki.flatMap((sily, i) => (zrodla[i] ? [] : [{ sily, k: s.mnozniki[nr]![i]! / (z.sytuacja === 'wyjatkowa' ? 1 : gammaQ || 1) }])));
    return { ...wspolne, sily: { rodzaj: 'charakterystyczne', stale, zmienne } };
  });
  return { nazwa, slup: wRzucie(u, e.prety[0]!), beton: betonSlupa(u, e.prety[0]!).beton, zestawy: skrajne(wszystkie, wpisane), uwaga: uwagaDrugiegoRzedu(s), wroc };
}

const razem = ({ sily }: ZestawSilStopy): SilyStopy => (sily.rodzaj === 'obliczeniowe' ? sily.razem : suma([{ sily: sily.stale, k: 1 }, { sily: sily.zmienne, k: 1 }]));
/** Z kilkunastu zestawów słupa stopie wystarczą te, które mają którąś siłę największą albo najmniejszą. Wpisane idą wszystkie, bo ktoś je wybrał. */
function skrajne(zestawy: readonly ZestawSilStopy[], wpisane: boolean): ZestawSilStopy[] {
  if (wpisane) return [...zestawy];
  const cele: ((s: SilyStopy) => number)[] = [(s) => s.V, (s) => -s.V, (s) => s.M.L, (s) => -s.M.L, (s) => s.M.B, (s) => -s.M.B];
  const wybrane = new Set(cele.map((f) => zestawy.reduce((a, b) => (f(razem(b)) > f(razem(a)) + 1e-6 ? b : a))));
  const klucz = (z: ZestawSilStopy) => JSON.stringify(razem(z), (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 100) / 100 + 0 : v));
  return [...new Map([...wybrane].map((z) => [klucz(z), z])).values()];
}

/** W słupie przechyłowym drugi rząd dochodzi też do podstawy, a stopa dostaje siły z pierwszego. */
function uwagaDrugiegoRzedu({ dane, wynik }: SlupUkladu): string | null {
  const M2 = (['pion', 'bok'] as const).map((q) => (dane.kierunki[q].stezony ? 0 : Math.max(...wynik.zestawy.map((z) => z.kierunki[q].zImperfekcja[0].M2))));
  const naj = Math.max(...M2);
  return naj > 0.05 && Number.isFinite(naj) ? `Siły są z pierwszego rzędu. Słup nie jest stężony, więc przy podstawie moment może być większy o ${zJednostka(naj, 'moment')}.` : null;
}
