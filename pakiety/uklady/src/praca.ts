/**
 * Praca sił jednego stanu na odkształceniach drugiego: ∫ M̄·M/EI dx i to samo dla pozostałych sił, sprężyn, temperatury i osiadań.
 * To „mnożenie wykresów” z zajęć, tylko policzone dokładnie. Gdy pierwszy stan jest od siły równej 1, suma jest przemieszczeniem jej punktu,
 * a gdy oba są od więzi X = 1, współczynnikiem δ.
 */
import type { Policzony } from './wyniki.ts';
import { NA_PRZEDZIAL, WIELKOSCI, WSPOLCZYNNIKI, type Wielkosc } from './statyka/pret.ts';

export interface SkladnikiPracy {
  /** Od zginania w obu kierunkach, siły podłużnej, skręcania i ścinania, po prętach. */
  prety: { zginanie: number; podluzna: number; skrecanie: number; scinanie: number }[];
  /** Podpory, połączenia i łączniki sprężyste. */
  sprezyny: number;
  temperatura: number;
  osiadanie: number;
  razem: number;
}

/** ∫ p(t)·q(t) dt od 0 do h. */
function calka(W: Float64Array, a: number, U: Float64Array, b: number, h: number): number {
  let suma = 0;
  for (let i = 0; i < WSPOLCZYNNIKI; i++) {
    const p = W[a + i]!;
    if (p === 0) continue;
    for (let j = 0; j < WSPOLCZYNNIKI; j++) suma += (p * U[b + j]! * h ** (i + j + 1)) / (i + j + 1);
  }
  return suma;
}

const JEDNOSC = Float64Array.of(1, 0, 0, 0, 0, 0);

/** @param jednostkowy numer przypadku, którego siły pracują, @param rzeczywisty numer przypadku, którego odkształcenia bierzemy */
export function pracaWirtualna(wynik: Policzony, jednostkowy: number, rzeczywisty: number): SkladnikiPracy {
  const { model, stany, przedzialy, obciazenia: { granice, przypadki } } = wynik;
  const [A, B] = [stany[jednostkowy]!, stany[rzeczywisty]!];
  const { prety: cieplo, ruchPodpor } = przypadki[rzeczywisty]!;
  const miejsce = (q: Wielkosc) => WIELKOSCI.indexOf(q) * WSPOLCZYNNIKI;
  let [sprezyny, temperatura, osiadanie] = [0, 0, 0];
  const prety = model.prety.map(({ cechy: { EA, GJ }, podatnosc: c, konce }, nr) => {
    const s = { zginanie: 0, podluzna: 0, skrecanie: 0, scinanie: 0 };
    const g = granice[nr]!;
    const t = cieplo[nr];
    for (let j = 0; j < g.length - 1; j++) {
      const h = g[j + 1]! - g[j]!;
      const p = (przedzialy[nr]! + j) * NA_PRZEDZIAL;
      const razem = (a: Wielkosc, b: Wielkosc) => calka(A.W, p + miejsce(a), B.W, p + miejsce(b), h);
      s.zginanie += c.c11 * razem('M', 'M') + c.c22 * razem('Mbok', 'Mbok') + (c.c12 === 0 ? 0 : c.c12 * (razem('M', 'Mbok') + razem('Mbok', 'M')));
      s.podluzna += razem('N', 'N') / EA;
      s.skrecanie += razem('T', 'T') / GJ;
      if (c.s > 0 || c.sBok > 0) s.scinanie += c.s * razem('V', 'V') + c.sBok * razem('Vbok', 'Vbok');
      if (t) {
        const sama = (a: Wielkosc) => calka(A.W, p + miejsce(a), JEDNOSC, 0, h);
        temperatura += t.wydluzenie * sama('N') + t.krzywizna * sama('M') + t.krzywiznaBok * sama('Mbok');
      }
    }
    for (let k = 0; k < 12; k++) if (konce[k]! > 0 && konce[k]! < Infinity) sprezyny += (A.konce[12 * nr + k]! * B.konce[12 * nr + k]!) / konce[k]!;
    return s;
  });
  const wOsiach = (t: Float64Array, w: number, k: number): number => {
    const o = model.osieWezlow[w];
    const p = 6 * w + (k < 3 ? 0 : 3);
    const i = 3 * (k % 3);
    return o ? o[i]! * t[p]! + o[i + 1]! * t[p + 1]! + o[i + 2]! * t[p + 2]! : t[6 * w + k]!;
  };
  model.wezly.forEach((_, w) => {
    const wiezy = model.uklad.wezly[w]!.podpora?.wiezy;
    if (!wiezy) return;
    [wiezy.x, wiezy.y, wiezy.z, wiezy.wokolX, wiezy.wokolY, wiezy.wokolZ].forEach((v, k) => {
      if (v === 'wolny' || !model.ruchy[k]) return;
      const R = wOsiach(A.reakcje, w, k);
      if (typeof v === 'object') sprezyny += (R * wOsiach(B.reakcje, w, k)) / v.sztywnosc;
      if (ruchPodpor) osiadanie -= R * ruchPodpor[6 * w + k]!;
    });
  });
  model.laczniki.forEach(({ sztywnosci, b }, l) => sztywnosci.forEach((k, i) => {
    if (k > 0 && k < Infinity) {
      const o = model.osieWezlow[b];
      const sila = (t: Float64Array) => (o ? [0, 1, 2].reduce((s, j) => s + o[3 * (i % 3) + j]! * t[6 * l + (i < 3 ? 0 : 3) + j]!, 0) : t[6 * l + i]!);
      sprezyny += (sila(A.laczniki) * sila(B.laczniki)) / k;
    }
  }));
  const wPretach = prety.reduce((s, p) => s + p.zginanie + p.podluzna + p.skrecanie + p.scinanie, 0);
  return { prety, sprezyny, temperatura, osiadanie, razem: wPretach + sprezyny + temperatura + osiadanie };
}
