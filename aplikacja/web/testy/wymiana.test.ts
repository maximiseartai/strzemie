import { describe, expect, it } from 'vitest';
import { mnoznikiTeraz, type Uklad } from '@strzemie/uklady';
import { liczbyDoPorownania, wczytajStr, zapiszXlsx, type LiczbyDoPorownania } from '@strzemie/wymiana';
import { losowaRama } from '../../../pakiety/uklady/testy/losowa-rama.ts';
import { p, trzyma, uklad, w } from '../../../pakiety/uklady/testy/pomoc.ts';
import { czytajXlsx } from '../../../pakiety/wymiana/src/xlsx.ts';
import { ramaZPliku, type RamaZPliku } from '../src/roznica/rama.ts';
import { obwiednie } from '../src/uklad/obwiednia.ts';
import { tabeleKonstrukcji } from '../src/uklad/tabele.ts';
import { jestObliczona, widziany, wynikRamy } from '../src/uklad/wynik.ts';
import { ZACZATKI, zbudujZaczatek, type IdZaczatku } from '@strzemie/edycja/zaczatki';
import { krokiRobota, KROKI_SAF, trzyLiczby } from '../src/wymiana/kroki.ts';
import { doRobota, doSaf, tabeleDoXlsx, type DoRobota, type DoSaf, type WynikZapisu } from '../src/wymiana/zapis.ts';

const ILE = 15;

function udany<T>(z: WynikZapisu<T>): T {
  if (!z.ok) throw new Error(z.uwagi.map((q) => q.tresc).join(' '));

  return z.wartosc;
}

async function otwarta(bajty: Uint8Array<ArrayBuffer>, nazwa: string): Promise<RamaZPliku> {
  const odczyt = await ramaZPliku(new File([bajty], nazwa));

  if (!odczyt.ok) throw new Error(odczyt.powod);

  return odczyt.rama;
}

const doRobotaPlik = (u: Uklad): DoRobota => udany(doRobota(u, 'pl'));

const doSafPlik = async (u: Uklad): Promise<DoSaf> => udany(await doSaf(u));

function teSame(a: LiczbyDoPorownania, b: LiczbyDoPorownania, kto: string): void {
  expect(b.sumaReakcjiKN / a.sumaReakcjiKN, kto).toBeCloseTo(1, 6);
  expect(Math.abs(b.sila.wartosc / a.sila.wartosc), kto).toBeCloseTo(1, 6);
  expect(b.sila.wielkosc, kto).toBe(a.sila.wielkosc);
  expect(b.ruch.mm / a.ruch.mm, kto).toBeCloseTo(1, 6);
}

const RAMY = [...Array.from({ length: ILE }, (_, i) => losowaRama(i + 1)), ...(Object.keys(ZACZATKI) as IdZaczatku[]).map((id) => zbudujZaczatek(id))];

describe('rama zapisana i otwarta z powrotem', () => {
  it.each(RAMY.map((u) => ({ nazwa: u.nazwa, u })))('$nazwa: te same trzy liczby z .str i z SAF', async ({ u }) => {
    const str = doRobotaPlik(u);
    const zeStr = await otwarta(str.bajty, 'rama.str');
    const zSaf = await otwarta((await doSafPlik(u)).bajty, 'rama.xlsx');

    teSame(str.liczby!, liczbyDoPorownania(zeStr.uklad)!, 'str');
    teSame(liczbyDoPorownania(u)!, liczbyDoPorownania(zSaf.uklad)!, 'saf');
    expect([zeStr.uklad.nazwa, zSaf.uklad.nazwa]).toEqual(['rama', 'rama']);
  });
});

const Q = 10;

const L = 6;

const EI = 20_000;

const belka = (reszta: Partial<Uklad> = {}): Uklad => uklad({
  wezly: [w('A', 0, 0, trzyma({ x: true, y: true })), w('S', L / 2, 0), w('B', L, 0, trzyma({ y: true }))], prety: [p('AS', 'A', 'S'), p('SB', 'S', 'B')], typy: [{ EI }],
  obciazenia: [{ rodzaj: 'liniowe', prety: ['AS', 'SB'], x1: 0, x2: L, q1: Q, q2: Q }], reszta,
});

const bezOdstepow = (tekst: string): string => tekst.replaceAll(/\s/g, ' ');

