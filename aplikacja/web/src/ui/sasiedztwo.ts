import { element, wymagane } from '@strzemie/silnik/krotki';

export interface Obszar {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export type Odcinki = Float64Array;

export const LICZB_NA_ODCINEK = 4;

export interface Sasiedztwo {
  obok: (pole: Obszar, zrob: (odcinek: number) => boolean) => boolean;
}

const NAJMNIEJ_OCZEK = 4;

const NAJWIECEJ_OCZEK = 96;

const NIKOGO: Sasiedztwo = { obok: () => false };

export function sasiedztwo(odcinki: Odcinki): Sasiedztwo {
  const ile = odcinki.length / LICZB_NA_ODCINEK;

  if (ile === 0) return NIKOGO;
  let [lewy, prawy, gorny, dolny] = [Infinity, -Infinity, Infinity, -Infinity];

  for (let i = 0; i < odcinki.length; i += 2) {
    lewy = Math.min(lewy, element(odcinki, i));
    prawy = Math.max(prawy, element(odcinki, i));
    gorny = Math.min(gorny, element(odcinki, i + 1));
    dolny = Math.max(dolny, element(odcinki, i + 1));
  }

  const oczek = Math.min(Math.max(Math.ceil(Math.sqrt(ile)), NAJMNIEJ_OCZEK), NAJWIECEJ_OCZEK);
  const [naX, naY] = [oczek / Math.max(prawy - lewy, 1e-9), oczek / Math.max(dolny - gorny, 1e-9)];
  const kolumna = (x: number): number => Math.min(Math.max(Math.floor((x - lewy) * naX), 0), oczek - 1);
  const wiersz = (y: number): number => Math.min(Math.max(Math.floor((y - gorny) * naY), 0), oczek - 1);

  const wOczkachOdcinka = (nr: number, zrob: (oczko: number) => void): void => {
    const i = nr * LICZB_NA_ODCINEK;
    const [ax, ay, bx, by] = [element(odcinki, i), element(odcinki, i + 1), element(odcinki, i + 2), element(odcinki, i + 3)];
    const [k0, k1, w1] = [kolumna(Math.min(ax, bx)), kolumna(Math.max(ax, bx)), wiersz(Math.max(ay, by))];

    for (let w = wiersz(Math.min(ay, by)); w <= w1; w++) for (let k = k0; k <= k1; k++) zrob(w * oczek + k);
  };

  const poczatki = new Int32Array(oczek * oczek + 1);

  for (let nr = 0; nr < ile; nr++) wOczkachOdcinka(nr, (oczko) => { poczatki[oczko + 1] = element(poczatki, oczko + 1) + 1; });

  for (let i = 0; i < oczek * oczek; i++) poczatki[i + 1] = element(poczatki, i + 1) + element(poczatki, i);

  const [wolne, numery] = [poczatki.slice(), new Int32Array(wymagane(poczatki.at(-1), 'początek'))];

  for (let nr = 0; nr < ile; nr++) wOczkachOdcinka(nr, (oczko) => {
    const miejsce = element(wolne, oczko);

    numery[miejsce] = nr;
    wolne[oczko] = miejsce + 1;
  });
  const pytanyOstatnio = new Int32Array(ile);
  let pytanie = 0;

  return {
    obok(pole, zrob) {
      if (pole.x0 > prawy || pole.x1 < lewy || pole.y0 > dolny || pole.y1 < gorny) return false;
      pytanie++;
      const [k0, k1, w1] = [kolumna(pole.x0), kolumna(pole.x1), wiersz(pole.y1)];

      for (let w = wiersz(pole.y0); w <= w1; w++) {
        for (let k = k0; k <= k1; k++) {
          const oczko = w * oczek + k;

          for (let i = element(poczatki, oczko); i < element(poczatki, oczko + 1); i++) {
            const nr = element(numery, i);

            if (pytanyOstatnio[nr] === pytanie) continue;
            pytanyOstatnio[nr] = pytanie;

            if (zrob(nr)) return true;
          }
        }
      }

      return false;
    },
  };
}

const OCZKO_PX = 48;

const OCZEK_W_RZEDZIE = 2 ** 24;

export interface ZajeteMiejsca {
  zajmij: (pole: Obszar) => void;
  wolne: (pole: Obszar) => boolean;
}

const zachodza = (a: Obszar, b: Obszar): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

export function zajeteMiejsca(): ZajeteMiejsca {
  const oczka = new Map<number, Obszar[]>();

  const wOczkach = ({ x0, x1, y0, y1 }: Obszar, zrob: (oczko: number) => boolean): boolean => {
    const [k0, k1, w1] = [Math.floor(x0 / OCZKO_PX), Math.floor(x1 / OCZKO_PX), Math.floor(y1 / OCZKO_PX)];

    for (let w = Math.floor(y0 / OCZKO_PX); w <= w1; w++) for (let k = k0; k <= k1; k++) if (zrob(w * OCZEK_W_RZEDZIE + k)) return true;

    return false;
  };

  return {
    zajmij(pole) {
      wOczkach(pole, (oczko) => {
        const jest = oczka.get(oczko);

        if (jest) jest.push(pole);
        else oczka.set(oczko, [pole]);

        return false;
      });
    },
    wolne: (pole) => !wOczkach(pole, (oczko) => oczka.get(oczko)?.some((zajete) => zachodza(zajete, pole)) ?? false),
  };
}
