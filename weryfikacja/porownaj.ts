/**
 * Porównuje silnik z wartościami odniesienia z bibliotek Pythona.
 *
 *   npx tsx weryfikacja/porownaj.ts                 cały zestaw
 *   npx tsx weryfikacja/porownaj.ts --belka L047    jedna belka, wszystkie porównania
 *   npx tsx weryfikacja/porownaj.ts --stal wzmocniona    M_Rd ze stalą o gałęzi wznoszącej
 *
 * Kod wyjścia: 0 = wszystko w tolerancji, 1 = przekroczenie albo wielkość bez ani jednego porównania, 2 = nie da się porównać.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as silnik from '@strzemie/silnik';
import type { Analiza, Model, Projekt, Tablica, WynikAnalizy } from '@strzemie/silnik';

/**
 * Tolerancje ustalone 30.12.2026, przed powstaniem wyników silnika. Liczą się poza przedziałem wariantów odniesienia.
 * Wariant to założenie, którego norma nie rozstrzyga (np. beton w miejscu prętów wycięty albo nie), więc każda wartość między
 * wariantami jest poprawna. Rozrzut bibliotek przy tych samych założeniach jest w odniesienie/zgodnosc.json.
 */
export const TOLERANCJE = {
  'położenie prętów': [0.01, 'mm; ta sama reguła rozmieszczenia, tylko zaokrąglenia'],
  M: [0.001, 'dwa solvery różnią się o 5e-7; zapas na interpolację między stacjami silnika (4e-5)'],
  V: [0.001, 'jak M'],
  T: [0.001, 'jak M'],
  'reakcje R': [0.001, 'jak M'],
  'reakcje M': [0.001, 'jak M'],
  'reakcje T': [0.001, 'jak M'],
  'obwiednia reakcji R': [0.001, 'jak M; wszystkie kombinacje złożone tutaj z reakcji od pojedynczych obciążeń z PyNite'],
  'obwiednia reakcji M': [0.001, 'jak obwiednia R'],
  'ugięcie bez rys': [0.01, 'sztywność stykowa prętów i siatka stacji'],
  'ugięcie z rysami': [0.05, 'dyskretyzacja 0,1%, reszta to f_ctm albo f_ctm,fl i siatka krzywizn'],
  MRd: [0.005, 'biblioteki różnią się do 0,09%; blok prostokątny zamiast paraboli dałby do 0,7% i ma być widoczny'],
  VRdc: [0.001, 'wzór zamknięty, biblioteki identyczne'],
  cotTheta: [0.01, 'strzemiona i beton wykorzystane tak samo, połowienie na nośnościach z biblioteki'],
  VRds: [0.001, 'wzór zamknięty, przy kącie silnika'],
  VRdmax: [0.001, 'wzór zamknięty, przy kącie silnika'],
  VRd: [0.001, 'wzór zamknięty, przy kącie silnika'],
  TRdc: [0.001, 'wzór zamknięty, f_ctk,0,05 = 0,7·f_ctm'],
  TRdmax: [0.001, 'wzór zamknięty, przy kącie silnika'],
  TRd: [0.001, 'wzór zamknięty, przy kącie silnika'],
  'σ stali': [0.02, 'biblioteki różnią się do 0,5%; zapas na krzywoliniowy wykres betonu'],
  'σ betonu': [0.05, 'jak stal, ale naprężenie wprost zależy od kształtu wykresu; tylko do 0,45·f_ck'],
  wk: [0.05, '2% w σ_s zmienia ε_sm − ε_cm do 2,5 raza bardziej'],
} as const satisfies Record<string, readonly [number, string]>;

type Wielkosc = keyof typeof TOLERANCJE;

type Strona = 'dol' | 'gora';

interface Sily { M: number[]; V: number[]; T: number[]; reakcje: { idPodpory: string; R: number; M: number; T: number }[] }

interface Naprezenia { x: number; betonSkrajny: number; prety: Record<string, number> }

type WariantyNaprezen = { M: number } & Record<'scNetto' | 'scBrutto' | 'cp', Naprezenia>;

type WariantMRd = 'scNetto' | 'scBrutto' | 'cp' | 'scWzmocnienie';

interface Skrecanie { TRdc: number; TRdmax: number; TRdsStrzemiona: number; TRdsPodluzne: number }

