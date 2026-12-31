import { texKrotko as t, wgNormy, type Krok, type KrokRachunku } from '@strzemie/silnik/wspolne';
import type { BelkaStalowa, WynikBelki, WynikZwichrzenia } from './belka.ts';
import { E_MPA, G_MPA } from './gatunki.ts';
import type { KlasaScianki } from './klasa.ts';
import { ETA_SCINANIA, poleScinania, redukcjaOdScinania, wysokoscSrodnika } from './nosnosc.ts';
import { ALFA_KRZYWEJ_C, MODYFIKACJA, zwichrzenieUproszczone } from './pas-zastepczy.ts';
import type { PrzekrojDwuteowy } from './przekroj.ts';
import type { IdSprawdzeniaStali } from './sprawdzenia.ts';
import type { ObciazenieBelki } from './obciazenie.ts';
import { krokiWspolneZPretem } from './srodnik-belki.ts';
import { BETA, IMPERFEKCJA, LAMBDA_LT0, momentKrytycznyZeWzoru } from './zwichrzenie.ts';

export interface GrupaKrokow {
  id: IdSprawdzeniaStali | 'obciazenie' | 'przekroj' | 'zwichrzenie-uproszczone' | 'interakcja-porownanie';
  nazwa: string;
  kroki: Krok[];
}

const [CM, CM2, CM3, CM4, CM6] = [10, 1e2, 1e3, 1e4, 1e6];

const [MM, KN] = [1000, 1000];

const S = String.raw;

const RZYMSKIE = { 1: '1', 2: '2', 3: '3', 4: '4' } as const;

export interface PasStropu {
  rozstawM: number;
  staleKNm2: number;
  zmienneKNm2: number;
}

interface ZebraneObciazenie {
  o: ObciazenieBelki;
  pas: PasStropu | null;
}

interface Granica {
  wartosc: number;
  tex: string;
}

function najwyzej(tex: string, wartosc: number, granice: readonly Granica[]): string {
  const [najostrzejsza] = granice.filter((g) => g.wartosc < wartosc).toSorted((a, b) => a.wartosc - b.wartosc);

  return najostrzejsza ? S`\min\left(${tex}; ${najostrzejsza.tex}\right)` : tex;
}

const JEDEN: Granica = { wartosc: 1, tex: '1' };

const suma = (liczby: readonly number[]): string => liczby.map((v) => t(v)).join(' + ');

function krokiObciazenia({ o, pas }: ZebraneObciazenie): KrokRachunku[] {
  const czesci = (stale: boolean) => o.skladniki.slice(1).filter((s) => (s.dzialanie === 'G') === stale);
  const [reszta, zmienne] = [czesci(true), czesci(false)];

  return [
    {
      symbol: 'g_k', nazwa: 'Obciążenie stałe', punkt: 'EC0, 4.1.2', jednostka: 'kN/m', wynik: o.staleKNm, opis: pas ? 'Belka zbiera strop z pasa o szerokości równej rozstawowi belek i niesie jeszcze siebie.' : 'Wszystko, co leży na belce na stałe, razem z nią samą.',
      wzor: pas ? S`g_k = g_{stropu} \cdot a + g_{belki}` : S`g_k = \sum g + g_{belki}`,
      podstawienie: `${pas ? S`${t(pas.staleKNm2)} \cdot ${t(pas.rozstawM)}` : suma(reszta.map((s) => s.kNm))} + ${t(o.ciezarBelkiKNm)}`,
    },
    ...(zmienne.length === 0 ? [] : [{
      symbol: 'q_k', nazwa: 'Obciążenie zmienne', punkt: 'EC0, 4.1.2', jednostka: 'kN/m', wynik: o.zmienneKNm, opis: pas ? 'Obciążenie użytkowe z tego samego pasa stropu.' : 'Obciążenia, które przychodzą i odchodzą.',
      wzor: pas ? S`q_k = q_{stropu} \cdot a` : S`q_k = \sum q`, podstawienie: pas ? S`${t(pas.zmienneKNm2)} \cdot ${t(pas.rozstawM)}` : suma(zmienne.map((s) => s.kNm)),
    }]),
    {
      symbol: 'q_{Ed}', nazwa: 'Obciążenie obliczeniowe', punkt: 'EC0, 6.4.3.2', jednostka: 'kN/m', wynik: o.obliczenioweKNm, opis: 'Najgorsza kombinacja obciążeń, z zapasem bezpieczeństwa.',
      wzor: zmienne.length === 0 ? S`q_{Ed} = \gamma_G \cdot g_k` : S`q_{Ed} = \gamma_G \cdot g_k + \sum \gamma_Q \cdot q_k`,
      podstawienie: [S`${t(o.skladniki[0]!.mnoznik, 4)} \cdot ${t(o.staleKNm)}`, ...zmienne.filter((s) => s.mnoznik > 0).map((s) => S`${t(s.mnoznik, 4)} \cdot ${t(s.kNm)}`)].join(' + '),
    },
  ];
}

