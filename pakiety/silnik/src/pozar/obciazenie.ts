/**
 * Obciążenie belki w pożarze: kombinacja wyjątkowa bez współczynników bezpieczeństwa,
 * E_d,fi = ΣG_k + ψ_1·Q_k,1 + Σψ_2,i·Q_k,i, PN-EN 1991-1-2, 4.3.1. Sam pożar sił nie zwiększa, 2.4.2.
 */
import { zaokraglijX, type Model } from '../model.ts';
import type { Przypadek } from '../statyka/belka.ts';
import { obwiedniaSgn } from '../statyka/kombinacje.ts';
import type { Obwiednia, Tablica } from '../wyniki.ts';
import type { BelkaDoRozwiazania } from './redystrybucja.ts';

/**
 * Regułę (6.11b) z ψ_1 dla obciążenia wiodącego mają już kombinacje nośności, ale włącza ją dopiero obciążenie wyjątkowe.
 * Dlatego dokładamy zerowe, a zwykłym regułom zerujemy obciążenia zmienne, żeby nigdy nie wygrały.
 *
 * ψ_1 to wybór polskiego załącznika do PN-EN 1991-1-2, znany nam ze źródła wtórnego. Sama norma zaleca mniejsze ψ_2.
 */
export function obwiedniaPozaru(model: Model, przypadki: readonly Przypadek[]): Obwiednia {
  const { sily, ...reszta } = przypadki[0]!;
  const pozar: Przypadek = {
    ...reszta, idObciazenia: '\0pozar', dzialanie: 'wyjatkowe', przeslo: null, polozenie: null,
    sily: { M: sily.M.map(() => 0), V: sily.V.map(() => 0), T: sily.T.map(() => 0) },
  };
  const parametry = { ...model.projekt.parametry, kombinacja: '6.10', gammaGsup: 1, gammaGinf: 1, gammaQ: 0 } as const;
  return obwiedniaSgn(
    { ...model, projekt: { ...model.projekt, parametry } },
    // Drugiego wyjątkowego zdarzenia, np. uderzenia, nie łączy się z pożarem.
    [...przypadki.filter((p) => p.dzialanie !== 'wyjatkowe'), pozar],
  );
}

interface Koniec {
  /** Numer niewiadomego momentu na tym końcu przęsła. null = wynika z równowagi. */
  niewiadoma: number | null;
  /** Stacja, w której czytamy ten moment. */
  stacja: number;
}

/**
 * Rozdziela momenty na część od samego obciążenia i część od momentów nad podporami, które w pożarze mogą się zmienić.
 * Osiadanie i różnica temperatur zmieniają tylko te drugie, więc na nośność graniczną nie wpływają.
 * @param sily obwiednia pożaru. Gdy żaden moment podporowy nie jest wolny, wystarcza ona sama.
 */
export function belkaSwobodna(model: Model, przypadki: readonly Przypadek[], sily: Obwiednia): BelkaDoRozwiazania {
  const { x, projekt: { belka } } = model;
  const n = x.length;
  const podpory = belka.podpory
    .map((p) => ({ x: zaokraglijX(p.x), utwierdzona: p.rodzaj === 'utwierdzenie' }))
    .filter((p) => p.x >= 0 && p.x <= x[n - 1]!)
    .sort((a, b) => a.x - b.x);
  const podpora = new Uint8Array(2 * n);
  const udzial = new Float64Array(2 * n);
  let niewiadome = 0;
  const przesla: { od: number; do: number; lewy: Koniec; prawy: Koniec }[] = [];
  let wspolna: number | null = null;
  for (let k = 0; k + 1 < podpory.length; k++) {
    const [a, b] = [podpory[k]!, podpory[k + 1]!];
    const [lewaPrzed, od] = [x.indexOf(a.x), x.lastIndexOf(a.x)];
    const dokad = x.indexOf(b.x);
    // Nad przegubem moment po obu stronach jest wspólny, a utwierdzenie daje każdemu przęsłu własny.
    const lewy: Koniec = a.utwierdzona ? { niewiadoma: niewiadome++, stacja: od } : { niewiadoma: wspolna, stacja: lewaPrzed };
    wspolna = !b.utwierdzona && k + 2 < podpory.length ? niewiadome++ : null;
    const prawy: Koniec = { niewiadoma: b.utwierdzona ? niewiadome++ : wspolna, stacja: dokad };
    przesla.push({ od, do: dokad, lewy, prawy });
    for (let i = od; i <= dokad; i++) {
      const ksi = (x[i]! - a.x) / (b.x - a.x);
      if (lewy.niewiadoma !== null) [podpora[2 * i], udzial[2 * i]] = [lewy.niewiadoma, 1 - ksi];
      if (prawy.niewiadoma !== null) [podpora[2 * i + 1], udzial[2 * i + 1]] = [prawy.niewiadoma, ksi];
    }
  }
  if (niewiadome === 0) return belkaSprezysta(sily);
  const puste = new Float64Array(0);
  const swobodne = przypadki.map((p) => {
    const M = p.sily.M.slice();
    for (const s of przesla) {
      const [Ma, Mb] = [s.lewy, s.prawy].map((e) => (e.niewiadoma === null ? 0 : p.sily.M[e.stacja]!)) as [number, number];
      const [xa, dlugosc] = [x[s.od]!, x[s.do]! - x[s.od]!];
      for (let i = s.od; i <= s.do; i++) {
        const ksi = (x[i]! - xa) / dlugosc;
        M[i]! -= Ma * (1 - ksi) + Mb * ksi;
      }
    }
    return { ...p, sily: { M, V: puste, T: puste } };
  });
  const { Mmin, Mmax } = obwiedniaPozaru(model, swobodne);
  return { Mmin, Mmax, podpora, udzial, niewiadome };
}

/** Belka, w której momenty zostają takie jak w obliczeniach sprężystych. */
export const belkaSprezysta = ({ Mmin, Mmax }: { Mmin: Tablica; Mmax: Tablica }): BelkaDoRozwiazania =>
  ({ Mmin, Mmax, podpora: new Uint8Array(2 * Mmax.length), udzial: new Float64Array(2 * Mmax.length), niewiadome: 0 });
