import { Liczba, podstaw, wpisz, type Dane } from '../liczba.ts';
import { pl } from '../sgn/wspolne.ts';
import { ostatni, wymagane } from '../wymagane.ts';
import type { Krok } from '../wyniki.ts';

import type { DaneStopy } from './dane.ts';
import { oporOsiowy } from './grunt.ts';
import type { KombinacjaStopy } from './obciazenia.ts';
import { osiadanieStopy, podstawaOsiadania, type BrakOsiadania, type OsiadanieStopy, type PodstawaOsiadania } from './osiadanie.ts';
import { numerWarstwyPod, podlozeStopy, zlozPodloze, type Podloze, type WarstwaPodloza } from './podloze.ts';
import { GRUNTY, type RodzajGruntu } from './profil.ts';
import { CECHY_Z_TABLIC, parametryZTablic, STANY_OD_NAJSLABSZEGO, Z_TABLIC, type CechaGruntu, type ParametryZTablic } from './z-tablic.ts';
import { znaGlebiej } from './zakres.ts';

export interface GruntPrzyjety extends CechaGruntu {
  readonly parametry: ParametryZTablic;
  readonly pozaTablica: 'slabszy' | 'mocniejszy' | null;
}

export interface PrzyjetaWarstwa {
  readonly warstwa: number;
  readonly grunt: GruntPrzyjety;
}

type Cecha = (typeof CECHY_Z_TABLIC)[number];

type OporGruntu = (parametry: ParametryZTablic) => number;

const NA_GRANICY = 1e-9;

const jestSpoisty = (rodzaj: RodzajGruntu): boolean => GRUNTY[rodzaj].spoisty;

const stanyOdNajslabszego = ({ rodzaj }: Cecha): readonly number[] => STANY_OD_NAJSLABSZEGO[jestSpoisty(rodzaj) ? 'spoisty' : 'sypki'];

const wStanie = (cecha: Cecha, stan: number): GruntPrzyjety => ({ ...cecha, stan, parametry: wymagane(parametryZTablic({ ...cecha, stan }), 'parametry z tablic'), pozaTablica: null });

function najslabszyZOporem(cecha: Cecha, opor: OporGruntu, potrzebny: number): GruntPrzyjety | null {
  const stany = stanyOdNajslabszego(cecha);
  const w = (nr: number): GruntPrzyjety => wStanie(cecha, wymagane(stany[nr], 'stan gruntu'));
  const wystarcza = (nr: number): boolean => opor(w(nr).parametry) >= potrzebny * (1 - NA_GRANICY);
  let [od, dokad] = [0, stany.length - 1];

  if (!wystarcza(dokad)) return null;

  while (od < dokad) {
    const srodek = Math.floor((od + dokad) / 2);

    if (wystarcza(srodek)) dokad = srodek;
    else od = srodek + 1;
  }

  return { ...w(od), pozaTablica: od === 0 && opor(w(od).parametry) > potrzebny * (1 + NA_GRANICY) ? 'slabszy' : null };
}

interface Szukany {
  readonly cechy: readonly Cecha[];
  readonly opor: OporGruntu;
  readonly potrzebny: number;
}

function odNajbardziejScisliwego({ cechy, opor, potrzebny }: Szukany): GruntPrzyjety[] {
  const pasujace = cechy.map((cecha) => najslabszyZOporem(cecha, opor, potrzebny)).filter((grunt) => grunt !== null);

  if (pasujace.length > 0) return pasujace.toSorted((a, b) => a.parametry.M0 - b.parametry.M0);

  const najmocniejsze = cechy.map((cecha) => wStanie(cecha, ostatni(stanyOdNajslabszego(cecha), 'stan gruntu')));

  return najmocniejsze.toSorted((a, b) => opor(b.parametry) - opor(a.parametry)).slice(0, 1).map((grunt) => ({ ...grunt, pozaTablica: 'mocniejszy' }));
}

