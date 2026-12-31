import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { createWriteStream, lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';

import { historiaZTegoKomputera } from '../ci/historia-e2e.ts';
import type { Sprawdzenie } from './sprawdzenia.ts';
import type { WynikZdalny } from './zdalna.ts';

export interface WynikSprawdzenia {
  readonly id: string;
  readonly gdzie: 'GitHub' | 'ten komputer';
  readonly polecenie: string;
  readonly wynik: 'PASS' | 'FAIL';
  readonly dowod: string;
  readonly ostrzezenia: readonly string[];
  readonly czasS: number;
  readonly obciazenie: number;
  readonly dziennik: string;
}

export interface WynikBramki {
  readonly sha: string;
  readonly wynik: 'PASS' | 'FAIL';
  readonly pelna: boolean;
  readonly poczatek: string;
  readonly koniec: string | null;
  readonly powody: readonly string[];
  readonly ostrzezenia: readonly string[];
  readonly sprawdzenia: readonly WynikSprawdzenia[];
}

export interface Zlecenie {
  readonly katalog: string;
  readonly sprawdzenia: readonly Sprawdzenie[];
  readonly wymagane: readonly string[];
  readonly wybrane: readonly string[];
  readonly czesc: number | undefined;
  readonly limitRdzeni: number;
  readonly naZywo: boolean;
  readonly zdalnie: (sha: string, sprawdzenia: readonly Sprawdzenie[]) => Promise<WynikZdalny>;
}

interface OcenaDowodu {
  readonly wystarcza: boolean;
  readonly opis: string;
}

export const KATALOG_WYNIKOW = '.bramka';

const NIEURUCHOMIONE = 'nieuruchomione';

const WINDOWS = process.platform === 'win32';

const trwajace = new Set<ChildProcess>();

export function przerwijWszystko(): void {
  for (const { pid } of trwajace) {
    if (pid !== undefined && WINDOWS) {
      execFileSync('taskkill', ['/T', '/F', '/PID', String(pid)], { stdio: 'ignore' });
    } else if (pid !== undefined) {
      process.kill(-pid, 'SIGTERM');
    }
  }
}

function git(katalog: string, ...argumenty: readonly string[]): string {
  return execFileSync('git', argumenty, { cwd: katalog, encoding: 'utf8', maxBuffer: 2 ** 28 }).trimEnd();
}

function zmienionePliki(katalog: string): string[] {
  return git(katalog, 'status', '--porcelain', '--untracked-files=all')
    .split('\n')
    .filter(Boolean)
    .map((wiersz) => (wiersz.startsWith('??') ? `nowy plik ${wiersz.slice(3)}` : `zmieniony plik ${wiersz.slice(3)}`));
}

function ruszoneOd(katalog: string, odMs: number): string[] {
  return git(katalog, 'ls-files', '-z')
    .split('\0')
    .flatMap((plik) => (plik !== '' && (lstatSync(join(katalog, plik), { throwIfNoEntry: false })?.ctimeMs ?? Number.POSITIVE_INFINITY) > odMs ? [`zmieniony plik ${plik}`] : []));
}

function polecenieCzesci({ id, polecenie, github }: Sprawdzenie, czesc: number | undefined): string {
  if (czesc === undefined) {
    return polecenie;
  }

  if ('dlaczegoNie' in github || !Number.isInteger(czesc) || czesc < 1 || czesc > github.czesci) {
    throw new Error(`Sprawdzenie „${id}” nie ma części ${czesc}.`);
  }

  return `${polecenie}${github.wyborCzesci(czesc, github.czesci)}`;
}

function ocenDowod({ dowod, pominiete }: Sprawdzenie, wyjscie: string): OcenaDowodu {
  const trafienia = [...wyjscie.matchAll(dowod.wzor)];

  const liczba = dowod.licz === 'trafienia' ? trafienia.length : Number(trafienia[0]?.[1] ?? 0);

  const ilePominietych = pominiete?.exec(wyjscie)?.[1];

  const wystarcza = liczba >= Math.max(1, dowod.najmniej);

  return {
    wystarcza,
    opis: `${liczba} ${dowod.czego}${ilePominietych === undefined ? '' : `, pominięte ${ilePominietych}`}${wystarcza ? '' : `, a trzeba co najmniej ${Math.max(1, dowod.najmniej)}`}`,
  };
}

function uruchomJedno(sprawdzenie: Sprawdzenie, zlecenie: Zlecenie, katalogWynikow: string): Promise<WynikSprawdzenia> {
  const polecenie = polecenieCzesci(sprawdzenie, zlecenie.czesc);

  const dziennik = join(katalogWynikow, `${sprawdzenie.id}.log`);

  const poczatek = performance.now();

  const obciazenie = Math.round(loadavg()[0] ?? 0);

  return new Promise((gotowe) => {
    const plik = createWriteStream(join(zlecenie.katalog, dziennik));

    const proces = spawn(polecenie, {
      cwd: zlecenie.katalog,
      shell: true,
      detached: !WINDOWS,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, FORCE_COLOR: undefined, NO_COLOR: '1' },
    });

    let wyjscie = '';

    trwajace.add(proces);

    for (const strumien of [proces.stdout, proces.stderr]) {
      strumien.setEncoding('utf8').on('data', (kawalek: string) => {
        wyjscie += kawalek;
        plik.write(kawalek);

        if (zlecenie.naZywo) {
          process.stdout.write(kawalek);
        }
      });
    }

    proces.on('close', (kod, sygnal) => {
      trwajace.delete(proces);

      const { wystarcza, opis } = ocenDowod(sprawdzenie, stripVTControlCharacters(wyjscie));

      const zakonczenie = kod === 0 ? '' : `, ${sygnal === null ? `kod ${kod}` : `przerwane przez ${sygnal}`}`;

      const wynik: WynikSprawdzenia = {
        id: sprawdzenie.id,
        gdzie: 'ten komputer',
        polecenie,
        wynik: kod === 0 && wystarcza ? 'PASS' : 'FAIL',
        dowod: `${opis}${zakonczenie}`,
        ostrzezenia: sprawdzenie.ostrzezenia === undefined ? [] : (stripVTControlCharacters(wyjscie).match(sprawdzenie.ostrzezenia) ?? []),
        czasS: Math.round((performance.now() - poczatek) / 1000),
        obciazenie,
        dziennik,
      };

      plik.end(() => {
        gotowe(wynik);
      });
    });
  });
}

