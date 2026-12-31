/**
 * Moment obliczeniowy słupa: smukłość, imperfekcja i drugi rząd w jednym kierunku i dla jednego zestawu sił, 5.2 i 5.8.
 * Mimośrody i długości w mm, momenty w kNm, siły w kN.
 */
import type { MaterialyGraniczne } from '../przekroj/ukosnie.ts';
import type { Plaszczyzna } from '../przekroj/kierunek.ts';
import { pl, tex, texKrotko as t } from '../sgn/wspolne.ts';
import type { Krok } from '../wyniki.ts';
import type { DaneKierunku, MomentySlupa, OpcjeSlupa, SilySlupa } from './dane.ts';
import type { GeometriaSlupa } from './przekroj.ts';

/** θ₀ w (5.1), γ_CE w (5.20) i n_bal w (5.36). Załącznik krajowy zostawia wartości zalecane. */
const [THETA_0, GAMMA_CE, N_BAL] = [1 / 200, 1.2, 0.4];
/** c₀ przy zastępczym stałym momencie, 5.8.7.3(3). */
const C0 = 8;

export interface KontekstMomentow {
  g: GeometriaSlupa;
  m: MaterialyGraniczne;
  fck: number;
  Ecm: number;
  /** φ(∞,t₀). */
  fi: number;
  /** Wysokość słupa, m. */
  l: number;
  opcje: OpcjeSlupa;
}

/** Mimośród od odchyłki pionu i najmniejszy mimośród przekroju, mm. */
export interface Mimosrody {
  thetaI: number;
  alfaH: number;
  ei: number;
  e0: number;
}

export interface Smuklosc {
  /** mm. */
  l0: number;
  i: number;
  lambda: number;
  /** N_Ed/(A_c·f_cd). */
  n: number;
  omega: number;
  fiEf: number;
  A: number;
  B: number;
  C: number;
  /** null = nie wolno z niego korzystać, więc C = 0,7. */
  rm: number | null;
  granica: number;
  smukly: boolean;
}

/** Nominalna krzywizna, 5.8.8. */
export interface Krzywizna {
  d: number;
  Kr: number;
  Kfi: number;
  /** 1/mm. */
  krzywizna: number;
  /** Moment z obciążeń, który jest na całej wysokości słupa, i największy moment pierwszego rzędu z imperfekcją, kNm. Z nich jest współczynnik c z (5.33). */
  staly: number;
  M0: number;
  c: number;
  e2: number;
}

/** Nominalna sztywność, 5.8.7. */
export interface Sztywnosc {
  Kc: number;
  Ks: number;
  /** kNm². */
  EI: number;
  NB: number;
  /** O ile razy moment zastępczy jest większy niż w pierwszym rzędzie. Nieskończoność = słup się wyboczy. */
  powiekszenie: number;
}

/** Momenty po jednej stronie słupa, dodatnie = rozciągają tę stronę. */
export interface MomentStrony {
  /** Moment na końcach z imperfekcją: większy i mniejszy. */
  M02: number;
  M01: number;
  /** Zastępczy moment w środku słupa, (5.32). */
  M0e: number;
  M2: number;
  /** Największy z powyższych, do zginania ukośnego. */
  bezMinimum: number;
  /** Najmniejszy moment z 6.1(4) i większy z obu. */
  Mmin: number;
  MEd: number;
  /** Co dało MEd. */
  decyduje: 'koniec' | 'srodek' | 'koniecZDrugimRzedem' | 'drugiKoniec' | 'minimum';
}

export interface MomentyKierunku {
  kierunek: Plaszczyzna;
  smuklosc: Smuklosc;
  mimosrody: Mimosrody;
  krzywizna: Krzywizna;
  sztywnosc: Sztywnosc;
  /** Obie strony, [rozciągana `dol` albo `przod`, przeciwna], z imperfekcją w tym kierunku i bez niej. */
  zImperfekcja: readonly [MomentStrony, MomentStrony];
  bezImperfekcji: readonly [MomentStrony, MomentStrony];
}

