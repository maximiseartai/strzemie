/**
 * Kształt pręta jako dane: odcinki i kąty, z których powstaje rysunek, i długość, na którą trzeba go uciąć.
 * Kodów kształtu z PN-EN ISO 3766 nie podajemy, bo tablicy 5 tej normy nikt u nas nie sprawdził.
 */
import type { Punkt } from '../przekroj/geometria.ts';

/** Zakończenie, które owija się wokół pręta podłużnego. */
export interface Hak {
  /** Stopnie. */
  kat: number;
  /** Odcinek prosty za łukiem, mm. */
  prosty: number;
}

export interface Ksztalt {
  /** Wymiary po zewnętrznej krawędzi pręta, mm, w kolejności od jednego końca do drugiego. */
  odcinki: number[];
  /** O ile pręt skręca między odcinkami, stopnie. Zawsze w tę samą stronę. O jeden mniej niż odcinków. */
  katy: number[];
  haki: { poczatek: Hak | null; koniec: Hak | null };
  /** Średnica trzpienia, wokół którego się go gnie, mm. */
  srednicaGiecia: number;
  srednicaOkregu?: number;
}

const rad = (stopnie: number): number => (stopnie * Math.PI) / 180;

/** Najmniejsza średnica gięcia, 8.3, tablica 8.1N. */
export const srednicaGiecia = (srednica: number): number => (srednica <= 16 ? 4 : 7) * srednica;

/** Hak strzemienia: 135° i za łukiem co najmniej 5 średnic i 50 mm, rys. 8.5. */
export const hakStrzemienia = (srednica: number): Hak => ({ kat: 135, prosty: Math.max(5 * srednica, 50) });

export const prosty = (dlugosc: number, srednica: number): Ksztalt =>
  ({ odcinki: [dlugosc], katy: [], haki: { poczatek: null, koniec: null }, srednicaGiecia: srednicaGiecia(srednica) });

/** Długość w osi pręta, mm. W łuku pręt jest krótszy niż dwa wymiary zewnętrzne, które się w narożu spotykają. */
export function dlugoscPreta({ odcinki, katy, haki, srednicaGiecia: trzpien, srednicaOkregu }: Ksztalt, srednica: number): number {
  const r = trzpien / 2;
  const luk = (kat: number) => rad(kat) * (r + srednica / 2);

  if (srednicaOkregu !== undefined) return [haki.poczatek, haki.koniec].reduce((s, h) => s + (h ? luk(h.kat) + h.prosty : 0), Math.PI * (srednicaOkregu - srednica));
  const wNarozu = (kat: number) => luk(kat) - 2 * (r + srednica) * Math.tan(rad(kat) / 2);
  // Hak zaczyna się tam, gdzie pręt najdalej wystaje, więc wymiar zewnętrzny obejmuje jego promień.
  const zHakiem = (h: Hak | null) => (h ? luk(h.kat) - (r + srednica) + h.prosty : 0);
  return odcinki.reduce((s, o) => s + o, 0) + katy.reduce((s, k) => s + wNarozu(k), 0) + zHakiem(haki.poczatek) + zHakiem(haki.koniec);
}

/** O ile wymiar zewnętrzny ramienia zagiętego pod kątem prostym jest większy od przyrostu długości pręta, mm. */
export const potracenie90 = (srednica: number): number =>
  -dlugoscPreta({ ...prosty(0, srednica), odcinki: [0, 0], katy: [90] }, srednica);

const PROSTY_ZA_LUKIEM_SREDNIC = 5;

export const wGore10 = (mm: number): number => Math.ceil(mm / 10 - 1e-6) * 10;

export const wDol10 = (mm: number): number => Math.floor(mm / 10 + 1e-6) * 10;

export const najkrotszeRamie = (srednica: number): number => wGore10(srednicaGiecia(srednica) / 2 + (1 + PROSTY_ZA_LUKIEM_SREDNIC) * srednica);

export const ramieKotwiace = (srednica: number, zakotwienie: number, naProsto: number): number => Math.max(najkrotszeRamie(srednica), wGore10(zakotwienie - naProsto + potracenie90(srednica)));

