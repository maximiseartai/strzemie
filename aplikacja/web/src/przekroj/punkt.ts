/** Punkt w przekroju: gdzie wolno mu stać, w jakiej płaszczyźnie leży kostka, którędy pójdzie rysa i jak narysować koło Mohra. Bez Reacta. */
import { naprezeniaGlowne, type Geometria, type NaprezeniaGlowne, type Punkt, type StanPunktu } from '@strzemie/silnik';
import type { Rzut } from './uklad.ts';
import { ogranicz } from '../ogranicz.ts';

export type Pole = (p: Punkt) => StanPunktu;


/** Najbliższy punkt betonu. @param polowa najdalej od osi środnika, bo szeroką półkę rysunek urywa */
export function wBeton({ kawalki }: Pick<Geometria, 'kawalki'>, { y, z }: Punkt, polowa = Infinity): Punkt {
  const kandydaci = kawalki.map((k) => {
    const yk = ogranicz(y, [k.y0, k.y1]);
    const t = (yk - k.y0) / (k.y1 - k.y0);
    const [od, dokad] = [k.dol.od + (k.gora.od - k.dol.od) * t, k.dol.do + (k.gora.do - k.dol.do) * t];
    return { y: yk, z: ogranicz(z, [Math.max(od, -polowa), Math.min(dokad, polowa)]) };
  });
  const odleglosc = (p: Punkt) => Math.hypot(p.y - y, p.z - z);
  return kandydaci.reduce((a, b) => (odleglosc(b) < odleglosc(a) ? b : a));
}

/** Wysokość, na której σ zmienia znak, mm. null = na tej szerokości nie zmienia go nigdzie. */
export function osObojetna(pole: Pole, h: number, z: number): number | null {
  const [dol, gora] = [pole({ y: 0, z }).sigma, pole({ y: h, z }).sigma];
  return dol * gora < 0 ? (h * dol) / (dol - gora) : null;
}

/** Z tylu pikseli punkt przeskakuje na oś obojętną i na oś środnika. Dokładnie na nich wychodzą liczby ze wzorów. */
const PRZYCIAGANIE = 5;

/** Punkt wskazany na rysunku, px, w pełnych milimetrach. @param dokladnie bez przyciągania */
export function punktZEkranu(g: Geometria, pole: Pole, u: Rzut & { polPolki: number }, x: number, y: number, dokladnie: boolean): Punkt {
  const [x0, yDol] = [u.z(0), u.y(0)];
  const surowy = { y: Math.round((yDol - y) / u.skala), z: Math.round((x0 - x) / u.skala) || 0 };
  if (!dokladnie && Math.abs(surowy.z * u.skala) <= PRZYCIAGANIE) surowy.z = 0;
  const p = wBeton(g, surowy, u.polPolki / u.skala);
  const os = osObojetna(pole, g.h, p.z);
  return !dokladnie && os !== null && Math.abs(p.y - os) * u.skala <= PRZYCIAGANIE ? wBeton(g, { ...p, y: os }) : p;
}

/** Od czego zaczyna się oglądanie: ćwierć wysokości od rozciąganej krawędzi, bo tam jest i rozciąganie, i ścinanie. */
export const punktNaStart = ({ h }: Pick<Geometria, 'h'>, rozciaganaGora: boolean): Punkt => ({ y: Math.round(rozciaganaGora ? 0.75 * h : 0.25 * h), z: 0 });

export interface StanKostki extends NaprezeniaGlowne {
  sigma: number;
  /** Wielkość wypadkowego naprężenia stycznego, bez znaku. */
  tau: number;
  /** Skąd patrzymy na kostkę: z boku, gdy τ jest pionowe, a z góry, gdy poziome. Tylko skręcanie i siła boczna dają to drugie. */
  widok: 'boku' | 'gory';
}