const PRZEDSTAWICIELE: ReadonlySet<RodzajGruntu> = new Set(['zwir', 'piasekSredni', 'piasekDrobny', 'glina', 'il']);

const pasujaca = ({ rodzaj, spoista, konsolidacja }: WarstwaPodloza) => (cecha: Cecha): boolean => {
  if (rodzaj === null) return PRZEDSTAWICIELE.has(cecha.rodzaj) && jestSpoisty(cecha.rodzaj) === spoista;

  return cecha.rodzaj === rodzaj && (konsolidacja === undefined || cecha.konsolidacja === konsolidacja);
};

const nazwaPrzyjetego = ({ rodzaj, stan, konsolidacja }: GruntPrzyjety): string =>
  `${GRUNTY[rodzaj].nazwa.toLocaleLowerCase('pl')}${konsolidacja === undefined || konsolidacja === 'D' ? '' : ` grupy ${konsolidacja}`}, ${jestSpoisty(rodzaj) ? 'IL' : 'ID'} = ${pl(stan, 2)}`;

function nazwyPrzyjetych(przyjete: readonly PrzyjetaWarstwa[], { warstwy }: Podloze): string {
  if (przyjete.length === 1) return przyjete.map(({ grunt }) => nazwaPrzyjetego(grunt)).join('');

  return przyjete.map(({ warstwa, grunt }) => `${wymagane(warstwy[warstwa], 'warstwa').nazwa.toLocaleLowerCase('pl')} to ${nazwaPrzyjetego(grunt)}`).join('; ');
}

const POZA_TABLICA = {
  slabszy: ' Tak słabego gruntu nie ma w tablicach PN-81, więc stopa może osiąść bardziej.', mocniejszy: ' Tak mocnego gruntu nie ma w tablicach PN-81, więc stopa osiądzie mniej.',
} as const satisfies Record<NonNullable<GruntPrzyjety['pozaTablica']>, string>;

const CZEGO_NIE_PODANO = {
  opor: ['Nie podano warstw gruntu', 'o takim oporze'], parametry: ['Nie podano modułu M₀', 'o takiej wytrzymałości'], profil: ['Nie każda warstwa ma moduł M₀', 'o takiej wytrzymałości'],
} as const satisfies Record<DaneStopy['grunt']['rodzaj'], readonly [string, string]>;

export function zalozenieOsiadania({ grunt }: Pick<DaneStopy, 'grunt'>, { s, granica, przyjete, podloze }: Pick<OsiadanieStopy, 's' | 'granica' | 'przyjete' | 'podloze'>): string | null {
  if (przyjete.length === 0) return null;

  const [brak, jaki] = CZEGO_NIE_PODANO[grunt.rodzaj];
  const poza = przyjete.map((p) => p.grunt.pozaTablica).find((strona) => strona !== null);

  return `${brak}, więc osiadanie, ${pl(s, 1)} mm, jest dla najbardziej ściśliwego gruntu ${jaki}: ${nazwyPrzyjetych(przyjete, podloze)}${znaGlebiej(grunt) ? '' : ', także głębiej'}.${poza ? POZA_TABLICA[poza] : ''}${s > granica ? ` Wolno ${pl(granica)} mm, więc wpisz warstwy z badań podłoża.` : ''}`;
}

const zPrzyjetego = ({ rodzaj, parametry: { ciezar, ciezarPodWoda, fi, c, M0, M } }: GruntPrzyjety): WarstwaPodloza => ({
  rodzaj, nazwa: GRUNTY[rodzaj].nazwa, spoista: jestSpoisty(rodzaj), strop: 0, ciezar, ciezarPodWoda, fi, c, M0, M,
});

