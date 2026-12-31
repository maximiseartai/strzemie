import { NORMY, type IdNormy } from '@strzemie/silnik';
import { zapis, zapisKrotko } from '@strzemie/silnik/zapis';
import {
  drugiRzad, PROGI_DRUGIEGO_RZEDU, ramaWKombinacjach, rozdzialDrugiegoRzedu, rozdzialSilyKrytycznej, skladKombinacji, statecznoscRamy, wyboczenie,
  type Policzony, type Rozdzial, type StatecznoscRamy, type Uklad, type WynikStatecznosci,
} from '@strzemie/uklady';
import { jestKratownica, nazwaPreta, pret } from './uklad.ts';
import { opisKombinacji } from './schematy.ts';
import type { RamaNaEkranie } from './obwiednia.ts';

export interface WyboczenieNaEkranie {
  wynik: WynikStatecznosci;
  kombinacja: string | null;
}

export function policzWyboczenie(u: Uklad, w: Pick<RamaNaEkranie, 'policzony'>): WyboczenieNaEkranie {
  const r = u.obwiednia ? ramaWKombinacjach(u) : null;
  const wynik = statecznoscRamy(r?.ok ? r : w.policzony);
  const kombinacja = wynik.ok ? wynik.wynik.kombinacja : null;

  return { wynik, kombinacja: r?.ok && kombinacja ? opisKombinacji(u, skladKombinacji(r, kombinacja)) : null };
}

const PODZIALY_NA_ZAJECIACH = [1, 2, 4];

export function krokiStatecznosci(rama: Policzony, mnozniki: readonly number[]): Rozdzial[] {
  const krytyczna = wyboczenie(rama, mnozniki, { elementy: PODZIALY_NA_ZAJECIACH, postac: false });

  if (krytyczna.mnoznik === null) return krytyczna.uwagi.length > 0 ? [rozdzialSilyKrytycznej(rama, krytyczna)] : [];

  return [rozdzialSilyKrytycznej(rama, krytyczna), rozdzialDrugiegoRzedu(rama, drugiRzad(rama, mnozniki))];
}

export const punktNormy = ({ norma, punkt }: { norma: IdNormy; punkt: string }): string => `${NORMY[norma].znak}, ${punkt}`;

const NA_PROCENTY = 100;

export function razySlownie(v: number): string {
  const liczba = zapisKrotko(v, v < 10 ? 2 : 1);

  return `${liczba} ${liczba.includes(',') ? 'raza' : 'razy'}`;
}

const coWyboczy = (u: Uklad): string => (jestKratownica(u) ? 'Kratownica' : 'Rama');

export const zdanieWyboczenia = (u: Uklad, { mnoznik }: Pick<StatecznoscRamy, 'mnoznik'>): string => (mnoznik > 1
  ? `${coWyboczy(u)} wyboczy się, gdy wszystkie obciążenia wzrosną ${razySlownie(mnoznik)}`
  : `${coWyboczy(u)} wyboczy się już przy ${zapis(mnoznik * NA_PROCENTY, 0)}% tych obciążeń`);

const spis = (nazwy: readonly string[]): string => (nazwy.length < 2 ? nazwy.join('') : `${nazwy.slice(0, -1).join(', ')} i ${nazwy.at(-1)!}`);

export function zdanieKratownicy({ sciskane }: Pick<StatecznoscRamy, 'sciskane'>): string {
  const pierwsze = sciskane.filter((c) => c.decyduje).flatMap((c) => c.prety);

  return `Zaczyna się w ${pierwsze.length === 1 ? 'pręcie' : 'prętach'} ${spis(pierwsze)}. To siła dla idealnie prostych prętów. Norma zmniejsza ją za krzywiznę, więc nośność jest mniejsza.`;
}

function przyrostSlownie(powiekszenie: number | null): string {
  const procent = ((powiekszenie ?? 1) - 1) * NA_PROCENTY;

  return procent < 1 ? 'mniej niż 1%' : `około ${zapis(procent, 0)}%`;
}

export function zdanieDrugiegoRzedu({ potrzeba, powiekszenie, zelbet }: Pick<StatecznoscRamy, 'potrzeba' | 'powiekszenie' | 'zelbet'>): string {
  const { stal, zwiekszenie, zelbet: beton } = PROGI_DRUGIEGO_RZEDU;
  const przyrost = przyrostSlownie(powiekszenie);
  const granica = zelbet ? `Norma pozwala pominąć mniej niż ${zapis(beton.przyrost * NA_PROCENTY, 0)}% (${punktNormy(beton)}).` : `Norma pozwala go pominąć, gdy mnożnik ma co najmniej ${stal.mnoznik} (${punktNormy(stal)}).`;

  switch (potrzeba) {
    case 'pomijalny': return `Drugiego rzędu nie trzeba liczyć. Momenty od przechyłu wzrosłyby o ${przyrost}. ${granica}`;
    case 'zwiekszenie': return `Trzeba uwzględnić drugi rząd. Momenty od przechyłu rosną o ${przyrost}, bo mnoży się je przez 1/(1 − 1/α). ${granica}`;
    case 'dokladny': return `Drugi rząd trzeba policzyć dokładnie, bo poniżej mnożnika ${zwiekszenie.mnoznik} sam współczynnik nie wystarcza (${punktNormy(zwiekszenie)}). Pomogą grubsze słupy albo stężenie.`;
    case 'wyboczona': return 'Pogrub najbardziej ściskane słupy albo dodaj stężenie.';
    default: return potrzeba satisfies never;
  }
}

export function zalozeniaWyboczenia(u: Uklad, { zelbet }: Pick<StatecznoscRamy, 'zelbet'>): string[] {
  return [
    ...(zelbet ? ['Rygle z betonu mają połowę sztywności, bo są zarysowane, a słupy całą. Rysy i pełzanie słupa program liczy, gdy otworzysz go osobno.'] : []),
    ...(u.ruchy ? ['Rysunek jest płaski, więc wyboczenia w głąb ten rachunek nie widzi.'] : []),
    ...(u.obwiednia ? [] : ['Obciążenia są takie, jak je położono, bez współczynników z normy.']),
  ];
}

export interface WierszWyboczenia {
  klucz: string;
  nazwa: string;
  N: number;
  Nkr: number;
  L: number;
  l0: number;
  decyduje: boolean;
}

const NAJWIECEJ_PRETOW_KRATY = 8;

export function wierszeWyboczenia(u: Uklad, { sciskane }: Pick<StatecznoscRamy, 'sciskane'>): WierszWyboczenia[] {
  const slupy = sciskane.filter((c) => c.slup);

  return (slupy.length > 0 ? slupy : sciskane.slice(0, NAJWIECEJ_PRETOW_KRATY)).map(({ prety: [pierwszy, ...reszta], N, Nkr, L, l0, decyduje }) => ({
    klucz: pierwszy!, nazwa: reszta.length === 0 ? nazwaPreta(u, pret(u, pierwszy!)) : `${nazwaPreta(u, pret(u, pierwszy!))} do ${reszta.at(-1)!}`, N, Nkr, L, l0, decyduje,
  }));
}