/** Kostka leży w płaszczyźnie osi belki i wypadkowego τ. Kąt jest dodatni, gdy σ₁ wznosi się w prawo na rysunku kostki. */
export function stanKostki({ sigma, tau }: StanPunktu): StanKostki {
  const widok = Math.abs(tau.y) >= Math.abs(tau.z) ? 'boku' : 'gory';
  const wielkosc = Math.hypot(tau.y, tau.z);
  // Z góry w górę rysunku idzie się od patrzącego, czyli ku ujemnym z.
  const wGore = widok === 'boku' ? tau.y : -tau.z;
  return { ...naprezeniaGlowne(sigma, wGore < 0 ? -wielkosc : wielkosc), sigma, tau: wielkosc, widok };
}

export interface OdcinekRysy {
  /** Od miejsca kostki w prawo, px. */
  x: number;
  /** Od spodu przekroju, a z góry od osi środnika w dół rysunku, mm. */
  w: number;
  /** Czy σ₁ przekracza tu wytrzymałość na rozciąganie. */
  peka: boolean;
}

/** Krok wzdłuż rysy, px. */
const KROK = 2;
/** Rysa kończy się tam, gdzie σ₁ spada poniżej takiej części największego na tej wysokości lub szerokości. Dalej nic jej już nie otwiera. */
const KONIEC_RYSY = 0.03;

/**
 * Linia prostopadła do σ₁, przeprowadzona przez punkt w obie strony, aż wyjdzie z betonu albo z rysunku. Po takiej linii idzie rysa.
 * Pusta, gdy w tym punkcie nic betonu nie rozciąga.
 * Siły bierzemy z tego jednego przekroju, więc dalej od niego to przybliżenie.
 * @param polowa połowa szerokości rysunku, px
 */
export function liniaRysy(pole: Pole, punkt: Punkt, widok: StanKostki['widok'], [od, dokad]: readonly [number, number], { skala, polowa, fct }: { skala: number; polowa: number; fct: number }): OdcinekRysy[] {
  const zBoku = widok === 'boku';
  const wMiejscu = (w: number) => {
    const { sigma, tau } = pole(zBoku ? { y: w, z: punkt.z } : { y: punkt.y, z: w });
    const skladowa = zBoku ? tau.y : -tau.z;
    const wypadkowe = Math.hypot(tau.y, tau.z);
    return naprezeniaGlowne(sigma, skladowa < 0 ? -wypadkowe : wypadkowe);
  };
  const start = zBoku ? punkt.y : punkt.z;
  const prog = KONIEC_RYSY * Math.max(...Array.from({ length: 21 }, (_, i) => wMiejscu(od + ((dokad - od) * i) / 20).s1));
  if (wMiejscu(start).s1 <= prog) return [];
  /** W górę rysunku rośnie y, a z góry maleje z. */
  const wGore = zBoku ? 1 : -1;
  const polowka = (strona: 1 | -1): OdcinekRysy[] => {
    const punkty: OdcinekRysy[] = [];
    let [x, w] = [0, start];
    let kx = 0;
    let ky: number = strona;

    for (let i = 0; i < 400; i++) {
      const { kat, s1 } = wMiejscu(w);
      if (s1 < prog) break;
      punkty.push({ x, w, peka: s1 > fct });
      const a = (kat * Math.PI) / 180;
      // Kierunek nie ma zwrotu, więc bierzemy ten, który nie zawraca.
      const znak = -Math.sin(a) * kx + Math.cos(a) * ky < 0 ? -1 : 1;
      [kx, ky] = [-Math.sin(a) * znak, Math.cos(a) * znak];
      const [nx, nw] = [x + kx * KROK, w + (ky * wGore * KROK) / skala];
      if (Math.abs(nx) > polowa) break;
      if (nw < od || nw > dokad) {
        const t = ((nw < od ? od : dokad) - w) / (nw - w);
        const koniec = nw < od ? od : dokad;
        punkty.push({ x: x + (nx - x) * t, w: koniec, peka: wMiejscu(koniec).s1 > fct });
        break;
      }
      [x, w] = [nx, nw];
    }
    return punkty;
  };
  return [...polowka(-1).slice(1).reverse(), ...polowka(1)];
}

