import type { ObciazenieUkladu, Uklad } from '@strzemie/uklady';
import { metodaPrzemieszczen, type MetodaPrzemieszczen, type Niewiadoma, type PretMetody } from './metodaPrzemieszczen.ts';
import { iloczyn, jestZerem, liczbaZUlamka, suma, ulamek, ulamekZLiczby, ZERO, type Ulamek } from './ulamek.ts';
import { przyczynaObciazenia } from './zadanie.ts';
import { metodaMacierzowa, type MetodaMacierzowa, type OpcjeMacierzy } from './macierzowa.ts';

export interface LiteraRamy {
  symbol: string;
  wartosc: number;
  jednostka: 'm' | 'kN' | 'kN/m' | 'kNm';
}

export interface Jednomian {
  wspolczynnik: Ulamek;
  sztywnosc: 0 | 1;
  dlugosc: { litera: number; potega: number } | null;
  obciazenie: number | null;
}

export type SumaLiter = readonly Jednomian[];

export interface PretNaLiterach {
  id: string;
  konce: readonly [string, string];
  dlugosc: number;
  momenty: Record<'od' | 'do', { odRuchu: SumaLiter[]; odObciazen: SumaLiter }>;
  poprzecznaOdObciazen: Record<'od' | 'do', SumaLiter>;
}

export interface RamaNaLiterach {
  dlugosci: LiteraRamy[];
  obciazenia: LiteraRamy[];
  niewiadome: Niewiadoma[];
  r: SumaLiter[][];
  wolne: SumaLiter[];
  prety: PretNaLiterach[];
}

export type WynikLiterRamy = { ok: true; rama: RamaNaLiterach } | { ok: false; powod: string };

export const LITERY_DLUGOSCI = ['a', 'b', 'c', 'd', 'e', 'f'] as const;

const TA_SAMA_DLUGOSC_M = 1e-6;

const PROSTO = 1e-9;

const NAJWIEKSZY_MIANOWNIK = 2000;

const DOKLADNOSC_ULAMKA = 1e-9;

export function prostyUlamek(v: number): Ulamek | null {
  let [h0, h1, k0, k1, x] = [0, 1, 1, 0, Math.abs(v)];

  for (let i = 0; i < 20; i++) {
    const calkowita = Math.floor(x + DOKLADNOSC_ULAMKA);
    [h0, h1, k0, k1] = [h1, calkowita * h1 + h0, k1, calkowita * k1 + k0];

    if (k1 > NAJWIEKSZY_MIANOWNIK) return null;

    if (Math.abs(h1 / k1 - Math.abs(v)) < DOKLADNOSC_ULAMKA * Math.max(1, Math.abs(v))) return ulamek(BigInt(Math.sign(v) * h1), BigInt(k1));

    x = 1 / (x - calkowita);
  }

  return null;
}

export function wartoscSumy(s: SumaLiter, { dlugosci, obciazenia }: Pick<RamaNaLiterach, 'dlugosci' | 'obciazenia'>, EI: number): number {
  return s.reduce((razem, q) => razem + liczbaZUlamka(q.wspolczynnik) * EI ** q.sztywnosc * (q.dlugosc ? dlugosci[q.dlugosc.litera]!.wartosc ** q.dlugosc.potega : 1) * (q.obciazenie === null ? 1 : obciazenia[q.obciazenie]!.wartosc), 0);
}

export function zebrane(wyrazy: readonly Jednomian[]): SumaLiter {
  const wedlug = new Map<string, Jednomian>();

  for (const q of wyrazy) {
    const klucz = `${q.sztywnosc}|${q.dlugosc?.litera ?? ''}|${q.dlugosc?.potega ?? 0}|${q.obciazenie ?? ''}`;
    const dotad = wedlug.get(klucz);
    wedlug.set(klucz, dotad ? { ...dotad, wspolczynnik: suma(dotad.wspolczynnik, q.wspolczynnik) } : q);
  }

  return [...wedlug.values()].filter((q) => !jestZerem(q.wspolczynnik));
}

