import { bezResztek, najwiekszyModul } from '@strzemie/uklady';

export interface PunktM {
  xM: number;
  yM: number;
}

export interface SilaWPunkcie extends PunktM {
  PkN: number;
  katStopnie: number;
}

export interface SkladoweSily {
  poziomoKN: number;
  pionowoKN: number;
  momentKNm: number;
}

export type RodzajWypadkowej = 'sila' | 'para' | 'rownowaga';

export interface WypadkowaSil {
  sily: SkladoweSily[];
  razem: SkladoweSily;
  rodzaj: RodzajWypadkowej;
  WkN: number;
  katStopnie: number;
  ramieM: number;
  najblizejA: PunktM;
}

const NA_RADIANY = Math.PI / 180;

const NIC = 1e-9;

export function skladoweSily({ PkN, katStopnie, xM, yM }: SilaWPunkcie, A: PunktM): SkladoweSily {
  const kat = katStopnie * NA_RADIANY;
  const [poziomoKN, pionowoKN] = [bezResztek(PkN * Math.cos(kat), PkN), bezResztek(PkN * Math.sin(kat), PkN)];

  return { poziomoKN, pionowoKN, momentKNm: poziomoKN * (yM - A.yM) - pionowoKN * (xM - A.xM) };
}

const suma = (liczby: readonly number[]): number => {
  const razem = liczby.reduce((s, v) => s + v, 0);

  return Math.abs(razem) <= NIC * najwiekszyModul(liczby) ? 0 : razem;
};

export function wypadkowaSil(zadane: readonly SilaWPunkcie[], A: PunktM): WypadkowaSil {
  const sily = zadane.map((s) => skladoweSily(s, A));
  const razem = { poziomoKN: suma(sily.map((s) => s.poziomoKN)), pionowoKN: suma(sily.map((s) => s.pionowoKN)), momentKNm: suma(sily.map((s) => s.momentKNm)) };
  const WkN = Math.hypot(razem.poziomoKN, razem.pionowoKN);
  const rodzaj = WkN > 0 ? 'sila' : razem.momentKNm === 0 ? 'rownowaga' : 'para';
  const naKwadrat = rodzaj === 'sila' ? razem.momentKNm / WkN ** 2 : 0;

  return {
    sily, razem, rodzaj, WkN, katStopnie: Math.atan2(razem.pionowoKN, razem.poziomoKN) / NA_RADIANY || 0, ramieM: rodzaj === 'sila' ? Math.abs(razem.momentKNm) / WkN : 0,
    najblizejA: { xM: A.xM - naKwadrat * razem.pionowoKN || 0, yM: A.yM + naKwadrat * razem.poziomoKN || 0 },
  };
}

type Wektor = readonly [number, number];

export interface Wykreslnie {
  wielobokSil: Wektor[];
  biegun: Wektor;
  sznur: { od: PunktM; kierunek: Wektor; do: PunktM | null }[];
  naWypadkowej: PunktM | null;
}

const iloczynWektorowy = ([a, b]: Wektor, [c, d]: Wektor): number => a * d - b * c;

const odejmij = ([a, b]: Wektor, [c, d]: Wektor): Wektor => [a - c, b - d];

const sinusKata = (p: Wektor, q: Wektor): number => Math.abs(iloczynWektorowy(p, q)) / (Math.hypot(...p) * Math.hypot(...q) || 1);

function przeciecie(p: PunktM, u: Wektor, q: PunktM, v: Wektor): PunktM {
  const t = iloczynWektorowy([q.xM - p.xM, q.yM - p.yM], v) / iloczynWektorowy(u, v);

  return { xM: p.xM + t * u[0], yM: p.yM + t * u[1] };
}

const KIERUNKOW_BIEGUNA = 24;

const ODLEGLOSCI_BIEGUNA = [0.6, 0.9, 1.3] as const;

function wielobokSil(sily: readonly SkladoweSily[]): Wektor[] {
  const wierzcholki: Wektor[] = [[0, 0]];

  for (const { poziomoKN, pionowoKN } of sily) {
    const [x, y] = wierzcholki.at(-1)!;
    wierzcholki.push([x + poziomoKN, y + pionowoKN]);
  }

  return wierzcholki;
}

function najlepszyBiegun(wierzcholki: readonly Wektor[], sily: readonly SkladoweSily[]): Wektor {
  const [xs, ys] = [wierzcholki.map(([x]) => x), wierzcholki.map(([, y]) => y)];
  const srodek: Wektor = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const rozmiar = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));

  const kandydaci = ODLEGLOSCI_BIEGUNA.flatMap((o) => Array.from({ length: KIERUNKOW_BIEGUNA }, (_, i): Wektor => {
    const kat = (2 * Math.PI * (i + 0.5)) / KIERUNKOW_BIEGUNA;

    return [srodek[0] + o * rozmiar * Math.cos(kat), srodek[1] + o * rozmiar * Math.sin(kat)];
  }));

  const najostrzej = (biegun: Wektor): number => {
    const promienie = wierzcholki.map((q) => odejmij(q, biegun));
    const zSilami = sily.flatMap(({ poziomoKN, pionowoKN }, i) => [sinusKata(promienie[i]!, [poziomoKN, pionowoKN]), sinusKata(promienie[i + 1]!, [poziomoKN, pionowoKN])]);

    return Math.min(...zSilami, sinusKata(promienie[0]!, promienie.at(-1)!) || 1);
  };

  return kandydaci.reduce((a, b) => (najostrzej(b) > najostrzej(a) + NIC ? b : a));
}

export function wykreslnie(zadane: readonly SilaWPunkcie[]): Wykreslnie | null {
  const dzialajace = zadane.filter((s) => s.PkN > 0);

  if (dzialajace.length === 0) return null;
  const sily = dzialajace.map((s) => skladoweSily(s, s));
  const wierzcholki = wielobokSil(sily);
  const biegun = najlepszyBiegun(wierzcholki, sily);
  const promienie = wierzcholki.map((q) => odejmij(q, biegun));
  const zalamania: PunktM[] = [{ xM: dzialajace[0]!.xM, yM: dzialajace[0]!.yM }];

  for (const [i, s] of dzialajace.entries()) if (i > 0) zalamania.push(przeciecie(zalamania.at(-1)!, promienie[i]!, s, [sily[i]!.poziomoKN, sily[i]!.pionowoKN]));

  const [pierwszy, ostatni] = [promienie[0]!, promienie.at(-1)!];

  return {
    wielobokSil: wierzcholki, biegun,
    sznur: promienie.map((kierunek, i) => ({ od: zalamania[Math.max(i - 1, 0)]!, kierunek, do: i > 0 && i < zalamania.length ? zalamania[i]! : null })),
    naWypadkowej: sinusKata(pierwszy, ostatni) < NIC ? null : przeciecie(zalamania[0]!, pierwszy, zalamania.at(-1)!, ostatni),
  };
}

export const bladWzglednyProcent = (zRysunku: number, zRachunku: number): number | null => (zRachunku === 0 ? null : (100 * Math.abs(zRysunku - zRachunku)) / Math.abs(zRachunku));
