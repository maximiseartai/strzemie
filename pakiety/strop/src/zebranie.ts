import {
  ciezarWarstwy, geometriaPrzekroju, osobneNaDachu, TABELA_ODDZIALYWAN, zbierzStrop, type IdOddzialywania, type Obciazenie, type Parametry, type Plyta, type Projekt,
} from '@strzemie/silnik';
import { bryla, ciezarStopy, slupNad } from './na-uklad.ts';
import { CIEZAR_BEZ_PLYTY } from './odpowiedz.ts';
import { ciezarSlupa, poleSlupa, silySztuki, skrajneStyku, type Sily, type SilySztuki } from './sily.ts';
import { mnoznikiObliczeniowe } from './slup.ts';
import { nazwaElementu, type Element, type Slup, type Stopa, type Teczka } from './schemat.ts';

type Policzone = Extract<Sily, { ok: true }>;

export type JednostkaObciazenia = 'kN/m²' | 'kN/m' | 'kN';

export interface Czynnik {
  wartosc: number;
  jednostka: 'm' | 'm²' | 'kN/m' | 'kN/m²' | 'kN/m³' | '';
}

export interface ZPozycji {
  element: string;
  nry: number[];
  podpora: string;
}

export interface WierszObciazenia {
  nazwa: string;
  dzialanie: IdOddzialywania;
  czynniki: Czynnik[];
  zPozycji: ZPozycji | null;
  zbieranie: { zReakcji: number; zPolowPrzesel: number } | null;
  charakterystyczne: number;
  gamma: number;
  obliczeniowe: number;
}

export type MiejsceObciazenia =
  | { rodzaj: 'calosc' } | { rodzaj: 'podstawaSlupa' } | { rodzaj: 'spodStopy' }
  | { rodzaj: 'odcinek'; od: number; do: number }
  | { rodzaj: 'punkty'; x: number[] };

export interface TabelaObciazen {
  miejsce: MiejsceObciazenia;
  jednostka: JednostkaObciazenia;
  wiersze: WierszObciazenia[];
  razem: { stale: number; zmienne: number; charakterystyczne: number; obliczeniowe: number };
  kombinacje: Record<'6.10a' | '6.10b', number> | null;
}

export interface ZebraneObciazenia {
  tabele: TabelaObciazen[];
  pozaTabela: string[];
}

type Surowy = Pick<WierszObciazenia, 'nazwa' | 'dzialanie' | 'charakterystyczne'> & Partial<Pick<WierszObciazenia, 'czynniki' | 'zPozycji' | 'zbieranie'>>;

const m = (wartosc: number): Czynnik => ({ wartosc, jednostka: 'm' });
const zMilimetrow = (mm: number): Czynnik => m(mm / 1000);
const m2 = (wartosc: number): Czynnik => ({ wartosc, jednostka: 'm²' });
const naM3 = (wartosc: number): Czynnik => ({ wartosc, jednostka: 'kN/m³' });
const naM2 = (wartosc: number): Czynnik => ({ wartosc, jednostka: 'kN/m²' });
const iloczyn = (czynniki: readonly Czynnik[]): number => czynniki.reduce((s, c) => s * c.wartosc, 1);
const zIloczynu = (nazwa: string, dzialanie: IdOddzialywania, czynniki: Czynnik[]): Surowy => ({ nazwa, dzialanie, czynniki, charakterystyczne: iloczyn(czynniki) });

const rowne = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));

