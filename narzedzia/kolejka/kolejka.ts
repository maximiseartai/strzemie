import type { Magazyn, Wpis, Zgloszenie } from './dziennik.ts';
import { git, jestWMain, opiszZmiane, przygotujDrzewo, sprobujGita, zbudujKandydata, type OdtworzDlug } from './drzewo.ts';
import { przetworzPaczke, wybierzPaczke, type WynikProby, type Zmiana } from './paczka.ts';

export interface Otoczenie {
  readonly repo: string;
  readonly drzewo: string;
  readonly main: string;
  readonly magazyn: Magazyn;
  readonly odtworzDlug: OdtworzDlug;
  readonly sprawdz: (sha: string) => Promise<WynikProby>;
  readonly powiedz: (wiersz: string) => void;
}

export function wirtualnyMain(main: string, wpisy: readonly Wpis[]): string {
  return wpisy.reduce((koniec, wpis) => (wpis.co === 'wyladowalaby' && wpis.main === koniec ? wpis.sha : koniec), main);
}

function zmianyPoWirtualnymMain(main: string, wpisy: readonly Wpis[]): ReadonlySet<string> {
  const galezie = new Set<string>();

  let koniec = main;

  for (const wpis of wpisy) {
    if (wpis.co === 'wyladowalaby' && wpis.main === koniec) {
      koniec = wpis.sha;
      wpis.galezie.forEach((galaz) => galezie.add(galaz));
    }
  }

  return galezie;
}

function ostatnieOdbicie(galaz: string, wpisy: readonly Wpis[]): string | undefined {
  const ostatni = wpisy.findLast((wpis) => (wpis.co === 'zgloszona' || wpis.co === 'odbita') && wpis.galaz === galaz);

  return ostatni?.co === 'odbita' ? ostatni.sha : undefined;
}

function zdanieKolejki(galaz: string, sha: string, wpisy: readonly Wpis[]): 'wyladowalaby' | 'odbita' | 'nie sprawdzona' {
  const ostatni = wpisy.findLast((wpis) => (wpis.co === 'odbita' && wpis.sha === sha) || (wpis.co === 'wyladowalaby' && wpis.galezie.includes(galaz)));

  return ostatni?.co === 'odbita' || ostatni?.co === 'wyladowalaby' ? ostatni.co : 'nie sprawdzona';
}

export function zglos({ repo, magazyn }: Otoczenie, galezie: readonly string[]): void {
  for (const galaz of galezie) {
    git(repo, 'rev-parse', '--verify', `refs/heads/${galaz}`);
  }

  const obecne = magazyn.zgloszenia().filter((zgloszenie) => !galezie.includes(zgloszenie.galaz));

  magazyn.zapiszZgloszenia([...obecne, ...galezie.map((galaz): Zgloszenie => ({ galaz, zgloszona: new Date().toISOString() }))]);
  galezie.forEach((galaz) => {
    magazyn.dopisz({ co: 'zgloszona', galaz });
  });
}

export function wycofaj({ magazyn }: Otoczenie, galaz: string): void {
  magazyn.zapiszZgloszenia(magazyn.zgloszenia().filter((zgloszenie) => zgloszenie.galaz !== galaz));
  magazyn.dopisz({ co: 'wycofana', galaz });
}

export function uzgodnijZMain(otoczenie: Otoczenie): void {
  const { repo, main, magazyn } = otoczenie;

  for (const { galaz } of magazyn.zgloszenia()) {
    const { dobrze, wyjscie: sha } = sprobujGita(repo, ['rev-parse', '--verify', '--quiet', `refs/heads/${galaz}`]);

    if (!dobrze) {
      wycofaj(otoczenie, galaz);
    } else if (jestWMain(repo, main, sha)) {
      magazyn.dopisz({ co: 'jest-w-main', galaz, sha, zdaniemKolejki: zdanieKolejki(galaz, sha, magazyn.wpisy()) });
      magazyn.zapiszZgloszenia(magazyn.zgloszenia().filter((zgloszenie) => zgloszenie.galaz !== galaz));
    }
  }
}

export function czekajace({ repo, main, magazyn }: Otoczenie): Zmiana[] {
  const wpisy = magazyn.wpisy();

  const sprawdzone = zmianyPoWirtualnymMain(git(repo, 'rev-parse', main), wpisy);

  return magazyn.zgloszenia().flatMap(({ galaz }) => {
    const zmiana = opiszZmiane(repo, main, galaz);

    return sprawdzone.has(galaz) || ostatnieOdbicie(galaz, wpisy) === zmiana.sha ? [] : [zmiana];
  });
}

