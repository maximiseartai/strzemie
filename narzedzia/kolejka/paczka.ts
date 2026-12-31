export interface Zmiana {
  readonly galaz: string;
  readonly sha: string;
  readonly pliki: readonly string[];
}

export interface Kandydat {
  readonly sha: string;
  readonly zmiany: readonly Zmiana[];
  readonly niePasuja: readonly { readonly zmiana: Zmiana; readonly powod: string }[];
}

export interface WynikProby {
  readonly przeszla: boolean;
  readonly powody: readonly string[];
}

export interface Swiat {
  readonly zbuduj: (main: string, zmiany: readonly Zmiana[]) => Promise<Kandydat>;
  readonly sprawdz: (sha: string) => Promise<WynikProby>;
  readonly wyladuj: (kandydat: Kandydat) => Promise<void>;
  readonly odbij: (zmiana: Zmiana, powody: readonly string[]) => Promise<void>;
}

export const NAJWIECEJ_W_PACZCE = 3;

const ZAWSZE_SAME = ['pakiety/silnik/', 'pakiety/uklady/', 'narzedzia/', '.github/'];

export function idzieSama({ pliki }: Zmiana): boolean {
  return pliki.some((plik) => ZAWSZE_SAME.some((katalog) => plik.startsWith(katalog)) && plik !== 'narzedzia/lint/dlug.json');
}

export function wybierzPaczke(kolejka: readonly Zmiana[]): Zmiana[] {
  const [pierwsza, ...reszta] = kolejka;

  if (pierwsza === undefined) {
    return [];
  }

  return idzieSama(pierwsza) ? [pierwsza] : [pierwsza, ...reszta.filter((zmiana) => !idzieSama(zmiana)).slice(0, NAJWIECEJ_W_PACZCE - 1)];
}

export async function przetworzPaczke(main: string, zmiany: readonly Zmiana[], swiat: Swiat): Promise<string> {
  const kandydat = await swiat.zbuduj(main, zmiany);

  for (const { zmiana, powod } of kandydat.niePasuja) {
    await swiat.odbij(zmiana, [powod]);
  }

  const [pierwsza, ...pozostale] = kandydat.zmiany;

  if (pierwsza === undefined) {
    return main;
  }

  const { przeszla, powody } = await swiat.sprawdz(kandydat.sha);

  if (przeszla) {
    await swiat.wyladuj(kandydat);

    return kandydat.sha;
  }

  if (pozostale.length === 0) {
    await swiat.odbij(pierwsza, powody);

    return main;
  }

  const polowa = Math.ceil(kandydat.zmiany.length / 2);

  const poPierwszej = await przetworzPaczke(main, kandydat.zmiany.slice(0, polowa), swiat);

  return przetworzPaczke(poPierwszej, kandydat.zmiany.slice(polowa), swiat);
}
