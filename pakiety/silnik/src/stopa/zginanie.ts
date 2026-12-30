/** Zginanie: stopa to wsporniki wystające ze słupa, zginane w górę odporem gruntu. Zbrojenie, minimum, rozstaw i ścinanie jak w belce. */
import { siegaPoza } from '../przekroj/kawalki.ts';
import { minOdstepPretow } from '../przekroj/prety.ts';
import { pl, tex, texKrotko as t } from '../sgn/wspolne.ts';
import type { Krok } from '../wyniki.ts';
import { drugi, type DaneStopy, type KierunekStopy } from './dane.ts';
import type { CiezarStopy, KombinacjaStopy } from './obciazenia.ts';
import { cm2, KIERUNKI_PRACY, materialyStopy, odporNetto, podparcia, pretOdKoncaDoKonca, pretyStopy, zakotwieniePreta, type OdporNetto, type Podparcie } from './przekroje.ts';
import { prostokat, type PunktRzutu } from './pole.ts';

/** O tyle w głąb słupa zaczyna się wspornik, część jego szerokości. 9.8.2.2(3) przyjmuje tak samo przy zakotwieniu. */
const W_GLAB = 0.15;
/** Graniczne położenie osi obojętnej, przy którym stal jeszcze płynie. Dalej beton miażdży się pierwszy. */
const ksiGraniczne = (lambda: number, epsCu: number, fyd: number, Es: number): number => (lambda * epsCu) / (epsCu + fyd / Es);

export interface Wspornik {
  kierunek: KierunekStopy;
  /** 1 = po dodatniej stronie słupa. */
  strona: 1 | -1;
  podparcie: Podparcie;
  /** Gdzie jest przekrój, m od środka podstawy, i jak daleko od niego do krawędzi. */
  x: number;
  dlugosc: number;
  obszar: PunktRzutu[];
}

export function wsporniki(dane: DaneStopy, kierunek: KierunekStopy, podparcie: Podparcie, przekroj = dane.opcje.przekroj, ksztalt = dane.opcje.wsporniki): Wspornik[] {
  const { stopnie, przesuniecie: p } = dane.stopa;
  const a = stopnie[0]!;
  const w = drugi(kierunek);
  const bok = podparcie.bok[kierunek];
  const slup = podparcie.stopien === stopnie.length - 1;
  const od = bok / 2 - (slup && przekroj === 'wGlebi' ? W_GLAB * bok : 0);
  return ([1, -1] as const).flatMap((strona): Wspornik[] => {
    const x = p[kierunek] + strona * od;
    const krawedz = (strona * a[kierunek]) / 2;
    const dlugosc = strona * (krawedz - x);
    if (dlugosc <= 1e-9) return [];
    const punkt = (u: number, v: number): PunktRzutu => (kierunek === 'L' ? { L: u, B: v } : { L: v, B: u });
    const pol = ksztalt === 'trapezowe' ? podparcie.bok[w] / 2 : null;
    const wsrodku = pol === null ? [-a[w] / 2, a[w] / 2] as const : [p[w] - pol, p[w] + pol] as const;
    const rogi = [punkt(x, wsrodku[0]), punkt(krawedz, -a[w] / 2), punkt(krawedz, a[w] / 2), punkt(x, wsrodku[1])];
    return [{ kierunek, strona, podparcie, x, dlugosc, obszar: strona * (kierunek === 'L' ? 1 : -1) > 0 ? rogi : rogi.toReversed() }];
  });
}

export interface MomentWspornika {
  wspornik: Wspornik;
  /** Dodatni rozciąga dół, kNm na całą szerokość. */
  M: number;
  /** Wypadkowy odpór na wsporniku, kN. */
  R: number;
}

export interface ZginanieStopy extends MomentWspornika {
  /** Wysokość użyteczna i ramię sił, mm. */
  d: number;
  z: number;
  mu: number;
  /** Potrzebne na moment, najmniejsze dopuszczalne i przyjęte, mm². Nieskończone = beton nie zrównoważy momentu. */
  As: number;
  AsMin: number;
  AsPrzyjete: number;
  wytezenie: number;
  /** Ten sam moment policzony w licu, w głębi słupa i na trapezach. Do porównania. */
  inaczej: { lico: number; wGlebi: number; trapezowe: number };
  /** Moment, który rozciąga górę: oderwana część wisi na słupie, kNm. 0 = nigdzie. */
  MGora: number;
}

