/** Naprężenia w wybranych punktach i dobór wymiaru z warunku σ ≤ f. Bez Reacta. */
import {
  najwiekszaSigma, naprezenieHubera, naprezenieTreski, poleKlockow, przekrojKlockow, punktyDoSprawdzenia, skrajneSigma, wMaterial, wypadkoweTau, znajdzWymiar,
  type Klocek, type PrzekrojKlockow, type SilyKlockow, type XY,
} from '@strzemie/silnik';
import { pl } from '@strzemie/silnik/zapis';
import type { Hipoteza, Material } from './stan.ts';
import { klocekZ, mm, nazwaKlocka, nazwaProfilu, powieksz, profileOdNajmniejszego, wymiar, wymiaryDoZmiany, zmienKsztalt, zWymiarem, type KluczWymiaru } from './uklad.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export interface PunktZNaprezeniem extends XY {
  litera: string;
  sigma: number;
  /** Wypadkowe τ bez znaku i jego składowe. */
  tau: number;
  tauX: number | null;
  tauY: number | null;
  /** Część od siły poprzecznej i od skręcania, bez znaku. */
  tauV: number;
  tauS: number;
  /** Część poziomej albo pionowej składowej od siły poprzecznej nie wynika z samej równowagi. */
  nieznana: boolean;
  huber: number;
  treska: number;
}

export function punkty(p: PrzekrojKlockow, sily: SilyKlockow, wybrane: readonly XY[] | null): PunktZNaprezeniem[] {
  const pole = poleKlockow(p, sily);
  return (wybrane ?? punktyDoSprawdzenia(p, sily)).flatMap((q, i) => {
    const w = wMaterial(p, q);
    const s = pole(w);
    if (!s) return [];
    const tau = wypadkoweTau(s);
    return [{ ...w, litera: String.fromCharCode(65 + i), sigma: s.sigma, tau, tauX: s.tau.x, tauY: s.tau.y, tauV: wypadkoweTau({ tau: s.odSily }), tauS: Math.hypot(s.odSkrecania.x, s.odSkrecania.y), nieznana: s.odSily.x === null || s.odSily.y === null, huber: naprezenieHubera(s.sigma, tau), treska: naprezenieTreski(s.sigma, tau) }];
  });
}

/** Punkt o największym naprężeniu zredukowanym. */
export const najgorszy = (lista: readonly PunktZNaprezeniem[], hipoteza: Hipoteza): PunktZNaprezeniem | null =>
  lista.reduce<PunktZNaprezeniem | null>((a, b) => (a && a[hipoteza] >= b[hipoteza] - 1e-9 ? a : b), null);

export interface Ocena {
  /** Największe naprężenie do wytrzymałości. */
  wykorzystanie: number;
  /** Gdzie: litera punktu, a gdy decyduje samo σ na brzegu, null. */
  litera: string | null;
  naprezenie: number;
}

/** Skrajne σ leży na brzegu, a połączone z τ gdzieś indziej, więc liczą się oba. */
export function ocena(p: PrzekrojKlockow, sily: SilyKlockow, lista: readonly PunktZNaprezeniem[], hipoteza: Hipoteza, { f }: Material): Ocena {
  const { max, min } = skrajneSigma(p, sily);
  const brzeg = Math.max(Math.abs(max.sigma), Math.abs(min.sigma));
  const zly = najgorszy(lista, hipoteza);
  return zly && zly[hipoteza] >= brzeg - 1e-6 ? { wykorzystanie: zly[hipoteza] / f, litera: zly.litera, naprezenie: zly[hipoteza] } : { wykorzystanie: brzeg / f, litera: null, naprezenie: brzeg };
}

// ---------------------------------------------------------------- dobór

/** Liczba, której się szuka: cały przekrój, jeden wymiar klocka albo profil z serii. */
export type Szukana = { co: 'calosc' } | { co: 'wymiar'; id: string; klucz: KluczWymiaru } | { co: 'profil'; id: string };

