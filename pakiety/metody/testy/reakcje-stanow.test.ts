import { describe, expect, it } from 'vitest';
import { losowyUklad } from '../../uklady/testy/losowy-uklad.ts';
import { p, PRZEGUB, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import { metodaSil, odPrzyczyn, odPrzypadku, reakcjePodpor, rownaniaReakcji, sprawdzenieReakcji, ukladyPodstawowe, wedlugPrzyczyn, type MetodaSil } from '../src/index.ts';
import { policzUklad, type Rachunek, type Uklad } from '@strzemie/uklady';

const stany = (m: MetodaSil): Rachunek[] => [...m.zdjete.map((_, i) => odPrzypadku(m.podstawowy, `X${i + 1}`)), odPrzyczyn(m.podstawowy, ['sily'])];

function metodaDla(zadany: Uklad): MetodaSil | null {
  const wynik = policzUklad(wedlugPrzyczyn(zadany));

  if (!wynik.ok || wynik.wyznaczalnosc.stopien === 0 || wynik.wyznaczalnosc.stopien > 4) return null;

  const [zdjete] = ukladyPodstawowe(wynik, 1);

  return zdjete ? metodaSil(zadany, zdjete) : null;
}

type Wezel = Uklad['wezly'][number];

const trzymaObrot = ({ podpora }: Wezel): boolean => podpora !== undefined && podpora.wiezy.wokolZ !== 'wolny';

const zwyklaPodpora = (wezel: Wezel): boolean => !trzymaObrot(wezel) || (wezel.podpora!.wiezy.x !== 'wolny' && wezel.podpora!.wiezy.y !== 'wolny');

function jakNaZajeciach({ wynik: { model } }: Rachunek): boolean {
  const { wezly } = model.uklad;

  return wezly.every(zwyklaPodpora) && model.prety.every(({ konce, od, do: dokad }) => {
    const bezPrzesuwu = konce.every((k, i) => k === Infinity || i % 6 > 2);

    return bezPrzesuwu && [od, dokad].every((nr, i) => !trzymaObrot(wezly[nr]!) || konce.slice(6 * i, 6 * i + 6).every((k) => k !== 0));
  });
}

const wartosci = (r: Rachunek): [string, number][] => reakcjePodpor(r).map((q) => [`${q.ruch}${q.wezel}`, Number(q.wartosc.toFixed(6))]);

describe('reakcje w stanach metody sił', () => {
  it('słup 4 m z ryglem 3 + 1 m, podpora w 3 m: X = 1 i 30 kN na końcu dają reakcje z trzech równań równowagi', () => {
    const rama = uklad({
      wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 4), w('C', 3, 4, WALEK), w('D', 4, 4)],
      prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('CD', 'C', 'D')],
      obciazenia: [{ rodzaj: 'silaWezla', wezel: 'D', P: 30 }],
    });

    const [jeden, odSily] = stany(metodaSil(rama, [{ co: 'podpora', wezel: 'C', ruch: 'y' }])!);

    expect(wartosci(jeden!)).toEqual([['xA', 0], ['yA', -1], ['wokolZA', 3]]);
    expect(wartosci(odSily!)).toEqual([['xA', 0], ['yA', 30], ['wokolZA', expect.closeTo(-120, 4)]]);
  });

  it('para momentów 1 w przeciętym przegubie: rama 4 × 6 m na dwóch przegubach oddaje rozpór 1/4', () => {
    const rama = uklad({
      wezly: [w('A', 0, 0, PRZEGUB), w('B', 0, 4), w('S', 3, 4), w('C', 6, 4), w('D', 6, 0, PRZEGUB)],
      prety: [p('AB', 'A', 'B'), p('BS', 'B', 'S'), p('SC', 'S', 'C'), p('DC', 'D', 'C')],
      obciazenia: [{ rodzaj: 'silaWezla', wezel: 'S', P: 16 }],
    });

    const [jeden] = stany(metodaSil(rama, [{ co: 'koniec', pret: 'BS', koniec: 'do', ruch: 'obrot' }])!);

    for (const [ktora, v] of wartosci(jeden!)) expect(Math.abs(v), ktora).toBeCloseTo(ktora.startsWith('x') ? 0.25 : 0, 6);

    expect(rownaniaReakcji(jeden!)?.flatMap((q) => q.daje)).toHaveLength(4);
  });

  it('losowe układy: każdy stan ma „SPR.” równe zero, a przy zwykłych podporach i przegubach równania dają każdą reakcję raz', () => {
    let [policzone, zwykle] = [0, 0];

    for (let ziarno = 1; policzone < 300; ziarno++) {
      const m = metodaDla(losowyUklad(ziarno, { przestrzen: false, kratownica: ziarno % 5 === 0 }));

      for (const r of m ? stany(m) : []) {
        policzone++;

        for (const s of sprawdzenieReakcji(r)) expect(s.wynik, `ziarno ${ziarno}: ${s.rozpisane}`).toBe(0);

        if (!jakNaZajeciach(r)) continue;

        zwykle++;
        expect(rownaniaReakcji(r)?.flatMap((q) => q.daje.map((d) => d.symbol)).toSorted(), `ziarno ${ziarno}`).toEqual(reakcjePodpor(r).map((d) => d.symbol).toSorted());
      }
    }

    expect(zwykle).toBeGreaterThan(100);
  });
});
