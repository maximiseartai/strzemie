import { pl, tex, texKrotko as t } from '../sgn/wspolne.ts';
import { wymagane } from '../wymagane.ts';
import type { Krok } from '../wyniki.ts';

import type { DaneStopy, OpcjeStopy } from './dane.ts';
import type { PrzyjetaWarstwa } from './grunt-przyjety.ts';
import type { KombinacjaStopy } from './obciazenia.ts';
import { naprezenieEfektywne, type Podloze, type WarstwaPodloza } from './podloze.ts';

const ZASIEG = { punkt: 'EC7, 6.6.2(6)', udzial: 0.2, najglebiej: 60 } as const;

const WYRAZNIE_SZTYWNIEJSZA = 2;

const CZESCI_SZEROKOSCI = 8;

const METODA = 'PN-81/B-03020, 3.5';

export const PELZANIE_GRUNTU = { wskaznik: { torf: 0.07, namul: 0.06 }, lat: 50, poczatek: 0.25 } as const;

const ZRODLO_PELZANIA = 'PN-EN 1997-1, 6.6.2(4)';

const NA_GRANICY = 1e-9;

export interface PodstawaOsiadania {
  readonly L: number | null;
  readonly B: number;
  readonly D: number;
}

export interface Warstewka {
  readonly od: number;
  readonly dokad: number;
  readonly warstwa: number;
  readonly pierwotne: number;
  readonly eta: number;
  readonly dodatkowe: number;
  readonly wtorne: number;
  readonly pelzanie: number;
  readonly s: number;
}

export interface PrzebiegOsiadania {
  readonly s: number;
  readonly pelzanie: number;
  readonly zasieg: number;
  readonly warstewki: readonly Warstewka[];
}

export interface OsiadanieStopy extends PrzebiegOsiadania {
  readonly kombinacja: number;
  readonly nacisk: number;
  readonly pierwotneWSpodzie: number;
  readonly granica: number;
  readonly podloze: Podloze;
  readonly przyjete: readonly PrzyjetaWarstwa[];
}

export type BrakOsiadania = { readonly bezModulu: string };

type Moduly = Pick<WarstwaPodloza, 'strop' | 'nazwa' | 'M0' | 'M'> & { readonly rodzaj?: WarstwaPodloza['rodzaj'] };

export interface DaneOsiadania {
  readonly podstawa: PodstawaOsiadania;
  readonly nacisk: number;
  readonly pierwotne: (z: number) => number;
  readonly warstwy: readonly Moduly[];
  readonly odprezenie: OpcjeStopy['odprezenie'];
  readonly krok?: number;
  readonly doSpaguMiekkiej?: boolean;
}

export function rozkladPodSztywna({ L, B }: PodstawaOsiadania, z: number): number {
  if (z <= 0) return 1;

  if (L === null) return (2 / Math.PI) * Math.atan(B / z);

  const [r, a, b] = [Math.hypot(L, B, z), Math.hypot(L, z), Math.hypot(B, z)];

  return (2 / Math.PI) * (Math.atan((L * B) / (z * r)) - (z * (a + b - r - z)) / (L * B));
}

function podNarozem(l: number, b: number, z: number): number {
  const r = Math.hypot(l, b, z);

  return (Math.atan((l * b) / (z * r)) + ((l * b * z) / r) * (1 / (l * l + z * z) + 1 / (b * b + z * z))) / (2 * Math.PI);
}

export function rozkladPodSrodkiem({ L, B }: PodstawaOsiadania, z: number): number {
  if (z <= 0) return 1;

  if (L !== null) return 4 * podNarozem(L / 2, B / 2, z);

  const kat = 2 * Math.atan(B / (2 * z));

  return (kat + Math.sin(kat)) / Math.PI;
}

const wskaznikPelzania = (rodzaj: WarstwaPodloza['rodzaj']): number => (rodzaj === 'torf' || rodzaj === 'namul' ? PELZANIE_GRUNTU.wskaznik[rodzaj] : 0);

interface PelzajacyGrunt {
  readonly rodzaj: WarstwaPodloza['rodzaj'];
  readonly M0: number;
  readonly naprezenie: number;
}

