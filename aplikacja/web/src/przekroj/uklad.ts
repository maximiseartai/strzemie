/** Zamiana przekroju w milimetrach na rysunek w pikselach. Czysta geometria, bez Reacta. */
import { geometriaPrzekroju, strzemionaSrodnikow, zakresSrodnika, type Przekroj, type Punkt } from '@strzemie/silnik';

export interface Kolumna {
  od: number;
  do: number;
}

export interface Uklad {
  szerokosc: number;
  wysokosc: number;
  /** px na mm. Jedna dla obu kierunków, bo przekrój jest w skali. */
  skala: number;
  /** Od spodu przekroju, mm. */
  y: (mm: number) => number;
  /** Od osi symetrii, mm. */
  z: (mm: number) => number;
  przekroj: Kolumna;
  epsilon: Kolumna;
  sigma: Kolumna;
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
const ODSTEP = 6;
const NAD = 38;
const POD = 42;

const ogranicz = (v: number, min: number, max: number): number => Math.min(Math.max(v, min), max);

/** `zakres`: sam rysunek z naprężeniami albo także odkształcenia i siły. Prostszy ma mniej kolumn, więc przekrój jest większy. */
export function utworzUklad(p: Przekroj, szerokosc: number, zakres: 'naprezenia' | 'pelny' = 'pelny'): Uklad {
  const prosty = zakres === 'naprezenia';
  const pole = Math.round(ogranicz(szerokosc * (prosty ? 0.65 : 0.55), 140, 200));
  // Urywamy tylko półkę teowego, bo jest nią strop. Pozostałe kształty mają własne, skończone wymiary i rysujemy je całe.
  const { od: zLewa, do: zPrawa } = geometriaPrzekroju(p).szerokoscCalkowita;
  const bPolki = zPrawa - zLewa;
  const bSrodnika = p.ksztalt === 'teowy' ? p.bw : bPolki;
  const zSrodka = (zLewa + zPrawa) / 2;
  const potrzebna = (pole / p.h) * bPolki + 2 * MARGINES;
  const kolumna = ogranicz(potrzebna, 0.4 * szerokosc, (prosty ? 0.66 : 0.5) * szerokosc);
  const naBeton = kolumna - 2 * MARGINES;
  // Szeroką półkę urywamy, żeby środnik ze zbrojeniem pozostał czytelny.
  const skala = Math.min(pole / p.h, (p.ksztalt === 'teowy' ? naBeton * 0.6 : naBeton) / bSrodnika);

  const wys = p.h * skala;
  const gora = NAD + (pole - wys) / 2;
  const dol = gora + wys;
  const srodek = kolumna / 2;
  const reszta = szerokosc - kolumna - 3 * ODSTEP;
  const e0 = kolumna + ODSTEP;
  const s0 = prosty ? kolumna + 3 * ODSTEP : e0 + reszta * 0.3 + ODSTEP;
  const f0 = prosty ? Math.min(szerokosc, s0 + 110) + ODSTEP : s0 + reszta * 0.36 + ODSTEP;
  return {
    szerokosc,
    wysokosc: NAD + pole + POD,
    skala,
    y: (mm) => dol - mm * skala,
    z: (mm) => srodek + (mm - zSrodka) * skala,
    przekroj: { od: 0, do: kolumna },
    epsilon: { od: e0, do: s0 - ODSTEP },
    sigma: { od: s0, do: f0 - ODSTEP },
    sily: { od: f0, do: szerokosc },
    gora,
    dol,
    polSrodnika: (bSrodnika * skala) / 2,
    polPolki: Math.min((bPolki * skala) / 2, naBeton / 2),
    urwana: bPolki * skala > naBeton + 0.5,
  };
}

const n = (v: number): string => String(Math.round(v * 100) / 100);
const punkt = (x: number, y: number): string => `${n(x)} ${n(y)}`;

const wielokat = (punkty: readonly Punkt[], u: Uklad): string => `M${punkty.map((q) => punkt(u.z(q.z), u.y(q.y))).join('L')}Z`;

/** Obrys betonu. Urwany koniec półki to linia łamana, zgodnie z rysunkiem technicznym. */
export function obrysBetonu(p: Przekroj, u: Uklad): string {
  const x0 = u.z(0);
  const s = u.polSrodnika;
  if (p.ksztalt === 'prostokat') {
    return `M${punkt(x0 - s, u.dol)}V${n(u.gora)}H${n(x0 + s)}V${n(u.dol)}Z`;
  }
  if (p.ksztalt !== 'teowy') {
    const { obrys, otwor } = geometriaPrzekroju(p);
    // Otwór biegnie w przeciwną stronę niż obrys, więc zostaje pusty.
    return wielokat(obrys, u) + (otwor ? wielokat(otwor.toReversed(), u) : '');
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
  const os = otulina + srednica / 2;
  if (p.ksztalt !== 'prostokat' && p.ksztalt !== 'teowy') {
    return strzemionaSrodnikow(geometriaPrzekroju(p), os).map((naroza) => wielokat(naroza, u)).join('');
  }
  const bw = p.ksztalt === 'prostokat' ? p.b : p.bw;
  const [lewa, prawa] = [u.z(-bw / 2 + os), u.z(bw / 2 - os)];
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
export function ramionaWewnetrzne(p: Przekroj, otulina: number, srednica: number, ramiona: number): number[] {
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
  const linia = punkty.slice(od, dokad).map((p, i) => punkt(zero + wartosci[od + i]! * pxNaJednostke, u.y(p.y))).join('L');
  return `M${punkt(zero, u.y(punkty[od]!.y))}L${linia}L${punkt(zero, u.y(punkty[dokad - 1]!.y))}Z`;
}

/** Skala pozioma wykresu, w której mieszczą się obie strony. `zero` leży w danym ułamku szerokości kolumny. */
export function skalaWykresu(k: Kolumna, ulamekZera: number, sciskanie: number, rozciaganie: number): { zero: number; px: number } {
  const szer = k.do - k.od;
  const px = Math.min(
    (szer * ulamekZera) / Math.max(sciskanie, Number.MIN_VALUE),
    (szer * (1 - ulamekZera)) / Math.max(rozciaganie, Number.MIN_VALUE),
  );
  return { zero: k.od + szer * ulamekZera, px: Number.isFinite(px) ? px : 0 };
}
