import { describe, expect, it } from 'vitest';
import { analizujPlyte, nowaPlyta, rysunekPlytyStropu, rysunekSlupa, rysunekStopy, UWAGA_O_PODZIALE, zasiegRysunku, type RysunekZbrojenia } from '@strzemie/silnik';
import { rysunekPlytyZSiatki, type PretyNaMetr } from '@strzemie/powierzchnie';
import { plyta, prostokat } from '../../../pakiety/powierzchnie/testy/pomoc.ts';
import { boki, slup, zbrojenie } from '../../../pakiety/silnik/testy/slup-pomoc.ts';
import { sily, stopa, zestaw } from '../../../pakiety/silnik/testy/stopa-pomoc.ts';
import { wnetrze } from '../src/prety/arkusz.ts';
import { zlozArkusz, type Arkusz, type NaKartce } from '../src/rysunek/arkusz.ts';

const SLUP = slup({ przekroj: { ksztalt: 'prostokat', b: 300, h: 400 }, prety: zbrojenie(boki(3, 20, 1), 30), l: 5, zestawy: [] });

const SKOSNA = plyta({ obrys: [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 13.5, y: 0 }, { id: 'c', x: 13.5, y: 4 }, { id: 'd', x: 7, y: 6 }, { id: 'e', x: 7, y: 9 }, { id: 'f', x: 0, y: 9 }], otwory: [{ id: 'o', ksztalt: 'wielokat', naroza: prostokat(2, 2).map((v) => ({ ...v, id: `o${v.id}`, x: v.x + 2, y: v.y + 5 })) }], podpory: [], obciazenia: [] });

const co = (rozstaw: number, srednica: number): PretyNaMetr => ({ srednica, rozstaw, As: 1 });

const prostokatna = (a: number, b: number): RysunekZbrojenia => rysunekPlytyZSiatki(plyta({
  obrys: prostokat(a, b), otwory: [{ id: 'o', ksztalt: 'wielokat', naroza: prostokat(3, 2).map((v) => ({ ...v, id: `o${v.id}`, x: v.x + a / 2 - 2, y: v.y + b / 2 - 1 })) }], podpory: [], obciazenia: [],
}), { dolX: co(150, 12), dolY: co(150, 12), goraX: co(200, 10), goraY: co(200, 10) });

const DUZA = prostokatna(36, 24);

const RYSUNKI: readonly (readonly [string, RysunekZbrojenia])[] = [
  ['słup', rysunekSlupa(SLUP, { nazwa: 'Słup', dol: { h: 500, lewy: true, prawy: true }, gora: { h: 500, lewy: true, prawy: false }, wyzej: true })],
  ['stopa', rysunekStopy(stopa({ L: 2.6, B: 2, h: 0.5, slup: { ksztalt: 'prostokat', L: 400, B: 300 }, zestawy: [zestaw(sily(800))] }), { dane: SLUP, wzdluzL: 'h' }, 'Stopa')],
  ['płyta 36 × 24 m z otworem', DUZA],
  ['płyta z wieloma pozycjami', rysunekPlytyZSiatki(SKOSNA, { dolX: co(150, 12), dolY: co(150, 12), goraX: co(200, 10), goraY: co(200, 10) })],
];

const PRZYPADKI = RYSUNKI.flatMap(([nazwa, rysunek]) => (['A4', 'A3', 'A2', 'A1'] as const).map((format) => ({ nazwa, rysunek, format })));

const nachodza = (a: NaKartce, b: NaKartce): boolean => a.x < b.x + b.klocek.szerokosc && b.x < a.x + a.klocek.szerokosc && a.y < b.y + b.klocek.wysokosc && b.y < a.y + a.klocek.wysokosc;

const wiersze = ({ kartki }: Arkusz): number[] => kartki.flat().flatMap(({ klocek }) => (klocek.rodzaj === 'wykaz' ? Array.from({ length: klocek.do - klocek.od }, (_, i) => klocek.od + i) : []));