export function momentWspornika(netto: OdporNetto, w: Wspornik): MomentWspornika {
  const { R, M } = netto.na(w.obszar);
  return { wspornik: w, R, M: w.strona * (M[w.kierunek] - w.x * R) };
}

const krok = (symbol: string, nazwa: string, opis: string, wynik: number, jednostka: string, wzor: string, podstawienie: string, punkt = ''): Krok =>
  ({ symbol, nazwa, opis, wynik, jednostka, wzor, podstawienie, punkt });

/** Potrzebne zbrojenie jednego przekroju. b i d w mm. */
export function zbrojenieNaMoment(dane: DaneStopy, k: KombinacjaStopy, M: number, b: number, d: number): { mu: number; z: number; As: number } {
  const { beton, stal, opcje } = dane;
  const { fcd, fyd } = materialyStopy(dane, k.sytuacja);
  const mu = Math.max(0, M * 1e6) / (b * d * d * beton.eta * fcd);
  const xi = mu < 0.5 ? 1 - Math.sqrt(1 - 2 * mu) : Infinity;
  if (xi > ksiGraniczne(beton.lambda, beton.epsCu3, fyd, stal.Es)) return { mu, z: 0, As: Infinity };
  const z = Math.min(opcje.ramie, 1 - xi / 2) * d;
  return { mu, z, As: Math.max(0, M * 1e6) / (z * fyd) };
}

/** Najgorszy wspornik w jednym kierunku i jednej kombinacji. null = stopa się przewraca albo nic nie wystaje poza słup. */
export function zginanieStopy(dane: DaneStopy, ciezar: CiezarStopy, k: KombinacjaStopy, kierunek: KierunekStopy, slad?: Krok[]): ZginanieStopy | null {
  const netto = odporNetto(dane, ciezar, k);
  if (!netto) return null;
  const pret = pretyStopy(dane)[kierunek];
  const listaPodparc = podparcia(dane.stopa);
  const momenty = listaPodparc.flatMap((p) => wsporniki(dane, kierunek, p)).map((w) => {
    const m = momentWspornika(netto, w);
    const d = w.podparcie.h - pret.a;
    return { ...m, d, ...zbrojenieNaMoment(dane, k, m.M, w.podparcie.szerokosc[kierunek] * 1e3, d) };
  });
  const naj = momenty.reduce<(typeof momenty)[number] | null>((a, b) => (!a || b.As > a.As || (b.As === a.As && b.M > a.M) ? b : a), null);
  if (!naj) return null;
  const { beton, stal } = dane;
  const b = dane.stopa.stopnie[0]![drugi(kierunek)] * 1e3;
  const pelne = listaPodparc[0]!.h - pret.a;
  const AsMin = Math.max((0.26 * beton.fctm) / stal.fyk, 0.0013) * b * pelne;
  const wSlupie = (przekroj: 'lico' | 'wGlebi', ksztalt: 'prostokatne' | 'trapezowe') =>
    Math.max(0, ...wsporniki(dane, kierunek, listaPodparc[0]!, przekroj, ksztalt).map((w) => momentWspornika(netto, w).M));
  const wynik: ZginanieStopy = {
    ...naj, AsMin, AsPrzyjete: pret.As, wytezenie: Math.max(naj.As, AsMin) / pret.As,
    inaczej: { lico: wSlupie('lico', 'prostokatne'), wGlebi: wSlupie('wGlebi', 'prostokatne'), trapezowe: wSlupie(dane.opcje.przekroj, 'trapezowe') },
    MGora: Math.max(0, ...momenty.map((m) => -m.M)),
  };
  if (slad) opiszZginanie(dane, k, wynik, b, pelne, slad);
  return wynik;
}

