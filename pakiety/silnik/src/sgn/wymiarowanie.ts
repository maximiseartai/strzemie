/**
 * Wymiarowanie na zginanie od momentu do prętów, metodą uproszczoną z prostokątnym wykresem naprężeń, 3.1.7(3). Tak liczy się je na zajęciach:
 * μ_eff, ξ_eff, ζ_eff, A_s1, a na końcu liczba prętów.
 *
 * Program sprawdza belkę metodą ogólną (`zginanie.ts`), która liczy też pręty ściskane i dokładny wykres naprężeń. Ta droga jest osobna
 * i niczego w wynikach nie zmienia.
 */
import { wgNormy, type KrokZeZrodlem } from '../normy.ts';
import { pracujacy, zaokraglijX, type Model } from '../model.ts';
import type { Przestrzen } from '../przekroj/kierunek.ts';
import { minOdstepPretow, najwiekszeStrzemie, poleKola } from '../przekroj/prety.ts';
import { calaSzerokosc } from '../przekroj/wspolpraca.ts';
import { niosace, zamocowana } from '../podpory.ts';
import { PracaTarcz } from '../tarcza/tarcze.ts';
import type { Analiza, Krok } from '../wyniki.ts';
import { minimumPodluzne, srednicaStrony } from './konstrukcja.ts';
import { wSytuacji } from './sytuacje.ts';
import { fcd, fyd, opiszPolke, opiszZwezenie, pl, polePretow, przeciwna, skladPretow, tex, texKrotko as t, type Sklad, type Strona } from './wspolne.ts';

export interface Wymiarowanie {
  /** Strona rozciągana, na którą idą pręty, i miejsce największego momentu, m. */
  strona: Strona;
  x: number;
  MEd: number;
  NEd: number;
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
  /** Kolejne podejścia. Jedno, gdy pręty od razu mieszczą się w jednym rzędzie. `kroki` są z ostatniego. */
  podejscia: Podejscie[];
  kroki: KrokZeZrodlem[];
}

/**
 * Jedno przejście od założonego położenia prętów do ich liczby. Gdy dobrane pręty nie mieszczą się tam, gdzie je założono, d jest inne
 * i liczy się od nowa.
 */
export interface Podejscie {
  /** Ile prętów założono, i w ilu rzędach. Na początku nie wiadomo ile, więc null. */
  zalozone: { liczba: number | null; rzedy: number };
  /** mm. */
  a1: number;
  d: number;
  /** mm². */
  As1: number;
  As2: number;
  /** Tyle prętów wyszło. */
  liczba: number;
  /** Szerokość, której potrzebuje najpełniejszy z założonych rzędów, i szerokość, która jest, mm. */
  szerokosc: number;
  bw: number;
}

export interface DanaWymiarowania {
  /** Z indeksem po podkreśleniu, na przykład f_ck. */
  symbol: string;
  nazwa: string;
  wartosc: number;
  miejsca: number;
  jednostka: string;
}

export interface SilyWMiejscu {
  readonly MEd: number;
  readonly NEd: number;
}

/** Dlaczego tej belki nie da się tak policzyć. null = da się. */
export function bezWymiarowania({ projekt: { przekroj, belka }, przestrzen }: Model, pominiete: Partial<Pick<Przestrzen, 'N' | 'bok'>> = {}): string | null {
  if (przekroj.ksztalt !== 'prostokat' && przekroj.ksztalt !== 'teowy') return 'Te wzory są dla prostokąta i teownika, a ta belka ma inny kształt, więc policzyła ją tylko metoda ogólna, w warunku „Zginanie”.';
  if (przestrzen && ((przestrzen.bok && !pominiete.bok) || (przestrzen.N && !pominiete.N) || belka.obrot)) return 'Te wzory są na zginanie tylko w pionie, a tę belkę obciąża też siła z boku albo wzdłuż.';
  return null;
}

const najwiekszy = (wartosci: ArrayLike<number>): number => Array.from(wartosci).reduce((naj, v) => Math.max(naj, Math.abs(v)), 0);

