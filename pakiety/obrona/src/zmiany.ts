import type { Projekt } from '@strzemie/silnik';
import type { ElementStopa, Uklad } from '@strzemie/uklady';
import { rygielRamy } from '@strzemie/edycja/rygiel';
import { przekrojSlupa, ustawPrzekroj, zmienZbrojenie, zPretami, zSlupem } from '@strzemie/edycja/slup';
import { zeStopaRamy } from '@strzemie/edycja/stopa';
import { pret } from '@strzemie/edycja/uklad';
import { Zadana, type Zmieniony } from './zdanie.ts';

export type Grupa = Projekt['zbrojenie']['prety'][number];

const PRAWIE_TYLE_SAMO = 0.1;

const poleGrupy = ({ liczba, srednica }: Pick<Grupa, 'liczba' | 'srednica'>): number => liczba * srednica ** 2;

const SREDNICE = [12, 16, 20, 25, 28, 32] as const;

const zmienRygiel = (u: Uklad, id: string, f: (p: Projekt) => Projekt): Uklad => {
  const r = rygielRamy(u, id);

  return r.doUkladu(f(r.poczatek));
};

export const rygiel = (u: Uklad, id: string): Projekt => rygielRamy(u, id).poczatek;

const GESTO_MM = 100;

const RZADKO_MM = 200;

const GRANICA_MM = 150;

export function inneStrzemiona(u: Uklad, id: string): Zmieniony {
  const { strzemiona } = rygiel(u, id).zbrojenie;
  const najrzadziej = Math.max(...strzemiona.map((s) => s.rozstaw));

  return Zadana.liczba(najrzadziej > GRANICA_MM ? GESTO_MM : RZADKO_MM, 'mm', (rozstaw) => zmienRygiel(u, id, (p) => ({
    ...p, zbrojenie: { ...p.zbrojenie, strzemiona: p.zbrojenie.strzemiona.map((s) => ({ ...s, rozstaw })) },
  })));
}

const zGrupa = (p: Projekt, id: string, zmiana: Partial<Grupa>): Projekt => ({ ...p, zbrojenie: { ...p.zbrojenie, prety: p.zbrojenie.prety.map((g) => (g.id === id ? { ...g, ...zmiana } : g)) } });

export const grupaPretow = (u: Uklad, id: string, polozenie: 'dol' | 'gora'): Grupa | null => rygiel(u, id).zbrojenie.prety.find((g) => g.polozenie === polozenie) ?? null;

export const jedenPretWiecej = (u: Uklad, id: string, g: Grupa): Zmieniony => Zadana.prety({ liczba: g.liczba + 1, srednica: g.srednica }, (nowe) => zmienRygiel(u, id, (p) => zGrupa(p, g.id, nowe)));

export function cienszePrety(u: Uklad, id: string, g: Grupa): Zmieniony | null {
  const srednica = SREDNICE.findLast((s) => s < g.srednica);

  if (srednica === undefined) return null;
  const nowe = { liczba: Math.round(poleGrupy(g) / srednica ** 2), srednica };

  if (Math.abs(poleGrupy(nowe) / poleGrupy(g) - 1) > PRAWIE_TYLE_SAMO) return null;

  return Zadana.prety(nowe, (prety) => zmienRygiel(u, id, (p) => zGrupa(p, g.id, prety)));
}

const O_ILE_MM = 100;

const zPretamiRygla = (u: Uklad, id: string, zbrojenie: Projekt['zbrojenie']): Uklad => zmienRygiel(u, id, (p) => ({ ...p, zbrojenie }));

export function innaWysokosc(u: Uklad, id: string, znak: 1 | -1): Zmieniony | null {
  const { przekroj, zbrojenie } = rygiel(u, id);

  if (!('h' in przekroj)) return null;

  return Zadana.liczba(przekroj.h + znak * O_ILE_MM, 'mm', (h) => zPretamiRygla(zmienRygiel(u, id, (p) => ({ ...p, przekroj: { ...przekroj, h } })), id, zbrojenie));
}

const MOCNIEJSZY = { 'C20/25': 'C30/37', 'C25/30': 'C35/45', 'C30/37': 'C40/50', 'C35/45': 'C45/55', 'C40/50': 'C50/60' } as const;

