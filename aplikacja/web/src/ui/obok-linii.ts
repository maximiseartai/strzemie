import { PISMO, szerokoscTekstu, type PodpisWMiejscu } from './etykiety.ts';
import { LICZB_NA_ODCINEK, sasiedztwo, zajeteMiejsca, type Obszar, type Odcinki } from './sasiedztwo.ts';
import { wymagane } from '@strzemie/silnik/krotki';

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

const polePodpisu = (x: number, y: number, szerokosc: number, kotwica: PodpisWMiejscu['kotwica']): Obszar => {
  const x0 = kotwica === 'start' ? x : kotwica === 'end' ? x - szerokosc : x - szerokosc / 2;

  return { x0: x0 - ZAPAS, x1: x0 + szerokosc + ZAPAS, y0: y - WYSOKOSC_CYFR - ZAPAS, y1: y + ZAPAS };
};

function przecina({ x0, x1, y0, y1 }: Obszar, odcinki: Odcinki, nr: number): boolean {
  const i = nr * LICZB_NA_ODCINEK;
  const ax = wymagane(odcinki[i], 'odcinek wykresu');
  const ay = wymagane(odcinki[i + 1], 'odcinek wykresu');
  const dx = wymagane(odcinki[i + 2], 'odcinek wykresu') - ax;
  const dy = wymagane(odcinki[i + 3], 'odcinek wykresu') - ay;
  let wejscie = 0;
  let wyjscie = 1;

  if (Math.abs(dx) < 1e-9) {
    if (ax < x0 || ax > x1) return false;
  } else {
    const u = (x0 - ax) / dx;
    const v = (x1 - ax) / dx;
    wejscie = Math.max(wejscie, Math.min(u, v));
    wyjscie = Math.min(wyjscie, Math.max(u, v));
  }

  if (Math.abs(dy) < 1e-9) {
    if (ay < y0 || ay > y1) return false;
  } else {
    const u = (y0 - ay) / dy;
    const v = (y1 - ay) / dy;
    wejscie = Math.max(wejscie, Math.min(u, v));
    wyjscie = Math.min(wyjscie, Math.max(u, v));
  }

  return wejscie < wyjscie;
}

const strona = (ax: number, ay: number, bx: number, by: number, x: number, y: number): number => Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax));

function przecinajaSie(odcinki: Odcinki, nr: number, [px, py]: PunktRysunku, qx: number, qy: number): boolean {
  const i = nr * LICZB_NA_ODCINEK;
  const [ax, ay, bx, by] = [wymagane(odcinki[i], 'odcinek wykresu'), wymagane(odcinki[i + 1], 'odcinek wykresu'), wymagane(odcinki[i + 2], 'odcinek wykresu'), wymagane(odcinki[i + 3], 'odcinek wykresu')];

  return strona(ax, ay, bx, by, px, py) * strona(ax, ay, bx, by, qx, qy) < 0 && strona(px, py, qx, qy, ax, ay) * strona(px, py, qx, qy, bx, by) < 0;
}

const zOdcinkow = (odcinki: readonly OdcinekRysunku[]): Odcinki => Float64Array.from(odcinki.flat(2));

const LICZY_SIE_WYKRESOW = 2;

export function odcinkiKrzywych(krzywe: readonly Float64Array[]): Odcinki {
  const odcinki = new Float64Array(krzywe.reduce((ile, krzywa) => ile + Math.max(krzywa.length / 2 - 1, 0) * LICZB_NA_ODCINEK, 0));
  let i = 0;

  for (const krzywa of krzywe) {
    for (let j = 0; j + 3 < krzywa.length; j += 2) {
      odcinki[i++] = wymagane(krzywa[j], 'punkt krzywej');
      odcinki[i++] = wymagane(krzywa[j + 1], 'punkt krzywej');
      odcinki[i++] = wymagane(krzywa[j + 2], 'punkt krzywej');
      odcinki[i++] = wymagane(krzywa[j + 3], 'punkt krzywej');
    }
  }

  return odcinki;
}

