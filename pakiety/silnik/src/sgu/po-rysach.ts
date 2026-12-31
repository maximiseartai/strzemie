import { wymagane } from '../wymagane.ts';
import type { Model } from '../model.ts';
import type { Przypadek } from '../statyka/belka.ts';
import { wyszukiwarka, zlozStan } from '../statyka/kombinacje.ts';
import { TABELA_ODDZIALYWAN } from '../dane/oddzialywania.ts';
import type { SilyWewnetrzne, Tablica } from '../wyniki.ts';
import { BETA } from './krzywizna.ts';
import { warunkiStanu, type Warunki } from './pola.ts';
import { przekrojUzytkowy, type PrzekrojUzytkowy } from './przekroj-ukosny.ts';
import { dlugotrwale } from './reologia.ts';

export type StanPoRysach = 'poLatach' | 'zarazPoObciazeniu';

export interface PoprawkaPrzypadku {
  readonly odObciazeniaKNm: Readonly<Record<StanPoRysach, Tablica>>;
  readonly zCalejRamy?: { readonly odSkurczuKNm: Tablica; readonly rysowanie: Tablica };
}

export interface PrzekrojePoRysach {
  readonly xM: Tablica;
  readonly podatnosc1M_KNm: Tablica;
  readonly krzywiznaBezMomentu1M: Tablica;
  readonly podatnoscWzdluz1KN: number;
  readonly skrocenieOdSkurczu: number;
}

export const rysowanieZRamy = (przypadki: readonly Przypadek[]): Tablica | undefined => przypadki.find((p) => p.poRysach?.zCalejRamy)?.poRysach?.zCalejRamy?.rysowanie;

export const czyStale = (p: Pick<Przypadek, 'dzialanie'>): boolean => TABELA_ODDZIALYWAN[p.dzialanie].grupa === 'stale';

export function mnoznikiOdniesienia(przypadki: readonly Pick<Przypadek, 'dzialanie' | 'grupa' | 'zwrot' | 'wersja' | 'polozenie'>[], stan: StanPoRysach): Float64Array {
  const podstawowa = przypadki.find((p) => p.wersja !== undefined)?.wersja;

  return Float64Array.from(przypadki, (p, k) => {
    if (p.zwrot === -1 || p.wersja !== podstawowa || p.polozenie !== null) return 0;

    if (czyStale(p)) return 1;

    const pierwszyWGrupie = p.grupa === undefined || przypadki.findIndex((q) => q.grupa === p.grupa) === k;

    return stan === 'poLatach' && pierwszyWGrupie ? TABELA_ODDZIALYWAN[p.dzialanie].psi?.psi2 ?? 0 : 0;
  });
}

export function warunkiPoRysach(model: Model, stan: StanPoRysach): Warunki {
  switch (stan) {
    case 'poLatach': return warunkiStanu(model, 'quasiStala');
    case 'zarazPoObciazeniu': {
      const { phi: _, ...bezPelzania } = warunkiStanu(model, 'charakterystyczna');

      return { ...bezPelzania, beta: BETA.krotkotrwale };
    }

    default: return stan satisfies never;
  }
}

export function momentyPoRysach(przypadki: readonly Przypadek[], mnozniki: ArrayLike<number>, stan: StanPoRysach, sily: SilyWewnetrzne): SilyWewnetrzne {
  if (!przypadki.some((p) => p.poRysach)) return sily;

  const M = Float64Array.from(sily.M);

  for (const [k, { poRysach }] of przypadki.entries()) {
    if (!poRysach) continue;

    const { odObciazeniaKNm, zCalejRamy } = poRysach;
    const mnoznik = wymagane(mnozniki[k], 'mnożnik przypadku');

    for (const [i, odSily] of odObciazeniaKNm[stan].entries()) M[i] = wymagane(M[i], 'moment') + mnoznik * odSily + (stan === 'poLatach' ? zCalejRamy?.odSkurczuKNm[i] ?? 0 : 0);
  }

  return { ...sily, M };
}