async function uruchomWKolejnosci(
  lista: readonly Sprawdzenie[],
  limitRdzeni: number,
  uruchom: (sprawdzenie: Sprawdzenie) => Promise<WynikSprawdzenia>,
): Promise<WynikSprawdzenia[]> {
  const czekaja = [...lista];

  const trwaja = new Map<string, { readonly rdzenie: number; readonly koniec: Promise<WynikSprawdzenia> }>();

  const wyniki: WynikSprawdzenia[] = [];

  while (wyniki.length < lista.length) {
    const zajete = [...trwaja.values()].reduce((razem, { rdzenie }) => razem + rdzenie, 0);

    const nastepne = czekaja.findIndex(
      ({ rdzenie }) => trwaja.size === 0 || zajete + rdzenie <= limitRdzeni,
    );

    const [sprawdzenie] = nastepne === -1 ? [] : czekaja.splice(nastepne, 1);

    if (sprawdzenie !== undefined) {
      trwaja.set(sprawdzenie.id, { rdzenie: sprawdzenie.rdzenie, koniec: uruchom(sprawdzenie) });
    } else {
      const wynik = await Promise.race([...trwaja.values()].map(({ koniec }) => koniec));

      trwaja.delete(wynik.id);
      wyniki.push(wynik);
    }
  }

  return wyniki;
}

