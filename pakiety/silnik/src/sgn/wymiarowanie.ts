/**
 * Wymiarowanie na zginanie od momentu do prętów, metodą uproszczoną z prostokątnym wykresem naprężeń, 3.1.7(3). Tak liczy się je na zajęciach:
 * μ_eff, ξ_eff, ζ_eff, A_s1, a na końcu liczba prętów.
 *
 * Program sprawdza belkę metodą ogólną (`zginanie.ts`), która liczy też pręty ściskane i dokładny wykres naprężeń. Ta droga jest osobna
 * i niczego w wynikach nie zmienia.
 */
import { pracujacy, type Model } from '../model.ts';
import { minOdstepPretow, najwiekszeStrzemie, poleKola } from '../przekroj/prety.ts';
import { calaSzerokosc } from '../przekroj/wspolpraca.ts';
import { niosace, zamocowana } from '../podpory.ts';
import type { Analiza, Krok } from '../wyniki.ts';
import { minimumPodluzne, srednicaStrony } from './konstrukcja.ts';
import { wSytuacji } from './sytuacje.ts';
import { fcd, fyd, opiszPolke, opiszZwezenie, pl, polePretow, przeciwna, skladPretow, tex, texKrotko as t, type Sklad, type Strona } from './wspolne.ts';

export interface Wymiarowanie {
  /** Strona rozciągana, na którą idą pręty, i miejsce największego momentu, m. */
  strona: Strona;
  x: number;
  MEd: number;
  muEff: number;
  /** null = moment jest tak duży, że sam beton go nie zrównoważy i równanie nie ma rozwiązania. */
  xiEff: number | null;
  xiEffLim: number;
  zetaEff: number;
  /** Potrzebne pole prętów rozciąganych i ściskanych, mm². Zero ściskanych = wystarczy zbrojenie pojedyncze. */
  As1: number;
  As2: number;
  /** Zbrojenie minimalne, mm². Gdy jest większe od `As1`, to ono decyduje. */
  AsMin: number;
  /** Dobrane pręty rozciągane: tą samą średnicą, którą ma belka. null = nie zmieszczą się w trzech warstwach. */
  prety: { liczba: number; srednica: number; As: number; warstwy: number } | null;
  /** Dobrane pręty ściskane. null = nie są potrzebne. */
  pretySciskane: { liczba: number; srednica: number; As: number } | null;
  /** Pręty, które belka ma w tym miejscu po stronie rozciąganej: ich pole, mm², i skład. */
  AsWBelce: number;
  skladWBelce: Sklad;
  /** Litery, które wchodzą do wzorów wprost z projektu, z normy albo z tabeli materiałów. */
  dane: DanaWymiarowania[];
  kroki: Krok[];
}

export interface DanaWymiarowania {
  /** Z indeksem po podkreśleniu, na przykład f_ck. */
  symbol: string;
  nazwa: string;
  wartosc: number;
  miejsca: number;
  jednostka: string;
}

/** Dlaczego tej belki nie da się tak policzyć. null = da się. */
export function bezWymiarowania({ projekt: { przekroj, belka }, przestrzen }: Model): string | null {
  if (przekroj.ksztalt !== 'prostokat' && przekroj.ksztalt !== 'teowy') return 'Te wzory są dla prostokąta i teownika, a ta belka ma inny kształt, więc policzyła ją tylko metoda ogólna, w warunku „Zginanie”.';
  if (przestrzen && (przestrzen.bok || przestrzen.N || belka.obrot)) return 'Te wzory są na zginanie tylko w pionie, a tę belkę obciąża też siła z boku albo wzdłuż.';
  return null;
}

/** Tyle warstw prętów próbujemy zmieścić. */
const NAJWIECEJ_WARSTW = 3;
/** Moment mniejszy niż ta część największego to zaokrąglenie, a nie strona do zbrojenia. */
const PROG = 1e-3;

/** Przęsło albo podpora: miejsce, w którym na zajęciach dobiera się pręty osobno. */
export interface MiejsceWymiarowania {
  nazwa: string;
  rodzaj: 'przeslo' | 'podpora';
  strona: Strona;
  /** Odcinek, na którym szukamy największego momentu, m. */
  od: number;
  do: number;
}

