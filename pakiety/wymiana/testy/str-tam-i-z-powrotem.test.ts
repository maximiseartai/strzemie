import { czytajStr, dekoduj } from '@strzemie/silnik';
import { policzUklad, type KoniecPreta, type ObciazenieUkladu, type Uklad } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { losowaRama } from '../../uklady/testy/losowa-rama.ts';
import { losowyUklad } from '../../uklady/testy/losowy-uklad.ts';
import { liczbaStr } from '../src/robot/str-tekst.ts';
import { silyUkladu, sprawdzSily, wczytajStr, zapiszStr, type JezykRobota, type ZapisStr } from '../src/index.ts';

const ILE = 25;

const RODZAJE = [{ przestrzen: false }, { przestrzen: true }, { przestrzen: false, kratownica: true }, { przestrzen: true, kratownica: true }] as const;

const JEZYKI = ['pl', 'en'] as const satisfies readonly JezykRobota[];

const samePrzeguby = (k: KoniecPreta | undefined): k is KoniecPreta => k !== undefined && Object.values(k).every((w) => w === 'wolny' || w === 'zablokowany');

const doPliku = (u: Uklad): Uklad => ({
  ...u, scinanie: false, wezly: u.wezly.map(({ podpora, ...q }) => ({ ...q, ...(podpora && { podpora: { wiezy: podpora.wiezy } }) })),
  obciazenia: u.obciazenia.filter((o) => o.rodzaj !== 'skrecajace_liniowe'),
  prety: u.prety.map(({ id, od, do: dokad, przekroj, material, praca, koniecOd, koniecDo }) => ({ id, od, do: dokad, przekroj, ...(material && { material }), ...(praca && { praca }), ...(samePrzeguby(koniecOd) && { koniecOd }), ...(samePrzeguby(koniecDo) && { koniecDo }) })),
});

function zapisany(u: Uklad, jezyk: JezykRobota): ZapisStr {
  const z = zapiszStr(u, jezyk);

  if (!z.ok) throw new Error(`${u.nazwa}: ${z.uwagi.map((q) => q.tresc).join(' ')}`);

  return z.wartosc;
}

function najwiekszaRoznica(u: Uklad, z: ZapisStr): number {
  const [nasz, odczyt] = [policzUklad(z.wPliku), wczytajStr(z.bajty)];

  if (!nasz.ok || !odczyt.ok) throw new Error(`${u.nazwa}: ${odczyt.uwagi.map((q) => q.tresc).join(' ')}`);
  const sily = silyUkladu(nasz).map((s) => ({ ...s, pret: String(z.prety.get(s.pret)), przypadek: String(z.przypadki.get(s.przypadek)) }));
  const zgodnosc = sprawdzSily(odczyt.wartosc.uklad, sily)!;

  expect(zgodnosc.some((q) => q.odwrotnyZnak), u.nazwa).toBe(false);

  return Math.max(...zgodnosc.map((q) => q.roznica));
}

describe('plik .str tam i z powrotem', () => {
  it.each(RODZAJE.map((rodzaj, nr) => ({ rodzaj, nr })))('losowe układy $rodzaj: te same siły w każdym pręcie i przypadku', ({ rodzaj, nr }) => {
    let zrobione = 0;

    for (let ziarno = 1 + 1000 * nr; zrobione < ILE; ziarno++) {
      const u = doPliku(losowyUklad(ziarno, rodzaj));

      if (!policzUklad(u).ok) continue;
      const z = zapisany(u, JEZYKI[ziarno % 2]!);

      expect(czytajStr(dekoduj(z.bajty))!.niezrozumiane, u.nazwa).toEqual([]);
      expect(najwiekszaRoznica(u, z), u.nazwa).toBeLessThan(1e-6);
      zrobione++;
    }
  });

  it('losowe ramy żelbetowe ze śniegiem, wiatrem i ciężarem: te same siły, a schematy zachowują pochodzenie', () => {
    for (let ziarno = 1; ziarno <= ILE; ziarno++) {
      const u = losowaRama(ziarno);
      const z = zapisany(u, 'pl');
      const odczyt = wczytajStr(z.bajty);

      expect(najwiekszaRoznica(u, z), u.nazwa).toBeLessThan(1e-6);
      expect(odczyt.ok && odczyt.wartosc.uklad.przypadki.map((c) => c.dzialanie.replace('E', 'A').replace('B', 'A'))).toEqual(u.przypadki.map((c) => c.dzialanie.replace('E', 'A').replace('B', 'A')));
    }
  });
});

describe('liczby w pliku .str', () => {
  it.each([[0.3, '0.3'], [0.7, '0.7'], [1200, '1200'], [100, '100'], [-5.25, '-5.25'], [1 / 3, '0.333333333333'], [1.234e-7, '0.0000001234'], [2e9, '2000000000'], [0, '0']])('%d stoi jako %s: bez wykładnika i bez śmieci z zapisu dwójkowego', (v, tekst) => {
    expect(liczbaStr(v)).toBe(tekst);
  });

  it('żadna liczba w pliku nie ma więcej niż 12 cyfr znaczących', () => {
    for (let ziarno = 1; ziarno <= ILE; ziarno++) {
      const liczby = zapisany(losowaRama(ziarno), 'pl').tekst.match(/\d+\.\d+/g)!;

      expect(liczby.filter((l) => l.replace('.', '').replace(/^0+/, '').length > 12)).toEqual([]);
    }
  });
});

const jestReczne = (o: ObciazenieUkladu) => o.rodzaj === 'temperatura' || o.rodzaj === 'osiadanie';

describe('czego plik .str nie przeniesie', () => {
  it('temperatura i osiadanie wracają jako tekst do wklejenia w Robocie, każde co do jednego', () => {
    for (let ziarno = 1; ziarno <= ILE; ziarno++) {
      const u = doPliku(losowyUklad(ziarno, { przestrzen: false }));

      if (!policzUklad(u).ok) continue;
      const z = zapisany(u, 'pl');

      expect(z.wPliku.obciazenia.some(jestReczne)).toBe(false);
      expect(new Set(z.recznie.map((r) => r.przypadek)).size, u.nazwa).toBeLessThanOrEqual(new Set(u.obciazenia.filter(jestReczne).map((o) => o.przypadek)).size);

      for (const r of z.recznie) expect(r.wartosci).toMatch(r.co === 'temperatura' ? /^(?:TX=-?[\d.]+)?(?: ?TZ=-?[\d.]+)?$/ : /^(?:[UR][XYZ]=-?[\d.]+ ?)+$/);
    }
  });
});
