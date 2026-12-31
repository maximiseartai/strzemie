import { PROFILE, wskaznikPlastyczny, type KlasaBetonu } from '@strzemie/silnik';
import { zapis, zapisKrotko } from '@strzemie/silnik/zapis';
import { nosnosciZelbetu, nosnoscRamy, stalaNosnosc, type NosnoscPreta, type NosnoscRamy, type WynikNosnosciRamy } from '@strzemie/metody';
import { ciagPreta, ramaWKombinacjach, skladKombinacji, type Pret, type PrzekrojUkladu, type Uklad } from '@strzemie/uklady';
import { odmiana } from '../dane/opisy.ts';
import { zJednostka } from '../format.ts';
import { belkaZPreta } from '@strzemie/edycja/rygiel';
import { materialPreta } from '@strzemie/edycja/material';
import { dlugosc, dlugoscCiagu, nazwaPreta, pret, rola, typyPretow } from '@strzemie/edycja/uklad';
import type { KsztaltPreta, PrzegubNaRysunku } from './RuchRamy.tsx';
import { opisKombinacji } from '@strzemie/edycja/schematy';
import type { GatunekProfili } from './stan.ts';
import { punktNormy, razySlownie } from '@strzemie/edycja/wyboczenie';
import type { Obliczona } from './wynik.ts';

export type SkadMoment = 'wpisany' | 'profil' | 'zbrojenie' | 'zalozenie' | 'nieznany';

export interface MomentPrzekroju {
  przekroj: string;
  nazwa: string;
  M: number;
  skad: SkadMoment;
}

const NIEZNANY_KNM = 100;

const STOPIEN_ZBROJENIA = 0.01;

const ODLEGLOSC_PRETOW_MM = 50;

const FYD = 500 / 1.15;

const GAMMA_C = 1.4;

const N_MM_NA_KNM = 1e6;

const CM3_MPA_NA_KNM = 1000;

function momentZalozony(b: number, h: number, klasa: KlasaBetonu): number {
  const fcd = Number(/\d+/.exec(klasa)![0]) / GAMMA_C;
  const d = h - ODLEGLOSC_PRETOW_MM;
  const omega = (STOPIEN_ZBROJENIA * FYD) / fcd;

  return (omega * (1 - omega / 2) * b * d ** 2 * fcd) / N_MM_NA_KNM;
}

interface Wpisane {
  momenty: Readonly<Record<string, number>>;
  gatunek: GatunekProfili;
}

const zProfilu = (s: PrzekrojUkladu): number | null => {
  const profil = s.rodzaj === 'wlasny' && s.nazwa ? PROFILE.get(s.nazwa) : undefined;

  return profil ? wskaznikPlastyczny(profil) : null;
};

const maZbrojenie = (u: Uklad, p: Pret): boolean => u.elementy?.some((e) => e.rodzaj === 'belka' && e.prety.includes(p.id)) ?? false;

function zeZbrojenia(u: Uklad, p: Pret): NosnoscPreta {
  const ciag = ciagPreta(u, p.id);
  const wezly = ciag.map((id, i) => ({ id, x: dlugoscCiagu(u, ciag.slice(0, i)), y: 0, z: 0 }));
  const naBelce: Uklad = { ...u, wezly, prety: ciag.map((id) => ({ ...pret(u, id), od: id })) };

  return nosnosciZelbetu(belkaZPreta(u, p.id), naBelce)[ciag.indexOf(p.id)]!;
}

function momentTypu(u: Uklad, s: PrzekrojUkladu, { momenty, gatunek }: Wpisane): Pick<MomentPrzekroju, 'M' | 'skad'> {
  const prety = u.prety.filter((p) => p.przekroj === s.id);
  const wpisany = momenty[s.id];

  if (wpisany !== undefined) return { M: wpisany, skad: 'wpisany' };
  const wpl = zProfilu(s);

  if (wpl !== null) return { M: (wpl * Number(gatunek)) / CM3_MPA_NA_KNM, skad: 'profil' };

  if (prety.every((p) => maZbrojenie(u, p))) return { M: Math.min(...prety.map((p) => zeZbrojenia(u, p).w(dlugosc(u, p) / 2).dol)), skad: 'zbrojenie' };
  const material = materialPreta(u, prety[0]!);

  if (s.rodzaj === 'ksztalt' && s.ksztalt.ksztalt === 'prostokat' && material?.rodzaj === 'beton') return { M: momentZalozony(s.ksztalt.b, s.ksztalt.h, material.beton), skad: 'zalozenie' };

  return { M: NIEZNANY_KNM, skad: 'nieznany' };
}

