/**
 * Pręt w ręku. Pociągnięty wzdłuż boku zostaje pod palcem, a reszta rzędu ustawia się co tyle samo: bliżej naroża prętów jest więcej, dalej mniej.
 * Z naroża wyciąga się nowe. W poprzek boku zmienia się średnica: na zewnątrz rośnie. Boki, które były takie same, zostają takie same.
 */
import type { GeometriaSlupa, PretSlupa, PretySlupa } from '@strzemie/silnik';
import { SREDNICE } from '@strzemie/edycja/slup';

type Boki = Extract<PretySlupa, { uklad: 'boki' }>;
export interface Ruch {
  prety: PretySlupa;
  geometria: GeometriaSlupa;
  pret: PretSlupa;
  /** Co zmienia ten gest. Rozstrzyga pierwszy wyraźny ruch, więc drżąca ręka nie przełącza między nimi. */
  os: 'srednica' | 'wzdluzB' | 'wzdluzH' | 'okrag' | null;
}

const NAJWIECEJ_W_RZEDZIE = 8;
const NAJWIECEJ_NA_OKREGU = 24;
/** Krótszy ruch niczego jeszcze nie znaczy, px. */
const PROG = 6;
/** Co tyle pikseli następna średnica. */
const NA_SREDNICE = 16;
const przytnij = (v: number, a: number, b: number): number => Math.min(Math.max(v, a), b);

/** Ile prętów zmieści się na tej długości z odstępem, który przepuści beton. */
const zmiesci = (L: number, fi: number, najwiecej: number): number => Math.max(2, Math.min(najwiecej, Math.floor(L / (fi + Math.max(fi, 20)) + 1e-9) + 1));

function zeSrednica(p: PretySlupa, bok: PretSlupa['bok'], d: number): PretySlupa {
  if (p.uklad === 'okrag') return { ...p, srednica: d };
  const wszystkie = new Set([p.dol, p.gora, ...(p.przod.liczba ? [p.przod] : []), ...(p.tyl.liczba ? [p.tyl] : [])].map((q) => q.srednica));
  const z = (q: { liczba: number; srednica: number }) => ({ ...q, srednica: d });
  if (wszystkie.size === 1) return { uklad: 'boki', dol: z(p.dol), gora: z(p.gora), przod: z(p.przod), tyl: z(p.tyl) };
  return bok === 'dol' || bok === 'gora' ? { ...p, dol: z(p.dol), gora: z(p.gora) } : { ...p, przod: z(p.przod), tyl: z(p.tyl) };
}

const PRZECIWNY = { dol: 'gora', gora: 'dol', przod: 'tyl', tyl: 'przod' } as const;
function zLiczba(p: Boki, bok: keyof typeof PRZECIWNY, liczba: number): Boki {
  const drugi = PRZECIWNY[bok];
  const takieSame = p[bok].liczba === p[drugi].liczba && p[bok].srednica === p[drugi].srednica;
  // Bok, na którym nie było prętów, dostaje takie jak reszta.
  const srednica = p[bok].liczba === 0 ? p.dol.srednica : p[bok].srednica;
  return { ...p, [bok]: { liczba, srednica }, ...(takieSame && { [drugi]: { liczba, srednica } }) };
}

const najblizszaSrednica = (d: number): number => SREDNICE.reduce((naj, _, i) => (Math.abs(SREDNICE[i]! - d) < Math.abs(SREDNICE[naj]! - d) ? i : naj), 0);