export function pelzanieGruntu({ rodzaj, M0, naprezenie }: PelzajacyGrunt): number {
  const { lat, poczatek } = PELZANIE_GRUNTU;

  return ((wskaznikPelzania(rodzaj) * Math.LN10 * naprezenie) / M0) * Math.log10(lat / poczatek);
}

const numerWarstwy = (warstwy: readonly Moduly[], z: number): number => Math.max(0, warstwy.findLastIndex(({ strop }) => strop <= z + NA_GRANICY));

export function policzOsiadanie({ podstawa, nacisk, pierwotne, warstwy, odprezenie, krok = podstawa.B / CZESCI_SZEROKOSCI, doSpaguMiekkiej = true }: DaneOsiadania): PrzebiegOsiadania | BrakOsiadania {
  const { D } = podstawa;
  const wSpodzie = pierwotne(D);
  const odWykopu = odprezenie === 'wiotkie' ? rozkladPodSrodkiem : rozkladPodSztywna;

  const naprezenia = (glebokosc: number) => {
    const eta = rozkladPodSztywna(podstawa, glebokosc);
    const zdjete = odWykopu(podstawa, glebokosc) * wSpodzie;

    return { eta, dodatkowe: Math.max(0, eta * nacisk - zdjete), wtorne: odprezenie === 'pominiete' ? 0 : Math.min(eta * nacisk, zdjete) };
  };

  const siegaDalej = (z: number, nr: number): boolean => {
    if (naprezenia(z - D).dodatkowe > ZASIEG.udzial * pierwotne(z)) return true;

    const nizsza = warstwy[nr + 1];

    return doSpaguMiekkiej && nizsza?.M0 !== undefined && z < nizsza.strop - NA_GRANICY && nizsza.M0 >= WYRAZNIE_SZTYWNIEJSZA * warstwy[nr]!.M0!;
  };

  const warstewki: Warstewka[] = [];
  let [od, s, pelzanie] = [D, 0, 0];

  for (;;) {
    const warstwa = numerWarstwy(warstwy, od);
    const { M0, M = M0, nazwa, rodzaj = null } = warstwy[warstwa]!;

    if (M0 === undefined || M === undefined) return { bezModulu: nazwa };

    const dokad = Math.min(od + krok, warstwy[warstwa + 1]?.strop ?? Infinity);
    const srodek = (od + dokad) / 2;
    const { eta, dodatkowe, wtorne } = naprezenia(srodek - D);
    const zPelzania = dodatkowe > 0 ? (dokad - od) * pelzanieGruntu({ rodzaj, M0, naprezenie: pierwotne(srodek) + dodatkowe }) : 0;
    const wWarstewce = (dokad - od) * (dodatkowe / M0 + wtorne / M) + zPelzania;

    s += wWarstewce;
    pelzanie += zPelzania;
    warstewki.push({ od, dokad, warstwa, pierwotne: pierwotne(srodek), eta, dodatkowe, wtorne, pelzanie: zPelzania, s: wWarstewce });

    if (!siegaDalej(dokad, warstwa) || dokad - D > ZASIEG.najglebiej) return { s, pelzanie, zasieg: dokad - D, warstewki };

    od = dokad;
  }
}

export function podstawaOsiadania({ glebokosc: D, rodzaj, stopnie: [rzut] }: DaneStopy['stopa']): PodstawaOsiadania {
  const { L, B } = wymagane(rzut, 'podstawa stopy');

  return rodzaj === 'lawa' ? { L: null, B, D } : { L: Math.max(L, B), B: Math.min(L, B), D };
}

type WGruncie = Pick<OsiadanieStopy, 'podloze' | 'przyjete'>;

export function osiadanieStopy({ stopa, opcje }: Pick<DaneStopy, 'stopa' | 'opcje'>, { podloze, przyjete }: WGruncie, kombinacje: readonly KombinacjaStopy[]): OsiadanieStopy | BrakOsiadania {
  const { L, B } = wymagane(stopa.stopnie[0], 'podstawa stopy');
  const podstawa = podstawaOsiadania(stopa);
  const sily = kombinacje.map(({ charakterystyczne }) => charakterystyczne.efektywne.V);
  const najwieksza = Math.max(...sily);
  const nacisk = Math.max(0, najwieksza) / (L * B);
  const przebieg = policzOsiadanie({ podstawa, nacisk, pierwotne: (z) => naprezenieEfektywne(podloze, z), warstwy: podloze.warstwy, odprezenie: opcje.odprezenie });

  if ('bezModulu' in przebieg) return przebieg;

  return { ...przebieg, kombinacja: sily.indexOf(najwieksza), nacisk, pierwotneWSpodzie: naprezenieEfektywne(podloze, podstawa.D), granica: opcje.najwiekszeOsiadanie, podloze, przyjete };
}

