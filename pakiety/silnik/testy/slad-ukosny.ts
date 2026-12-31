import { analizuj, Liczba, nowyProjekt, sladObliczen, zrodlaLiczby, type Obciazenie, type Projekt } from '../src/index.ts';
import type { Krok } from '../src/wyniki.ts';
import { losowe, przegubowe, utwierdzona } from './pomoc.ts';
import { wszystkieZDrogi, type Obraz } from './sprawdz-droge.ts';

const KIERUNKI = { pion: {}, bok: { kat: 90 }, wzdluz: { pochylenie: 90 } } as const;

const sila = (id: string, dzialanie: Obciazenie['dzialanie'], x: number, P: number, kierunek: keyof typeof KIERUNKI): Obciazenie => ({ id, nazwa: id, dzialanie, rodzaj: 'sila', x, P, mimosrod: 0, ...KIERUNKI[kierunek] });

export function belkaUkosna(ziarno: number, dziala: { readonly wBok: boolean; readonly wzdluz: 'sciska' | 'rozciaga' | null; readonly dwieWarstwy?: true }): Projekt {
  const { miedzy, z } = losowe(ziarno * 7919);
  const wzor = nowyProjekt();
  const [b, h, L] = [miedzy(250, 400), miedzy(400, 700), miedzy(4, 8)];
  const liniowe = (id: string, dzialanie: Obciazenie['dzialanie'], q: number, kierunek: 'pion' | 'bok', x1 = 0): Obciazenie => ({ id, nazwa: id, dzialanie, rodzaj: 'liniowe', x1, x2: L, q1: q, q2: q, mimosrod: 0, ...KIERUNKI[kierunek] });
  const wDol = dziala.wzdluz === 'sciska' ? -1 : 1;
  const podpory = przegubowe([0, L]);

  return {
    ...wzor, ciezarWlasny: z([true, false]), przekroj: { ksztalt: 'prostokat', b, h }, belka: { dlugosc: L, podpory: z([podpory, podpory.map(utwierdzona)]) },
    obciazenia: [
      liniowe('g', 'G', miedzy(5, 20), 'pion'), sila('Q', 'B', miedzy(0.3, 0.7) * L, miedzy(20, 80), 'pion'),
      ...(dziala.wBok ? [liniowe('w', 'wiatr', miedzy(2, 8), 'bok', 0.2 * L)] : []),
      ...(dziala.wzdluz ? [sila('N', 'G', L, wDol * miedzy(100, 500), 'wzdluz'), sila('Nq', 'B', L, wDol * miedzy(50, 200), 'wzdluz')] : []),
    ],
    zbrojenie: {
      ...wzor.zbrojenie, prety: [
        ...(['dol', 'gora'] as const).map((polozenie) => ({ id: polozenie, polozenie, warstwa: 1, liczba: z([3, 4, 5]), srednica: z([16, 20, 25]), odX: 0, doX: L })),
        ...(dziala.dwieWarstwy ? [{ id: 'drugaWarstwa', polozenie: 'dol' as const, warstwa: 2, liczba: 2, srednica: 20, odX: 0, doX: L }] : []),
      ],
    },
  };
}

const nazwa = ({ pochodzenie }: Liczba): string => (pochodzenie.rodzaj === 'krok' ? pochodzenie.krok.symbol : 'nazwa' in pochodzenie ? pochodzenie.nazwa : pochodzenie.rodzaj === 'przyjeta' ? pochodzenie.powod : '');

const znaki = ({ symbol, wynik, wzor, opis }: Krok): string => `${symbol}${Math.sign(wynik)}${wzor}${opis.replaceAll(/\d+(?:,\d+)?/gu, '#')}`;

export function sladUkosny(projekt: Projekt): readonly Krok[] {
  const wynik = analizuj(projekt);

  if (!wynik.ok) throw new Error('Tej belki nie da się policzyć.');

  return sladObliczen(wynik, 'zginanie');
}

export function obrazUkosny(projekt: Projekt): Obraz | null {
  const wynik = analizuj(projekt);

  if (!wynik.ok) return null;
  const kroki = sladObliczen(wynik, 'zginanie');
  const liczby = wszystkieZDrogi(kroki.map(Liczba.zKroku));

  const gdzie = (wynik.analiza.sprawdzenia.find((q) => q.id === 'zginanie')?.x ?? 0) / projekt.belka.dlugosc;
  const pole = [...liczby].find(([klucz]) => klucz === 'Pole rozciąganych prętów')?.[1].wartosc ?? 0;
  const grupy = projekt.zbrojenie.prety.map((g) => (g.liczba * Math.PI * g.srednica ** 2) / 4);
  const rozciagane = [grupy.reduce((suma, A) => suma + A, 0), ...grupy].map((A) => Math.abs(A - pole) < 1e-6 * A);

  return { liczby, miejsce: JSON.stringify([rozciagane, gdzie.toFixed(4), [...liczby.values()].flatMap((l) => (/^Przekrój (?:w przęśle|na wsporniku)/u.test(nazwa(l)) ? [((l.wartosc / projekt.belka.dlugosc) * 1e4).toFixed(0)] : [])), kroki.map(znaki), [...liczby.values()].map(nazwa).toSorted(), kroki.map((k) => (zrodlaLiczby(Liczba.zKroku(k)) ?? []).length)]) };
}
