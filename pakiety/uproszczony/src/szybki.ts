/**
 * Szybki algorytm, wersja 2: nośność na zginanie, ścinanie i skręcanie, rysa i ugięcie belki, ze wzorów zamkniętych.
 * Bez kolejnych przybliżeń i bez sumowania po długości belki. PN-EN 1992-1-1 z polskim załącznikiem, stal B500. W środku N, mm, MPa.
 *
 * Napisał go model językowy, który widział normę, silnik i każdą swoją pomyłkę. Dziennik prób i test: `eksperyment/wersja-2`.
 * Kod jest zamrożony skrótem, z którego powstały belki do testu. Zmieniony kod to nowa wersja i nowy test.
 */

/** Belka obciążona równomiernie, opisana tak, jak widzi ją projektant. */
export interface Belka {
  /** Szerokość przekroju, w teowym szerokość środnika, i wysokość. */
  b: number;
  h: number;
  /** Szerokość i grubość półki górnej w przekroju teowym. W prostokącie bf = b i hf = 0. */
  bf: number;
  hf: number;
  fck: number;
  /** Otulina strzemienia. */
  c: number;
  nDol: number;
  fiDol: number;
  /** Pręty dolne w drugiej warstwie, tej samej średnicy. 0 = jedna warstwa. */
  nDol2: number;
  nGora: number;
  fiGora: number;
  fiStrz: number;
  ramiona: number;
  rozstaw: number;
  /** Rozpiętość. */
  L: number;
  /** Największy moment prawie stały, kNm: w środku przęsła, a na wsporniku i w belce utwierdzonej przy podporze. */
  Mqp: number;
  schemat: 'swobodna' | 'wspornik' | 'utwierdzona';
}

export interface Wynik {
  /** Nośność na zginanie, kNm. */
  MRd: number;
  /** Nośność na ścinanie, kN. */
  VRd: number;
  /** Nośność na samo skręcanie, kNm. */
  TRd: number;
  /** Szerokość rysy, mm. 0 = belka bez rys. */
  wk: number;
  /** Ugięcie, mm. null w belce utwierdzonej: rysy i skurcz przesuwają w niej momenty, a tego nie da się policzyć bez kolejnych przybliżeń. */
  f: number | null;
}

/** Stal B500 i polskie współczynniki: γ_S = 1,15, γ_C = 1,4 (NA.2.2). */
const FYD = 500 / 1.15;
const GAMMA_C = 1.4;
const ES = 200_000;
/** E_s·ε_cu2: naprężenie, które miałaby stal wydłużona tak, jak skraca się miażdżony beton. */
const ES_ECU = ES * 0.0035;

/** Dodatni pierwiastek równania a·x² + b·x = c. */
const dodatni = (a: number, b: number, c: number): number => (Math.sqrt(b * b + 4 * a * c) - b) / (2 * a);

/** Pochylenie krzyżulców, 1 ≤ ctg θ ≤ 2 (NA.2.5). */
const wGranicach = (ctg: number): number => Math.min(2, Math.max(1, ctg));

const pole = (n: number, fi: number): number => (n * Math.PI * fi * fi) / 4;

/** Wszystko, co zależy tylko od klasy betonu. Przy wielu belkach z jednego betonu wystarczy policzyć to raz. */
export interface Beton {
  fcd: number;
  /** f_ctm i E_cm z tablicy 3.1. */
  fctm: number;
  Ecm: number;
  /** ν·f_cd, wytrzymałość krzyżulców (6.6N). */
  nuFcd: number;
  /** Pełzanie końcowe to φ = phiA + phiB/∛h₀. */
  phiA: number;
  phiB: number;
  /** Skurcz końcowy to ε_cs = k_h·epsCd + epsCa. */
  epsCd: number;
  epsCa: number;
}

