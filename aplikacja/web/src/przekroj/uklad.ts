/** Zamiana przekroju w milimetrach na rysunek w pikselach. Czysta geometria, bez Reacta. */
import {
  geometriaPrzekroju, strzemionaPolek, strzemionaSrodnikow, zakresSrodnika, type Geometria, type Projekt, type Przekroj, type Punkt, type StrefaStrzemion,
} from '@strzemie/silnik';
import { wTrojke, wymagane } from '@strzemie/silnik/krotki';
import { ogranicz } from '../ogranicz.ts';

export interface Kolumna {
  od: number;
  do: number;
}

/** Położenie punktu przekroju na rysunku. */
export interface Rzut {
  /** px na mm. Jedna dla obu kierunków, bo przekrój jest w skali. */
  skala: number;
  /** Od spodu przekroju, mm. */
  y: (mm: number) => number;
  /**
   * Od osi symetrii, mm. Dodatnie z jest po lewej, bo tak widać powierzchnię cięcia na bryle: patrzymy na nią od końca belki.
   * Różnicę widać tylko w przekroju kątowym.
   */
  z: (mm: number) => number;
}

/** @param x0 miejsce osi z = 0, px. @param dol spód przekroju, px. */
export const utworzRzut = ({ skala, x0, dol }: { skala: number; x0: number; dol: number }): Rzut => ({ skala, y: (mm) => dol - mm * skala, z: (mm) => x0 - mm * skala });

/** `ukosny`: przekrój z liczbami przy narożach i τ, bo σ zmienia się też w poprzek i jedna kolumna by jej nie pokazała. `naprezenia`: przekrój, σ i τ. `pelny` dodaje odkształcenia i siły. `sam`: tylko przekrój, więc może być większy. */
export type ZakresRysunku = 'naprezenia' | 'pelny' | 'sam' | 'ukosny';

export interface Uklad extends Rzut {
  szerokosc: number;
  wysokosc: number;
  przekroj: Kolumna;
  epsilon: Kolumna;
  sigma: Kolumna;
  tau: Kolumna;
  sily: Kolumna;
  gora: number;
  dol: number;
  /** Połowa narysowanej szerokości środnika i półki, px. */
  polSrodnika: number;
  polPolki: number;
  /** Czy półka nie mieści się w skali i jest na rysunku urwana. */
  urwana: boolean;
}

/** Miejsce na wymiar h z lewej i d z prawej strony przekroju. */
const MARGINES = 18;
/** Miejsce na liczbę przy narożu, z każdej strony. */
const PRZY_NAROZU = 44;
const ODSTEP = 6;
const NAD = 38;
const POD = 42;


/** Podział miejsca obok przekroju. Kolumna, której nie ma, ma zero. */
const KOLUMNY: Record<ZakresRysunku, Record<'epsilon' | 'sigma' | 'tau' | 'sily', number>> = {
  naprezenia: { epsilon: 0, sigma: 1, tau: 1, sily: 0 },
  pelny: { epsilon: 0.9, sigma: 1.1, tau: 0.9, sily: 1.1 },
  sam: { epsilon: 0.9, sigma: 1.1, tau: 0.9, sily: 1.1 },
  ukosny: { epsilon: 0, sigma: 0, tau: 1, sily: 0 },
};
/** Największa część szerokości, którą zajmuje przekrój. */
const NA_PRZEKROJ: Record<ZakresRysunku, number> = { naprezenia: 0.5, pelny: 0.42, sam: 0.5, ukosny: 0.74 };

