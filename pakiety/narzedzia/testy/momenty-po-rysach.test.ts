import { momentyPrzedIPo, zdanieZmianyMomentow } from '@strzemie/edycja/momenty-po-rysach';
import { momentyPoLatach } from '@strzemie/edycja/rama-po-rysach';
import { wymagane } from '@strzemie/silnik/wspolne';
import { describe, expect, it } from 'vitest';
import { przedzialyPreta, wartosc, type Policzony, type Stan } from '@strzemie/uklady';
import { losowaRama } from '../../uklady/testy/losowa-rama.ts';

describe('momenty po zarysowaniu ramy, 5.4(3)', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('zmiana momentów zostawia każdy węzeł w równowadze, a rama nie zostaje taka sama, rama %i', (ziarno) => {
    const { wynik: { model }, zmiana } = wymagane(momentyPoLatach(losowaRama(ziarno)), 'momenty');

    expect(zmiana.size).toBe(model.prety.length);

    const najwieksza = Math.max(...[...zmiana.values()].flatMap((m) => [Math.abs(m.poczatekKNm), Math.abs(m.koniecKNm)]));

    for (const [nr, wezel] of model.wezly.entries()) {
      if (wezel.podpora) continue;

      const suma = model.prety.reduce((s, p) => {
        const m = wymagane(zmiana.get(p.nr), 'pręt');

        return s + (p.od === nr ? m.poczatekKNm : 0) - (p.do === nr ? m.koniecKNm : 0);
      }, 0);

      expect(Math.abs(suma)).toBeLessThan(1e-6 * najwieksza);
    }

    expect(najwieksza).toBeGreaterThan(1);
  });
});

function wMiejscu(wynik: Policzony, stan: Stan, gdzie: { readonly nr: number; readonly co: 'M' | 'V'; readonly xM: number }): number {
  const odcinki = przedzialyPreta(wynik, stan, gdzie.nr, gdzie.co);
  const { a, od } = wymagane(odcinki.find((q) => gdzie.xM < q.do) ?? odcinki.at(-1), 'przedział');

  return wartosc(a, gdzie.xM - od);
}

const kNm = (v: number): string => Math.abs(v).toFixed(1).replace('.', ',');

describe('wykres momentów przed zarysowaniem i po nim', () => {
  it.each([1, 2, 3, 4])('zmienia się tylko o prostą między końcami pręta, a siła poprzeczna jest nachyleniem momentu, rama %i', (ziarno) => {
    const { wynik, przed, po } = wymagane(momentyPrzedIPo(losowaRama(ziarno)), 'momenty');
    let najwieksza = 0;

    for (const { nr, L } of wynik.model.prety) {
      const zmiana = (xM: number): number => wMiejscu(wynik, po, { nr, co: 'M', xM }) - wMiejscu(wynik, przed, { nr, co: 'M', xM });
      const [poczatek, koniec] = [zmiana(0), zmiana(L)];

      for (const t of [0.21, 0.5, 0.83]) expect(zmiana(t * L)).toBeCloseTo(poczatek + (koniec - poczatek) * t, 8);

      const xM = 0.4137 * L;
      const nachylenie = (wMiejscu(wynik, po, { nr, co: 'M', xM: xM + 1e-5 }) - wMiejscu(wynik, po, { nr, co: 'M', xM: xM - 1e-5 })) / 2e-5;

      expect(wMiejscu(wynik, po, { nr, co: 'V', xM })).toBeCloseTo(nachylenie, 3);
      najwieksza = Math.max(najwieksza, Math.abs(poczatek), Math.abs(koniec));
    }

    expect(najwieksza).toBeGreaterThan(1);
  });

  it('zdanie mówi o największej zmianie z tabeli', () => {
    const u = losowaRama(3);
    const m = wymagane(momentyPrzedIPo(u), 'momenty');
    const [najwieksza] = m.wiersze.toSorted((a, b) => Math.abs(b.poKNm - b.przedKNm) - Math.abs(a.poKNm - a.przedKNm));
    const { miejsce, przedKNm, poKNm } = wymagane(najwieksza, 'wiersz');

    expect(zdanieZmianyMomentow(u, m)).toContain(`${miejsce} ${Math.abs(poKNm) < Math.abs(przedKNm) ? 'maleje' : 'rośnie'} z ${kNm(przedKNm)}`);
    expect(zdanieZmianyMomentow(u, m)).toContain(kNm(poKNm));
  });
});