interface Przekroj {
  x: number;
  strona: Strona;
  bliskoKoncaPreta: boolean;
  MRd: Partial<Record<Strona, Partial<Record<WariantMRd, { MRd: number }>>>>;
  Mcr: { sprowadzony: number };
  naprezenia: Partial<Record<'teraz' | 'quasiStala', WariantyNaprezen>>;
  scinanie?: { d: number; VRdc: number; cotTheta?: number; VRds?: number; VRdmax?: number; pelneZakotwienie: boolean };
  skrecanie?: Record<string, Skrecanie>;
  rysa?: Record<'scNetto' | 'scBrutto', { wk: number; gestyRozstaw: boolean; pretWAceff: boolean }>;
}

interface Odniesienie {
  id: string;
  yPretow: number[];
  statyka: {
    x: number[];
    strona: ('L' | 'P' | null)[];
    teraz: Record<string, Sily>;
    /** Suma `baza` (stałe i osiadania) z podzbiorem `zmienne` (obciążenia zmienne z ψ₂, przęsłami). */
    quasiStala: Record<string, { baza: Sily; zmienne: Sily[] }>;
    niezarysowana: boolean;
    ugiecieSprezyste: Record<string, number[]>;
    ugiecieZarysowane?: Record<string, number[]>;
  };
  przekroje: Przekroj[];
  /** Reakcje [R, M] każdej podpory od pojedynczych obciążeń, bez współczynników. */
  skladoweReakcji: { stale: Para[]; stalePrzeslami: Para[]; osiadanie: Para | null; zmienne: { dzialanie: string; reakcje: Para }[] };
}

type Para = [R: number, M: number][];

export interface Belka { id: string; opis: string; projekt: Projekt }

type Analizuj = (projekt: Projekt, uproszczenia?: silnik.Uproszczenia) => WynikAnalizy;

export interface Wpis { wielkosc: Wielkosc; belka: string; miejsce: string; silnik: number; od: number; do: number; odchylka: number }

/** Wartość z tablicy stacyjnej. Przy skoku `strona` wybiera element pary, poza stacjami interpolujemy liniowo. */
export function odczytaj(x: Tablica, pole: Tablica, px: number, strona: 'L' | 'P' | null): number {
  const i = x.findIndex((v) => v >= px - 1e-7);

  if (i < 0) return NaN;

  if (Math.abs(x[i]! - px) <= 1e-7) {
    let j = i;

    if (strona === 'P') while (j + 1 < x.length && Math.abs(x[j + 1]! - px) <= 1e-7) j++;

    return pole[j]!;
  }

  if (i === 0) return NaN;
  const t = (px - x[i - 1]!) / (x[i]! - x[i - 1]!);

  return pole[i - 1]! * (1 - t) + pole[i]! * t;
}

const wartosci = <T>(r: Record<string, T>): T[] => Object.values(r);

const najwieksza = (tablice: number[][]): number => Math.max(...tablice.flat().map(Math.abs));

class Zbior {
  readonly wpisy: Wpis[] = [];
  readonly pominiete = new Map<string, number>();
  readonly belka: string;
  constructor(belka: string) { this.belka = belka; }

  /** Odchyłka to odległość od przedziału wariantów podzielona przez `skala`. NaN silnika to zawsze przekroczenie. */
  dodaj(wielkosc: Wielkosc, miejsce: string, v: number, warianty: number[], skala: number): void {
    const [od, do_] = [Math.min(...warianty), Math.max(...warianty)];
    const odchylka = Number.isFinite(v) ? Math.max(od - v, v - do_, 0) / skala : Infinity;
    this.wpisy.push({ wielkosc, belka: this.belka, miejsce, silnik: v, od, do: do_, odchylka });
  }

  pomin(powod: string): void {
    this.pominiete.set(powod, (this.pominiete.get(powod) ?? 0) + 1);
  }
}

/** Kontrakt nie ustala znaku T ani reakcji T, więc przyjmujemy jeden wspólny znak dla całego zestawu. */
function znakSkrecania(pary: [Analiza, Odniesienie][]): { T: number; R: number } {
  let [t, r] = [0, 0];

  for (const [a, o] of pary) {
    const w = wartosci(o.statyka.teraz)[0]!;
    o.statyka.x.forEach((x, i) => { t += (odczytaj(a.x, a.stany.teraz.sily.T, x, o.statyka.strona[i]!) || 0) * w.T[i]!; });
    w.reakcje.forEach((q, i) => { r += (a.reakcje.teraz[i]?.T ?? 0) * q.T; });
  }

  return { T: Math.sign(t) || 1, R: Math.sign(r) || 1 };
}

const suma = (a: Sily, b: Sily): Sily => ({
  M: a.M.map((v, i) => v + b.M[i]!),
  V: a.V.map((v, i) => v + b.V[i]!),
  T: a.T.map((v, i) => v + b.T[i]!),
  reakcje: a.reakcje.map((r, i) => ({ idPodpory: r.idPodpory, R: r.R + b.reakcje[i]!.R, M: r.M + b.reakcje[i]!.M, T: r.T + b.reakcje[i]!.T })),
});

