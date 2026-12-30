/** Podział notki na kartki. Sama arytmetyka na zmierzonych wysokościach, więc podgląd i wydruk to te same strony. */

export interface ZmierzonaSekcja {
  klucz: string;
  /** Tytuł powtarza się na każdej kartce, na którą sekcja przechodzi. */
  tytul: number;
  /** Wysokości części, których nie wolno przełamać: tabela, wzór, rysunek. */
  kawalki: readonly number[];
  odNowejStrony: boolean;
}

/** Części sekcji od `od` (włącznie) do `do` (bez niej), które leżą na jednej kartce. */
export interface Fragment {
  klucz: string;
  od: number;
  do: number;
}

/** Każda część kończy się odstępem co najmniej tej wysokości. Na samym dole kartki nie jest potrzebny. */
export const LUZ = 8;

export function rozlozNaStrony(sekcje: readonly ZmierzonaSekcja[], wysokosc: number): Fragment[][] {
  const strony: Fragment[][] = [[]];
  let wolne = wysokosc;
  const nowaStrona = () => {
    if (strony.at(-1)!.length === 0) return;
    strony.push([]);
    wolne = wysokosc;
  };
  for (const { klucz, tytul, kawalki, odNowejStrony } of sekcje) {
    if (odNowejStrony) nowaStrona();
    let i = 0;
    while (i < kawalki.length) {
      // Tytuł nigdy nie zostaje sam na dole kartki.
      if (tytul + kawalki[i]! > wolne + LUZ) nowaStrona();
      wolne -= tytul;
      const od = i;
      do wolne -= kawalki[i++]!;
      while (i < kawalki.length && kawalki[i]! <= wolne + LUZ);
      strony.at(-1)!.push({ klucz, od, do: i });
      if (i < kawalki.length) nowaStrona();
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
    wynik.at(-1)!.push(t);
    zajete += h;
  }
  return wynik;
}
