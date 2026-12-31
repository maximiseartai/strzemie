/** Gdzie trafi koniec pręta. Zawsze w tej kolejności: węzeł, oś, skrzyżowanie, pręt, linia innego węzła, siatka. */
import type { Uklad } from '@strzemie/uklady';
import { glebia, naPlaszczyznie, naWprost, rzut, zUkosa, type Kamera, type Px } from '../kamera/rzut.ts';
import { konce, linie, miedzy, odleglosc, OSIE, skrzyzowania, type Os, type Punkt, type Skrzyzowanie } from '@strzemie/edycja/uklad';
import { naKierunkuPreta, spodekProstopadlej, ukosneWzgledem } from './kierunki.ts';
import { krokSiatki as krokWidoczny, pikseliNaPlaszczyznie } from '../siatka/linie.ts';
import { useSiatka } from '../siatka/stan.ts';
import { polozeniaOsi, type OsieKonstrukcyjne } from './osie.ts';
import type { Cel } from './stan.ts';

/** Promień chwytania węzła, px. Palec jest grubszy od kursora. */
export const promien = (dotyk: boolean): number => (dotyk ? 26 : 14);
const NA_PRET = 0.7;
const SRODEK_PRETA = 12;
const LINIA = 8;

const OS_KONSTRUKCYJNA = 12;
const NA_OS = { mysz: 16, dotyk: 26 } as const;

export const krokSiatki = (pikseliNaMetr: number, dotyk: boolean): number => krokWidoczny(pikseliNaMetr, { podany: useSiatka.getState().rozstaw, dotyk });

const doKroku = (v: number, krok: number): number => Math.round(Math.round(v / krok) * krok * 1000) / 1000 + 0;
const px = (a: Px, b: Px): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Najbliższy węzeł. Z dwóch, które się zasłaniają, wygrywa bliższy patrzącemu. */
export function wezelPod(u: Uklad, k: Kamera, gdzie: Px, r: number, bez?: string): string | null {
  const E = rzut(k);
  let naj: { id: string; d: number } | null = null;
  for (const w of u.wezly) {
    if (w.id === bez) continue;
    const d = px(E(w), gdzie);
    if (d < r && (!naj || d - 0.01 * glebia(k, w) < naj.d)) naj = { id: w.id, d: d - 0.01 * glebia(k, w) };
  }
  return naj?.id ?? null;
}

/** Najbliższy pręt i miejsce na nim, od 0 do 1. */
export function pretPod(u: Uklad, k: Kamera, gdzie: Px, r: number): { id: string; t: number } | null {
  const E = rzut(k);
  let naj: { id: string; t: number; d: number } | null = null;
  for (const p of u.prety) {
    const [a, b] = konce(u, p).map(E) as [Px, Px];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const L2 = dx * dx + dy * dy;
    if (L2 < 1) continue;
    const t = Math.min(Math.max(((gdzie[0] - a[0]) * dx + (gdzie[1] - a[1]) * dy) / L2, 0), 1);
    const d = px([a[0] + dx * t, a[1] + dy * t], gdzie);
    if (d < r && (!naj || d < naj.d)) naj = { id: p.id, t, d };
  }
  return naj && { id: naj.id, t: naj.t };
}

export function skrzyzowaniePod(u: Uklad, k: Kamera, gdzie: Px, r: number): Skrzyzowanie | null {
  const E = rzut(k);
  return skrzyzowania(u).map((s) => ({ s, d: px(E(s.miejsce), gdzie) })).filter(({ d }) => d < r).sort((a, b) => a.d - b.d)[0]?.s ?? null;
}

/** Punkt na pręcie: środek ma pierwszeństwo, potem krok siatki liczony od początku pręta. */
export function naPrecieCo(u: Uklad, k: Kamera, { id, t }: { id: string; t: number }, krok: number): Cel & { t: number } {
  const p = u.prety.find((q) => q.id === id)!;
  const [a, b] = konce(u, p);
  const L = odleglosc(a, b);
  const srodek = Math.abs(t - 0.5) * L * k.s < SRODEK_PRETA;
  const miejsce = srodek ? 0.5 : Math.min(Math.max(doKroku(t * L, krok) / L, 0), 1);
  return { ...miedzy(a, b, miejsce), pret: id, t: miejsce, ...(srodek && { srodek }) };
}