const POTEGA = { liniowe: 2, sila: 1, silaWezla: 1, moment: 0, momentWezla: 0 } as const;

type RodzajNaLiterach = keyof typeof POTEGA;

const JEDNOSTKA: Record<RodzajNaLiterach, LiteraRamy['jednostka']> = { liniowe: 'kN/m', sila: 'kN', silaWezla: 'kN', moment: 'kNm', momentWezla: 'kNm' };

const ZNAK: Record<RodzajNaLiterach, string> = { liniowe: 'q', sila: 'P', silaWezla: 'P', moment: 'M', momentWezla: 'M' };

interface ObciazenieNaLiterach {
  ok: true;
  rodzaj: RodzajNaLiterach;
  wartosc: number;
  pret: string | null;
  samo: ObciazenieUkladu;
}

interface Odmowa {
  ok: false;
  powod: string;
}

function naLitere(o: ObciazenieUkladu, dlugoscPreta: (id: string) => number): ObciazenieNaLiterach | Odmowa {
  switch (o.rodzaj) {
    case 'liniowe':
      if (o.q1 !== o.q2 || o.prety.length !== 1 || o.x1 > TA_SAMA_DLUGOSC_M || o.x2 < dlugoscPreta(o.prety[0]!) - TA_SAMA_DLUGOSC_M) return { ok: false, powod: 'Na literach liczy się tu obciążenie równomierne na całym jednym pręcie.' };

      return { ok: true, rodzaj: 'liniowe', wartosc: o.q1, pret: o.prety[0]!, samo: { ...o, q1: 1, q2: 1 } };
    case 'sila': return { ok: true, rodzaj: 'sila', wartosc: o.P, pret: o.prety[0]!, samo: { ...o, P: 1 } };
    case 'moment': return { ok: true, rodzaj: 'moment', wartosc: o.M, pret: o.prety[0]!, samo: { ...o, M: 1 } };
    case 'silaWezla': return { ok: true, rodzaj: 'silaWezla', wartosc: o.P, pret: null, samo: { ...o, P: 1 } };
    case 'momentWezla': return { ok: true, rodzaj: 'momentWezla', wartosc: o.M, pret: null, samo: { ...o, M: 1 } };
    case 'skrecajacy':
    case 'skrecajace_liniowe':
    case 'pojazd':
    case 'temperatura':
    case 'osiadanie': return { ok: false, powod: 'Takiego obciążenia nie da się tu zapisać jedną literą.' };
  }
}

interface RuchPreta { fiOd: number; fiDo: number; razyL: number }

function odRuchow(p: PretMetody, k: Ulamek, dlugosc: number, a: RuchPreta, b: RuchPreta): Jednomian[] {
  const wyraz = (wspolczynnik: number, potega: number): Jednomian => ({ wspolczynnik: iloczyn(k, ulamekZLiczby(wspolczynnik)), sztywnosc: 1, dlugosc: { litera: dlugosc, potega }, obciazenie: null });

  switch (p.typ) {
    case 'utwierdzony': return [
      wyraz(4 * (a.fiOd * b.fiOd + a.fiDo * b.fiDo) + 2 * (a.fiOd * b.fiDo + a.fiDo * b.fiOd), -1), wyraz(-6 * ((a.fiOd + a.fiDo) * b.razyL + (b.fiOd + b.fiDo) * a.razyL), -2), wyraz(12 * a.razyL * b.razyL, -3),
    ];
    case 'przegubDo': return [wyraz(3 * a.fiOd * b.fiOd, -1), wyraz(-3 * (a.fiOd * b.razyL + b.fiOd * a.razyL), -2), wyraz(3 * a.razyL * b.razyL, -3)];
    case 'przegubOd': return [wyraz(3 * a.fiDo * b.fiDo, -1), wyraz(-3 * (a.fiDo * b.razyL + b.fiDo * a.razyL), -2), wyraz(3 * a.razyL * b.razyL, -3)];
    case 'przegubowy': case 'wspornik': return [];
    default: return p.typ satisfies never;
  }
}