export const momentyPrzekrojow = (u: Uklad, wpisane: Wpisane, nazwa: (s: PrzekrojUkladu) => string): MomentPrzekroju[] => typyPretow(u).map((s) => ({ przekroj: s.id, nazwa: nazwa(s), ...momentTypu(u, s, wpisane) }));

const nosnosciPretow = (u: Uklad, momenty: readonly MomentPrzekroju[]): NosnoscPreta[] => u.prety.map((p) => {
  const { M, skad } = momenty.find((m) => m.przekroj === p.przekroj)!;

  return skad === 'zbrojenie' ? zeZbrojenia(u, p) : stalaNosnosc(M);
});

export interface NosnoscNaEkranie {
  wynik: WynikNosnosciRamy;
  kombinacja: string | null;
}

export function policzNosnosc(u: Uklad, w: Obliczona, momenty: readonly MomentPrzekroju[]): NosnoscNaEkranie {
  const r = u.obwiednia ? ramaWKombinacjach(u) : null;
  const wynik = nosnoscRamy(r?.ok ? r : w.policzony, nosnosciPretow(u, momenty));
  const kombinacja = wynik.ok ? wynik.wynik.kombinacja : null;

  return { wynik, kombinacja: r?.ok && kombinacja ? opisKombinacji(u, skladKombinacji(r, kombinacja)) : null };
}

const BLISKO_KONCA_M = 0.02;

const NA_PROCENTY = 100;

export const zdanieNosnosci = ({ mnoznik }: Pick<NosnoscRamy, 'mnoznik'>): string => (mnoznik > 1
  ? `Rama zawali się, gdy wszystkie obciążenia wzrosną ${razySlownie(mnoznik)}` : `Rama zawali się już przy ${zapis(mnoznik * NA_PROCENTY, 0)}% tych obciążeń`);

const spis = (nazwy: readonly string[]): string => (nazwy.length < 2 ? nazwy.join('') : `${nazwy.slice(0, -1).join(', ')} i ${nazwy.at(-1)!}`);

const zMalej = (tekst: string): string => `${tekst.charAt(0).toLowerCase()}${tekst.slice(1)}`;

export function zdanieMechanizmu(u: Uklad, { nazwa: { rodzaj, prety }, mechanizm: { przeguby } }: Pick<NosnoscRamy, 'nazwa' | 'mechanizm'>): string {
  const wPrzesle = przeguby.filter(({ pret: nr, x }) => x > BLISKO_KONCA_M && x < dlugosc(u, u.prety[nr]!) - BLISKO_KONCA_M);
  const lamane = spis([...new Set(wPrzesle.map(({ pret: nr }) => zMalej(nazwaPreta(u, u.prety[nr]!))))]);
  const ile = `${odmiana(przeguby.length, 'Powstaje', 'Powstają', 'Powstaje')} ${przeguby.length} ${odmiana(przeguby.length, 'przegub', 'przeguby', 'przegubów')}`;

  switch (rodzaj) {
    case 'belkowy': return `Mechanizm belkowy: łamie się ${spis(prety.map((id) => zMalej(nazwaPreta(u, pret(u, id)))))}, a węzły stoją w miejscu. ${ile}.`;
    case 'przechylowy': return `Mechanizm przechyłowy: rama kładzie się na bok, a pręty zostają proste. ${ile}.`;
    case 'zlozony': return `Mechanizm złożony: rama kładzie się na bok i jednocześnie łamie się ${lamane}. ${ile}.`;
    case 'wezlowy': return `Mechanizm węzłowy: obraca się sam węzeł. ${ile}.`;
    default: return rodzaj satisfies never;
  }
}

const ZRODLO = {
  wpisany: 'wpisany', profil: 'W pl razy granica plastyczności', zbrojenie: 'ze zbrojenia, które ma rygiel', zalozenie: 'przyjęty: po 1% zbrojenia z obu stron', nieznany: 'przyjęty na próbę, wpisz właściwy',
} as const satisfies Record<SkadMoment, string>;

