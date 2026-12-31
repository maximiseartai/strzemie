/**
 * Łańcuch kinematyczny: te same węzły i sztywne pręty, a w każdym węźle przegub. Ile ma ruchów, tyle przesuwów jest niewiadomymi metody
 * przemieszczeń, a ruch wymuszony o 1 daje kąty obrotu prętów.
 */
import { bezResztek } from '@strzemie/uklady';
import { iloczyn2, type Plaski } from './kartka.ts';

/** Jedno równanie liniowe: suma współczynników razy niewiadome równa się `prawa`. */
export interface Rownanie { wiersz: Float64Array; prawa: number }

export interface UkladRownan {
  /** Ile równań jest niezależnych. */
  rzad: () => number;
  /** Dokłada równanie. false = wynika z poprzednich i nic nowego nie wnosi. */
  dodaj: (r: Rownanie) => boolean;
  /** Największa sprzeczność wśród równań, które wynikają z pozostałych. */
  sprzecznosc: () => number;
  /** Rozwiązanie z zerem przy niewiadomych, których nic nie wiąże. */
  rozwiazanie: () => Float64Array;
}

const ZERO = 1e-9;

/** Eliminacja Gaussa-Jordana, w której równania dokłada się po jednym. @param zero jaka część największego wyrazu jest już tylko zaokrągleniem współczynników */
export function ukladRownan(n: number, zero = ZERO): UkladRownan {
  const schodki: { wiersz: Float64Array; prawa: number; kolumna: number }[] = [];
  let sprzecznosc = 0;
  return {
    rzad: () => schodki.length,
    sprzecznosc: () => sprzecznosc,
    dodaj: ({ wiersz, prawa }) => {
      const w = wiersz.slice();
      let b = prawa;
      const skala = w.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      for (const s of schodki) {
        const c = w[s.kolumna]!;
        if (c === 0) continue;
        for (let k = 0; k < n; k++) w[k]! -= c * s.wiersz[k]!;
        b -= c * s.prawa;
      }
      const kolumna = w.reduce((m, v, k) => (Math.abs(v) > Math.abs(w[m]!) ? k : m), 0);
      const p = w[kolumna]!;
      if (Math.abs(p) <= zero * skala) { sprzecznosc = Math.max(sprzecznosc, Math.abs(b)); return false; }
      for (let k = 0; k < n; k++) w[k]! /= p;
      b /= p;
      for (const s of schodki) {
        const c = s.wiersz[kolumna]!;
        if (c === 0) continue;
        for (let k = 0; k < n; k++) s.wiersz[k]! -= c * w[k]!;
        s.prawa -= c * b;
      }
      schodki.push({ wiersz: w, prawa: b, kolumna });
      return true;
    },
    rozwiazanie: () => {
      const x = new Float64Array(n);
      for (const s of schodki) x[s.kolumna] = s.prawa;
      return x;
    },
  };
}

export interface PretLancucha { od: number; do: number; L: number; wzdluz: Plaski; poprzek: Plaski }

/** Pręt się nie wydłuża, chyba że go ogrzano. */
export function rownaniePreta(n: number, p: PretLancucha, wydluzenie = 0): Rownanie {
  const wiersz = new Float64Array(n);
  for (const [w, znak] of [[p.od, -1], [p.do, 1]] as const) for (const k of [0, 1] as const) wiersz[2 * w + k]! += znak * p.wzdluz[k];
  return { wiersz, prawa: wydluzenie };
}

/** Podpora trzyma węzeł w tym kierunku albo przesuwa go o `oIle`. */
export function rownaniePodpory(n: number, wezel: number, kierunek: Plaski, oIle = 0): Rownanie {
  const wiersz = new Float64Array(n);
  wiersz.set(kierunek, 2 * wezel);
  return { wiersz, prawa: oIle };
}

/** Ruch łańcucha: przesunięcia węzłów i kąty obrotu prętów ψ, zgodnie z zegarem. Pręt poza łańcuchem ma zero. */
export interface RuchLancucha { wezly: Plaski[]; psi: number[] }

export function ruchLancucha(u: Float64Array, prety: readonly (PretLancucha & { wLancuchu: boolean })[]): RuchLancucha {
  // Zaokrąglenia nie są ruchem, a w tabeli wyglądałyby jak liczby.
  const skala = u.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const czyste = (v: number) => bezResztek(v, skala);
  const wezly = Array.from({ length: u.length / 2 }, (_, w): Plaski => [czyste(u[2 * w]!), czyste(u[2 * w + 1]!)]);
  return { wezly, psi: prety.map((p) => (p.wLancuchu ? czyste((iloczyn2(wezly[p.do]!, p.poprzek) - iloczyn2(wezly[p.od]!, p.poprzek)) / p.L) : 0)) };
}
