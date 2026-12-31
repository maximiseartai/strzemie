import { OSIE, type Os, type Wektor3 } from './tensor.ts';

export interface Jednomian {
  wspolczynnik: number;
  potegi: Wektor3;
}

export type Wielomian = readonly Jednomian[];

export type WynikZapisu = { ok: true; wielomian: Wielomian } | { ok: false; powod: string };

const klucz = ({ potegi }: Jednomian): string => potegi.join(',');

const stopien = ({ potegi }: Jednomian): number => potegi[0] + potegi[1] + potegi[2];

export function uporzadkowany(jednomiany: Wielomian): Wielomian {
  const razem = new Map<string, Jednomian>();

  for (const j of jednomiany) {
    const jest = razem.get(klucz(j));
    razem.set(klucz(j), jest ? { ...jest, wspolczynnik: jest.wspolczynnik + j.wspolczynnik } : j);
  }

  return [...razem.values()].filter((j) => Math.abs(j.wspolczynnik) > 1e-12).toSorted((a, b) => stopien(b) - stopien(a) || klucz(b).localeCompare(klucz(a)));
}

export const stalaWielomianu = (wspolczynnik: number): Wielomian => (wspolczynnik === 0 ? [] : [{ wspolczynnik, potegi: [0, 0, 0] }]);

export const sumaWielomianow = (...wielomiany: readonly Wielomian[]): Wielomian => uporzadkowany(wielomiany.flat());

export const razyStala = (w: Wielomian, k: number): Wielomian => uporzadkowany(w.map((j) => ({ ...j, wspolczynnik: j.wspolczynnik * k })));

export const iloczynWielomianow = (a: Wielomian, b: Wielomian): Wielomian => uporzadkowany(a.flatMap((x) => b.map((y): Jednomian => ({
  wspolczynnik: x.wspolczynnik * y.wspolczynnik,
  potegi: [x.potegi[0] + y.potegi[0], x.potegi[1] + y.potegi[1], x.potegi[2] + y.potegi[2]],
}))));

export function pochodnaWielomianu(w: Wielomian, os: Os): Wielomian {
  return uporzadkowany(w.flatMap(({ wspolczynnik, potegi }): Jednomian[] => {
    if (potegi[os] === 0) return [];

    const nizsze: [number, number, number] = [...potegi];
    nizsze[os] -= 1;

    return [{ wspolczynnik: wspolczynnik * potegi[os], potegi: nizsze }];
  }));
}

export const wartoscWielomianu = (w: Wielomian, punkt: Wektor3): number =>
  w.reduce((suma, { wspolczynnik, potegi }) => suma + wspolczynnik * OSIE.reduce<number>((iloczyn, os) => iloczyn * punkt[os] ** potegi[os], 1), 0);

export const stopienWielomianu = (w: Wielomian): number => w.reduce((naj, j) => Math.max(naj, stopien(j)), 0);

const NAJWYZSZA_POTEGA = 9;

const GORNE = '⁰¹²³⁴⁵⁶⁷⁸⁹';

const DOLNE = '₁₂₃';

type Znak = { rodzaj: 'liczba'; v: number } | { rodzaj: 'zmienna'; os: Os } | { rodzaj: 'potega'; v: number } | { rodzaj: 'dzialanie'; v: string };

const LICZBA = /^\d+(?:[.,]\d+)?/;

const ZMIENNA = /^x[123₁₂₃]/;

function odczytajZnaki(zapis: string): Znak[] | null {
  const znaki: Znak[] = [];
  let reszta = zapis.toLowerCase().replaceAll(/[\s_]/g, '').replaceAll(/[−–—]/g, '-').replaceAll(/[·×⋅]/g, '*');

  while (reszta) {
    const [liczba] = LICZBA.exec(reszta) ?? [];
    const [zmienna] = ZMIENNA.exec(reszta) ?? [];
    const poczatek = reszta[0]!;
    let dlugosc = 1;

    if (liczba) {
      znaki.push({ rodzaj: 'liczba', v: Number(liczba.replace(',', '.')) });
      dlugosc = liczba.length;
    } else if (zmienna) {
      znaki.push({ rodzaj: 'zmienna', os: OSIE[(DOLNE.indexOf(zmienna[1]!) + 1 || Number(zmienna[1])) - 1]! });
      dlugosc = 2;
    } else if ('xyz'.includes(poczatek)) znaki.push({ rodzaj: 'zmienna', os: OSIE['xyz'.indexOf(poczatek)]! });
    else if (GORNE.includes(poczatek)) znaki.push({ rodzaj: 'potega', v: GORNE.indexOf(poczatek) });
    else if ('+-*/^()'.includes(poczatek)) znaki.push({ rodzaj: 'dzialanie', v: poczatek });
    else return null;

    reszta = reszta.slice(dlugosc);
  }

  return znaki;
}

