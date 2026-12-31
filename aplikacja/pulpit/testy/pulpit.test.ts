/** Rzeczy, które da się sprawdzić bez okna. Całą drogę na zbudowanym programie przechodzą testy w `e2e`. */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { agentPulpitu } from '../src/agent.ts';
import { opiszAwarie } from '../src/awaria.ts';
import { katalogDanych } from '../src/dane.ts';
import { dawneBazy } from '../src/dawne-bazy.ts';
import { odczytajPolaczenie, zapiszPolaczenie } from '../src/plik-polaczenia.ts';
import { NAJMNIEJSZE, odczytajStan, ustawOkno, zapiszStan } from '../src/stan-okna.ts';
import { NAJWEZSZY_PROGRAM } from '../../web/src/ui/najwezszy-program.ts';
import { mozeSkonczycOdRazu } from '../src/koniec.ts';
import { mozeSieAktualizowac } from '../src/kto-sie-aktualizuje.ts';
import { dlaczegoOdrzucic } from '../src/podpis-windows.ts';
import { linkZTekstu, wczytajPlik, zArgumentow } from '../src/z-systemu.ts';
import { gdyPlikSieZwolni } from '../src/zajety-plik.ts';

let katalog: string;
beforeEach(() => { katalog = mkdtempSync(join(tmpdir(), 'strzemie-pulpit-')); });
afterEach(() => rmSync(katalog, { recursive: true, force: true }));

describe('miejsce okna', () => {
  const EKRAN = { x: 0, y: 25, width: 1440, height: 875 };
  const DRUGI = { x: 1440, y: 0, width: 1920, height: 1080 };

  it('za pierwszym razem stoi na środku, a gdy się tam nie mieści, zajmuje cały ekran', () => {
    expect(ustawOkno(null, [{ x: 0, y: 0, width: 1920, height: 1080 }])).toEqual({ ramka: { x: 240, y: 90, width: 1440, height: 900 }, powiekszone: false });
    expect(ustawOkno(null, [{ x: 0, y: 0, width: 1366, height: 720 }])).toEqual({ ramka: { x: 137, y: 72, width: 1093, height: 576 }, powiekszone: true });
    expect(ustawOkno(null, [{ x: 0, y: 0, width: 1536, height: 816 }]).powiekszone).toBe(true);
    expect(ustawOkno(null, [{ x: 0, y: 0, width: 1280, height: 672 }]).powiekszone).toBe(true);
  });

  it('zapamiętany rozmiar zostaje, nawet gdy domyślny by się nie zmieścił', () => {
    const zapisany = { ramka: { x: 40, y: 30, width: 900, height: 600 }, powiekszone: false };
    expect(ustawOkno(zapisany, [{ x: 0, y: 0, width: 1366, height: 720 }])).toEqual(zapisany);
  });

  it('najmniejsze okno ma jeszcze układ komputera i mieści się na połowie najmniejszego laptopa', () => {
    const RAMKA_WINDOWS_PX = 16;
    const POLOWA_1280_Z_RAMKA_PX = 654;
    expect(NAJMNIEJSZE.width - RAMKA_WINDOWS_PX).toBeGreaterThanOrEqual(NAJWEZSZY_PROGRAM * 16);
    expect(NAJMNIEJSZE.width).toBeLessThanOrEqual(POLOWA_1280_Z_RAMKA_PX);
  });

  it('wraca tam, gdzie było, a po odłączeniu ekranu na ten, który został', () => {
    const zapisany = { ramka: { x: 1600, y: 100, width: 1000, height: 700 }, powiekszone: false };
    expect(ustawOkno(zapisany, [EKRAN, DRUGI])).toEqual(zapisany);
    expect(ustawOkno(zapisany, [EKRAN]).ramka).toEqual({ x: 220, y: 113, width: 1000, height: 700 });
  });

  it('zawsze zostawia pasek okna, za który da się chwycić', () => {
    const wystaje = { ramka: { x: 1400, y: 300, width: 1000, height: 700 }, powiekszone: false };
    expect(ustawOkno(wystaje, [EKRAN]).ramka.x).toBe(220);
    const nadEkranem = { ramka: { x: 100, y: -300, width: 1000, height: 700 }, powiekszone: false };
    expect(ustawOkno(nadEkranem, [EKRAN]).ramka.y).toBe(25);
  });

  it('uszkodzony zapis to brak zapisu', () => {
    const plik = join(katalog, 'okno.json');
    const stan = { ramka: { x: 1, y: 2, width: 800, height: 600 }, powiekszone: true };
    zapiszStan(plik, stan);
    expect(odczytajStan(plik)).toEqual(stan);
    for (const zly of ['', 'null', '{"ramka":{"x":0,"y":0,"width":3,"height":3}}', '{"ramka":{"x":"0"}}']) {
      writeFileSync(plik, zly);
      expect(odczytajStan(plik), zly).toBeNull();
    }
  });
});

