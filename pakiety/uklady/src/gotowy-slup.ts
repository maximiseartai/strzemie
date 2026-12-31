/** Słup samodzielny: układ z jednym prętem. Albo z siłami na głowicy, albo z siłami, które ktoś już policzył i chce tylko sprawdzić słup. */
import { najkrotszyZaklad, nowyProjekt, OPCJE_SLUPA, PARAMETRY_PL, strzemionaNaZakladzie, type GatunekStali, type KlasaBetonu, type Parametry, type PrzekrojSlupa, type Wiez, type ZbrojenieSlupa } from '@strzemie/silnik';
import { zUklad, type ElementSlup, type ObciazenieUkladu, type Uklad, type WiezyWezla } from './schemat.ts';

export const ID_SLUPA = 'slup';

interface Wspolne {
  nazwa?: string;
  /** m. */
  wysokosc: number;
  przekroj: PrzekrojSlupa;
  beton?: KlasaBetonu;
  stal?: GatunekStali;
  parametry?: Parametry;
  /** Brak = cztery pręty 20 w narożach albo sześć na okręgu. */
  zbrojenie?: ZbrojenieSlupa;
  /** Pola elementu, które mają być inne niż domyślne. */
  element?: Partial<Omit<ElementSlup, 'id' | 'rodzaj' | 'prety' | 'zbrojenie'>>;
}

/** Siły na głowicy, obliczeniowe. H i momenty jak w węźle układu: H w prawo, M zgodnie z zegarem. */
export interface SilyNaGlowicy {
  nazwa: string;
  N: number;
  H?: number;
  M?: number;
}

/** Siły w przekrojach, obliczeniowe. Moment dodatni rozciąga prawą stronę słupa, a w bok przednią. */
export interface SilyWpisane {
  nazwa: string;
  N: number;
  /** Na górze i na dole. */
  M: readonly [gora: number, dol: number];
  Mbok?: readonly [gora: number, dol: number];
}

export type KoniecSlupa = 'wolny' | 'przegub' | 'utwierdzony' | 'przesuwny';

const wiez = (v: boolean): Wiez => (v ? 'zablokowany' : 'wolny');
const wiezy = (przesuw: boolean, pion: boolean, obrot: boolean, skret: boolean): WiezyWezla =>
  ({ x: wiez(przesuw), z: wiez(przesuw), y: wiez(pion), wokolX: wiez(obrot), wokolZ: wiez(obrot), wokolY: wiez(skret) });
const PODPORY: Record<KoniecSlupa, WiezyWezla | null> = {
  wolny: null, przegub: wiezy(true, false, false, false), utwierdzony: wiezy(true, false, true, false), przesuwny: wiezy(false, false, true, false),
};

function domyslneZbrojenie(p: PrzekrojSlupa): ZbrojenieSlupa {
  const [srednica, mniejszy] = [20, p.ksztalt === 'kolo' ? p.srednica : Math.min(p.b, p.h)];
  const rozstaw = Math.min(20 * srednica, mniejszy, 400);
  return {
    otulina: 30, strzemiona: { ...strzemionaNaZakladzie({ srednica, dlugosc: najkrotszyZaklad(srednica), najcienszeStrzemie: 8, rozstaw, przyKoncach: 0.6 * rozstaw }), spinki: false },
    prety: p.ksztalt === 'kolo' ? { uklad: 'okrag', liczba: 6, srednica } : { uklad: 'boki', dol: { liczba: 2, srednica }, gora: { liczba: 2, srednica }, przod: { liczba: 0, srednica }, tyl: { liczba: 0, srednica } },
  };
}

