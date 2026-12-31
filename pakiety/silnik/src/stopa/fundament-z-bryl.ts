import { Z_MECHANIKI, type KrokZeZrodlem as Krok } from '../normy.ts';
import { pl, tex, texKrotko } from '../zapis.ts';
import { KIERUNKI_STOPY, type KierunekStopy, type WKierunkach } from './dane.ts';
import { odporGruntu, type Odpor } from './odpor.ts';

export interface BrylaNadPodstawa {
  id: string;
  szerokosc: number;
  wysokosc: number;
  dlugosc: number | null;
  srodek: WKierunkach<number>;
}

export interface SilaNaFundamencie {
  id: string;
  pionowaKN: number;
  poziomaKN: WKierunkach<number>;
  gdzie: WKierunkach<number>;
  wysokosc: number;
}

export interface FundamentZBryl {
  podstawa: WKierunkach<number>;
  grubosc: number;
  ciezarKNm3: number;
  bryly: readonly BrylaNadPodstawa[];
  sily: readonly SilaNaFundamencie[];
}

export interface SkladnikNacisku {
  symbol: string;
  co: 'ciezar' | 'pionowa' | 'pozioma';
  kN: number;
  ramie: WKierunkach<number>;
  kierunek: KierunekStopy | null;
  objetosc: readonly [number, number, number] | null;
}

export interface NaciskFundamentu {
  skladniki: SkladnikNacisku[];
  N: number;
  M: WKierunkach<number>;
  e: WKierunkach<number>;
  wRdzeniu: boolean;
  odpor: Odpor | null;
}

const DLUGOSC: Record<KierunekStopy, string> = { L: 'b', B: 'l' };

const OSIE: Record<KierunekStopy, string> = { L: 'x', B: 'y' };

const UDZIAL_RDZENIA = 1 / 6;

const wBok = (kierunek: KierunekStopy, ile: number): WKierunkach<number> => ({ L: kierunek === 'L' ? ile : 0, B: kierunek === 'B' ? ile : 0 });

export function skladnikiNacisku({ podstawa, grubosc, ciezarKNm3, bryly, sily }: FundamentZBryl): SkladnikNacisku[] {
  const ciezar = (nr: number, objetosc: readonly [number, number, number], ramie: WKierunkach<number>): SkladnikNacisku => ({ symbol: `G_${nr}`, co: 'ciezar', kN: ciezarKNm3 * objetosc[0] * objetosc[1] * objetosc[2], ramie, kierunek: null, objetosc });

  return [
    ciezar(1, [podstawa.L, grubosc, podstawa.B], { L: 0, B: 0 }),
    ...bryly.map((b, i) => ciezar(i + 2, [b.szerokosc, b.wysokosc, b.dlugosc ?? podstawa.B], b.srodek)),
    ...sily.flatMap((s, i): SkladnikNacisku[] => [
      { symbol: `P_${i + 1}`, co: 'pionowa', kN: s.pionowaKN, ramie: s.gdzie, kierunek: null, objetosc: null },
      ...KIERUNKI_STOPY.map((k): SkladnikNacisku => ({ symbol: `H_{${i + 1}${OSIE[k]}}`, co: 'pozioma', kN: s.poziomaKN[k], ramie: wBok(k, s.wysokosc), kierunek: k, objetosc: null })),
    ]),
  ].filter((q) => q.kN !== 0);
}

const pionowe = (skladniki: readonly SkladnikNacisku[]): SkladnikNacisku[] => skladniki.filter((q) => q.co !== 'pozioma');

const momentWKierunku = (skladniki: readonly SkladnikNacisku[], k: KierunekStopy): number => skladniki.reduce((suma, q) => suma + (q.kierunek === null || q.kierunek === k ? q.kN * q.ramie[k] : 0), 0);

const udzialMimosrodu = (podstawa: WKierunkach<number>, e: WKierunkach<number>): number => Math.abs(e.L) / podstawa.L + Math.abs(e.B) / podstawa.B;

export function naciskFundamentu(f: FundamentZBryl): NaciskFundamentu {
  const skladniki = skladnikiNacisku(f);
  const N = pionowe(skladniki).reduce((suma, q) => suma + q.kN, 0);
  const M = { L: momentWKierunku(skladniki, 'L'), B: momentWKierunku(skladniki, 'B') };
  const e = { L: M.L / N, B: M.B / N };

  return { skladniki, N, M, e, wRdzeniu: N > 0 && udzialMimosrodu(f.podstawa, e) <= UDZIAL_RDZENIA + 1e-12, odpor: odporGruntu(f.podstawa, N, e) };
}

export interface NajwezszaPodstawa {
  szerokosc: number;
  bezPlytyKN: number;
  plytaKNm: number;
  M: WKierunkach<number>;
}

