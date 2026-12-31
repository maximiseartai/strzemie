/** Co konstrukcja robi pod obciążeniem. Liczy się przy każdej zmianie rysunku, więc wynik zależy tylko od dokumentu i jest zapamiętany razem z nim. */
import {
  policzUklad, skrajne, stanTeraz, type Policzony, type Stan, type Uklad, type UkladZmienny,
} from '@strzemie/uklady';
import { wartoscObciazenia } from '@strzemie/edycja/uklad';
import { maPodpory, wymiar } from '@strzemie/edycja/podpory';

export interface Najwieksza {
  wartosc: number;
  /** Id pręta. */
  pret: string;
}
export type Wielkosc = 'M' | 'V' | 'N';

export type WynikRamy =
  | { stan: 'pusto' | 'bezPodpor' }
  | { stan: 'nieStoi'; mechanizm: UkladZmienny }
  | { stan: 'blad'; tresc: string }
  | { stan: 'bezObciazen' | 'gotowe'; policzony: Policzony; teraz: Stan; naj: Record<Wielkosc, Najwieksza>; /** Największe przesunięcie, mm. */ ruch: number };
export type Obliczona = Extract<WynikRamy, { policzony: Policzony }>;
export const jestObliczona = (w: WynikRamy): w is Obliczona => 'policzony' in w;

const pamiec = new WeakMap<Uklad, WynikRamy>();
export function wynikRamy(u: Uklad): WynikRamy {
  let w = pamiec.get(u);
  if (!w) pamiec.set(u, (w = policz(u)));
  return w;
}

function policz(u: Uklad): WynikRamy {
  if (u.prety.length === 0) return { stan: 'pusto' };
  if (!maPodpory(u)) return { stan: 'bezPodpor' };
  const wynik = policzUklad(u);
  if (!wynik.ok) return wynik.mechanizm ? { stan: 'nieStoi', mechanizm: wynik.mechanizm } : { stan: 'blad', tresc: wynik.uwagi.map((q) => q.tresc).join(' ') };
  const teraz = stanTeraz(wynik);
  const najwieksza = (wielkosci: readonly ('M' | 'Mbok' | 'V' | 'Vbok' | 'N')[]): Najwieksza => u.prety.reduce<Najwieksza>((naj, p, nr) => {
    for (const w of wielkosci) {
      const { min, max } = skrajne(wynik, teraz, nr, w);
      // Siła podłużna zachowuje znak, bo ściskanie i rozciąganie to co innego.
      const v = Math.abs(min.wartosc) > Math.abs(max.wartosc) ? min.wartosc : max.wartosc;
      if (Math.abs(v) > Math.abs(naj.wartosc) * (1 + 1e-9)) naj = { wartosc: w === 'N' ? v : Math.abs(v), pret: p.id };
    }
    return naj;
  }, { wartosc: 0, pret: u.prety[0]!.id });
  let ruch = 0;
  u.prety.forEach((_, nr) => { for (const w of ['w', 'wbok', 'u'] as const) { const { min, max } = skrajne(wynik, teraz, nr, w); ruch = Math.max(ruch, -min.wartosc, max.wartosc); } });
  const obciazona = u.przypadki.some((p) => p.ciezarWlasny) || u.obciazenia.some((o) => wartoscObciazenia(o) !== 0 || o.rodzaj === 'osiadanie' || o.rodzaj === 'temperatura' || o.rodzaj === 'pojazd');
  return { stan: obciazona ? 'gotowe' : 'bezObciazen', policzony: wynik, teraz, naj: { M: najwieksza(['M', 'Mbok']), V: najwieksza(['V', 'Vbok']), N: najwieksza(['N']) }, ruch: 1000 * ruch };
}

/** Największe ugięcie na obrazie jest taką częścią konstrukcji. */
const NA_OBRAZIE = 0.035;
/** Powiększenie z szeregu 1, 2, 5, 10 i tak dalej. */
export function powiekszenie(u: Uklad, w: WynikRamy): number {
  if (!jestObliczona(w) || w.ruch < 1e-6) return 1;
  const chce = (NA_OBRAZIE * wymiar(u) * 1000) / w.ruch;
  const rzad = 10 ** Math.floor(Math.log10(Math.max(chce, 1)));
  return Math.min(Math.max(1, ...[1, 2, 5].map((k) => k * rzad).filter((k) => k <= chce)), 100_000);
}
/** Wychylenie konstrukcji, która się nie trzyma. */
export const WYCHYLENIE = 0.045;
