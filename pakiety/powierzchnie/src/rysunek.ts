import {
  betonKlasy, DLUGOSC_HANDLOWA_MM, numerSztuki, PARAMETRY_PL, prosty, rysunekPlyty, stalGatunku, wDol10, zakotwieniePelne, zlozSpis,
  type OtworPlyty, type PasmoPretow, type Punkt2, type RysunekZbrojenia, type Sztuka,
} from '@strzemie/silnik';
import { pl } from '@strzemie/silnik/zapis';
import { podwojnePole, type Naroze, type Plyta, type Punkt } from './schemat.ts';
import { WARSTWY, type PretyNaMetr, type Warstwa } from './zbrojenie.ts';

type Os = 'x' | 'y';

type Odcinek = readonly [od: number, dokad: number];

const druga = (os: Os): Os => (os === 'x' ? 'y' : 'x');

function przeciecia(naroza: readonly Punkt[], wzdluz: Os, gdzie: number): number[] {
  const w = druga(wzdluz);

  return naroza.flatMap((a, i) => {
    const b = naroza[(i + 1) % naroza.length]!;

    return (a[w] <= gdzie) === (b[w] <= gdzie) ? [] : [a[wzdluz] + ((gdzie - a[w]) * (b[wzdluz] - a[wzdluz])) / (b[w] - a[w])];
  });
}

function wBetonieNaLinii({ obrys, otwory }: Pick<Plyta, 'obrys' | 'otwory'>, wzdluz: Os, gdzie: number): Odcinek[] {
  const granice = [
    ...przeciecia(obrys, wzdluz, gdzie),
    ...otwory.flatMap((o) => {
      if (o.ksztalt === 'wielokat') return przeciecia(o.naroza, wzdluz, gdzie);
      const pol = o.r ** 2 - (gdzie - o[druga(wzdluz)]) ** 2;

      return pol > 0 ? [o[wzdluz] - Math.sqrt(pol), o[wzdluz] + Math.sqrt(pol)] : [];
    }),
  ].toSorted((a, b) => a - b);

  return granice.flatMap((v, i) => (i % 2 === 0 && granice[i + 1] !== undefined ? [[v, granice[i + 1]!] as const] : []));
}

const wspolne = (a: readonly Odcinek[], b: readonly Odcinek[]): Odcinek[] => a.flatMap(([a0, a1]) => b.flatMap(([b0, b1]) => { const [od, dokad] = [Math.max(a0, b0), Math.min(a1, b1)];

  return dokad > od ? [[od, dokad] as const] : []; }));

const NAJKROTSZY_PRET = 200;

function podzielNaHandlowe(od: number, dokad: number, zaklad: number): Odcinek[] {
  const dlugosc = wDol10(dokad - od);

  if (dlugosc < NAJKROTSZY_PRET) return [];

  if (dlugosc <= DLUGOSC_HANDLOWA_MM) return [[od, od + dlugosc]];

  return [[od, od + DLUGOSC_HANDLOWA_MM], ...podzielNaHandlowe(od + DLUGOSC_HANDLOWA_MM - zaklad, dokad, zaklad)];
}

type PasmoBezNumeru = Omit<PasmoPretow, 'nr'> & { readonly sztuka: Sztuka };

interface Pret {
  readonly od: number;
  readonly do: number;
}

interface Pasmo {
  readonly prety: readonly Pret[];
  readonly nr: number;
}

const taSamaDlugosc = (a: Pret, b: Pret): boolean => Math.abs(a.od - b.od) < 1 && Math.abs(a.do - b.do) < 1;

const NAJWIEKSZY_SKOK_ROZSTAWOW = 6;

const wSkosie = (a: Pret, b: Pret, rozstaw: number): boolean => a.od < b.do && b.od < a.do && Math.max(Math.abs(a.od - b.od), Math.abs(a.do - b.do)) <= NAJWIEKSZY_SKOK_ROZSTAWOW * rozstaw;

const zmienne = ({ prety }: Pasmo): boolean => prety.length === 1 || !taSamaDlugosc(prety[0]!, prety[1]!);