describe('to, co podał system', () => {
  it('bierze pliki i linki, a przełączniki Chromium pomija', () => {
    const argumenty = ['--allow-file-access', '--plik=zly.json', 'Belka stropowa.JSON', 'zdjecie.png', 'strzemie://app/#belka=eJx-_1', 'strzemie://app/'];
    expect(zArgumentow(argumenty, katalog)).toEqual({ pliki: [resolve(katalog, 'Belka stropowa.JSON')], linki: ['#belka=eJx-_1'] });
  });

  it('znajduje link w tekście ze schowka, także z innego adresu i po komunikatorze', () => {
    expect(linkZTekstu('Zobacz: https://przyklad.pl/strzemie/#strop=abc-_9.')).toBe('#strop=abc-_9');
    expect(linkZTekstu('http://localhost:4310/#belka%3Dabc')).toBe('#belka%3Dabc');
    expect(linkZTekstu('https://przyklad.pl/strona#rozdzial')).toBeNull();
  });

  it('o pliku, którego nie da się wczytać, mówi zdaniem', async () => {
    await expect(wczytajPlik(join(katalog, 'brak.json'))).rejects.toThrow('Nie ma pliku „brak.json”.');
    writeFileSync(join(katalog, 'duzy.json'), ' '.repeat(5 * 1024 * 1024 + 1));
    await expect(wczytajPlik(join(katalog, 'duzy.json'))).rejects.toThrow('za duży');
  });
});

describe('dane', () => {
  it('leżą w katalogu użytkownika, a w wersji przenośnej obok programu', () => {
    expect(katalogDanych('win32', { APPDATA: 'dane-windows' }, 'dom')).toBe(join('dane-windows', 'Strzemie'));
    expect(katalogDanych('darwin', {}, 'dom')).toBe(join('dom', 'Library', 'Application Support', 'Strzemie'));
    expect(katalogDanych('linux', {}, 'dom')).toBe(join('dom', '.config', 'Strzemie'));
    expect(katalogDanych('win32', { APPDATA: 'dane-windows', PORTABLE_EXECUTABLE_DIR: katalog }, 'dom')).toBe(join(katalog, 'Strzemie-dane'));
  });

  it('gdy obok programu nie da się pisać, wracają do katalogu użytkownika', () => {
    const plik = join(katalog, 'to-jest-plik');
    writeFileSync(plik, '');
    expect(katalogDanych('win32', { APPDATA: 'dane-windows', PORTABLE_EXECUTABLE_DIR: plik }, 'dom')).toBe(join('dane-windows', 'Strzemie'));
  });

  it('dawną bazę znajduje w katalogu domowym, a na Macu nie zagląda tam, gdzie system pyta o zgodę', () => {
    for (const k of ['strzemie', 'Downloads/strzemie-main', 'Documents']) {
      mkdirSync(join(katalog, k, 'dane-uzytkownika'), { recursive: true });
      writeFileSync(join(katalog, k, 'dane-uzytkownika/strzemie.db'), '');
    }
    const baza = (k: string) => join(katalog, k, 'dane-uzytkownika', 'strzemie.db');
    expect(dawneBazy(katalog, 'darwin')).toEqual([baza('strzemie')]);
    expect(dawneBazy(katalog, 'win32').sort()).toEqual([baza('Documents'), baza('Downloads/strzemie-main'), baza('strzemie')].sort());
  });
});

describe('połączenie dla innego programu', () => {
  it('plik po awarii nie udaje działającego Strzemienia', () => {
    const p = { adres: 'http://127.0.0.1:1', token: 't', pid: process.pid };
    zapiszPolaczenie(katalog, p);
    expect(odczytajPolaczenie(katalog)).toEqual(p);
    zapiszPolaczenie(katalog, { ...p, pid: 2 ** 30 });
    expect(odczytajPolaczenie(katalog)).toBeNull();
  });
});

describe('agent w aplikacji', () => {
  const zainstalowany = { program: '/Applications/Strzemie.app/Contents/MacOS/Strzemie', kod: '/Applications/Strzemie.app/Contents/Resources/app.asar/dist', plikBazy: join('dane', 'strzemie.db'), env: {} };

  it('zainstalowany program ma polecenie, które działa także po aktualizacji i gdy okno jest zamknięte', () => {
    expect(agentPulpitu(zainstalowany)).toEqual({ polecenie: [zainstalowany.program, join(zainstalowany.kod, 'agent.cjs'), 'dane'], srodowisko: { ELECTRON_RUN_AS_NODE: '1' }, strona: 'strzemie://app' });
  });

  it.each([
    ['wersja przenośna', { env: { PORTABLE_EXECUTABLE_DIR: 'E:' } }], ['AppImage', { env: { APPIMAGE: '/home/jan/Strzemie.AppImage' } }],
    ['Mac przed przeniesieniem do Programów', { program: '/private/var/folders/ab/T/AppTranslocation/1-2/d/Strzemie.app/Contents/MacOS/Strzemie' }], ['Mac z otwartego obrazu', { program: '/Volumes/Strzemię 0.1.0/Strzemie.app/Contents/MacOS/Strzemie' }],
  ])('%s nie daje polecenia, bo jego ścieżka znika', (_, zmiana) => {
    expect(agentPulpitu({ ...zainstalowany, ...zmiana }).polecenie).toBeNull();
  });
});

