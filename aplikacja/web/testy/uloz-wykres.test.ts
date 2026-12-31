import { ID_ZACZATKOW, ZACZATKI, zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { describe, expect, it } from 'vitest';

import { KIERUNKI_KAMERY } from '../src/kamera/rzut.ts';
import { poleNachodzi, poleTekstu, type PoleTekstu } from '../src/ui/etykiety.ts';
import { ulozWykres } from '../src/uklad/uloz-wykres.ts';
import { jestObliczona, wynikRamy } from '../src/uklad/wynik.ts';

const SZEROKOSCI = Array.from({ length: 180 }, (_, i) => 260 + 2 * i);

const cialoLitery = ({ x, y, wezel }: { readonly x: number; readonly y: number; readonly wezel: string }): PoleTekstu => ({ x0: x, x1: x + 9 * wezel.length, y0: y - 10, y1: y });

describe.each(ID_ZACZATKOW)('wykresy konstrukcji „%s”', (id) => {
  const u = zbudujZaczatek(id);
  const w = wynikRamy(u);
  const strona = ZACZATKI[id].zUkosa ? KIERUNKI_KAMERY.start : KIERUNKI_KAMERY.bok;

  if (!jestObliczona(w)) throw new Error(`Konstrukcja ${id} się nie liczy.`);

  it.each(['M', 'V', 'N'] as const)('%s: litera węzła nie wchodzi na liczbę przy żadnej szerokości, a końce największego pręta mają litery', (co) => {
    const najwiekszy = u.prety.find((p) => p.id === w.naj[co].pret);

    const zle = SZEROKOSCI.flatMap((szer) => [120, 170, 260].flatMap((wys) => {
      const { linie, nazwy } = ulozWykres({ u, w, id: co, pole: { szer, wys }, strona });
      const liczby = linie.flatMap((q) => q.podpisy);
      const naLiczbie = nazwy.flatMap((n) => liczby.filter((p) => poleNachodzi(cialoLitery(n), poleTekstu(p))).map((p) => `${szer} × ${wys}: ${n.wezel} na ${p.tekst}`));
      const bezLitery = [najwiekszy?.od, najwiekszy?.do].flatMap((wezel) => (wezel === undefined || nazwy.some((n) => n.wezel === wezel) ? [] : [`${szer} × ${wys}: brak litery ${wezel}`]));

      return [...naLiczbie, ...bezLitery];
    }));

    expect(zle).toEqual([]);
  });
});