const smuklosc = (symbol: string, nazwa: string, { c, t: grubosc, smuklosc: wynik, granice, klasa }: KlasaScianki, arkusz: string): KrokRachunku => ({
  symbol, nazwa, punkt: `tabl. 5.2, ${arkusz}`, jednostka: '', wynik,
  opis: `Klasa ${RZYMSKIE[klasa]}: granice klas 1, 2 i 3 to ${granice.map((g) => t(g, 1).replace('{,}', ',')).join('; ')}. Im smuklejsza ścianka, tym wcześniej się wybrzusza.`,
  wzor: S`${symbol} = \frac{c}{t}`, podstawienie: S`\frac{${t(c)}}{${t(grubosc)}}`,
});

function krokiPrzekroju({ gatunek, przekroj }: BelkaStalowa, { fy, klasa, W }: WynikBelki): KrokRachunku[] {
  return [
    { symbol: 'f_y', nazwa: 'Granica plastyczności', punkt: 'tabl. 3.1', jednostka: 'MPa', wynik: fy, opis: `Stal ${gatunek}, ścianki do 40 mm.`, wzor: 'f_y', podstawienie: S`\text{${gatunek}}` },
    { symbol: S`\varepsilon`, nazwa: 'Poprawka na gatunek stali', punkt: 'tabl. 5.2', jednostka: '', wynik: klasa.epsilon, opis: 'Mocniejsza stal płynie dopiero przy większym naprężeniu, więc ścianka ma więcej okazji, żeby się wybrzuszyć.', wzor: S`\varepsilon = \sqrt{\frac{235}{f_y}}`, podstawienie: S`\sqrt{\frac{235}{${t(fy)}}}` },
    smuklosc(S`\left(\tfrac{c}{t}\right)_{pasa}`, 'Smukłość pasa', klasa.pas, 'arkusz 2'),
    smuklosc(S`\left(\tfrac{c}{t}\right)_{środnika}`, 'Smukłość środnika', klasa.srodnik, 'arkusz 1'),
    {
      symbol: klasa.klasa === 3 ? 'W_{el,y}' : 'W_{pl,y}', nazwa: 'Wskaźnik wytrzymałości', punkt: '6.2.5(2)', jednostka: 'cm³', wynik: W / CM3,
      opis: klasa.klasa === 3 ? 'Klasa 3: skraj przekroju popłynie, ale głębiej stal pozostanie sprężysta.' : 'Klasa 1 albo 2: przekrój może uplastycznić się cały.',
      wzor: klasa.klasa === 3 ? S`W_{el,y} = \frac{I_y}{h/2}` : S`W_{pl,y} = 2 \cdot S_y`, podstawienie: S`\text{${przekroj.nazwa}}`,
    },
  ];
}

const krokMomentu = ({ rozpietoscM: L, obliczenioweKNm: q }: BelkaStalowa, w: WynikBelki): KrokRachunku => ({
  symbol: 'M_{Ed}', nazwa: 'Największy moment', punkt: '', jednostka: 'kNm', wynik: w.MEdKNm, opis: 'W środku belki swobodnie podpartej.',
  wzor: S`M_{Ed} = \frac{q_{Ed} \cdot L^2}{8}`, podstawienie: S`\frac{${t(q)} \cdot ${t(L)}^2}{8}`,
});

function krokiZginania(belka: BelkaStalowa, w: WynikBelki): KrokRachunku[] {
  return [krokMomentu(belka, w), {
    symbol: 'M_{c,Rd}', nazwa: 'Nośność przy zginaniu', punkt: w.klasa.klasa === 3 ? '6.2.5(2) (6.14)' : '6.2.5(2) (6.13)', jednostka: 'kNm', wynik: w.McRdKNm, opis: 'Moment, przy którym przekrój płynie.',
    wzor: S`M_{c,Rd} = \frac{W \cdot f_y}{\gamma_{M0}}`, podstawienie: S`\frac{${t(w.W / CM3, 1)} \cdot 10^3 \cdot ${t(w.fy)}}{1{,}0} \cdot 10^{-6}`,
  }];
}

