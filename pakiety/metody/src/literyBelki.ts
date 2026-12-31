import { sztywnosc, trzyma } from '@strzemie/silnik';
import type { ObciazenieUkladu, Policzony, PretModelu, Rachunek } from '@strzemie/uklady';
import { rownanieClebscha, zRownania, type Calkowania, type NiewiadomaClebscha, type WarunekClebscha } from './clebsch.ts';
import { iloczyn, iloraz, JEDEN, jestZerem, liczbaZUlamka, mniejszy, potega, przeciwny, roznica, rowny, rozwiazDokladnie, suma, ulamek, ulamekZLiczby, ZERO, type Ulamek } from './ulamek.ts';

export type LiteraObciazenia = 'q' | 'P' | 'M' | 'obrot' | 'osiadanie' | 'krzywizna';

export type NaLiterach = Readonly<Partial<Record<LiteraObciazenia, Ulamek>>>;

export interface CzlonNaLiterach {
  a: Ulamek;
  stopien: number;
  litera: LiteraObciazenia;
  wartosc: Ulamek;
}

export interface NiewiadomaNaLiterach extends Pick<NiewiadomaClebscha, 'symbol' | 'co'> {
  a: Ulamek;
  wartosc: NaLiterach;
}

export interface WarunekNaLiterach extends Pick<WarunekClebscha, 'co'> {
  x: Ulamek;
  wspolczynniki: Ulamek[];
  prawa: NaLiterach;
}

export interface BelkaNaLiterach {
  metrowWL: number;
  dlugosc: Ulamek;
  wartosciLiter: Readonly<Partial<Record<LiteraObciazenia, number>>>;
  obciazenia: CzlonNaLiterach[];
  niewiadome: NiewiadomaNaLiterach[];
  warunki: WarunekNaLiterach[];
}

export type WynikNaLiterach = { ok: true; belka: BelkaNaLiterach } | { ok: false; powod: string };

const LITERY: readonly LiteraObciazenia[] = ['q', 'P', 'M', 'obrot', 'osiadanie', 'krzywizna'];

const ROZBIEZNOSC = 1e-3;

const silnia = (n: number): bigint => (n < 2 ? 1n : BigInt(n) * silnia(n - 1));

const mieszane = (a: NaLiterach, b: NaLiterach, znak: 1 | -1 = 1): NaLiterach => Object.fromEntries(LITERY.flatMap((l) => {
  const v = (znak === 1 ? suma : roznica)(a[l] ?? ZERO, b[l] ?? ZERO);

  return jestZerem(v) ? [] : [[l, v]];
}));

const razy = (a: NaLiterach, c: Ulamek): NaLiterach => Object.fromEntries(LITERY.flatMap((l) => (a[l] === undefined || jestZerem(c) ? [] : [[l, iloczyn(a[l], c)]])));

const potegaMacaulaya = (x: Ulamek, a: Ulamek, n: number): Ulamek => (mniejszy(x, a) ? ZERO : iloczyn(potega(roznica(x, a), n), ulamek(1n, silnia(n))));

interface Surowy {
  metry: Ulamek;
  stopien: number;
  litera: LiteraObciazenia;
  wartosc: Ulamek;
}

