import { PISMO, szerokoscTekstu, type PodpisWMiejscu } from './etykiety.ts';

export type PunktRysunku = readonly [number, number];

export type OdcinekRysunku = readonly [PunktRysunku, PunktRysunku];

export interface PodpisPrzyLinii {
  podpis: PodpisWMiejscu;
  waga: number;
  naZewnatrz: PunktRysunku;
  wzdluz: PunktRysunku;
  naOsi: PunktRysunku;
  swojPret: OdcinekRysunku;
  tylkoNaPrecie?: boolean;
}

interface Prostokat {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

const ZAPAS = 3;

const WYSOKOSC_CYFR = 10;

const POL_CYFRY = 4;

const PRZECIECIE_PRETA = 6;

const PRZECIECIE_WYKRESU = 2;

const PX_NA_JEDEN_PUNKT_KARY = 10;

export const NAJDALEJ_OD_SWOJEGO_MIEJSCA = 30;

const NA_ZEWNATRZ = [0, 6, 12, 18, -8, -26] as const;

const NA_BOKI = [0, 7, -7, 14, -14, 21, -21, 28, -28] as const;

const PRZESUNIECIA = NA_ZEWNATRZ.flatMap((dalej) => NA_BOKI.map((bok) => ({ dalej, bok, kara: (Math.abs(dalej) + Math.abs(bok)) / PX_NA_JEDEN_PUNKT_KARY })))
  .filter(({ dalej, bok }) => Math.hypot(dalej, bok) <= NAJDALEJ_OD_SWOJEGO_MIEJSCA)
  .toSorted((a, b) => a.kara - b.kara);

function prostokat({ x, y, tekst, kotwica }: PodpisWMiejscu): Prostokat {
  const szerokosc = szerokoscTekstu(tekst, PISMO);
  const x0 = kotwica === 'start' ? x : kotwica === 'end' ? x - szerokosc : x - szerokosc / 2;

  return { x0: x0 - ZAPAS, x1: x0 + szerokosc + ZAPAS, y0: y - WYSOKOSC_CYFR - ZAPAS, y1: y + ZAPAS };
}

const zachodza = (a: Prostokat, b: Prostokat): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

function przecina({ x0, x1, y0, y1 }: Prostokat, [[ax, ay], [bx, by]]: OdcinekRysunku): boolean {
  let [wejscie, wyjscie] = [0, 1];

  for (const [p, d, od, dokad] of [[ax, bx - ax, x0, x1], [ay, by - ay, y0, y1]] as const) {
    if (Math.abs(d) < 1e-9) {
      if (p < od || p > dokad) return false;
      continue;
    }

    const [u, v] = [(od - p) / d, (dokad - p) / d];
    [wejscie, wyjscie] = [Math.max(wejscie, Math.min(u, v)), Math.min(wyjscie, Math.max(u, v))];
  }

  return wejscie < wyjscie;
}

const strona = ([[ax, ay], [bx, by]]: OdcinekRysunku, [x, y]: PunktRysunku): number => Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax));

const przecinajaSie = (a: OdcinekRysunku, b: OdcinekRysunku): boolean => strona(a, b[0]) * strona(a, b[1]) < 0 && strona(b, a[0]) * strona(b, a[1]) < 0;

const srodek = ({ x0, x1, y0, y1 }: Prostokat): PunktRysunku => [(x0 + x1) / 2, (y0 + y1) / 2];

export function rozstawObokLinii(podpisy: readonly PodpisPrzyLinii[], prety: readonly OdcinekRysunku[], wykresy: readonly OdcinekRysunku[], stoja: readonly PodpisWMiejscu[] = []): ReadonlyMap<PodpisWMiejscu, PodpisWMiejscu> {
  const zajete: Prostokat[] = stoja.map(prostokat);
  const miejsca = new Map<PodpisWMiejscu, PodpisWMiejscu>();

  for (const { podpis, naZewnatrz: [zx, zy], wzdluz: [wx, wy], naOsi, swojPret, tylkoNaPrecie = false } of podpisy.toSorted((a, b) => b.waga - a.waga)) {
    const [[ax, ay], [bx, by]] = swojPret;
    const najdalejWzdluz = tylkoNaPrecie ? Math.hypot(bx - ax, by - ay) / 2 : Infinity;
    let najlepszy: { podpis: PodpisWMiejscu; pole: Prostokat; kara: number } | null = null;

    for (const { dalej, bok, kara: odleglosc } of PRZESUNIECIA) {
      if (najlepszy && odleglosc >= najlepszy.kara) break;

      if (Math.abs(bok) > najdalejWzdluz) continue;
      const proba = { ...podpis, x: podpis.x + zx * dalej + wx * bok, y: podpis.y + zy * dalej + wy * bok };
      const pole = prostokat(proba);

      if (zajete.some((z) => zachodza(z, pole)) || prety.some((obcy) => obcy !== swojPret && przecinajaSie(obcy, [naOsi, srodek(pole)]))) continue;
      const kara = odleglosc + PRZECIECIE_PRETA * prety.filter((o) => przecina(pole, o)).length + PRZECIECIE_WYKRESU * Math.min(wykresy.filter((o) => przecina(pole, o)).length, 2);

      if (!najlepszy || kara < najlepszy.kara) najlepszy = { podpis: proba, pole, kara };
    }

    if (!najlepszy) {
      const naPrecie = { ...podpis, x: naOsi[0], y: naOsi[1] + POL_CYFRY, kotwica: 'middle' as const };
      const pole = prostokat(naPrecie);

      if (zajete.some((z) => zachodza(z, pole))) continue;
      najlepszy = { podpis: naPrecie, pole, kara: 0 };
    }

    zajete.push(najlepszy.pole);
    miejsca.set(podpis, najlepszy.podpis);
  }

  return miejsca;
}
