import { geometriaPrzekroju, geometriaSlupa, miejscaStrzemion, rozmiescPrety, wymiarySlupa, zbudujModel, type Projekt, type Stopa } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { rygielRamy } from '@strzemie/edycja/rygiel';
import { przekrojSlupa, zSlupem } from '@strzemie/edycja/slup';
import { modelStopy, zeStopaRamy } from '@strzemie/edycja/stopa';
import { pret } from '@strzemie/edycja/uklad';
import type { WidokZmiany } from '@strzemie/obrona';
import { obrysWSkali, strzemionaWSkali, utworzRzut } from '../przekroj/uklad.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export interface Kropka {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

export interface Wymiar {
  readonly pion: boolean;
  readonly od: number;
  readonly do: number;
}

export interface Figura {
  readonly szer: number;
  readonly wys: number;
  readonly beton: string;
  readonly strzemiona: string;
  readonly prety: string;
  readonly kropki: readonly Kropka[];
  readonly wymiary: readonly Wymiar[];
  readonly jednostka: 'mm' | 'm';
}

type Rysowany = Exclude<WidokZmiany, 'rama'>;

const prostokat = (x: number, y: number, szer: number, wys: number): string => `M${x} ${y}h${szer}v${wys}h${-szer}Z`;

const jestWMiejscu = ({ odX, doX }: { readonly odX: number; readonly doX: number }, x: number): boolean => odX <= x && x <= doX;

const srodekGrupy = (g: { readonly odX: number; readonly doX: number } | undefined): number => (g ? (g.odX + g.doX) / 2 : 0);

type Pret = Projekt['zbrojenie']['prety'][number];

const zmieniona = (a: Pret, b: Pret | undefined): boolean => a.liczba !== b?.liczba || a.srednica !== b.srednica;

function miejsceZmiany(przed: Projekt, warianty: readonly Projekt[]): number {
  const { prety } = przed.zbrojenie;

  return srodekGrupy(prety.find((g, i) => warianty.some((w) => zmieniona(g, w.zbrojenie.prety[i]))) ?? prety.find((g) => g.polozenie === 'gora') ?? prety[0]);
}

const projektRygla = (u: Uklad, id: string): Projekt => rygielRamy(u, id).poczatek;

function przekrojRygla(projekt: Projekt, x: number): Figura {
  const g = geometriaPrzekroju(projekt.przekroj);
  const { prety, otulina, strzemiona } = projekt.zbrojenie;
  const z = g.obrys.map((q) => q.z);
  const [lewa, szer] = [Math.max(...z), Math.max(...z) - Math.min(...z)];
  const r = utworzRzut({ skala: 1, x0: lewa, dol: g.h });
  const wPrzekroju = rozmiescPrety(projekt).flatMap((grupa, i) => (jestWMiejscu(wymagane(prety[i], 'pręt'), x) ? grupa : []));
  const tu = strzemiona.find((s) => jestWMiejscu(s, x)) ?? strzemiona[0];

  return {
    szer, wys: g.h, beton: obrysWSkali(g, r), strzemiona: tu ? strzemionaWSkali(g, r, otulina, tu.srednica) : '', prety: '',
    kropki: wPrzekroju.map((p) => ({ x: r.z(p.z), y: r.y(p.y), r: p.srednica / 2 })), wymiary: [{ pion: true, od: 0, do: g.h }, { pion: false, od: 0, do: szer }], jednostka: 'mm',
  };
}

const MM_W_M = 1000;

const WYSOKOSCI_NA_RYSUNKU = 4;

function rygielZBoku(projekt: Projekt): Figura {
  const { przekroj: { h }, belka, zbrojenie: { prety, otulina } } = projekt;
  const szer = Math.min(belka.dlugosc * MM_W_M, WYSOKOSCI_NA_RYSUNKU * h);
  const pionowe = miejscaStrzemion(zbudujModel(projekt)).flatMap((s) => s.x).map((x) => Math.round(x * MM_W_M)).filter((x) => x < szer).map((x) => `M${x} ${otulina}V${h - otulina}`);
  const naRysunku = rozmiescPrety(projekt).flatMap((grupa, i) => [...new Set(grupa.map((p) => p.y))].map((y) => ({ y: h - y, od: wymagane(prety[i], 'pręt').odX * MM_W_M, do: Math.min(wymagane(prety[i], 'pręt').doX * MM_W_M, szer) })));

  return {
    szer, wys: h, beton: `M${szer} 0H0V${h}H${szer}`, strzemiona: pionowe.join(''), prety: naRysunku.flatMap((q) => (q.od < q.do ? [`M${q.od} ${q.y}H${q.do}`] : [])).join(''),
    kropki: [], wymiary: [{ pion: true, od: 0, do: h }], jednostka: 'mm',
  };
}