export function utworzUklad(p: Przekroj, szerokosc: number, zakres: ZakresRysunku = 'pelny'): Uklad {
  const najwyzej = Math.round(ogranicz(szerokosc * (zakres === 'naprezenia' || zakres === 'ukosny' ? 0.65 : 0.55), [140, 200]));
  // Urywamy tylko górną półkę teowego, bo jest nią strop. Pozostałe kształty mają własne, skończone wymiary i rysujemy je całe.
  const strop = p.ksztalt === 'teowy' && p.polka === 'gora';
  const { od: zLewa, do: zPrawa } = geometriaPrzekroju(p).szerokoscCalkowita;
  const bPolki = zPrawa - zLewa;
  const bSrodnika = p.ksztalt === 'teowy' ? p.bw : bPolki;
  const margines = zakres === 'ukosny' ? PRZY_NAROZU : MARGINES;
  const potrzebna = (najwyzej / p.h) * bPolki + 2 * margines;
  const kolumna = ogranicz(potrzebna, [0.4 * szerokosc, NA_PRZEKROJ[zakres] * szerokosc]);
  const naBeton = kolumna - 2 * margines;
  // Szeroką półkę urywamy, żeby środnik ze zbrojeniem pozostał czytelny.
  const skala = Math.min(najwyzej / p.h, strop ? (naBeton * 0.6) / bSrodnika : naBeton / bPolki);

  const gora = NAD;
  const dol = gora + p.h * skala;

  const udzialy = KOLUMNY[zakres];
  const widoczne = Object.values(udzialy).filter((u) => u > 0);
  const naUdzial = (szerokosc - kolumna - ODSTEP * (widoczne.length + 1)) / widoczne.reduce((s, u) => s + u, 0);
  let x = kolumna + 2 * ODSTEP;
  const nastepna = (udzial: number): Kolumna => {
    const k = { od: x, do: x + udzial * naUdzial };
    if (udzial > 0) x = k.do + ODSTEP;
    return k;
  };
  return {
    ...utworzRzut({ skala, x0: kolumna / 2 + ((zLewa + zPrawa) / 2) * skala, dol }),
    szerokosc,
    wysokosc: dol + POD,
    przekroj: { od: 0, do: kolumna },
    epsilon: nastepna(udzialy.epsilon),
    sigma: nastepna(udzialy.sigma),
    tau: nastepna(udzialy.tau),
    sily: nastepna(udzialy.sily),
    gora,
    dol,
    polSrodnika: (bSrodnika * skala) / 2,
    polPolki: Math.min((bPolki * skala) / 2, naBeton / 2),
    urwana: bPolki * skala > naBeton + 0.5,
  };
}

const n = (v: number): string => String(Math.round(v * 100) / 100);
const punkt = (x: number, y: number): string => `${n(x)} ${n(y)}`;

/** Zamknięta linia przez punkty przekroju. */
export const wielokat = (punkty: readonly Punkt[], u: Rzut): string => `M${punkty.map((q) => punkt(u.z(q.z), u.y(q.y))).join('L')}Z`;

/** Cały beton w skali. Otwór biegnie w przeciwną stronę niż obrys, więc zostaje pusty. */
export const obrysWSkali = ({ obrys, otwor }: Pick<Geometria, 'obrys' | 'otwor'>, r: Rzut): string => wielokat(obrys, r) + (otwor ? wielokat(otwor.toReversed(), r) : '');

/** Strzemiona środników bez haków, do małych rysunków. */
export const strzemionaWSkali = (g: Geometria, r: Rzut, otulina: number, srednica: number): string =>
  strzemionaSrodnikow(g, otulina + srednica / 2).map((naroza) => wielokat(naroza, r)).join('');

/** Zbrojenie w poprzek półek: zamknięte strzemię albo prosty pręt przy zewnętrznej krawędzi. */
export function zbrojeniePolek(g: Geometria, r: Rzut, { polki, otulina }: Projekt['zbrojenie']): string {
  if (!polki) return '';
  return strzemionaPolek(g, otulina + polki.srednica / 2).map((naroza, i) => {
    if (polki.zamkniete) return wielokat(naroza, r);
    const [dolny, gorny, naprzeciw] = wTrojke([0, 1, 2], (o) => wymagane(naroza[o], 'naroże strzemienia'));
    const y = r.y((wymagane(g.polki[i], 'półka').strona === 'dol' ? dolny : gorny).y);
    return `M${punkt(r.z(gorny.z), y)}L${punkt(r.z(naprzeciw.z), y)}`;
  }).join('');
}

/** Obrys betonu. Urwany koniec półki to linia łamana, zgodnie z rysunkiem technicznym. */
export function obrysBetonu(p: Przekroj, u: Uklad): string {
  const x0 = u.z(0);
  const s = u.polSrodnika;
  if (p.ksztalt === 'prostokat') {
    return `M${punkt(x0 - s, u.dol)}V${n(u.gora)}H${n(x0 + s)}V${n(u.dol)}Z`;
  }
  if (p.ksztalt !== 'teowy') {
    return obrysWSkali(geometriaPrzekroju(p), u);
  }
  const f = u.polPolki;
  const koniec = (x: number, od: number, dokad: number): string => {
    if (!u.urwana) return `L${punkt(x, od)}L${punkt(x, dokad)}`;
    const srodek = (od + dokad) / 2;
    const k = Math.sign(dokad - od) * Math.min(Math.abs(dokad - od) / 4, 4);
    return `L${punkt(x, od)}L${punkt(x, srodek - k)}L${punkt(x + 3, srodek - k / 3)}L${punkt(x - 3, srodek + k / 3)}L${punkt(x, srodek + k)}L${punkt(x, dokad)}`;
  };
  const styk = p.polka === 'gora' ? u.y(p.h - p.hf) : u.y(p.hf);
  const [srodnik, polka] = p.polka === 'gora' ? [u.dol, u.gora] : [u.gora, u.dol];
  return `M${punkt(x0 - s, srodnik)}L${punkt(x0 - s, styk)}${koniec(x0 - f, styk, polka)}${koniec(x0 + f, polka, styk)}L${punkt(x0 + s, styk)}L${punkt(x0 + s, srodnik)}Z`;
}