/** Statyka jednego stanu przy ustalonym układzie obciążeń, w wariantach sztywności. */
function statykaStanu(belka: string, a: Analiza, o: Odniesienie, stan: 'teraz' | 'quasiStala', w: Sily[], znak: { T: number; R: number }): Zbior {
  const z = new Zbior(belka);
  const s = o.statyka;

  for (const pole of ['M', 'V', 'T'] as const) {
    const skala = najwieksza(w.map((v) => v[pole]));

    if (skala < 1e-3) continue;
    s.x.forEach((x, i) => {
      const v = odczytaj(a.x, a.stany[stan].sily[pole], x, s.strona[i]!) * (pole === 'T' ? znak.T : 1);
      z.dodaj(pole, `${stan} x=${x.toFixed(2)}${s.strona[i] ?? ''}`, v, w.map((q) => q[pole][i]!), skala);
    });
  }

  w[0]!.reakcje.forEach(({ idPodpory }, i) => {
    const r = a.reakcje[stan].find((q) => q.idPodpory === idPodpory);

    for (const pole of ['R', 'M', 'T'] as const) {
      const skala = Math.max(...w.flatMap((q) => q.reakcje.map((t) => Math.abs(t[pole]))));

      if (skala < 1e-3) continue;
      // Znaku momentu utwierdzenia kontrakt nie podaje. Znak sprawdza wykres M przy podporze.
      const popraw = (v: number) => (pole === 'M' ? Math.abs(v) : v);
      const v = r ? popraw(r[pole]) * (pole === 'T' ? znak.R : 1) : NaN;
      z.dodaj(`reakcje ${pole}`, `${stan} ${idPodpory}`, v, w.map((q) => popraw(q.reakcje[i]![pole])), skala);
    }
  });

  return z;
}

/** Układ obciążeń zmiennych najbliższy wynikowi silnika. Szukamy go tylko po M i T, a V i reakcje muszą się zgodzić same. */
function dopasujUklad(a: Analiza, o: Odniesienie, znakT: number): Sily[] {
  const warianty = wartosci(o.statyka.quasiStala);
  const n = warianty[0]!.zmienne.length;
  const pole = (nazwa: 'M' | 'T') => o.statyka.x.map((x, i) => odczytaj(a.x, a.stany.quasiStala.sily[nazwa], x, o.statyka.strona[i]!));
  const [M, T] = [pole('M'), pole('T').map((v) => v * znakT)];
  let najlepszy = { blad: Infinity, maska: 2 ** n - 1 };

  for (let maska = 2 ** n - 1; maska >= 0; maska--) {
    for (const w of warianty) {
      let blad = 0;

      for (let i = 0; i < M.length; i++) {
        let [m, t] = [w.baza.M[i]!, w.baza.T[i]!];

        for (let k = 0; k < n; k++) if (maska & (1 << k)) { m += w.zmienne[k]!.M[i]!; t += w.zmienne[k]!.T[i]!; }

        blad += Math.abs(m - M[i]!) + Math.abs(t - T[i]!);
      }

      if (blad < najlepszy.blad * (1 - 1e-6)) najlepszy = { blad, maska };
    }
  }

  return warianty.map((w) => w.zmienne.reduce((r, v, k) => (najlepszy.maska & (1 << k) ? suma(r, v) : r), w.baza));
}

function porownajStatyke(z: Zbior, a: Analiza, o: Odniesienie, znak: { T: number; R: number }): void {
  const s = o.statyka;
  z.wpisy.push(...statykaStanu(z.belka, a, o, 'teraz', wartosci(s.teraz), znak).wpisy);
  z.wpisy.push(...statykaStanu(z.belka, a, o, 'quasiStala', dopasujUklad(a, o, znak.T), znak).wpisy);
  const wariantyF = s.niezarysowana ? s.ugiecieSprezyste : s.ugiecieZarysowane;

  if (!wariantyF) return z.pomin('ugięcie: zarysowana belka niewyznaczalna albo uplastyczniona stal');
  const f = wartosci(wariantyF);
  const skala = najwieksza(f);
  s.x.forEach((x, i) => z.dodaj(
    s.niezarysowana ? 'ugięcie bez rys' : 'ugięcie z rysami', `teraz x=${x.toFixed(2)}`,
    odczytaj(a.x, a.stany.teraz.ugiecie, x, s.strona[i]!), f.map((q) => q[i]!), skala,
  ));
}