export function mimosrody({ l, opcje: { imperfekcja } }: Pick<KontekstMomentow, 'l' | 'opcje'>, l0: number, wymiar: number): Mimosrody {
  const alfaH = Math.min(1, Math.max(2 / 3, 2 / Math.sqrt(l)));
  const thetaI = THETA_0 * alfaH;
  return { thetaI, alfaH, ei: imperfekcja === 'uklad' ? 0 : imperfekcja === 'uproszczona' ? l0 / 400 : (thetaI * l0) / 2, e0: Math.max(wymiar / 30, 20) };
}

/**
 * Współczynnik c z (5.33). 5.8.8.2(4): zwykle 10, mniej przy stałym momencie pierwszego rzędu, a najmniej 8, gdy cały moment jest stały.
 * Wartości pomiędzy norma nie podaje, więc prosta jest naszym przyjęciem: 8 wychodzi już wtedy, gdy stała część to 80% momentu, bo resztę daje
 * zwykle imperfekcja. Porównanie ze słupem zarysowanym: weryfikacja/slupy/README.md.
 * @param stalaCzesc jaka część największego momentu pierwszego rzędu jest na całej wysokości słupa
 */
export const rozkladKrzywizny = (stalaCzesc: number): number => Math.max(8, 10 - 2.5 * stalaCzesc);

/** Moment z obciążeń, który jest na całej wysokości po tej samej stronie, kNm. 0 = gdzieś spada do zera albo zmienia stronę. */
function stalyMoment({ poczatek, koniec, miedzy }: MomentySlupa): number {
  const wartosci = [poczatek, koniec, ...(miedzy ? [miedzy.min, miedzy.max] : [])];
  return Math.max(0, Math.min(...wartosci), -Math.max(...wartosci));
}

/** Większy co do modułu moment pierwszego rzędu, kNm. */
const najwiekszy = (m: MomentySlupa): number => Math.max(Math.abs(m.poczatek), Math.abs(m.koniec), m.miedzy ? Math.max(Math.abs(m.miedzy.min), Math.abs(m.miedzy.max)) : 0);