function wJednorodnym(dane: DaneStopy, kombinacje: readonly KombinacjaStopy[], q: number): OsiadanieStopy {
  const podstawa = podstawaOsiadania(dane.stopa);
  const kandydaci = odNajbardziejScisliwego({ cechy: CECHY_Z_TABLIC, opor: (parametry) => oporOsiowy(parametry, podstawa), potrzebny: dane.wspolczynniki.gammaRv * q });

  const osiadanie = (grunt: GruntPrzyjety): OsiadanieStopy => {
    const wynik = osiadanieStopy(dane, { podloze: zlozPodloze([zPrzyjetego(grunt)]), przyjete: [{ warstwa: 0, grunt }] }, kombinacje);

    if ('bezModulu' in wynik) throw new Error(`Grunt z tablic nie ma modułu: ${wynik.bezModulu}.`);

    return wynik;
  };

  const pierwszy = wymagane(kandydaci[0], 'grunt z tablic');
  const najlzejszy = Math.min(...kandydaci.map(({ parametry }) => parametry.ciezar));
  const przyModuleJeden = osiadanie({ ...pierwszy, parametry: { ...pierwszy.parametry, ciezar: najlzejszy, M0: 1, M: 1 } }).s;
  let najwieksze = osiadanie(pierwszy);

  for (const kandydat of kandydaci.slice(1)) {
    if (przyModuleJeden / kandydat.parametry.M0 <= najwieksze.s) break;
    const wynik = osiadanie(kandydat);

    if (wynik.s > najwieksze.s) najwieksze = wynik;
  }

  return najwieksze;
}

function zModulami(podloze: Podloze, podstawa: PodstawaOsiadania): Pick<OsiadanieStopy, 'podloze' | 'przyjete'> {
  const pierwsza = numerWarstwyPod(podloze, podstawa.D);

  const przyjete = podloze.warstwy.flatMap((podana, warstwa): PrzyjetaWarstwa[] => {
    if (warstwa < pierwsza || podana.M0 !== undefined) return [];
    const opor: OporGruntu = ({ fi, c }) => oporOsiowy({ fi, c, ciezar: podana.ciezar }, podstawa);
    const [grunt] = odNajbardziejScisliwego({ cechy: CECHY_Z_TABLIC.filter(pasujaca(podana)), opor, potrzebny: oporOsiowy(podana, podstawa) });

    return grunt === undefined ? [] : [{ warstwa, grunt }];
  });

  const moduly = new Map(przyjete.map(({ warstwa, grunt: { parametry: { M0, M } } }) => [warstwa, { M0, M }]));

  return { podloze: { ...podloze, warstwy: podloze.warstwy.map((podana, nr) => ({ ...podana, ...moduly.get(nr) })) }, przyjete };
}

export function osiadanieWPrzyjetym(dane: DaneStopy, kombinacje: readonly KombinacjaStopy[]): OsiadanieStopy | BrakOsiadania {
  if (dane.grunt.rodzaj === 'opor') return wJednorodnym(dane, kombinacje, dane.grunt.q);

  const wynik = osiadanieStopy(dane, zModulami(wymagane(podlozeStopy(dane), 'podłoże stopy'), podstawaOsiadania(dane.stopa)), kombinacje);

  if ('bezModulu' in wynik) return wynik;

  return { ...wynik, przyjete: wynik.przyjete.filter(({ warstwa }) => wynik.warstewki.some((w) => w.warstwa === warstwa)) };
}

const podanaWarstwa = ({ grunt }: Dane<DaneStopy>, warstwa: number, { warstwy }: Podloze) => {
  if (grunt.rodzaj === 'opor') return undefined;

  if (grunt.rodzaj === 'profil') return grunt.warstwy[warstwa];

  return grunt.slabsza && warstwa === warstwy.length - 1 ? grunt.slabsza : { ...grunt, ciezar: grunt.ciezarPod ?? grunt.ciezar };
};

const zTablicy = { norma: 'PN-B-03020:1981', punkt: Z_TABLIC.punkt } as const;