function rysowanieZHistorii(model: Model, przypadki: readonly Przypadek[], przekroje: readonly PrzekrojUzytkowy[]): Tablica {
  const { uklad } = wyszukiwarka(model, przypadki, 'charakterystyczna');
  const mnozniki = new Float64Array(przypadki.length);

  return model.x.map((_, i) => {
    const przekroj = wymagane(przekroje[wymagane(model.sekcjaStacji[i], 'sekcja stacji')], 'przekrój');

    const stopien = (znakM: 1 | -1): number => {
      uklad(Float64Array.from(przypadki, (p) => znakM * wymagane(p.sily.M[i], 'moment przypadku')), mnozniki);

      return przekroj.rysowanie(obciazenieStacji(zlozWStacji(przypadki, mnozniki, i)));
    };

    return Math.max(0, stopien(1), stopien(-1));
  });
}

interface SilyStacji {
  readonly NkN: number;
  readonly MkNm: number;
}

function zlozWStacji(przypadki: readonly Przypadek[], mnozniki: ArrayLike<number>, i: number): SilyStacji {
  const suma = (co: (p: Przypadek) => Tablica | null | undefined): number => przypadki.reduce((s, p, k) => s + wymagane(mnozniki[k], 'mnożnik przypadku') * (co(p)?.[i] ?? 0), 0);

  return { NkN: suma((p) => p.sily.N), MkNm: suma((p) => p.sily.M) };
}

const obciazenieStacji = ({ NkN, MkNm }: SilyStacji) => ({ N: 1e3 * NkN, M: 1e6 * MkNm, Mbok: 0 });

export interface ZadaniePoRysach {
  readonly model: Model;
  readonly przypadki: readonly Przypadek[];
}

export interface PrzygotowanePrzekroje {
  readonly rysowanie: Tablica;
  licz(stan: StanPoRysach, poprawkaKNm?: Tablica): PrzekrojePoRysach;
}

export function przygotujPrzekrojePoRysach({ model, przypadki }: ZadaniePoRysach): PrzygotowanePrzekroje {
  const przekroje = (stan: StanPoRysach): PrzekrojUzytkowy[] => model.sekcje.map((s) => przekrojUzytkowy(model, s, warunkiPoRysach(model, stan).prawo));
  const gotowe = { poLatach: przekroje('poLatach'), zarazPoObciazeniu: przekroje('zarazPoObciazeniu') };
  const historia = rysowanieZHistorii(model, przypadki, gotowe.zarazPoObciazeniu);

  return {
    rysowanie: historia,
    licz(stan, poprawkaKNm) {
      const { sily } = zlozStan(przypadki, mnoznikiOdniesienia(przypadki, stan));
      const warunki = warunkiPoRysach(model, stan);
      const [podatnosc1M_KNm, krzywiznaBezMomentu1M] = [new Float64Array(model.x.length), new Float64Array(model.x.length)];

      for (const [i, M0] of sily.M.entries()) {
        const przekroj = wymagane(gotowe[stan][wymagane(model.sekcjaStacji[i], 'sekcja stacji')], 'przekrój');
        const MkNm = M0 + (poprawkaKNm?.[i] ?? 0);
        const o = obciazenieStacji({ NkN: sily.N?.[i] ?? 0, MkNm });
        const s = przekroj.stan(o, wymagane(historia[i], 'historia rys'), null);
        const podatnosc = przekroj.podatnosc(s, warunki.beta).pion * 1e9;

        if (stan === 'poLatach') historia[i] = Math.max(wymagane(historia[i], 'historia rys'), s.rysowanie);

        podatnosc1M_KNm[i] = podatnosc;
        krzywiznaBezMomentu1M[i] = przekroj.krzywizna(o, s, warunki).pion * 1e3 - podatnosc * MkNm;
      }

      return { xM: model.x, podatnosc1M_KNm, krzywiznaBezMomentu1M, ...wzdluz(model, stan) };
    },
  };
}

function wzdluz(model: Model, stan: StanPoRysach): Pick<PrzekrojePoRysach, 'podatnoscWzdluz1KN' | 'skrocenieOdSkurczu'> {
  const { phi, epsCs } = dlugotrwale(model);
  const Ec = model.beton28.Ecm / (stan === 'poLatach' ? 1 + phi : 1);
  const As = model.sekcje.reduce((naj, s) => Math.max(naj, s.prety.reduce((suma, p) => suma + p.As, 0)), 0);
  const EA = Ec * (model.geometria.A - As) + model.stal.Es * As;

  return { podatnoscWzdluz1KN: 1e3 / EA, skrocenieOdSkurczu: stan === 'poLatach' ? (epsCs * Ec * (model.geometria.A - As)) / EA : 0 };
}