/** Zakres betonu nad i pod punktem albo po jego bokach, mm. Rysa nie wyjdzie poza niego. */
export function zakresBetonu({ kawalki }: Pick<Geometria, 'kawalki'>, { y, z }: Punkt, widok: StanKostki['widok']): readonly [number, number] {
  const naWysokosci = kawalki.map((k) => {
    const t = ogranicz((y - k.y0) / (k.y1 - k.y0), [0, 1]);
    return { k, od: k.dol.od + (k.gora.od - k.dol.od) * t, do: k.dol.do + (k.gora.do - k.dol.do) * t };
  });
  if (widok === 'gory') {
    const { od, do: dokad } = naWysokosci.filter(({ k, od: a, do: b }) => y >= k.y0 && y <= k.y1 && z >= a - 1e-6 && z <= b + 1e-6)
      .reduce((a, b) => (b.do - b.od > a.do - a.od ? b : a));
    return [od, dokad];
  }
  // Pochyły bok kończy beton wcześniej, ale rysunek z boku i tak pokazuje całą wysokość.
  const pasy = kawalki.filter((k) => z >= Math.min(k.dol.od, k.gora.od) - 1e-6 && z <= Math.max(k.dol.do, k.gora.do) + 1e-6);
  let [od, dokad] = [y, y];
  for (const k of pasy) if (k.y0 <= y && k.y1 >= y) [od, dokad] = [Math.min(od, k.y0), Math.max(dokad, k.y1)];
  for (let zmiana = true; zmiana;) {
    zmiana = false;
    for (const k of pasy) {
      if (k.y1 === od) [od, zmiana] = [k.y0, true];
      if (k.y0 === dokad) [dokad, zmiana] = [k.y1, true];
    }
  }
  return [od, dokad];
}

export interface KoloMohra {
  /** Środek i promień, px. Koło ma zawsze tę samą wielkość, a przesuwa się pod nim zero. */
  cx: number;
  cy: number;
  r: number;
  /** Oś τ, czyli σ = 0. */
  zero: number;
  /** Naprężenia na ściance prostopadłej do belki. Drugi koniec średnicy to ścianka równoległa. */
  scianka: { x: number; y: number };
  naprzeciw: { x: number; y: number };
  /** Miejsce wytrzymałości na rozciąganie na osi σ. null = daleko poza rysunkiem. */
  fct: number | null;
}

/**
 * Oś τ biegnie w dół, więc na kole obraca się w tę samą stronę co na kostce, tylko o kąt dwa razy większy.
 * null = brak naprężeń, więc koło jest punktem.
 */
export function koloMohra({ sigma, tau, kat, s1, s2 }: StanKostki, { fct, od, do: dokad, cy, r }: { fct: number; od: number; do: number; cy: number; r: number }): KoloMohra | null {
  const promien = (s1 - s2) / 2;
  if (promien < 0.005) return null;
  const cx = (od + dokad) / 2;
  const px = r / promien;
  const [dx, dy] = [(sigma / 2) * px, (kat < 0 ? -tau : tau) * px];
  const granica = cx + (fct - sigma / 2) * px;
  return {
    cx, cy, r, zero: cx - (sigma / 2) * px,
    scianka: { x: cx + dx, y: cy + dy }, naprzeciw: { x: cx - dx, y: cy - dy },
    fct: granica <= dokad - 2 ? granica : null,
  };
}

/**
 * Jedno zdanie pod rysunkiem. Wzory są na beton bez rys, więc tam, gdzie przekrój już pękł, mówi o tym wprost.
 * @param zarysowany czy rysa jest już w tym przekroju, prostopadła albo ukośna
 */
export function opisPunktu({ s1, s2 }: NaprezeniaGlowne, fct: number, zarysowany: boolean): string {
  const peka = s1 > fct;
  if (zarysowany) return peka ? 'Beton tu pękł. Takie naprężenia miałby, gdyby był cały.' : 'Przekrój jest zarysowany. Takie naprężenia miałby beton bez rys.';
  if (s1 < 0.005 && s2 > -0.005) return 'W tym punkcie beton nie pracuje.';
  if (peka) return 'Beton tu pęknie, bo σ₁ przekracza jego wytrzymałość na rozciąganie.';
  const procent = Math.round((100 * s1) / fct);
  return `Beton tu wytrzymuje: σ₁ to ${procent < 1 ? 'mniej niż 1' : procent}% jego wytrzymałości na rozciąganie.`;
}