/** Wilgotność 50%, cement N, beton obciążony po 28 dniach. */
export function betonO(fck: number): Beton {
  const fcm = fck + 8;
  const fcd = fck / GAMMA_C;
  const a = Math.min(1, 35 / fcm);
  // (B.1) do (B.8c): φ = (1 + 0,5/(0,1·∛h₀)·α₁)·α₂·16,8/√f_cm·1/(0,1 + 28^0,2).
  const phiA = (Math.pow(a, 0.2) * 16.8) / Math.sqrt(fcm) / (0.1 + Math.pow(28, 0.2));
  return {
    fcd, fctm: 0.3 * Math.cbrt(fck * fck), Ecm: 22_000 * Math.pow(fcm / 10, 0.3), nuFcd: 0.6 * (1 - fck / 250) * fcd,
    phiA, phiB: 5 * Math.pow(a, 0.7) * phiA,
    // (B.11), (B.12) i (3.12).
    epsCd: 0.85 * 660 * Math.exp(-0.012 * fcm) * 1.55 * (1 - 0.125) * 1e-6, epsCa: 2.5 * (fck - 10) * 1e-6,
  };
}

/** Przekrój widziany od strony ściskanej: głębokości liczymy od krawędzi ściskanej. */
interface Przekroj {
  b: number;
  h: number;
  /** Półka ściskana. W prostokącie bf = b. */
  bf: number;
  hf: number;
  /** Pręty rozciągane: ile w pierwszej warstwie, średnica, pole i głębokość środka ciężkości. */
  n: number;
  fi: number;
  As: number;
  d: number;
  /** Głębokość pierwszej warstwy, najbliżej krawędzi, oraz pole i głębokość drugiej. */
  d1: number;
  AsII: number;
  dII: number;
  /** Pręty po stronie ściskanej. */
  As2: number;
  d2: number;
  /** Od krawędzi betonu do prętów podłużnych. */
  c: number;
  /** Miarodajny wymiar przekroju 2·A_c/u, od którego zależy wysychanie. */
  h0: number;
  /** Czy strzemiona trzymają pręty ściskane co najwyżej co 15 średnic, 9.2.1.2(3). */
  trzymane: boolean;
}

/** M_Rd, Nmm, 6.1. Wykres paraboliczno-prostokątny (3.17) ma pole 17/21 i środek ciężkości 99/238 od krawędzi. */
function zginanie({ b, bf, hf, As, d, d1, AsII, dII, As2, d2, trzymane }: Przekroj, { fcd }: Beton): number {
  // W teowym oś leży w półce i cała szerokość to b_f, albo niżej, i wtedy wysięgi półki dają stałą siłę Nw. Mniejsza z sił to większy pierwiastek.
  const Nf = (17 / 21) * bf * fcd;
  const Nc = (17 / 21) * b * fcd;
  const Nw = (bf - b) * hf * fcd;
  // Ściskane wypierają beton, więc zostaje z nich część 1 − f_cd/f_yd. Rozciągane, gdy oś leży nad nimi, liczą się w całości.
  const As2n = trzymane ? As2 * (1 - fcd / FYD) : 0;
  // Równowaga sił to zawsze równanie kwadratowe na oś obojętną x. Pręt płynie (±A·f_yd) albo jest sprężysty (A·E·ε_cu·(d − x)/x).
  // Suma sił rośnie z x, więc mniejsza z dwóch sił w pręcie dolnym to mniejszy z dwóch pierwiastków, a w górnym większy.
  const zBetonem = (Cx: number, C0: number): number => (Nw > 0 ? Math.max(dodatni(Nf, Cx, C0), dodatni(Nc, Cx + Nw, C0)) : dodatni(Nc, Cx, C0));
  const zGornym = (Cx: number, C0: number): number => Math.min(
    zBetonem(Cx - As2 * FYD, C0),
    Math.max(zBetonem(Cx + As2n * FYD, C0), zBetonem(Cx + As2n * ES_ECU, C0 + As2n * ES_ECU * d2), zBetonem(Cx + As2 * ES_ECU, C0 + As2 * ES_ECU * d2)));
  // Druga warstwa leży bliżej osi, więc może jeszcze nie płynąć, gdy pierwsza już płynie.
  const AsI = As - AsII;
  const x = Math.min(zGornym(-As * FYD, 0), zGornym(As * ES_ECU, As * ES_ECU * d), AsII > 0 ? zGornym(AsII * ES_ECU - AsI * FYD, AsII * ES_ECU * dII) : Infinity);
  const sigma2 = Math.max(-FYD, Math.min(FYD, (ES_ECU * (x - d2)) / x));
  // Momenty sił względem krawędzi ściskanej.
  const wDole = AsI * Math.min(FYD, (ES_ECU * (d1 - x)) / x) * d1 + AsII * Math.min(FYD, (ES_ECU * (dII - x)) / x) * dII;
  const wBetonie = Nf * x < Nc * x + Nw ? (99 / 238) * Nf * x * x : (99 / 238) * Nc * x * x + (Nw * hf) / 2;
  return wDole - wBetonie - (sigma2 < 0 ? As2 : As2n) * sigma2 * d2;
}