/** EN 1990, tablica A1.1, przepisana osobno od silnika: grupa, ψ0, ψ2. */
const PSI: Record<string, [grupa: string, psi0: number, psi2: number]> = {
  A: ['uzytkowe', 0.7, 0.3], B: ['uzytkowe', 0.7, 0.3], C: ['uzytkowe', 0.7, 0.6], D: ['uzytkowe', 0.7, 0.6], E: ['uzytkowe', 1, 0.8],
  snieg: ['snieg', 0.5, 0], wiatr: ['wiatr', 0.6, 0],
};

/**
 * Obwiednie reakcji: własny przegląd kombinacji. Każde obciążenie działa niezależnie od innych, więc skrajna suma to suma skrajnych
 * składników, osobno dla każdego wzoru kombinacji i każdej wiodącej grupy.
 */
function porownajObwiednieReakcji(z: Zbior, a: Analiza, o: Odniesienie, p: Projekt['parametry']): void {
  const s = o.skladoweReakcji;

  type Wzor = { sup: number; inf: number; osiadanie: number; q: (wiodaca: boolean, psi0: number, psi2: number) => number; stale: Para[] };

  const nosnosc = (ksi: number, zPsi0: boolean): Wzor => ({
    sup: ksi * p.gammaGsup, inf: p.gammaGinf, osiadanie: 0, stale: s.stale, q: (w, psi0) => p.gammaQ * (w && !zPsi0 ? 1 : psi0),
  });

  const stany: Record<keyof Analiza['obwiednieReakcji'], Wzor[]> = {
    sgn: p.kombinacja === '6.10' ? [nosnosc(1, false)] : [nosnosc(1, true), nosnosc(p.ksi, false)],
    rownowaga: [{ ...nosnosc(1, false), sup: 1.1, inf: 0.9, stale: s.stalePrzeslami }],
    charakterystyczna: [{ sup: 1, inf: 1, osiadanie: 1, stale: s.stale, q: (w, psi0) => (w ? 1 : psi0) }],
    quasiStala: [{ sup: 1, inf: 1, osiadanie: 1, stale: s.stale, q: (_, __, psi2) => psi2 }],
  };

  const grupy = [...new Set(s.zmienne.map((v) => PSI[v.dzialanie]![0]))];

  for (const [stan, wzory] of Object.entries(stany) as [keyof typeof stany, Wzor[]][]) {
    for (const [nr, pole] of (['R', 'M'] as const).entries()) {
      const skrajna = (podpora: number, znak: number) => Math.max(...wzory.flatMap((w) => [null, ...grupy].map((wiodaca) => {
        const stala = (r: Para, inf: number) => {
          const v = znak * r[podpora]![nr]!;

          return v * (v > 0 ? w.sup : inf);
        };

        return w.stale.reduce((t, r) => t + stala(r, w.inf), 0) + (s.osiadanie ? stala(s.osiadanie, w.osiadanie) : 0)
          + s.zmienne.reduce((t, v) => t + Math.max(0, znak * v.reakcje[podpora]![nr]! * w.q(PSI[v.dzialanie]![0] === wiodaca, PSI[v.dzialanie]![1], PSI[v.dzialanie]![2])), 0);
      })));

      const zakresy = a.obwiednieReakcji[stan];
      const odniesienie = zakresy.map((_, i) => [-skrajna(i, -1), skrajna(i, 1)] as const);
      const skala = Math.max(...odniesienie.flat().map(Math.abs));

      if (skala < 1e-3) continue;
      zakresy.forEach((q, i) => {
        // Znak momentu utwierdzenia jest w PyNite przeciwny do skoku wykresu M.
        const [min, max] = pole === 'R' ? odniesienie[i]! : [-odniesienie[i]![1], -odniesienie[i]![0]];
        z.dodaj(`obwiednia reakcji ${pole}`, `${stan} ${q.idPodpory} min`, pole === 'R' ? q.Rmin : q.Mmin, [min], skala);
        z.dodaj(`obwiednia reakcji ${pole}`, `${stan} ${q.idPodpory} max`, pole === 'R' ? q.Rmax : q.Mmax, [max], skala);
      });
    }
  }
}

/** Od krawędzi ściskanej do środka prętów po każdej stronie, mm. 0 = nie ma ich tam. */
function wysokosciUzyteczne({ prety, projekt }: Model, x: number): Record<'dol' | 'gora', number> {
  const srednia = (strona: 'dol' | 'gora') => {
    const tu = projekt.zbrojenie.prety.flatMap((g, k) => (g.polozenie === strona && g.odX <= x && x <= g.doX ? prety[k]! : []));
    const As = tu.reduce((t, q) => t + q.As, 0);

    return As > 0 ? tu.reduce((t, q) => t + q.As * (strona === 'dol' ? projekt.przekroj.h - q.y : q.y), 0) / As : 0;
  };

  return { dol: srednia('dol'), gora: srednia('gora') };
}