export const skadMoment = ({ skad }: Pick<MomentPrzekroju, 'skad'>): string => ZRODLO[skad];

export interface WierszPrzegubu {
  klucz: string;
  gdzie: string;
  M: number;
}

export function wierszePrzegubow(u: Uklad, { mechanizm: { przeguby, zalamania }, zadanie: { nosnosci } }: Pick<NosnoscRamy, 'mechanizm' | 'zadanie'>): WierszPrzegubu[] {
  return przeguby.map(({ pret: nr, x }, i) => {
    const p = u.prety[nr]!;
    const L = dlugosc(u, p);
    const wezel = x < BLISKO_KONCA_M ? p.od : x > L - BLISKO_KONCA_M ? p.do : null;
    const nazwa = nazwaPreta(u, p);
    const { dol, gora } = nosnosci[nr]!.w(x);

    return { klucz: `${p.id} ${zapisKrotko(x, 3)}`, gdzie: wezel === null ? `${nazwa}, ${zJednostka(x, 'polozenie')} od węzła ${p.od}` : `Węzeł ${wezel}, ${zMalej(nazwa)}`, M: zalamania[i]! > 0 ? dol : gora };
  });
}

export function ksztaltMechanizmu(u: Uklad, { mechanizm: { kawalki } }: Pick<NosnoscRamy, 'mechanizm'>): KsztaltPreta[] {
  const najdalej = Math.max(...kawalki.flatMap((k) => [Math.hypot(...k.uOd), Math.hypot(...k.uDo)]), 1e-12);

  return u.prety.map((p, nr) => {
    const L = dlugosc(u, p);
    const punkty = kawalki.filter((k) => k.pret === nr).flatMap((k) => [{ t: k.od / L, u: k.uOd }, { t: k.do / L, u: k.uDo }]);

    return punkty.length === 0 ? { t: [0, 1], d: [0, 0, 0, 0, 0, 0] } : { t: punkty.map((q) => q.t), d: punkty.flatMap((q) => [q.u[0] / najdalej, -q.u[1] / najdalej, 0]) };
  });
}

export const przegubyNaRysunku = (u: Uklad, { mechanizm: { przeguby } }: Pick<NosnoscRamy, 'mechanizm'>): PrzegubNaRysunku[] => przeguby.map(({ pret: nr, x }) => ({ nr, t: x / dlugosc(u, u.prety[nr]!) }));

const NAJMNIEJ_PLASTYCZNIE = { mnoznik: 15, norma: 'EC3-1-1:2006', punkt: '5.2.1(3)' } as const;

const OBROT_W_ZELBECIE = { norma: 'EC2-1-1:2008', punkt: '5.6.2 i 5.6.3' } as const;

export function zalozeniaNosnosci(u: Uklad, krytyczny: number | null): string[] {
  const beton = u.prety.some((p) => materialPreta(u, p)?.rodzaj === 'beton');

  return [
    `Siła podłużna i poprzeczna nie zmniejszają tu nośności przekroju, a pręty się nie wyboczają.${krytyczny !== null && krytyczny < NAJMNIEJ_PLASTYCZNIE.mnoznik ? ` Mnożnik krytyczny tej ramy to ${zapisKrotko(krytyczny, 1)}, a taki rachunek wymaga co najmniej ${NAJMNIEJ_PLASTYCZNIE.mnoznik} (${punktNormy(NAJMNIEJ_PLASTYCZNIE)}).` : ''}`,
    beton ? `Przekrój musi się obrócić, zanim pęknie. W żelbecie sprawdza się to osobno (${punktNormy(OBROT_W_ZELBECIE)}).` : 'Przekrój musi się obrócić, zanim straci nośność, więc profil powinien być klasy 1.',
    ...(u.obwiednia ? ['Rama jest tu prosta, bez odchyłki od pionu.'] : ['Obciążenia są takie, jak je położono, bez współczynników z normy.']),
    ...(u.prety.some((p) => rola(u, p) === 'pret') ? ['Pręty kratownicy przenoszą tylko siłę podłużną, więc nie ma w nich przegubów.'] : []),
  ];
}
