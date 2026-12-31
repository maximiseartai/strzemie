import { ID_CIEZARU_WLASNEGO, MATERIALY_WARSTW, OPIS_UZYTKOWANIA, type Strop, type Warstwa } from '@strzemie/silnik';
import { dobierzProfil, przekrojDwuteowy, SERIE_BELEK, type Dobor } from '@strzemie/stal';
import {
  bezCiezaruBelki, elementyStalowe, OGRANICZENIA, opisPretaStalowego, policzBelkeStalowa, policzBelkeStropowa, STAL, taSamaRama, type BelkaStalowaUkladu, type ElementBelkaStalowa, type KtoTrzymaPasUkladu, type OpisPretaStalowego, type PretStalowyUkladu, type Uklad, type WiezyWezla, type WynikBelkiStalowej, type WynikBelkiStropowej,
} from '@strzemie/uklady';
import { przekrojProfilu } from './profil-stalowy.ts';
import { ustawProfil } from './uklad.ts';
import { stropyWUkladzie, ulozStrop } from './warstwy-rygla.ts';

export const ID_BELKI_STALOWEJ = 'belka';

const PRET = 'AB';

const [NIE, TAK] = ['wolny', 'zablokowany'] as const;

const PRZEGUB: WiezyWezla = { x: TAK, y: TAK, z: TAK, wokolX: NIE, wokolY: NIE, wokolZ: NIE };

const PRZESUWNA: WiezyWezla = { ...PRZEGUB, x: NIE };

const warstwa = (nazwa: (typeof MATERIALY_WARSTW)[number]['nazwa'], grubosc: number): Warstwa => ({ ...MATERIALY_WARSTW.find((m) => m.nazwa === nazwa)!, grubosc });

const STROP_NA_START: Strop = {
  id: 'strop', nazwa: 'Strop', warstwy: [warstwa('Jastrych', 50), warstwa('Żelbet', 120)], uzytkowanie: 'B', q: OPIS_UZYTKOWANIA.B.q, scianki: 0, rozklad: { rodzaj: 'pasmo', szerokosc: 2.5 },
};

export function belkaStalowaNaStart(): Uklad {
  const przekroj = przekrojProfilu('IPE 300');

  const goly: Uklad = {
    rodzaj: 'uklad', wersja: 2, nazwa: 'Belka stalowa', ruchy: [...OGRANICZENIA.plaski], materialy: [STAL], przekroje: [przekroj],
    wezly: [{ id: 'A', x: 0, y: 0, z: 0, podpora: { wiezy: PRZEGUB } }, { id: 'B', x: 6, y: 0, z: 0, podpora: { wiezy: PRZESUWNA } }],
    prety: [{ id: PRET, od: 'A', do: 'B', przekroj: przekroj.id, material: STAL.id }],
    przypadki: [{ id: ID_CIEZARU_WLASNEGO, nazwa: 'Ciężar własny', dzialanie: 'G', ciezarWlasny: true }], obciazenia: [], obwiednia: {},
    elementy: [{ id: ID_BELKI_STALOWEJ, rodzaj: 'belkaStalowa', prety: [PRET], gatunek: 'S235', gornyPas: { trzyma: 'nikt' } }],
  };

  return ulozStrop(goly, STROP_NA_START, [[PRET]]);
}

export const jestBelkaStalowa = (e: NonNullable<Uklad['elementy']>[number]): e is ElementBelkaStalowa => e.rodzaj === 'belkaStalowa';

export const elementStalowy = (u: Uklad): ElementBelkaStalowa => u.elementy!.find(jestBelkaStalowa)!;

export function zmienElementStalowy(u: Uklad, zmiana: Partial<Omit<ElementBelkaStalowa, 'id' | 'rodzaj' | 'prety'>>): Uklad {
  return { ...u, elementy: u.elementy!.map((e) => (jestBelkaStalowa(e) ? { ...e, ...zmiana } : e)) };
}

