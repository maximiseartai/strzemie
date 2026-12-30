// Trzy wzory żelbetowe rozpoznawane po samych stałych: 0,26 w A_s,min, 100·ρ·f_ck pod potęgą 1/3 w V_Rd,c i 2,25 w f_bd.
// Pytanie nie brzmi „czy rachunek się zgadza”, tylko „czy do wzoru wstawiono właściwą wielkość”.
import { betonKlasy, KLASY_BETONU } from '@strzemie/silnik';
import { policz } from './przelicz.ts';
import { wszystkie, type Wezel } from './wyrazenia.ts';

/** Co praca mówi o materiałach: klasy betonu z opisu i to, jak często pada każda wytrzymałość obliczeniowa stali. */
export interface Materialy { klasy: Set<string>; stal: Map<number, number> }
export interface UwagaNormy { wzor: string; jest: string; powinno: string }

const FYK = [220, 240, 355, 400, 410, 420, 490, 500, 550, 600];
const GAMMA_S = 1.15, GAMMY_C = [1.4, 1.5];
const bliskie = (a: number, b: number, tol: number): boolean => Math.abs(a / b - 1) < tol;
const pl = (x: number, miejsc = 2): string => Number(x.toFixed(miejsc)).toString().replace('.', ',');

export function materialyPracy(teksty: string[]): Materialy {
  const klasy = new Set<string>(), stal = new Map<number, number>();
  for (const t of teksty) {
    for (const m of t.matchAll(/C\s?(\d\d)\s?\/\s?(\d\d)/g)) { const k = `C${m[1]}/${m[2]}`; if ((KLASY_BETONU as readonly string[]).includes(k)) klasy.add(k); }
    for (const m of t.matchAll(/\d{3}[.,]\d+|\b\d{3}\b/g)) {
      const v = parseFloat(m[0].replace(',', '.')), fyk = FYK.find((f) => bliskie(v, f / GAMMA_S, 0.0008));
      if (fyk) stal.set(fyk, (stal.get(fyk) ?? 0) + 1);
    }
  }
  return { klasy, stal };
}

interface Czynniki { gora: Wezel[]; dol: Wezel[] }
function czynniki(w: Wezel): Czynniki {
  if (w.k === 'jednostka') return czynniki(w.l);
  if (w.k === '*') { const a = czynniki(w.l), b = czynniki(w.r); return { gora: [...a.gora, ...b.gora], dol: [...a.dol, ...b.dol] }; }
  if (w.k === '/') { const a = czynniki(w.l), b = czynniki(w.r); return { gora: [...a.gora, ...b.dol], dol: [...a.dol, ...b.gora] }; }
  return { gora: [w], dol: [] };
}
const wartosci = (w: Wezel[]): number[] => w.flatMap((q) => (q.k === 'liczba' ? [q.v] : []));
/** Iloczyny, które nie są częścią większego iloczynu. */
const iloczyny = (w: Wezel): Czynniki[] => {
  const wew = new Set(wszystkie(w).flatMap((q) => (q.k === '*' || q.k === '/' ? [q.l, q.r] : q.k === 'jednostka' ? [q.l] : [])));
  return wszystkie(w).filter((q) => (q.k === '*' || q.k === '/') && !wew.has(q)).map(czynniki);
};

/** A_s,min = 0,26·f_ctm/f_yk·b·d, wzór 9.1N. W mianowniku stoi wytrzymałość charakterystyczna, ta sama co w reszcie pracy. */
function zbrojenieMinimalne({ gora, dol }: Czynniki, m: Materialy): UwagaNormy | null {
  // 0,26 bywa też wysokością użyteczną, więc obok musi stać f_ctm, a nie pierwiastek ze wzoru na zbrojenie
  if (!wartosci(gora).includes(0.26) || !wartosci(gora).some((v) => v >= 1.5 && v <= 5.5) || gora.some((q) => q.k === '-')) return null;
  const f = wartosci(dol).find((v) => v > 180 && v < 620);
  if (!f) return null;
  const zFyd = FYK.find((k) => bliskie(f, k / GAMMA_S, 0.002) && !FYK.includes(f));
  if (zFyd) return { wzor: 'A_s,min (9.1N)', jest: `w mianowniku ${pl(f)}, czyli f_yd`, powinno: `f_yk = ${zFyd}` };
  const glowna = [...m.stal].sort((a, b) => b[1] - a[1])[0];
  if (FYK.includes(f) && glowna && glowna[1] >= 3 && glowna[0] !== f && !m.stal.get(f)) {
    return { wzor: 'A_s,min (9.1N)', jest: `f_yk = ${f}`, powinno: `${glowna[0]}, bo w reszcie pracy f_yd = ${pl(glowna[0] / GAMMA_S)}` };
  }
  return null;
}