const krokOsiadania = (symbol: string, nazwa: string, opis: string, wynik: number, jednostka: string, wzor: string, podstawienie: string, punkt: string = METODA): Krok => ({ symbol, nazwa, opis, wynik, jednostka, wzor, podstawienie, punkt });

function krokiPelzania({ podloze: { warstwy }, pelzanie, warstewki }: OsiadanieStopy): Krok[] {
  const pierwsza = warstewki.find((w) => w.pelzanie > 0);

  const { rodzaj, M0 = 0, nazwa } = (pierwsza && warstwy[pierwsza.warstwa]) ?? { rodzaj: null, nazwa: '' };

  if (!pierwsza) return [];

  const [wskaznik, naprezenie] = [wskaznikPelzania(rodzaj), pierwsza.pierwotne + pierwsza.dodatkowe];

  const { lat, poczatek } = PELZANIE_GRUNTU;

  const naDekade = (wskaznik * Math.LN10 * naprezenie) / M0;

  return [
    krokOsiadania(
      String.raw`C_{\alpha\varepsilon,1}`, 'O ile grunt osiada przy dziesięć razy dłuższym czasie', `${nazwa}, pierwsza warstewka. Torf i namuł osiadają dalej, choć nacisk już nie rośnie. Stosunek C_α do C_c jest z badań Mesriego, w torfie najwyżej 0,07, w namule 0,06.`, naDekade, '‰',
      String.raw`C_{\alpha\varepsilon} = \frac{C_\alpha}{C_c} \cdot \frac{2{,}303 \cdot \sigma'_z}{M_0}`, String.raw`${tex(wskaznik, 2)} \cdot \frac{2{,}303 \cdot ${tex(naprezenie, 1)}}{${t(M0)}}`, ZRODLO_PELZANIA,
    ),
    krokOsiadania(
      's_c', 'Osiadanie od pełzania', 'Suma po warstewkach torfu i namułu przez 50 lat. Przyjęto, że zwykłe osiadanie kończy się po 3 miesiącach, bo im wcześniej, tym więcej czasu zostaje na pełzanie.', pelzanie, 'mm',
      String.raw`s_c = \sum C_{\alpha\varepsilon,i} \cdot h_i \cdot \log\frac{t}{t_p}`, String.raw`\log\frac{${t(lat)}}{${t(poczatek)}} = ${tex(Math.log10(lat / poczatek), 2)}`, ZRODLO_PELZANIA,
    ),
  ];
}