describe('trzy liczby na kartce', () => {
  it('belka swobodnie podparta: qL, qL²/8 i 5qL⁴/384EI', () => {
    const { liczby, prety, wezly } = doRobotaPlik(belka());

    expect(liczby!.sumaReakcjiKN).toBeCloseTo(Q * L, 6);
    expect(Math.abs(liczby!.sila.wartosc)).toBeCloseTo((Q * L ** 2) / 8, 6);
    expect(liczby!.ruch).toMatchObject({ wezel: 'S', os: 'UZ' });
    expect(liczby!.ruch.mm).toBeCloseTo((-1000 * 5 * Q * L ** 4) / (384 * EI), 6);
    expect(trzyLiczby(liczby!, { prety, wezly }).map((q) => [q.nazwa, bezOdstepow(q.gdzie), bezOdstepow(q.wartosc)])).toEqual([
      ['Suma reakcji pionowych', 'wszystkie podpory razem', '60,0 kN'], ['Największy moment', 'pręt 1, u nas AS, 3,00 m od początku', '45,0 kNm'], ['Największe przesunięcie', 'węzeł 2, u nas S, w pionie (UZ)', '8,44 mm'],
    ]);
  });

  it('temperatury nie ma w pliku, więc kartka porównuje siły bez niej, a wiersz do dopisania stoi obok', () => {
    const z = belka({ przypadki: [{ id: 'P', nazwa: 'Stałe', dzialanie: 'G' }, { id: 'T', nazwa: 'Lato', dzialanie: 'temperatura' }] });
    const { liczby, recznie } = doRobotaPlik({ ...z, wezly: z.wezly.map((q) => (q.id === 'B' ? { ...q, podpora: trzyma({ x: true, y: true }) } : q)), obciazenia: [...z.obciazenia, { id: 't', przypadek: 'T', rodzaj: 'temperatura', prety: ['AS'], roznica: 0, rownomierna: 30 }] });

    expect(Math.abs(liczby!.sila.wartosc)).toBeCloseTo((Q * L ** 2) / 8, 6);
    expect(recznie).toMatchObject([{ co: 'temperatura', przypadek: 2, lista: '1', wartosci: 'TX=30' }]);
  });

  it('kombinacja RAZEM ma te same przypadki co „wszystko naraz” na ekranie: z układów śniegu tylko pierwszy', () => {
    const u = losowaRama(3);
    const odczyt = wczytajStr(doRobotaPlik(u).bajty);

    if (!odczyt.ok) throw new Error('Plik się nie otworzył.');
    const { kombinacje, przypadki } = odczyt.wartosc.uklad;

    expect(przypadki.map((c) => kombinacje!.at(-1)!.mnozniki[c.id] ?? 0)).toEqual([...mnoznikiTeraz(u.przypadki)]);
    expect(mnoznikiTeraz(u.przypadki).reduce((a, b) => a + b, 0)).toBeLessThan(u.przypadki.length);
  });

  it('kroków jest pięć, a numer kombinacji i liczba prętów są z tej konstrukcji', () => {
    const [u, rusztowanie] = [belka(), KROKI_SAF];
    const kroki = krokiRobota(u, 'pl', doRobotaPlik(u));

    expect([kroki.length, rusztowanie.length]).toEqual([5, 5]);
    expect(kroki[1]).toContain('Węzłów ma być 3, a prętów 2.');
    expect(kroki[3]).toContain('kombinację numer 2');
    expect(krokiRobota(u, 'en', doRobotaPlik(u))[2]).toContain('„Analysis”, „Calculations”');
  });
});

describe('otwarcie pliku, z którego nic nie będzie', () => {
  it.each(['rama.str', 'rama.xlsx'])('%s z cudzą treścią: powód zdaniem, a nie wyjątek', async (nazwa) => {
    const odczyt = await ramaZPliku(new File(['to nie jest konstrukcja'], nazwa));

    expect(odczyt.ok).toBe(false);
    expect(odczyt.ok ? '' : odczyt.powod).toMatch(/\.$/);
  });

  it('arkusz bez konstrukcji też mówi dlaczego', async () => {
    const odczyt = await ramaZPliku(new File([await zapiszXlsx([{ nazwa: 'Oceny', wiersze: [['a', 1]] }])], 'oceny.xlsx'));

    expect(odczyt.ok ? '' : odczyt.powod).toMatch(/\.$/);
  });
});

describe('tabele do Excela', () => {
  it('liczby wracają jako liczby, a każda tabela ma swój arkusz', async () => {
    const u = losowaRama(5, {});
    const widok = widziany(u, wynikRamy(u), 'obwiednia', obwiednie(u, 'sgn'));

    if (!jestObliczona(widok)) throw new Error('Rama się nie policzyła.');
    const tabele = tabeleKonstrukcji(u, widok);
    const arkusze = await czytajXlsx(await tabeleDoXlsx(tabele));

    expect(arkusze.map((a) => a.nazwa)).toEqual(tabele.map((t) => t.nazwa));

    for (const [i, { druga, kolumny, wiersze }] of tabele.entries()) {
      const przed = druga ? 2 : 1;

      expect(arkusze[i]!.wiersze[0]!.slice(przed)).toEqual(kolumny.map((k) => `${k.naglowek} [${k.jednostka}]`));
      wiersze.forEach((q, r) => q.wartosci.forEach((v, k) => expect(arkusze[i]!.wiersze[r + 1]![przed + k]).toBeCloseTo(v, 5)));
    }
  });
});