export function najwezszaPodstawa(f: FundamentZBryl): NajwezszaPodstawa | null {
  const skladniki = skladnikiNacisku({ ...f, grubosc: 0 });
  const bezPlytyKN = pionowe(skladniki).reduce((suma, q) => suma + q.kN, 0);
  const plytaKNm = f.ciezarKNm3 * f.grubosc * f.podstawa.B;
  const M = { L: momentWKierunku(skladniki, 'L'), B: momentWKierunku(skladniki, 'B') };
  const liniowy = bezPlytyKN - (6 * Math.abs(M.B)) / f.podstawa.B;
  const wolny = 6 * Math.abs(M.L);
  const szerokosc = plytaKNm > 0 ? (-liniowy + Math.sqrt(liniowy ** 2 + 4 * plytaKNm * wolny)) / (2 * plytaKNm) : wolny / liniowy;

  return Number.isFinite(szerokosc) && szerokosc > 0 ? { szerokosc, bezPlytyKN, plytaKNm, M } : null;
}

export interface NaprezeniaNaKrawedziach {
  leweKPa: number;
  praweKPa: number;
}

export interface SilyZNaprezen {
  N: number;
  M: number;
  e: number;
}

export function silyZNaprezen({ L, B }: WKierunkach<number>, { leweKPa, praweKPa }: NaprezeniaNaKrawedziach): SilyZNaprezen {
  const N = ((leweKPa + praweKPa) / 2) * L * B;
  const M = ((praweKPa - leweKPa) / 2) * ((B * L ** 2) / 6);

  return { N, M, e: N === 0 ? 0 : M / N };
}

const liczba = (v: number): string => texKrotko(v, 3);

const wNawiasie = (v: number): string => (v < 0 ? `(${liczba(v)})` : liczba(v));

const krok = (symbol: string, nazwa: string, opis: string, wynik: number, jednostka: string, wzor: string, podstawienie: string): Krok => ({ symbol, nazwa, opis, wynik, jednostka, wzor, podstawienie, ...Z_MECHANIKI });

const dodane = (skladniki: readonly string[]): string => skladniki.join(' + ');

function krokiCiezarow({ ciezarKNm3 }: FundamentZBryl, { skladniki }: NaciskFundamentu): Krok[] {
  return skladniki.flatMap((q) => (q.objetosc ? [krok(q.symbol, q.symbol === 'G_1' ? 'Ciężar płyty' : 'Ciężar bryły', 'Ciężar objętościowy razy szerokość, wysokość i długość.', q.kN, 'kN', String.raw`${q.symbol} = \gamma \cdot b \cdot h \cdot l`, [ciezarKNm3, ...q.objetosc].map(liczba).join(String.raw` \cdot `))] : []));
}

function krokMomentu(k: KierunekStopy, { skladniki, M }: NaciskFundamentu): Krok[] {
  const czynne = skladniki.filter((q) => (q.kierunek === null || q.kierunek === k) && q.ramie[k] !== 0);

  if (czynne.length === 0) return [];

  const ramie = (q: SkladnikNacisku): string => (q.co === 'pozioma' ? `h_{${q.symbol.replaceAll(/\D/gu, '')}}` : `${OSIE[k]}_{${q.symbol}}`);

  return [krok(`M_${OSIE[k]}`, 'Moment względem środka podstawy', 'Każda siła pionowa razy jej odległość od środka podstawy, a pozioma razy wysokość nad spodem. Plus kręci w prawo.', M[k], 'kNm', `M_${OSIE[k]} = ${dodane(czynne.map((q) => String.raw`${q.symbol} \cdot ${ramie(q)}`))}`, dodane(czynne.map((q) => String.raw`${wNawiasie(q.kN)} \cdot ${wNawiasie(q.ramie[k])}`)))];
}

const krokMimosrodu = (k: KierunekStopy, { N, M, e }: NaciskFundamentu): Krok[] => (M[k] === 0 ? [] : [krok(`e_${OSIE[k]}`, 'Mimośród', 'Tak daleko od środka podstawy działa wypadkowa.', e[k], 'm', String.raw`e_${OSIE[k]} = \frac{M_${OSIE[k]}}{N}`, String.raw`\frac{${liczba(M[k])}}{${liczba(N)}}`)]);

