import { odSamegoCiezaru, policzPlyte, stanPlyty, type PoliczonaPlyta, type StanPlyty } from './plyta.ts';
import type { Plyta, PodporaPlyty } from './schemat.ts';

const zapamietane = new WeakMap<PoliczonaPlyta, readonly StanPlyty[]>();

export const odrywaSie = ({ dokument: { podpory } }: Pick<PoliczonaPlyta, 'dokument'>): boolean => podpory.some((v) => v.rodzaj !== 'slup' && v.tylkoDociska === true);

export function stanyPrzypadkow(w: PoliczonaPlyta): readonly StanPlyty[] {
  const jest = zapamietane.get(w);

  if (jest) return jest;
  const { przypadki } = w.dokument;
  const nowe = przypadki.map((_, i) => stanPlyty(w, przypadki.map((__, j) => (i === j ? 1 : 0))));
  zapamietane.set(w, nowe);

  return nowe;
}

export type WKombinacji = (mnozniki: readonly number[]) => Float64Array;

export function liniowoZPrzypadkow(w: PoliczonaPlyta, wielkosci: (stan: StanPlyty, mnozniki: readonly number[]) => Float64Array): WKombinacji {
  if (odrywaSie(w)) {
    const policzone = new Map<string, Float64Array>();

    return (mnozniki) => {
      const klucz = mnozniki.join();
      const wynik = policzone.get(klucz) ?? wielkosci(stanPlyty(w, mnozniki), mnozniki);
      policzone.set(klucz, wynik);

      return wynik;
    };
  }

  const { przypadki } = w.dokument;
  const osobno = stanyPrzypadkow(w).map((stan, i) => wielkosci(stan, przypadki.map((_, j) => (i === j ? 1 : 0))));

  return (mnozniki) => {
    const wynik = new Float64Array(osobno[0]?.length ?? 0);

    osobno.forEach((wPrzypadku, i) => {
      const m = mnozniki[i] ?? 0;

      if (m !== 0) wPrzypadku.forEach((v, j) => { wynik[j] = (wynik[j] ?? 0) + m * v; });
    });

    return wynik;
  };
}

const jestSprezyna = (wiez: PodporaPlyty['ugiecie']): boolean => wiez !== 'wolny' && wiez !== 'zablokowany';

const gruboscPrzesuwaSily = ({ scinanie, podpory }: Plyta): boolean =>
  scinanie === true || podpory.some((v) => jestSprezyna(v.ugiecie) || (v.rodzaj !== 'slup' && v.tylkoDociska === true) || (v.rodzaj === 'krawedz' && jestSprezyna(v.obrot)));

const GESTOSC_DOBORU = 0.3;

const innejGrubosci = new WeakMap<PoliczonaPlyta, Map<number, PoliczonaPlyta>>();

function plytaOGrubosci(w: PoliczonaPlyta, h: number): PoliczonaPlyta {
  const policzone = innejGrubosci.get(w) ?? new Map<number, PoliczonaPlyta>();
  innejGrubosci.set(w, policzone);
  const jest = policzone.get(h);

  if (jest) return jest;
  const nowa = policzPlyte({ ...w.dokument, grubosc: h }, { gestosc: GESTOSC_DOBORU });
  const wynik = nowa.ok ? nowa : w;
  policzone.set(h, wynik);

  return wynik;
}

export interface SilyNaPodporach {
  readonly s: Float64Array;
  readonly wKombinacji: WKombinacji;
}

export interface NaGrubosci {
  readonly przy: (h: number) => SilyNaPodporach;
  readonly granica: number;
}

const NA_RZADKIEJ_SIATCE = 0.97;

export function naGrubosci(w: PoliczonaPlyta, sily: (policzona: PoliczonaPlyta) => SilyNaPodporach): NaGrubosci {
  if (gruboscPrzesuwaSily(w.dokument)) return { przy: (h) => sily(plytaOGrubosci(w, h)), granica: NA_RZADKIEJ_SIATCE };
  const [razem, ciezar, { grubosc }] = [sily(w), sily(odSamegoCiezaru(w)), w.dokument];

  return {
    granica: 1,
    przy: (h) => ({
      s: razem.s,
      wKombinacji: (mnozniki) => {
        const odCiezaru = ciezar.wKombinacji(mnozniki);

        return razem.wKombinacji(mnozniki).map((v, i) => v + ((odCiezaru[i] ?? 0) * (h - grubosc)) / grubosc);
      },
    }),
  };
}