function zlozTabele(miejsce: MiejsceObciazenia, jednostka: JednostkaObciazenia, surowe: readonly Surowy[], parametry: Parametry): TabelaObciazen {
  const gammy = mnoznikiObliczeniowe(parametry, surowe.map(({ dzialanie, charakterystyczne }) => ({ dzialanie, wartosc: charakterystyczne })));
  const wiersze = surowe.map((w, i): WierszObciazenia => ({
    ...w, czynniki: w.czynniki ?? [], zPozycji: w.zPozycji ?? null, zbieranie: w.zbieranie ?? null, gamma: gammy[i]!, obliczeniowe: gammy[i]! * w.charakterystyczne,
  }));
  const suma = (lista: readonly WierszObciazenia[], co: 'charakterystyczne' | 'obliczeniowe') => lista.reduce((s, w) => s + w[co], 0);
  const stale = suma(wiersze.filter((w) => w.dzialanie === 'G'), 'charakterystyczne');
  const charakterystyczne = suma(wiersze, 'charakterystyczne');
  return {
    miejsce, jednostka, wiersze, kombinacje: parametry.kombinacja === '6.10ab' ? obieKombinacje(surowe, parametry) : null,
    razem: { stale, zmienne: charakterystyczne - stale, charakterystyczne, obliczeniowe: suma(wiersze, 'obliczeniowe') },
  };
}

function obieKombinacje(wiersze: readonly Surowy[], { gammaGsup, gammaGinf, gammaQ, ksi }: Parametry): Record<'6.10a' | '6.10b', number> {
  const G = wiersze.filter((w) => w.dzialanie === 'G').reduce((s, w) => s + w.charakterystyczne, 0);
  const warianty = osobneNaDachu(wiersze.filter((w) => w.dzialanie !== 'G' && w.charakterystyczne > 0)).map((dzialajace) => dzialajace.map((w) => {
    const { grupa, psi } = TABELA_ODDZIALYWAN[w.dzialanie];

    return { grupa, Q: w.charakterystyczne, psi0: psi?.psi0 ?? 1 };
  }));

  const zWiodaca = (zmienne: (typeof warianty)[number], wiodaca: string | null) => zmienne.reduce((s, q) => s + gammaQ * (q.grupa === wiodaca ? 1 : q.psi0) * q.Q, 0);
  const zmienneA = Math.max(...warianty.map((zmienne) => zWiodaca(zmienne, null)));
  const zmienneB = Math.max(0, ...warianty.flatMap((zmienne) => zmienne.map((q) => zWiodaca(zmienne, q.grupa))));

  return { '6.10a': (G >= 0 ? gammaGsup : gammaGinf) * G + zmienneA, '6.10b': (G >= 0 ? ksi * gammaGsup : gammaGinf) * G + zmienneB };
}

const elementTeczki = (t: Teczka, id: string): Element => t.elementy.find((e) => e.id === id)!;

function zPolowPrzesel(podpory: readonly { id: string; x: number }[], L: number, id: string): number {
  const osie = podpory.map((p) => p.x).sort((a, b) => a - b);
  const { x } = podpory.find((p) => p.id === id)!;
  const i = osie.indexOf(x);
  const [lewa, prawa] = [i > 0 ? (x - osie[i - 1]!) / 2 : x, i < osie.length - 1 ? (osie[i + 1]! - x) / 2 : L - x];
  return lewa + prawa;
}

function zPozycjiWyzej(t: Teczka, sily: Policzone, { polaczenie: p, sila }: SilySztuki['dostaje'][number]): Surowy[] {
  const { stale, zmienne } = skrajneStyku(sila[t.ustawienia.skladanie]);
  const e = elementTeczki(t, p.z.element);
  const nr = p.z.nr ?? 0;
  const zrodlo: ZPozycji = { element: e.id, nry: [nr], podpora: p.z.podpora };
  const wspolne = { nazwa: nazwaElementu(e), zPozycji: zrodlo };
  const suma = e.rodzaj === 'plyta' || e.rodzaj === 'belka' ? sumaRownomierna(t, sily, e.id, nr) : null;
  const wiersz = (dzialanie: IdOddzialywania, R: number): Surowy => {
    const q = suma?.get(dzialanie);
    if (!q || (e.rodzaj !== 'plyta' && e.rodzaj !== 'belka')) return { ...wspolne, dzialanie, charakterystyczne: R };
    const { belka } = e.rodzaj === 'plyta' ? e.plyta : e.projekt;
    const zReakcji = R / q;
    return {
      ...wspolne, dzialanie, charakterystyczne: R, czynniki: [{ wartosc: q, jednostka: e.rodzaj === 'plyta' ? 'kN/m²' : 'kN/m' }, m(zReakcji)],
      zbieranie: { zReakcji, zPolowPrzesel: p.szerokosc ?? zPolowPrzesel(belka.podpory, belka.dlugosc, p.z.podpora) },
    };
  };
  return [wiersz('G', stale), ...zmienne.filter((z) => z.max > 0).map((z) => wiersz(z.dzialanie, z.max))];
}