/** V_Rd, N, 6.2. `ramie` to pole jednego ramienia strzemienia na 1 mm belki razy f_ywd. */
function scinanie({ b, As, d }: Przekroj, { fck, ramiona }: Belka, { nuFcd }: Beton, ramie: number): number {
  const strzemion = ramiona * ramie;
  // Najlepszy kąt krzyżulców zrównuje strzemiona (6.8) z betonem (6.9).
  const ctg = wGranicach(Math.sqrt(Math.max(0, (b * nuFcd) / strzemion - 1)));
  const kratownica = 0.9 * d * Math.min(strzemion * ctg, (b * nuFcd) / (ctg + 1 / ctg));
  // Sam beton (6.2.a), (6.2.b). Gdy przenosi więcej niż kratownica, liczy się on.
  const k = Math.min(2, 1 + Math.sqrt(200 / d));
  const vRdc = Math.max((0.18 / GAMMA_C) * k * Math.cbrt(100 * Math.min(0.02, As / (b * d)) * fck), 0.035 * k * Math.sqrt(k * fck));
  return Math.max(vRdc * b * d, kratownica);
}

/** T_Rd samego skręcania, Nmm, 6.3.2: rura o ściance t_ef, w ściance jedno ramię strzemienia, z prętów podłużnych dwa razy słabszy pas. */
function skrecanie({ b, h, As, d1, As2, d2 }: Przekroj, { fctm, nuFcd }: Beton, ramie: number): number {
  const tef = Math.max((b * h) / (2 * (b + h)), 2 * (h - d1), 2 * d2);
  if (tef >= Math.min(b, h)) return 0;
  const Ak = (b - tef) * (h - tef);
  const pas = (Math.min(As, As2) * FYD) / (b + h - 2 * tef);
  // Najlepszy kąt: strzemiona wyczerpują się razem z betonem albo razem z prętami podłużnymi, zależnie co wcześniej.
  const ctg = wGranicach(Math.sqrt(Math.min(Math.max(0, (nuFcd * tef) / ramie - 1), pas / ramie)));
  // (6.30), (6.26) z (6.8) i (6.28), każde podzielone przez 2·A_k. Gdy więcej niesie beton bez rys (6.31), liczy się on, f_ctd = 0,7·f_ctm/γ_C.
  const kratownica = Math.min((nuFcd * tef) / (ctg + 1 / ctg), ramie * ctg, pas / ctg);
  return 2 * Ak * Math.max(((0.7 * fctm) / GAMMA_C) * tef, kratownica);
}

/** Sztywność przekroju po latach, bez rys (I) i w rysie (II). Krzywizny od skurczu są już pomnożone przez E_s. */
interface Fazy {
  Mcr: number;
  /** Oś obojętna w rysie i bez rys. */
  x: number;
  y: number;
  ae: number;
  /** α_e/I: krzywizna razy E_s od momentu 1 Nmm. */
  kI: number;
  kII: number;
  csI: number;
  csII: number;
}