const jednostkowyKoniec = (koniec: 'od' | 'do'): RuchPreta => ({ fiOd: Number(koniec === 'od'), fiDo: Number(koniec === 'do'), razyL: 0 });

const NIC: RuchPreta = { fiOd: 0, fiDo: 0, razyL: 0 };

function przygotuj(m: MetodaPrzemieszczen): { powod: string } | { dlugosci: LiteraRamy[]; litera: (p: PretMetody) => number; ulamki: Ulamek[] } {
  if (m.sprezyny.length > 0) return { powod: 'Sprężyna potrzebuje jeszcze jednej litery, a tu są tylko długości i obciążenia.' };

  if (m.prety.some((p) => Math.abs(p.wzdluz[0]) > PROSTO && Math.abs(p.wzdluz[1]) > PROSTO)) return { powod: 'Długość ukośnego pręta to pierwiastek z dwóch liter. Na literach liczą się tu pręty poziome i pionowe.' };

  const rozne: number[] = [];

  for (const p of m.prety) if (!rozne.some((L) => Math.abs(L - p.L) < TA_SAMA_DLUGOSC_M)) rozne.push(p.L);

  if (rozne.length > LITERY_DLUGOSCI.length) return { powod: `Ta rama ma więcej niż ${LITERY_DLUGOSCI.length} różnych długości, więc wzory na literach byłyby nieczytelne.` };

  const ulamki = m.prety.map((p) => prostyUlamek(p.EI / m.EI));

  if (ulamki.includes(null)) return { powod: 'Stosunek sztywności prętów nie jest prostym ułamkiem.' };

  return { dlugosci: rozne.map((wartosc, i) => ({ symbol: LITERY_DLUGOSCI[i]!, wartosc, jednostka: 'm' })), litera: (p) => rozne.findIndex((L) => Math.abs(L - p.L) < TA_SAMA_DLUGOSC_M), ulamki: ulamki.map((u) => u ?? ZERO) };
}

function obciazeniaNaLiterach({ obciazenia }: Uklad, dlugoscPreta: (id: string) => number): { ok: true; obciazenia: ObciazenieNaLiterach[] } | Odmowa {
  const gotowe: ObciazenieNaLiterach[] = [];

  for (const o of obciazenia) {
    if (przyczynaObciazenia(o) !== 'sily') continue;

    const litera = naLitere(o, dlugoscPreta);

    if (!litera.ok) return litera;

    gotowe.push(litera);
  }

  return { ok: true, obciazenia: gotowe };
}

function ponumerowane(obciazenia: readonly ObciazenieNaLiterach[]): LiteraRamy[] {
  return obciazenia.map((o, i) => {
    const takieSame = obciazenia.filter((q) => ZNAK[q.rodzaj] === ZNAK[o.rodzaj]);

    return { symbol: takieSame.length === 1 ? ZNAK[o.rodzaj] : `${ZNAK[o.rodzaj]}_{${obciazenia.slice(0, i + 1).filter((q) => ZNAK[q.rodzaj] === ZNAK[o.rodzaj]).length}}`, wartosc: o.wartosc, jednostka: JEDNOSTKA[o.rodzaj] };
  });
}

function przechodziDalej({ typ }: PretMetody, { od, do: dokad }: { od: number; do: number }): boolean {
  switch (typ) {
    case 'przegubDo': return dokad !== 0;
    case 'przegubOd': return od !== 0;
    case 'przegubowy': return od !== 0 || dokad !== 0;
    case 'utwierdzony': case 'wspornik': return false;
    default: return typ satisfies never;
  }
}