function sumaRownomierna(t: Teczka, sily: Policzone, id: string, nr: number): ReadonlyMap<IdOddzialywania, number> | null {
  const z = zbierzObciazenia(t, sily, id, nr);
  if (!z || z.pozaTabela.length > 0 || z.tabele.length !== 1 || z.tabele[0]!.miejsce.rodzaj !== 'calosc') return null;
  const suma = new Map<IdOddzialywania, number>();
  for (const w of z.tabele[0]!.wiersze) suma.set(w.dzialanie, (suma.get(w.dzialanie) ?? 0) + w.charakterystyczne);
  return suma;
}

const pionowe = (o: Obciazenie): boolean => !('kat' in o && o.kat) && !('pochylenie' in o && o.pochylenie);

function zWarstw(o: Extract<Obciazenie, { rodzaj: 'liniowe' }>, belka: Projekt['belka'], naM2Plyty: boolean): Surowy[] {
  const calosc: Surowy = { nazwa: o.nazwa || 'Obciążenie', dzialanie: o.dzialanie, charakterystyczne: o.q1 };
  if (!o.zeStropu || o.zeStropu.strop.rozklad.rodzaj !== 'pasmo') return [calosc];
  const { strop, czesc } = o.zeStropu;
  const zebrane = zbierzStrop(strop, belka as Projekt['belka'], { x1: o.x1, x2: o.x2 });
  const szerokosc = naM2Plyty ? [] : [m(zebrane.szerokosc)];
  const wiersze = czesc === 'stale'
    ? strop.warstwy.map((w) => zIloczynu(w.nazwa, 'G', 'grubosc' in w ? [zMilimetrow(w.grubosc), naM3(w.ciezar), ...szerokosc] : [naM2(ciezarWarstwy(w)), ...szerokosc]))
    : [zIloczynu(calosc.nazwa, o.dzialanie, [naM2(zebrane.q), ...szerokosc])];
  return rowne(wiersze.reduce((s, w) => s + w.charakterystyczne, 0), o.q1) ? wiersze : [calosc];
}

function ciezarWlasny(d: Projekt | Plyta): Surowy[] {
  if (!d.ciezarWlasny) return [];
  const ciezar = naM3(d.materialy.ciezar);
  if ('rodzaj' in d) return [zIloczynu('Ciężar płyty', 'G', [zMilimetrow(d.grubosc), ciezar])];
  const p = d.przekroj;
  return [zIloczynu('Ciężar własny', 'G', p.ksztalt === 'prostokat' ? [zMilimetrow(p.b), zMilimetrow(p.h), ciezar] : [m2(geometriaPrzekroju(p).A * 1e-6), ciezar])];
}

function srodnikPodPlyta({ przekroj: p, materialy: { ciezar } }: Projekt): Surowy[] {
  return p.ksztalt === 'teowy' ? [zIloczynu('Ciężar własny bez płyty', 'G', [zMilimetrow(p.bw), zMilimetrow(p.h - p.hf), naM3(ciezar)])] : [];
}