function zlozPasma(rzedy: readonly (readonly Pret[])[], pasuje: (p: Pasmo, q: Pret) => boolean): Pasmo[] {
  const gotowe: Pasmo[] = [];
  let otwarte: readonly Pasmo[] = [];

  for (const [nr, rzad] of rzedy.entries()) {
    const wziete = new Set<Pasmo>();

    const nowe = rzad.map((pret): Pasmo => {
      const p = otwarte.find((q) => !wziete.has(q) && pasuje(q, pret));

      if (p) wziete.add(p);

      return { prety: [...(p?.prety ?? []), pret], nr };
    });

    gotowe.push(...otwarte.filter((p) => !wziete.has(p)));
    otwarte = nowe;
  }

  return [...gotowe, ...otwarte];
}

function polaczSkosne(rowne: readonly Pasmo[], rozstaw: number): Pasmo[] {
  const pojedyncze = rowne.filter((p) => p.prety.length === 1);
  const rzedy = Array.from({ length: 1 + Math.max(-1, ...pojedyncze.map((p) => p.nr)) }, (_, nr) => pojedyncze.flatMap((p) => (p.nr === nr ? p.prety : [])));

  return [...rowne.filter((p) => p.prety.length > 1), ...zlozPasma(rzedy, (p, q) => wSkosie(p.prety.at(-1)!, q, rozstaw))];
}

const srednia = (liczby: readonly number[]): number => liczby.reduce((s, v) => s + v, 0) / liczby.length;

export function pasmaPretow(p: Pick<Plyta, 'obrys' | 'otwory' | 'zbrojenie' | 'materialy' | 'parametry'>, kierunek: Os, { srednica, rozstaw }: Pick<PretyNaMetr, 'srednica' | 'rozstaw'>): PasmoBezNumeru[] {
  const { zbrojenie: { otulina }, materialy } = p;
  const poprzek = p.obrys.map((v) => v[druga(kierunek)] * 1000);
  const odKrawedzi = otulina + srednica / 2;
  const [a, b] = [Math.min(...poprzek) + odKrawedzi, Math.max(...poprzek) - odKrawedzi];
  const ile = Math.max(1, Math.ceil((b - a) / rozstaw - 1e-9));
  const { zaklad } = zakotwieniePelne({ beton: betonKlasy(materialy.beton), stal: stalGatunku(materialy.stal), parametry: { ...PARAMETRY_PL, ...p.parametry } }, srednica);
  const gdzie = (nr: number): number => a + ((b - a) * nr) / ile;

  const rzedy = Array.from({ length: ile + 1 }, (_, nr): Pret[] => {
    const [dol, os, gora] = [-1, 0, 1].map((s) => wBetonieNaLinii(p, kierunek, (gdzie(nr) + s * (odKrawedzi - 0.01)) / 1000)) as [Odcinek[], Odcinek[], Odcinek[]];

    return wspolne(wspolne(dol, os), gora).flatMap(([od, dokad]) => podzielNaHandlowe(od * 1000 + otulina, dokad * 1000 - otulina, zaklad)).map(([od, dokad]) => ({ od, do: dokad }));
  });

  return polaczSkosne(zlozPasma(rzedy, (q, pret) => taSamaDlugosc(q.prety[0]!, pret)), rozstaw).map((pasmo): PasmoBezNumeru => {
    const { prety, nr } = pasmo;
    const dlugosci = prety.map((q) => wDol10(q.do - q.od));
    const [pret, skosne] = [prety[(prety.length - 1) >> 1]!, prety.length > 1 && zmienne(pasmo)];
    const [od, dokad] = [Math.max(...prety.map((q) => q.od)), Math.min(...prety.map((q) => q.do))];

    return {
      kierunek, od: pret.od, do: pret.do, pierwszy: gdzie(nr - prety.length + 1), ostatni: gdzie(nr), liczba: prety.length, rozstaw, ...(skosne && { wspolne: od < dokad ? [od, dokad] : [pret.od, pret.do] }),
      sztuka: { rodzaj: 'pret', srednica, gatunek: materialy.stal, ksztalt: prosty(skosne ? srednia(dlugosci) : dlugosci[0]!, srednica), ...(skosne && { zmienna: [Math.min(...dlugosci), Math.max(...dlugosci)] }) },
    };
  });
}