/** @param razy ile razy szybciej pełza beton: 1 = zwykłe pełzanie, 0 = chwila po obciążeniu */
function fazy({ b, h, bf, hf, h0, As, d, d1, AsII, dII, As2, d2 }: Przekroj, { fctm, Ecm, phiA, phiB, epsCd, epsCa }: Beton, razy = 1): Fazy {
  // k_h z tablicy 3.3, liniowo między wierszami.
  const kh = Math.min(1, Math.max(1.15 - 0.0015 * h0, 1.05 - 0.001 * h0, 0.825 - 0.00025 * h0, 0.7));
  // α_e = E_s·(1 + φ)/E_cm (7.20). Pręt zajmuje miejsce betonu, stąd α_e − 1.
  const ae = (ES * (1 + razy * (phiA + phiB / Math.cbrt(h0)))) / Ecm;
  const skurcz = ES * ae * (kh * epsCd + epsCa);

  // Bez rys: pręty zamienione na beton, a za każdy mm². Oś od krawędzi ściskanej i moment bezwładności. Półka to dodatkowe pole Af.
  const Af = (bf - b) * hf;
  const suma = As + As2;
  const S = As * d + As2 * d2;
  const J = (As - AsII) * d1 * d1 + AsII * dII * dII;
  const Sc = (b * h * h + Af * hf) / 2;
  const os = (a: number): number => (Sc + a * S) / (b * h + Af + a * suma);
  const I = (a: number, y: number): number => (b * h * h * h + Af * hf * hf) / 3 + a * (J + As2 * d2 * d2) - (Sc + a * S) * y;
  // Moment rysujący, 7.4.3(3). Moduł bez pełzania, bo rysa powstaje zaraz po obciążeniu.
  const a0 = ES / Ecm - 1;
  const y0 = os(a0);
  const y1 = os(ae - 1);
  const I1 = I(ae - 1, y1);

  // W rysie beton rozciągany nie pracuje. Oś leży w półce albo niżej, w środniku.
  const B = ae * As + (ae - 1) * As2;
  const C = ae * As * d + (ae - 1) * As2 * d2;
  const wPolce = dodatni(bf / 2, B, C);
  const x = wPolce <= hf || Af === 0 ? wPolce : dodatni(b / 2, B + Af, C + (Af * hf) / 2);
  const betonu = x <= hf ? (bf * x * x * x) / 3 : (b * x * x * x) / 3 + Af * (x * (x - hf) + (hf * hf) / 3);
  const I2 = betonu + ae * (J - As * x * (2 * d - x)) + (ae - 1) * As2 * (x - d2) * (x - d2);
  // Skurcz (7.21): pręty nie dają betonowi się skrócić, więc go wyginają.
  return { Mcr: (fctm * I(a0, y0)) / (h - y0), x, y: y1, ae, kI: ae / I1, kII: ae / I2, csI: (skurcz * (S - suma * y1)) / I1, csII: (skurcz * (S - suma * x)) / I2 };
}

/** Szerokość rysy, mm, 7.3.4. */
function rysa({ b, h, n, fi, As, d, d1, AsII, dII, c }: Przekroj, { fctm, Ecm }: Beton, { x, kII, Mcr }: Fazy, M: number): number {
  if (M <= Mcr) return 0;
  const sigmaS = kII * M * (d1 - x);
  // Pas betonu, który pręty wciągają do współpracy, 7.3.2(3).
  const hc = Math.min(2.5 * (h - d), (h - x) / 3, h / 2);
  // Pręty leżą głębiej niż ten pas: rozstaw (7.14) razy wydłużenie krawędzi.
  if (h - d1 > hc) return (1.3 * (h - x) * kII * M * (h - x)) / ES;
  const ro = (h - dII > hc ? As - AsII : As) / (b * hc);
  // Rozstaw rys (7.11) z k_1 = 0,8 i k_2 = 0,5. Pręty rzadsze niż co 5(c + φ/2) rys nie zagęszczają, wtedy (7.14).
  const rzadkie = (b - 2 * c - fi) / (n - 1) > 5 * (c + fi / 2);
  const rozstaw = rzadkie ? 1.3 * (h - x) : 3.4 * c + (0.17 * fi) / ro;
  // Wydłużenie stali mniej pomoc betonu między rysami (7.9), obciążenie długotrwałe, k_t = 0,4.
  return (rozstaw * Math.max(sigmaS - 0.4 * fctm * (1 / ro + ES / Ecm), 0.6 * sigmaS)) / ES;
}