function opiszZginanie(dane: DaneStopy, k: KombinacjaStopy, r: ZginanieStopy, b: number, dPelne: number, slad: Krok[]): void {
  const { wspornik: w } = r;
  const { kierunek: q, podparcie: p } = w;
  const c = p.bok[q];
  const slup = p.stopien === dane.stopa.stopnie.length - 1;
  const wGlab = slup && dane.opcje.przekroj === 'wGlebi';
  const trapez = dane.opcje.wsporniki === 'trapezowe';
  const { beton, stal } = dane;
  const { fyd } = materialyStopy(dane, k.sytuacja);
  const pret = pretyStopy(dane)[q];
  const lc = `c_{${q}}`;
  slad.push(
    krok(`s_{${q}}`, 'Wysięg wspornika', wGlab ? 'Od krawędzi stopy do miejsca 0,15 szerokości słupa za jego licem. Dopiero tam słup naprawdę utwierdza stopę.' : `Od krawędzi stopy do lica: ${p.nazwa.toLowerCase()}.`, w.dlugosc, 'm',
      `s_{${q}} = \\frac{${q}}{2} - ${wGlab ? String.raw`0{,}35 \cdot ${lc}` : String.raw`\frac{${lc}}{2}`}${dane.stopa.przesuniecie[q] ? ` ${w.strona > 0 ? '-' : '+'} e_c` : ''}`,
      String.raw`\frac{${t(dane.stopa.stopnie[0]![q])}}{2} - ${wGlab ? String.raw`0{,}35 \cdot ${t(c, 3)}` : String.raw`\frac{${t(c, 3)}}{2}`}${dane.stopa.przesuniecie[q] ? ` ${w.strona > 0 ? '-' : '+'} (${t(dane.stopa.przesuniecie[q], 3)})` : ''}`, '9.8.2.2(3)'),
    krok('R', 'Odpór gruntu na wsporniku', `Tylko od siły ze słupa. Ciężar stopy i gruntu schodzi wprost w podłoże i niczego nie zgina.${trapez ? ' Wspornik jest trapezem między narożami słupa i stopy.' : ''}`, r.R, 'kN',
      String.raw`R = \int_{A_s} (q - q_G)\,dA`, String.raw`${tex(r.R / (trapez ? poleTrapezu(w, dane) : w.dlugosc * (b / 1e3)), 1)} \cdot ${trapez ? tex(poleTrapezu(w, dane), 3) : `${t(w.dlugosc, 3)} \\cdot ${t(b / 1e3)}`}`),
    krok(`M_{Ed,${q}}`, 'Moment wspornika', 'Wypadkowa odporu razy odległość od przekroju. Przy nierównym nacisku leży bliżej mocniej dociskanej krawędzi.', r.M, 'kNm', `M_{Ed,${q}} = R \\cdot z_R`,
      `${tex(r.R, 1)} \\cdot ${tex(r.R === 0 ? 0 : r.M / r.R, 3)}`, '5.3.2.2(3)'),
    krok(`d_{${q}}`, 'Wysokość użyteczna', dane.stopa.zbrojenie.dolem === q ? 'Pręty tego kierunku leżą najniżej.' : 'Pręty tego kierunku leżą na poprzecznych, więc wyżej.', r.d, 'mm', dane.stopa.zbrojenie.dolem === q ? String.raw`d = h - c_{nom} - \frac{\phi}{2}` : String.raw`d = h - c_{nom} - \phi_1 - \frac{\phi}{2}`,
      `${t(p.h)} - ${t(dane.stopa.zbrojenie.otulina)} ${dane.stopa.zbrojenie.dolem === q ? '' : `- ${t(dane.stopa.zbrojenie[drugi(q)].srednica)} `}- \\frac{${t(pret.srednica)}}{2}`),
    krok(String.raw`\mu`, 'Względny moment', 'Stopa jest gruba, więc beton jest zginany słabo i moment jest mały.', r.mu, '', String.raw`\mu = \frac{M_{Ed}}{f_{cd} \cdot b \cdot d^2}`,
      String.raw`\frac{${tex(r.M, 1)} \cdot 10^6}{${tex(materialyStopy(dane, k.sytuacja).fcd * beton.eta, 2)} \cdot ${t(p.szerokosc[q] * 1e3)} \cdot ${t(r.d, 1)}^2}`, '3.1.7(3)'),
    r.z < dane.opcje.ramie * r.d - 1e-9
      ? krok('z', 'Ramię sił', 'Odległość między ściskanym betonem a prętami, z równowagi.', r.z, 'mm', String.raw`z = \frac{d}{2} \cdot (1 + \sqrt{1 - 2 \cdot \mu})`, String.raw`\frac{${t(r.d, 1)}}{2} \cdot (1 + \sqrt{1 - 2 \cdot ${tex(r.mu, 4)}})`, '3.1.7(3)')
      : krok('z', 'Ramię sił', `Odległość między ściskanym betonem a prętami. Na zajęciach przyjmuje się ${pl(dane.opcje.ramie, 2)}·d.`, r.z, 'mm', `z = ${t(dane.opcje.ramie)} \\cdot d`, `${t(dane.opcje.ramie)} \\cdot ${t(r.d, 1)}`, '9.8.2.2(3)'),
    krok(`A_{s,${q}}`, 'Potrzebne zbrojenie', 'Na całą szerokość stopy.', cm2(r.As), 'cm²', `A_{s,${q}} = \\frac{M_{Ed}}{f_{yd} \\cdot z}`, String.raw`\frac{${tex(r.M, 1)} \cdot 10^6}{${tex(fyd)} \cdot ${tex(r.z)}} \cdot 10^{-2}`),
    krok('A_{s,min}', 'Zbrojenie minimalne', r.AsMin > r.As ? 'Większe od potrzebnego na moment, więc to ono decyduje.' : 'Mniejsze od potrzebnego na moment, więc nie decyduje.', cm2(r.AsMin), 'cm²',
      String.raw`A_{s,min} = \max\left(0{,}26 \cdot \frac{f_{ctm}}{f_{yk}}; 0{,}0013\right) \cdot b \cdot d`, String.raw`\max(0{,}26 \cdot \frac{${tex(beton.fctm, 2)}}{${t(stal.fyk)}}; 0{,}0013) \cdot ${t(b)} \cdot ${t(dPelne, 1)} \cdot 10^{-2}`, '9.2.1.1(1) (9.1N)'),
    krok('A_{s,prov}', 'Przyjęte zbrojenie', `${pret.liczba}⌀${pl(pret.srednica)} co ${pl(pret.rozstaw)} mm.`, cm2(r.AsPrzyjete), 'cm²', String.raw`A_{s,prov} = n \cdot \frac{\pi \cdot \phi^2}{4}`, String.raw`${pret.liczba} \cdot \frac{\pi \cdot ${t(pret.srednica)}^2}{4} \cdot 10^{-2}`),
  );
  if (r.MGora > 0) {
    slad.push(krok('M_{Ed,g}', 'Moment, który rozciąga górę', 'Oderwana część stopy wisi na słupie razem z gruntem, który na niej leży.', r.MGora, 'kNm', String.raw`M_{Ed,g} = \int (q_G - q) \cdot x\,dA`, tex(r.MGora, 1)));
  }
}