function zObciazenia(o: ObciazenieUkladu, wynik: Policzony, poczatek: (pret: PretModelu) => number): Surowy[] | string {
  const { model } = wynik;
  const u = ulamekZLiczby;
  const pret = (id: string): PretModelu => model.prety[model.numerPreta.get(id)!]!;
  const naPrecie = (id: string, x: number): Ulamek => u(poczatek(pret(id)) + x);
  const wWezle = (id: string): Ulamek => u(model.wezly[model.numerWezla.get(id)!]!.x - model.wezly[model.prety[0]!.od]!.x);

  if ('pochylenie' in o && (o.pochylenie ?? 0) !== 0) return 'Siła działa na ukos, a na literach liczą się tu siły pionowe.';

  if (o.rodzaj === 'liniowe') {
    const [od, dokad] = [naPrecie(o.prety[0]!, o.x1), naPrecie(o.prety[0]!, o.x2)];
    const przyrost = iloraz(u(o.q2 - o.q1), u(o.x2 - o.x1));

    return [
      { metry: od, stopien: 2, litera: 'q', wartosc: u(-o.q1) },
      { metry: od, stopien: 3, litera: 'q', wartosc: przeciwny(przyrost) },
      { metry: dokad, stopien: 2, litera: 'q', wartosc: u(o.q2) },
      { metry: dokad, stopien: 3, litera: 'q', wartosc: przyrost },
    ];
  }

  if (o.rodzaj === 'sila') return [{ metry: naPrecie(o.prety[0]!, o.x), stopien: 1, litera: 'P', wartosc: u(-o.P) }];

  if (o.rodzaj === 'silaWezla') return [{ metry: wWezle(o.wezel), stopien: 1, litera: 'P', wartosc: u(-o.P) }];

  if (o.rodzaj === 'moment') return [{ metry: naPrecie(o.prety[0]!, o.x), stopien: 0, litera: 'M', wartosc: u(o.M) }];

  if (o.rodzaj === 'momentWezla') return [{ metry: wWezle(o.wezel), stopien: 0, litera: 'M', wartosc: u(o.M) }];

  if (o.rodzaj === 'osiadanie') return [];

  if (o.rodzaj !== 'temperatura') return 'Takiego obciążenia nie da się tu zapisać jedną literą.';

  return o.prety.flatMap((id): Surowy[] => {
    const p = pret(id);
    const wygiecie = iloraz(u(o.roznica), u(wysokosc(wynik, p)));

    return [{ metry: naPrecie(id, 0), stopien: 0, litera: 'krzywizna', wartosc: przeciwny(wygiecie) }, { metry: naPrecie(id, p.L), stopien: 0, litera: 'krzywizna', wartosc: wygiecie }];
  });
}

function wysokosc({ model }: Policzony, p: PretModelu): number {
  const przekroj = model.uklad.przekroje.find((q) => q.id === p.dane.przekroj);

  return przekroj && 'h' in przekroj ? przekroj.h ?? 1 : 1;
}

function wspolczynnikNiewiadomej({ co, a }: Pick<NiewiadomaNaLiterach, 'co' | 'a'>, x: Ulamek, calkowania: Calkowania): Ulamek {
  if (co === 'C') return [ZERO, JEDEN, x][calkowania]!;

  if (co === 'D') return calkowania === 2 ? JEDEN : ZERO;

  if (co === 'zalamanie') return calkowania === 0 ? ZERO : potegaMacaulaya(x, a, calkowania - 1);

  const v = potegaMacaulaya(x, a, (co === 'reakcja' ? 1 : 0) + calkowania);

  return calkowania === 0 ? v : przeciwny(v);
}

const odObciazen = (obciazenia: readonly CzlonNaLiterach[], x: Ulamek, calkowania: Calkowania): NaLiterach => obciazenia.filter((q) => calkowania > 0 || q.litera !== 'krzywizna').reduce<NaLiterach>((wynik, { a, stopien, litera, wartosc }) => mieszane(wynik, { [litera]: iloczyn(wartosc, potegaMacaulaya(x, a, stopien + calkowania)) }, calkowania === 0 ? 1 : -1), {});

export const naLiterach = ({ obciazenia, niewiadome }: Pick<BelkaNaLiterach, 'obciazenia' | 'niewiadome'>, x: Ulamek, calkowania: Calkowania): NaLiterach => niewiadome.reduce((wynik, n) => mieszane(wynik, razy(n.wartosc, wspolczynnikNiewiadomej(n, x, calkowania))), odObciazen(obciazenia, x, calkowania));

const naSprezynie = ({ wynik: { model: { uklad } } }: Rachunek): boolean => uklad.wezly.some((w) => trzyma(w.podpora?.wiezy.y ?? 'wolny') && Number.isFinite(sztywnosc(w.podpora!.wiezy.y)));