function uklad(s: Wspolne, dol: WiezyWezla, gora: WiezyWezla | null, przypadki: readonly { nazwa: string; sily: (przypadek: string) => ObciazenieUkladu[] }[], element: Partial<ElementSlup>): Uklad {
  const { przekroj } = s;
  const { srodowisko: { wiekObciazenia: _, ...srodowisko }, materialy } = nowyProjekt();
  return zUklad.parse({
    rodzaj: 'uklad', wersja: 2, nazwa: s.nazwa ?? 'Słup',
    wezly: [{ id: 'dol', x: 0, y: 0, z: 0, podpora: { wiezy: dol } }, { id: 'glowica', x: 0, y: s.wysokosc, z: 0, ...(gora && { podpora: { wiezy: gora } }) }],
    materialy: [{ id: 'beton', rodzaj: 'beton', beton: s.beton ?? 'C30/37', kruszywo: materialy.kruszywo, ciezar: materialy.ciezar }],
    przekroje: [przekroj.ksztalt === 'kolo' ? { id: 'slup', rodzaj: 'kolo', srednica: przekroj.srednica } : { id: 'slup', rodzaj: 'ksztalt', ksztalt: przekroj }],
    prety: [{ id: ID_SLUPA, od: 'dol', do: 'glowica', przekroj: 'slup', material: 'beton' }],
    przypadki: przypadki.map((p, i) => ({ id: `sily-${i + 1}`, nazwa: p.nazwa, dzialanie: 'G' })),
    obciazenia: przypadki.flatMap((p, i) => p.sily(`sily-${i + 1}`)),
    // Siły są już obliczeniowe, więc każdy zestaw to jeden przypadek z mnożnikiem 1.
    kombinacje: przypadki.map((p, i) => ({ id: `zestaw-${i + 1}`, nazwa: p.nazwa, mnozniki: { [`sily-${i + 1}`]: 1 } })),
    elementy: [{
      id: ID_SLUPA, rodzaj: 'slup', prety: [ID_SLUPA], stalPodluzna: s.stal ?? materialy.stalPodluzna, stalStrzemion: s.stal ?? materialy.stalStrzemion, srodowisko, parametry: s.parametry ?? PARAMETRY_PL,
      zbrojenie: s.zbrojenie ?? domyslneZbrojenie(przekroj), zestawy: 'wpisane', ...element, ...s.element,
    }],
  } satisfies Uklad);
}

/** Słup na własnych podporach. Długość wyboczeniowa bierze się z nich. */
export function slupNaPodporach({ dol, gora, sily, ...s }: Wspolne & { dol: 'przegub' | 'utwierdzony'; gora: KoniecSlupa; sily: readonly SilyNaGlowicy[] }): Uklad {
  return uklad(s, { ...PODPORY[dol]!, y: 'zablokowany', wokolY: 'zablokowany' }, PODPORY[gora], sily.map(({ nazwa, N, H = 0, M = 0 }) => ({
    nazwa, sily: (przypadek): ObciazenieUkladu[] => [
      { id: `${przypadek}-N`, przypadek, rodzaj: 'silaWezla', wezel: 'glowica', P: N },
      ...(H === 0 ? [] : [{ id: `${przypadek}-H`, przypadek, rodzaj: 'silaWezla' as const, wezel: 'glowica', P: H, pochylenie: 90 }]),
      ...(M === 0 ? [] : [{ id: `${przypadek}-M`, przypadek, rodzaj: 'momentWezla' as const, wezel: 'glowica', M }]),
    ],
  })), { wyboczenie: { pion: { droga: 'tablica' }, bok: { droga: 'tablica' } } });
}

/**
 * Słup, którego siły są już znane, na przykład przepisane z projektu ramy. Momenty wchodzą na oba końce, więc wykres jest prostą między nimi,
 * a długość wyboczeniową i to, czy słup jest stężony, podaje się wprost.
 */
export function slupZSilami({ l0, stezony = true, sily, ...s }: Wspolne & { l0: number | { pion: number; bok: number }; stezony?: boolean; sily: readonly SilyWpisane[] }): Uklad {
  const dlugosci = typeof l0 === 'number' ? { pion: l0, bok: l0 } : l0;
  const koniec = (przypadek: string, wezel: string, [M, B]: readonly [number, number]): ObciazenieUkladu[] => [
    ...(M === 0 ? [] : [{ id: `${przypadek}-${wezel}-M`, przypadek, rodzaj: 'momentWezla' as const, wezel, M }]),
    ...(B === 0 ? [] : [{ id: `${przypadek}-${wezel}-B`, przypadek, rodzaj: 'momentWezla' as const, wezel, M: B, pochylenie: 90 }]),
  ];
  return uklad(s, { ...PODPORY.przegub!, y: 'zablokowany', wokolY: 'zablokowany' }, PODPORY.przegub, sily.map(({ nazwa, N, M, Mbok = [0, 0] }) => ({
    nazwa, sily: (przypadek): ObciazenieUkladu[] => [
      { id: `${przypadek}-N`, przypadek, rodzaj: 'silaWezla', wezel: 'glowica', P: N },
      // Moment przekroju działa na końce pręta w przeciwne strony.
      ...koniec(przypadek, 'dol', [M[1], Mbok[1]]), ...koniec(przypadek, 'glowica', [-M[0], -Mbok[0]]),
    ],
  })), { wyboczenie: { pion: { l0: dlugosci.pion, stezony }, bok: { l0: dlugosci.bok, stezony } }, udzialDlugotrwaly: OPCJE_SLUPA.udzialDlugotrwaly });
}