function przekrojSlupaRamy(u: Uklad, id: string): Figura | null {
  const przekroj = przekrojSlupa(u, pret(u, id));

  if (przekroj?.ksztalt !== 'prostokat') return null;
  const { zbrojenie } = zSlupem(u, id).e;
  const g = geometriaSlupa({ przekroj, zbrojenie });
  const os = zbrojenie.otulina + zbrojenie.strzemiona.srednica / 2;

  return {
    szer: g.b, wys: g.h, beton: prostokat(0, 0, g.b, g.h), strzemiona: prostokat(os, os, g.b - 2 * os, g.h - 2 * os), prety: '',
    kropki: g.prety.map((p) => ({ x: g.b / 2 + p.z, y: g.h - p.y, r: p.srednica / 2 })), wymiary: [{ pion: true, od: 0, do: g.h }, { pion: false, od: 0, do: g.b }], jednostka: 'mm',
  };
}

const TRZON_MM = 400;

function stopaZBoku(u0: Uklad, wezel: string): Figura {
  const u = zeStopaRamy(u0, wezel);
  const model = modelStopy(wezel);
  const { stopnie, zbrojenie: { otulina } }: Pick<Stopa, 'stopnie' | 'zbrojenie'> = model.stopaZ(u).stopa;
  const c = wymiarySlupa(model.slupZ(u)).L * MM_W_M;
  const szer = Math.max(...stopnie.map((s) => s.L)) * MM_W_M;
  const wysokosc = stopnie.reduce((suma, s) => suma + s.h, 0) * MM_W_M;
  const wys = wysokosc + TRZON_MM;
  let spod = wys;

  const bryly = stopnie.map((s) => {
    spod -= s.h * MM_W_M;

    return prostokat((szer - s.L * MM_W_M) / 2, spod, s.L * MM_W_M, s.h * MM_W_M);
  });

  return {
    szer, wys, beton: [prostokat((szer - c) / 2, 0, c, TRZON_MM), ...bryly].join(''), strzemiona: '', prety: `M${otulina} ${wys - otulina}H${szer - otulina}`,
    kropki: [], wymiary: [{ pion: true, od: TRZON_MM, do: wys }, { pion: false, od: 0, do: szer }], jednostka: 'm',
  };
}

export function figury(widok: Rysowany, uklady: readonly Uklad[], id: string): readonly Figura[] {
  switch (widok) {
    case 'przekrojRygla': {
      const [przed, ...warianty] = uklady.map((u) => projektRygla(u, id));

      if (!przed) return [];
      const x = miejsceZmiany(przed, warianty);

      return [przed, ...warianty].map((p) => przekrojRygla(p, x));
    }

    case 'rygielZBoku': return uklady.map((u) => rygielZBoku(projektRygla(u, id)));
    case 'przekrojSlupa': return uklady.flatMap((u) => przekrojSlupaRamy(u, id) ?? []);
    case 'stopa': return uklady.map((u) => stopaZBoku(u, id));
    default: return widok satisfies never;
  }
}

export const PODPIS_PX = 52;

export interface Siatka {
  readonly kolumny: number;
  readonly wiersze: number;
  readonly skala: number;
}

const NA_WYMIARY = { lewo: 34, dol: 32 } as const;

const NAJWIEKSZA_SKALA = 0.42;

export const MARGINES_FIGURY = { ...NA_WYMIARY, brzeg: 6 } as const;

export function rozlozFigury(wszystkie: readonly Figura[], { szer, wys }: { readonly szer: number; readonly wys: number }, odstep: number): Siatka {
  const [najszersza, najwyzsza] = [Math.max(...wszystkie.map((f) => f.szer)), Math.max(...wszystkie.map((f) => f.wys))];
  const { lewo, dol, brzeg } = MARGINES_FIGURY;

  const uklady = Array.from({ length: wszystkie.length }, (_, i) => i + 1).map((kolumny): Siatka => {
    const wiersze = Math.ceil(wszystkie.length / kolumny);
    const pole = { szer: (szer - odstep * (kolumny - 1)) / kolumny - lewo - brzeg, wys: (wys - odstep * (wiersze - 1)) / wiersze - PODPIS_PX - dol - brzeg };

    return { kolumny, wiersze, skala: Math.min(pole.szer / najszersza, pole.wys / najwyzsza, NAJWIEKSZA_SKALA) };
  });

  return uklady.reduce((a, b) => (b.skala > a.skala ? b : a));
}