function krokRdzenia({ podstawa }: FundamentZBryl, { e, wRdzeniu }: NaciskFundamentu): Krok {
  const czynne = KIERUNKI_STOPY.filter((k) => e[k] !== 0);
  const kierunki = czynne.length > 0 ? czynne : (['L'] as const);
  const skutek = wRdzeniu ? 'Nie więcej niż 1/6, więc siła stoi w rdzeniu i dociska cała podstawa.' : 'Więcej niż 1/6, więc siła stoi poza rdzeniem. Grunt nie ciągnie, dlatego część podstawy się odrywa.';
  const lewa = dodane(kierunki.map((k) => String.raw`\frac{|e_${OSIE[k]}|}{${DLUGOSC[k]}}`));

  return krok(lewa, 'Czy siła jest w rdzeniu', skutek, udzialMimosrodu(podstawa, e), '', String.raw`${lewa} \le \frac{1}{6}`, dodane(kierunki.map((k) => String.raw`\frac{${liczba(Math.abs(e[k]))}}{${liczba(podstawa[k])}}`)));
}

function krokiCalejPodstawy({ podstawa: { L, B } }: FundamentZBryl, { N, M, odpor }: NaciskFundamentu): Krok[] {
  const czynne = KIERUNKI_STOPY.filter((k) => M[k] !== 0);
  const W: Record<KierunekStopy, { wzor: string; liczby: string }> = { L: { wzor: String.raw`\frac{6\,|M_x|}{l\,b^2}`, liczby: String.raw`\frac{6 \cdot ${liczba(Math.abs(M.L))}}{${liczba(B)} \cdot ${liczba(L)}^2}` }, B: { wzor: String.raw`\frac{6\,|M_y|}{b\,l^2}`, liczby: String.raw`\frac{6 \cdot ${liczba(Math.abs(M.B))}}{${liczba(L)} \cdot ${liczba(B)}^2}` } };

  const strona = (znak: '+' | '-', symbol: string, nazwa: string, opis: string, wynik: number): Krok => krok(symbol, nazwa, opis, wynik, 'kPa', String.raw`${symbol} = \frac{N}{b\,l}${czynne.map((k) => ` ${znak} ${W[k].wzor}`).join('')}`, String.raw`\frac{${liczba(N)}}{${liczba(L)} \cdot ${liczba(B)}}${czynne.map((k) => ` ${znak} ${W[k].liczby}`).join('')}`);

  return [
    strona('+', String.raw`\sigma_{max}`, 'Największy nacisk', 'Na krawędzi, ku której przesunęła się siła. To ściskanie, więc na zajęciach ma znak minus.', odpor!.max),
    strona('-', String.raw`\sigma_{min}`, 'Najmniejszy nacisk', 'Na przeciwnej krawędzi.', odpor!.min),
  ];
}

function krokiTrojkata(k: KierunekStopy, { podstawa }: FundamentZBryl, { N, e, odpor }: NaciskFundamentu): Krok[] {
  const [a, wPoprzek] = [podstawa[k], podstawa[k === 'L' ? 'B' : 'L']];
  const c = a / 2 - Math.abs(e[k]);

  return [
    krok('c', 'Od siły do krawędzi', 'Wykres nacisku jest trójkątem. Jego środek ciężkości leży pod siłą.', c, 'm', String.raw`c = \frac{${DLUGOSC[k]}}{2} - |e_${OSIE[k]}|`, String.raw`\frac{${liczba(a)}}{2} - ${liczba(Math.abs(e[k]))}`),
    krok('3c', 'Jak długo podstawa dociska', 'Środek ciężkości trójkąta leży w jednej trzeciej jego długości, więc cały trójkąt ma 3c.', 3 * c, 'm', String.raw`3c = 3 \cdot c`, String.raw`3 \cdot ${liczba(c)}`),
    krok(String.raw`\sigma_{max}`, 'Największy nacisk', 'Pole trójkąta razy długość podstawy musi dać całą siłę. To ściskanie, więc na zajęciach ma znak minus.', odpor!.max, 'kPa', String.raw`\sigma_{max} = \frac{2N}{3c \cdot ${DLUGOSC[k === 'L' ? 'B' : 'L']}}`, String.raw`\frac{2 \cdot ${liczba(N)}}{${liczba(3 * c)} \cdot ${liczba(wPoprzek)}}`),
  ];
}

const wyrazPlaszczyzny = (v: number, litera: string): string => `${v < 0 ? '-' : '+'} ${texKrotko(Math.abs(v), 2)}\\,${litera}`;

function krokNaUkos({ odpor, N, e }: NaciskFundamentu): Krok {
  const { p0, L, B } = odpor!.plaszczyzna;

  return krok(String.raw`\sigma_{max}`, 'Największy nacisk', `Podstawa odrywa się na ukos, więc gotowego wzoru nie ma. Trzy liczby płaszczyzny wynikają z trzech równań równowagi. Dociska ${pl(100 * odpor!.udzial, 1)}% podstawy.`, odpor!.max, 'kPa', String.raw`\iint \sigma\,dA = N, \quad \iint \sigma\,x\,dA = N e_x, \quad \iint \sigma\,y\,dA = N e_y`, String.raw`\sigma(x, y) = ${tex(p0, 2)} ${wyrazPlaszczyzny(L, 'x')} ${wyrazPlaszczyzny(B, 'y')} \quad (N = ${liczba(N)};\ e_x = ${liczba(e.L)};\ e_y = ${liczba(e.B)})`);
}