describe('awaria na starcie', () => {
  it('daje drogę wyjścia, a od nowa pozwala zacząć tylko przy uszkodzonym pliku', () => {
    expect(opiszAwarie('baza', 'file is not a database', 'b.db').wyjscia).toEqual(['odNowa', 'pokaz', 'zamknij']);
    expect(opiszAwarie('baza', 'Baza pochodzi z nowszej wersji programu (9). Zaktualizuj Strzemię.', 'b.db').wyjscia).not.toContain('odNowa');
    expect(opiszAwarie('baza', 'database is locked', 'b.db').wyjscia).toEqual(['ponow', 'pokaz', 'zamknij']);
    expect(opiszAwarie('port', 'listen EACCES', 'b.db').wyjscia).toEqual(['ponow', 'zamknij']);
  });
});

function zajetyPrzez(ile: number, code: string) {
  let prob = 0;

  return {
    prob: () => prob,
    zrob() {
      prob += 1;

      if (prob <= ile) throw Object.assign(new Error(code), { code });
    },
  };
}

describe('plik, który trzyma antywirus', () => {
  it.each(['EBUSY', 'EPERM', 'EACCES'])('po chwili się zwalnia: %s', async (code) => {
    const plik = zajetyPrzez(3, code);

    expect(await gdyPlikSieZwolni(plik.zrob, () => Promise.resolve())).toBe('zrobione');
    expect(plik.prob()).toBe(4);
  });

  it('zajęty na stałe nie zatrzymuje programu, a inny błąd nie jest udawany', async () => {
    expect(await gdyPlikSieZwolni(zajetyPrzez(1000, 'EBUSY').zrob, () => Promise.resolve())).toBe('nadal zajęty');
    await expect(gdyPlikSieZwolni(zajetyPrzez(1, 'ENOSPC').zrob, () => Promise.resolve())).rejects.toThrow('ENOSPC');
  });
});

describe('koniec programu', () => {
  it('nie czeka na porządki Electrona tylko wtedy, gdy nie ma już czego stracić', () => {
    const zwykly = { system: 'darwin', programWystartowal: true, wszystkoWBazie: true } as const;
    expect(mozeSkonczycOdRazu(zwykly)).toBe(true);
    expect(mozeSkonczycOdRazu({ ...zwykly, wszystkoWBazie: false })).toBe(false);
    expect(mozeSkonczycOdRazu({ ...zwykly, programWystartowal: false })).toBe(false);
    expect(mozeSkonczycOdRazu({ ...zwykly, system: 'win32' })).toBe(false);
  });
});

const sprawdz = (stan: string, wydawca: string) => dlaczegoOdrzucic(['Jan Przykładowy'], 'nowsza.exe', () => Promise.resolve({ stan, wydawca }));

describe('aktualizacje', () => {
  const PODPISANA = 'provider: generic\nurl: https://example.com\npublisherName:\n  - Jan Przykładowy\n';
  const instalacja = { system: 'win32', przenosna: false, zeSklepu: false, ustawieniaAktualizacji: PODPISANA } as const;

  it('szuka ich tylko program, którego podpis ktoś potem sprawdzi', () => {
    expect(mozeSieAktualizowac(instalacja)).toBe(true);
    expect(mozeSieAktualizowac({ ...instalacja, ustawieniaAktualizacji: 'provider: generic\nurl: https://example.com\n' })).toBe(false);
    expect(mozeSieAktualizowac({ ...instalacja, system: 'linux' })).toBe(false);
  });

  it('wersja przenośna i ta ze Sklepu nie zakładają obok drugiego programu', () => {
    expect(mozeSieAktualizowac({ ...instalacja, przenosna: true })).toBe(false);
    expect(mozeSieAktualizowac({ ...instalacja, zeSklepu: true })).toBe(false);
  });

  it('przyjmuje tylko ważny podpis naszego wydawcy, a gdy nie da się go sprawdzić, odrzuca plik', async () => {
    expect(await sprawdz('Valid', 'Jan Przykładowy')).toBeNull();
    expect(await sprawdz('Valid', 'Ktoś inny')).toContain('Ktoś inny');
    expect(await sprawdz('NotSigned', '')).toContain('NotSigned');
    expect(await sprawdz('HashMismatch', 'Jan Przykładowy')).toContain('HashMismatch');
    expect(await dlaczegoOdrzucic(['Jan Przykładowy'], 'nowsza.exe', () => Promise.reject(new Error('PowerShell zablokowany')))).not.toBeNull();
  });
});