/**
 * Skurcz potrafi wygiąć belkę w górę prawie tak mocno, jak obciążenie w dół. Wtedy w środku przęsła albo na końcu wspornika zostaje
 * prawie zero, a największe ugięcie jest gdzie indziej, więc sprawdzamy też drugie miejsce.
 */
const najwieksze = (odMomentu: number, odSkurczu: number, p: number, q: number, L: number): number =>
  (L * L * Math.max(Math.abs(odMomentu + odSkurczu), Math.abs(p * odMomentu + q * odSkurczu))) / ES;

/**
 * Ugięcie w środku belki swobodnie podpartej, mm. To krzywizna razy trójkąt, zsumowane po belce.
 * Belka jest zarysowana tylko tam, gdzie M(ξ) = M·(1 − ξ²) > M_cr, czyli do ξ = a od środka, a ζ = 1 − 0,5·(M_cr/M(ξ))² (7.19) maleje
 * w stronę podpór. Tę całkę da się policzyć na kartce, m = M_cr/M:
 *   ∫₀ᵃ ζ·(1 − ξ²)(1 − ξ) dξ = a − a²/2 − a³/3 + a⁴/4 − 0,5·m²·ln(1 + a)
 *   ∫₀ᵃ ζ·(1 − ξ) dξ         = a − a²/2 − 0,5·m²·(½·ln(1 + a) − ¼·ln m + a/(2(1 + a)))
 */
function ugiecieSwobodnej({ Mcr, kI, kII, csI, csII }: Fazy, M: number, L: number): number {
  const m = Math.min(1, Mcr / M);
  const a = Math.sqrt(1 - m);
  const ln = Math.log(1 + a);
  const odMomentu = a * (1 - a * (1 / 2 + a * (1 / 3 - a / 4))) - 0.5 * m * m * ln;
  const odSkurczu = a * (1 - a / 2) - 0.5 * m * m * (ln / 2 - Math.log(m) / 4 + a / (2 + 2 * a));
  // Bez rys: 5/48 od momentu i 1/8 od skurczu. W ćwierci przęsła ugięcie od momentu to 0,7125 największego, a od skurczu 0,75.
  return najwieksze((5 / 48) * kI * M + ((kII - kI) * M * odMomentu) / 4, csI / 8 + ((csII - csI) * odSkurczu) / 4, 0.7125, 0.75, L);
}

/**
 * Ugięcie końca wspornika, mm. Tak samo, tylko M(t) = M·t², gdzie t liczy się od wolnego końca, a rysa zaczyna się w t = √m:
 *   ∫ ζ·t³ dt = (1 − m²)/4 + m²·ln m/4,   ∫ ζ·t dt = (1 − m)(2 − m)/4,   od √m do 1.
 */
function ugiecieWspornika({ Mcr, kI, kII, csI, csII }: Fazy, M: number, L: number): number {
  const m = Math.min(1, Mcr / M);
  const odMomentu = 1 - m * m * (1 - Math.log(m));
  // W 0,634 długości od podpory ugięcie od momentu to 0,518 ugięcia końca, a od skurczu 0,402.
  return najwieksze((kI * M + (kII - kI) * M * odMomentu) / 4, (2 * csI + (csII - csI) * (1 - m) * (2 - m)) / 4, 0.518, 0.402, L);
}

/**
 * O ile przybywa ugięcia, gdy beton jest ściśnięty powyżej 0,45·f_ck i pełza szybciej, 3.1.4(4) i (3.7), mm.
 * Dodatkowa krzywizna jest największa przy największym momencie i znika tam, gdzie ściskanie spada do 0,45·f_ck.
 * Pomiędzy przyjmujemy parabolę. To jedyne miejsce w tym pliku, w którym kształt jest przybliżony.
 */