function krokiScinania({ rozpietoscM: L, obliczenioweKNm: q, przekroj: p }: BelkaStalowa, w: WynikBelki): KrokRachunku[] {
  const Av = poleScinania(p);
  const zeSrodnika = Av <= ETA_SCINANIA * wysokoscSrodnika(p) * p.tw;

  return [
    { symbol: 'V_{Ed}', nazwa: 'Siła przy podporze', punkt: '', jednostka: 'kN', wynik: w.VEdKN, opis: 'Połowa całego obciążenia belki.', wzor: S`V_{Ed} = \frac{q_{Ed} \cdot L}{2}`, podstawienie: S`\frac{${t(q)} \cdot ${t(L)}}{2}` },
    {
      symbol: 'A_v', nazwa: 'Pole czynne przy ścinaniu', punkt: '6.2.6(3)', jednostka: 'cm²', wynik: Av / 100, opis: 'Siłę poprzeczną niesie środnik z kawałkiem pasów przy wyokrągleniach.',
      wzor: zeSrodnika ? S`A_v = \eta \cdot h_w \cdot t_w` : S`A_v = A - 2 b t_f + (t_w + 2 r) t_f`,
      podstawienie: zeSrodnika ? S`${t(ETA_SCINANIA)} \cdot ${t(wysokoscSrodnika(p))} \cdot ${t(p.tw)} \cdot 10^{-2}` : S`\left[${t(p.A, 0)} - 2 \cdot ${t(p.b)} \cdot ${t(p.tf)} + (${t(p.tw)} + 2 \cdot ${t(p.r)}) \cdot ${t(p.tf)}\right] \cdot 10^{-2}`,
    },
    {
      symbol: 'V_{pl,Rd}', nazwa: 'Nośność przy ścinaniu', punkt: '6.2.6(2) (6.18)', jednostka: 'kN', wynik: w.VplRdKN, opis: 'Stal płynie od ścinania przy naprężeniu √3 razy mniejszym niż od rozciągania.',
      wzor: S`V_{pl,Rd} = \frac{A_v \cdot f_y / \sqrt{3}}{\gamma_{M0}}`, podstawienie: S`\frac{${t(Av, 0)} \cdot ${t(w.fy)} / \sqrt{3}}{1{,}0} \cdot 10^{-3}`,
    },
  ];
}

const krokiSrodnika = ({ przekroj: p }: BelkaStalowa, { srodnik, klasa }: WynikBelki): KrokRachunku[] => [
  { symbol: S`\tfrac{h_w}{t_w}`, nazwa: 'Smukłość środnika', punkt: '6.2.6(6)', jednostka: '', wynik: srodnik.jest, opis: 'Wysokość środnika między pasami przez jego grubość.', wzor: S`\frac{h_w}{t_w}`, podstawienie: S`\frac{${t(wysokoscSrodnika(p))}}{${t(p.tw)}}` },
  { symbol: S`72\tfrac{\varepsilon}{\eta}`, nazwa: 'Smukłość graniczna', punkt: '6.2.6(6) (6.22)', jednostka: '', wynik: srodnik.granica, opis: 'Do tej smukłości środnik nie pofałduje się od ścinania.', wzor: S`72 \cdot \frac{\varepsilon}{\eta}`, podstawienie: S`72 \cdot \frac{${t(klasa.epsilon, 3)}}{${t(ETA_SCINANIA)}}` },
];