export function belkaNaLiterach(r: Rachunek, bezTemperatury: Rachunek, metrowWL: number): WynikNaLiterach {
  const wzor = rownanieClebscha(bezTemperatury);

  if (!wzor.ok) return wzor;

  if (naSprezynie(r)) return { ok: false, powod: 'Podpora jest sprężysta, a jej sztywność nie jest wielokrotnością EI/L³.' };


  const { wynik } = r;
  const { model } = wynik;
  const x0 = model.wezly[model.prety[0]!.od]!.x;
  const poczatek = (p: PretModelu): number => model.wezly[p.od]!.x - x0;
  const czynne = model.uklad.obciazenia.filter((o) => (r.mnozniki[model.uklad.przypadki.findIndex((q) => q.id === o.przypadek)] ?? 0) !== 0);
  const surowe: Surowy[] = [];

  for (const o of czynne) {
    const zapisane = zObciazenia(o, wynik, poczatek);

    if (!Array.isArray(zapisane)) return { ok: false, powod: String(zapisane) };

    surowe.push(...zapisane.filter((q) => !jestZerem(q.wartosc)));
  }

  const ruchy = czynne.flatMap((o) => (o.rodzaj === 'osiadanie' ? [{ wezel: o.wezel, osiadanie: ulamekZLiczby(-(o.ruch.y ?? 0)), obrot: ulamekZLiczby(-(o.ruch.wokolZ ?? 0)) }] : []));
  const podstawy: Partial<Record<LiteraObciazenia, Ulamek>> = {};

  for (const { litera, wartosc } of [...surowe.filter((q) => q.stopien < 3), ...ruchy.flatMap((q) => [{ litera: 'osiadanie' as const, wartosc: q.osiadanie }, { litera: 'obrot' as const, wartosc: q.obrot }])]) {
    if (!jestZerem(wartosc)) podstawy[litera] ??= mniejszy(wartosc, ZERO) ? przeciwny(wartosc) : wartosc;
  }

  const alfaT = model.prety[0]!.cechy.alfaT;
  const wartosciLiter = Object.fromEntries(LITERY.flatMap((l) => (podstawy[l] ? [[l, liczbaZUlamka(podstawy[l]) * (l === 'krzywizna' ? 1000 * alfaT : 1)]] : []))) as BelkaNaLiterach['wartosciLiter'];
  const metrL = ulamekZLiczby(metrowWL);
  const wL = (metry: number): Ulamek => iloraz(ulamekZLiczby(metry), metrL);
  const wLiterach = (litera: LiteraObciazenia, v: Ulamek): Ulamek => (jestZerem(v) ? ZERO : iloraz(v, podstawy[litera]!));
  const dlugosc = wL(wzor.rownanie.L);

  const obciazenia = surowe.map(({ metry, stopien, litera, wartosc }): CzlonNaLiterach => ({ a: iloraz(metry, metrL), stopien, litera, wartosc: stopien === 3 ? iloczyn(wLiterach(litera, wartosc), metrL) : wLiterach(litera, wartosc) }))
    .toSorted((p, q) => (mniejszy(p.a, q.a) ? -1 : mniejszy(q.a, p.a) ? 1 : p.stopien - q.stopien));

  const nazwane = wzor.rownanie.niewiadome.map(({ symbol, co, a }) => ({ symbol, co, a: wL(a) }));

  const warunki = wzor.rownanie.warunki.map(({ co, x: metry }): WarunekNaLiterach => {
    const x = wL(metry);

    if (co === 'silaZaKoncem' || co === 'momentZaKoncem') {
      const stopien = co === 'silaZaKoncem' ? 1 : 0;
      const wMomencie = obciazenia.filter((q) => q.litera !== 'krzywizna' && q.stopien >= stopien);

      return {
        co, x,
        wspolczynniki: nazwane.map((n) => (n.co === 'reakcja' ? potegaMacaulaya(dlugosc, n.a, 1 - stopien) : n.co === 'moment' && stopien === 0 ? JEDEN : ZERO)),
        prawa: wMomencie.reduce<NaLiterach>((wynikSumy, q) => mieszane(wynikSumy, { [q.litera]: iloczyn(q.wartosc, potegaMacaulaya(dlugosc, q.a, q.stopien - stopien)) }, -1), {}),
      };
    }

    const calkowania: Calkowania = co === 'przegub' ? 0 : co === 'obrot' ? 1 : 2;
    const ruch = ruchy.filter((q) => rowny(wL(model.wezly[model.numerWezla.get(q.wezel)!]!.x - x0), x));
    const zadany = ruch.reduce<NaLiterach>((wynikSumy, q) => mieszane(wynikSumy, co === 'ugiecie' ? { osiadanie: wLiterach('osiadanie', q.osiadanie) } : co === 'obrot' ? { obrot: wLiterach('obrot', q.obrot) } : {}), {});

    return { co, x, wspolczynniki: nazwane.map((n) => wspolczynnikNiewiadomej(n, x, calkowania)), prawa: mieszane(zadany, odObciazen(obciazenia, x, calkowania), -1) };
  });

  const uzyte = LITERY.filter((l) => wartosciLiter[l] !== undefined);
  const rozwiazane = rozwiazDokladnie(warunki.map((w) => w.wspolczynniki), warunki.map((w) => uzyte.map((l) => w.prawa[l] ?? ZERO)));

  if (!rozwiazane) return { ok: false, powod: 'Tego układu warunków nie da się rozwiązać.' };

  const niewiadome = nazwane.map((n, i) => ({ ...n, wartosc: mieszane(Object.fromEntries(uzyte.map((l, k) => [l, rozwiazane[i]![k]!])), {}) }));
  const belka = { metrowWL, dlugosc, wartosciLiter, obciazenia, niewiadome, warunki };

  return zgadzaSieZLiczbami(belka, bezTemperatury) ? { ok: true, belka } : { ok: false, powod: 'Wynik na literach nie zgadza się z rachunkiem na liczbach, więc go nie pokazujemy.' };
}