function rozbior(znaki: readonly Znak[]): WynikZapisu {
  let nr = 0;
  const powody: string[] = [];

  const zglos = (tresc: string): Wielomian => {
    powody.push(tresc);
    nr = znaki.length;

    return [];
  };

  const jest = (v: string): boolean => {
    const z = znaki[nr];

    return z?.rodzaj === 'dzialanie' && z.v === v;
  };

  const zjedz = (v: string): boolean => {
    if (!jest(v)) return false;

    nr++;

    return true;
  };

  const potega = (): number => {
    const z = znaki[nr];

    if (z?.rodzaj === 'potega') {
      nr++;

      return z.v;
    }

    if (!zjedz('^')) return 1;

    const wykladnik = znaki[nr++];

    if (wykladnik?.rodzaj === 'liczba' && Number.isInteger(wykladnik.v)) return wykladnik.v;

    zglos('Potęga ma być liczbą całkowitą, na przykład x1^2.');

    return 1;
  };

  const podstawa = (): Wielomian => {
    const z = znaki[nr++];

    if (z?.rodzaj === 'liczba') return stalaWielomianu(z.v);

    if (z?.rodzaj === 'zmienna') return [{ wspolczynnik: 1, potegi: [Number(z.os === 0), Number(z.os === 1), Number(z.os === 2)] }];

    if (z?.rodzaj === 'dzialanie' && z.v === '(') {
      const srodek = suma();

      return zjedz(')') ? srodek : zglos('Brakuje nawiasu na końcu.');
    }

    return zglos('Po znaku działania brakuje liczby albo zmiennej.');
  };

  const czynnik = (): Wielomian => {
    const w = podstawa();
    const n = potega();

    if (n > NAJWYZSZA_POTEGA) return zglos(`Potęga może mieć najwyżej ${NAJWYZSZA_POTEGA}.`);

    return Array.from({ length: n }).reduce<Wielomian>((iloczyn) => iloczynWielomianow(iloczyn, w), stalaWielomianu(1));
  };

  const skladnik = (): Wielomian => {
    let w = czynnik();

    while (nr < znaki.length && !jest('+') && !jest('-') && !jest(')')) {
      if (zjedz('/')) {
        const dzielnik = czynnik();

        if (dzielnik.length !== 1 || stopienWielomianu(dzielnik) > 0) return zglos('Dzielić można tylko przez liczbę różną od zera.');

        w = razyStala(w, 1 / dzielnik[0]!.wspolczynnik);
      } else {
        if (!zjedz('*') && znaki[nr]?.rodzaj === 'liczba') return zglos('Między zmienną a liczbą wstaw znak działania. Zmienne to x1, x2 i x3.');

        w = iloczynWielomianow(w, czynnik());
      }
    }

    return w;
  };

  const zeZnakiem = (): Wielomian => {
    if (zjedz('-')) return razyStala(zeZnakiem(), -1);

    return zjedz('+') ? zeZnakiem() : skladnik();
  };

  function suma(): Wielomian {
    let w = zeZnakiem();

    while (jest('+') || jest('-')) w = sumaWielomianow(w, zeZnakiem());

    return w;
  }

  const wynik = suma();

  if (nr < znaki.length) zglos('Nawias zamyka się w złym miejscu.');

  const [powod] = powody;

  return powod === undefined ? { ok: true, wielomian: wynik } : { ok: false, powod };
}

export function odczytajWielomian(zapis: string): WynikZapisu {
  if (zapis.trim() === '') return { ok: true, wielomian: [] };

  const znaki = odczytajZnaki(zapis);

  return znaki ? rozbior(znaki) : { ok: false, powod: 'Użyj liczb, x1, x2, x3 i znaków + − · / ^.' };
}