function krokiZeScinaniem({ przekroj: p }: BelkaStalowa, w: WynikBelki): KrokRachunku[] {
  if (!w.zeScinaniem) return [];
  const { xM, VEdKN, MVRdKNm } = w.zeScinaniem;
  const rho = redukcjaOdScinania(VEdKN, w.VplRdKN);
  const Aw = wysokoscSrodnika(p) * p.tw;

  return [
    { symbol: S`\rho`, nazwa: 'Osłabienie środnika', punkt: '6.2.8(3)', jednostka: '', wynik: rho, opis: `W odległości ${t(xM).replace('{,}', ',')} m od podpory siła poprzeczna to jeszcze ponad połowa nośności.`, wzor: S`\rho = \left(\frac{2 V_{Ed}}{V_{pl,Rd}} - 1\right)^2`, podstawienie: S`\left(\frac{2 \cdot ${t(VEdKN, 1)}}{${t(w.VplRdKN, 1)}} - 1\right)^2` },
    { symbol: 'M_{y,V,Rd}', nazwa: 'Nośność przy zginaniu ze ścinaniem', punkt: '6.2.8(5) (6.30)', jednostka: 'kNm', wynik: MVRdKNm, opis: 'Część środnika jest zajęta ścinaniem, więc na moment zostaje mniej.', wzor: S`M_{y,V,Rd} = \left(W_{pl,y} - \frac{\rho A_w^2}{4 t_w}\right) \frac{f_y}{\gamma_{M0}}`, podstawienie: S`\left(${t(p.WplY, 0)} - \frac{${t(rho, 3)} \cdot ${t(Aw, 0)}^2}{4 \cdot ${t(p.tw)}}\right) \cdot \frac{${t(w.fy)}}{1{,}0} \cdot 10^{-6}` },
  ];
}

const BEZ_STEZEN_OBCIAZENIE_ROWNOMIERNE = { C1: 1.127, C2: 0.454 } as const;

function krokiMomentuKrytycznego({ przekroj: p, rozpietoscM: L, ktoTrzyma, obciazenieNa }: BelkaStalowa, { McrKNm, mnoznik }: WynikZwichrzenia, MEdKNm: number): KrokRachunku[] {
  const zg = obciazenieNa === 'gornyPas' ? p.h / 2 : 0;
  const { C1, C2 } = BEZ_STEZEN_OBCIAZENIE_ROWNOMIERNE;

  const zEnergii: KrokRachunku = {
    symbol: 'M_{cr}', nazwa: 'Moment krytyczny', punkt: '6.3.2.2(2)', jednostka: 'kNm', wynik: McrKNm,
    opis: `Moment, przy którym idealnie prosta belka ucieka w bok. Program szuka obciążenia, przy którym wygięcie w bok razem ze skręceniem nie kosztuje już żadnej energii. Wychodzi ${t(mnoznik, 3).replace('{,}', ',')} razy większe niż to na belce.`,
    wzor: S`\tfrac{1}{2}\int_0^L \left(E I_z u''^2 + E I_w \varphi''^2 + G I_t \varphi'^2\right) dx = \alpha_{cr} \int_0^L \left(\tfrac{1}{2} q_{Ed}\, z_g \varphi^2 - M_{Ed}\, u'' \varphi\right) dx`,
    podstawienie: [
      S`{I_z = ${t(p.Iz / CM4, 1)}\,\text{cm}^4}`, S`{I_w = ${t(p.Iw / CM6, 0)}\,\text{cm}^6}`, S`{I_t = ${t(p.It / CM4)}\,\text{cm}^4}`, S`{z_g = ${t(zg)}\,\text{mm}}`, S`{\alpha_{cr} \cdot M_{Ed} = ${t(mnoznik, 3)} \cdot ${t(MEdKNm, 1)}}`,
    ].join(S`,\;\allowbreak `),
  };

  if (ktoTrzyma.rodzaj !== 'nikt') return [zEnergii];
  const Ncr = (Math.PI ** 2 * E_MPA * p.Iz) / (L * MM) ** 2;
  const [zeSpaczenia, zeSkrecania, zObciazenia] = [p.Iw / p.Iz, (G_MPA * p.It) / Ncr, C2 * zg];
  const ramie = Math.sqrt(zeSpaczenia + zeSkrecania + zObciazenia ** 2);
  const zTablic = 'NCCI SN003a, wzór (2)';

  return [
    zEnergii,
    {
      symbol: 'N_{cr,z}', nazwa: 'Siła, która wygięłaby belkę w bok', punkt: zTablic, jednostka: 'kN', wynik: Ncr / KN, opis: 'Tyle wytrzymałby ten sam profil jako smukły słup. Od tego zaczyna się kontrola drugą drogą, ze wzoru z tablic.',
      wzor: S`N_{cr,z} = \frac{\pi^2 E I_z}{L^2}`, podstawienie: S`\frac{\pi^2 \cdot 210000 \cdot ${t(p.Iz / CM4, 1)} \cdot 10^4}{${t(L * MM, 0)}^2} \cdot 10^{-3}`,
    },
    {
      symbol: 'R', nazwa: 'Ramię oporu przy skręcaniu', punkt: zTablic, jednostka: 'cm', wynik: ramie / CM, opis: 'Pasy zginane w przeciwne strony, skręcany przekrój i miejsce, w którym leży obciążenie.',
      wzor: S`R = \sqrt{\frac{I_w}{I_z} + \frac{G I_t}{N_{cr,z}} + (C_2 z_g)^2}`, podstawienie: S`\sqrt{${t(zeSpaczenia / CM2, 1)} + ${t(zeSkrecania / CM2, 1)} + ${t(zObciazenia / CM)}^2}`,
    },
    {
      symbol: 'M_{cr}', nazwa: 'Ten sam moment ze wzoru z tablic', punkt: zTablic, jednostka: 'kNm', wynik: momentKrytycznyZeWzoru(p, L * MM, { E: E_MPA, G: G_MPA }, { C1, C2, zg }) / 1e6,
      opis: 'C1 = 1,127 i C2 = 0,454 są dla belki swobodnie podpartej z równomiernym obciążeniem. Do dalszych obliczeń idzie moment z energii.',
      wzor: S`M_{cr} = C_1 N_{cr,z} \left(R - C_2 z_g\right)`, podstawienie: S`${t(C1, 3)} \cdot ${t(Ncr / KN, 1)} \cdot (${t(ramie / CM)} - ${t(zObciazenia / CM)}) \cdot 10^{-2}`,
    },
  ];
}

