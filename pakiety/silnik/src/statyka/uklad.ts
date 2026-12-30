/**
 * Układ statyczny: belka podzielona w podporach na odcinki, każdy koniec odcinka to węzeł.
 * Osobny podział dla zginania (wszystkie podpory) i dla skręcania (tylko podpory, które je blokują).
 */
import { zaokraglijX, type Model } from '../model.ts';
import { podporaWBok, podporyWzdluz } from '../przekroj/kierunek.ts';
import type { Podpora } from '../schemat.ts';
import type { Tablica } from '../wyniki.ts';

/** Powód, dla którego belki nie da się policzyć. `opis` jest gotowy do pokazania użytkownikowi. */
export type BladStatyki =
  | { rodzaj: 'mechanizm'; opis: string }
  | { rodzaj: 'brakPodporySkretnej'; idObciazen: string[]; opis: string }
  | { rodzaj: 'podporyWTymSamymMiejscu'; idPodpor: [string, string]; opis: string }
  | { rodzaj: 'podporaPozaBelka'; idPodpory: string; opis: string };

export type WynikStatyki<T> = { ok: true; wartosc: T } | { ok: false; blad: BladStatyki };

export type RodzajWezla = 'swobodny' | 'przegub' | 'utwierdzenie';

export interface Wezel {
  rodzaj: RodzajWezla;
  /** Indeks w `projekt.belka.podpory`, null dla swobodnego końca. */
  podpora: number | null;
  /** Stacja tuż po lewej stronie węzła, -1 na lewym końcu belki. */
  lewa: number;
  /** Stacja tuż po prawej stronie węzła, liczba stacji na prawym końcu belki. */
  prawa: number;
}

/** Część belki między sąsiednimi węzłami `k` i `k + 1`, gdzie `k` to indeks odcinka. Zakres stacji jest domknięty. */
export interface Odcinek {
  od: number;
  do: number;
  dlugosc: number;
  /** Wspornik ma jeden koniec swobodny, przęsło żadnego. */
  rodzaj: 'przeslo' | 'wspornikLewy' | 'wspornikPrawy';
}

export interface Podzial {
  wezly: Wezel[];
  odcinki: Odcinek[];
  /**
   * Skok siły o indeksie `j` leży między stacjami `j - 1` i `j`.
   * Wartość nieujemna to numer odcinka, ujemna `~k` to węzeł `k`.
   */
  miejsceSkoku: Int16Array;
}

/** Pierwsza stacja o położeniu nie mniejszym niż `x`. */
export function pierwszaStacja(stacje: Tablica, x: number): number {
  let lewy = 0;
  let prawy = stacje.length;
  while (lewy < prawy) {
    const s = (lewy + prawy) >> 1;
    if (stacje[s]! < x) lewy = s + 1;
    else prawy = s;
  }
  return lewy;
}

/** Ostatnia stacja o położeniu nie większym niż `x`. */
export function ostatniaStacja(stacje: Tablica, x: number): number {
  let i = pierwszaStacja(stacje, x);
  while (i < stacje.length && stacje[i] === x) i++;
  return i - 1;
}

/** Skok w miejscu charakterystycznym siatki: na lewym końcu przed pierwszą stacją, na prawym za ostatnią. */
export function skokWMiejscu(stacje: Tablica, x: number): number {
  if (x === stacje[0]) return 0;
  const i = ostatniaStacja(stacje, x);
  return i === stacje.length - 1 ? stacje.length : i;
}

/** Dzieli belkę w podanych podporach. Podpory muszą leżeć na belce, każda w innym miejscu. */
export function podziel(
  model: Model,
  podpory: readonly { indeks: number; rodzaj: Exclude<RodzajWezla, 'swobodny'> }[],
): Podzial {
  const { x, projekt } = model;
  const n = x.length;
  const wezly: Wezel[] = podpory
    .map(({ indeks, rodzaj }) => {
      const prawa = skokWMiejscu(x, zaokraglijX(projekt.belka.podpory[indeks]!.x));
      return { rodzaj, podpora: indeks, lewa: prawa - 1, prawa };
    })
    .sort((a, b) => a.prawa - b.prawa);
  if (wezly[0]?.prawa !== 0) wezly.unshift({ rodzaj: 'swobodny', podpora: null, lewa: -1, prawa: 0 });
  if (wezly[wezly.length - 1]!.prawa !== n) wezly.push({ rodzaj: 'swobodny', podpora: null, lewa: n - 1, prawa: n });

  const miejsceSkoku = new Int16Array(n + 1);
  const odcinki = wezly.slice(1).map((prawy, k): Odcinek => {
    const lewy = wezly[k]!;
    miejsceSkoku.fill(k, lewy.prawa + 1, prawy.prawa);
    return {
      od: lewy.prawa,
      do: prawy.lewa,
      dlugosc: x[prawy.lewa]! - x[lewy.prawa]!,
      rodzaj: lewy.rodzaj === 'swobodny' ? 'wspornikLewy' : prawy.rodzaj === 'swobodny' ? 'wspornikPrawy' : 'przeslo',
    };
  });
  wezly.forEach((w, k) => { miejsceSkoku[w.prawa] = ~k; });
  return { wezly, odcinki, miejsceSkoku };
}

