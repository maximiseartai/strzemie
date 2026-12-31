import { gruboscBezZbrojenia, naprezeniaPrzebicia, przebicie, type DanePrzebicia, type PoleObciazenia, type RzutPlyty, type WynikPrzebicia } from '@strzemie/silnik';
import { odSamegoCiezaru, stanPlyty, type PoliczonaPlyta } from './plyta.ts';
import { odPunktuDoOdcinka, type ObciazeniePlyty, type Otwor, type Plyta, type PodporaPlyty, type Punkt } from './schemat.ts';
import { krawedzieKsztaltu, naKrawedzi, wBetonie, zakresNaKrawedzi } from './siatka/index.ts';
import { kombinacjeSgn, wysokosciUzyteczne, wytrzymalosci, type PretyNaMetr, type Warstwa } from './zbrojenie.ts';

type Slup = Extract<PodporaPlyty, { rodzaj: 'slup' }>;

type Sila = Extract<ObciazeniePlyty, { rodzaj: 'sila' }>;

type NaKierunki = Readonly<Record<'x' | 'y', number>>;

export type CoPrzebija = { readonly rodzaj: 'slup'; readonly podpora: Slup } | { readonly rodzaj: 'sila'; readonly obciazenie: Sila };

interface WMiejscu {
  readonly mnozniki: readonly number[];
  readonly dobranySladMm: number | null;
  readonly wykorzystanie: number;
}

export interface Przebicie extends WMiejscu {
  readonly rodzaj: 'przebicie';
  readonly co: CoPrzebija;
  readonly wynik: WynikPrzebicia;
  readonly rozciagane: 'gora' | 'dol';
  readonly As: NaKierunki;
  readonly gruboscBezPretowMm: number | null;
}

export interface DociskNadPodpora extends WMiejscu {
  readonly rodzaj: 'docisk';
  readonly co: Extract<CoPrzebija, { rodzaj: 'sila' }>;
  readonly V: number;
  readonly pole: PoleObciazenia;
  readonly sigma: number;
  readonly fcd: number;
}

export type PrzebicieWMiejscu = Przebicie | DociskNadPodpora;

export type PretyWarstw = Readonly<Record<Warstwa, PretyNaMetr | 'zaGesto' | null>>;

const naRzut = ({ x, y }: Punkt) => ({ L: x, B: y });

const otworWRzucie = (o: Otwor): RzutPlyty['otwory'][number] => (o.ksztalt === 'kolo' ? { id: o.id, rodzaj: 'kolo', srodek: naRzut(o), promien: o.r } : { id: o.id, rodzaj: 'wielokat', naroza: o.naroza.map(naRzut) });

const rzutPlyty = ({ obrys, otwory }: Pick<Plyta, 'obrys' | 'otwory'>): RzutPlyty => ({ obrys: obrys.map(naRzut), otwory: otwory.map(otworWRzucie) });

interface Slad {
  readonly a: number;
  readonly b: number;
}

const NAJWEZEJ_M = 1e-6;

const PODZIALY_SLADU = [12, 48] as const;

const bezPowtorzen = (wartosci: readonly number[]): number[] => wartosci.toSorted((p, q) => p - q).filter((v, i, t) => i === 0 || v - (t[i - 1] ?? v) > NAJWEZEJ_M);