export function momentyKierunku(k: KontekstMomentow, kierunek: Plaszczyzna, dane: DaneKierunku, sily: SilySlupa, prawieStale: SilySlupa | null): MomentyKierunku {
  const { g, m, fck, Ecm, fi, opcje } = k;
  const N = Math.max(0, sily.N);
  const momenty = sily[kierunek];
  const [wymiar, I] = kierunek === 'pion' ? [g.h, g.I] : [g.b, g.Ibok];
  const l0 = dane.l0 * 1e3;
  const mim = mimosrody(k, l0, wymiar);
  const odImperfekcji = (N * mim.ei) / 1e3;

  const [M02, M01] = Math.abs(momenty.poczatek) >= Math.abs(momenty.koniec) ? [momenty.poczatek, momenty.koniec] : [momenty.koniec, momenty.poczatek];
  // Gdy moment bierze się głównie z krzywizny słupa albo z obciążenia między końcami, norma każe przyjąć C = 0,7.
  // Imperfekcja jest częścią pierwszego rzędu (5.8.1), więc r_m bierze te same momenty co (5.32): obu końcom dokłada w stronę większego.
  const strona02 = Math.sign(M02);
  const rm = !dane.stezony || momenty.miedzy !== null || Math.abs(M02) <= odImperfekcji || M02 === 0 ? null : (strona02 * M01 + odImperfekcji) / (strona02 * M02 + odImperfekcji);
  const M0 = najwiekszy(momenty) + odImperfekcji;
  const udzial = prawieStale && M0 > 0
    ? Math.min(1, (najwiekszy(prawieStale[kierunek]) + (Math.max(0, prawieStale.N) * mim.ei) / 1e3) / M0) : opcje.udzialDlugotrwaly;
  const fiEf = fi * udzial;
  const i = Math.sqrt(I / g.A);
  const lambda = l0 / i;
  const n = (N * 1e3) / (g.A * m.fcd);
  const omega = (g.As * m.fyd) / (g.A * m.fcd);
  const [A, B] = opcje.przyblizoneAB ? [0.7, 1.1] : [1 / (1 + 0.2 * fiEf), Math.sqrt(1 + 2 * omega)];
  const C = 1.7 - (rm ?? 1);
  const granica = n > 0 ? (20 * A * B * C) / Math.sqrt(n) : Infinity;
  const smuklosc: Smuklosc = { l0, i, lambda, n, omega, fiEf, A, B, C, rm, granica, smukly: lambda > granica };

  // (5.35): przy prętach także na bokach wysokość użyteczna bierze się z rozkładu całego zbrojenia.
  const odSrodka = (q: GeometriaSlupa['prety'][number]) => (kierunek === 'pion' ? q.y - g.h / 2 : q.z);
  const Is = g.prety.reduce((s, q) => s + q.As * odSrodka(q) ** 2, 0);
  const d = wymiar / 2 + Math.sqrt(Is / g.As);
  const Kr = Math.min(1, Math.max(0, (1 + omega - n) / (1 + omega - N_BAL)));
  const Kfi = Math.max(1, 1 + (0.35 + fck / 200 - lambda / 150) * fiEf);
  const krzywiznaPreta = (Kr * Kfi * (m.fyd / m.Es)) / (0.45 * d);
  // Imperfekcja jest łukiem, zerowym na końcach (rys. 5.1), więc stałej części nie powiększa.
  const staly = stalyMoment(momenty);
  const c = rozkladKrzywizny(M0 > 0 ? staly / M0 : 0);
  const krzywizna: Krzywizna = { d, Kr, Kfi, krzywizna: krzywiznaPreta, staly, M0, c, e2: (krzywiznaPreta * l0 ** 2) / c };

  const Kc = (Math.sqrt(fck / 20) * Math.min(0.2, (n * lambda) / 170)) / (1 + fiEf);
  const EI = ((Kc * Ecm * I) / GAMMA_CE + m.Es * Is) * 1e-9;
  const NB = (Math.PI ** 2 * EI) / dane.l0 ** 2;
  const sztywnosc: Sztywnosc = { Kc, Ks: 1, EI, NB, powiekszenie: N === 0 ? 1 : NB <= N ? Infinity : 1 + Math.PI ** 2 / C0 / (NB / N - 1) };

  const strona = (znak: 1 | -1, imperfekcja: number): MomentStrony => {
    const konce = [znak * momenty.poczatek + imperfekcja, znak * momenty.koniec + imperfekcja] as const;
    const [wiekszy, mniejszy] = [Math.max(...konce), Math.min(...konce)];
    // Słup przechyłowy ma największy drugi rząd na końcu, a słup obciążony z boku tam, gdzie moment w środku jest największy.
    const wSrodku = !dane.stezony ? wiekszy
      : momenty.miedzy ? Math.max(wiekszy, znak * (znak === 1 ? momenty.miedzy.max : momenty.miedzy.min) + imperfekcja)
        : Math.max(0.6 * wiekszy + 0.4 * mniejszy, 0.4 * wiekszy);
    const M0e = Math.max(0, wSrodku);
    const M2 = !smuklosc.smukly ? 0 : opcje.metoda === 'krzywizna' ? (N * krzywizna.e2) / 1e3
      : sztywnosc.powiekszenie === Infinity ? Infinity : M0e * (sztywnosc.powiekszenie - 1);
    const Mmin = (N * mim.e0) / 1e3;
    const kandydaci = [
      { co: 'koniec', M: wiekszy }, { co: dane.stezony ? 'srodek' : 'koniecZDrugimRzedem', M: M0e + M2 }, { co: 'drugiKoniec', M: dane.stezony ? mniejszy + 0.5 * M2 : 0 },
    ] as const;
    const naj = kandydaci.reduce((a, b) => (b.M > a.M ? b : a));
    const bezMinimum = Math.max(0, naj.M);
    return { M02: wiekszy, M01: mniejszy, M0e, M2, bezMinimum, Mmin, MEd: Math.max(bezMinimum, Mmin), decyduje: Mmin > bezMinimum ? 'minimum' : naj.co };
  };
  return {
    kierunek, smuklosc, mimosrody: mim, krzywizna, sztywnosc,
    zImperfekcja: [strona(1, odImperfekcji), strona(-1, odImperfekcji)], bezImperfekcji: [strona(1, 0), strona(-1, 0)],
  };
}

