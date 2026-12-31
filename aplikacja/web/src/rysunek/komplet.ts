import { rysunekPlytyStropu, rysunekSlupa, rysunekStopy, wykazStali, type RysunekZbrojenia, type SlupyPodpor, type SpisStali, type Wykaz, type WynikAnalizy } from '@strzemie/silnik';
import { dlugoscPlyty, ileSztuk, type Teczka } from '@strzemie/strop';
import type { Uklad } from '@strzemie/uklady';
import { rygielRamy } from '@strzemie/edycja/rygiel';
import { wymien, opisStropu, type PozycjaOpisu, type Rachunek } from '../opis/tresc.ts';
import { opisRamy, type PozycjaRamy } from '../opis/rama/tresc.ts';
import { roznePrzekroje, type Przekroj } from '../prety/uklad.ts';
import { jestPlyta } from '../stan/analiza.ts';
import type { SlupNadStopa } from '../stan/uklad.ts';
import { slupNaWezle, slupWStropie } from '../stopa/slup-nad-stopa.ts';
import { rygielNadSlupem, slupyPodBelka } from '../teczka/sasiedzi.ts';
import { otoczenieWRamie, PRZYKLADOWE, PRZYKLADOWY_SLUP, zOstrzezeniem } from './zrodla.ts';

export interface BelkaDoRysunku {
  readonly wynik: Extract<WynikAnalizy, { ok: true }>;
  readonly wykaz: Wykaz;
  readonly przekroje: readonly Przekroj[];
  readonly slupy: SlupyPodpor;
}

export type RysunekElementu = { readonly rodzaj: 'belka'; readonly belka: BelkaDoRysunku } | { readonly rodzaj: 'arkusz'; readonly rysunek: RysunekZbrojenia };

export interface ElementKompletu {
  readonly id: string;
  readonly rodzaj: Rachunek['rodzaj'];
  readonly nr: number;
  readonly nazwa: string;
  readonly sztuk: number;
  readonly rysunek: RysunekElementu;
  readonly uwagi: readonly string[];
}

export interface BezRysunku {
  readonly nazwa: string;
  readonly powod: string;
}

export interface Komplet {
  readonly obiekt: string;
  readonly elementy: readonly ElementKompletu[];
  readonly bezRysunku: readonly BezRysunku[];
}

export const spisElementu = ({ rysunek: r }: ElementKompletu): SpisStali => (r.rodzaj === 'belka' ? r.belka.wykaz : r.rysunek.spis);

const NIKT_NIE_DOBRAL = 'Nikt nie dobrał jeszcze prętów.';

const NIE_DA_SIE_POLICZYC = 'Nie da się policzyć tego elementu.';

const BEZ_RYSUNKU_STALI = 'Program nie rysuje jeszcze belek stalowych.';

const PRZEKROCZONY = 'Co najmniej jeden warunek jest przekroczony.';

type Narysowany = { readonly rysunek: RysunekElementu } | { readonly powod: string };

const naArkuszu = (rysunek: RysunekZbrojenia, nazwa: string): Narysowany => ({ rysunek: { rodzaj: 'arkusz', rysunek: { ...rysunek, nazwa } } });

function belka(r: Extract<Rachunek, { rodzaj: 'belka' }>, slupy: SlupyPodpor): Narysowany {
  if (!r.wynik.ok) return { powod: NIE_DA_SIE_POLICZYC };
  const wykaz = wykazStali(r.projekt, r.wynik);

  return wykaz.pozycje.length === 0 ? { powod: NIKT_NIE_DOBRAL } : { rysunek: { rodzaj: 'belka', belka: { wynik: r.wynik, wykaz, przekroje: roznePrzekroje(r.wynik.model), slupy } } };
}

function stopa(r: Extract<Rachunek, { rodzaj: 'stopa' }>, nadNia: SlupNadStopa | null, nazwa: string): Narysowany {
  if (!r.wynik?.ok) return { powod: r.wynik ? NIE_DA_SIE_POLICZYC : NIKT_NIE_DOBRAL };
  const rysunek = rysunekStopy(r.wynik.dane, nadNia, nazwa);

  return naArkuszu(zOstrzezeniem({ ...rysunek, uwagi: [...(nadNia?.przyklad ? [PRZYKLADOWY_SLUP] : []), ...rysunek.uwagi] }, false, r.wynik.wynik.sprawdzenia), nazwa);
}

type OtoczenieRysunku = Parameters<typeof rysunekSlupa>[1];

function slup(r: Extract<Rachunek, { rodzaj: 'slup' }>, otoczenie: OtoczenieRysunku, przyklad: boolean): Narysowany {
  if (!r.wynik?.ok) return { powod: r.wynik ? NIE_DA_SIE_POLICZYC : NIKT_NIE_DOBRAL };

  return naArkuszu(zOstrzezeniem(rysunekSlupa(r.wynik.dane, otoczenie), przyklad, r.wynik.wynik.sprawdzenia), otoczenie.nazwa);
}