export const zginaWBok = ({ bok, Mmin, Mmax }: Pick<Analiza['sgn'], 'bok' | 'Mmin' | 'Mmax'>): boolean =>
  bok != null && Math.max(najwiekszy(bok.Mmin), najwiekszy(bok.Mmax)) > PROG * Math.max(1, najwiekszy(Mmin), najwiekszy(Mmax));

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
    return { nazwa: `Podpora ${p.id}`, rodzaj: 'podpora', strona: 'gora', od: s?.od ?? zaokraglijX(p.x), do: s?.do ?? zaokraglijX(p.x) };
  };
  return podpory.flatMap((p, i): MiejsceWymiarowania[] => {
    const nastepna = podpory[i + 1];
    return [nad(p), ...(nastepna ? [{ nazwa: `Przęsło ${i + 1}`, rodzaj: 'przeslo', strona: 'dol', od: zaokraglijX(p.x), do: zaokraglijX(nastepna.x) } as const] : [])];
  });
}

/**
 * null = po tej stronie nic nie jest rozciągane, wzory nie pasują do belki albo jest za niska, żeby zmieścić pręty z otuliną.
 * @param odcinek część belki, w której szukamy największego momentu. Brak = cała.
 */
export function wymiarujZginanie(
  belka: Model, { sgn, sprawdzenia }: Pick<Analiza, 'sgn' | 'sprawdzenia'>, strona: Strona, odcinek: { od: number; do: number } = { od: 0, do: Infinity }, sily?: SilyWMiejscu,
): Wymiarowanie | null {
  if (bezWymiarowania(belka, sily && { N: true, bok: !zginaWBok(sgn) })) return null;
  const M = (s: Strona) => (s === 'dol' ? sgn.Mmax : sgn.Mmin.map((v) => -v));
  const momenty = M(strona);
  const wOdcinku = (k: number) => belka.x[k]! >= odcinek.od - 1e-9 && belka.x[k]! <= odcinek.do + 1e-9;
  const i = momenty.reduce((naj, v, k) => (wOdcinku(k) && (naj < 0 || v > momenty[naj]! * (1 + 1e-9)) ? k : naj), -1);
  const { MEd, NEd } = sily ?? { MEd: momenty[i]!, NEd: 0 };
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
  opiszZwezenie(sekcja, strona, kroki, model);
  const NAZWY: Record<string, string> = { 'f_{cd}': 'Wytrzymałość obliczeniowa betonu', 'f_{yd}': 'Granica plastyczności stali', 'b_{eff}': 'Szerokość współpracująca' };
  for (const k of kroki) k.nazwa = NAZWY[k.symbol]!;

  const polkaSciskana = przekroj.ksztalt === 'teowy' && (przekroj.polka === 'gora') === (strona === 'dol');
  const hf = przekroj.ksztalt === 'teowy' ? przekroj.hf : 0;
  const zwezona = sekcja.zwezone?.[strona]?.polka;
  const beff = !polkaSciskana ? bw : zwezona ? calaSzerokosc(zwezona, zwezona.bEff) : przekroj.bf;
  const doOsi = strona === 'dol' ? h - model.geometria.yc : model.geometria.yc;
  const wspolne = { M: MEd * 1e6, N: NEd * 1e3, doOsi, fc, fy, h, bw, beff, hf, fi: srednicaStrony(model, strona), Es: stal.Es, epsCu: beton.epsCu3, lambda: beton.lambda };

  const fiS = najwiekszeStrzemie(model.projekt);
  const odKrawedzi = zbrojenie.otulina + fiS;
  const przerwa = minOdstepPretow(wspolne.fi, materialy.kruszywo);
  const wWarstwie = Math.max(Math.floor((bw - 2 * odKrawedzi + przerwa) / (wspolne.fi + przerwa) + 1e-9), 1);
  const srodekPretow = (liczba: number) => {
    let S = 0;
    for (let n = 0; n < liczba; n++) S += odKrawedzi + wspolne.fi / 2 + Math.floor(n / wWarstwie) * (wspolne.fi + przerwa);
    return S / liczba;
  };
  /** Otulina i strzemiona po obu stronach, pręty i odstępy między nimi. */
  const szerokoscRzedu = (n: number) => 2 * odKrawedzi + n * wspolne.fi + (n - 1) * przerwa;
  const fi2 = srednicaStrony(model, przeciwna(strona));
  const a2 = odKrawedzi + fi2 / 2;

  // Więcej warstw podnosi środek prętów, a mniejsze d zwiększa ich liczbę, więc powtarzamy, aż przestanie się zmieniać.
  let liczba = 1;
  const ramie = PracaTarcz.belki(model)?.ramie(i, strona) ?? Infinity;

  const policzTu = (d: number) => {
    const w = policz(wspolne, d, a2);
    const naSciag = Math.max(0, w.Ms) / (ramie * fy) + w.AsN;

    return { ...w, As1: Math.max(w.As1, naSciag), naSciag };
  };

  let r = policzTu(h - srodekPretow(1));
  let AsMin = 0;
  const minimum = minimumPodluzne(model, sekcja, strona);
  const podejscia: Podejscie[] = [];
  for (let k = 0; k < 20; k++) {
    AsMin = (minimum.min / minimum.d) * r.d;
    const nowa = Math.max(2, Math.ceil(Math.max(r.As1, AsMin) / poleKola(wspolne.fi) - 1e-9));
    const rzedy = Math.ceil(liczba / wWarstwie);
    // W tym samym rzędzie d się nie zmienia, więc to dalej jedno podejście.
    if (podejscia.at(-1)?.d !== r.d) {
      const dobrana = Math.max(nowa, liczba);
      podejscia.push({ zalozone: { liczba: k === 0 ? null : liczba, rzedy }, a1: h - r.d, d: r.d, As1: r.As1, As2: r.As2, liczba: dobrana, szerokosc: szerokoscRzedu(Math.ceil(dobrana / rzedy)), bw });
    }
    if (nowa <= liczba) break;
    liczba = nowa;
    if (liczba > NAJWIECEJ_WARSTW * wWarstwie) break;
    r = policzTu(h - srodekPretow(liczba));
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
  const zSila = NEd !== 0;

  if (zSila) {
    dodaj('z_s', 'Od osi przekroju do prętów rozciąganych', 'Na tym ramieniu siła podłużna zmienia moment względem prętów.', d - doOsi, 'mm', String.raw`z_s = d - y_c`, `${t(d, 1)} - ${t(doOsi, 1)}`, '6.1');
    dodaj('M_s', 'Moment względem prętów rozciąganych', NEd > 0 ? 'Siła rozciąga rygiel, więc odciąża beton, a całą przejmują pręty.' : 'Siła ściska rygiel, więc dociąża beton, a pręty odciąża.', kNm(r.Ms), 'kNm',
      String.raw`M_s = M_{Ed} - N_{Ed} \cdot z_s`, String.raw`${tex(MEd)} - ${NEd < 0 ? `(${tex(NEd)})` : tex(NEd)} \cdot ${tex((d - doOsi) / 1e3, 3)}`, '6.1');
  }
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
    dodaj('M_2', 'Moment dla środnika', 'Reszta momentu. Przenosi ją środnik, już jak zwykły prostokąt.', kNm(Mw), 'kNm', `M_2 = ${zSila ? 'M_s' : 'M_{Ed}'} - M_1`, `${tex(kNm(r.Ms))} - ${tex(kNm(Mp))}`);
  }
  const [moment, szerokosc] = [rzeczywisty ? 'M_2' : zSila ? 'M_s' : 'M_{Ed}', polkaSciskana && !rzeczywisty ? 'b_{eff}' : przekroj.ksztalt === 'prostokat' ? 'b' : 'b_w'];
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
  /** Pręty rozciągane numeruje się po kolei: wysięgi półki, beton środnika, para z prętami ściskanymi. */
  const [betonu, pary] = rzeczywisty ? ['A_{s1,2}', 'A_{s1,3}'] : ['A_{s1,1}', 'A_{s1,2}'];
  const wKilku = rzeczywisty || zSila;
  if (xi !== null) {
    dodaj(String.raw`\xi_{eff} / \xi_{eff,lim}`, podwojne ? 'Beton nie wystarczy' : 'Stal popłynie pierwsza', podwojne
      ? 'Strefa ściskana byłaby za wysoka i beton zmiażdżyłby się nagle. Zostawiamy ją na granicy, a resztę momentu dajemy prętom ściskanym.'
      : 'Warunek zajęć: ksi nie większe od granicznego. Wtedy pręty ściskane nie są potrzebne.',
    (100 * xi) / xiLim, '%', String.raw`\xi_{eff} \le \xi_{eff,lim}`, String.raw`${tex(xi, 3)} ${podwojne ? '>' : String.raw`\le`} ${tex(xiLim, 3)}`);
  }
  if (podwojne) {
    const muLim = xiLim * (1 - xiLim / 2);
    dodaj(String.raw`\mu_{eff,lim}`, 'Graniczne mi', 'Względny moment, przy którym ksi jest graniczne.', muLim, '',
      String.raw`\mu_{eff,lim} = \xi_{eff,lim} \cdot (1 - \frac{\xi_{eff,lim}}{2})`, String.raw`${tex(xiLim, 3)} \cdot (1 - \frac{${tex(xiLim, 3)}}{2})`);
    dodaj('M_{lim}', 'Moment przy granicznym ksi', 'Najwięcej, ile przeniesie sam beton, żeby stal jeszcze popłynęła pierwsza.', kNm(r.Mlim), 'kNm',
      String.raw`M_{lim} = \mu_{eff,lim} \cdot ${eta}f_{cd} \cdot ${szerokosc} \cdot d^2`, String.raw`${tex(muLim, 4)} \cdot ${Fcd} \cdot ${t(b)} \cdot ${t(d, 1)}^2 \cdot 10^{-6}`);
    dodaj(betonu, 'Pręty dla betonu na granicy', 'Stal, która równoważy ściskany beton przy granicznym ksi.', cm2(r.As1b), 'cm²',
      String.raw`${betonu} = \frac{\xi_{eff,lim} \cdot ${szerokosc} \cdot d \cdot ${eta}f_{cd}}{f_{yd}}`, String.raw`\frac{${tex(xiLim, 3)} \cdot ${t(b)} \cdot ${t(d, 1)} \cdot ${Fcd}}{${tex(fy)}} \cdot 10^{-2}`);
    dodaj(String.raw`\Delta M`, 'Moment dla prętów ściskanych', 'Tyle zostaje ponad to, co przeniesie beton. Przeniesie to para prętów, ściskane i rozciągane.', kNm(Mw - r.Mlim), 'kNm',
      String.raw`\Delta M = ${moment} - M_{lim}`, `${tex(kNm(Mw))} - ${tex(kNm(r.Mlim))}`);
    dodaj(String.raw`\sigma_{s2}`, 'Naprężenie w prętach ściskanych', 'Pręt bliżej osi obojętnej nie zdąży dojść do granicy plastyczności. x to wysokość strefy ściskanej.', r.sigmaS2, 'MPa',
      String.raw`\sigma_{s2} = \min(E_s \cdot \varepsilon_{cu3} \cdot \frac{x - a_2}{x}; f_{yd}),\quad x = \frac{\xi_{eff,lim} \cdot d}{\lambda}`,
      String.raw`\min(${t(stal.Es, 0)} \cdot ${tex(beton.epsCu3, 4)} \cdot \frac{${tex(r.xLim)} - ${t(a2, 1)}}{${tex(r.xLim)}}; ${tex(fy)})`, '3.2.7');
    dodaj('A_{s2}', 'Potrzebne pręty ściskane', 'Siły w obu prętach pary działają na ramieniu między nimi.', cm2(r.As2), 'cm²',
      String.raw`A_{s2} = \frac{\Delta M}{\sigma_{s2} \cdot (d - a_2)}`, String.raw`\frac{${tex(kNm(Mw - r.Mlim), 2)} \cdot 10^6}{${tex(r.sigmaS2)} \cdot (${t(d, 1)} - ${t(a2, 1)})} \cdot 10^{-2}`);
    dodaj(pary, 'Pręty dla pary ze ściskanymi', 'Rozciągana stal, która równoważy pręty ściskane.', cm2(r.As1s), 'cm²',
      String.raw`${pary} = A_{s2} \cdot \frac{\sigma_{s2}}{f_{yd}}`, String.raw`${tex(cm2(r.As2), 2)} \cdot \frac{${tex(r.sigmaS2)}}{${tex(fy)}}`);
  } else {
    dodaj(String.raw`\zeta_{eff}`, 'Dzeta, względne ramię sił', 'Odległość między siłą w betonie a siłą w prętach, podzielona przez wysokość użyteczną.', zeta, '',
      String.raw`\zeta_{eff} = 1 - \frac{\xi_{eff}}{2}`, String.raw`1 - \frac{${tex(xi!, 4)}}{2}`);
    dodaj(wKilku ? betonu : 'A_{s1}', rzeczywisty ? 'Pręty dla środnika' : zSila ? 'Pręty dla momentu' : 'Potrzebne pręty rozciągane', 'Moment podzielony przez ramię daje siłę w prętach, a siła podzielona przez granicę plastyczności ich pole.', cm2(r.As1b), 'cm²',
      String.raw`${wKilku ? betonu : 'A_{s1}'} = \frac{${moment}}{\zeta_{eff} \cdot d \cdot f_{yd}}`,
      String.raw`\frac{${tex(kNm(Mw))} \cdot 10^6}{${tex(zeta, 4)} \cdot ${t(d, 1)} \cdot ${tex(fy)}} \cdot 10^{-2}`);
  }
  if (zSila) dodaj('A_{s,N}', 'Pręty dla siły podłużnej', NEd > 0 ? 'Rozciąganie dokłada prętów.' : 'Ściskanie ich ujmuje.', cm2(r.AsN), 'cm²', String.raw`A_{s,N} = \frac{N_{Ed}}{f_{yd}}`, String.raw`\frac{${tex(NEd)} \cdot 10^3}{${tex(fy)}} \cdot 10^{-2}`);
  const czesci: [string, number][] = [...(rzeczywisty ? [['A_{s1,1}', As1p] as [string, number]] : []), [betonu, r.As1b], ...(podwojne ? [[pary, r.As1s] as [string, number]] : []), ...(zSila ? [['A_{s,N}', r.AsN] as [string, number]] : [])];
  if (czesci.length > 1) {
    const zMomentuISily = `Moment podzielony przez ramię i granicę plastyczności daje pierwszą część. ${NEd > 0 ? 'Rozciąganie dokłada drugą' : 'Ściskanie ujmuje drugą'}.`;
    dodaj('A_{s1}', 'Potrzebne pręty rozciągane', zSila && czesci.length === 2 ? zMomentuISily : 'Suma wszystkich części.', cm2(r.As1), 'cm²', `A_{s1} = ${czesci.map(([symbol]) => symbol).join(' + ')}`, czesci.map(([, As]) => tex(cm2(As), 2)).join(' + '));
  }
  if (r.As1 === r.naSciag && Number.isFinite(ramie)) {
    dodaj('A_{s,t}', 'Pręty ściągu', 'Ta część belki jest krótsza niż trzy wysokości, więc działa jak tarcza i ma krótsze ramię sił. Potrzeba więc więcej prętów niż przy zwykłym zginaniu.', cm2(r.naSciag), 'cm²',
      String.raw`A_{s,t} = \frac{M_{Ed}}{z_t \cdot f_{yd}}${zSila ? ' + A_{s,N}' : ''}`, String.raw`\frac{${tex(kNm(r.Ms), 2)} \cdot 10^{4}}{${tex(ramie)} \cdot ${tex(fy)}}${zSila ? ` + ${tex(cm2(r.AsN), 2)}` : ''}`, '5.3.1(3), 6.5.3(1)');
  }

  const min = minimum;
  const zPolka: Krok[] = [];
  opiszPolke(min.polka, zPolka, model);
  kroki.push(...zPolka.map((k) => ({ ...k, nazwa: 'Szerokość współpracująca rozciąganej półki' })));
  dodaj('A_{s,min}', 'Zbrojenie minimalne', AsMin > r.As1 ? 'Większe od potrzebnego na moment, więc to ono decyduje. Bez niego belka pękłaby nagle przy pierwszej rysie.' : 'Mniejsze od potrzebnego na moment, więc nie decyduje.', cm2(AsMin), 'cm²',
    String.raw`A_{s,min} = \max(0{,}26 \cdot \frac{f_{ctm}}{f_{yk}}; 0{,}0013) \cdot b_t \cdot d`,
    String.raw`\max(0{,}26 \cdot \frac{${tex(model.beton28.fctm, 2)}}{${t(stal.fyk)}}; 0{,}0013) \cdot ${t(min.bt, 1)} \cdot ${t(d, 1)} \cdot 10^{-2}`, '9.2.1.1(1) (9.1N)');

  const mieszcza = liczba <= NAJWIECEJ_WARSTW * wWarstwie;
  const prety = mieszcza ? { liczba, srednica: wspolne.fi, As: liczba * poleKola(wspolne.fi), warstwy } : null;
  const As1Prov = liczba * poleKola(wspolne.fi);
  dodaj('A_{s1,prov}', prety ? 'Dobrane pręty' : 'Pręty się nie mieszczą', `Najmniej prętów ⌀${pl(wspolne.fi)}, które dają potrzebne pole. Średnica jest taka jak w belce, a n to liczba prętów.${prety ? ''
    : ` Tylu nie zmieści się nawet w ${NAJWIECEJ_WARSTW} rzędach.`}`, cm2(As1Prov), 'cm²',
  String.raw`A_{s1,prov} = n \cdot \frac{\pi \cdot \phi^2}{4}`, String.raw`${liczba} \cdot \frac{\pi \cdot ${t(wspolne.fi)}^2}{4} \cdot 10^{-2}`, '8.2(2)');
  if (prety) {
    const wRzedzie = Math.min(prety.liczba, wWarstwie);
    dodaj('b_{potrz}', 'Szerokość, której potrzebuje rząd prętów', `${prety.warstwy > 1 ? `W jednym rzędzie mieści się ${wWarstwie}, więc rzędów jest ${prety.warstwy}. ` : ''}Otulina i strzemię z obu stron, pręty i odstępy, przez które przejdzie beton. n to liczba prętów w rzędzie.`, szerokoscRzedu(wRzedzie), 'mm',
      String.raw`b_{potrz} = 2 \cdot c_{nom} + 2 \cdot \phi_s + n \cdot \phi + (n - 1) \cdot s_l \le ${przekroj.ksztalt === 'prostokat' ? 'b' : 'b_w'}`,
      String.raw`2 \cdot ${t(zbrojenie.otulina)} + 2 \cdot ${t(fiS)} + ${wRzedzie} \cdot ${t(wspolne.fi)} + ${wRzedzie - 1} \cdot ${t(przerwa)}`, '8.2(2)');
  }
  const ileSciskanych = Math.max(2, Math.ceil(r.As2 / poleKola(fi2) - 1e-9));
  const pretySciskane = podwojne ? { liczba: ileSciskanych, srednica: fi2, As: ileSciskanych * poleKola(fi2) } : null;
  if (pretySciskane) {
    dodaj('A_{s2,prov}', 'Dobrane pręty ściskane', `Najmniej prętów ⌀${pl(fi2)}, które dają potrzebne pole. n to ich liczba.`, cm2(pretySciskane.As), 'cm²',
      String.raw`A_{s2,prov} = n \cdot \frac{\pi \cdot \phi^2}{4}`, String.raw`${pretySciskane.liczba} \cdot \frac{\pi \cdot ${t(fi2)}^2}{4} \cdot 10^{-2}`, '8.2(2)');
  }
  const razem = As1Prov + (pretySciskane?.As ?? 0);
  const suma = pretySciskane ? 'A_{s1,prov} + A_{s2,prov}' : 'A_{s1,prov}';
  dodaj(String.raw`\rho`, 'Stopień zbrojenia', 'Ile procent przekroju zajmują pręty. W belce ekonomicznie wychodzi zwykle od 0,8 do 1,5%.', (100 * razem) / (bw * d), '%',
    String.raw`\rho = \frac{${suma}}{${przekroj.ksztalt === 'prostokat' ? 'b' : 'b_w'} \cdot d}`, String.raw`\frac{${tex(razem)}}{${t(bw)} \cdot ${t(d, 1)}} \cdot 100`, '9.2.1.1');
  dodaj('A_{s,max}', 'Największe zbrojenie', `${razem > 0.04 * bw * h ? 'Prętów jest za dużo, więc trzeba zmienić wymiary albo klasę betonu. ' : ''}Najwyżej 4% pola betonu.${przekroj.ksztalt === 'teowy'
    ? ' Tu liczy się sam środnik, jak na zajęciach. Warunek „Największe zbrojenie podłużne” bierze pole całego teownika, więc pozwala na więcej.' : ''}`, cm2(0.04 * bw * h), 'cm²',
  String.raw`A_{s,max} = 0{,}04 \cdot ${przekroj.ksztalt === 'prostokat' ? 'b' : 'b_w'} \cdot h`, String.raw`0{,}04 \cdot ${t(bw)} \cdot ${t(h)} \cdot 10^{-2}`, '9.2.1.1(3)');
  const { parametry } = model.projekt;
  const dana = (symbol: string, nazwa: string, wartosc: number, jednostka = '', miejsca = 0): DanaWymiarowania => ({ symbol, nazwa, wartosc, jednostka, miejsca });
  const dane = [
    dana('M_Ed', 'Największy moment obliczeniowy po tej stronie', MEd, 'kNm', 1), ...(zSila ? [dana('N_Ed', 'Siła podłużna w tej samej kombinacji, dodatnia rozciąga', NEd, 'kN', 1)] : []),
    ...(przekroj.ksztalt === 'prostokat' ? [dana('b', 'Szerokość belki', bw, 'mm')] : [
      dana('b_w', 'Szerokość środnika', bw, 'mm'),
      ...(polkaSciskana ? [...(zwezona ? [] : [dana('b_eff', 'Szerokość półki, cała współpracuje', beff, 'mm')]), dana('h_f', 'Grubość półki', hf, 'mm')] : []),
    ]),
    dana('h', 'Wysokość belki', h, 'mm'), dana('c_nom', 'Otulina strzemion', zbrojenie.otulina, 'mm'),
    dana('ϕ', 'Średnica prętów rozciąganych', wspolne.fi, 'mm'), dana('ϕ_s', 'Średnica strzemion', fiS, 'mm'), dana('s_l', 'Najmniejszy odstęp prętów w świetle', przerwa, 'mm'),
    ...(podwojne ? [dana('a_2', 'Odległość prętów ściskanych od krawędzi', a2, 'mm', 1)] : []),
    dana('f_ck', 'Wytrzymałość charakterystyczna betonu na ściskanie', beton.fck, 'MPa', Number.isInteger(beton.fck) ? 0 : 1), dana('α_cc', 'Wpływ długotrwałego obciążenia', parametry.alfaCC, '', 2), dana('γ_C', 'Współczynnik bezpieczeństwa betonu', parametry.gammaC, '', 2),
    dana('f_yk', 'Charakterystyczna granica plastyczności stali', stal.fyk, 'MPa'), dana('γ_S', 'Współczynnik bezpieczeństwa stali', parametry.gammaS, '', 2),
    dana('λ', 'Wysokość prostokąta naprężeń względem strefy ściskanej', beton.lambda, '', 2), ...(beton.eta === 1 ? [] : [dana('η', 'Zmniejszenie wytrzymałości mocnego betonu', beton.eta, '', 2)]),
    dana('ε_cu3', 'Odkształcenie, przy którym beton się miażdży', beton.epsCu3 * 1e3, '‰', 1), dana('E_s', 'Moduł sprężystości stali', stal.Es / 1e3, 'GPa'),
    dana('f_ctm', 'Średnia wytrzymałość betonu na rozciąganie', model.beton28.fctm, 'MPa', 2), dana('b_t', 'Średnia szerokość strefy rozciąganej', min.bt, 'mm'),
  ];
  return {
    dane, podejscia, pretySciskane, strona, x: model.x[i]!, MEd, NEd, muEff: mu, xiEff: xi, xiEffLim: xiLim, zetaEff: podwojne ? 1 - xiLim / 2 : zeta,
    As1: r.As1, As2: r.As2, AsMin, prety, AsWBelce: polePretow(model, sekcja, strona), skladWBelce: skladPretow(model, sekcja, strona), kroki: wgNormy('EC2-1-1:2008', kroki),
  };
}

/** Sam rachunek, w N i mm. */
function policz(p: { M: number; N: number; doOsi: number; fc: number; fy: number; bw: number; beff: number; hf: number; Es: number; epsCu: number; lambda: number }, d: number, a2: number) {
  const { N, fc, fy, bw, beff, hf, Es, epsCu, lambda } = p;
  const Ms = p.M - N * (d - p.doOsi);
  const M = Math.max(0, Ms);
  const AsN = N / fy;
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
  const As1b = podwojne ? (xiLim * b * d * fc) / fy : Mw / (zeta * d * fy);
  const As1s = podwojne ? (As2 * sigmaS2) / fy : 0;
  return { d, Ms, AsN, rzeczywisty, Mp, As1p, As1b, As1s, Mw, b, mu, xi, xiLim, Mlim, xLim, sigmaS2, As1: Math.max(0, As1p + As1b + As1s + AsN), As2, zeta };
}