export function ramaNaLiterach(m: MetodaPrzemieszczen, zadany: Uklad): WynikLiterRamy {
  const przygotowane = przygotuj(m);

  if ('powod' in przygotowane) return { ok: false, powod: przygotowane.powod };

  const { dlugosci, litera, ulamki } = przygotowane;
  const dlugoscPreta = (id: string): number => m.prety.find((p) => p.id === id)!.L;
  const odSil = obciazeniaNaLiterach(zadany, dlugoscPreta);

  if (!odSil.ok) return odSil;

  const { obciazenia } = odSil;

  const ruch = (i: number, p: PretMetody): RuchPreta => {
    const { fi, ruch: { psi } } = m.jednostkowe[i]!;

    return p.wLancuchu ? { fiOd: fi[p.od]!, fiDo: fi[p.do]!, razyL: Math.round(psi[p.nr]! * p.L) } : NIC;
  };

  const osobno = obciazenia.map((o) => metodaPrzemieszczen({ ...zadany, obciazenia: [o.samo] }));

  if (osobno.some((q) => q.ok && q.metoda.prety.some((p) => przechodziDalej(p, q.metoda.od.sily.momenty[p.nr]!)))) return { ok: false, powod: 'Moment z końca konstrukcji przechodzi tu przez węzeł na następny pręt, więc jedno obciążenie zależy od dwóch długości naraz.' };

  if (osobno.some((q) => !q.ok)) return { ok: false, powod: 'Tego układu nie da się policzyć dla każdego obciążenia osobno.' };

  const bezUlamka: number[] = [];

  const odObciazen = (wartosc: (q: MetodaPrzemieszczen) => number, przesuniecie: 0 | -1): SumaLiter => zebrane(osobno.flatMap((q, nr): Jednomian[] => {
    if (!q.ok) return [];

    const { pret, rodzaj } = obciazenia[nr]!;
    const potega = pret === null ? 0 : POTEGA[rodzaj] + przesuniecie;
    const p = pret === null ? null : m.prety.find((r) => r.id === pret)!;
    const wspolczynnik = prostyUlamek(wartosc(q.metoda) / (p ? p.L ** potega : 1));

    if (!wspolczynnik) bezUlamka.push(nr);

    return wspolczynnik ? [{ wspolczynnik, sztywnosc: 0, dlugosc: p && potega !== 0 ? { litera: litera(p), potega } : null, obciazenie: nr }] : [];
  }));


  const rama: RamaNaLiterach = {
    dlugosci, obciazenia: ponumerowane(obciazenia), niewiadome: m.niewiadome,
    r: m.niewiadome.map((_, i) => m.niewiadome.map((_q, k) => zebrane(m.prety.flatMap((p) => odRuchow(p, ulamki[p.nr]!, litera(p), ruch(i, p), ruch(k, p)))))),
    wolne: m.niewiadome.map((z, i) => odObciazen((q) => q.wolne.sily[i]!, z.co === 'obrot' ? 0 : -1)),
    prety: m.prety.map((p): PretNaLiterach => {
      const naKoncu = (k: 'od' | 'do') => ({ odRuchu: m.niewiadome.map((_, i) => zebrane(odRuchow(p, ulamki[p.nr]!, litera(p), jednostkowyKoniec(k), ruch(i, p)))), odObciazen: odObciazen((q) => q.od.sily.momenty[p.nr]![k], 0) });

      return { id: p.id, konce: p.konce, dlugosc: litera(p), momenty: { od: naKoncu('od'), do: naKoncu('do') }, poprzecznaOdObciazen: { od: odObciazen((q) => belkaProsta(q, p, 'od'), -1), do: odObciazen((q) => belkaProsta(q, p, 'do'), -1) } };
    }),
  };

  return bezUlamka.length > 0 ? { ok: false, powod: 'Siła albo moment stoi w miejscu, które nie jest prostą częścią długości pręta.' } : { ok: true, rama };
}