export const rozpietoscBelki = ({ wezly }: Uklad): number => Math.max(...wezly.map((w) => w.x)) - Math.min(...wezly.map((w) => w.x));

export function ustawRozpietoscBelki(u: Uklad, L: number): Uklad {
  const [poczatek, ile] = [Math.min(...u.wezly.map((w) => w.x)), L / rozpietoscBelki(u)];

  return {
    ...u, wezly: u.wezly.map((w) => ({ ...w, x: poczatek + (w.x - poczatek) * ile })),
    obciazenia: u.obciazenia.map((o) => (o.rodzaj === 'liniowe' ? { ...o, x1: o.x1 * ile, x2: o.x2 * ile } : o)),
  };
}

export const profilBelki = (u: Uklad): string => u.przekroje.flatMap((p) => (p.rodzaj === 'wlasny' && p.nazwa !== undefined && przekrojDwuteowy(p.nazwa) ? [p.nazwa] : []))[0]!;

export const ustawProfilBelki = (u: Uklad, nazwa: string): Uklad => ustawProfil(u, new Set(elementStalowy(u).prety), nazwa);

export const stropBelki = (u: Uklad): Strop | null => stropyWUkladzie(u)[0] ?? null;

export const rozstawBelek = (strop: Strop): number => strop.rozklad.szerokosc;

export const ustawRozstawBelek = (u: Uklad, strop: Strop, szerokosc: number): Uklad => ulozStrop(u, { ...strop, rozklad: { ...strop.rozklad, szerokosc } });

const SRODEK = 0.5;

export function ustawKtoTrzyma(u: Uklad, trzyma: KtoTrzymaPasUkladu['trzyma']): Uklad {
  switch (trzyma) {
    case 'nikt':
    case 'plyta': return zmienElementStalowy(u, { gornyPas: { trzyma } });
    case 'belki': return zmienElementStalowy(u, { gornyPas: { trzyma, czescDlugosci: [SRODEK] } });
    default: return trzyma satisfies never;
  }
}

export const KROK_STEZENIA_M = { zwykly: 0.05, drobny: 0.01 } as const;

export function czescDlugosciZMetrow(xM: number, rozpietoscM: number, krok: number = KROK_STEZENIA_M.zwykly): number {
  const wMetrach = Math.min(Math.max(Math.round(xM / krok) * krok, krok), rozpietoscM - krok);

  return wMetrach / rozpietoscM;
}

function miejsca(u: Uklad): readonly number[] {
  const { gornyPas } = elementStalowy(u);

  return gornyPas.trzyma === 'belki' ? gornyPas.czescDlugosci.toSorted((a, b) => a - b) : [];
}

const zMiejscami = (u: Uklad, czescDlugosci: number[]): Uklad => zmienElementStalowy(u, { gornyPas: czescDlugosci.length > 0 ? { trzyma: 'belki', czescDlugosci } : { trzyma: 'nikt' } });

const MIEDZY_STEZENIAMI_M = 0.2;

const RESZTA_M = 1e-9;

export interface ZakresStezenia {
  od: number;
  do: number;
}

export function zakresStezenia(u: Uklad, nr: number): ZakresStezenia {
  const [wszystkie, L] = [miejsca(u), rozpietoscBelki(u)];
  const [przed, za] = [wszystkie[nr - 1], wszystkie[nr + 1]];

  return { od: przed === undefined ? KROK_STEZENIA_M.zwykly : przed * L + MIEDZY_STEZENIAMI_M, do: za === undefined ? L - KROK_STEZENIA_M.zwykly : za * L - MIEDZY_STEZENIAMI_M };
}

export const gdzieStezenieM = (u: Uklad, nr: number): number => miejsca(u)[nr]! * rozpietoscBelki(u);

export function przesunStezenie(u: Uklad, nr: number, czesc: number): Uklad {
  const L = rozpietoscBelki(u);
  const { od, do: najdalej } = zakresStezenia(u, nr);
  const t = Math.min(Math.max(czesc * L, od), Math.max(najdalej, od)) / L;

  return zMiejscami(u, miejsca(u).map((stare, i) => (i === nr ? t : stare)));
}