/**
 * Strzemię jako jeden pręt: hak, obieg wokół rdzenia, drugi hak. Oba haki obejmują pręt narożny pod kątem 135°.
 * Promień osi to 2,5 średnicy (trzpień 4φ), prosty koniec haka ma 10 średnic.
 */
export function sciezkaStrzemienia(p: Przekroj, u: Uklad, otulina: number, srednica: number): string {
  if (p.ksztalt !== 'prostokat' && p.ksztalt !== 'teowy') return strzemionaWSkali(geometriaPrzekroju(p), u, otulina, srednica);
  const os = otulina + srednica / 2;
  const bw = p.ksztalt === 'prostokat' ? p.b : p.bw;
  const [lewa, prawa] = [u.z(bw / 2 - os), u.z(-bw / 2 + os)];
  const [gora, dol] = [u.y(p.h - os), u.y(os)];
  const rdzen = Math.min(prawa - lewa, dol - gora);
  if (rdzen <= 0) return '';
  const r = Math.min(2.5 * srednica * u.skala, rdzen / 2);
  const hak = Math.min(10 * srednica * u.skala, rdzen * 0.45) * Math.SQRT1_2;
  const c = r * Math.SQRT1_2;
  const [ox, oy] = [prawa - r, gora + r];
  const luk = (x: number, y: number): string => `A${n(r)} ${n(r)} 0 0 1 ${punkt(x, y)}`;
  return [
    `M${punkt(ox - c - hak, oy - c + hak)}L${punkt(ox - c, oy - c)}${luk(ox, gora)}`,
    luk(prawa, oy),
    `V${n(dol - r)}${luk(prawa - r, dol)}`,
    `H${n(lewa + r)}${luk(lewa, dol - r)}`,
    `V${n(gora + r)}${luk(lewa + r, gora)}`,
    `H${n(ox)}${luk(prawa, oy)}${luk(ox + c, oy + c)}`,
    `L${punkt(ox + c - hak, oy + c + hak)}`,
  ].join('');
}

/** Ramiona wewnętrzne strzemion wieloramiennych, położenia w mm od osi symetrii. */
export function ramionaWewnetrzne(p: Przekroj, { otulina, srednica, ramiona }: Pick<Projekt['zbrojenie'], 'otulina'> & Pick<StrefaStrzemion, 'srednica' | 'ramiona'>): number[] {
  const { srodniki, h } = geometriaPrzekroju(p);
  return srodniki.flatMap((s) => {
    const { od, do: dokad } = zakresSrodnika({ ...s, bDol: s.b, bGora: s.b }, h, 0, otulina + srednica / 2);
    return Array.from({ length: Math.max(ramiona - 2, 0) }, (_, i) => od + ((dokad - od) * (i + 1)) / (ramiona - 1));
  });
}

/** Pole między osią zerową a wykresem po jednej stronie: -1 = ściskanie (w lewo), 1 = rozciąganie (w prawo). */
export function poleWykresu(
  punkty: readonly { y: number; v: number }[], u: Uklad, zero: number, pxNaJednostke: number, strona: 1 | -1,
): string {
  const wartosci = punkty.map((p) => (p.v * strona > 0 ? p.v : 0));
  const pierwszy = wartosci.findIndex((v) => v !== 0);
  if (pierwszy === -1) return '';
  // Po jednym sąsiednim punkcie z zerem, żeby pole kończyło się na osi, a nie biegło wzdłuż niej.
  const od = Math.max(pierwszy - 1, 0);
  const dokad = Math.min(wartosci.findLastIndex((v) => v !== 0) + 2, punkty.length);
  const linia = punkty.slice(od, dokad).map((p, i) => punkt(zero + wymagane(wartosci[od + i], 'wartość') * pxNaJednostke, u.y(p.y))).join('L');
  return `M${punkt(zero, u.y(wymagane(punkty[od], 'punkt wykresu').y))}L${linia}L${punkt(zero, u.y(wymagane(punkty[dokad - 1], 'punkt wykresu').y))}Z`;
}

/** Skala pozioma wykresu, w której mieszczą się obie strony. `zero` leży w danym ułamku szerokości kolumny. */
export function skalaWykresu(k: Kolumna, { ulamekZera, sciskanie, rozciaganie }: { ulamekZera: number; sciskanie: number; rozciaganie: number }): { zero: number; px: number } {
  const szer = k.do - k.od;
  const px = Math.min(
    (szer * ulamekZera) / Math.max(sciskanie, Number.MIN_VALUE),
    (szer * (1 - ulamekZera)) / Math.max(rozciaganie, Number.MIN_VALUE),
  );
  return { zero: k.od + szer * ulamekZera, px: Number.isFinite(px) ? px : 0 };
}
