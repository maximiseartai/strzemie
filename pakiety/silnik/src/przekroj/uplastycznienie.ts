import { coZmienia, liczbyW } from '../co-zmienia.ts';
import { Liczba, podstaw, wpiszKrotko, type Czlon } from '../liczba.ts';
import { Z_MECHANIKI, type KrokZeZrodlem as Krok } from '../normy.ts';
import { miejscaDlaCyfr } from '../zapis.ts';
import type { PrzekrojZKlockow } from './klocki.ts';
import { suma, ZERO, type Calki } from './kontur.ts';
import { przekrojKlockow, type PrzekrojKlockow } from './naprezenia-klockow.ts';
import { calkiKomorki, type Obszar } from './pasma-klockow.ts';

const PODZIALOW = 60;

const BOCZNY_JAK_ZERO = 1e-6;

const N_MM_NA_KNM = 1e6;

export interface Uplastycznienie {
  osSprezystaMm: number;
  osPlastycznaMm: number;
  dolMm: number;
  goraMm: number;
  WelCm3: number;
  WplCm3: number;
  wspolczynnikKsztaltu: number;
  poleGoryMm2: number;
  ramieGoryMm: number;
  ramieDoluMm: number;
}

export type BrakUplastycznienia = 'zachodza' | 'ukosnie';

export type WynikUplastycznienia = { ok: true; wynik: Uplastycznienie } | { ok: false; powod: BrakUplastycznienia };

type PonizejLinii = (y: number) => Calki;

function ponizejLinii({ pasma }: Obszar): PonizejLinii {
  const narastajaco = [ZERO];

  for (const { komorki, y0, y1 } of pasma) narastajaco.push(komorki.reduce((c, k) => suma(c, calkiKomorki(k, y0, y1)), narastajaco.at(-1)!));

  return (y) => {
    const i = pasma.findIndex((p) => y < p.y1);

    if (i < 0) return narastajaco.at(-1)!;
    const { y0, komorki } = pasma[i]!;

    return y <= y0 ? narastajaco[i]! : komorki.reduce((c, k) => suma(c, calkiKomorki(k, y0, y)), narastajaco[i]!);
  };
}

function znajdzZero(rosnaca: (v: number) => number, od: number, dokad: number): number {
  let [a, b] = [od, dokad];

  for (let i = 0; i < PODZIALOW; i++) {
    const srodek = (a + b) / 2;

    if (rosnaca(srodek) < 0) a = srodek;
    else b = srodek;
  }

  return (a + b) / 2;
}

const zakresWysokosci = ({ pasma }: Obszar): [number, number] => [pasma[0]!.y0, pasma.at(-1)!.y1];

interface Rozlozony {
  wynik: Uplastycznienie;
  bocznyWplCm3: number;
}

function rozlozony(p: PrzekrojKlockow): Rozlozony {
  const [dolMm, goraMm] = zakresWysokosci(p.obszar);
  const ponizej = ponizejLinii(p.obszar);
  const calosc = ponizej(goraMm);
  const osPlastycznaMm = znajdzZero((y) => 2 * ponizej(y).A - calosc.A, dolMm, goraMm);
  const dol = ponizej(osPlastycznaMm);
  const gora = suma(calosc, dol, -1);
  const [WelCm3, WplCm3] = [p.Ix / Math.max(goraMm - p.y, p.y - dolMm) / 1e3, (gora.Sy - dol.Sy) / 1e3];

  return {
    bocznyWplCm3: (gora.Sx - dol.Sx) / 1e3,
    wynik: {
      osSprezystaMm: p.y, osPlastycznaMm, dolMm, goraMm, WelCm3, WplCm3, wspolczynnikKsztaltu: WplCm3 / WelCm3,
      poleGoryMm2: gora.A, ramieGoryMm: gora.Sy / gora.A - osPlastycznaMm, ramieDoluMm: osPlastycznaMm - dol.Sy / dol.A,
    },
  };
}

export function uplastycznienie(p: PrzekrojKlockow): WynikUplastycznienia {
  if (p.obszar.zachodza.length > 0 || p.obszar.wPustym.length > 0) return { ok: false, powod: 'zachodza' };
  const { wynik, bocznyWplCm3 } = rozlozony(p);

  if (Math.abs(p.Ixy) > BOCZNY_JAK_ZERO * p.Ix || Math.abs(bocznyWplCm3) > BOCZNY_JAK_ZERO * wynik.WplCm3) return { ok: false, powod: 'ukosnie' };

  return { ok: true, wynik };
}

export const momentPrzekroju = (WCm3: number, fMPa: number): number => (WCm3 * 1e3 * fMPa) / N_MM_NA_KNM;