describe('części rysunku na kartce', () => {
  it.each(PRZYPADKI)('$nazwa, $format: nic nie wystaje, nic na siebie nie zachodzi, a wykaz jest cały', ({ rysunek, format }) => {
    const { szerokosc, wysokosc } = wnetrze(format);
    const { skale } = zlozArkusz(rysunek, format, null);

    for (const skala of [null, ...skale]) {
      const arkusz = zlozArkusz(rysunek, format, skala);

      for (const kartka of arkusz.kartki) {
        for (const [i, a] of kartka.entries()) {
          expect(a.x + a.klocek.szerokosc).toBeLessThanOrEqual(szerokosc + 1);
          expect(a.y + a.klocek.wysokosc).toBeLessThanOrEqual(wysokosc + 1);
          expect(kartka.slice(i + 1).filter((b) => nachodza(a, b))).toEqual([]);
        }
      }

      expect(wiersze(arkusz)).toEqual(rysunek.spis.pozycje.map((_, i) => i));
      expect(arkusz.kartki.flat().filter(({ klocek }) => klocek.rodzaj === 'wykaz' && klocek.zSumami)).toHaveLength(1);
    }
  });

  it('większa kartka nigdy nie potrzebuje więcej arkuszy ani mniejszej skali', () => {
    for (const [, rysunek] of RYSUNKI) {
      const [a4, a3] = [zlozArkusz(rysunek, 'A4', null), zlozArkusz(rysunek, 'A3', null)];
      expect(a3.kartki.length + Math.log2(a3.skala.widok)).toBeLessThanOrEqual(a4.kartki.length + Math.log2(a4.skala.widok));
    }
  });
});

const czesci = ({ kartki }: Arkusz): string[] => kartki.flat().flatMap(({ klocek }) => (klocek.rodzaj === 'czesc' ? [klocek.czesc.id] : []));

describe('duża płyta na małej kartce', () => {
  it.each([['A4', 24, 18], ['A3', 36, 24], ['A3', 12, 30], ['A3', 60, 40]] as const)('%s, %i × %i m: nie mniej niż 1:100, w częściach, z planem podziału i zdaniem o numerach', (format, a, b) => {
    const arkusz = zlozArkusz(prostokatna(a, b), format, null);
    expect(arkusz.skala.widok).toBeLessThanOrEqual(100);
    expect(czesci(arkusz)).toContain('plan-podzialu');
    expect(czesci(arkusz).filter((id) => id.startsWith('dol-'))).toHaveLength(czesci(arkusz).filter((id) => id.startsWith('gora-')).length);
    expect(arkusz.kartki.flat().flatMap(({ klocek }) => (klocek.rodzaj === 'wykaz' ? klocek.uwagi : []))).toContain(UWAGA_O_PODZIALE);
  });

  it('płyta, która mieści się w 1:100, zostaje w całości, a kto chce, wybiera większą skalę w częściach', () => {
    const calosc = zlozArkusz(prostokatna(24, 18), 'A3', null);
    expect([calosc.skala.widok, czesci(calosc)]).toEqual([100, ['dol', 'gora']]);
    expect(calosc.skale).toContain(50);
    expect(czesci(zlozArkusz(prostokatna(24, 18), 'A3', 50))).toContain('plan-podzialu');
  });

  it('pasmo stropu szersze niż dłuższe leży dłuższym bokiem poziomo', () => {
    const n = nowaPlyta();
    const w = analizujPlyte(n);

    if (!w.ok) throw new Error('Płyta się nie liczy.');

    const rozmiar = (szerokosc: number): readonly [number, number] => {
      const { min, max } = zasiegRysunku(rysunekPlytyStropu(w, szerokosc).narysuj({ widok: 50, przekroj: 50 })[0]!.elementy);

      return [max[0] - min[0], max[1] - min[1]];
    };

    for (const szerokosc of [2, n.belka.dlugosc * 4]) expect(rozmiar(szerokosc)[0]).toBeGreaterThan(rozmiar(szerokosc)[1]);
  });
});