export interface Warunki {
  dotyk: boolean;
  /** Początek pręta. Bez niego szukamy pierwszego punktu. */
  od: Punkt & { wezel?: string } | null;
  /** Węzeł, który sam jest w ręku. */
  bez?: string;
  blokada: Os | null;
  plaszczyzna: Os | null;
  poziom: Punkt;
  osie?: OsieKonstrukcyjne | null;
}

/** Na czym leży punkt, gdy kursor niczego nie złapał: na wybranej płaszczyźnie, a bez wyboru na podłodze, dopóki pręt zaczyna się na niej, i dalej na tej najbardziej na wprost. */
export function plaszczyznaRobocza(u: Uklad, k: Kamera, { od, plaszczyzna }: Pick<Warunki, 'od' | 'plaszczyzna'>): Os {
  if (zUkosa(k) && plaszczyzna) return plaszczyzna;

  if (!zUkosa(k) || k.el <= 0.1) return naWprost(k);

  return !od || od.y <= poziomPodlogi(u, od) ? 'y' : naWprost(k);
}

const poziomPodlogi = (u: Uklad, od: Punkt): number => (linie(u, 'y')[0] ?? od.y) + 1e-3;
export function poziomRoboczy(u: Uklad, k: Kamera, os: Os, { od, plaszczyzna, poziom }: Pick<Warunki, 'od' | 'plaszczyzna' | 'poziom'>): number {
  if (od) return od[os];
  if (zUkosa(k)) return plaszczyzna === os ? poziom[os] : os === 'y' ? 0 : (linie(u, os).at(-1) ?? 0);
  // Z boku rysuje się na najbliższej ramie.
  return linie(u, os).at(os === 'y' ? 0 : -1) ?? 0;
}

export function traf(u: Uklad, k: Kamera, gdzie: Px, w: Warunki): Cel | null {
  const { od, dotyk, bez, blokada, osie = null } = w;
  const r = promien(dotyk);
  const krok = krokSiatki(k.s, dotyk);
  const id = wezelPod(u, k, gdzie, r, bez);
  if (id !== null && !(blokada && od)) return { ...punktWezla(u, id), wezel: id };
  if (od && (zUkosa(k) || blokada)) {
    const naOsi = prowadnica(u, k, gdzie, { od, blokada, dotyk, osie });
    if (naOsi) return naOsi;
  }
  const skrzyz = skrzyzowaniePod(u, k, gdzie, r);
  if (skrzyz) return { ...skrzyz.miejsce, pret: skrzyz.prety[0] };
  const p = bez === undefined ? pretPod(u, k, gdzie, r * NA_PRET) : pretPod({ ...u, prety: u.prety.filter((q) => q.od !== bez && q.do !== bez) }, k, gdzie, r * NA_PRET);
  if (p) {
    const spodek = od && spodekPodKursorem(u, k, od, p);

    if (spodek) return spodek;

    const { t: _, ...cel } = naPrecieCo(u, k, p, krok);
    if (!od || odleglosc(cel, od) > 0.01) return cel;
  }
  const os = plaszczyznaRobocza(u, k, w);
  const g = naPlaszczyznie(k, gdzie, os, poziomRoboczy(u, k, os, w));
  if (!g) return null;
  const krokNaPlaszczyznie = krokSiatki(pikseliNaPlaszczyznie(k, os), dotyk);
  const wynik: Cel = { ...g };
  const rowno: Partial<Punkt> = {};
  for (const q of OSIE) {
    if (q === os) continue;

    const osiowa = polozeniaOsi(osie, q).find((v) => Math.abs(v - g[q]) * k.s < OS_KONSTRUKCYJNA);

    if (osiowa !== undefined) {
      wynik[q] = osiowa;
      continue;
    }

    const linia = linie(bez === undefined ? u : { wezly: u.wezly.filter((v) => v.id !== bez) }, q).find((v) => Math.abs(v - g[q]) * k.s < LINIA);
    const siatka = doKroku(g[q], krokNaPlaszczyznie);
    wynik[q] = linia !== undefined && Math.abs(linia - g[q]) <= Math.abs(siatka - g[q]) + 1e-9 ? linia : siatka;
    if (linia !== undefined && wynik[q] === linia) rowno[q] = linia;
  }
  const stoi = u.wezly.find((v) => v.id !== bez && odleglosc(v, wynik) < 1e-3);

  if (stoi) return { ...punktWezla(u, stoi.id), wezel: stoi.id };

  if (od && bez === undefined) {
    const kierunek = naKierunkuPreta(u, k, gdzie, { od, naPlaszczyznie: g, os, krok: krokNaPlaszczyznie });

    if (kierunek && kierunek.odKursora < px(rzut(k)(wynik), gdzie)) return { ...kierunek.miejsce, wzgledem: kierunek.wzgledem };
  }

  const wzgledem = od && ukosneWzgledem(u, od, wynik);

  return { ...wynik, ...(Object.keys(rowno).length > 0 && { rowno }), ...(wzgledem && { wzgledem }) };
}