function zBelkiAlboPlyty(t: Teczka, sily: Policzone, s: SilySztuki): ZebraneObciazenia {
  const d = s.dokument as Projekt | Plyta;
  const L = d.belka.dlugosc;
  const plyta = 'rodzaj' in d;
  const naDlugosci: JednostkaObciazenia = plyta ? 'kN/m²' : 'kN/m';
  const wSrodku = (x: number) => Math.min(Math.max(x, 0), L);
  const [rownomierne, odcinki, punkty]: [Surowy[], Map<string, Surowy[]>, { x: number; wiersze: Surowy[] }[]] = [[], new Map(), []];
  const pozaTabela: string[] = [];

  for (const q of s.dostaje) {
    const wiersze = zPozycjiWyzej(t, sily, q);
    if (q.polaczenie.do.x === undefined) rownomierne.push(...wiersze);
    else punkty.push({ x: q.polaczenie.do.x, wiersze });
  }
  rownomierne.push(...ciezarWlasny(d));
  for (const o of d.obciazenia) {
    if (o.id === CIEZAR_BEZ_PLYTY) rownomierne.push(...srodnikPodPlyta(d as Projekt));
    else if (o.rodzaj === 'liniowe' && o.q1 === o.q2 && pionowe(o)) {
      const [od, dokad] = [wSrodku(o.x1), wSrodku(o.x2)];
      const wiersze = zWarstw(o, d.belka as Projekt['belka'], plyta);
      if (rowne(od, 0) && rowne(dokad, L)) rownomierne.push(...wiersze);
      else odcinki.set(`${od}:${dokad}`, [...(odcinki.get(`${od}:${dokad}`) ?? []), ...wiersze]);
    } else if (o.rodzaj === 'sila' && pionowe(o)) punkty.push({ x: o.x, wiersze: [{ nazwa: o.nazwa || 'Siła', dzialanie: o.dzialanie, charakterystyczne: o.P }] });
    else pozaTabela.push(o.nazwa || 'Obciążenie bez nazwy');
  }

  const { parametry } = d;
  return {
    pozaTabela,
    tabele: [
      ...(rownomierne.length > 0 ? [zlozTabele({ rodzaj: 'calosc' }, naDlugosci, rownomierne, parametry)] : []),
      ...[...odcinki].map(([klucz, wiersze]) => {
        const [od, dokad] = klucz.split(':').map(Number) as [number, number];
        return zlozTabele({ rodzaj: 'odcinek', od, do: dokad }, naDlugosci, wiersze, parametry);
      }),
      ...jednakoweSily(punkty).map(({ x, wiersze }) => zlozTabele({ rodzaj: 'punkty', x }, plyta ? 'kN/m' : 'kN', wiersze, parametry)),
    ],
  };
}

function jednakoweSily(punkty: readonly { x: number; wiersze: Surowy[] }[]): { x: number[]; wiersze: Surowy[] }[] {
  const wMiejscu = Map.groupBy([...punkty].sort((a, b) => a.x - b.x), (p) => p.x);
  const wynik: { x: number[]; wiersze: Surowy[] }[] = [];
  for (const [x, lista] of wMiejscu) {
    const wiersze = lista.flatMap((p) => p.wiersze);
    const takie = wynik.find((w) => w.wiersze.length === wiersze.length
      && w.wiersze.every((a, i) => a.nazwa === wiersze[i]!.nazwa && a.dzialanie === wiersze[i]!.dzialanie && a.zPozycji?.podpora === wiersze[i]!.zPozycji?.podpora && rowne(a.charakterystyczne, wiersze[i]!.charakterystyczne)));
    if (!takie) wynik.push({ x: [x], wiersze });
    else {
      takie.x.push(x);
      takie.wiersze = takie.wiersze.map((a, i) => (a.zPozycji ? { ...a, zPozycji: { ...a.zPozycji, nry: [...a.zPozycji.nry, ...wiersze[i]!.zPozycji!.nry] } } : a));
    }
  }
  return wynik;
}