export const kluczSzukanej = (s: Szukana): string => (s.co === 'calosc' ? s.co : s.co === 'profil' ? `${s.id}/profil` : `${s.id}/${s.klucz}`);

export function doWyboru(klocki: readonly Klocek[]): { szukana: Szukana; nazwa: string }[] {
  return [
    ...(powieksz(klocki, 1) ? [{ szukana: { co: 'calosc' } as const, nazwa: 'Wszystkie wymiary naraz' }] : []),
    ...klocki.flatMap((k, i): { szukana: Szukana; nazwa: string }[] => {
      const nazwa = `${i + 1}. ${nazwaKlocka(k.ksztalt)}`;
      if (k.odjety) return [];
      if (k.ksztalt.rodzaj === 'profil') return [{ szukana: { co: 'profil', id: k.id }, nazwa: `${nazwa}, rozmiar` }];
      return wymiaryDoZmiany(k.ksztalt).filter((w) => w.klucz !== 'wierzcholek').map((w) => ({ szukana: { co: 'wymiar', id: k.id, klucz: w.klucz }, nazwa: `${nazwa}, ${w.nazwa.toLowerCase()}` }));
    }),
  ];
}

export function przyWymiarze(klocki: readonly Klocek[], szukana: Extract<Szukana, { co: 'calosc' | 'wymiar' }>, v: number): Klocek[] | null {
  if (szukana.co === 'calosc') return powieksz(klocki, v);

  const k = klocki.find((q) => q.id === szukana.id);

  return k ? zmienKsztalt(klocki, k.id, zWymiarem(k.ksztalt, szukana.klucz, v)) : null;
}

export interface Dobor {
  klocki: Klocek[];
  zdanie: string;
}

/** Najmniejszy przekrój, w którym σ nie przekracza f. Wymiar zaokrąglamy w górę do milimetra, bo takie są blachy. */
export function dobierz(klocki: readonly Klocek[], szukana: Szukana, sily: SilyKlockow, f: number): Dobor | null {
  if (szukana.co === 'profil') {
    const k = klocekZ(klocki, szukana.id);

    if (k.ksztalt.rodzaj !== 'profil') return null;
    const { ksztalt } = k;
    for (const nazwa of profileOdNajmniejszego(ksztalt.nazwa)) {
      const nowe = zmienKsztalt(klocki, k.id, { ...ksztalt, nazwa });
      if (wytrzyma(nowe, sily, f)) return { klocki: nowe, zdanie: `Wystarcza ${nazwaProfilu(nazwa)}.` };
    }
    return null;
  }
  if (szukana.co === 'calosc') {
    const razy = znajdzWymiar((v) => powieksz(klocki, v), sily, f, 1);
    if (razy === null) return null;
    const nowe = wymagane(powieksz(klocki, razy), 'powiększony przekrój');

    return { klocki: nowe, zdanie: `Wymiary zmieniły się ${mnoznik(razy)} razy. To dokładny wynik, bez zaokrąglenia do milimetra.` };
  }
  const k = klocekZ(klocki, szukana.id);
  const z = (v: number) => zmienKsztalt(klocki, k.id, zWymiarem(k.ksztalt, szukana.klucz, v));
  const dokladnie = znajdzWymiar(z, sily, f, wymiar(k.ksztalt, szukana.klucz));
  if (dokladnie === null) return null;
  const pelne = Math.ceil(dokladnie - 1e-6);
  return { klocki: z(pelne), zdanie: `Potrzeba ${mm(dokladnie)} mm, więc wpisane jest ${mm(pelne)} mm.` };
}

const mnoznik = (v: number): string => pl(v, 3);

const wytrzyma = (klocki: readonly Klocek[], sily: SilyKlockow, f: number): boolean => {
  const p = przekrojKlockow(klocki);
  return p !== null && najwiekszaSigma(p, sily) <= f;
};