/** Od lewej: dół każdego przęsła między podporami i góra nad każdą podporą, w której belka się zgina. */
export function miejscaWymiarowania({ projekt: { belka }, strefyPodpor }: Model): MiejsceWymiarowania[] {
  const podpory = [...belka.podpory].sort((a, b) => a.x - b.x).filter((p) => niosace([p]).length > 0 || zamocowana(p));
  const nad = (p: (typeof podpory)[number]): MiejsceWymiarowania => {
    const s = strefyPodpor.find((q) => q.id === p.id);
    return { nazwa: `Podpora ${p.id}`, rodzaj: 'podpora', strona: 'gora', od: s?.od ?? p.x, do: s?.do ?? p.x };
  };
  return podpory.flatMap((p, i): MiejsceWymiarowania[] => {
    const nastepna = podpory[i + 1];
    return [nad(p), ...(nastepna ? [{ nazwa: `Przęsło ${i + 1}`, rodzaj: 'przeslo', strona: 'dol', od: p.x, do: nastepna.x } as const] : [])];
  });
}

/**
 * null = po tej stronie nic nie jest rozciągane, wzory nie pasują do belki albo jest za niska, żeby zmieścić pręty z otuliną.
 * @param odcinek część belki, w której szukamy największego momentu. Brak = cała.
 */