function krokiWspolczynnika(p: PrzekrojDwuteowy, z: WynikZwichrzenia): KrokRachunku[] {
  const alfa = IMPERFEKCJA[z.krzywa];
  const [l, walcowane] = [t(z.lambda, 3), z.metoda === 'walcowane'];
  const zWzoru = (beta: number): number => 1 / (z.fi + Math.sqrt(z.fi ** 2 - beta * z.lambda ** 2));
  const smuklyProfil = `h/b = ${t(p.h / p.b).replace('{,}', ',')}, więc krzywa ${z.krzywa} i α = ${t(alfa).replace('{,}', ',')}.`;

  if (!walcowane) {
    return [
      { symbol: S`\Phi_{LT}`, nazwa: 'Wielkość pomocnicza', punkt: '6.3.2.2 (6.56)', jednostka: '', wynik: z.fi, opis: smuklyProfil, wzor: S`\Phi_{LT} = 0{,}5\left[1 + \alpha_{LT}(\bar\lambda_{LT} - 0{,}2) + \bar\lambda_{LT}^2\right]`, podstawienie: S`0{,}5\left[1 + ${t(alfa)} \cdot (${l} - 0{,}2) + ${l}^2\right]` },
      { symbol: S`\chi_{LT}`, nazwa: 'Współczynnik zwichrzenia', punkt: '6.3.2.2 (6.56)', jednostka: '', wynik: z.chi, opis: 'Tyle zostaje z nośności belki, która może uciec w bok.', wzor: S`\chi_{LT} = \frac{1}{\Phi_{LT} + \sqrt{\Phi_{LT}^2 - \bar\lambda_{LT}^2}} \le 1`, podstawienie: najwyzej(S`\frac{1}{${t(z.fi, 3)} + \sqrt{${t(z.fi, 3)}^2 - ${l}^2}}`, zWzoru(1), [JEDEN]) },
    ];
  }

  const [a, b] = z.odcinekM;

  return [
    { symbol: S`\Phi_{LT}`, nazwa: 'Wielkość pomocnicza', punkt: '6.3.2.3 (6.57)', jednostka: '', wynik: z.fi, opis: `Profil walcowany, ${smuklyProfil}`, wzor: S`\Phi_{LT} = 0{,}5\left[1 + \alpha_{LT}(\bar\lambda_{LT} - 0{,}4) + 0{,}75\,\bar\lambda_{LT}^2\right]`, podstawienie: S`0{,}5\left[1 + ${t(alfa)} \cdot (${l} - ${t(LAMBDA_LT0)}) + ${t(BETA)} \cdot ${l}^2\right]` },
    { symbol: S`\chi_{LT}`, nazwa: 'Współczynnik zwichrzenia', punkt: '6.3.2.3 (6.57)', jednostka: '', wynik: z.chi, opis: 'Tyle zostaje z nośności belki, która może uciec w bok.', wzor: S`\chi_{LT} = \frac{1}{\Phi_{LT} + \sqrt{\Phi_{LT}^2 - 0{,}75\,\bar\lambda_{LT}^2}} \le \min\left(1; \frac{1}{\bar\lambda_{LT}^2}\right)`, podstawienie: najwyzej(S`\frac{1}{${t(z.fi, 3)} + \sqrt{${t(z.fi, 3)}^2 - 0{,}75 \cdot ${l}^2}}`, zWzoru(BETA), [JEDEN, { wartosc: 1 / z.lambda ** 2, tex: S`\frac{1}{${l}^2}` }]) },
    { symbol: 'k_c', nazwa: 'Poprawka na kształt wykresu momentów', punkt: 'NA.17 i tabl. B.3', jednostka: '', wynik: z.kc, opis: `Między miejscami, w których coś trzyma belkę, od ${t(a).replace('{,}', ',')} do ${t(b).replace('{,}', ',')} m, moment nie wszędzie jest największy.`, wzor: S`k_c = \sqrt{C_{mLT}}`, podstawienie: S`\sqrt{${t(z.Cm, 3)}}` },
    { symbol: 'f', nazwa: 'Złagodzenie', punkt: '6.3.2.3(2)', jednostka: '', wynik: z.f, opis: 'Im bardziej moment maleje ku podporom, tym łagodniejsze zwichrzenie.', wzor: S`f = 1 - 0{,}5(1 - k_c)\left[1 - 2(\bar\lambda_{LT} - 0{,}8)^2\right] \le 1`, podstawienie: najwyzej(S`1 - 0{,}5 \cdot (1 - ${t(z.kc, 3)}) \cdot \left[1 - 2 \cdot (${l} - 0{,}8)^2\right]`, 1 - 0.5 * (1 - z.kc) * (1 - 2 * (z.lambda - 0.8) ** 2), [JEDEN]) },
    { symbol: S`\chi_{LT,mod}`, nazwa: 'Współczynnik zwichrzenia po poprawce', punkt: '6.3.2.3(2) (6.58)', jednostka: '', wynik: z.chiMod, opis: 'Ten współczynnik idzie do nośności.', wzor: S`\chi_{LT,mod} = \frac{\chi_{LT}}{f} \le 1`, podstawienie: najwyzej(S`\frac{${t(z.chi, 3)}}{${t(z.f, 3)}}`, z.chi / z.f, [JEDEN]) },
  ];
}