export function krokiPrzyjetego(dane: DaneStopy, { przyjete, podloze }: OsiadanieStopy): Krok[] {
  const { grunt, stopa, wspolczynniki: { gammaRv } } = dane;
  const podstawa = podstawaOsiadania(stopa);
  const zrodla = Liczba.dane(dane);
  const { glebokosc, stopnie: [rzut] } = zrodla.stopa;

  return przyjete.flatMap(({ warstwa, grunt: przyjety }): Krok[] => {
    const { parametry, rodzaj } = przyjety;
    const podana = wymagane(podloze.warstwy[warstwa], 'warstwa');
    const ciezar = grunt.rodzaj === 'opor' ? parametry.ciezar : podana.ciezar;
    const potrzebny = grunt.rodzaj === 'opor' ? gammaRv * grunt.q : oporOsiowy(podana, podstawa);
    const cecha = jestSpoisty(rodzaj) ? 'I_L' : 'I_D';
    const wpisana = podanaWarstwa(zrodla, warstwa, podloze);
    const zOporu = zrodla.grunt.rodzaj === 'opor' ? [zrodla.grunt.q, zrodla.wspolczynniki.gammaRv] : [];
    const stan = Liczba.zRachunku('Stan przyjętego gruntu', przyjety.stan, '', [...zOporu, ...(wpisana ? [wpisana.fi, wpisana.c, wpisana.ciezar] : []), glebokosc, ...(rzut ? [rzut.L, rzut.B] : [])]);
    const odczytany = (wartosc: number, jednostka: string): Liczba => Liczba.zNormy(wartosc, { ...zTablicy, jednostka }, stan);
    const [fi, c, gamma] = [odczytany(parametry.fi, '°'), odczytany(parametry.c, 'kPa'), wpisana?.ciezar ?? odczytany(ciezar, 'kN/m³')];

    const modul: Krok = {
      symbol: 'M_0', nazwa: 'Moduł pierwotny przyjętego gruntu', opis: 'Odczytany z wykresu. Kto zna warstwy z badań podłoża, wpisuje je i dostaje dokładniejszy wynik.', wynik: parametry.M0, jednostka: 'MPa',
      wzor: `M_0 = f(${cecha})`, ...podstaw`${wpisz(stan, 2)}`, punkt: Z_TABLIC.punktModulu,
    };

    return [
      {
        symbol: 'r_k', nazwa: `Opór przyjętego gruntu: ${nazwaPrzyjetego(przyjety)}`, wynik: oporOsiowy({ ...parametry, ciezar }, podstawa), jednostka: 'kPa', punkt: 'EC7, zał. D.4',
        opis: `Program przeszedł po gruntach z tablic PN-81. W każdym znalazł najsłabszy stan, który pod tą stopą, przy sile w środku, ma jeszcze opór ${pl(potrzebny)} kPa${grunt.rodzaj === 'opor' ? ', czyli podany razy współczynnik γ dla gruntu' : ''}. Z nich wziął ten, w którym stopa osiądzie najbardziej.`,
        wzor: String.raw`r_k = c \cdot N_c \cdot s_c + \gamma \cdot D \cdot N_q \cdot s_q + 0{,}5 \cdot \gamma \cdot B \cdot N_\gamma \cdot s_\gamma`,
        ...podstaw`\varphi = ${wpisz(fi)}°,\quad c = ${wpisz(c)},\quad \gamma = ${wpisz(gamma)}`,
      },
      modul,
      {
        symbol: 'M', nazwa: 'Moduł wtórny przyjętego gruntu', opis: 'Grunt, który był już ściśnięty, ugina się mniej.', wynik: parametry.M, jednostka: 'MPa', wzor: String.raw`M = \frac{M_0}{\beta}`,
        ...podstaw`\frac{${wpisz(Liczba.zKroku(modul))}}{${wpisz(Liczba.zNormy(parametry.beta, { norma: 'PN-B-03020:1981', punkt: Z_TABLIC.punktWtornego }), 2)}}`, punkt: Z_TABLIC.punktWtornego,
      },
    ];
  });
}