const krzyzulec = (cot: number): number => cot / (1 + cot * cot);

interface SilyWMiejscu { naStrzemiona: number; naBeton: number }

function silyWMiejscu(a: Analiza, { belka: { podpory } }: Projekt, x: number): SilyWMiejscu {
  const nadPodpora = podpory.find((q) => q.wiezy.obrot === 'wolny' && Math.abs(q.x - x) < q.szerokosc / 2000);
  const wLicu = nadPodpora ? nadPodpora.x + (Math.sign(x - nadPodpora.x) * nadPodpora.szerokosc) / 2000 : x;

  return { naStrzemiona: odczytaj(a.x, a.VEdMiarodajne, x, null), naBeton: Math.max(-odczytaj(a.x, a.sgn.Vmin, wLicu, null), odczytaj(a.x, a.sgn.Vmax, wLicu, null)) };
}

function katRownegoWykorzystania(z: { cot: number; VRds: number; VRdmax: number }, { naStrzemiona, naBeton }: SilyWMiejscu, [min, max]: readonly [number, number]): number {
  if (naBeton <= 0) return z.cot;
  const betonGorszy = (c: number) => (naBeton * krzyzulec(z.cot)) / (z.VRdmax * krzyzulec(c)) > (naStrzemiona * z.cot) / (z.VRds * c);
  let [od, dokad] = [min, max];

  if (betonGorszy(od)) return od;

  if (!betonGorszy(dokad)) return dokad;

  for (let k = 0; k < 60; k++) {
    const srodek = (od + dokad) / 2;

    if (betonGorszy(srodek)) dokad = srodek;
    else od = srodek;
  }

  return od;
}