/** Sprawdza podpory i dzieli belkę do zginania. */
export function podzialZginania(model: Model): WynikStatyki<Podzial> {
  const { podpory, dlugosc } = model.projekt.belka;
  const L = zaokraglijX(dlugosc);
  const kolejne = podpory.map((p) => ({ ...p, x: zaokraglijX(p.x) })).sort((a, b) => a.x - b.x);
  for (const [i, p] of kolejne.entries()) {
    if (p.x > L) {
      return blad({ rodzaj: 'podporaPozaBelka', idPodpory: p.id, opis: `Podpora ${p.id} stoi poza belką. Przesuń ją na odcinek od 0 do ${liczba(L)} m albo wydłuż belkę.` });
    }
    const nastepna = kolejne[i + 1];
    if (nastepna?.x === p.x) {
      return blad({ rodzaj: 'podporyWTymSamymMiejscu', idPodpor: [p.id, nastepna.id], opis: `Podpory ${p.id} i ${nastepna.id} stoją w tym samym miejscu (${liczba(p.x)} m). Rozsuń je albo usuń jedną z nich.` });
    }
  }
  if (podpory.length < 2 && podpory[0]?.rodzaj !== 'utwierdzenie') {
    return blad({ rodzaj: 'mechanizm', opis: 'Belka na jednej podporze przegubowej obróci się pod obciążeniem. Dodaj drugą podporę albo zmień tę na utwierdzenie.' });
  }
  return { ok: true, wartosc: podziel(model, podpory.map((p, indeks) => ({ indeks, rodzaj: rodzajPodpory(p) }))) };
}

/** Podział do zginania w bok: bez podpór, które belki w bok nie trzymają. Miejsca podpór sprawdził już `podzialZginania`. */
export function podzialZginaniaWBok(model: Model): WynikStatyki<Podzial> {
  const podpory = model.projekt.belka.podpory.flatMap((p, indeks) => {
    const jak = podporaWBok(p);
    return jak === 'wolna' ? [] : [{ indeks, rodzaj: jak === 'utwierdzenie' ? ('utwierdzenie' as const) : ('przegub' as const) }];
  });
  if (podpory.length < 2 && podpory[0]?.rodzaj !== 'utwierdzenie') {
    return blad({ rodzaj: 'mechanizm', opis: 'Belka przesunie się w bok, bo za mało podpór ją tam trzyma. Zaznacz przy drugiej podporze, że trzyma belkę w bok, albo zaznacz, że trzyma ją strop.' });
  }
  return { ok: true, wartosc: podziel(model, podpory) };
}

/** Podział dla siły podłużnej: podpory, które trzymają belkę wzdłuż. Siła rozkłada się między nie jak siła poprzeczna w belce swobodnej. */
export function podzialWzdluz(model: Model): WynikStatyki<Podzial> {
  const trzymajace = podporyWzdluz(model.projekt);
  if (trzymajace.length === 0) {
    return blad({ rodzaj: 'mechanizm', opis: 'Belka przesunie się wzdłuż, bo żadna podpora jej tam nie trzyma. Zaznacz przy jednej z podpór, że trzyma belkę wzdłuż.' });
  }
  return { ok: true, wartosc: podziel(model, trzymajace.map((indeks) => ({ indeks, rodzaj: 'przegub' as const }))) };
}

/** Podział do skręcania. null, gdy żadna podpora nie blokuje obrotu wokół osi belki. */
export function podzialSkrecania(model: Model): Podzial | null {
  const blokujace = model.projekt.belka.podpory.flatMap((p, indeks) =>
    p.blokujeSkrecanie ? [{ indeks, rodzaj: 'przegub' as const }] : []);
  return blokujace.length > 0 ? podziel(model, blokujace) : null;
}

export const blad = (b: BladStatyki): { ok: false; blad: BladStatyki } => ({ ok: false, blad: b });

const rodzajPodpory = (p: Podpora) => (p.rodzaj === 'utwierdzenie' ? 'utwierdzenie' : 'przegub');

const liczba = (v: number): string => String(Math.round(v * 1000) / 1000).replace('.', ',');
