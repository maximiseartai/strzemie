import { uporzadkuj } from '@strzemie/edycja/uklad';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { describe, expect, it } from 'vitest';
import { losowaRama } from '../../uklady/testy/losowa-rama.ts';
import { kierunek, liczbyZmiany, zadajPytania } from '../src/index.ts';

const ZE_ZMIANA = [zbudujZaczatek('projekt'), ...[1, 2, 5, 8].map((ziarno) => uporzadkuj(losowaRama(ziarno, {})))]
  .flatMap((u, nr) => zadajPytania(u).flatMap((p) => (p.zmiana ? [{ nazwa: `${p.id}, rama ${nr}`, p, zmiana: p.zmiana }] : [])));

const DZIALANIE = /\\cdot|\\frac|\\min|\\max|\\sqrt|[+/-]/u;

const DOKLADNOSC_ILOCZYNU = 0.05;

describe('krok pod odpowiedzią tłumaczy zmianę', () => {
  it.each(ZE_ZMIANA)('$nazwa: ten sam wzór teraz i po zmianie, z podstawieniem, które naprawdę się zmieniło', ({ p, zmiana }) => {
    for (const skladnik of zmiana.skladniki) {
      expect(skladnik).toHaveLength(1 + zmiana.warianty.length);
      expect(new Set(skladnik.map((l) => l.krok.symbol)).size).toBe(1);

      for (const { krok } of skladnik) {
        expect(krok.wzor).not.toBe('');
        expect(krok.podstawienie).toMatch(DZIALANIE);
      }
    }

    const zmienione = zmiana.warianty.map((_, i) => zmiana.skladniki.some((s) => s[i + 1]!.krok.podstawienie !== s[0].krok.podstawienie));

    expect(zmienione).toEqual(zmiana.warianty.map(() => true));
    expect(p.krok.krok).toEqual((p.odpowiedz.rodzaj === 'najwieksza' ? zmiana.skladniki[0][0] : zmiana.skladniki[0].at(-1)!).krok);
  });

  it.each(ZE_ZMIANA.filter(({ p }) => p.odpowiedz.rodzaj === 'zmiana'))('$nazwa: wyjaśnienie rośnie albo maleje tak samo jak odpowiedź', ({ p, zmiana }) => {
    const [przed, po] = liczbyZmiany(p);
    const [teraz, wariant] = zmiana.skladniki[0];

    expect(kierunek(teraz, wariant!)).toBe(kierunek(przed!, po!));
  });

  it.each(ZE_ZMIANA.filter(({ p }) => p.odpowiedz.rodzaj === 'najwieksza'))('$nazwa: iloczyn składników rośnie tyle, ile nośność', ({ p, zmiana }) => {
    const [przed, ...po] = liczbyZmiany(p);
    const iloczyn = (i: number): number => zmiana.skladniki.reduce((s, skladnik) => s * Math.abs(skladnik[i]!.wartosc), 1);

    for (const [i, l] of po.entries()) expect(Math.abs(iloczyn(i + 1) / iloczyn(0) / Math.abs(l!.wartosc / przed!.wartosc) - 1)).toBeLessThan(DOKLADNOSC_ILOCZYNU);
  });
});