export const usunStezenie = (u: Uklad, nr: number): Uklad => zMiejscami(u, miejsca(u).filter((_, i) => i !== nr));

export const NAJWIECEJ_STEZEN = 7;

export function ustawStezeniaWMetrach(u: Uklad, gdzieM: readonly number[]): Uklad | null {
  const [L, odLewej] = [rozpietoscBelki(u), gdzieM.toSorted((a, b) => a - b)];
  const mieszczaSie = odLewej.every((x, i) => x >= KROK_STEZENIA_M.zwykly && x <= L - KROK_STEZENIA_M.zwykly && (i === 0 || x - odLewej[i - 1]! >= MIEDZY_STEZENIAMI_M - RESZTA_M));

  return mieszczaSie && odLewej.length <= NAJWIECEJ_STEZEN ? zMiejscami(u, odLewej.map((x) => x / L)) : null;
}

export const rownoRozstawione = (ile: number): number[] => Array.from({ length: Math.min(ile, NAJWIECEJ_STEZEN) }, (_, i) => (i + 1) / (Math.min(ile, NAJWIECEJ_STEZEN) + 1));

export const rozstawStezeniaRowno = (u: Uklad, ile: number): Uklad => zMiejscami(u, rownoRozstawione(ile));

function razNaDokument<T>(policz: (u: Uklad, id: string) => T): (u: Uklad, id: string) => T {
  const policzone = new WeakMap<Uklad, Map<string, T>>();

  return (u, id) => {
    const wDokumencie = policzone.get(u) ?? new Map<string, T>();
    const wynik = wDokumencie.get(id) ?? policz(u, id);
    policzone.set(u, wDokumencie.set(id, wynik));

    return wynik;
  };
}

const stropowa = razNaDokument(policzBelkeStropowa);

export const wynikBelkiStalowej = (u: Uklad, id = elementStalowy(u).id): WynikBelkiStropowej => stropowa(u, id);

const elementyDokumentu = new WeakMap<Uklad, readonly ElementBelkaStalowa[]>();

export function stalowe(u: Uklad): readonly ElementBelkaStalowa[] {
  const jest = elementyDokumentu.get(u) ?? elementyStalowe(u);
  elementyDokumentu.set(u, jest);

  return jest;
}

export type PoliczonaStal = BelkaStalowaUkladu | PretStalowyUkladu;

export interface SkrotStali extends Pick<PoliczonaStal, 'sprawdzenia' | 'pominiete'>, Pick<OpisPretaStalowego, 'gatunek' | 'dlugoscM'> {
  readonly profil: string;
}

export function skrotStali(w: PoliczonaStal): SkrotStali {
  const { przekroj, gatunek, dlugoscM } = opisPretaStalowego(w);

  return { profil: przekroj.nazwa, gatunek, dlugoscM, sprawdzenia: w.sprawdzenia, pominiete: w.pominiete };
}

export type SkrotPreta = readonly [id: string, skrot: SkrotStali | null];

interface PretWPamieci {
  readonly pytanie: string;
  readonly wynik: WynikBelkiStalowej | null;
  readonly skrot: SkrotStali | null;
}

interface PoliczoneWRamie {
  readonly u: Uklad;
  readonly prety: Map<string, PretWPamieci>;
}

const PAMIETANE_RAMY = 3;

let ramy: readonly PoliczoneWRamie[] = [];

function policzoneWRamie(u: Uklad): PoliczoneWRamie['prety'] {
  const jest = ramy.find((r) => taSamaRama(r.u, u)) ?? { u, prety: new Map() };
  ramy = [jest, ...ramy.filter((r) => r !== jest)].slice(0, PAMIETANE_RAMY);

  return jest.prety;
}