const wDol5 = (mm: number): number => Math.floor(mm / 5 + 1e-6) * 5;

/** Zamknięte strzemię z osi podanych w narożach. Haki spotykają się w pierwszym narożu. */
export function strzemieZamkniete(naroza: readonly Punkt[], srednica: number): Ksztalt {
  const n = naroza.length;
  const bok = (i: number) => {
    const [a, b] = [naroza[i % n]!, naroza[(i + 1) % n]!];
    return { dlugosc: Math.hypot(b.y - a.y, b.z - a.z), kierunek: Math.atan2(b.y - a.y, b.z - a.z) };
  };
  const skret = (i: number) => {
    const roznica = Math.abs(bok(i).kierunek - bok(i + n - 1).kierunek) % (2 * Math.PI);
    return Math.min(roznica, 2 * Math.PI - roznica);
  };
  const doKrawedzi = (i: number) => (srednica / 2) * Math.tan(skret(i % n) / 2);
  const hak = hakStrzemienia(srednica);
  return {
    odcinki: naroza.map((_, i) => wDol5(bok(i).dlugosc + doKrawedzi(i) + doKrawedzi(i + 1))),
    katy: naroza.slice(1).map((_, i) => Math.round((skret(i + 1) * 180) / Math.PI)),
    haki: { poczatek: hak, koniec: hak }, srednicaGiecia: srednicaGiecia(srednica),
  };
}

export function strzemieOkragle(srednicaOkregu: number, srednica: number): Ksztalt {
  const hak = hakStrzemienia(srednica);

  return { odcinki: [], katy: [], haki: { poczatek: hak, koniec: hak }, srednicaGiecia: srednicaGiecia(srednica), srednicaOkregu: wDol5(srednicaOkregu) };
}

const BOKI_OKREGU = 60;

function punktyOkregu(srednica: number, hak: Hak | null): { x: number; y: number }[] {
  const r = srednica / 2;
  const naOkregu = (i: number) => ({ x: r * Math.sin((2 * Math.PI * i) / BOKI_OKREGU), y: r * Math.cos((2 * Math.PI * i) / BOKI_OKREGU) });
  const koniecHaka = (strona: 1 | -1) => ({ x: (strona * (hak?.prosty ?? 0)) / Math.SQRT2, y: r - (hak?.prosty ?? 0) / Math.SQRT2 });

  return [koniecHaka(-1), ...Array.from({ length: BOKI_OKREGU + 1 }, (_, i) => naOkregu(i)), koniecHaka(1)];
}

/**
 * Łamana do narysowania, mm. Pierwszy odcinek zaczyna się w (0, 0), a pręt skręca w lewo. Haki są zagięte do środka.
 * @param start kierunek pierwszego odcinka, stopnie, 0 = w prawo. Strzemię narysowane tak, jak stoi w belce, zaczyna się w dół: -90
 */
export function punktyKsztaltu({ odcinki, katy, haki, srednicaOkregu }: Ksztalt, start = 0): { x: number; y: number }[] {
  if (srednicaOkregu !== undefined) return punktyOkregu(srednicaOkregu, haki.poczatek);

  const punkty = [{ x: 0, y: 0 }];
  let kierunek = rad(start);
  const idz = (dlugosc: number) => {
    const p = punkty.at(-1)!;
    punkty.push({ x: p.x + dlugosc * Math.cos(kierunek), y: p.y + dlugosc * Math.sin(kierunek) });
  };
  if (haki.poczatek) {
    const k = kierunek + Math.PI - rad(haki.poczatek.kat);
    punkty[0] = { x: haki.poczatek.prosty * Math.cos(k), y: haki.poczatek.prosty * Math.sin(k) };
    punkty.push({ x: 0, y: 0 });
  }
  odcinki.forEach((o, i) => {
    idz(o);
    kierunek += rad(katy[i] ?? 0);
  });
  if (haki.koniec) {
    kierunek += rad(haki.koniec.kat);
    idz(haki.koniec.prosty);
  }
  return punkty;
}