export function wymiarujZginanie(
  belka: Model, { sgn, sprawdzenia }: Pick<Analiza, 'sgn' | 'sprawdzenia'>, strona: Strona, odcinek: { od: number; do: number } = { od: 0, do: Infinity },
): Wymiarowanie | null {
  if (bezWymiarowania(belka)) return null;
  const M = (s: Strona) => (s === 'dol' ? sgn.Mmax : sgn.Mmin.map((v) => -v));
  const momenty = M(strona);
  const wOdcinku = (k: number) => belka.x[k]! >= odcinek.od - 1e-9 && belka.x[k]! <= odcinek.do + 1e-9;
  const i = momenty.reduce((naj, v, k) => (wOdcinku(k) && (naj < 0 || v > momenty[naj]! * (1 + 1e-9)) ? k : naj), -1);
  const MEd = momenty[i]!;
  if (MEd <= PROG * Math.max(1, ...momenty, ...M(przeciwna(strona)))) return null;

  const model = wSytuacji(belka, sprawdzenia.find((s) => s.id === 'zginanie')?.sytuacja ?? 'trwala');
  const { beton, stal, projekt: { przekroj, zbrojenie, materialy } } = model;
  const sekcja = model.sekcje[model.sekcjaStacji[i]!]!;
  const g = pracujacy(model, sekcja, strona);
  const { h, bw } = g;
  const kroki: Krok[] = [];
  const dodaj = (symbol: string, nazwa: string, opis: string, wynik: number, jednostka: string, wzor: string, podstawienie: string, punkt = '3.1.7(3)') =>
    kroki.push({ symbol, nazwa, opis, wynik, jednostka, wzor, podstawienie, punkt });

  const fc = beton.eta * fcd(model, kroki);
  const fy = fyd(model, kroki);
  opiszZwezenie(sekcja, strona, kroki);
  const NAZWY: Record<string, string> = { 'f_{cd}': 'Wytrzymałość obliczeniowa betonu', 'f_{yd}': 'Granica plastyczności stali', 'b_{eff}': 'Szerokość współpracująca' };
  for (const k of kroki) k.nazwa = NAZWY[k.symbol]!;

  const polkaSciskana = przekroj.ksztalt === 'teowy' && (przekroj.polka === 'gora') === (strona === 'dol');
  const hf = przekroj.ksztalt === 'teowy' ? przekroj.hf : 0;
  const zwezona = sekcja.zwezone?.[strona]?.polka;
  const beff = !polkaSciskana ? bw : zwezona ? calaSzerokosc(zwezona, zwezona.bEff) : przekroj.bf;
  const wspolne = { M: MEd * 1e6, fc, fy, h, bw, beff, hf, fi: srednicaStrony(model, strona), Es: stal.Es, epsCu: beton.epsCu3, lambda: beton.lambda };

  const fiS = najwiekszeStrzemie(model.projekt);
  const odKrawedzi = zbrojenie.otulina + fiS;
  const przerwa = minOdstepPretow(wspolne.fi, materialy.kruszywo);
  const wWarstwie = Math.max(Math.floor((bw - 2 * odKrawedzi + przerwa) / (wspolne.fi + przerwa) + 1e-9), 1);
  const srodekPretow = (liczba: number) => {
    let S = 0;
    for (let n = 0; n < liczba; n++) S += odKrawedzi + wspolne.fi / 2 + Math.floor(n / wWarstwie) * (wspolne.fi + przerwa);
    return S / liczba;
  };
  const fi2 = srednicaStrony(model, przeciwna(strona));
  const a2 = odKrawedzi + fi2 / 2;

  // Więcej warstw podnosi środek prętów, a mniejsze d zwiększa ich liczbę, więc powtarzamy, aż przestanie się zmieniać.
  let liczba = 1;
  let r = policz(wspolne, h - srodekPretow(1), a2);
  let AsMin = 0;
  for (let k = 0; k < 20; k++) {
    AsMin = (minimumPodluzne(model, sekcja, strona).min / minimumPodluzne(model, sekcja, strona).d) * r.d;
    const nowa = Math.max(2, Math.ceil(Math.max(r.As1, AsMin) / poleKola(wspolne.fi) - 1e-9));
    if (nowa <= liczba) break;
    liczba = nowa;
    if (liczba > NAJWIECEJ_WARSTW * wWarstwie) break;
    r = policz(wspolne, h - srodekPretow(liczba), a2);
  }
  if (r.d <= a2 || r.sigmaS2 <= 0) return null;
  const warstwy = Math.ceil(liczba / wWarstwie);
  const a1 = h - r.d;
  const { d } = r;
  const kNm = (v: number) => v / 1e6;
  const cm2 = (v: number) => v / 100;
  /** Wyraz η, którego przy zwykłym betonie nie widać, bo jest jedynką. */
  const [eta, etaL] = beton.eta === 1 ? ['', ''] : [String.raw`\eta \cdot `, String.raw`${tex(beton.eta, 2)} \cdot `];
  const Fcd = String.raw`${etaL}${tex(fc / beton.eta, 2)}`;

  dodaj('d', 'Wysokość użyteczna', 'Odległość od ściskanej krawędzi do środka prętów rozciąganych. Im większa, tym mniej stali potrzeba.', d, 'mm',
    'd = h - a_1', `${t(h)} - ${t(a1, 1)}`, '6.1');
  kroki.splice(-1, 0, {
    symbol: 'a_1', nazwa: 'Odległość prętów od krawędzi', punkt: '4.4.1', jednostka: 'mm', wynik: a1,
    opis: warstwy > 1
      ? `Od rozciąganej krawędzi do środka wszystkich prętów. W jednym rzędzie się nie mieszczą, więc jest ich n_i w rzędzie odległym o a_i. Pierwszy leży ${pl(odKrawedzi + wspolne.fi / 2, 1)} mm od krawędzi: otulina, strzemię i połowa pręta.`
      : 'Od rozciąganej krawędzi do środka prętów: otulina, strzemię i połowa pręta.',
    wzor: warstwy > 1 ? String.raw`a_1 = \frac{\sum n_i \cdot a_i}{\sum n_i}` : String.raw`a_1 = c_{nom} + \phi_s + \frac{\phi}{2}`,
    podstawienie: warstwy > 1
      ? String.raw`\frac{${Array.from({ length: warstwy }, (_, k) => String.raw`${Math.min(wWarstwie, liczba - k * wWarstwie)} \cdot ${t(odKrawedzi + wspolne.fi / 2 + k * (wspolne.fi + przerwa), 1)}`).join(' + ')}}{${liczba}}`
      : String.raw`${t(zbrojenie.otulina)} + ${t(fiS)} + \frac{${t(wspolne.fi)}}{2}`,
  });

  const { rzeczywisty, Mp, As1p, Mw, b, mu, xi, xiLim, zeta } = r;
  if (polkaSciskana) {
    dodaj('M_f', 'Moment, który przeniesie sama półka', rzeczywisty
      ? 'Tyle przenosi ściskana półka na całej grubości. Moment jest większy, więc ściskany jest też środnik i przekrój jest rzeczywiście teowy.'
      : 'Tyle przenosi ściskana półka na całej grubości. Moment jest mniejszy, więc środnik nie jest ściskany i liczymy prostokąt o szerokości półki. Przekrój jest pozornie teowy.',
    kNm(fc * beff * hf * (d - hf / 2)), 'kNm', String.raw`M_f = ${eta}f_{cd} \cdot b_{eff} \cdot h_f \cdot (d - \frac{h_f}{2})`,
    String.raw`${Fcd} \cdot ${t(beff)} \cdot ${t(hf)} \cdot (${t(d, 1)} - \frac{${t(hf)}}{2}) \cdot 10^{-6}`);
  }
  if (rzeczywisty) {
    dodaj('M_1', 'Moment, który przenoszą wysięgi półki', 'Część momentu, którą równoważy beton półki wystający poza środnik.', kNm(Mp), 'kNm',
      String.raw`M_1 = ${eta}f_{cd} \cdot (b_{eff} - b_w) \cdot h_f \cdot (d - \frac{h_f}{2})`, String.raw`${Fcd} \cdot (${t(beff)} - ${t(bw)}) \cdot ${t(hf)} \cdot (${t(d, 1)} - \frac{${t(hf)}}{2}) \cdot 10^{-6}`);
    dodaj('A_{s1,1}', 'Pręty dla wysięgów półki', 'Stal, która równoważy ściskanie wysięgów półki.', cm2(As1p), 'cm²',
      String.raw`A_{s1,1} = \frac{${eta}f_{cd} \cdot (b_{eff} - b_w) \cdot h_f}{f_{yd}}`, String.raw`\frac{${Fcd} \cdot (${t(beff)} - ${t(bw)}) \cdot ${t(hf)}}{${tex(fy)}} \cdot 10^{-2}`);
    dodaj('M_2', 'Moment dla środnika', 'Reszta momentu. Przenosi ją środnik, już jak zwykły prostokąt.', kNm(Mw), 'kNm', 'M_2 = M_{Ed} - M_1', `${tex(MEd)} - ${tex(kNm(Mp))}`);
  }
  const [moment, szerokosc] = [rzeczywisty ? 'M_2' : 'M_{Ed}', polkaSciskana && !rzeczywisty ? 'b_{eff}' : przekroj.ksztalt === 'prostokat' ? 'b' : 'b_w'];
  dodaj(String.raw`\mu_{eff}`, 'Mi, względny moment', 'Moment podzielony przez to, co mógłby unieść beton o tej szerokości i wysokości. Bez jednostki, więc od razu mówi, czy przekrój jest mało, czy mocno obciążony.', mu, '',
    String.raw`\mu_{eff} = \frac{${moment}}{${eta}f_{cd} \cdot ${szerokosc} \cdot d^2}`, String.raw`\frac{${tex(kNm(Mw))} \cdot 10^6}{${Fcd} \cdot ${t(b)} \cdot ${t(d, 1)}^2}`);
  if (xi !== null) {
    dodaj(String.raw`\xi_{eff}`, 'Ksi, względna wysokość strefy ściskanej', 'Jaka część wysokości użytecznej jest ściskana, żeby zrównoważyć ten moment.', xi, '',
      String.raw`\xi_{eff} = 1 - \sqrt{1 - 2 \cdot \mu_{eff}}`, String.raw`1 - \sqrt{1 - 2 \cdot ${tex(mu, 4)}}`);
  }
  dodaj(String.raw`\xi_{eff,lim}`, 'Graniczne ksi', 'Do tej wartości stal zaczyna płynąć, zanim beton się zmiażdży, więc belka ostrzega ugięciem.', xiLim, '',
    String.raw`\xi_{eff,lim} = \lambda \cdot \frac{\varepsilon_{cu3}}{\varepsilon_{cu3} + f_{yd} / E_s}`,
    String.raw`${tex(beton.lambda, 2)} \cdot \frac{${tex(beton.epsCu3 * 1e3, 2)}}{${tex(beton.epsCu3 * 1e3, 2)} + ${tex((fy / stal.Es) * 1e3, 2)}}`, '3.1.7(3), 6.1(3)');
  const podwojne = r.As2 > 0;
  if (xi !== null) {
    dodaj(String.raw`\xi_{eff} / \xi_{eff,lim}`, podwojne ? 'Beton nie wystarczy' : 'Stal popłynie pierwsza', podwojne
      ? 'Strefa ściskana byłaby za wysoka i beton zmiażdżyłby się nagle. Zostawiamy ją na granicy, a resztę momentu dajemy prętom ściskanym.'
      : 'Warunek zajęć: ksi nie większe od granicznego. Wtedy pręty ściskane nie są potrzebne.',
    (100 * xi) / xiLim, '%', String.raw`\xi_{eff} \le \xi_{eff,lim}`, String.raw`${tex(xi, 3)} ${podwojne ? '>' : String.raw`\le`} ${tex(xiLim, 3)}`);
  }
  if (podwojne) {
    dodaj('M_{lim}', 'Moment przy granicznym ksi', 'Najwięcej, ile przeniesie sam beton, żeby stal jeszcze popłynęła pierwsza.', kNm(r.Mlim), 'kNm',
      String.raw`M_{lim} = \xi_{eff,lim} \cdot (1 - \frac{\xi_{eff,lim}}{2}) \cdot ${eta}f_{cd} \cdot ${szerokosc} \cdot d^2`,
      String.raw`${tex(xiLim, 3)} \cdot (1 - \frac{${tex(xiLim, 3)}}{2}) \cdot ${Fcd} \cdot ${t(b)} \cdot ${t(d, 1)}^2 \cdot 10^{-6}`);
    dodaj(String.raw`\sigma_{s2}`, 'Naprężenie w prętach ściskanych', 'Pręt bliżej osi obojętnej nie zdąży dojść do granicy plastyczności. x to wysokość strefy ściskanej.', r.sigmaS2, 'MPa',
      String.raw`\sigma_{s2} = \min(E_s \cdot \varepsilon_{cu3} \cdot \frac{x - a_2}{x}; f_{yd}),\quad x = \frac{\xi_{eff,lim} \cdot d}{\lambda}`,
      String.raw`\min(${t(stal.Es, 0)} \cdot ${tex(beton.epsCu3, 4)} \cdot \frac{${tex(r.xLim)} - ${t(a2, 1)}}{${tex(r.xLim)}}; ${tex(fy)})`, '3.2.7');
    dodaj('A_{s2}', 'Potrzebne pręty ściskane', 'Resztę momentu przenosi para prętów, ściskane i rozciągane, na ramieniu między nimi.', cm2(r.As2), 'cm²',
      String.raw`A_{s2} = \frac{${moment} - M_{lim}}{\sigma_{s2} \cdot (d - a_2)}`, String.raw`\frac{(${tex(kNm(Mw))} - ${tex(kNm(r.Mlim))}) \cdot 10^6}{${tex(r.sigmaS2)} \cdot (${t(d, 1)} - ${t(a2, 1)})} \cdot 10^{-2}`);
    dodaj('A_{s1}', 'Potrzebne pręty rozciągane', 'Równoważą ściskany beton i pręty ściskane.', cm2(r.As1), 'cm²',
      String.raw`A_{s1} = \frac{\xi_{eff,lim} \cdot ${szerokosc} \cdot d \cdot ${eta}f_{cd} + A_{s2} \cdot \sigma_{s2}}{f_{yd}}${rzeczywisty ? ' + A_{s1,1}' : ''}`,
      String.raw`\frac{${tex(xiLim, 3)} \cdot ${t(b)} \cdot ${t(d, 1)} \cdot ${Fcd} + ${tex(r.As2, 0)} \cdot ${tex(r.sigmaS2)}}{${tex(fy)}} \cdot 10^{-2}${rzeczywisty ? ` + ${tex(cm2(As1p), 2)}` : ''}`);
  } else {
    dodaj(String.raw`\zeta_{eff}`, 'Dzeta, względne ramię sił', 'Odległość między siłą w betonie a siłą w prętach, podzielona przez wysokość użyteczną.', zeta, '',
      String.raw`\zeta_{eff} = 1 - \frac{\xi_{eff}}{2}`, String.raw`1 - \frac{${tex(xi!, 4)}}{2}`);
    dodaj('A_{s1}', 'Potrzebne pręty rozciągane', 'Moment podzielony przez ramię daje siłę w prętach, a siła podzielona przez granicę plastyczności ich pole.', cm2(r.As1), 'cm²',
      String.raw`A_{s1} = \frac{${moment}}{\zeta_{eff} \cdot d \cdot f_{yd}}${rzeczywisty ? ' + A_{s1,1}' : ''}`,
      String.raw`\frac{${tex(kNm(Mw))} \cdot 10^6}{${tex(zeta, 4)} \cdot ${t(d, 1)} \cdot ${tex(fy)}} \cdot 10^{-2}${rzeczywisty ? ` + ${tex(cm2(As1p), 2)}` : ''}`);
  }
  const min = minimumPodluzne(model, sekcja, strona);
  const zPolka: Krok[] = [];
  opiszPolke(min.polka, zPolka);
  kroki.push(...zPolka.map((k) => ({ ...k, nazwa: 'Szerokość współpracująca rozciąganej półki' })));
  dodaj('A_{s,min}', 'Zbrojenie minimalne', AsMin > r.As1 ? 'Większe od potrzebnego na moment, więc to ono decyduje. Bez niego belka pękłaby nagle przy pierwszej rysie.' : 'Mniejsze od potrzebnego na moment, więc nie decyduje.', cm2(AsMin), 'cm²',
    String.raw`A_{s,min} = \max(0{,}26 \cdot \frac{f_{ctm}}{f_{yk}}; 0{,}0013) \cdot b_t \cdot d`,
    String.raw`\max(0{,}26 \cdot \frac{${tex(model.beton28.fctm, 2)}}{${t(stal.fyk)}}; 0{,}0013) \cdot ${t(min.bt, 1)} \cdot ${t(d, 1)} \cdot 10^{-2}`, '9.2.1.1(1) (9.1N)');

  const mieszcza = liczba <= NAJWIECEJ_WARSTW * wWarstwie;
  const prety = mieszcza ? { liczba, srednica: wspolne.fi, As: liczba * poleKola(wspolne.fi), warstwy } : null;
  if (prety) {
    dodaj('A_{s1,prov}', 'Dobrane pręty', `Najmniej prętów ⌀${pl(wspolne.fi)}, które dają potrzebne pole. Średnica jest taka jak w belce, a n to liczba prętów.`, cm2(prety.As), 'cm²',
      String.raw`A_{s1,prov} = n \cdot \frac{\pi \cdot \phi^2}{4}`, String.raw`${prety.liczba} \cdot \frac{\pi \cdot ${t(wspolne.fi)}^2}{4} \cdot 10^{-2}`, '8.2(2)');
  }
  const ileSciskanych = Math.max(2, Math.ceil(r.As2 / poleKola(fi2) - 1e-9));
  const pretySciskane = podwojne ? { liczba: ileSciskanych, srednica: fi2, As: ileSciskanych * poleKola(fi2) } : null;
  if (pretySciskane) {
    dodaj('A_{s2,prov}', 'Dobrane pręty ściskane', `Najmniej prętów ⌀${pl(fi2)}, które dają potrzebne pole. n to ich liczba.`, cm2(pretySciskane.As), 'cm²',
      String.raw`A_{s2,prov} = n \cdot \frac{\pi \cdot \phi^2}{4}`, String.raw`${pretySciskane.liczba} \cdot \frac{\pi \cdot ${t(fi2)}^2}{4} \cdot 10^{-2}`, '8.2(2)');
  }
  const { parametry } = model.projekt;
  const dana = (symbol: string, nazwa: string, wartosc: number, jednostka = '', miejsca = 0): DanaWymiarowania => ({ symbol, nazwa, wartosc, jednostka, miejsca });
  const dane = [
    dana('M_Ed', 'Największy moment obliczeniowy po tej stronie', MEd, 'kNm', 1),
    ...(przekroj.ksztalt === 'prostokat' ? [dana('b', 'Szerokość belki', bw, 'mm')] : [
      dana('b_w', 'Szerokość środnika', bw, 'mm'),
      ...(polkaSciskana ? [...(zwezona ? [] : [dana('b_eff', 'Szerokość półki, cała współpracuje', beff, 'mm')]), dana('h_f', 'Grubość półki', hf, 'mm')] : []),
    ]),
    dana('h', 'Wysokość belki', h, 'mm'), dana('c_nom', 'Otulina strzemion', zbrojenie.otulina, 'mm'),
    dana('ϕ', 'Średnica prętów rozciąganych', wspolne.fi, 'mm'), dana('ϕ_s', 'Średnica strzemion', fiS, 'mm'),
    ...(podwojne ? [dana('a_2', 'Odległość prętów ściskanych od krawędzi', a2, 'mm', 1)] : []),
    dana('f_ck', 'Wytrzymałość charakterystyczna betonu na ściskanie', beton.fck, 'MPa', Number.isInteger(beton.fck) ? 0 : 1), dana('α_cc', 'Wpływ długotrwałego obciążenia', parametry.alfaCC, '', 2), dana('γ_C', 'Współczynnik bezpieczeństwa betonu', parametry.gammaC, '', 2),
    dana('f_yk', 'Charakterystyczna granica plastyczności stali', stal.fyk, 'MPa'), dana('γ_S', 'Współczynnik bezpieczeństwa stali', parametry.gammaS, '', 2),
    dana('λ', 'Wysokość prostokąta naprężeń względem strefy ściskanej', beton.lambda, '', 2), ...(beton.eta === 1 ? [] : [dana('η', 'Zmniejszenie wytrzymałości mocnego betonu', beton.eta, '', 2)]),
    dana('ε_cu3', 'Odkształcenie, przy którym beton się miażdży', beton.epsCu3 * 1e3, '‰', 1), dana('E_s', 'Moduł sprężystości stali', stal.Es / 1e3, 'GPa'),
    dana('f_ctm', 'Średnia wytrzymałość betonu na rozciąganie', model.beton28.fctm, 'MPa', 2), dana('b_t', 'Średnia szerokość strefy rozciąganej', min.bt, 'mm'),
  ];
  return {
    dane, pretySciskane, strona, x: model.x[i]!, MEd, muEff: mu, xiEff: xi, xiEffLim: xiLim, zetaEff: podwojne ? 1 - xiLim / 2 : zeta,
    As1: r.As1, As2: r.As2, AsMin, prety, AsWBelce: polePretow(model, sekcja, strona), skladWBelce: skladPretow(model, sekcja, strona), kroki,
  };
}

