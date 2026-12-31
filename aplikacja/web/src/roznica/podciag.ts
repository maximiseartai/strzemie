/**
 * Żebro 2 × 5 m na podciągu i podciąg, który się pod nim ugina. Liczby bez płyty są te same co w research/23, rozdział 7. Płyta dochodzi do
 * podciągu z obu stron na szerokość współpracującą z 5.3.2.1.
 */
import {
  geometriaPrzekroju, nowyProjekt, przygotujRachunek, przypadkiBelki, RODZAJE_PODPOR, sztywnoscPodciagu, zbudujModel, zlozStan, type Projekt, type Rachunek,
} from '@strzemie/silnik';
import { element, wymagane } from '@strzemie/silnik/krotki';

export const ROZPIETOSC_ZEBRA = 5;
export const ROZPIETOSC_PODCIAGU = 6;
export const PLYTA = 100;
export const [H_MIN, H_MAX, H_KROK] = [300, 1500, 50];
/** Wyższa belka bywa szersza. Te same pary co w badaniu: 300 × 500, 350 × 600, 400 × 900 i 400 × 1500. */
export const szerokoscPodciagu = (h: number): number => (h <= 500 ? 300 : h <= 700 ? 350 : 400);

export function zebro(k: number | null): Projekt {
  const p = nowyProjekt();
  const L = 2 * ROZPIETOSC_ZEBRA;
  const wzor = wymagane(p.belka.podpory[0], 'podpora nowej belki');
  return {
    ...p, nazwa: 'Żebro na podciągu',
    belka: {
      dlugosc: L,
      podpory: [{ id: 'A', x: 0 }, { id: 'B', x: ROZPIETOSC_ZEBRA }, { id: 'C', x: L }].map(({ id, x }, i) => ({
        ...wzor, id, x, ...(i === 1 && { szerokosc: 300, zespolona: true }),
        wiezy: i === 1 && k !== null ? { ...RODZAJE_PODPOR.sprezysta.wiezy, pion: { sztywnosc: k } } : RODZAJE_PODPOR[i === 0 ? 'przegubowaNieprzesuwna' : 'przegubowaPrzesuwna'].wiezy,
      })),
    },
    zbrojenie: {
      ...p.zbrojenie,
      prety: (['dol', 'gora'] as const).map((s) => ({ id: `${s}-1`, polozenie: s, warstwa: 1, liczba: 4, srednica: 16, odX: 0, doX: L })),
      strzemiona: [{ id: 's-1', odX: 0, doX: L, srednica: 8, ramiona: 2, rozstaw: 150 }],
    },
    obciazenia: p.obciazenia.map((o) => (o.rodzaj === 'liniowe' ? { ...o, x2: L } : o)),
  };
}

/** Szerokość współpracująca z 5.3.2.1(3): podciągi stoją co rozpiętość żebra, a l₀ to rozpiętość podciągu. */
export function szerokoscZPlyta(bw: number): number {
  const [bi, l0] = [(ROZPIETOSC_ZEBRA * 1000 - bw) / 2, ROZPIETOSC_PODCIAGU * 1000];
  return bw + 2 * Math.min(0.2 * bi + 0.1 * l0, 0.2 * l0, bi);
}

export interface Podciag { h: number; plyta: boolean }

export function sztywnosc({ h, plyta }: Podciag): number {
  const b = szerokoscPodciagu(h);
  const { cala } = sztywnoscPodciagu({ b, h, rozpietosc: ROZPIETOSC_PODCIAGU, miejsce: ROZPIETOSC_PODCIAGU / 2 }, zbudujModel(zebro(null)).beton28.Ecm);
  if (!plyta) return cala;
  const teowy = geometriaPrzekroju({ ksztalt: 'teowy', bw: b, h, bf: szerokoscZPlyta(b), hf: PLYTA, polka: 'gora' });
  return (cala * teowy.I) / geometriaPrzekroju({ ksztalt: 'prostokat', b, h }).I;
}

/** Robot i kartka podają moment w osi podpory, więc scena też, choć Strzemię wymiaruje żebro na mniejszy moment w licu. */
export const W_OSI = { nadPodpora: 'os' } as const;

export interface Scena {
  rachunek: Rachunek;
  nadPodciagiem: number;
  wPrzesle: number;
  /** O ile podciąg ugina się pod żebrem od obciążeń bez współczynników, mm. */
  ugiecie: number;
}

export function policzScene(k: number | null): Scena {
  const projekt = zebro(k);
  const rachunek = wymagane(przygotujRachunek(projekt), 'rachunek żebra');
  const przypadki = przypadkiBelki(zbudujModel(projekt));
  const { R } = wymagane(zlozStan(przypadki, przypadki.map(() => 1)).reakcje[1], 'reakcja podciągu');
  const sgn = wymagane(rachunek.obwiednia(W_OSI), 'obwiednia momentów');

  return { rachunek, nadPodciagiem: Math.max(0, -sgn.Mmin.reduce((m, v, i) => (Math.abs(element(rachunek.x, i) - ROZPIETOSC_ZEBRA) < 1e-9 ? Math.min(m, v) : m), 0)), wPrzesle: Math.max(...sgn.Mmax), ugiecie: k === null ? 0 : (R / k) * 1000 };
}