const LITERA: Record<Plaszczyzna, string> = { pion: 'y', bok: 'z' };

export function opiszSmuklosc({ kierunek, smuklosc: s }: MomentyKierunku, dane: DaneKierunku, { g, opcje, fi }: KontekstMomentow, N: number, slad: Krok[]): void {
  const os = LITERA[kierunek];
  slad.push({
    symbol: `i_${os}`, nazwa: 'Promień bezwładności', punkt: '5.8.3.2(1)', jednostka: 'mm', wynik: s.i, opis: 'Samego betonu, bez rys i bez prętów.',
    wzor: String.raw`i = \sqrt{\frac{I_c}{A_c}}`, podstawienie: String.raw`\sqrt{\frac{${tex((kierunek === 'pion' ? g.I : g.Ibok) / 1e4, 0)} \cdot 10^4}{${tex(g.A, 0)}}}`,
  }, {
    symbol: String.raw`\lambda_${os}`, nazwa: 'Smukłość', punkt: '5.8.3.2(1) (5.14)', jednostka: '', wynik: s.lambda,
    opis: `Długość wyboczeniowa względem promienia bezwładności, przy wyginaniu ${dane.nazwa}.`,
    wzor: String.raw`\lambda = \frac{l_0}{i}`, podstawienie: String.raw`\frac{${tex(s.l0, 0)}}{${tex(s.i)}}`,
  });
  if (N <= 0) return;
  slad.push({
    symbol: 'n', nazwa: 'Względna siła ściskająca', punkt: '5.8.3.1(1)', jednostka: '', wynik: s.n, opis: 'Jaką część nośności samego betonu zajmuje siła w słupie.',
    wzor: String.raw`n = \frac{N_{Ed}}{A_c \cdot f_{cd}}`, podstawienie: String.raw`\frac{${tex(N)} \cdot 10^3}{${tex(g.A, 0)} \cdot ${tex((N * 1e3) / s.n / g.A, 2)}}`,
  });
  if (opcje.przyblizoneAB) {
    slad.push({ symbol: String.raw`A \cdot B`, nazwa: 'Pełzanie i zbrojenie', punkt: '5.8.3.1(1)', jednostka: '', wynik: 0.77, opis: 'Wartości przybliżone, gdy pełzania i zbrojenia jeszcze nie znamy.', wzor: String.raw`A \cdot B`, podstawienie: String.raw`0{,}7 \cdot 1{,}1` });
  } else {
    slad.push({
      symbol: String.raw`\varphi_{ef}`, nazwa: 'Efektywne pełzanie', punkt: '5.8.4(2) (5.19)', jednostka: '', wynik: s.fiEf,
      opis: 'Beton pełza tylko od tej części momentu, która działa stale.',
      wzor: String.raw`\varphi_{ef} = \varphi(\infty,t_0) \cdot \frac{M_{0Eqp}}{M_{0Ed}}`, podstawienie: String.raw`${tex(fi, 2)} \cdot ${tex(fi > 0 ? s.fiEf / fi : 0, 3)}`,
    }, {
      symbol: 'A', nazwa: 'Wpływ pełzania', punkt: '5.8.3.1(1)', jednostka: '', wynik: s.A, opis: 'Im więcej beton pełza, tym mniejsza smukłość wystarczy, żeby liczyć drugi rząd.',
      wzor: String.raw`A = \frac{1}{1 + 0{,}2 \cdot \varphi_{ef}}`, podstawienie: String.raw`\frac{1}{1 + 0{,}2 \cdot ${tex(s.fiEf, 2)}}`,
    }, {
      symbol: 'B', nazwa: 'Wpływ zbrojenia', punkt: '5.8.3.1(1)', jednostka: '', wynik: s.B, opis: 'Mocne zbrojenie usztywnia słup. ω to nośność prętów względem nośności betonu.',
      wzor: String.raw`B = \sqrt{1 + 2 \cdot \omega}`, podstawienie: String.raw`\sqrt{1 + 2 \cdot ${tex(s.omega, 3)}}`,
    });
  }
  slad.push({
    symbol: 'C', nazwa: 'Wpływ momentów na końcach', punkt: '5.8.3.1(1)', jednostka: '', wynik: s.C,
    opis: s.rm === null
      ? `${!dane.stezony ? 'Górę słupa nic poza nim nie trzyma' : 'Moment bierze się głównie z imperfekcji albo z obciążenia na długości słupa'}, więc norma każe przyjąć r_m = 1.`
      : s.rm < 0 ? 'Końce są wygięte w przeciwne strony, więc środek słupa jest prawie prosty i granica rośnie. Momenty są razem z imperfekcją.' : 'Oba końce są wygięte w tę samą stronę, więc granica maleje. Momenty są razem z imperfekcją.',
    wzor: String.raw`C = 1{,}7 - r_m,\quad r_m = \frac{M_{01}}{M_{02}}`, podstawienie: String.raw`1{,}7 - ${s.rm !== null && s.rm < 0 ? `(${tex(s.rm, 3)})` : tex(s.rm ?? 1, s.rm === null ? 0 : 3)}`,
  }, {
    symbol: String.raw`\lambda_{lim,${os}}`, nazwa: 'Smukłość graniczna', punkt: '5.8.3.1(1) (5.13N)', jednostka: '', wynik: s.granica,
    opis: s.smukly ? `Słup jest smuklejszy, ${pl(s.lambda, 1)} > ${pl(s.granica, 1)}, więc trzeba policzyć drugi rząd.` : `Słup jest krępy, ${pl(s.lambda, 1)} ≤ ${pl(s.granica, 1)}, więc drugi rząd wolno pominąć.`,
    wzor: String.raw`\lambda_{lim} = \frac{20 \cdot A \cdot B \cdot C}{\sqrt{n}}`, podstawienie: String.raw`\frac{20 \cdot ${tex(s.A, 3)} \cdot ${tex(s.B, 3)} \cdot ${tex(s.C, 3)}}{\sqrt{${tex(s.n, 3)}}}`,
  });
}