/** Sam rachunek, w N i mm. */
function policz(p: { M: number; fc: number; fy: number; bw: number; beff: number; hf: number; Es: number; epsCu: number; lambda: number }, d: number, a2: number) {
  const { M, fc, fy, bw, beff, hf, Es, epsCu, lambda } = p;
  const rzeczywisty = beff > bw && M > fc * beff * hf * (d - hf / 2);
  const Mp = rzeczywisty ? fc * (beff - bw) * hf * (d - hf / 2) : 0;
  const As1p = rzeczywisty ? (fc * (beff - bw) * hf) / fy : 0;
  const Mw = M - Mp;
  const b = rzeczywisty ? bw : beff;
  const mu = Mw / (fc * b * d * d);
  const xi = mu <= 0.5 ? 1 - Math.sqrt(1 - 2 * mu) : null;
  const xiLim = (lambda * epsCu) / (epsCu + fy / Es);
  const Mlim = xiLim * (1 - xiLim / 2) * fc * b * d * d;
  const xLim = (xiLim * d) / lambda;
  const sigmaS2 = Math.min((Es * epsCu * (xLim - a2)) / xLim, fy);
  const podwojne = xi === null || xi > xiLim;
  const As2 = podwojne ? (Mw - Mlim) / (sigmaS2 * (d - a2)) : 0;
  const zeta = xi === null ? 0.5 : 1 - xi / 2;
  const As1 = As1p + (podwojne ? (xiLim * b * d * fc + As2 * sigmaS2) / fy : Mw / (zeta * d * fy));
  return { d, rzeczywisty, Mp, As1p, Mw, b, mu, xi, xiLim, Mlim, xLim, sigmaS2, As1, As2, zeta };
}