export interface OpcjeKompletu {
  readonly slupyIdaWyzej: boolean;
}

function zeStropu(t: Teczka, p: PozycjaOpisu, { slupyIdaWyzej }: OpcjeKompletu): Narysowany {
  const { element: e, rachunek: r, sztuka, nazwa } = p;
  const { sily } = opisStropu(t);

  switch (r.rodzaj) {
    case 'plyta': return r.wynik.ok && jestPlyta(r.wynik) && sily.ok ? naArkuszu(zOstrzezeniem(rysunekPlytyStropu(r.wynik, dlugoscPlyty(p.sily, sily)), false, p.sprawdzenia), nazwa) : { powod: NIE_DA_SIE_POLICZYC };
    case 'belka': return belka(r, slupyPodBelka(t, e.id, sztuka));
    case 'slup': return slup(r, { nazwa, dol: null, gora: rygielNadSlupem(t, e.id, sztuka), wyzej: slupyIdaWyzej }, false);
    case 'stopa': return stopa(r, slupWStropie(t, sily, e.id, sztuka), nazwa);
    case 'belkaStalowa': return { powod: BEZ_RYSUNKU_STALI };
    default: return r satisfies never;
  }
}

function zRamy(u: Uklad, { element: e, rachunek: r, nazwa, przyklad }: PozycjaRamy): Narysowany {
  switch (r.rodzaj) {
    case 'belka': {
      const [pret] = e.rodzaj === 'belka' ? e.prety : [];

      return pret === undefined ? { powod: NIE_DA_SIE_POLICZYC } : belka(r, rygielRamy(u, pret).slupy);
    }

    case 'slup': return e.rodzaj === 'slup' ? slup(r, otoczenieWRamie(u, e, nazwa), przyklad) : { powod: NIE_DA_SIE_POLICZYC };
    case 'stopa': return stopa(r, e.rodzaj === 'stopa' ? slupNaWezle(u, e.wezel) : null, nazwa);
    case 'plyta': return { powod: NIE_DA_SIE_POLICZYC };
    case 'belkaStalowa': return { powod: BEZ_RYSUNKU_STALI };
    default: return r satisfies never;
  }
}

interface Pozycja {
  readonly id: string;
  readonly rodzaj: Rachunek['rodzaj'];
  readonly nr: number;
  readonly nazwa: string;
  readonly sztuk: number;
  readonly przyklad: boolean;
  readonly przekroczony: boolean;
  readonly narysowany: Narysowany;
}

function zlozKomplet(obiekt: string, pozycje: readonly Pozycja[], dalsze: readonly BezRysunku[]): Komplet {
  return {
    obiekt,
    elementy: pozycje.flatMap(({ id, rodzaj, nr, nazwa, sztuk, przyklad, przekroczony, narysowany: n }) => ('powod' in n ? [] : [{ id, rodzaj, nr, nazwa, sztuk, rysunek: n.rysunek, uwagi: [...(przekroczony ? [PRZEKROCZONY] : []), ...(przyklad ? [PRZYKLADOWE] : [])] }])),
    bezRysunku: [...pozycje.flatMap(({ nazwa, narysowany: n }) => ('powod' in n ? [{ nazwa, powod: n.powod }] : [])), ...dalsze],
  };
}

const jestPrzekroczony = (sprawdzenia: PozycjaOpisu['sprawdzenia']): boolean => sprawdzenia.some((s) => s.status === 'przekroczone');

export function kompletStropu(t: Teczka, opcje: OpcjeKompletu): Komplet {
  const o = opisStropu(t);

  return zlozKomplet(t.nazwa, o.pozycje.map((p) => ({ id: p.element.id, rodzaj: p.rachunek.rodzaj, nr: p.nr, nazwa: p.nazwa, sztuk: ileSztuk(p.element), przyklad: false, przekroczony: jestPrzekroczony(p.sprawdzenia), narysowany: zeStropu(t, p, opcje) })), o.nieliczone);
}

const RODZAJE = [['rygle', 'Rygle'], ['slupy', 'Słupy'], ['stopy', 'Stopy pod słupami']] as const;

export function kompletRamy(u: Uklad): Komplet {
  const o = opisRamy(u);
  const bezPretow = RODZAJE.flatMap(([co, nazwa]) => (o.bezPretow[co].length > 0 ? [{ nazwa: `${nazwa} ${wymien(o.bezPretow[co])}`, powod: NIKT_NIE_DOBRAL }] : []));

  return zlozKomplet(u.nazwa, o.pozycje.map((p) => ({ id: p.element.id, rodzaj: p.rachunek.rodzaj, nr: p.nr, nazwa: p.nazwa, sztuk: 1, przyklad: p.przyklad, przekroczony: jestPrzekroczony(p.sprawdzenia), narysowany: zRamy(u, p) })), bezPretow);
}
