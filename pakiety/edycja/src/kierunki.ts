import { obrotBelki, podporaWBok, skladowe, trzymaWBok, type Analiza, type Obciazenie, type PolaStanu, type Projekt } from '@strzemie/silnik';
import { zapis } from './format.ts';

export type Rzut = 'boku' | 'gory';

export const NAZWA_RZUTU: Record<Rzut, string> = { boku: 'Z boku', gory: 'Z góry' };

export type Kierunek = 'dol' | 'bok' | 'wzdluz' | 'kat';

type ZKierunkiem = Extract<Obciazenie, { rodzaj: 'sila' | 'liniowe' | 'moment' }>;

export const maKierunek = (o: Obciazenie): o is ZKierunkiem => o.rodzaj === 'sila' || o.rodzaj === 'liniowe' || o.rodzaj === 'moment';

export const pochylenieObciazenia = (o: Obciazenie): number => ('pochylenie' in o ? o.pochylenie ?? 0 : 0);

export const katObciazenia = (o: Obciazenie): number => ('kat' in o ? o.kat ?? 0 : 0);

export function kierunekObciazenia(o: Obciazenie): Kierunek {
  const [kat, pochylenie] = [katObciazenia(o), pochylenieObciazenia(o)];

  if (pochylenie === 90) return 'wzdluz';

  if (pochylenie !== 0) return 'kat';

  return kat === 0 ? 'dol' : kat === 90 ? 'bok' : 'kat';
}

const KAT_TYPOWEGO_ODCIAGU = 30;

interface PolaKierunku {
  kat?: number | undefined;
  pochylenie?: number | undefined;
  wysokosc?: number | undefined;
  obustronne?: boolean | undefined;
}

export function zKierunkiem<T extends ZKierunkiem>(o: T, k: Kierunek): T {
  const nowe: T & PolaKierunku = { ...o };
  const { kat = 0 } = nowe;
  delete nowe.kat;
  delete nowe.pochylenie;

  switch (k) {
    case 'dol':
      delete nowe.wysokosc;
      delete nowe.obustronne;

      return nowe;
    case 'bok':
      if (nowe.obustronne === undefined && o.dzialanie === 'wiatr' && o.rodzaj !== 'moment') nowe.obustronne = true;

      return { ...nowe, kat: 90 };
    case 'wzdluz': return { ...nowe, pochylenie: 90 };
    case 'kat': return { ...nowe, kat: kat !== 0 && kat !== 90 ? kat : KAT_TYPOWEGO_ODCIAGU };
    default: return k satisfies never;
  }
}

export function zKatem<T extends ZKierunkiem>(o: T, kat: number): T {
  if (kat === 0 && pochylenieObciazenia(o) === 0) return zKierunkiem(o, 'dol');

  return { ...o, kat };
}

const stopni = (v: number): string => `${zapis(v, Number.isInteger(v) ? 0 : 1)}°`;

export function opisKierunku(o: Obciazenie): string {
  switch (kierunekObciazenia(o)) {
    case 'dol': return '';
    case 'bok': return 'w bok';
    case 'wzdluz': return 'wzdłuż';
    case 'kat': return [katObciazenia(o) === 0 ? '' : stopni(katObciazenia(o)), pochylenieObciazenia(o) === 0 ? '' : `${stopni(pochylenieObciazenia(o))} wzdłuż`].filter(Boolean).join(', ');
  }
}

const WIDAC_NA_WYKRESIE_OD_KN = 0.05;

const widoczna = (t: ArrayLike<number> | null | undefined, prog = WIDAC_NA_WYKRESIE_OD_KN): boolean => {
  for (let i = 0; i < (t?.length ?? 0); i++) if (Math.abs(t![i]!) >= prog) return true;

  return false;
};

const pamiecBoku = new WeakMap<Analiza, boolean>();

export function maBok(analiza: Analiza): boolean {
  let wynik = pamiecBoku.get(analiza);

  if (wynik === undefined) {
    const { sgn: { bok }, stany } = analiza;
    wynik = (bok ? [bok.Mmin, bok.Mmax, bok.Vmin, bok.Vmax] : []).some((t) => widoczna(t))
      || Object.values(stany).some((p) => widoczna(p.sily.bok?.M) || widoczna(p.sily.bok?.V) || widoczna(p.bok?.ugiecie));
    pamiecBoku.set(analiza, wynik);
  }

  return wynik;
}

export const maSilePodluzna = ({ sgn: { N }, stany }: Analiza): boolean =>
  (N ? [N.min, N.max] : []).some((t) => widoczna(t)) || Object.values(stany).some((p) => widoczna(p.sily.N));

export const ugiecieWypadkowe = ({ ugiecie, bok }: PolaStanu): PolaStanu['ugiecie'] => (bok ? ugiecie.map((w, i) => Math.hypot(w, bok.ugiecie[i]!)) : ugiecie);

export interface WidzianeObciazenie {
  readonly czesc: number;
  readonly skos: number;
}

export function wRzucie(o: Obciazenie, projekt: Projekt, rzut: Rzut): WidzianeObciazenie {
  if (!maKierunek(o)) return { czesc: 1, skos: 0 };
  const s = skladowe(o, obrotBelki(projekt));
  const [w, wzdluz] = [rzut === 'boku' ? s.pion : s.bok, o.rodzaj === 'moment' ? 0 : s.wzdluz].map((v) => (Math.abs(v) < 1e-9 ? 0 : v)) as [number, number];

  if (wzdluz === 0) return { czesc: w, skos: 0 };
  const znak = w < 0 ? -1 : 1;

  return { czesc: znak * Math.hypot(w, wzdluz), skos: (Math.atan2(znak * wzdluz, Math.abs(w)) * 180) / Math.PI };
}

export function rzutBelki(projekt: Projekt, rzut: Rzut): Projekt {
  if (rzut === 'boku' && obrotBelki(projekt) === 0 && projekt.obciazenia.every((o) => kierunekObciazenia(o) === 'dol')) return projekt;

  const obciazenia = projekt.obciazenia.flatMap((o): Obciazenie[] => {
    const { czesc: c, skos } = wRzucie(o, projekt, rzut);

    if (c === 0) return [];

    switch (o.rodzaj) {
      case 'sila': return [{ ...o, P: o.P * c, kat: 0, pochylenie: skos }];
      case 'liniowe': return [{ ...o, q1: o.q1 * c, q2: o.q2 * c, kat: 0, pochylenie: skos }];
      case 'moment': return [{ ...o, M: o.M * c, kat: 0 }];
      case 'pojazd': {
        if (rzut === 'boku') return [o];
        const H = o.poziome?.H ?? 0;

        return H > 0 ? [{ ...o, osie: o.osie.map((os) => ({ ...os, P: H })) }] : [];
      }

      case 'temperatura': return rzut === 'boku' ? [o] : o.roznicaBok ? [{ ...o, roznica: o.roznicaBok }] : [];
      case 'skrecajacy':
      case 'skrecajace_liniowe': return [o];
      default: return o satisfies never;
    }
  });

  if (rzut === 'boku') return { ...projekt, obciazenia };

  const podpory = projekt.belka.podpory.flatMap((p) => {
    const { przesuw, obrot } = podporaWBok(p);

    return trzymaWBok(p) ? [{ ...p, wiezy: { ...p.wiezy, pion: przesuw, obrot } }] : [];
  });

  return { ...projekt, obciazenia, belka: { ...projekt.belka, podpory } };
}