function belkaProsta(q: MetodaPrzemieszczen, p: PretMetody, koniec: 'od' | 'do'): number {
  const { od, do: dokad } = q.wyjsciowe.sily[p.nr]!;
  const wPoprzek = (s: readonly [number, number, number]): number => s[0] * p.poprzek[0] + s[1] * p.poprzek[1];
  const odMomentow = (od[2] + dokad[2]) / p.L;

  return koniec === 'od' ? -(wPoprzek(od) - odMomentow) : wPoprzek(dokad) + odMomentow;
}


export interface PrawaStronaNaLiterach {
  dlugosci: LiteraRamy[];
  obciazenia: LiteraRamy[];
  wWezlach: SumaLiter[];
  odPretow: SumaLiter[];
  razem: SumaLiter[];
}

const przeciwne = (s: SumaLiter): SumaLiter => s.map((q) => ({ ...q, wspolczynnik: iloczyn(q.wspolczynnik, ulamek(-1n)) }));

export function prawaStronaNaLiterach(m: MetodaMacierzowa, zadany: Uklad, opcje: OpcjeMacierzy): { ok: true; strona: PrawaStronaNaLiterach } | Odmowa {
  const rozne: number[] = [];

  for (const e of m.elementy) if (!rozne.some((L) => Math.abs(L - e.L) < TA_SAMA_DLUGOSC_M)) rozne.push(e.L);

  if (m.rodzaj === 'kratownica' || rozne.length > LITERY_DLUGOSCI.length) return { ok: false, powod: 'Na literach zapisuje się tu belkę albo ramę, w której jest najwyżej sześć różnych długości.' };

  if (m.elementy.some((e) => e.kat % 90 !== 0)) return { ok: false, powod: 'Siły z ukośnego pręta mają w sobie sinus i cosinus jego kąta. Na literach liczą się tu pręty poziome i pionowe.' };

  const dlugoscPreta = (id: string): number => m.elementy.find((e) => e.id === id)!.L;
  const odSil = obciazeniaNaLiterach(zadany, dlugoscPreta);

  if (!odSil.ok) return odSil;

  const { obciazenia } = odSil;
  const osobno = obciazenia.map((o) => metodaMacierzowa({ ...zadany, obciazenia: [o.samo] }, opcje));
  const bezUlamka: number[] = [];

  const wyrazy = (wartosc: (q: MetodaMacierzowa) => number, obrot: boolean): SumaLiter => zebrane(osobno.flatMap((q, nr): Jednomian[] => {
    const { pret, rodzaj } = obciazenia[nr]!;
    const potega = pret === null ? 0 : POTEGA[rodzaj] - (obrot ? 0 : 1);
    const L = pret === null ? null : dlugoscPreta(pret);
    const wspolczynnik = q.ok ? prostyUlamek(wartosc(q.metoda) / (L === null ? 1 : L ** potega)) : null;

    if (!wspolczynnik) bezUlamka.push(nr);

    return wspolczynnik ? [{ wspolczynnik, sztywnosc: 0, dlugosc: L !== null && potega !== 0 ? { litera: rozne.findIndex((v) => Math.abs(v - L) < TA_SAMA_DLUGOSC_M), potega } : null, obciazenie: nr }] : [];
  }));

  const wWezlach = m.przemieszczenia.map((q, i) => wyrazy((r) => r.P[i]!, q.co === 'fi'));
  const odPretow = m.przemieszczenia.map((q, i) => wyrazy((r) => r.R0.sily[i]!, q.co === 'fi'));

  if (bezUlamka.length > 0) return { ok: false, powod: 'Siła albo moment stoi w miejscu, które nie jest prostą częścią długości pręta.' };

  return {
    ok: true,
    strona: {
      dlugosci: rozne.map((wartosc, i) => ({ symbol: LITERY_DLUGOSCI[i]!, wartosc, jednostka: 'm' })), obciazenia: ponumerowane(obciazenia), wWezlach, odPretow,
      razem: wWezlach.map((s, i) => zebrane([...s, ...przeciwne(odPretow[i]!)])),
    },
  };
}