function porownajNosnosci(z: Zbior, a: Analiza, p: Przekroj, projekt: Projekt, stalWzmocniona: boolean, d: Record<'dol' | 'gora', number>): void {
  const n = a.nosnosci;
  const w = (t: Tablica) => odczytaj(a.x, t, p.x, null);
  const gdzie = `x=${p.x.toFixed(2)}`;

  /** Kilka dopuszczalnych odpowiedzi, które nie tworzą przedziału: porównujemy z najbliższą. */
  const najblizsza = (nazwa: Wielkosc, v: number, przedzialy: number[][]) => {
    const odl = (q: number[]) => Math.max(Math.min(...q) - v, v - Math.max(...q), 0);
    wzgledem(nazwa, v, przedzialy.reduce((r, q) => (odl(q) < odl(r) ? q : r)));
  };

  const wzgledem = (nazwa: Wielkosc, v: number, warianty: number[]) => z.dodaj(nazwa, gdzie, v, warianty, Math.max(...warianty));

  for (const strona of ['dol', 'gora'] as const) {
    const m = p.MRd[strona];

    if (!m) { z.pomin('MRd: brak zbrojenia po stronie rozciąganej'); continue; }

    if (p.bliskoKoncaPreta) { z.pomin('MRd: blisko końca uciętego pręta, zależy od zakotwienia'); continue; }

    const warianty = stalWzmocniona ? [m.scWzmocnienie] : [m.scNetto, m.scBrutto, m.cp];
    z.dodaj('MRd', `${gdzie} ${strona}`, w(strona === 'dol' ? n.MRdDol : n.MRdGora), warianty.flatMap((v) => (v ? [v.MRd] : [])), m.scNetto!.MRd);
  }

  const s = p.scinanie;

  if (!s) return;
  // Gdy moment ma w tym miejscu raz jeden znak, raz drugi, silnik bierze stronę z układu, który daje siłę poprzeczną, a odniesienie policzyło tylko
  // tę z większym momentem. z = 0,9·d, więc wzory dla drugiej strony różnią się tylko o stosunek wysokości użytecznych.
  const obaZnaki = w(a.sgn.Mmin) < -1e-6 && w(a.sgn.Mmax) > 1e-6;
  const druga = d[p.strona === 'dol' ? 'gora' : 'dol'];
  const doDrugiej = obaZnaki && druga > 0 ? druga / s.d : 1;
  const miara = s.cotTheta === undefined ? 1 : w(n.VRdmax) / krzyzulec(w(n.cotTheta)) / (s.VRdmax! / krzyzulec(s.cotTheta));
  const naDrugiej = Math.abs(miara - doDrugiej) < Math.abs(miara - 1) ? doDrugiej : 1;

  if (naDrugiej !== 1) z.pomin('VRdc: silnik bierze drugą stronę rozciąganą');
  else if (s.pelneZakotwienie) wzgledem('VRdc', w(n.VRdc), [s.VRdc]);
  else z.pomin('VRdc: pręty nie sięgają l_bd + d poza przekrój');

  if (s.cotTheta === undefined) return;

  // Wzory sprawdzamy przy kącie silnika, a sam kąt osobno. V_Rd,s rośnie z cot θ, a V_Rd,max z cot θ/(1 + cot²θ).
  const c = w(n.cotTheta);
  const rs = c / s.cotTheta;
  const rmax = krzyzulec(c) / krzyzulec(s.cotTheta);
  const [vs, vmax] = [s.VRds! * rs * naDrugiej, s.VRdmax! * rmax * naDrugiej];
  wzgledem('VRds', w(n.VRds), [vs]);
  wzgledem('VRdmax', w(n.VRdmax), [vmax]);
  // Przy słabych strzemionach miarodajne może być V_Rd,c, a norma nie mówi, którą z tych liczb nazwać V_Rd.
  const kratownica = Math.min(vs, vmax);
  // Bez pełnego zakotwienia V_Rd,c jest mniejsze, ale nie wiemy o ile, więc wtedy dopuszczamy cały przedział.
  const zBetonem = Math.max(kratownica, s.VRdc);
  najblizsza('VRd', w(n.VRd), s.pelneZakotwienie && naDrugiej === 1 ? [[kratownica], [zBetonem]] : [[kratownica, zBetonem]]);
  const skrecana = projekt.obciazenia.some((o) => o.rodzaj.startsWith('skrecaj') || ('mimosrod' in o && o.mimosrod !== 0));
  // Przy skręcaniu kąt może zależeć od T_Ed, więc sprawdzamy tylko granice krajowe.
  const { cotTheta: zadany, cotThetaMin, cotThetaMax } = projekt.parametry;
  const przySilach = zadany ?? katRownegoWykorzystania({ cot: s.cotTheta, VRds: s.VRds!, VRdmax: s.VRdmax! }, silyWMiejscu(a, projekt, p.x), [cotThetaMin, cotThetaMax]);
  wzgledem('cotTheta', c, skrecana && zadany === null ? [cotThetaMin, cotThetaMax] : [przySilach]);

  if (projekt.przekroj.ksztalt !== 'prostokat') return z.pomin('TRd: przekrój teowy, norma dopuszcza podział na prostokąty');
  const t = wartosci(p.skrecanie!);
  // Bez skręcania silnik podaje T_Rd przy kącie najlepszym dla samego skręcania, więc te wzory przeliczamy na jego kąt.
  const cT = w(n.cotThetaT);
  const [rsT, rmaxT] = [cT / s.cotTheta, krzyzulec(cT) / krzyzulec(s.cotTheta)];
  wzgledem('TRdc', w(n.TRdc), t.map((q) => q.TRdc));
  wzgledem('TRdmax', w(n.TRdmax), t.map((q) => q.TRdmax * rmaxT));
  // Norma nie definiuje T_Rd. Dopuszczamy model kratownicowy z prętami liczonymi razem albo po słabszym pasie i dolną granicę T_Rd,c.
  const model = t.map((q) => Math.min(q.TRdmax * rmaxT, q.TRdsStrzemiona * rsT, q.TRdsPodluzne / rsT));
  const trdc = t.map((q) => q.TRdc);
  najblizsza('TRd', w(n.TRd), [model, ...(Math.min(...model) < Math.max(...trdc) ? [trdc] : [])]);
}