export async function uruchomBramke(zlecenie: Zlecenie, poSprawdzeniu: (wynik: WynikSprawdzenia) => void = () => {}): Promise<WynikBramki> {
  const { katalog, sprawdzenia, wybrane, czesc } = zlecenie;

  const pelna = wybrane.length === 0;

  const sha = git(katalog, 'rev-parse', 'HEAD');

  const poczatekMs = Date.now();

  const wzor = { sha, pelna, poczatek: new Date(poczatekMs).toISOString() };

  const brudne = zmienionePliki(katalog);

  if (brudne.length > 0) {
    return { ...wzor, wynik: 'FAIL', koniec: new Date().toISOString(), powody: ['Drzewo nie jest czyste, więc nie wiadomo, co byłoby sprawdzone.', ...brudne], ostrzezenia: [], sprawdzenia: [] };
  }

  const potrzebne = pelna ? zlecenie.wymagane : wybrane;

  const zdalne = sprawdzenia.filter(({ github }) => pelna && !('dlaczegoNie' in github));

  const lista = sprawdzenia.filter((sprawdzenie) => (pelna ? !zdalne.includes(sprawdzenie) : wybrane.includes(sprawdzenie.id)));

  const katalogWynikow = join(KATALOG_WYNIKOW, sha);

  const plikWyniku = join(katalog, katalogWynikow, pelna ? 'wynik.json' : `wynik-${wybrane.join('-')}${czesc === undefined ? '' : `-${czesc}`}.json`);

  const zapisz = (wynik: WynikBramki): WynikBramki => {
    writeFileSync(plikWyniku, `${JSON.stringify(wynik, null, 2)}\n`);

    return wynik;
  };

  mkdirSync(join(katalog, katalogWynikow), { recursive: true });
  zapisz({
    ...wzor,
    wynik: 'FAIL',
    koniec: null,
    powody: ['Bramka nie doszła do końca.'],
    ostrzezenia: [],
    sprawdzenia: potrzebne.map((id) => ({ id, gdzie: 'ten komputer', polecenie: '', wynik: 'FAIL', dowod: NIEURUCHOMIONE, ostrzezenia: [], czasS: 0, obciazenie: 0, dziennik: '' })),
  });

  const {
    sprawdzenia: zdalneWyniki,
    powody: zdalnePowody,
    ostrzezenia,
  } = zdalne.length === 0
    ? { sprawdzenia: [], powody: [], ostrzezenia: [] }
    : await zlecenie.zdalnie(sha, zdalne).catch((e: Error) => ({ sprawdzenia: [], powody: [`Część na GitHubie się nie udała: ${e.message}`], ostrzezenia: [] }));

  const zdalnaPrzeszla = zdalnePowody.length === 0 && zdalne.every(({ id }) => zdalneWyniki.some((wynik) => wynik.id === id && wynik.wynik === 'PASS'));

  const tutaj = await uruchomWKolejnosci(zdalnaPrzeszla ? lista : [], zlecenie.limitRdzeni, async (sprawdzenie) => {
    const wynik = await uruchomJedno(sprawdzenie, zlecenie, katalogWynikow);

    poSprawdzeniu(wynik);

    return wynik;
  });

  const wyniki = [...zdalneWyniki, ...tutaj];

  const zmienione = [...new Set([...zmienionePliki(katalog), ...ruszoneOd(katalog, poczatekMs)])];

  const powody = [
    ...zdalnePowody,
    ...potrzebne.flatMap((id) => (wyniki.some((wynik) => wynik.id === id) ? [] : [`${id}: ${NIEURUCHOMIONE}`])),
    ...wyniki.flatMap(({ id, wynik, dowod }) => (wynik === 'PASS' ? [] : [`${id}: ${dowod}`])),
    ...tutaj.flatMap(({ id, wynik, dziennik }) => (wynik === 'FAIL' && lista.some((sprawdzenie) => sprawdzenie.id === id && sprawdzenie.maHistorie === true) ? historiaZTegoKomputera(katalog, dziennik) : [])),
    ...(git(katalog, 'rev-parse', 'HEAD') === sha ? [] : ['W trakcie zmienił się commit.']),
    ...zmienione.map((zmiana) => `W trakcie pojawił się ${zmiana}`),
  ];

  return zapisz({ ...wzor, wynik: powody.length === 0 ? 'PASS' : 'FAIL', koniec: new Date().toISOString(), powody, ostrzezenia: [...ostrzezenia, ...tutaj.flatMap((wynik) => wynik.ostrzezenia)], sprawdzenia: wyniki });
}