function krokiZwichrzenia(belka: BelkaStalowa, w: WynikBelki): KrokRachunku[] {
  const { zwichrzenie: z } = w;

  if (!z) return [];

  return [
    ...krokiMomentuKrytycznego(belka, z, w.MEdKNm),
    { symbol: S`\bar\lambda_{LT}`, nazwa: 'Smukłość przy zwichrzeniu', punkt: '6.3.2.2(1)', jednostka: '', wynik: z.lambda, opis: 'Porównuje nośność przekroju z momentem krytycznym. Im większa, tym bardziej o belce decyduje ucieczka w bok, a nie wytrzymałość stali.', wzor: S`\bar\lambda_{LT} = \sqrt{\frac{W_y f_y}{M_{cr}}}`, podstawienie: S`\sqrt{\frac{${t(w.McRdKNm, 1)}}{${t(z.McrKNm, 1)}}}` },
    ...krokiWspolczynnika(belka.przekroj, z),
    { symbol: 'M_{b,Rd}', nazwa: 'Nośność na zwichrzenie', punkt: '6.3.2.1(3) (6.55)', jednostka: 'kNm', wynik: w.MbRdKNm, opis: 'Moment, który belka przeniesie, zanim ucieknie w bok.', wzor: S`M_{b,Rd} = \chi_{LT} \cdot W_y \cdot \frac{f_y}{\gamma_{M1}}`, podstawienie: S`${t(z.chiMod, 3)} \cdot ${t(w.McRdKNm, 1)}` },
  ];
}

const krokiUgiecia = ({ rozpietoscM: L, charakterystyczneKNm: q, przekroj: p, ugiecieGraniczne }: BelkaStalowa, w: WynikBelki): KrokRachunku[] => [
  { symbol: 'w', nazwa: 'Ugięcie', punkt: 'EC0, 6.5.3 (6.14b)', jednostka: 'mm', wynik: w.ugiecieMm, opis: 'W środku belki, od obciążeń bez współczynników bezpieczeństwa.', wzor: S`w = \frac{5}{384} \cdot \frac{q_k L^4}{E I_y}`, podstawienie: S`\frac{5}{384} \cdot \frac{${t(q)} \cdot ${t(L * 1000, 0)}^4}{210000 \cdot ${t(p.Iy / CM4, 0)} \cdot 10^4}` },
  { symbol: 'w_{max}', nazwa: 'Ugięcie dopuszczalne', punkt: 'NA.22', jednostka: 'mm', wynik: w.ugiecieGraniczneMm, opis: `Załącznik krajowy: L/${ugiecieGraniczne}.`, wzor: S`w_{max} = \frac{L}{${ugiecieGraniczne}}`, podstawienie: S`\frac{${t(L * 1000, 0)}}{${ugiecieGraniczne}}` },
];

