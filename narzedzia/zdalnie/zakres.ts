import { wybierzTesty } from '../szybko/wybierz-testy.ts';

const NIE_ZMIENIA_PROGRAMU = /\.md$|\.test\.ts$|^\.agents\/|^\.gitignore$|^narzedzia\/(?:kolejka|lint|modele|oxlint|proba|szybko|testy|zdalnie)\//u;

const TEZ_BEZ_WPLYWU = new Map([
  ['przegladarka', /^aplikacja\/pulpit\/|^weryfikacja\/|^narzedzia\/(?:szybkosc|vitest)\//u],
  ['pulpit', /^aplikacja\/web\/e2e\/|^weryfikacja\/|^narzedzia\/(?:szybkosc|vitest)\//u],
  ['szybkosc', /^aplikacja\/(?:pulpit|web\/e2e)\/|^weryfikacja\/|^narzedzia\/vitest\//u],
  ['weryfikacja', /^aplikacja\/|^narzedzia\/(?:szybkosc|vitest)\//u],
]);

const WLASNE_TESTY = new Map([
  ['modele', /^\.agents\/|^narzedzia\/modele\//u],
  ['przegladarka', /^aplikacja\/web\/e2e\//u],
  ['pulpit', /^aplikacja\/pulpit\/e2e\//u],
]);

const PLAYWRIGHT_WIDZI_IMPORT = /^aplikacja\/web\/e2e\/.*\.ts$|^(?:pakiety|aplikacja)\/[^/]+\/testy\/.*\.ts$/u;

export const PLIK_E2E = /^aplikacja\/web\/e2e\/.*\.test\.ts$/u;

const SPRAWDZAJA_TESTY_NARZEDZI = /^narzedzia\/(?!vitest\/)|^\.agents\/|^\.github\/|^\.oxlintrc\.json$/u;

const TEST_NARZEDZI = /^narzedzia\/testy\//u;

const CZYTA_Z_DYSKU = /\b(?:readFile|readdir|glob|execFile|spawn)(?:Sync)?\(/u;

export type Zakres = { readonly ile: 'wszystko' | 'nic'; readonly dlaczego: string } | { readonly ile: 'pliki'; readonly dlaczego: string; readonly pliki: readonly string[]; readonly zIlu: number };

export const sprawdzajaToTestyNarzedzi = (plik: string): boolean => SPRAWDZAJA_TESTY_NARZEDZI.test(plik);

export interface Testy {
  readonly dla: ReadonlyMap<string, readonly string[]>;
  readonly tresci: ReadonlyMap<string, string>;
}

export function zakresTestow(zmienione: readonly string[], { dla, tresci }: Testy): Zakres {
  if (zmienione.length === 0) return { ile: 'nic', dlaczego: 'nic się nie zmieniło' };
  const narzedzia = zmienione.filter(sprawdzajaToTestyNarzedzi);
  const { wszystkie, dlaczego, testy } = wybierzTesty(zmienione.filter((plik) => !narzedzia.includes(plik)), dla);

  if (wszystkie) return { ile: 'wszystko', dlaczego };
  const bezGrafu = [...tresci].flatMap(([plik, tresc]) => (CZYTA_Z_DYSKU.test(tresc) || (narzedzia.length > 0 && TEST_NARZEDZI.test(plik)) ? [plik] : []));

  return { ile: 'pliki', dlaczego: `${dlaczego}, a ${bezGrafu.length} czyta pliki z dysku albo sprawdza narzędzia`, pliki: [...new Set([...testy, ...narzedzia.flatMap((plik) => dla.get(plik) ?? []), ...bezGrafu])].toSorted(), zIlu: tresci.size };
}

export function istotneDla(zadanie: string, zmienione: readonly string[]): string[] {
  return zmienione.filter((plik) => WLASNE_TESTY.get(zadanie)?.test(plik) === true || (!NIE_ZMIENIA_PROGRAMU.test(plik) && TEZ_BEZ_WPLYWU.get(zadanie)?.test(plik) !== true));
}

export interface TestyPrzegladarki {
  readonly zeZmianaWImportach: () => Promise<readonly string[]>;
  readonly ile: number;
}

export async function zakresPrzegladarki(zmienione: readonly string[], { zeZmianaWImportach, ile }: TestyPrzegladarki): Promise<Zakres> {
  const istotne = istotneDla('przegladarka', zmienione);
  const wProgramie = istotne.find((plik) => !PLAYWRIGHT_WIDZI_IMPORT.test(plik));

  if (wProgramie !== undefined) return { ile: 'wszystko', dlaczego: `${wProgramie} zmienia program` };
  const pliki = istotne.length === 0 ? [] : await zeZmianaWImportach();

  return pliki.length === 0 ? { ile: 'nic', dlaczego: 'zmiana jej nie dotyka' } : { ile: 'pliki', dlaczego: 'zmieniły się tylko testy', pliki, zIlu: ile };
}

export function zakresCalegoZadania(zadanie: string, zmienione: readonly string[]): Zakres {
  const [pierwszy] = istotneDla(zadanie, zmienione);

  return pierwszy === undefined ? { ile: 'nic', dlaczego: 'zmiana go nie dotyka' } : { ile: 'wszystko', dlaczego: `zmienił się ${pierwszy}` };
}

export function ileCzesci(czesciCalosci: number, praca: { readonly wybranaS: number; readonly calaS: number }): number {
  return Math.min(czesciCalosci, Math.max(1, Math.ceil((czesciCalosci * praca.wybranaS) / praca.calaS)));
}

interface Podsumowanie {
  readonly zakresy: ReadonlyMap<string, Zakres>;
  readonly wBramce: readonly string[];
}

export function czegoNiePuszczono({ zakresy, wBramce }: Podsumowanie): string[] {
  return wBramce.flatMap((zadanie) => {
    const zakres = zakresy.get(zadanie);

    if (zakres === undefined) return [`${zadanie}: całe, bo nikt o to nie prosił`];

    if (zakres.ile === 'nic') return [`${zadanie}: całe, bo ${zakres.dlaczego}`];

    return zakres.ile === 'pliki' && zakres.pliki.length < zakres.zIlu ? [`${zadanie}: ${zakres.zIlu - zakres.pliki.length} z ${zakres.zIlu} plików. Wybór: ${zakres.dlaczego}`] : [];
  });
}
