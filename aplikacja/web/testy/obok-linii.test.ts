import { describe, expect, it } from 'vitest';

import { kadruj } from '../src/uklad/rozmieszczenie.ts';
import { rzut } from '../src/kamera/rzut.ts';
import { konce } from '@strzemie/edycja/uklad';
import { wykresPretow } from '../src/uklad/wykres.ts';
import { jestObliczona, wynikRamy } from '../src/uklad/wynik.ts';
import { zbudujZaczatek, type IdZaczatku } from '@strzemie/edycja/zaczatki';
import { PISMO, szerokoscTekstu, type PodpisWMiejscu } from '../src/ui/etykiety.ts';

type Punkt = readonly [number, number];

const srodekNapisu = ({ x, y, tekst, kotwica }: PodpisWMiejscu): Punkt => {
  const szerokosc = szerokoscTekstu(tekst, PISMO);

  return [kotwica === 'start' ? x + szerokosc / 2 : kotwica === 'end' ? x - szerokosc / 2 : x, y - 4];
};

function odlegloscOdPreta([x, y]: Punkt, [[ax, ay], [bx, by]]: readonly [Punkt, Punkt]): number {
  const dlugosc2 = (bx - ax) ** 2 + (by - ay) ** 2;
  const t = Math.min(Math.max(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / dlugosc2, 0), 1);

  return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
}

function narysuj(id: IdZaczatku, szer: number, wys: number, co: 'M' | 'V' | 'N', rzedna: number) {
  const uklad = zbudujZaczatek(id);
  const wynik = wynikRamy(uklad);

  if (!jestObliczona(wynik)) throw new Error(`Rama ${id} się nie liczy.`);
  const kamera = kadruj({ ...uklad, obciazenia: [] }, { szer, wys }, { az: 0, el: 0 }, { telefon: true, nalozone: rzedna + 24, zWymiarami: false });
  const naEkran = rzut(kamera);

  return {
    wykresy: wykresPretow(uklad, wynik, kamera, co, rzedna, 'wszystkie'),
    prety: new Map(uklad.prety.map((p) => {
      const [a, b] = konce(uklad, p);

      return [p.id, [naEkran(a), naEkran(b)] as const];
    })),
  };
}

const OKNA = [[640, 780], [540, 500], [358, 320]] as const;

describe('liczby na wykresach konstrukcji', () => {
  it.each(OKNA)('w kratownicy na polu %i × %i px każda siła stoi na swoim pręcie', (szer, wys) => {
    const { wykresy, prety } = narysuj('kratownica', szer, wys, 'N', 14);
    const podpisy = wykresy.flatMap(({ pret, podpisy: lista }) => lista.map((podpis) => ({ pret, podpis })));

    expect(podpisy.length).toBeGreaterThan(12);

    for (const { pret, podpis } of podpisy) expect(odlegloscOdPreta(srodekNapisu(podpis), prety.get(pret)!), `${podpis.tekst} w ${pret}`).toBeLessThan(2);
  });

  it.each([['rama', 'M'], ['rama', 'V'], ['pietra', 'M'], ['pietra', 'N'], ['projekt', 'M']] as const)('w dużym oknie na wykresie %s, %s żadna liczba nie leży na pręcie', (id, co) => {
    const { wykresy, prety } = narysuj(id, 640, 780, co, co === 'M' ? 60 : 40);
    const pola = wykresy.flatMap(({ podpisy }) => podpisy).map((podpis) => ({ podpis, srodek: srodekNapisu(podpis), pol: szerokoscTekstu(podpis.tekst, PISMO) / 2 }));

    expect(pola.length).toBeGreaterThan(4);

    for (const a of pola) {
      for (const [pret, [[ax, ay], [bx, by]]] of prety) {
        const pionowy = Math.abs(bx - ax) < 1;

        const naPrecie = pionowy
          ? Math.abs(a.srodek[0] - ax) < a.pol && a.srodek[1] > Math.min(ay, by) && a.srodek[1] < Math.max(ay, by)
          : Math.abs(a.srodek[1] - ay) < 5 && a.srodek[0] > Math.min(ax, bx) && a.srodek[0] < Math.max(ax, bx);

        expect(naPrecie, `${a.podpis.tekst} na pręcie ${pret}`).toBe(false);
      }

    }
  });
});