function porownajNaprezenia(z: Zbior, a: Analiza, p: Przekroj, model: Model): void {
  // Pewne zarysowanie: powyżej M_cr liczonego nawet z wytrzymałością na zginanie f_ctm,fl (3.23), z zapasem 5%.
  const prog = 1.05 * Math.max(1.6 - model.geometria.h / 1000, 1) * p.Mcr.sprowadzony;

  for (const stan of ['teraz', 'quasiStala'] as const) {
    const o = p.naprezenia[stan];

    if (!o) continue;
    const gdzie = `${stan} x=${p.x.toFixed(2)}`;

    if (Math.abs(o.M) < prog) { z.pomin('naprężenia: przekrój niezarysowany albo na granicy'); continue; }

    const w = [o.scNetto, o.scBrutto, o.cp];

    if (Math.max(...wartosci(o.scNetto.prety)) > model.stal.fyk) { z.pomin('naprężenia: stal uplastyczniona, model liniowy nie działa'); continue; }

    const pola = a.stany[stan];
    // W belce niewyznaczalnej M zależy trochę od sztywności. Naprężenia są liniowe względem M, więc przeliczamy na M silnika.
    const k = odczytaj(a.x, pola.sily.M, p.x, null) / o.M;
    const skala = Math.max(...wartosci(o.scNetto.prety).map(Math.abs));
    const beton = w.map((v) => v.betonSkrajny * k);
    const liniowy = Math.max(...beton.map(Math.abs)) <= 0.45 * model.beton.fck;

    for (const g of Object.keys(o.scNetto.prety)) {
      const boczne = model.projekt.zbrojenie.prety[Number(g)]!.polozenie === 'bok';

      if (boczne) { z.pomin('σ stali: pręty boczne leżą na różnych wysokościach, a silnik podaje jedną liczbę na grupę'); continue; }

      if (o.scNetto.prety[g]! < 0 && !liniowy) { z.pomin('σ stali ściskanej: beton powyżej 0,45·f_ck, liczy się kształt wykresu'); continue; }

      z.dodaj('σ stali', `${gdzie} grupa ${g}`, odczytaj(a.x, pola.sigmaPretow[Number(g)]!, p.x, null), w.map((v) => v.prety[g]! * k), skala);
    }

    if (!liniowy) z.pomin('σ betonu: powyżej 0,45·f_ck liczy się kształt wykresu');
    else {
      const pole = p.strona === 'dol' ? pola.sigmaBetonuGora : pola.sigmaBetonuDol;
      z.dodaj('σ betonu', gdzie, odczytaj(a.x, pole, p.x, null), beton, Math.max(...beton.map(Math.abs)));
    }

    if (stan !== 'quasiStala' || !p.rysa) continue;
    const { gestyRozstaw, pretWAceff } = p.rysa.scNetto;

    if (Math.abs(k - 1) > 0.005 || !gestyRozstaw || !pretWAceff) { z.pomin('wk: inny moment, rzadki rozstaw albo pręt poza A_c,eff'); continue; }

    const wk = wartosci(p.rysa).map((r) => r.wk);
    z.dodaj('wk', gdzie, odczytaj(a.x, pola.rysa, p.x, null), wk, Math.max(...wk));
  }
}

export interface Raport { wpisy: Wpis[]; pominiete: Map<string, number>; bledy: string[] }