/** @param dy @param dz ruch w osiach przekroju, mm, @param naPiksel ile milimetrów ma piksel. null = za wcześnie, żeby coś zmieniać */
export function poRuchu(r: Ruch, dy: number, dz: number, naPiksel: number): PretySlupa | null {
  const { prety, geometria: g, pret } = r;
  const [y0, z0] = [pret.y - g.h / 2, pret.z];
  if (r.os === null && Math.hypot(dy, dz) < PROG * naPiksel) return null;
  const sredni = (naZewnatrz: number) => zeSrednica(prety, pret.bok, SREDNICE[przytnij(najblizszaSrednica(pret.srednica) + Math.round(naZewnatrz / (NA_SREDNICE * naPiksel)), 0, SREDNICE.length - 1)]!);

  if (prety.uklad === 'okrag') {
    const promien = Math.hypot(y0, z0);
    const [ry, rz] = [y0 / promien, z0 / promien];
    const [naZewnatrz, wzdluz] = [dy * ry + dz * rz, -dy * rz + dz * ry];
    r.os ??= Math.abs(wzdluz) >= Math.abs(naZewnatrz) ? 'okrag' : 'srednica';
    if (r.os === 'srednica') return sredni(naZewnatrz);
    const najwiecej = Math.max(4, Math.min(NAJWIECEJ_NA_OKREGU, Math.floor((2 * Math.PI * promien) / (pret.srednica + Math.max(pret.srednica, 20)))));
    const nr = g.prety.indexOf(pret);
    const odPierwszego = Math.min(nr, prety.liczba - nr);
    if (odPierwszego === 0) return { ...prety, liczba: Math.round(prety.liczba + przytnij(Math.abs(wzdluz) / (Math.PI * promien), 0, 1) * (najwiecej - prety.liczba)) };
    // Kąt od pierwszego pręta, po tej stronie, po której stoi chwycony.
    const kat = przytnij(Math.abs(Math.atan2(z0 + dz, -(y0 + dy))), 0.05, Math.PI);
    return { ...prety, liczba: przytnij(Math.round((2 * Math.PI * odPierwszego) / kat), 4, najwiecej) };
  }

  const [wy, wz] = [Math.sign(y0) || 1, Math.sign(z0) || 1];
  const [naY, naZ] = [wy * dy, wz * dz];
  const naKrotkim = pret.bok === 'dol' || pret.bok === 'gora';
  if (r.os === null) {
    if (pret.narozny) r.os = naY < 0 && Math.abs(naY) > 1.5 * Math.abs(naZ) ? 'wzdluzH' : naZ < 0 && Math.abs(naZ) > 1.5 * Math.abs(naY) ? 'wzdluzB' : 'srednica';
    else r.os = (naKrotkim ? Math.abs(dz) >= Math.abs(dy) : Math.abs(dy) >= Math.abs(dz)) ? (naKrotkim ? 'wzdluzB' : 'wzdluzH') : 'srednica';
  }
  if (r.os === 'srednica') return sredni(pret.narozny ? (naY + naZ) / Math.SQRT2 : naKrotkim ? naY : naZ);

  const wzdluzB = r.os === 'wzdluzB';
  const bok = wzdluzB ? (wy > 0 ? 'gora' : 'dol') : wz > 0 ? 'przod' : 'tyl';
  // Rzędy na bokach h liczą się w zbrojeniu bez naroży, a w ręku razem z nimi.
  const ile = wzdluzB ? prety[bok].liczba : prety[bok].liczba + 2;
  const naroza = g.prety.filter((q) => q.narozny);
  const konce = wzdluzB ? naroza.filter((q) => (q.bok === 'gora') === (wy > 0)).map((q) => q.z) : naroza.map((q) => q.y - g.h / 2);
  const [od, dokad] = [Math.min(...konce), Math.max(...konce)];
  const L = dokad - od;
  const najwiecej = zmiesci(L, pret.srednica, NAJWIECEJ_W_RZEDZIE);
  let nowa: number;
  if (pret.narozny) nowa = Math.round(ile + przytnij(-(wzdluzB ? naZ : naY) / L, 0, 1) * (najwiecej - ile));
  else {
    const start = wzdluzB ? z0 : y0;
    const odPoczatku = start - od <= dokad - start;
    // Pręt trzyma się naroża, od którego stoi bliżej, i mierzy od niego odstęp.
    const nr = Math.max(1, Math.round(((odPoczatku ? start - od : dokad - start) / L) * (ile - 1)));
    const teraz = start + (wzdluzB ? dz : dy);
    const odNaroza = przytnij(odPoczatku ? teraz - od : dokad - teraz, 1, L);
    nowa = Math.round((L * nr) / odNaroza) + 1;
  }
  nowa = przytnij(nowa, 2, najwiecej);
  return zLiczba(prety, bok, wzdluzB ? nowa : nowa - 2);
}

/** To samo z klawiatury: strzałki w bok to liczba na dłuższym boku h, z Shift na boku b, a w górę i w dół średnica. */
export function zKlawisza(p: PretySlupa, pret: PretSlupa, klawisz: string, shift: boolean): PretySlupa | null {
  const o = klawisz === 'ArrowRight' || klawisz === 'ArrowUp' ? 1 : klawisz === 'ArrowLeft' || klawisz === 'ArrowDown' ? -1 : 0;
  if (o === 0) return null;
  if (klawisz === 'ArrowUp' || klawisz === 'ArrowDown') return zeSrednica(p, pret.bok, SREDNICE[przytnij(najblizszaSrednica(pret.srednica) + o, 0, SREDNICE.length - 1)]!);
  if (p.uklad === 'okrag') return { ...p, liczba: przytnij(p.liczba + o, 4, NAJWIECEJ_NA_OKREGU) };
  const bok = shift ? 'dol' : 'przod';
  return zLiczba(p, bok, przytnij(p[bok].liczba + o, shift ? 2 : 0, shift ? NAJWIECEJ_W_RZEDZIE : NAJWIECEJ_W_RZEDZIE - 2));
}
