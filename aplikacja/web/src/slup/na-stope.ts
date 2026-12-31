/** Siły z podstawy słupa dla stopy. Bierze je z reakcji podpory, więc w ramie wchodzą do nich też siły z innych prętów tego węzła. */
import { silyZReakcji, SILY_ZEROWE, type SilyStopy, type Stopa, type ZestawSilStopy } from '@strzemie/silnik';
import { ramaWKombinacjach, reakcjaWezla, silyNaStope as silyStopy, type SlupUkladu, type Uklad } from '@strzemie/uklady';
import { zJednostka } from '../format.ts';
import type { SilyZeSlupa } from '../stan/na-stope.ts';
import { konce, pret } from '../uklad/model.ts';
import { betonSlupa, przekrojSlupa } from './model.ts';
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
  const wpisane = () => s.dane.zestawy.map(({ id, nazwa: zestaw, sytuacja }, nr): ZestawSilStopy => ({ id, nazwa: zestaw, sytuacja, sily: { rodzaj: 'obliczeniowe', razem: suma(przypadki.map((sily, i) => ({ sily, k: s.mnozniki[nr]![i]! }))) } }));
  return { nazwa, slup: wRzucie(u, e.prety[0]!), beton: betonSlupa(u, e.prety[0]!).beton, zestawy: e.zestawy === 'wpisane' ? wpisane() : zRamy(u, e, s, wezel), uwaga: uwagaDrugiegoRzedu(s), wroc };
}

/** Te same układy, które stoją w zestawieniu sił ramy, razem z przechyłem, jeżeli słup go ma. */
function zRamy(u: PoliczonySlup['u'], { parametry }: PoliczonySlup['e'], { przechyl }: SlupUkladu, wezel: string): ZestawSilStopy[] {
  const r = ramaWKombinacjach(u, parametry, przechyl?.sposob ?? null);
  return r.ok ? silyStopy(r, wezel).map(({ id, nazwa, sytuacja, sily }) => ({ id, nazwa, sytuacja, sily })) : [];
}

/** W słupie przechyłowym drugi rząd dochodzi też do podstawy, a stopa dostaje siły z pierwszego. */
function uwagaDrugiegoRzedu({ dane, wynik }: SlupUkladu): string | null {
  const M2 = (['pion', 'bok'] as const).map((q) => (dane.kierunki[q].stezony ? 0 : Math.max(...wynik.zestawy.map((z) => z.kierunki[q].zImperfekcja[0].M2))));
  const naj = Math.max(...M2);
  return naj > 0.05 && Number.isFinite(naj) ? `Siły są z pierwszego rzędu. Słup nie jest stężony, więc przy podstawie moment może być większy o ${zJednostka(naj, 'moment')}.` : null;
}