const naMm = ({ x, y }: Punkt): Punkt2 => [x * 1000, y * 1000];

const OD_KRAWEDZI_PODPORY = 0.1;

function krawedzPodpory(naroza: readonly Naroze[], id: string, od: number | undefined, dokad: number | undefined): (readonly [Punkt2, Punkt2])[] {
  const i = naroza.findIndex((v) => v.id === id);

  if (i < 0) return [];
  const [a, b] = [naroza[i]!, naroza[(i + 1) % naroza.length]!];
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  const naZewnatrz = (podwojnePole(naroza) > 0 ? OD_KRAWEDZI_PODPORY : -OD_KRAWEDZI_PODPORY) / L;
  const w = (s: number): Punkt2 => naMm({ x: a.x + ((b.x - a.x) * s) / L + (b.y - a.y) * naZewnatrz, y: a.y + ((b.y - a.y) * s) / L - (b.x - a.x) * naZewnatrz });

  return [[w(od ?? 0), w(dokad ?? L)]];
}

const NAZWA_WARSTWY: Record<Warstwa, string> = { dolX: 'dołem wzdłuż x', dolY: 'dołem wzdłuż y', goraX: 'górą wzdłuż x', goraY: 'górą wzdłuż y' };

export function rysunekPlytyZSiatki(p: Plyta, prety: Record<Warstwa, PretyNaMetr | 'zaGesto' | null>): RysunekZbrojenia {
  const pasma = WARSTWY.flatMap((warstwa) => { const w = prety[warstwa];

    return w === null || w === 'zaGesto' ? [] : pasmaPretow(p, warstwa.endsWith('X') ? 'x' : 'y', w).map((q) => ({ ...q, warstwa })); });

  const spis = zlozSpis(pasma.map(({ sztuka, liczba }) => ({ ...sztuka, liczba })));
  const wWarstwie = (od: 'dol' | 'gora'): PasmoPretow[] => pasma.filter((q) => q.warstwa.startsWith(od)).map((q) => ({ ...q, nr: numerSztuki(spis, q.sztuka) }));
  const naroza = [p.obrys, ...p.otwory.flatMap((o) => (o.ksztalt === 'wielokat' ? [o.naroza] : []))];
  const zaGesto = WARSTWY.filter((w) => prety[w] === 'zaGesto');

  return rysunekPlyty({
    nazwa: p.nazwa, spis, materialy: `Beton ${p.materialy.beton}, stal ${p.materialy.stal}, otulina ${pl(p.zbrojenie.otulina)} mm, grubość ${pl(p.grubosc)} mm`,
    obrys: p.obrys.map(naMm), otwory: p.otwory.map((o): OtworPlyty => (o.ksztalt === 'wielokat' ? { naroza: o.naroza.map(naMm) } : { srodek: naMm(o), r: o.r * 1000 })),
    podpory: p.podpory.flatMap((s) => (s.rodzaj === 'krawedz' ? naroza.flatMap((n) => krawedzPodpory(n, s.krawedz, s.od, s.do)) : s.rodzaj === 'linia' ? [[naMm(s.a), naMm(s.b)] as const] : [])),
    slupy: p.podpory.flatMap((s) => (s.rodzaj === 'slup' ? [([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([i, j]): Punkt2 => [s.x * 1000 + (i * s.a) / 2, s.y * 1000 + (j * s.b) / 2])] : [])),
    osie: { x: naroza.flat().map((v) => v.x * 1000), y: naroza.flat().map((v) => v.y * 1000) },
    warstwy: [{ id: 'dol', nazwa: 'Pręty dolne', pasma: wWarstwie('dol') }, { id: 'gora', nazwa: 'Pręty górne', pasma: wWarstwie('gora') }],
    uwagi: [
      'Pręty są takie same na całej płycie i dobrane na jej największy moment. Zagęszczenia nad słupami, prętów wzdłuż swobodnych krawędzi i wokół otworów na rysunku nie ma.',
      ...(zaGesto.length > 0 ? [`Prętów ${zaGesto.map((w) => NAZWA_WARSTWY[w]).join(' i ')} na rysunku nie ma, bo tą średnicą musiałyby stać za gęsto.`] : []),
    ],
  });
}