/** V_Rd,c = C·k·(100·ρ·f_ck)^(1/3)·b·d, wzór 6.2.a. k = 1 + √(200/d) ≤ 2 z tym samym d, które stoi dalej. */
function scinanieBezStrzemion({ gora, dol }: Czynniki): UwagaNormy | null {
  if (wartosci(dol).some((x) => !GAMMY_C.includes(x))) return null; // 2d/a przy przebiciu
  const p = gora.find((q) => q.k === '^' && bliskie(policz(q.r).v, 1 / 3, 0.02) && wartosci(czynniki(q.l).gora).includes(100));
  if (!p) return null;
  const v = wartosci(gora), k = v.find((x) => x > 1.05 && x <= 2.5);
  const wymiary = v.filter((x) => x !== k && x !== 1 && x !== 2 && ((x >= 0.05 && x <= 3 && x !== 0.12 && x !== 0.18) || (x >= 50 && x <= 3000)));
  if (!k || wymiary.length < 2) return null;
  const zD = wymiary.map((x) => ({ d: x < 5 ? x * 1000 : x })).map(({ d }) => ({ d, k: Math.min(2, 1 + Math.sqrt(200 / d)) }));
  if (zD.some((q) => bliskie(k, q.k, 0.012))) return null;
  const d = zD.at(-1)!; // …·b_w·d: wysokość użyteczna stoi na końcu
  return { wzor: 'V_Rd,c (6.2.a)', jest: `k = ${pl(k, 3)}`, powinno: `${pl(d.k, 3)} przy d = ${pl(d.d, 0)} mm` };
}

/** f_bd = 2,25·η1·η2·f_ctd, wzór 8.2. f_ctd liczy się z f_ctk,0,05, a nie ze średniej f_ctm. */
function przyczepnosc({ gora, dol }: Czynniki, m: Materialy): UwagaNormy | null {
  const v = wartosci(gora);
  if (!v.includes(2.25) || dol.length || gora.length > 5 || !m.klasy.size) return null;
  const f = v.find((x) => x !== 2.25 && x > 0.75 && x !== 1 && x < 5);
  if (!f) return null;
  // tablica 3.1 podaje wytrzymałości z jednym miejscem po przecinku i takie wartości trafiają do prac
  const klasy = [...m.klasy].map((k) => betonKlasy(k as Parameters<typeof betonKlasy>[0])).map(({ fctm, fctk005 }) => ({ fctm: Math.round(fctm * 10) / 10, fctk005: Math.round(fctk005 * 10) / 10 }));
  const pasuje = (z: (b: (typeof klasy)[number]) => number, gammy: number[]) => klasy.find((b) => gammy.some((g) => bliskie(f, z(b) / g, 0.012)));
  if (pasuje((b) => b.fctk005, GAMMY_C) || pasuje((b) => 0.7 * b.fctm, GAMMY_C)) return null;
  const srednia = pasuje((b) => b.fctm, [1, ...GAMMY_C]);
  if (srednia) return { wzor: 'f_bd (8.2)', jest: `f_ctd = ${pl(f)}, policzone z f_ctm`, powinno: `${pl(srednia.fctk005 / 1.5)} z f_ctk,0,05 = ${pl(srednia.fctk005, 1)}` };
  const bezGammy = pasuje((b) => b.fctk005, [1]);
  return bezGammy ? { wzor: 'f_bd (8.2)', jest: `f_ctk,0,05 = ${pl(f)} bez współczynnika γ_c`, powinno: pl(bezGammy.fctk005 / 1.5) } : null;
}

export function sprawdzNorme(w: Wezel, m: Materialy): UwagaNormy[] {
  return iloczyny(w).flatMap((c) => [zbrojenieMinimalne(c, m), scinanieBezStrzemion(c), przyczepnosc(c, m)].flatMap((u) => (u ? [u] : [])));
}