const poleTrapezu = (w: Wspornik, { stopa }: DaneStopy): number => (w.dlugosc * (w.podparcie.bok[drugi(w.kierunek)] + stopa.stopnie[0]![drugi(w.kierunek)])) / 2;

/** Rozstaw prętów, mm: co najmniej tyle w świetle i najwyżej tyle w osiach. */
export interface RozstawStopy {
  wSwietle: number;
  min: number;
  osiowo: number;
  max: number;
}

/**
 * Rozdział 9.8 nie podaje rozstawu, więc bierzemy go z płyt: przy sile skupionej najwyżej 2h i 250 mm, 9.3.1.1(3). Pręty wzdłuż ławy są
 * rozdzielcze, więc wolno im stać rzadziej: 3h i 400 mm.
 */
export function rozstawPretow(dane: DaneStopy, kierunek: KierunekStopy): RozstawStopy {
  const { rozstaw, srednica } = pretyStopy(dane)[kierunek];
  const h = podparcia(dane.stopa)[0]!.h;
  const rozdzielcze = dane.stopa.rodzaj === 'lawa' && kierunek === 'L';
  return { wSwietle: rozstaw - srednica, min: minOdstepPretow(srednica, dane.kruszywo), osiowo: rozstaw, max: rozdzielcze ? Math.min(3 * h, 400) : Math.min(2 * h, 250) };
}

export interface ScinanieStopy {
  kierunek: KierunekStopy;
  strona: 1 | -1;
  podparcie: Podparcie;
  /** Przekrój, m od środka podstawy: w odległości d od lica albo dalej, tam, gdzie pręty przestają się liczyć. */
  x: number;
  d: number;
  /** Ile pręta jest za przekrojem i ile musi go być, żeby się liczył, l_bd + d, mm. */
  zaPrzekrojem: number;
  potrzeba: number;
  /** Pręty, które się liczą, mm². 0 = kończą się za blisko. */
  Asl: number;
  VEd: number;
  VRdc: number;
  wytezenie: number;
}

