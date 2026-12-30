/** Nazwy z obcego programu bywają dłuższe niż nasze i powtarzają się między arkuszami. Tu dostają krótki, jedyny odpowiednik. */
const NAJDLUZSZA = 40;

export interface Nazwy {
  /** Ta sama obca nazwa daje zawsze tę samą naszą. */
  dla(obca: string): string;
  /** Nazwa dla rzeczy, której w obcym pliku nie ma, na przykład dla części podzielonego pręta. */
  nowa(wzor: string): string;
  zna(obca: string): boolean;
}

export function nazwy(): Nazwy {
  const nasza = new Map<string, string>();
  const zajete = new Set<string>();
  const nowa = (wzor: string): string => {
    const krotka = wzor.slice(0, NAJDLUZSZA) || 'bez nazwy';
    let wynik = krotka;
    for (let nr = 2; zajete.has(wynik); nr++) wynik = `${krotka.slice(0, NAJDLUZSZA - 1 - String(nr).length)}-${nr}`;
    zajete.add(wynik);
    return wynik;
  };
  return {
    nowa,
    zna: (obca) => nasza.has(obca),
    dla(obca) {
      let n = nasza.get(obca);
      if (n === undefined) nasza.set(obca, (n = nowa(obca)));
      return n;
    },
  };
}