interface Prostokat {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

const poleProstokata = ({ x0, x1, y0, y1 }: Prostokat): number => (x1 - x0) * (y1 - y0);

function przytnij(punkty: readonly Punkt[], odleglosc: (p: Punkt) => number): Punkt[] {
  return punkty.flatMap((p, i) => {
    const q = punkty[(i + 1) % punkty.length] ?? p;
    const [s, t] = [odleglosc(p), odleglosc(q)];
    const naGranicy = { x: p.x + ((q.x - p.x) * s) / (s - t), y: p.y + ((q.y - p.y) * s) / (s - t) };

    return [...(s >= 0 ? [p] : []), ...(s >= 0 !== t >= 0 ? [naGranicy] : [])];
  });
}

function calaWBetonie(p: Pick<Plyta, 'obrys' | 'otwory'>, { x0, x1, y0, y1 }: Prostokat): boolean {
  const [dx, dy] = [x1 - x0, y1 - y0];

  return [[0.5, 0.5], [1e-3, 1e-3], [1e-3, 0.999], [0.999, 1e-3], [0.999, 0.999]].every(([s = 0, t = 0]) => wBetonie(p, { x: x0 + s * dx, y: y0 + t * dy }));
}

function najwiekszyWBetonie(p: Pick<Plyta, 'obrys' | 'otwory'>, xs: readonly number[], ys: readonly number[]): Prostokat | null {
  const pelne = ys.slice(1).map((y1, j) => xs.slice(1).map((x1, i) => calaWBetonie(p, { x0: xs[i] ?? x1, x1, y0: ys[j] ?? y1, y1 })));
  let naj: Prostokat | null = null;

  for (let j0 = 0; j0 < pelne.length; j0++) {
    const kolumny = xs.slice(1).map(() => true);

    for (let j1 = j0; j1 < pelne.length; j1++) {
      let poczatek = 0;

      for (let i = 0; i < kolumny.length; i++) {
        kolumny[i] = kolumny[i] === true && pelne[j1]?.[i] === true;

        if (!kolumny[i]) {
          poczatek = i + 1;
          continue;
        }

        const kandydat: Prostokat = { x0: xs[poczatek] ?? 0, x1: xs[i + 1] ?? 0, y0: ys[j0] ?? 0, y1: ys[j1 + 1] ?? 0 };

        if (!naj || poleProstokata(kandydat) > poleProstokata(naj) + NAJWEZEJ_M ** 2) naj = kandydat;
      }
    }
  }

  return naj;
}

const podzialBoku = (od: number, dokad: number, wspolrzedne: readonly number[], ile: number): number[] => bezPowtorzen([od, dokad, ...wspolrzedne.filter((v) => v > od && v < dokad), ...Array.from({ length: ile - 1 }, (_, i) => od + ((dokad - od) * (i + 1)) / ile)]);

function odcinekWProstokacie(p: Punkt, q: Punkt, { x0, x1, y0, y1 }: Prostokat): boolean {
  let [od, dokad] = [0, 1];

  for (const [start, zmiana, min, max] of [[p.x, q.x - p.x, x0, x1], [p.y, q.y - p.y, y0, y1]] as const) {
    if (zmiana === 0) {
      if (start <= min || start >= max) return false;
      continue;
    }

    const [t0, t1] = [(min - start) / zmiana, (max - start) / zmiana];
    od = Math.max(od, Math.min(t0, t1));
    dokad = Math.min(dokad, Math.max(t0, t1));
  }

  return od < dokad;
}

const naBrzegu = (p: Pick<Plyta, 'obrys' | 'otwory'>, { x0, x1, y0, y1 }: Prostokat): boolean => {
  const wnetrze = { x0: x0 + NAJWEZEJ_M, x1: x1 - NAJWEZEJ_M, y0: y0 + NAJWEZEJ_M, y1: y1 - NAJWEZEJ_M };

  return krawedzieKsztaltu(p).some(({ a, b, kolo }) => (kolo ? Math.hypot(kolo.x - Math.min(Math.max(kolo.x, x0), x1), kolo.y - Math.min(Math.max(kolo.y, y0), y1)) < kolo.r - NAJWEZEJ_M : odcinekWProstokacie(a, b, wnetrze)));
};

export function sladNaPlycie(p: Pick<Plyta, 'obrys' | 'otwory'>, { x, y }: Punkt, { a, b }: Slad): PoleObciazenia | null {
  const caly = { x0: x - a / 2000, x1: x + a / 2000, y0: y - b / 2000, y1: y + b / 2000 };
  const wObrysie = [(q: Punkt) => q.x - caly.x0, (q: Punkt) => caly.x1 - q.x, (q: Punkt) => q.y - caly.y0, (q: Punkt) => caly.y1 - q.y].reduce<readonly Punkt[]>(przytnij, p.obrys);

  if (wObrysie.length < 3) return null;
  const [x0, x1, y0, y1] = [Math.min(...wObrysie.map((q) => q.x)), Math.max(...wObrysie.map((q) => q.x)), Math.min(...wObrysie.map((q) => q.y)), Math.max(...wObrysie.map((q) => q.y))];
  const naroza = [...p.obrys, ...p.otwory.flatMap((o) => (o.ksztalt === 'wielokat' ? o.naroza : [{ x: o.x - o.r, y: o.y - o.r }, { x: o.x + o.r, y: o.y + o.r }]))];
  const czesc = (): Prostokat | null => PODZIALY_SLADU.reduce<Prostokat | null>((naj, ile) => naj ?? najwiekszyWBetonie(p, podzialBoku(x0, x1, naroza.map((v) => v.x), ile), podzialBoku(y0, y1, naroza.map((v) => v.y), ile)), null);
  const slad = naBrzegu(p, caly) ? czesc() : wBetonie(p, { x, y }) ? caly : null;

  return slad && { srodek: { L: (slad.x0 + slad.x1) / 2, B: (slad.y0 + slad.y1) / 2 }, bok: { L: slad.x1 - slad.x0, B: slad.y1 - slad.y0 }, promien: null };
}

const suma = (mnozniki: readonly number[], skladniki: readonly number[]): number => skladniki.reduce((s, v, i) => s + v * (mnozniki[i] ?? 0), 0);

type Reakcja = (id: string, mnozniki: readonly number[]) => number;

function reakcjePlyty(w: PoliczonaPlyta): Reakcja {
  const { podpory, przypadki } = w.dokument;
  const wStanie = (mnozniki: readonly number[]): ReadonlyMap<string, number> => new Map(stanPlyty(w, mnozniki).reakcje.map((r) => [r.idPodpory, r.R]));

  if (podpory.some((v) => v.rodzaj !== 'slup' && v.tylkoDociska)) {
    const zapamietane = new Map<string, ReadonlyMap<string, number>>();

    return (id, mnozniki) => {
      const klucz = mnozniki.join();
      const stan = zapamietane.get(klucz) ?? wStanie(mnozniki);
      zapamietane.set(klucz, stan);

      return stan.get(id) ?? 0;
    };
  }

  const osobno = przypadki.map((_, i) => wStanie(przypadki.map((__, j) => (i === j ? 1 : 0))));

  return (id, mnozniki) => suma(mnozniki, osobno.map((r) => r.get(id) ?? 0));
}

const wSlupie = ({ x, y }: Punkt, s: Slup): boolean => Math.abs(x - s.x) <= s.a / 2000 && Math.abs(y - s.y) <= s.b / 2000;

function naLinii(p: Plyta, punkt: Punkt): boolean {
  const krawedzie = krawedzieKsztaltu(p);

  return p.podpory.some((v) => {
    if (v.rodzaj === 'slup') return false;

    if (v.rodzaj === 'linia') return odPunktuDoOdcinka(punkt, v.a, v.b) <= p.grubosc / 2000;
    const k = krawedzie.find((q) => q.id === v.krawedz);

    if (!k) return false;

    if (k.kolo) return Math.abs(Math.hypot(punkt.x - k.kolo.x, punkt.y - k.kolo.y) - k.kolo.r) <= p.grubosc / 2000;
    const [od, dokad] = zakresNaKrawedzi(v, k.dlugosc);

    return odPunktuDoOdcinka(punkt, naKrawedzi(k, od), naKrawedzi(k, dokad)) <= p.grubosc / 2000;
  });
}

const poleWarstwy = (q: PretyNaMetr | 'zaGesto' | null): number => (q === null || q === 'zaGesto' ? 0 : q.As);

const NAJWIEKSZE_RO = 0.02;

const CM2_NA_M_W_MM = 0.1;

export const stopienKierunku = (As: number, d: number): number => (CM2_NA_M_W_MM * As) / d;

type PrzekrojPlyty = Pick<DanePrzebicia, 'h' | 'd' | 'ro'>;

function przekroj(p: Pick<Plyta, 'grubosc' | 'zbrojenie'>, As: NaKierunki): PrzekrojPlyty {
  const d = wysokosciUzyteczne(p);

  return { h: p.grubosc, d: (d.x + d.y) / 2, ro: Math.min(NAJWIEKSZE_RO, Math.sqrt(stopienKierunku(As.x, d.x) * stopienKierunku(As.y, d.y))) };
}

interface Przypadek {
  readonly V: number;
  readonly mnozniki: readonly number[];
}

interface Miejsce {
  readonly co: CoPrzebija;
  readonly srodek: Punkt;
  readonly slad: Slad | null;
  readonly przypadki: readonly Przypadek[];
  readonly odCiezaru: (mnozniki: readonly number[]) => number;
}

const KROK_SLADU_MM = 10;

const NAJWIEKSZY_SLAD_MM = 2000;

const skrajne = (przypadki: readonly Przypadek[]): readonly Przypadek[] => {
  const [pierwszy, ...reszta] = przypadki;

  if (!pierwszy) return [];
  const naj = reszta.reduce((s, q) => (q.V > s.V ? q : s), pierwszy);
  const najmniej = reszta.reduce((s, q) => (q.V < s.V ? q : s), pierwszy);

  return naj === najmniej || naj.V * najmniej.V >= 0 ? [Math.abs(naj.V) >= Math.abs(najmniej.V) ? naj : najmniej] : [naj, najmniej];
};

interface PoleSily {
  readonly pole: PoleObciazenia;
  readonly dobranySladMm: number | null;
}

function poleSily(p: Plyta, srodek: Punkt, slad: Slad | null, wykorzystanie: (pole: PoleObciazenia) => number): PoleSily | null {
  if (slad) {
    const pole = sladNaPlycie(p, srodek, slad);

    return pole && { pole, dobranySladMm: null };
  }

  for (let bokMm = KROK_SLADU_MM; bokMm <= NAJWIEKSZY_SLAD_MM; bokMm += KROK_SLADU_MM) {
    const pole = sladNaPlycie(p, srodek, { a: bokMm, b: bokMm });

    if (pole && (bokMm === NAJWIEKSZY_SLAD_MM || wykorzystanie(pole) <= 1)) return { pole, dobranySladMm: bokMm };
  }

  return null;
}

function docisk(p: Plyta, { co, srodek, slad }: Miejsce & Pick<DociskNadPodpora, 'co'>, { V, mnozniki }: Przypadek): DociskNadPodpora | null {
  const { fcd } = wytrzymalosci(p);
  const nacisk = ({ bok: { L, B } }: PoleObciazenia): number => Math.abs(V) / (1e3 * L * B);
  const naPolu = poleSily(p, srodek, slad, (pole) => nacisk(pole) / fcd);

  return naPolu && { rodzaj: 'docisk', co, V, mnozniki, ...naPolu, sigma: nacisk(naPolu.pole), fcd, wykorzystanie: nacisk(naPolu.pole) / fcd };
}

function wPrzypadku(p: Plyta, prety: PretyWarstw, { co, srodek, slad, przypadki, odCiezaru }: Miejsce, { V, mnozniki }: Przypadek): Przebicie | null {
  const rozciagane = (co.rodzaj === 'slup') === V >= 0 ? 'gora' : 'dol';
  const As = rozciagane === 'gora' ? { x: poleWarstwy(prety.goraX), y: poleWarstwy(prety.goraY) } : { x: poleWarstwy(prety.dolX), y: poleWarstwy(prety.dolY) };
  const { beton, fcd, fyk, fyd } = wytrzymalosci(p);
  const dane = (pole: PoleObciazenia): DanePrzebicia => ({ ...przekroj(p, As), pole, rzut: rzutPlyty(p), sila: { VEd: V, M: co.rodzaj === 'slup' ? 'nieznany' : { L: 0, B: 0 } }, beton: { fck: beton.fck, fcd, gammaC: p.parametry.gammaC }, fyk, fywd: fyd });

  const naPolu = poleSily(p, srodek, slad, (pole) => naprezeniaPrzebicia(dane(pole)).przyLicu);

  if (!naPolu) return null;
  const wynik = przebicie(dane(naPolu.pole));

  const gruboscBezPretow = (): number | null => {
    const strona = Math.sign(V);
    const skladniki = przypadki.map((q) => ({ razem: strona * q.V, ciezar: strona * odCiezaru(q.mnozniki) }));

    return gruboscBezZbrojenia(dane(naPolu.pole), {
      dH: (h) => ({ ...przekroj({ ...p, grubosc: h }, As), VEd: strona * skladniki.reduce((naj, q) => Math.max(naj, q.razem + (q.ciezar * (h - p.grubosc)) / p.grubosc), 0) }),
    });
  };

  const gruboscBezPretowMm = wynik.zbrojenie.rodzaj === 'niepotrzebne' ? null : gruboscBezPretow();

  return { rodzaj: 'przebicie', co, wynik, rozciagane, As, mnozniki, dobranySladMm: naPolu.dobranySladMm, gruboscBezPretowMm, wykorzystanie: wynik.wykorzystanie };
}

export function przebiciePlyty(w: PoliczonaPlyta, prety: PretyWarstw): PrzebicieWMiejscu[] {
  const p = w.dokument;
  const kombinacje = kombinacjeSgn(p).map(({ mnozniki }) => mnozniki);
  const reakcja = reakcjePlyty(w);
  const slupy = p.podpory.filter((v): v is Slup => v.rodzaj === 'slup');
  const sily = p.obciazenia.filter((o): o is Sila => o.rodzaj === 'sila');
  let zapamietane: Reakcja | null = null;

  const odCiezaru: Reakcja = (id, mnozniki) => {
    zapamietane ??= reakcjePlyty(odSamegoCiezaru(w));

    return zapamietane(id, mnozniki);
  };

  const wartoscSily = (o: Sila, mnozniki: readonly number[]): number => o.P * (mnozniki[p.przypadki.findIndex((q) => q.id === o.przypadek)] ?? 0);

  const zeSlupow = slupy.map((podpora) => {
    const wprost = sily.filter((o) => wSlupie(o, podpora));
    const przypadki = kombinacje.map((mnozniki) => ({ V: reakcja(podpora.id, mnozniki) - wprost.reduce((s, o) => s + wartoscSily(o, mnozniki), 0), mnozniki }));
    const m: Miejsce = { co: { rodzaj: 'slup', podpora }, srodek: podpora, slad: podpora, przypadki, odCiezaru: (mnozniki) => odCiezaru(podpora.id, mnozniki) };

    return skrajne(przypadki).map((q) => wPrzypadku(p, prety, m, q));
  });

  const zSil = sily.map((obciazenie) => {
    const przypadki = kombinacje.map((mnozniki) => ({ V: wartoscSily(obciazenie, mnozniki), mnozniki }));
    const m = { co: { rodzaj: 'sila', obciazenie }, srodek: obciazenie, slad: obciazenie.slad ?? null, przypadki, odCiezaru: () => 0 } as const;
    const naPodporze = slupy.some((s) => wSlupie(obciazenie, s)) || naLinii(p, obciazenie);

    return skrajne(przypadki).map((q) => (naPodporze && q.V >= 0 ? docisk(p, m, q) : wPrzypadku(p, prety, m, q)));
  });

  return [...zeSlupow, ...zSil].flatMap((wPrzypadkach) => {
    const [pierwszy, ...reszta] = wPrzypadkach.filter((q) => q !== null);

    return pierwszy ? [reszta.reduce<PrzebicieWMiejscu>((naj, q) => (q.wykorzystanie > naj.wykorzystanie ? q : naj), pierwszy)] : [];
  });
}
