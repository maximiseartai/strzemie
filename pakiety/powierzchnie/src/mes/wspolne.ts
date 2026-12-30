/** To, co tarcza i płyta robią tak samo: czy stoją i jak rozkłada się reakcja wzdłuż podpory. */
import type { Wiez } from '@strzemie/silnik';
import type { Bok } from '../siatka/index.ts';
import type { Punkt } from '../schemat.ts';

export const sztywnoscWiezi = (w: Wiez): number => (w === 'wolny' ? 0 : w === 'zablokowany' ? Infinity : w.sztywnosc);

/**
 * Podpora słupem trzyma średnie przesunięcie sprężyną tyle razy sztywniejszą od samego betonu. Reakcja różni się wtedy od podpory
 * idealnie sztywnej w siódmej cyfrze.
 */
export const SZTYWNA = 1e6;

/** Jeden zablokowany kierunek: wiersz o trzech liczbach mówi, ile przesuwa się to miejsce przy każdym z trzech ruchów sztywnej bryły. */
export type Blokada = readonly [number, number, number];

/** Ruchy całej bryły, których nic nie blokuje. Beton jest jednym kawałkiem, więc innych mechanizmów nie ma. */
export function ruchyBezOporu(blokady: readonly Blokada[]): number[][] {
  // Eliminacja Gaussa z wyborem największego wyrazu. Kolumny bez wyrazu głównego to ruchy, które zostają.
  const m = blokady.map((b) => [...b]);
  const glowne: number[] = [];
  for (let r = 0; r < 3; r++) {
    let naj = { w: -1, k: -1, v: 1e-6 };
    for (let w = r; w < m.length; w++) for (let k = 0; k < 3; k++) if (!glowne.includes(k) && Math.abs(m[w]![k]!) > naj.v) naj = { w, k, v: Math.abs(m[w]![k]!) };
    if (naj.w < 0) break;
    [m[r], m[naj.w]] = [m[naj.w]!, m[r]!];
    const [glowny, wiersz] = [m[r]![naj.k]!, m[r]!];
    for (let k = 0; k < 3; k++) wiersz[k]! /= glowny;
    m.forEach((v, w) => { if (w !== r) { const c = v[naj.k]!; for (let k = 0; k < 3; k++) v[k]! -= c * wiersz[k]!; } });
    glowne.push(naj.k);
  }
  return [0, 1, 2].filter((k) => !glowne.includes(k)).map((wolny) => {
    const ruch = [0, 0, 0];
    ruch[wolny] = 1;
    glowne.forEach((k, r) => { ruch[k] = -m[r]![wolny]!; });
    return ruch;
  });
}

/** Wykres reakcji wzdłuż podpory. */
export interface RozkladReakcji {
  /** m od początku krawędzi. */
  s: Float64Array;
  /** kN/m w tych miejscach, liniowo pomiędzy nimi. Całka z wykresu to dokładnie reakcja. */
  q: Float64Array;
}

/**
 * Z sił w węzłach robi wykres na metr: siła węzła dzieli się przez długość, którą on obsługuje.
 * @param sila siła w węźle, @param srodki czy węzłami są też środki boków
 */
export function rozkladWzdluz(boki: readonly Bok[], sila: (wezel: number) => number, srodki: boolean): RozkladReakcji {
  const n = boki.length + 1;
  const [s, q, l] = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
  boki.forEach((b, i) => {
    s[i] = b.od;
    s[i + 1] = b.do;
    const pol = srodki ? sila(b.srodek) / 2 : 0;
    if (i === 0) q[0] = sila(b.a);
    q[i]! += pol;
    q[i + 1] = sila(b.b) + pol;
    l[i]! += (b.do - b.od) / 2;
    l[i + 1]! += (b.do - b.od) / 2;
  });
  for (let i = 0; i < n; i++) q[i]! /= l[i]!;
  return { s, q };
}

/**
 * Ścina ząbki wykresu, które biorą się z nierównych trójkątów przy krawędzi. Nacisk przechodzi tylko do sąsiada, więc suma zostaje ta sama.
 */
export function bezZabkow({ s, q }: RozkladReakcji): RozkladReakcji {
  const n = s.length;
  const l = Float64Array.from(s, (_, i) => ((s[i + 1] ?? s[i]!) - (s[i - 1] ?? s[i]!)) / 2);
  const w = q.slice();
  for (let raz = 0; raz < 3; raz++) {
    const z = w.slice();
    for (let i = 1; i < n; i++) {
      const przeplyw = Math.min(l[i - 1]!, l[i]!) * 0.25 * (z[i - 1]! - z[i]!);
      w[i - 1]! -= przeplyw / l[i - 1]!;
      w[i]! += przeplyw / l[i]!;
    }
  }
  return { s, q: w };
}

/** Miejsce, w którym działa wypadkowa sił równoległych. */
export function srodekSil(sily: readonly { x: number; y: number; F: number }[]): Punkt {
  let [F, x, y, W, sx, sy] = [0, 0, 0, 0, 0, 0];
  for (const v of sily) {
    F += v.F; x += v.F * v.x; y += v.F * v.y;
    const w = Math.abs(v.F);
    W += w; sx += w * v.x; sy += w * v.y;
  }
  // Gdy siły w sumie się znoszą, wypadkowej nie ma gdzie postawić. Zostaje środek podpory.
  return Math.abs(F) > 1e-6 * W && W > 0 ? { x: x / F, y: y / F } : W > 0 ? { x: sx / W, y: sy / W } : { x: sily[0]?.x ?? 0, y: sily[0]?.y ?? 0 };
}