export function krokiBelki(belka: BelkaStalowa, w: WynikBelki, obciazenie?: ZebraneObciazenie): GrupaKrokow[] {
  const grupy: { id: GrupaKrokow['id']; nazwa: string; kroki: KrokRachunku[] }[] = [
    { id: 'obciazenie', nazwa: 'Obciążenie belki', kroki: obciazenie ? krokiObciazenia(obciazenie) : [] },
    { id: 'przekroj', nazwa: 'Klasa przekroju', kroki: krokiPrzekroju(belka, w) },
    { id: 'stal-zginanie', nazwa: 'Zginanie', kroki: krokiZginania(belka, w) },
    { id: 'stal-zwichrzenie', nazwa: 'Zwichrzenie', kroki: krokiZwichrzenia(belka, w) },
    { id: 'stal-scinanie', nazwa: 'Ścinanie', kroki: krokiScinania(belka, w) },
    { id: 'stal-zginanie-scinanie', nazwa: 'Zginanie ze ścinaniem', kroki: krokiZeScinaniem(belka, w) },
    { id: 'stal-srodnik', nazwa: 'Smukłość środnika', kroki: w.srodnik.jest > w.srodnik.granica ? krokiWspolneZPretem(belka, 'stal-srodnik') : krokiSrodnika(belka, w) },
    { id: 'stal-docisk', nazwa: 'Środnik nad podporą', kroki: belka.oparcie === 'zebra' ? [] : krokiWspolneZPretem(belka, 'stal-docisk') },
    { id: 'stal-ugiecie', nazwa: 'Ugięcie', kroki: krokiUgiecia(belka, w) },
    { id: 'stal-drgania', nazwa: 'Drgania stropu', kroki: belka.strop ? krokiWspolneZPretem(belka, 'stal-drgania') : [] },
  ];

  return grupy.flatMap((g) => (g.kroki.length > 0 ? [{ ...g, kroki: wgNormy('EC3-1-1:2006', g.kroki) }] : []));
}

const polskie = (tex: string): string => tex.replace('{,}', ',');