const pytanieOPret = (u: Uklad, id: string): string => JSON.stringify([stalowe(u).find((e) => e.id === id), (u.elementy ?? []).some((e) => e.id === id)]);

function wPamieci(u: Uklad, id: string): PretWPamieci | null {
  const jest = policzoneWRamie(u).get(id);

  return jest?.pytanie === pytanieOPret(u, id) ? jest : null;
}

export const policzonyPretStalowy = (u: Uklad, id: string): WynikBelkiStalowej | null => wPamieci(u, id)?.wynik ?? null;

export function wynikPretaStalowego(u: Uklad, id: string): WynikBelkiStalowej {
  const wynik = policzonyPretStalowy(u, id) ?? policzBelkeStalowa(u, id);
  policzoneWRamie(u).set(id, { pytanie: pytanieOPret(u, id), wynik, skrot: wynik.ok ? skrotStali(wynik) : null });

  return wynik;
}

export function skrotPretaStalowego(u: Uklad, id: string): SkrotStali | null {
  const jest = wPamieci(u, id);

  if (jest) return jest.skrot;
  const wynik = wynikPretaStalowego(u, id);

  return wynik.ok ? skrotStali(wynik) : null;
}

export function zapamietajSkroty(u: Uklad, skroty: readonly SkrotPreta[]): void {
  const prety = policzoneWRamie(u);

  for (const [id, skrot] of skroty) if (!wPamieci(u, id)) prety.set(id, { pytanie: pytanieOPret(u, id), wynik: null, skrot });
}

export const niepoliczoneStalowe = (u: Uklad): readonly string[] => stalowe(u).flatMap((e) => (wPamieci(u, e.id) ? [] : [e.id]));

export const elementStaliPreta = (u: Uklad, pret: string): ElementBelkaStalowa | null => stalowe(u).find((e) => e.prety.includes(pret)) ?? null;

export interface StalDokumentu {
  readonly u: Uklad;
  readonly e: ElementBelkaStalowa;
}

const zElementem = new WeakMap<Uklad, Map<string, StalDokumentu>>();

export function zeStala(u: Uklad, e: ElementBelkaStalowa): StalDokumentu {
  if (u.elementy?.includes(e)) return { u, e };
  const wDokumencie = zElementem.get(u) ?? new Map<string, StalDokumentu>();
  const zNim = wDokumencie.get(e.id) ?? { u: { ...u, elementy: [...(u.elementy ?? []), e] }, e };
  zElementem.set(u, wDokumencie.set(e.id, zNim));

  return zNim;
}

export type ZmianaStali = Partial<Pick<ElementBelkaStalowa, 'gatunek' | 'gornyPas' | 'obciazenieNa' | 'metoda' | 'ugiecieGraniczne' | 'oparcie' | 'zebra'>>;

export function ustawStalPreta(u: Uklad, prety: readonly string[], zmiana: ZmianaStali): Uklad {
  const zmieniane = stalowe(u).filter((e) => e.prety.some((id) => prety.includes(id)));
  const ich = new Set(zmieniane.map((e) => e.id));
  const reszta = (u.elementy ?? []).filter((e) => !ich.has(e.id));

  return { ...u, elementy: [...reszta, ...zmieniane.map((e) => ({ ...e, ...zmiana }))] };
}

const dobrane = new WeakMap<BelkaStalowaUkladu, Dobor>();

export function najlzejszyProfil(b: BelkaStalowaUkladu): Dobor {
  const jest = dobrane.get(b);

  if (jest) return jest;
  const { rozpietoscM, gatunek, ktoTrzyma, obciazenieNa, metoda, ugiecieGraniczne, oparcie } = b.belka;
  const nowy = dobierzProfil({ rozpietoscM, gatunek, ktoTrzyma, obciazenieNa, metoda, ugiecieGraniczne, ...(oparcie && { oparcie }), skladniki: bezCiezaruBelki(b.obciazenie), parametry: b.parametry }, SERIE_BELEK);
  dobrane.set(b, nowy);

  return nowy;
}
