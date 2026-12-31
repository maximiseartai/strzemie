export interface BrzegPrzesla {
  readonly lico: number;
  readonly drugiKoniec: number;
}

interface Kawalek {
  readonly od: number;
  readonly do: number;
}

const wspolnaDlugosc = (a: Kawalek, b: Kawalek): number => Math.min(a.do, b.do) - Math.max(a.od, b.od);

export function jestPretemPrzesla(kawalek: Kawalek, { lico, drugiKoniec }: BrzegPrzesla, zakotwienie_mm: number): boolean {
  const przeslo = { od: Math.min(lico, drugiKoniec), do: Math.max(lico, drugiKoniec) };

  return wspolnaDlugosc(kawalek, przeslo) >= Math.min(zakotwienie_mm / 1e3, przeslo.do - przeslo.od) - 1e-9;
}