export function krokiUproszczone(belka: BelkaStalowa, w: WynikBelki): GrupaKrokow | null {
  const z = zwichrzenieUproszczone(belka, w);

  if (!z) return null;
  const { przekroj: p } = belka;
  const pozaPasami = S`\tfrac{2}{3} \cdot ${t(wysokoscSrodnika(p))}`;
  const [a, b] = z.odcinekM;
  const [ifz, lambdaF] = [t(z.przekroj.i / CM), t(z.lambdaF, 3)];
  const naCalej = a === 0 && b === belka.rozpietoscM;

  const kroki: KrokRachunku[] = [
    { symbol: 'I_{f,z}', nazwa: 'Moment bezwładności pasa z kawałkiem środnika', punkt: '6.3.2.4(1)B', jednostka: 'cm⁴', wynik: z.przekroj.I / CM4, opis: 'Górny pas razem z 1/3 ściskanej części środnika pracuje jak osobny słup, który chce się wyboczyć w bok.', wzor: S`I_{f,z} = \tfrac{1}{2} \left(I_z - \tfrac{2}{3} h_w \tfrac{t_w^3}{12}\right)`, podstawienie: S`\tfrac{1}{2} \left(${t(p.Iz / CM4, 1)} \cdot 10^4 - ${pozaPasami} \cdot \tfrac{${t(p.tw)}^3}{12}\right) \cdot 10^{-4}` },
    { symbol: 'A_{f,z}', nazwa: 'Pole pasa z kawałkiem środnika', punkt: '6.3.2.4(1)B', jednostka: 'cm²', wynik: z.przekroj.A / CM2, opis: 'Ten sam kawałek przekroju.', wzor: S`A_{f,z} = \tfrac{1}{2} \left(A - \tfrac{2}{3} h_w t_w\right)`, podstawienie: S`\tfrac{1}{2} \left(${t(p.A, 0)} - ${pozaPasami} \cdot ${t(p.tw)}\right) \cdot 10^{-2}` },
    { symbol: 'i_{f,z}', nazwa: 'Promień bezwładności pasa', punkt: '6.3.2.4(1)B', jednostka: 'cm', wynik: z.przekroj.i / CM, opis: 'Im szerszy pas, tym trudniej go wyboczyć.', wzor: S`i_{f,z} = \sqrt{\frac{I_{f,z}}{A_{f,z}}}`, podstawienie: S`\sqrt{\frac{${t(z.przekroj.I / CM4, 1)}}{${t(z.przekroj.A / CM2)}}}` },
    {
      symbol: S`\bar\lambda_f`, nazwa: 'Smukłość pasa', punkt: '6.3.2.4(1)B (6.59)', jednostka: '', wynik: z.lambdaF,
      opis: naCalej ? 'Pas jest wolny na całej belce. k_c = 0,94 jest z tablicy 6.6 dla równomiernego obciążenia.' : `Pas jest wolny od ${polskie(t(a))} do ${polskie(t(b))} m, a k_c = ${polskie(t(z.kc, 3))} wynika z wykresu momentów na tym odcinku.`,
      wzor: S`\bar\lambda_f = \frac{k_c L_c}{i_{f,z} \cdot \pi \sqrt{E / f_y}}`, podstawienie: S`\frac{${t(z.kc, 3)} \cdot ${t((b - a) * 100, 0)}}{${ifz} \cdot ${t(z.lambda1, 1)}}`,
    },
    { symbol: S`\bar\lambda_{c0} \tfrac{M_{c,Rd}}{M_{Ed}}`, nazwa: 'Smukłość, przy której nic nie trzeba sprawdzać', punkt: '6.3.2.4(1)B (6.59), NA.18', jednostka: '', wynik: z.granica, opis: z.lambdaF <= z.granica ? 'Przy takim obciążeniu pas nie ucieknie, więc liczy się cała nośność przekroju.' : 'Pas jest smuklejszy, więc nośność trzeba zmniejszyć.', wzor: S`0{,}4 \cdot \frac{M_{c,Rd}}{M_{Ed}}`, podstawienie: S`0{,}4 \cdot \frac{${t(w.McRdKNm, 1)}}{${t(z.najwiekszyKNm, 1)}}` },
  ];

  if (z.lambdaF > z.granica) {
    kroki.push(
      { symbol: S`\Phi`, nazwa: 'Wielkość pomocnicza', punkt: '6.3.1.2 (6.49)', jednostka: '', wynik: z.fi, opis: 'Krzywa wyboczenia c, więc α = 0,49.', wzor: S`\Phi = 0{,}5\left[1 + \alpha(\bar\lambda_f - 0{,}2) + \bar\lambda_f^2\right]`, podstawienie: S`0{,}5\left[1 + ${t(ALFA_KRZYWEJ_C)} \cdot (${lambdaF} - 0{,}2) + ${lambdaF}^2\right]` },
      { symbol: S`\chi`, nazwa: 'Współczynnik wyboczenia pasa', punkt: '6.3.1.2 (6.49)', jednostka: '', wynik: z.chi, opis: 'Tyle zostaje z nośności pasa, który może uciec w bok.', wzor: S`\chi = \frac{1}{\Phi + \sqrt{\Phi^2 - \bar\lambda_f^2}}`, podstawienie: S`\frac{1}{${t(z.fi, 3)} + \sqrt{${t(z.fi, 3)}^2 - ${lambdaF}^2}}` },
      { symbol: 'M_{b,Rd}', nazwa: 'Nośność na zwichrzenie', punkt: '6.3.2.4(2)B (6.60), NA.19', jednostka: 'kNm', wynik: z.MbRdKNm, opis: 'Ta metoda nie liczy momentu krytycznego, więc zwykle daje mniej niż dokładna.', wzor: S`M_{b,Rd} = k_{fl} \cdot \chi \cdot M_{c,Rd} \le M_{c,Rd}`, podstawienie: najwyzej(S`${t(MODYFIKACJA)} \cdot ${t(z.chi, 3)} \cdot ${t(w.McRdKNm, 1)}`, MODYFIKACJA * z.chi * w.McRdKNm, [{ wartosc: w.McRdKNm, tex: t(w.McRdKNm, 1) }]) },
    );
  }

  return { id: 'zwichrzenie-uproszczone', nazwa: 'Zwichrzenie metodą uproszczoną', kroki: wgNormy('EC3-1-1:2006', kroki) };
}