export async function przejdz(otoczenie: Otoczenie): Promise<void> {
  const { repo, drzewo, main, magazyn, odtworzDlug, sprawdz, powiedz } = otoczenie;

  await magazyn.zBlokada(async () => {
    uzgodnijZMain(otoczenie);

    const paczka = wybierzPaczke(czekajace(otoczenie));

    if (paczka.length === 0) {
      powiedz('Nic nie czeka na sprawdzenie.');

      return;
    }

    przygotujDrzewo(repo, drzewo);

    const poczatek = wirtualnyMain(git(repo, 'rev-parse', main), magazyn.wpisy());

    let podstawa = poczatek;

    let galezie: readonly string[] = [];

    await przetworzPaczke(poczatek, paczka, {
      zbuduj: (naCzym, zmiany) => {
        const kandydat = zbudujKandydata(drzewo, naCzym, zmiany, odtworzDlug);

        podstawa = naCzym;
        galezie = kandydat.zmiany.map(({ galaz }) => galaz);
        powiedz(`Kandydat ${kandydat.sha} na ${naCzym.slice(0, 8)}: ${galezie.join(', ')}`);

        return Promise.resolve(kandydat);
      },
      sprawdz: async (sha) => {
        const wynik = await sprawdz(sha);

        magazyn.dopisz({ co: 'proba', sha, main: podstawa, galezie, wynik: wynik.przeszla ? 'PASS' : 'FAIL', powody: wynik.powody });
        powiedz(`Bramka na ${sha.slice(0, 8)}: ${wynik.przeszla ? 'PASS' : `FAIL, ${wynik.powody.join('; ')}`}`);

        return wynik;
      },
      wyladuj: ({ sha, zmiany }) => {
        magazyn.dopisz({ co: 'wyladowalaby', sha, drzewo: git(drzewo, 'rev-parse', `${sha}^{tree}`), main: podstawa, galezie: zmiany.map(({ galaz }) => galaz) });
        powiedz(`Przewinęłabym main na ${sha}. To tryb cienia, więc main zostaje bez zmian.`);

        return Promise.resolve();
      },
      odbij: ({ galaz, sha }, powody) => {
        magazyn.dopisz({ co: 'odbita', galaz, sha, powody });
        powiedz(`Odbiłabym ${galaz}: ${powody.join('; ')}`);

        return Promise.resolve();
      },
    });
  });
}

export function raport(wpisy: readonly Wpis[]): string[] {
  const proby = wpisy.flatMap((wpis) => (wpis.co === 'proba' ? [wpis] : []));

  const odbite = wpisy.flatMap((wpis) => (wpis.co === 'odbita' ? [wpis] : []));

  const wMain = wpisy.flatMap((wpis) => (wpis.co === 'jest-w-main' ? [wpis] : []));

  const potem = wpisy.flatMap((wpis) => (wpis.co === 'znalezione-potem' ? [wpis] : []));

  const zeZdaniem = (zdanie: string) => wMain.filter(({ zdaniemKolejki }) => zdaniemKolejki === zdanie);

  return [
    `Próby bramki: ${proby.length}, z tego PASS ${proby.filter(({ wynik }) => wynik === 'PASS').length}.`,
    `W main są ${wMain.length} zmiany z kolejki: ${zeZdaniem('wyladowalaby').length} zgodnie z nią, ${zeZdaniem('odbita').length} mimo odbicia, ${zeZdaniem('nie sprawdzona').length} bez jej sprawdzenia.`,
    ...zeZdaniem('odbita').map(({ galaz }) => `  mimo odbicia: ${galaz}`),
    `Zatrzymała bramka: ${odbite.length}.`,
    ...odbite.map(({ galaz, powody }) => `  ${galaz}: ${powody.join('; ')}`),
    `Znalezione potem: ${potem.length}, bez blokady ${potem.filter(({ blokada }) => blokada === '').length}.`,
    ...potem.map(({ gdzie, opis, blokada }) => `  ${gdzie}: ${opis}. Blokada: ${blokada === '' ? 'BRAK' : blokada}`),
  ];
}