function zeSlupa(t: Teczka, sily: Policzone, s: SilySztuki): ZebraneObciazenia {
  const slup = s.dokument as Slup;
  const p = slup.przekroj;
  const ciezar = zIloczynu('Ciężar słupa', 'G', [...(p.ksztalt === 'kolo' ? [m2(poleSlupa(slup) * 1e-6)] : [zMilimetrow(p.b), zMilimetrow(p.h)]), m(slup.wysokosc), naM3(slup.ciezar)]);
  const wiersze: Surowy[] = [
    ...s.dostaje.flatMap((q) => zPozycjiWyzej(t, sily, q)),
    ...slup.obciazenia.filter((o) => o.N !== 0).map((o): Surowy => ({ nazwa: o.nazwa || 'Z góry', dzialanie: o.dzialanie, charakterystyczne: o.N })),
    { ...ciezar, charakterystyczne: ciezarSlupa(slup) },
  ];
  return { tabele: [zlozTabele({ rodzaj: 'podstawaSlupa' }, 'kN', wiersze, slup.parametry)], pozaTabela: [] };
}

function zeStopy(t: Teczka, sily: Policzone, s: SilySztuki): ZebraneObciazenia {
  const stopa = s.dokument as Stopa;
  const slup = slupNad(t, s);
  const { stopa: { stopnie, glebokosc, zasypka, naziom = 0, slup: trzon } } = bryla(stopa, slup);
  const w = ciezarStopy(stopa, slup);
  const obokSlupa = stopa.B * stopa.L - (trzon.ksztalt === 'kolo' ? (Math.PI * trzon.srednica ** 2) / 4 : trzon.L * trzon.B) * 1e-6;
  const jedenStopien = stopnie.length === 1;
  const zCzynnikami = (nazwa: string, wartosc: number, czynniki: Czynnik[]): Surowy => ({ nazwa, dzialanie: 'G', charakterystyczne: wartosc, ...(rowne(iloczyn(czynniki), wartosc) && { czynniki }) });
  const wiersze: Surowy[] = [
    ...s.dostaje.flatMap((q) => zPozycjiWyzej(t, sily, q)),
    zCzynnikami('Ciężar stopy', w.beton, jedenStopien ? [m(stopa.B), m(stopa.L), m(stopa.wysokosc), naM3(stopa.ciezar)] : []),
    ...(w.zasypka > 0 ? [zCzynnikami('Grunt nad stopą', w.zasypka, jedenStopien ? [m2(obokSlupa), m(glebokosc - stopa.wysokosc), naM3(zasypka)] : [])] : []),
    ...(w.naziom > 0 ? [zCzynnikami('Posadzka i jej obciążenie', w.naziom, [m2(obokSlupa), naM2(naziom)])] : []),
  ];
  return { tabele: [zlozTabele({ rodzaj: 'spodStopy' }, 'kN', wiersze, stopa.parametry)], pozaTabela: [] };
}

export function zbierzObciazenia(t: Teczka, sily: Sily, id: string, nr = 0): ZebraneObciazenia | null {
  const s = silySztuki(sily, id, nr);
  if (!s || !sily.ok) return null;
  switch (s.sztuka.element.rodzaj) {
    case 'plyta':
    case 'belka': return zBelkiAlboPlyty(t, sily, s);
    case 'slup': return zeSlupa(t, sily, s);
    case 'stopa': return zeStopy(t, sily, s);
    default: return s.sztuka.element satisfies never;
  }
}

export interface PozycjaStropu {
  nr: number;
  element: Element;
}

export function pozycjeStropu(t: Teczka, sily: Sily): PozycjaStropu[] {
  if (!sily.ok) return [];
  const kolejnosc = [...new Set([...sily.sztuki.values()].map((s) => s.sztuka.element.id))];
  return kolejnosc.map((id, i) => ({ nr: i + 1, element: elementTeczki(t, id) }));
}
