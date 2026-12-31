import type { IdOddzialywania, StanKombinacji } from '@strzemie/silnik';
import { describe, expect, it } from 'vitest';
import { dachOsobno, najgorszaKombinacja, obwiedniaRamy, ramaWKombinacjach, reakcjaWezla, type RamaWKombinacjach, type Uklad } from '../src/index.ts';
import { losowaRama } from './losowa-rama.ts';

const SILY = ['M', 'V', 'N'] as const;

const naDachu = (u: Uklad): string[] => u.obciazenia.flatMap((o) => (o.przypadek === 'SN1' && 'prety' in o ? o.prety : []));

function zUzytkowymDachu(u: Uklad): Uklad {
  const dach = u.obciazenia.filter((o) => o.przypadek === 'SN1');

  return { ...u, przypadki: [...u.przypadki, { id: 'DACH', nazwa: 'Użytkowe dachu', dzialanie: 'H' }], obciazenia: [...u.obciazenia, ...dach.map((o) => ({ ...o, id: `DACH ${o.id}`, przypadek: 'DACH' }))] };
}

const bez = (u: Uklad, dzialania: readonly IdOddzialywania[]): Uklad => {
  const zostaja = new Set(u.przypadki.filter((p) => !dzialania.includes(p.dzialanie)).map((p) => p.id));

  return { ...u, przypadki: u.przypadki.filter((p) => zostaja.has(p.id)), obciazenia: u.obciazenia.filter((o) => zostaja.has(o.przypadek)) };
};

function wKombinacjach(u: Uklad): RamaWKombinacjach {
  const r = ramaWKombinacjach(u, undefined, 'norma');

  if (!r.ok) throw new Error(r.uwagi[0]!.tresc);

  return r;
}

const obwiednia = (u: Uklad, stan: StanKombinacji): number[] => obwiedniaRamy(wKombinacjach(u), stan, SILY).prety.flatMap((p) => SILY.flatMap((s) => [...p.sily[s]!.max, ...p.sily[s]!.min.map((v) => -v)]));

const RAMY = Array.from({ length: 8 }, (_, i) => ({ ziarno: i + 1, u: zUzytkowymDachu(losowaRama(i + 1)) }));

const tylkoNaSlupach = (u: Uklad): Uklad => {
  const dach = new Set(naDachu(u));

  return { ...u, obciazenia: u.obciazenia.filter((o) => !(o.przypadek.startsWith('WIATR') && 'prety' in o && o.prety.some((p) => dach.has(p)))) };
};

describe('użytkowe dachu osobno od śniegu i wiatru na dachu, PN-EN 1991-1-1, 3.3.2(1)', () => {
  it.each(RAMY)('rama $ziarno: obwiednia to większa z dwóch, bez użytkowego dachu i bez klimatu', ({ u }) => {
    expect(dachOsobno(u)).toBe(true);

    for (const stan of ['sgn', 'charakterystyczna'] as const) {
      const [razem, bezDachu, bezKlimatu] = [u, bez(u, ['H']), bez(u, ['snieg', 'wiatr'])].map((q) => obwiednia(q, stan));

      expect(razem!.length).toBe(bezDachu!.length);
      expect(razem!.map((v, i) => v - Math.max(bezDachu![i]!, bezKlimatu![i]!)).filter((r) => Math.abs(r) > 1e-6)).toEqual([]);
    }
  });

  it('wiatr, który nie obciąża dachu, działa razem z użytkowym dachu, a śnieg dalej nie', () => {
    const razem = RAMY.map(({ u: zDachem }) => {
      const u = tylkoNaSlupach(zDachem);
      const r = wKombinacjach(u);
      const nr = u.wezly.findIndex((w) => w.id === 'A0');
      const { mnozniki } = najgorszaKombinacja(r, 'sgn', (stan) => reakcjaWezla(stan, nr).sila[1]);
      const dziala = new Set(r.opis.flatMap((o, k) => (mnozniki[k] === 0 ? [] : [o.zrodlo.dzialanie])));

      expect(dziala.has('H') && dziala.has('snieg')).toBe(false);

      return dziala.has('H') && dziala.has('wiatr');
    });

    expect(razem).toContain(true);
  });

  it('bez kategorii H albo bez klimatu nic się nie wyklucza', () => {
    const u = losowaRama(1);

    expect(dachOsobno(u)).toBe(false);
    expect(dachOsobno(bez(zUzytkowymDachu(u), ['snieg', 'wiatr']))).toBe(false);
  });
});