/**
 * Ścinanie jednokierunkowe na całej szerokości stopy, 6.2.1(8). Najgorzej jest w odległości d od lica albo dalej, w pierwszym przekroju,
 * za którym pręta zostaje mniej niż l_bd + d: siła jest tam mniejsza, ale nośność spada do v_min. null = przekrój wypada poza stopą.
 */
export function scinanieStopy(dane: DaneStopy, ciezar: CiezarStopy, k: KombinacjaStopy, kierunek: KierunekStopy, slad?: Krok[]): ScinanieStopy | null {
  const netto = odporNetto(dane, ciezar, k);
  if (!netto) return null;
  const { stopnie } = dane.stopa;
  const a = stopnie[0]!;
  const w = drugi(kierunek);
  const pret = pretyStopy(dane)[kierunek];
  const { fck } = dane.beton;
  const { gammaC } = materialyStopy(dane, k.sytuacja);
  const { lbd } = zakotwieniePreta(dane, k.sytuacja, kierunek);
  const kawalek = pretOdKoncaDoKonca(dane.stopa, kierunek);
  const nosnosc = (b: number, d: number, Asl: number) => {
    const kd = Math.min(2, 1 + Math.sqrt(200 / d));
    const ro = Math.min(0.02, Asl / (b * d));
    const vmin = 0.035 * kd ** 1.5 * Math.sqrt(fck);
    const v = Math.max((0.18 / gammaC) * kd * Math.cbrt(100 * ro * fck), vmin);
    return { kd, ro, vmin, b, d, V: (v * b * d) / 1e3 };
  };
  let naj: (ScinanieStopy & { n: ReturnType<typeof nosnosc> }) | null = null;
  for (const p of podparcia(dane.stopa)) {
    const d = p.h - pret.a;
    const potrzeba = lbd + d;
    for (const wsp of wsporniki(dane, kierunek, p, 'lico', 'prostokatne')) {
      const { strona } = wsp;
      const krawedz = (strona * a[kierunek]) / 2;
      // Poza wyższym stopniem beton jest niższy i sprawdza go przekrój od krawędzi tego stopnia.
      const wyzszy = p.stopien > 0 ? dane.stopa.przesuniecie[kierunek] + (strona * stopnie[p.stopien]![kierunek]) / 2 : krawedz;
      const koniec = strona > 0 ? kawalek.do : -kawalek.od;
      const xd = wsp.x + (strona * d) / 1e3;
      const siega = siegaPoza([kawalek], xd, potrzeba / 1e3);
      const przekroje = [{ x: xd, Asl: siega ? pret.As : 0 }, ...(siega ? [{ x: strona * (koniec - potrzeba / 1e3), Asl: 0 }] : [])];
      for (const { x, Asl } of przekroje) {
        if (strona * (wyzszy - x) <= 0) continue;
        const zakres = [Math.min(x, krawedz), Math.max(x, krawedz)] as const;
        const szer = [-a[w] / 2, a[w] / 2] as const;
        const VEd = netto.na(kierunek === 'L' ? prostokat(zakres, szer) : prostokat(szer, zakres)).R;
        // W stopie schodkowej liczy się lepszy z dwóch prostokątów, które mieszczą się w przekroju: wąski i wysoki albo szeroki i niski.
        const mozliwe = [nosnosc(stopnie[p.stopien]![w] * 1e3, d, Asl), nosnosc(a[w] * 1e3, a.h * 1e3 - pret.a, Asl)];
        const n = mozliwe[1]!.V > mozliwe[0]!.V ? mozliwe[1]! : mozliwe[0]!;
        const wytezenie = Math.max(0, VEd) / n.V;
        if (!naj || wytezenie > naj.wytezenie) naj = { kierunek, strona, podparcie: p, x, d, zaPrzekrojem: (koniec - strona * x) * 1e3, potrzeba, Asl, VEd, VRdc: n.V, wytezenie, n };
      }
    }
  }
  if (!naj) return null;
  const { n, ...wynik } = naj;
  if (slad) opiszScinanie(dane, wynik, n, lbd, gammaC, slad);
  return wynik;
}