const maMocniejszy = (k: string): k is keyof typeof MOCNIEJSZY => k in MOCNIEJSZY;

export function mocniejszyBeton(u: Uklad, id: string): Zmieniony | null {
  const { beton } = rygiel(u, id).materialy;

  return maMocniejszy(beton) ? Zadana.beton(MOCNIEJSZY[beton], (k) => zmienRygiel(u, id, (p) => ({ ...p, materialy: { ...p.materialy, beton: k } }))) : null;
}

export function cienszePretySlupa(u0: Uklad, id: string): Zmieniony | null {
  const przekroj = przekrojSlupa(u0, pret(u0, id));

  if (!przekroj) return null;
  const { u, e: { zbrojenie: { prety } } } = zSlupem(u0, id);

  if (prety.uklad !== 'boki') return null;
  const srednica = SREDNICE.findLast((s) => s < prety.dol.srednica);

  if (srednica === undefined) return null;
  const { dol, gora, przod, tyl } = prety;

  return Zadana.liczba(srednica, 'mm', (s) => zmienZbrojenie(u, id, (z) => zPretami(przekroj, z, { ...prety, dol: { ...dol, srednica: s }, gora: { ...gora, srednica: s }, przod: { ...przod, srednica: s }, tyl: { ...tyl, srednica: s } })));
}

export function wyzszySlup(u: Uklad, id: string): Zmieniony | null {
  const s = przekrojSlupa(u, pret(u, id));

  return s?.ksztalt === 'prostokat' ? Zadana.liczba(s.h + O_ILE_MM, 'mm', (h) => zmienZbrojenie(ustawPrzekroj(u, id, { ...s, h }), id, () => zSlupem(u, id).e.zbrojenie)) : null;
}

const PRZEGUB = { x: 'zablokowany', y: 'zablokowany', z: 'zablokowany', wokolX: 'wolny', wokolY: 'wolny', wokolZ: 'wolny' } as const;

export function naPrzegubach(u: Uklad): Uklad {
  return { ...u, wezly: u.wezly.map((w) => (w.podpora ? { ...w, podpora: { ...w.podpora, wiezy: PRZEGUB } } : w)) };
}

export const jestUtwierdzony = (u: Uklad, wezel: string): boolean => u.wezly.find((w) => w.id === wezel)?.podpora?.wiezy.wokolZ === 'zablokowany';

const zmienStope = (u0: Uklad, wezel: string, f: (s: ElementStopa['stopa']) => ElementStopa['stopa']): Uklad => {
  const u = zeStopaRamy(u0, wezel);

  return { ...u, elementy: u.elementy!.map((e) => (e.rodzaj === 'stopa' && e.wezel === wezel ? { ...e, stopa: f(e.stopa) } : e)) };
};

const dolnyStopien = (u: Uklad, wezel: string): ElementStopa['stopa']['stopnie'][number] | null => {
  const e = zeStopaRamy(u, wezel).elementy?.find((q) => q.rodzaj === 'stopa' && q.wezel === wezel);

  return e?.rodzaj === 'stopa' ? e.stopa.stopnie[0] ?? null : null;
};

const O_ILE_WIEKSZA_M = 0.4;

const doCm = (v: number): number => Math.round(v * 100) / 100;

export function wiekszaStopa(u: Uklad, wezel: string): Zmieniony | null {
  const s = dolnyStopien(u, wezel);

  return s && Zadana.liczba(doCm(s.L + O_ILE_WIEKSZA_M), 'm', (L) => zmienStope(u, wezel, (q) => ({ ...q, stopnie: [{ ...s, L, B: doCm(s.B + L - s.L) }, ...q.stopnie.slice(1)] })));
}

const O_ILE_GRUBSZA_M = 0.1;

export function grubszaStopa(u: Uklad, wezel: string): Zmieniony | null {
  const s = dolnyStopien(u, wezel);

  return s && Zadana.liczba(doCm(s.h + O_ILE_GRUBSZA_M), 'm', (h) => zmienStope(u, wezel, (q) => ({ ...q, stopnie: [{ ...s, h }, ...q.stopnie.slice(1)] })));
}