export interface RdzenSprezysty {
  osMm: number;
  polowaMm: number;
  odMm: number;
  doMm: number;
}

const najdalejMm = (p: PrzekrojKlockow, { dolMm, goraMm }: Pick<Uplastycznienie, 'dolMm' | 'goraMm'>): number => Math.max(goraMm - p.y, p.y - dolMm);

function przyPolowie(p: PrzekrojKlockow, { dolMm, goraMm }: Pick<Uplastycznienie, 'dolMm' | 'goraMm'>): (polowaMm: number) => { osMm: number; WCm3: number } {
  const ponizej = ponizejLinii(p.obszar);
  const calosc = ponizej(goraMm);

  return (polowaMm) => {
    const osMm = znajdzZero((os) => {
      const [a, b] = [ponizej(os - polowaMm), ponizej(os + polowaMm)];

      return a.A - (calosc.A - b.A) - (b.Sy - a.Sy - os * (b.A - a.A)) / polowaMm;
    }, dolMm, goraMm);

    const [a, b] = [ponizej(osMm - polowaMm), ponizej(osMm + polowaMm)];

    return { osMm, WCm3: (calosc.Sy - b.Sy - a.Sy + (b.Iyy - a.Iyy - osMm * (b.Sy - a.Sy)) / polowaMm) / 1e3 };
  };
}

const rdzenOd = ({ dolMm, goraMm }: Pick<Uplastycznienie, 'dolMm' | 'goraMm'>, osMm: number, polowaMm: number): RdzenSprezysty => ({ osMm, polowaMm, odMm: Math.max(osMm - polowaMm, dolMm), doMm: Math.min(osMm + polowaMm, goraMm) });

export function rdzenSprezysty(p: PrzekrojKlockow, u: Uplastycznienie, fMPa: number, MKNm: number): RdzenSprezysty | null {
  const szukanyCm3 = (Math.abs(MKNm) * N_MM_NA_KNM) / fMPa / 1e3;

  if (szukanyCm3 > u.WplCm3 * (1 + 1e-9)) return null;

  if (szukanyCm3 >= u.WplCm3 * (1 - 1e-9)) return rdzenOd(u, u.osPlastycznaMm, 0);
  const calaMm = najdalejMm(p, u);

  if (szukanyCm3 <= u.WelCm3) return rdzenOd(u, p.y, calaMm * (u.WelCm3 / Math.max(szukanyCm3, 1e-12)));
  const stan = przyPolowie(p, u);
  const polowaMm = znajdzZero((polowa) => szukanyCm3 - stan(polowa).WCm3, 0, calaMm);

  return rdzenOd(u, stan(polowaMm).osMm, polowaMm);
}

export interface RdzenPrzyMomencie extends RdzenSprezysty {
  udzialM0: number;
}

export function rdzenieOdPlastycznego(p: PrzekrojKlockow, u: Uplastycznienie, ile: number): RdzenPrzyMomencie[] {
  const stan = przyPolowie(p, u);
  const calaMm = najdalejMm(p, u);

  return [{ ...rdzenOd(u, u.osPlastycznaMm, 0), udzialM0: 1 }, ...Array.from({ length: ile }, (_, i) => {
    const polowaMm = (calaMm * (i + 1)) / ile;
    const { osMm, WCm3 } = stan(polowaMm);

    return { ...rdzenOd(u, osMm, polowaMm), udzialM0: WCm3 / u.WplCm3 };
  })];
}

export const sigmaUplastyczniona = ({ osMm, polowaMm }: RdzenSprezysty, fMPa: number, MKNm: number) => (yMm: number): number => {
  const wzgledna = polowaMm === 0 ? Math.sign(yMm - osMm) : Math.min(Math.max((yMm - osMm) / polowaMm, -1), 1);

  return -Math.sign(MKNm) * fMPa * wzgledna || 0;
};

const cyfry = (liczba: Liczba): Czlon => wpiszKrotko(liczba, miejscaDlaCyfr(liczba.wartosc, 4, 4));

function skladniki({ klocki }: Pick<PrzekrojZKlockow, 'klocki'>): number[] {
  const p = przekrojKlockow(klocki);

  if (!p) return [];
  const { osSprezystaMm, osPlastycznaMm, dolMm, goraMm, poleGoryMm2, ramieGoryMm, ramieDoluMm } = rozlozony(p).wynik;

  return [p.Ix / 1e4, Math.max(goraMm - osSprezystaMm, osSprezystaMm - dolMm) / 10, (2 * poleGoryMm2) / 100, (osPlastycznaMm - dolMm) / 10, ramieGoryMm / 10, ramieDoluMm / 10];
}

