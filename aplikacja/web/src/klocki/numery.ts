/** Gdzie stoi numer klocka: na jego materiale, nie w wycięciu i nie na innym numerze. Bez Reacta. */
import { jestDwuteownikiem, konturyKlocka, ramkaKlocka, type Klocek, type Krawedz, type XY } from '@strzemie/silnik';
import type { Rzut } from './rzut.ts';
import { paryWKolo } from '@strzemie/silnik/krotki';
import { profilZTablic } from './uklad.ts';

/** Cięciwy łuku do sprawdzenia, po której stronie brzegu leży punkt. Numer i tak stoi kilka pikseli od brzegu. */
const CIECIW = 12;
const lamana = ({ a, luk }: Krawedz): XY[] => (luk
  ? Array.from({ length: CIECIW }, (_, i) => ({ x: luk.s.x + luk.r * Math.cos(luk.od + (luk.kat * i) / CIECIW), y: luk.s.y + luk.r * Math.sin(luk.od + (luk.kat * i) / CIECIW) })) : [a]);

/** Promień z punktu w prawo przecina brzeg nieparzystą liczbę razy, gdy punkt leży w środku. */
function wKlocku(k: Klocek, { x, y }: XY): boolean {
  let wewnatrz = false;
  for (const kontur of konturyKlocka(k)) {
    for (const [a, b] of paryWKolo(kontur.flatMap(lamana))) {
      if (a.y > y !== b.y > y && x < a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y)) wewnatrz = !wewnatrz;
    }
  }
  return wewnatrz;
}

/** Odsunięcie od brzegu opisanego prostokąta i najmniejsza odległość dwóch numerów, px. */
const OD_BRZEGU = 10;
const OD_SIEBIE = 16;

export function numery(klocki: readonly Klocek[], r: Rzut): { nr: number; x: number; y: number }[] {
  const wyciecia = klocki.filter((k) => k.odjety);
  const wynik: { nr: number; x: number; y: number }[] = [];
  klocki.forEach((k, i) => {
    const { x0, y0, x1, y1 } = ramkaKlocka(k);
    const [lewo, prawo, gora, dol] = [r.x(x0) + OD_BRZEGU, r.x(x1) - OD_BRZEGU, r.y(y1) + OD_BRZEGU, r.y(y0) - OD_BRZEGU];
    if (prawo < lewo - 4 || dol < gora - 6) return;
    const srodek = { x: (lewo + prawo) / 2, y: (gora + dol) / 2 };
    if (k.ksztalt.rodzaj === 'profil') {
      // Środek ceownika, kątownika i rury jest pusty, a w dwuteowniku biegnie tamtędy środnik.
      const obok = jestDwuteownikiem(profilZTablic(k.ksztalt.nazwa)) ? 14 : 0;
      const lezy = Math.abs(k.obrot % 180) === 90;
      wynik.push({ nr: i + 1, x: srodek.x + (lezy ? 0 : obok), y: srodek.y + (lezy ? obok : 0) });
      return;
    }
    const cwiartki = [0.25, 0.75].flatMap((t) => [0.5, 0.25, 0.75].map((u) => ({ x: lewo + (prawo - lewo) * t, y: gora + (dol - gora) * u })));
    const miejsca = [{ x: lewo, y: gora }, { x: prawo, y: gora }, { x: lewo, y: dol }, { x: prawo, y: dol }, ...cwiartki, srodek];
    const dobre = miejsca.find((m) => {
      const p = { x: (m.x - r.x(0)) / r.skala, y: (r.y(0) - m.y) / r.skala };
      return wKlocku(k, p) && (k.odjety || !wyciecia.some((w) => wKlocku(w, p))) && !wynik.some((q) => Math.hypot(q.x - m.x, q.y - m.y) < OD_SIEBIE);
    });
    wynik.push({ nr: i + 1, ...(dobre ?? srodek) });
  });
  return wynik;
}