export function rozstawObokLinii(podpisy: readonly PodpisPrzyLinii[], osiePretow: readonly OdcinekRysunku[], wykresy: Odcinki, stoja: readonly PodpisWMiejscu[] = []): ReadonlyMap<PodpisWMiejscu, PodpisWMiejscu> {
  const zajete = zajeteMiejsca();
  const miejsca = new Map<PodpisWMiejscu, PodpisWMiejscu>();
  const prety = zOdcinkow(osiePretow);
  const [obokPretow, obokWykresow] = [sasiedztwo(prety), sasiedztwo(wykresy)];

  for (const { x, y, tekst, kotwica } of stoja) zajete.zajmij(polePodpisu(x, y, szerokoscTekstu(tekst, PISMO), kotwica));

  const zaObcymPretem = (naOsi: PunktRysunku, { x0, x1, y0, y1 }: Obszar, swojPret: OdcinekRysunku): boolean => {
    const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2];
    const droga = { x0: Math.min(naOsi[0], x), x1: Math.max(naOsi[0], x), y0: Math.min(naOsi[1], y), y1: Math.max(naOsi[1], y) };

    return obokPretow.obok(droga, (nr) => osiePretow[nr] !== swojPret && przecinajaSie(prety, nr, naOsi, x, y));
  };

  const karaZaPrzeciecia = (pole: Obszar): number => {
    let [przecietych, wykresow] = [0, 0];

    obokPretow.obok(pole, (nr) => {
      if (przecina(pole, prety, nr)) przecietych++;

      return false;
    });
    obokWykresow.obok(pole, (nr) => przecina(pole, wykresy, nr) && ++wykresow === LICZY_SIE_WYKRESOW);

    return PRZECIECIE_PRETA * przecietych + PRZECIECIE_WYKRESU * wykresow;
  };

  for (const { podpis, naZewnatrz: [zx, zy], wzdluz: [wx, wy], naOsi, swojPret, tylkoNaPrecie = false } of podpisy.toSorted((a, b) => b.waga - a.waga)) {
    const [[ax, ay], [bx, by]] = swojPret;
    const najdalejWzdluz = tylkoNaPrecie ? Math.hypot(bx - ax, by - ay) / 2 : Infinity;
    const szerokosc = szerokoscTekstu(podpis.tekst, PISMO);
    let najlepszy: { x: number; y: number; pole: Obszar; kara: number } | null = null;

    for (const { dalej, bok, kara: odleglosc } of PRZESUNIECIA) {
      if (najlepszy && odleglosc >= najlepszy.kara) break;

      if (Math.abs(bok) > najdalejWzdluz) continue;
      const [x, y] = [podpis.x + zx * dalej + wx * bok, podpis.y + zy * dalej + wy * bok];
      const pole = polePodpisu(x, y, szerokosc, podpis.kotwica);

      if (!zajete.wolne(pole) || zaObcymPretem(naOsi, pole, swojPret)) continue;
      const kara = odleglosc + karaZaPrzeciecia(pole);

      if (!najlepszy || kara < najlepszy.kara) najlepszy = { x, y, pole, kara };
    }

    if (najlepszy) {
      zajete.zajmij(najlepszy.pole);
      miejsca.set(podpis, { ...podpis, x: najlepszy.x, y: najlepszy.y });
      continue;
    }

    const naPrecie = { ...podpis, x: naOsi[0], y: naOsi[1] + POL_CYFRY, kotwica: 'middle' as const };
    const pole = polePodpisu(naPrecie.x, naPrecie.y, szerokosc, naPrecie.kotwica);

    if (!zajete.wolne(pole)) continue;
    zajete.zajmij(pole);
    miejsca.set(podpis, naPrecie);
  }

  return miejsca;
}