const NAZWY_SKLADNIKOW = [['Moment bezwładności', 'cm⁴'], ['Odległość skrajnego włókna', 'cm'], ['Pole przekroju', 'cm²'], ['Wysokość osi plastycznej', 'cm'], ['Ramię górnej połówki', 'cm'], ['Ramię dolnej połówki', 'cm']] as const;

export function krokiUplastycznienia(przekroj: Pick<PrzekrojZKlockow, 'klocki' | 'material'>): Krok[] {
  const { klocki, material: { f } } = Liczba.dane(przekroj);
  const zrodla = coZmienia(przekroj, liczbyW(klocki), skladniki);
  const [I, zMax, A, osPlastyczna, gora, dol] = skladniki(przekroj).map((v, i) => Liczba.zRachunku(NAZWY_SKLADNIKOW[i]![0], v, NAZWY_SKLADNIKOW[i]![1], zrodla[i]!)) as [Liczba, Liczba, Liczba, Liczba, Liczba, Liczba];

  const Wel: Krok = { ...Z_MECHANIKI, symbol: 'W_{el}', nazwa: 'Wskaźnik sprężysty', opis: 'Z niego liczy się moment, przy którym płynie dopiero skrajne włókno.', wzor: 'W_{el} = \\frac{I_y}{z_{max}}', ...podstaw`\frac{${cyfry(I)}}{${cyfry(zMax)}}`, wynik: I.wartosc / zMax.wartosc, jednostka: 'cm³' };
  const Mel: Krok = { ...Z_MECHANIKI, symbol: 'M_{el}', nazwa: 'Moment sprężysty', opis: 'Do tej wartości cały przekrój jest sprężysty.', wzor: 'M_{el} = W_{el}\\,f', ...podstaw`\frac{${cyfry(Liczba.zKroku(Wel))} \cdot ${cyfry(f)}}{1000}`, wynik: momentPrzekroju(Wel.wynik, f.wartosc), jednostka: 'kNm' };
  const zpl: Krok = { ...Z_MECHANIKI, symbol: 'z_{pl}', nazwa: 'Oś plastyczna', opis: 'Gdy wszystko płynie, ściskanie i rozciąganie mają tę samą wartość f. Siła podłużna jest zerem, więc oś dzieli pole na dwie równe części. Liczy się ją od spodu.', wzor: 'A_1 = A_2 = \\frac{A}{2} \\;\\Rightarrow\\; z_{pl}', ...podstaw`\frac{A}{2} = \frac{${cyfry(A)}}{2} \;\Rightarrow\; ${cyfry(osPlastyczna)}`, wynik: osPlastyczna.wartosc, jednostka: 'cm' };
  const Wpl: Krok = { ...Z_MECHANIKI, symbol: 'W_{pl}', nazwa: 'Wskaźnik plastyczny', opis: 'Pole połówki razy odległość jej środka ciężkości od osi plastycznej, dla obu połówek.', wzor: 'W_{pl} = \\frac{A}{2}\\,(e_1 + e_2)', ...podstaw`\frac{${cyfry(A)}}{2} \cdot (${cyfry(gora)} + ${cyfry(dol)})`, wynik: (A.wartosc / 2) * (gora.wartosc + dol.wartosc), jednostka: 'cm³' };
  const M0: Krok = { ...Z_MECHANIKI, symbol: 'M_0', nazwa: 'Moment graniczny', opis: 'Inaczej moment plastyczny M_pl. Więcej ten przekrój nie przeniesie.', wzor: 'M_0 = W_{pl}\\,f', ...podstaw`\frac{${cyfry(Liczba.zKroku(Wpl))} \cdot ${cyfry(f)}}{1000}`, wynik: momentPrzekroju(Wpl.wynik, f.wartosc), jednostka: 'kNm' };
  const k: Krok = { ...Z_MECHANIKI, symbol: 'k', nazwa: 'Współczynnik kształtu', opis: 'Zapas od pierwszego płynięcia do zniszczenia. Prostokąt ma 1,5, a dwuteownik około 1,15, bo prawie cały jego materiał leży przy krawędziach.', wzor: 'k = \\frac{M_0}{M_{el}} = \\frac{W_{pl}}{W_{el}}', ...podstaw`\frac{${cyfry(Liczba.zKroku(Wpl))}}{${cyfry(Liczba.zKroku(Wel))}}`, wynik: Wpl.wynik / Wel.wynik, jednostka: '' };

  return [Wel, Mel, zpl, Wpl, M0, k];
}
