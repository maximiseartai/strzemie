import { wymagane } from '@strzemie/silnik/krotki';

/** Podział notki na kartki. Sama arytmetyka na zmierzonych wysokościach, więc podgląd i wydruk to te same strony. */

export interface ZmierzonaSekcja {
  klucz: string;
  /** Tytuł powtarza się na każdej kartce, na którą sekcja przechodzi. */
  tytul: number;
  /** Wysokości części, których nie wolno przełamać: tabela, wzór, rysunek. */
  kawalki: readonly number[];
  wierszeTabel?: ReadonlyMap<number, readonly number[]>;
  odNowejStrony: boolean;
  wCalosci?: boolean;
}

/** Części sekcji od `od` (włącznie) do `do` (bez niej), które leżą na jednej kartce. */
export interface Fragment {
  klucz: string;
  od: number;
  do: number;
  odWiersza?: number;
  doWiersza?: number;
}

/** Każda część kończy się odstępem co najmniej tej wysokości. Na samym dole kartki nie jest potrzebny. */
export const LUZ = 8;

interface Czesc {
  kawalek: number;
  wiersz: number | null;
  ostatni: boolean;
  wysokosc: number;
  nadWierszem: number;
}

const naCzesci = ({ kawalki, wierszeTabel }: Pick<ZmierzonaSekcja, 'kawalki' | 'wierszeTabel'>): Czesc[] => kawalki.flatMap((calosc, kawalek): Czesc[] => {
  const wiersze = wierszeTabel?.get(kawalek);

  if (!wiersze) return [{ kawalek, wiersz: null, ostatni: true, wysokosc: calosc, nadWierszem: 0 }];
  const nadWierszem = calosc - wiersze.reduce((s, h) => s + h, 0);

  return wiersze.map((wysokosc, wiersz) => ({ kawalek, wiersz, ostatni: wiersz === wiersze.length - 1, wysokosc, nadWierszem }));
});

const miejsce = ({ wysokosc, nadWierszem, wiersz }: Czesc, pierwszaNaKartce: boolean): number => wysokosc + (pierwszaNaKartce || wiersz === 0 ? nadWierszem : 0);

function fragment(klucz: string, pierwsza: Czesc, ostatnia: Czesc): Fragment {
  const f: Fragment = { klucz, od: pierwsza.kawalek, do: ostatnia.kawalek + 1 };

  if (pierwsza.wiersz) f.odWiersza = pierwsza.wiersz;

  if (ostatnia.wiersz !== null && !ostatnia.ostatni) f.doWiersza = ostatnia.wiersz + 1;

  return f;
}

export function rozlozNaStrony(sekcje: readonly ZmierzonaSekcja[], wysokosc: number): Fragment[][] {
  const strony: Fragment[][] = [[]];
  let wolne = wysokosc;

  const nowaStrona = () => {
    if (wymagane(strony.at(-1), 'strona').length === 0) return;
    strony.push([]);
    wolne = wysokosc;
  };

  for (const { klucz, tytul, odNowejStrony, wCalosci = false, ...tresc } of sekcje) {
    const calosc = tytul + tresc.kawalki.reduce((s, h) => s + h, 0);

    if (odNowejStrony || (wCalosci && calosc > wolne + LUZ && calosc <= wysokosc + LUZ)) nowaStrona();
    const czesci = naCzesci(tresc);
    let i = 0;

    while (i < czesci.length) {
      const pierwsza = wymagane(czesci[i], 'część');

      if (tytul + miejsce(pierwsza, true) > wolne + LUZ) nowaStrona();
      wolne -= tytul + miejsce(pierwsza, true);
      i++;

      while (i < czesci.length && miejsce(wymagane(czesci[i], 'część'), false) <= wolne + LUZ) wolne -= miejsce(wymagane(czesci[i++], 'część'), false);
      wymagane(strony.at(-1), 'strona').push(fragment(klucz, pierwsza, wymagane(czesci[i - 1], 'część')));

      if (i < czesci.length) nowaStrona();
    }
  }

  return strony;
}

export function porcje<T>(lista: readonly T[], ile: number): T[][] {
  return Array.from({ length: Math.ceil(lista.length / ile) }, (_, i) => lista.slice(i * ile, (i + 1) * ile));
}

/** Porcje, z których każda mieści się na kartce, gdy wiersze mają różną wysokość. Wiersz wyższy od kartki dostaje własną porcję. */
export function porcjeNaKartke<T>(lista: readonly T[], wysokosc: (t: T) => number, max: number): T[][] {
  const wynik: T[][] = [];
  let zajete = Number.POSITIVE_INFINITY;

  for (const t of lista) {
    const h = wysokosc(t);

    if (zajete + h > max) {
      wynik.push([]);
      zajete = 0;
    }

    wymagane(wynik.at(-1), 'wynik').push(t);
    zajete += h;
  }

  return wynik;
}