export function opiszMimosrody({ kierunek, smuklosc: { l0 }, mimosrody: e }: MomentyKierunku, { l, opcje: { imperfekcja }, g }: KontekstMomentow, slad: Krok[]): void {
  const os = LITERA[kierunek];
  if (imperfekcja === 'wzor') {
    slad.push({
      symbol: String.raw`\theta_i`, nazwa: 'Odchylenie od pionu', punkt: '5.2(5) (5.1)', jednostka: '‰', wynik: e.thetaI * 1e3,
      opis: 'O tyle słup może wyjść krzywo na budowie. Dla jednego słupa α_m = 1, a α_h zmniejsza odchylenie wysokich słupów, najwyżej do 2/3.',
      wzor: String.raw`\theta_i = \theta_0 \cdot \alpha_h \cdot \alpha_m,\quad \alpha_h = \frac{2}{\sqrt{l}}`, podstawienie: String.raw`\frac{1}{200} \cdot ${tex(e.alfaH, 3)} \cdot 1,\quad \frac{2}{\sqrt{${t(l)}}} = ${tex(2 / Math.sqrt(l), 3)}`,
    });
  }
  slad.push(imperfekcja === 'uklad' ? {
    symbol: `e_{i,${os}}`, nazwa: 'Mimośród od imperfekcji', punkt: '5.2(8)', jednostka: 'mm', wynik: 0,
    opis: 'Przechył jest już policzony w ramie jako siły poziome, więc słup nie dostaje go drugi raz.', wzor: 'e_i = 0', podstawienie: '0',
  } : {
    symbol: `e_{i,${os}}`, nazwa: 'Mimośród od imperfekcji', punkt: imperfekcja === 'uproszczona' ? '5.2(9)' : '5.2(7) (5.2)', jednostka: 'mm', wynik: e.ei,
    opis: 'O tyle siła może leżeć obok osi, bo słup nie jest idealnie prosty.',
    ...(imperfekcja === 'uproszczona' ? { wzor: String.raw`e_i = \frac{l_0}{400}`, podstawienie: String.raw`\frac{${tex(l0, 0)}}{400}` }
      : { wzor: String.raw`e_i = \frac{\theta_i \cdot l_0}{2}`, podstawienie: String.raw`\frac{${tex(e.thetaI, 5)} \cdot ${tex(l0, 0)}}{2}` }),
  }, {
    symbol: `e_{0,${os}}`, nazwa: 'Najmniejszy mimośród', punkt: '6.1(4)', jednostka: 'mm', wynik: e.e0,
    opis: 'Przekrój liczy się co najmniej na taki mimośród, nawet gdy momentu nie ma wcale. To dolna granica, a nie dodatek.',
    wzor: String.raw`e_0 = \max\left(\frac{h}{30}; 20\right)`, podstawienie: String.raw`\max\left(\frac{${t(kierunek === 'pion' ? g.h : g.b)}}{30}; 20\right)`,
  });
}