export function krokiNacisku(f: FundamentZBryl, w: NaciskFundamentu): Krok[] {
  const { skladniki, N, e, odpor, wRdzeniu } = w;
  const sily = pionowe(skladniki);
  const jedenKierunek = KIERUNKI_STOPY.find((k) => e[k === 'L' ? 'B' : 'L'] === 0);

  const wspolne = [
    ...krokiCiezarow(f, w),
    krok('N', 'Cała siła pionowa', 'Suma ciężarów i sił pionowych.', N, 'kN', `N = ${dodane(sily.map((q) => q.symbol))}`, dodane(sily.map((q) => wNawiasie(q.kN)))),
    ...KIERUNKI_STOPY.flatMap((k) => krokMomentu(k, w)),
    ...KIERUNKI_STOPY.flatMap((k) => krokMimosrodu(k, w)),
    krokRdzenia(f, w),
  ];

  if (!odpor) return wspolne;

  if (wRdzeniu) return [...wspolne, ...krokiCalejPodstawy(f, w)];

  return [...wspolne, ...(jedenKierunek ? krokiTrojkata(jedenKierunek, f, w) : [krokNaUkos(w)])];
}

export function krokiNajwezszej({ podstawa: { B } }: FundamentZBryl, { szerokosc, bezPlytyKN, plytaKNm, M }: NajwezszaPodstawa): Krok[] {
  const wPoprzek = M.B === 0 ? '' : String.raw` + \frac{6\,|M_y|}{l}\,b`;
  const zPoprzek = M.B === 0 ? '' : String.raw` + \frac{6 \cdot ${liczba(Math.abs(M.B))}}{${liczba(B)}}\,b`;

  return [
    krok('N_0', 'Siła pionowa bez płyty', 'Nie zależy od szerokości podstawy.', bezPlytyKN, 'kN', String.raw`N_0 = \sum G_i + \sum P_i`, liczba(bezPlytyKN)),
    krok('g', 'Ciężar metra płyty', 'O tyle rośnie siła pionowa, gdy podstawa poszerza się o metr.', plytaKNm, 'kN/m', String.raw`N(b) = N_0 + g\,b`, liczba(plytaKNm)),
    krok('M_x', 'Moment', 'Płyta poszerza się w obie strony, więc sama nie daje momentu.', M.L, 'kNm', String.raw`M_x = \sum P\,x + \sum H\,h`, liczba(M.L)),
    krok('b', 'Najwęższa podstawa', 'Siła stoi na brzegu rdzenia, więc nacisk na dalszej krawędzi jest zerem. Węższa podstawa zaczęłaby się odrywać.', szerokosc, 'm', String.raw`(N_0 + g\,b)\,b = 6\,|M_x|${wPoprzek}`, String.raw`(${liczba(bezPlytyKN)} + ${liczba(plytaKNm)}\,b)\,b = 6 \cdot ${liczba(Math.abs(M.L))}${zPoprzek}`),
  ];
}

export function krokiSilZNaprezen({ L, B }: WKierunkach<number>, { leweKPa, praweKPa }: NaprezeniaNaKrawedziach, { N, M, e }: SilyZNaprezen): Krok[] {
  return [
    krok('N', 'Siła pionowa', 'Średni nacisk razy pole podstawy.', N, 'kN', String.raw`N = \frac{\sigma_l + \sigma_p}{2} \cdot b\,l`, String.raw`\frac{${liczba(leweKPa)} + ${wNawiasie(praweKPa)}}{2} \cdot ${liczba(L)} \cdot ${liczba(B)}`),
    krok('W', 'Wskaźnik podstawy', 'Podstawa zgina się w kierunku b, więc b jest w kwadracie.', (B * L ** 2) / 6, 'm³', String.raw`W = \frac{l\,b^2}{6}`, String.raw`\frac{${liczba(B)} \cdot ${liczba(L)}^2}{6}`),
    krok('M', 'Moment', 'Połowa różnicy nacisków razy wskaźnik. Plus dociska prawą krawędź.', M, 'kNm', String.raw`M = \frac{\sigma_p - \sigma_l}{2} \cdot W`, String.raw`\frac{${liczba(praweKPa)} - ${wNawiasie(leweKPa)}}{2} \cdot ${liczba((B * L ** 2) / 6)}`),
    krok('e', 'Mimośród', 'Tam działa jedna siła N, która daje ten sam nacisk.', e, 'm', String.raw`e = \frac{M}{N}`, String.raw`\frac{${liczba(M)}}{${liczba(N)}}`),
  ];
}