function doPelzania(p: Przekroj, beton: Beton, f: Fazy, fck: number, M: number, L: number, wspornik: boolean): number {
  const pekniety = M > f.Mcr;
  const teraz = fazy(p, beton, 0);
  // Ściskanie na krawędzi zaraz po obciążeniu, potem część siły przejmują pręty.
  const k = (M * (pekniety ? teraz.kII * teraz.x : teraz.kI * teraz.y)) / teraz.ae / fck;
  if (k <= 0.45) return 0;
  const szybciej = fazy(p, beton, Math.exp(1.5 * (Math.min(k, 1) - 0.45)));
  const zeta = pekniety ? 1 - 0.5 * (f.Mcr / M) ** 2 : 0;
  const krzywizna = (q: Fazy): number => zeta * (q.kII * M + q.csII) + (1 - zeta) * (q.kI * M + q.csI);
  const g = 0.45 / k;
  const a = Math.sqrt(1 - g);
  const waga = wspornik ? 1 - g : a * (2 / 3 - a * (1 / 4 + a * (2 / 15 - a / 12)));
  return (L * L * (krzywizna(szybciej) - krzywizna(f)) * waga) / 4 / ES;
}

/** Przekrój od strony ściskanej. `gora` znaczy, że rozciągane są pręty górne. */
function przekroj(b: Belka, rozciagana: 'dol' | 'gora'): Przekroj {
  const c = b.c + b.fiStrz;
  const [n, fi, nII, n2, fi2] = rozciagana === 'gora' ? [b.nGora, b.fiGora, 0, b.nDol, b.fiDol] : [b.nDol, b.fiDol, b.nDol2, b.nGora, b.fiGora];
  const AsI = pole(n, fi);
  const AsII = pole(nII, fi);
  const As = AsI + AsII;
  const d1 = b.h - c - fi / 2;
  // Odstęp warstw w świetle, 8.2(2): średnica, ale nie mniej niż 21 mm (kruszywo 16 mm i 5 mm).
  const dII = d1 - fi - Math.max(fi, 21);
  // Szerokość współpracująca, 5.3.2.1: wysięg półki do 0,2·l₀ zostaje, większy liczy się z (5.7a).
  const wysieg = (b.bf - b.b) / 2;
  const wspolpracuje = wysieg <= 0.2 * b.L ? wysieg : Math.min(0.2 * wysieg + 0.1 * b.L, 0.2 * b.L);
  return {
    b: b.b, h: b.h, bf: b.b + 2 * wspolpracuje, hf: b.hf, h0: (b.b * b.h + (b.bf - b.b) * b.hf) / (b.bf + b.h),
    n, fi, As, d: (AsI * d1 + AsII * dII) / As, d1, AsII, dII, As2: pole(n2, fi2), d2: c + fi2 / 2, c, trzymane: b.rozstaw <= 15 * fi2,
  };
}

/**
 * Wszystkie pięć wielkości. Nośności dotyczą przekroju z największym momentem: środka przęsła, a na wsporniku i w belce utwierdzonej podpory.
 * Beton można podać gotowy, gdy belek z tego samego betonu jest wiele.
 * @param pelzanie `liniowe` to założenie pierwszego etapu eksperymentu, `nieliniowe` liczy dzisiejszy silnik
 */
export function policzSzybko(b: Belka, beton: Beton = betonO(b.fck), pelzanie: 'liniowe' | 'nieliniowe' = 'nieliniowe'): Wynik {
  const p = przekroj(b, b.schemat === 'swobodna' ? 'dol' : 'gora');
  const ramie = (pole(1, b.fiStrz) / b.rozstaw) * FYD;
  const M = b.Mqp * 1e6;
  const f = fazy(p, beton);
  let wk = rysa(p, beton, f, M);
  let ugiecie: number | null = null;
  if (b.schemat === 'swobodna') ugiecie = ugiecieSwobodnej(f, M, b.L);
  else if (b.schemat === 'wspornik') ugiecie = ugiecieWspornika(f, M, b.L);
  else {
    // W przęśle moment jest dwa razy mniejszy, a rozciągany jest dół.
    const dol = przekroj(b, 'dol');
    wk = Math.max(wk, rysa(dol, beton, fazy(dol, beton), M / 2));
  }
  if (ugiecie !== null && pelzanie === 'nieliniowe') ugiecie += doPelzania(p, beton, f, b.fck, M, b.L, b.schemat === 'wspornik');
  return { MRd: zginanie(p, beton) / 1e6, VRd: scinanie(p, b, beton, ramie) / 1e3, TRd: skrecanie(p, beton, ramie) / 1e6, wk, f: ugiecie };
}