export function krokiOsiadania({ stopa, opcje }: Pick<DaneStopy, 'stopa' | 'opcje'>, wynik: OsiadanieStopy): Krok[] {
  const { podloze, s, zasieg, nacisk, pierwotneWSpodzie, granica, warstewki } = wynik;
  const { L, B } = stopa.stopnie[0]!;
  const lawa = stopa.rodzaj === 'lawa';
  const pierwsza = warstewki[0]!;
  const ostatnia = warstewki.at(-1)!;
  const h = pierwsza.dokad - pierwsza.od;
  const { M0, M = M0 } = podloze.warstwy[pierwsza.warstwa]!;
  const zWtornym = opcje.odprezenie !== 'pominiete';
  const naKoncu = rozkladPodSztywna({ L: lawa ? null : L, B, D: stopa.glebokosc }, zasieg);

  return [
    krokOsiadania('p_k', 'Nacisk pod stopą', 'Średni, od obciążeń charakterystycznych, bez wyporu.', nacisk, 'kPa', String.raw`p_k = \frac{V_k}{L \cdot B}`, String.raw`\frac{${tex(nacisk * L * B, 1)}}{${t(L)} \cdot ${t(B)}}`),
    krokOsiadania(String.raw`\sigma'_D`, 'Nacisk gruntu, który tu leżał', 'Tyle zdejmuje wykop. Do tej wartości grunt był już ściśnięty.', pierwotneWSpodzie, 'kPa', String.raw`\sigma'_D = \sigma'(D)`, tex(pierwotneWSpodzie, 2)),
    krokOsiadania(
      String.raw`\eta_1`, 'Ile nacisku dochodzi do środka pierwszej warstewki', lawa ? 'Ława jest bardzo długa, więc liczy się ją jak nieskończone pasmo. Podstawienie długości 1 m dałoby osiadanie kilka razy za małe.' : 'Średnia pod sztywną podstawą. Im głębiej, tym mniej.', pierwsza.eta, '',
      lawa ? String.raw`\eta = \frac{2}{\pi} \cdot \arctan\frac{B}{z}` : String.raw`\eta = \frac{2}{\pi} \left( \arctan\frac{L \cdot B}{z \cdot R} - \frac{z}{L \cdot B} \left( \sqrt{L^2 + z^2} + \sqrt{B^2 + z^2} - R - z \right) \right),\quad R = \sqrt{L^2 + B^2 + z^2}`,
      String.raw`z = ${tex(h / 2, 3)}`,
    ),
    krokOsiadania(String.raw`\sigma_{zd,1}`, 'Naprężenie dodatkowe w pierwszej warstewce', 'To, co stopa dokłada ponad ciężar zdjętego gruntu.', pierwsza.dodatkowe, 'kPa', String.raw`\sigma_{zd} = \eta \cdot p_k - \eta \cdot \sigma'_D`, String.raw`${tex(pierwsza.eta, 3)} \cdot ${tex(nacisk, 1)} - ${tex(pierwsza.eta * nacisk - pierwsza.dodatkowe, 2)}`),
    krokOsiadania(
      's_1', 'Osiadanie pierwszej warstewki', zWtornym ? 'Osobno część dodatkowa i wtórna, czyli powrót do nacisku sprzed wykopu. Reszta warstewek stoi w tabeli.' : 'Budowa trwa krócej niż rok, więc nacisku wtórnego się nie liczy. Reszta warstewek stoi w tabeli.', pierwsza.s, 'mm',
      zWtornym ? String.raw`s_i = \frac{\sigma_{zd,i} \cdot h_i}{M_0} + \frac{\sigma_{zs,i} \cdot h_i}{M}` : String.raw`s_i = \frac{\sigma_{zd,i} \cdot h_i}{M_0}`,
      String.raw`\frac{${tex(pierwsza.dodatkowe, 2)} \cdot ${tex(h, 3)}}{${t(M0!)}}${zWtornym ? String.raw` + \frac{${tex(pierwsza.wtorne, 2)} \cdot ${tex(h, 3)}}{${t(M!)}}` : ''}`,
    ),
    krokOsiadania(
      'z_{max}', 'Jak głęboko sięga osiadanie', `Do głębokości, na której dodatkowe naprężenie spada do 20% pierwotnego. Gdy tuż niżej leży grunt co najmniej dwa razy sztywniejszy, liczy się do końca miękkiej warstwy. Ostatnia warstewka leży w warstwie: ${podloze.warstwy[ostatnia.warstwa]!.nazwa}.`, zasieg, 'm',
      String.raw`\sigma_{zd} \le 0{,}2 \cdot \sigma'_{z\gamma}`, String.raw`${tex(Math.max(0, naKoncu * nacisk - naKoncu * pierwotneWSpodzie), 2)} \le 0{,}2 \cdot ${tex(naprezenieEfektywne(podloze, stopa.glebokosc + zasieg), 2)}`, ZASIEG.punkt,
    ),
    ...krokiPelzania(wynik),
    krokOsiadania('s', 'Osiadanie', `Suma ${warstewki.length} warstewek.${wynik.pelzanie > 0 ? ' Razem z tym, co torf albo namuł osiądą przez 50 lat.' : ''} ${s <= granica ? 'Nie przekracza granicy.' : 'Przekracza granicę. Powiększ stopę albo posadów ją głębiej.'}`, s, 'mm', String.raw`s = \sum s_i \le s_{max}`, `${tex(s, 2)} \\le ${pl(granica, 0)}`, 'EC7, zał. H(4)'),
  ];
}