const WYKLADNIK_L: Record<LiteraObciazenia, number> = { q: 2, P: 1, M: 0, obrot: -1, osiadanie: -2, krzywizna: 0 };

export interface MiaraWyniku {
  przesuniecieL: number;
  przezSztywnosc: boolean;
}

export const MIARY = {
  sila: { przesuniecieL: -1, przezSztywnosc: false },
  moment: { przesuniecieL: 0, przezSztywnosc: false },
  obrotRazyEI: { przesuniecieL: 1, przezSztywnosc: false },
  ugiecieRazyEI: { przesuniecieL: 2, przezSztywnosc: false },
  obrot: { przesuniecieL: 1, przezSztywnosc: true },
  ugiecie: { przesuniecieL: 2, przezSztywnosc: true },
} as const satisfies Record<string, MiaraWyniku>;

const ZE_SZTYWNOSCIA: ReadonlySet<LiteraObciazenia> = new Set(['obrot', 'osiadanie', 'krzywizna']);

export const potegaDlugosci = (litera: LiteraObciazenia, { przesuniecieL }: MiaraWyniku): number => WYKLADNIK_L[litera] + przesuniecieL;

export const potegaSztywnosci = (litera: LiteraObciazenia, { przezSztywnosc }: MiaraWyniku): number => Number(ZE_SZTYWNOSCIA.has(litera)) - Number(przezSztywnosc);

const JEDNOSTKA_LITERY: Record<LiteraObciazenia, number> = { q: 1, P: 1, M: 1, obrot: 1e-3, osiadanie: 1e-3, krzywizna: 1 };

export function wLiczbach({ metrowWL, wartosciLiter }: Pick<BelkaNaLiterach, 'metrowWL' | 'wartosciLiter'>, v: NaLiterach, miara: MiaraWyniku, EI: number): number {
  return LITERY.reduce((wynik, l) => (v[l] ? wynik + liczbaZUlamka(v[l]) * wartosciLiter[l]! * JEDNOSTKA_LITERY[l] * metrowWL ** potegaDlugosci(l, miara) * EI ** potegaSztywnosci(l, miara) : wynik), 0);
}

const bezKrzywizny = (v: NaLiterach): NaLiterach => Object.fromEntries(LITERY.flatMap((l) => (l === 'krzywizna' || !v[l] ? [] : [[l, v[l]]])));

function zgadzaSieZLiczbami(belka: BelkaNaLiterach, bezTemperatury: Rachunek): boolean {
  const wzor = rownanieClebscha(bezTemperatury);

  if (!wzor.ok) return false;

  const { rownanie } = wzor;
  const miejsca = [0.2, 0.5, 0.8].map((t) => ({ x: iloczyn(belka.dlugosc, ulamekZLiczby(t)), metry: t * rownanie.L }));

  return ([[0, MIARY.moment], [2, MIARY.ugiecieRazyEI]] as const).every(([calkowania, miara]) => {
    const pary = miejsca.map(({ x, metry }) => [wLiczbach(belka, bezKrzywizny(naLiterach(belka, x, calkowania)), miara, rownanie.EI), zRownania(rownanie, metry, calkowania)] as const);
    const skala = Math.max(...pary.flat().map(Math.abs), 1e-9);

    return pary.every(([a, b]) => Math.abs(a - b) <= ROZBIEZNOSC * skala);
  });
}
