import { DLUG, repoZDlugiem, type Wynik } from './proba-repo.ts';
import { JEDEN_KOMENTARZ, STARY } from './probne-pliki.ts';

export interface ZlyPlik {
  readonly nazwa: string;
  readonly plik: string;
  readonly tresc: string;
  readonly powod: string;
}

interface SprawdzonaPartia {
  readonly lint: Wynik;
  readonly zapis: Wynik;
  readonly dlugPrzed: string;
  readonly dlugPo: string;
}

const DOWOLNA_NAZWA = /now[ey](?=[^/]*$)/i;

function powtorzoneDowolneNazwyZNumerem(pliki: readonly ZlyPlik[]): ZlyPlik[] {
  const ile = new Map<string, number>();

  return pliki.map((zly) => {
    const numer = (ile.get(zly.plik) ?? 0) + 1;

    ile.set(zly.plik, numer);

    return numer === 1 ? zly : { ...zly, plik: zly.plik.replace(DOWOLNA_NAZWA, (nazwa) => `${nazwa}-${numer}`) };
  });
}

export function partieBezPowtorzonychPlikow(zlePliki: readonly ZlyPlik[]): ZlyPlik[][] {
  const partie: ZlyPlik[][] = [];

  for (const zly of powtorzoneDowolneNazwyZNumerem(zlePliki)) {
    const wolna = partie.find((partia) => partia.every(({ plik }) => plik !== zly.plik));

    if (wolna) {
      wolna.push(zly);
    } else {
      partie.push([zly]);
    }
  }

  return partie;
}

export function sprawdzRazem(partia: readonly ZlyPlik[]): () => Promise<SprawdzonaPartia> {
  let wynik: Promise<SprawdzonaPartia> | undefined;

  const sprawdz = async (): Promise<SprawdzonaPartia> => {
    const repo = await repoZDlugiem({ [STARY]: JEDEN_KOMENTARZ });

    await repo.zapisz(Object.fromEntries(partia.map(({ plik, tresc }) => [plik, tresc])));

    const lint = await repo.lint();

    const dlugPrzed = await repo.czytaj(DLUG);

    const zapis = await repo.zapiszDlug();

    return { lint, zapis, dlugPrzed, dlugPo: await repo.czytaj(DLUG) };
  };

  return () => (wynik ??= sprawdz());
}