export function opiszMoment(k: KontekstMomentow, r: MomentyKierunku, dane: DaneKierunku, N: number, s: MomentStrony, slad: Krok[]): void {
  const { krzywizna: q, sztywnosc: z, smuklosc, mimosrody: e } = r;
  const os = LITERA[r.kierunek];
  const { m, fck, Ecm, g } = k;
  const imperfekcja = (N * e.ei) / 1e3;
  slad.push({
    symbol: `M_{02,${os}}`, nazwa: 'Większy moment na końcu', punkt: '5.8.8.2(2)', jednostka: 'kNm', wynik: s.M02, opis: 'Moment z obciążeń powiększony o siłę na mimośrodzie od imperfekcji.',
    wzor: String.raw`M_{02} = M + N_{Ed} \cdot e_i`, podstawienie: String.raw`${tex(s.M02 - imperfekcja, 2)} + ${tex(N)} \cdot ${tex(e.ei / 1e3, 4)}`,
  }, {
    symbol: `M_{01,${os}}`, nazwa: 'Moment na drugim końcu', punkt: '5.8.8.2(2)', jednostka: 'kNm', wynik: s.M01, opis: 'Ujemny, gdy rozciąga przeciwną stronę niż moment na pierwszym końcu.',
    wzor: String.raw`M_{01} = M + N_{Ed} \cdot e_i`, podstawienie: String.raw`${tex(s.M01 - imperfekcja, 2)} + ${tex(N)} \cdot ${tex(e.ei / 1e3, 4)}`,
  });
  if (smuklosc.smukly) {
    slad.push({
      symbol: `M_{0e,${os}}`, nazwa: 'Zastępczy moment w środku', punkt: '5.8.8.2(2) (5.32)', jednostka: 'kNm', wynik: s.M0e,
      ...(dane.stezony && Math.abs(s.M0e - Math.max(0.6 * s.M02 + 0.4 * s.M01, 0.4 * s.M02)) < 1e-9 ? {
        opis: 'Słup najbardziej wygina się w środku, więc drugi rząd dodaje się do momentu, który jest właśnie tam.',
        wzor: String.raw`M_{0e} = \max(0{,}6 \cdot M_{02} + 0{,}4 \cdot M_{01}; 0{,}4 \cdot M_{02})`, podstawienie: String.raw`\max(0{,}6 \cdot ${tex(s.M02, 2)} + 0{,}4 \cdot ${s.M01 < 0 ? `(${tex(s.M01, 2)})` : tex(s.M01, 2)}; 0{,}4 \cdot ${tex(s.M02, 2)})`,
      } : {
        opis: dane.stezony ? 'Coś obciąża słup na długości, więc bierzemy największy moment, a nie wzór dla prostej.' : 'Słup nie jest stężony i najbardziej wygina się przy końcu, więc momentu nie wolno zmniejszyć.',
        wzor: String.raw`M_{0e} = \max M_0(x)`, podstawienie: tex(s.M0e, 2),
      }),
    }, ...(k.opcje.metoda === 'krzywizna' ? [{
      symbol: 'K_r', nazwa: 'Poprawka na siłę podłużną', punkt: '5.8.8.3(3) (5.36)', jednostka: '', wynik: q.Kr, opis: 'Mocno ściskany słup nie zdąży się tak wygiąć, żeby pręty popłynęły.',
      wzor: String.raw`K_r = \min\left(\frac{1 + \omega - n}{1 + \omega - 0{,}4}; 1\right)`, podstawienie: String.raw`\min\left(\frac{1 + ${tex(smuklosc.omega, 3)} - ${tex(smuklosc.n, 3)}}{1 + ${tex(smuklosc.omega, 3)} - 0{,}4}; 1\right)`,
    }, {
      symbol: String.raw`K_\varphi`, nazwa: 'Poprawka na pełzanie', punkt: '5.8.8.3(4) (5.37)', jednostka: '', wynik: q.Kfi, opis: 'Beton pod stałym obciążeniem wygina się z czasem bardziej.',
      wzor: String.raw`K_\varphi = \max\left(1 + \left(0{,}35 + \frac{f_{ck}}{200} - \frac{\lambda}{150}\right) \cdot \varphi_{ef}; 1\right)`,
      podstawienie: String.raw`1 + \left(0{,}35 + \frac{${t(fck)}}{200} - \frac{${tex(smuklosc.lambda)}}{150}\right) \cdot ${tex(smuklosc.fiEf, 2)}`,
    }, {
      symbol: '1/r', nazwa: 'Krzywizna', punkt: '5.8.8.3(1) (5.34)', jednostka: '1/km', wynik: q.krzywizna * 1e6,
      opis: `Krzywizna, przy której pręty zaczynają płynąć, z obiema poprawkami. Wysokość użyteczna d = ${pl(q.d)} mm jest z (5.35), z rozkładu wszystkich prętów.`,
      wzor: String.raw`\frac{1}{r} = K_r \cdot K_\varphi \cdot \frac{\varepsilon_{yd}}{0{,}45 \cdot d}`, podstawienie: String.raw`${tex(q.Kr, 3)} \cdot ${tex(q.Kfi, 3)} \cdot \frac{${tex((m.fyd / m.Es) * 1e3, 3)} \cdot 10^{-3}}{0{,}45 \cdot ${tex(q.d)}}`,
    }, {
      symbol: 'c', nazwa: 'Kształt wygięcia', punkt: '5.8.8.2(4)', jednostka: '', wynik: q.c,
      opis: q.staly === 0 ? 'Żaden moment z obciążeń nie jest po tej samej stronie na całej wysokości słupa, więc wygięcie jest podobne do sinusa i norma daje 10.'
        : `Moment ${pl(q.staly, 1)} kNm jest na całej wysokości słupa, więc słup ugnie się bardziej niż zwykle. Norma daje 10 zwykle i 8, gdy cały moment jest stały. Prostą pomiędzy przyjęliśmy sami, ostrożnie.`,
      wzor: String.raw`c = \max\left(8; 10 - 2{,}5 \cdot \frac{M_{st}}{M_{0,max}}\right)`, podstawienie: String.raw`\max\left(8; 10 - 2{,}5 \cdot \frac{${tex(q.staly, 2)}}{${tex(q.M0, 2)}}\right)`,
    }, {
      symbol: 'e_2', nazwa: 'Ugięcie drugiego rzędu', punkt: '5.8.8.2(3)', jednostka: 'mm', wynik: q.e2, opis: 'O tyle słup odsunie się od linii siły tam, gdzie wygina się najbardziej.',
      wzor: String.raw`e_2 = \frac{1}{r} \cdot \frac{l_0^2}{c}`, podstawienie: String.raw`${tex(q.krzywizna * 1e6, 2)} \cdot 10^{-6} \cdot \frac{${tex(smuklosc.l0, 0)}^2}{${tex(q.c, 2)}}`,
    }, {
      symbol: `M_{2,${os}}`, nazwa: 'Moment drugiego rzędu', punkt: '5.8.8.2(3) (5.33)', jednostka: 'kNm', wynik: s.M2, opis: 'Siła w słupie razy jego własne ugięcie.',
      wzor: String.raw`M_2 = N_{Ed} \cdot e_2`, podstawienie: String.raw`${tex(N)} \cdot ${tex(q.e2 / 1e3, 4)}`,
    }] : [{
      symbol: 'K_c', nazwa: 'Udział betonu', punkt: '5.8.7.2(2) (5.22)', jednostka: '', wynik: z.Kc, opis: 'Rysy i pełzanie zostawiają betonowi tylko część sztywności.',
      wzor: String.raw`K_c = \frac{\sqrt{f_{ck}/20} \cdot \min(n \cdot \lambda/170; 0{,}2)}{1 + \varphi_{ef}}`,
      podstawienie: String.raw`\frac{\sqrt{${t(fck)}/20} \cdot \min(${tex((smuklosc.n * smuklosc.lambda) / 170, 3)}; 0{,}2)}{1 + ${tex(smuklosc.fiEf, 2)}}`,
    }, {
      symbol: 'EI', nazwa: 'Nominalna sztywność', punkt: '5.8.7.2(1) (5.21)', jednostka: 'kNm²', wynik: z.EI, opis: 'Beton z poprawką i wszystkie pręty w całości.',
      wzor: String.raw`EI = K_c \cdot \frac{E_{cm}}{1{,}2} \cdot I_c + E_s \cdot I_s`,
      podstawienie: String.raw`${tex(z.Kc, 4)} \cdot \frac{${tex(Ecm, 0)}}{1{,}2} \cdot ${tex((r.kierunek === 'pion' ? g.I : g.Ibok) * 1e-9, 3)} + ${tex(m.Es, 0)} \cdot ${tex((z.EI * 1e9 - (z.Kc * Ecm * (r.kierunek === 'pion' ? g.I : g.Ibok)) / GAMMA_CE) / m.Es / 1e9, 5)}`,
    }, {
      symbol: 'N_B', nazwa: 'Siła krytyczna', punkt: '5.8.7.3(1)', jednostka: 'kN', wynik: z.NB, opis: 'Siła, przy której słup o tej sztywności by się wyboczył.',
      wzor: String.raw`N_B = \frac{\pi^2 \cdot EI}{l_0^2}`, podstawienie: String.raw`\frac{\pi^2 \cdot ${tex(z.EI, 0)}}{${tex(smuklosc.l0 / 1e3, 3)}^2}`,
    }, {
      symbol: `M_{2,${os}}`, nazwa: 'Moment drugiego rzędu', punkt: '5.8.7.3(1) (5.28), (5.29)', jednostka: 'kNm', wynik: s.M2, opis: 'Im bliżej siły krytycznej, tym szybciej rośnie moment.',
      wzor: String.raw`M_2 = M_{0e} \cdot \frac{\pi^2/8}{N_B/N_{Ed} - 1}`, podstawienie: String.raw`${tex(s.M0e, 2)} \cdot \frac{${tex(Math.PI ** 2 / C0, 3)}}{${tex(z.NB)}/${tex(N)} - 1}`,
    }]));
  }
  const wzor = smuklosc.smukly && dane.stezony ? String.raw`\max(M_{02}; M_{0e} + M_2; M_{01} + 0{,}5 \cdot M_2; N_{Ed} \cdot e_0)` : smuklosc.smukly ? String.raw`\max(M_{02} + M_2; N_{Ed} \cdot e_0)` : String.raw`\max(M_{02}; N_{Ed} \cdot e_0)`;
  const wartosci = smuklosc.smukly && dane.stezony ? [s.M02, s.M0e + s.M2, s.M01 + 0.5 * s.M2, s.Mmin] : smuklosc.smukly ? [s.M0e + s.M2, s.Mmin] : [s.M02, s.Mmin];
  slad.push({
    symbol: `M_{Ed,${os}}`, nazwa: 'Moment obliczeniowy', punkt: '5.8.8.2(1) (5.31), 6.1(4)', jednostka: 'kNm', wynik: s.MEd,
    opis: { koniec: 'Decyduje koniec słupa.', srodek: 'Decyduje środek słupa, bo tam dochodzi drugi rząd.', koniecZDrugimRzedem: 'Decyduje koniec słupa. W słupie przechyłowym drugi rząd jest największy właśnie tam.', drugiKoniec: 'Decyduje drugi koniec z połową drugiego rzędu.', minimum: 'Decyduje najmniejszy mimośród.' }[s.decyduje],
    wzor: `M_{Ed} = ${wzor}`, podstawienie: String.raw`\max(${wartosci.map((v) => tex(v, 2)).join('; ')})`,
  });
}