function spodekPodKursorem(u: Uklad, k: Kamera, od: Punkt, { id, t }: { id: string; t: number }): Cel | null {
  const spodek = spodekProstopadlej(u, od, id);

  if (spodek === null) return null;

  const [a, b] = konce(u, u.prety.find((q) => q.id === id)!);
  const [L, s] = [odleglosc(a, b) * k.s, miedzy(a, b, spodek)];
  const srodekBlizej = Math.abs(t - 0.5) < Math.abs(t - spodek);

  if (Math.abs(t - spodek) * L > SRODEK_PRETA || srodekBlizej) return null;

  return { ...s, pret: id, wzgledem: { jak: 'prostopadle', pret: id } };
}

export function punktWezla({ wezly }: Uklad, id: string): Punkt {
  const { x, y, z } = wezly.find((w) => w.id === id)!;
  return { x, y, z };
}

/** Trzecia oś bez przełączania płaszczyzny: kursor blisko jednej z trzech prowadnic trzyma się jej. */
function prowadnica(u: Uklad, k: Kamera, gdzie: Px, { od, blokada, dotyk, osie }: { od: Punkt } & Pick<Warunki, 'blokada' | 'dotyk' | 'osie'>): Cel | null {
  const E = rzut(k);
  const o = E(od);
  let naj: { os: Os; v: number; d: number; naMetr: number } | null = null;
  for (const os of blokada ? [blokada] : OSIE) {
    const e = E({ ...od, [os]: od[os] + 1 });
    const [dx, dy] = [e[0] - o[0], e[1] - o[1]];
    const naMetr = Math.hypot(dx, dy);
    if (naMetr < 4) continue;
    const v = ((gdzie[0] - o[0]) * dx + (gdzie[1] - o[1]) * dy) / naMetr ** 2;
    const d = Math.abs((gdzie[0] - o[0]) * dy - (gdzie[1] - o[1]) * dx) / naMetr;
    if ((blokada || d < (dotyk ? NA_OS.dotyk : NA_OS.mysz)) && (!naj || d < naj.d)) naj = { os, v, d, naMetr };
  }
  if (!naj) return null;
  const { os, v, naMetr } = naj;

  const wzor = [...polozeniaOsi(osie, os), ...linie(u, os)].find((q) => Math.abs(q - od[os] - v) * naMetr < LINIA && Math.abs(q - od[os]) > 1e-3);
  return { x: od.x, y: od.y, z: od.z, [os]: wzor ?? doKroku(od[os] + v, krokSiatki(naMetr, dotyk)), os, ...(wzor !== undefined && { rowno: { [os]: wzor } }) };
}