export function porownaj(analizuj: Analizuj, belki: Belka[], odniesienie: Odniesienie[], stalWzmocniona = false): Raport {
  const bledy: string[] = [];
  const policzone: { b: Belka; o: Odniesienie; model: Model; analiza: Analiza }[] = [];

  for (const b of belki) {
    const o = odniesienie.find((q) => q.id === b.id);

    if (!o) { bledy.push(`${b.id}: brak wartości odniesienia`); continue; }

    try {
      // Biblioteki dostały beton o wytrzymałości swojej klasy, a wiek wchodzi u nich tylko do pełzania.
      // Dostały też półkę o całej podanej szerokości, nawet gdy przy tej rozpiętości norma pozwala liczyć węższą.
      const w = analizuj(silnik.zProjekt.parse(b.projekt), { betonPo28Dniach: true, calaPolka: true });

      if (w.ok) policzone.push({ b, o, model: w.model, analiza: w.analiza });
      else bledy.push(`${b.id} (${b.opis}): silnik odrzucił belkę: ${w.uwagi.map((u) => u.tresc).join('; ')}`);
    } catch (e) {
      bledy.push(`${b.id} (${b.opis}): wyjątek ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  const znak = znakSkrecania(policzone.map((p) => [p.analiza, p.o]));
  const razem: Raport = { wpisy: [], pominiete: new Map(), bledy };

  for (const { b, o, model, analiza } of policzone) {
    const z = new Zbior(b.id);
    o.yPretow.forEach((y, g) => z.dodaj('położenie prętów', `grupa ${g}`, model.prety[g]?.[0]?.y ?? NaN, [y], 1));
    porownajStatyke(z, analiza, o, znak);
    porownajObwiednieReakcji(z, analiza, o, b.projekt.parametry);

    for (const p of o.przekroje) {
      porownajNosnosci(z, analiza, p, model.projekt, stalWzmocniona, wysokosciUzyteczne(model, p.x));
      porownajNaprezenia(z, analiza, p, model);
    }

    razem.wpisy.push(...z.wpisy);

    for (const [k, n] of z.pominiete) razem.pominiete.set(k, (razem.pominiete.get(k) ?? 0) + n);
  }

  return razem;
}

const liczba = (v: number): string => (Number.isFinite(v) ? Number(v.toPrecision(5)).toString() : String(v));

const procent = (w: Wielkosc, v: number): string => (w === 'położenie prętów' ? `${v.toFixed(3)} mm` : Number.isFinite(v) ? `${(v * 100).toFixed(3)}%` : 'brak');

/** Wypisuje tabelę i zwraca kod wyjścia. */
export function wypisz(r: Raport, jednaBelka: boolean): number {
  let zle = r.bledy.length > 0;

  for (const b of r.bledy) console.log(`BŁĄD  ${b}`);
  const wiersze: string[][] = [['wielkość', 'liczba', 'mediana', 'największa', 'tolerancja', 'poza', 'najgorsza belka']];
  const poza: Wpis[] = [];

  for (const nazwa of Object.keys(TOLERANCJE) as Wielkosc[]) {
    const tol = TOLERANCJE[nazwa][0];
    const w = r.wpisy.filter((q) => q.wielkosc === nazwa).sort((a, b) => b.odchylka - a.odchylka);
    const przekroczone = w.filter((q) => q.odchylka > tol);
    poza.push(...przekroczone);

    // Brak porównań w całym zestawie oznacza zepsute porównanie, a nie zgodność.
    if (przekroczone.length > 0 || (w.length === 0 && !jednaBelka)) zle = true;
    const srodek = w[Math.floor(w.length / 2)];
    wiersze.push([
      nazwa, String(w.length), srodek ? procent(nazwa, srodek.odchylka) : '-', w[0] ? procent(nazwa, w[0].odchylka) : 'BRAK PORÓWNAŃ',
      procent(nazwa, tol), String(przekroczone.length), w[0] ? `${w[0].belka} ${w[0].miejsce}` : '-',
    ]);
  }

  const szer = wiersze[0]!.map((_, k) => Math.max(...wiersze.map((w) => w[k]!.length)));

  for (const w of wiersze) console.log(w.map((v, k) => (k === 0 || k === 6 ? v.padEnd(szer[k]!) : v.padStart(szer[k]!))).join('  '));

  const pokaz = jednaBelka ? r.wpisy : poza.sort((a, b) => b.odchylka / TOLERANCJE[b.wielkosc][0] - a.odchylka / TOLERANCJE[a.wielkosc][0]).slice(0, 25);

  if (pokaz.length > 0) console.log(jednaBelka ? '\nWszystkie porównania:' : `\nPoza tolerancją (${poza.length}), najgorsze:`);

  for (const q of pokaz) {
    const odn = q.od === q.do ? liczba(q.od) : `${liczba(q.od)} do ${liczba(q.do)}`;
    console.log(`  ${q.belka} ${q.wielkosc}, ${q.miejsce}: silnik ${liczba(q.silnik)}, odniesienie ${odn}, odchyłka ${procent(q.wielkosc, q.odchylka)}`);
  }

  if (r.pominiete.size > 0) console.log('\nPominięte:');

  for (const [k, n] of r.pominiete) console.log(`  ${String(n).padStart(4)}  ${k}`);
  console.log(zle ? '\nNIEZGODNE' : '\nZGODNE');

  return zle ? 1 : 0;
}

export function wczytaj(): { belki: Belka[]; odniesienie: Odniesienie[] } {
  const plik = (nazwa: string) => JSON.parse(readFileSync(new URL(`./odniesienie/${nazwa}`, import.meta.url), 'utf8'));
  const reakcje = plik('reakcje.json').belki as (Odniesienie['skladoweReakcji'] & { id: string })[];
  const wartosci = plik('wartosci.json').belki as Omit<Odniesienie, 'skladoweReakcji'>[];

  return { belki: plik('belki.json').belki, odniesienie: wartosci.map((w) => ({ ...w, skladoweReakcji: reakcje.find((r) => r.id === w.id)! })) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argument = (nazwa: string) => {
    const i = process.argv.indexOf(nazwa);

    return i < 0 ? undefined : process.argv[i + 1];
  };

  const id = argument('--belka');
  const { belki, odniesienie } = wczytaj();
  const wybrane = id ? belki.filter((b) => b.id === id) : belki;
  const { analizuj } = silnik as { analizuj?: Analizuj };

  if (!analizuj || wybrane.length === 0) {
    console.error(analizuj ? `Nie ma belki ${id}.` : 'Pakiet @strzemie/silnik nie eksportuje jeszcze funkcji analizuj(projekt).');
    process.exit(2);
  }

  process.exit(wypisz(porownaj(analizuj, wybrane, odniesienie, argument('--stal') === 'wzmocniona'), id !== undefined));
}