function opiszScinanie({ stopa: { przesuniecie, zbrojenie: { zagiecie } }, beton: { fck } }: DaneStopy, r: ScinanieStopy, n: { kd: number; ro: number; vmin: number; b: number; d: number; V: number }, lbd: number, gammaC: number, slad: Krok[]): void {
  const odLica = r.strona * (r.x - przesuniecie[r.kierunek]) - r.podparcie.bok[r.kierunek] / 2;
  const wD = r.Asl > 0 || r.zaPrzekrojem < r.potrzeba - 1e-6;
  slad.push(
    krok('V_{Ed}', 'Siła poprzeczna', wD ? 'Odpór gruntu na części stopy dalszej niż d od lica. Bliżej siła idzie w słup wprost.' : 'Odpór gruntu za miejscem, od którego pręty już się nie liczą. Siła jest tu mniejsza niż przy słupie, ale nośność też.', r.VEd, 'kN',
      wD ? String.raw`V_{Ed} = \int_{x > d} (q - q_G)\,dA` : String.raw`V_{Ed} = \int_{x > x_1} (q - q_G)\,dA`, tex(r.VEd, 1), '6.2.1(8)'),
    krok('k', 'Wpływ grubości', 'Im grubsza stopa, tym mniejsze naprężenie przenosi beton.', n.kd, '', String.raw`k = \min\left(1 + \sqrt{\frac{200}{d}}; 2\right)`, String.raw`\min(1 + \sqrt{\frac{200}{${t(n.d, 1)}}}; 2)`, '6.2.2(1)'),
    krok('l_{bd} + d', 'Potrzebna długość pręta', `Pręt pomaga betonowi tylko wtedy, gdy sięga tak daleko za przekrój. ${wD ? `Tu ma za nim ${pl(r.zaPrzekrojem)} mm${zagiecie === undefined ? '' : ' razem z zagięciem'}, więc ${r.Asl > 0 ? 'się liczy' : 'się nie liczy'}.` : 'Tu ma za nim jeszcze tyle, ale dalej już mniej, więc od tego miejsca się nie liczy.'}`, r.potrzeba, 'mm', 'l_{bd} + d', `${tex(lbd)} + ${t(r.d, 1)}`, '6.2.2(1), rys. 6.3'),
    krok(String.raw`\rho_l`, 'Stopień zbrojenia', r.Asl > 0 ? 'Dolne pręty na szerokości przekroju.' : 'Pręty kończą się za blisko, więc zostaje sam beton.', 100 * n.ro, '%', String.raw`\rho_l = \frac{A_{sl}}{b \cdot d}`, String.raw`\frac{${tex(r.Asl, 0)}}{${t(n.b)} \cdot ${t(n.d, 1)}}`, '6.2.2(1)'),
    krok('V_{Rd,c}', 'Nośność betonu na ścinanie', 'Stopa nie ma strzemion, więc ścinanie przenosi sam beton.', n.V, 'kN',
      String.raw`V_{Rd,c} = \max\big(\frac{0{,}18}{\gamma_C} \cdot k \cdot (100 \cdot \rho_l \cdot f_{ck})^{1/3}; 0{,}035 \cdot k^{1{,}5} \cdot \sqrt{f_{ck}}\big) \cdot b \cdot d`,
      String.raw`\max(\frac{0{,}18}{${t(gammaC)}} \cdot ${tex(n.kd, 3)} \cdot (${tex(100 * n.ro, 3)} \cdot ${t(fck)})^{1/3}; ${tex(n.vmin, 3)}) \cdot ${t(n.b)} \cdot ${t(n.d, 1)} \cdot 10^{-3}`, '6.2.2(1) (6.2.a), (6.2.b)'),
    krok(String.raw`\frac{V_{Ed}}{V_{Rd,c}}`, 'Wykorzystanie', r.wytezenie <= 1 ? 'Beton wystarczy.' : 'Beton nie wystarczy. Podwyższ stopę.', 100 * r.wytezenie, '%', String.raw`V_{Ed} \le V_{Rd,c}`, String.raw`\frac{${tex(r.VEd, 1)}}{${tex(n.V, 1)}}`, '6.2.2(1)'),
  );
  if (!wD) slad.unshift(krok('x_1', 'Przekrój', 'Tyle od lica pręta zostaje dokładnie tyle, ile trzeba. Dalej norma go już nie liczy.', odLica, 'm', String.raw`x_1`, tex(odLica, 3), '6.2.2(1), rys. 6.3'));
}

/** Kierunki, w których stopa pracuje, z prętami do sprawdzenia. W ławie też rozdzielcze. */
export const kierunkiPretow = (dane: DaneStopy): readonly KierunekStopy[] => (dane.stopa.rodzaj === 'lawa' ? ['B', 'L'] : KIERUNKI_PRACY(dane));
