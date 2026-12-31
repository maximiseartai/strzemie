import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { jsonNaZestaw, policzMiary, WEJSCIA as WEJSCIA_ZESTAWU, WIELKOSCI as WIELKOSCI_ZESTAWU, ZAKRESY, type Ocena, type Rekord } from '@strzemie/zestaw';
import { ALGORYTMY, K, pozaZakresem, szacuj, WEJSCIA, WIELKOSCI, ZAKRES, ZAMROZENIE } from '../src/index.ts';
import { STRONA } from './pomoc.ts';

const ocena = JSON.parse(readFileSync(new URL('./dane/wersja-1/ocena.json', import.meta.url), 'utf8')) as Ocena;
const ZBIORY = ['pokazowy', 'testowy', 'poza_zakresem', 'trudny'] as const;
const zbiory = new Map<string, Rekord[]>(ZBIORY.map((z) => [z, jsonNaZestaw(readFileSync(new URL(`zbiory/${z}.json`, STRONA), 'utf8')).rekordy]));
const WARIANTY = ['A', 'B', 'C'] as const;

describe('zamrożone algorytmy jako funkcje', () => {
  it('odtwarzają błędy zapisane w jedynej ocenie końcowej', () => {
    expect(ocena.zamrozenie).toBe(ZAMROZENIE);
    for (const wariant of WARIANTY) {
      for (const { zbior, wielkosc, wersja, miary } of ocena.wiersze.filter((w) => w.metoda === `llm-${wariant}`)) {
        const k = wersja === 'bezpieczna' ? K[wariant][wielkosc] : 1;
        const rekordy = zbiory.get(zbior)!;
        expect(policzMiary(rekordy, wielkosc, rekordy.map((r) => ALGORYTMY[wariant](r)[wielkosc] * k)), `${wariant} ${zbior} ${wielkosc} ${wersja}`).toEqual(miary);
      }
    }
  });

  it('mają te same nazwy wejść i wyników co zestaw przykładów', () => {
    expect(WEJSCIA).toEqual(WEJSCIA_ZESTAWU);
    expect(WIELKOSCI).toEqual(WIELKOSCI_ZESTAWU);
  });
});

describe('zakres stosowania', () => {
  it('granice są takie jak przy losowaniu belek', () => {
    const z = ZAKRESY.podstawowy;
    const skrajne = (t: readonly number[]) => ({ od: Math.min(...t), do: Math.max(...t) });
    expect(ZAKRES).toMatchObject({
      szerokosc: skrajne(z.b_mm), wysokosc: skrajne(z.h_mm), otulina: skrajne(z.c_nom_mm), srednicaDolnych: skrajne(z.fi_dol_mm), liczbaDolnych: skrajne(z.n_dol_szt),
      srednicaStrzemion: skrajne(z.fi_strz_mm), ramiona: skrajne(z.n_ciec_strz), rozstaw: skrajne(z.s_strz_mm),
    });
  });

  it('odpowiada za belki takie jak w przykładach, a za żadną z tysiąca większych', () => {
    const odpowiada = (zbior: string) => zbiory.get(zbior)!.filter((b) => szacuj(b).odpowiada).length;
    // Stosunek obciążenia do nośności liczy z oszacowanej nośności, więc kilka belek przy samej granicy odrzuca.
    expect(odpowiada('testowy')).toBeGreaterThanOrEqual(0.99 * 2000);
    expect(odpowiada('testowy')).toBeLessThanOrEqual(2000);
    expect(odpowiada('poza_zakresem')).toBe(0);
  });

  const wzor = zbiory.get('pokazowy')!.find((b) => szacuj(b).odpowiada)!;
  it.each([
    ['szerokosc', { b_mm: 450 }], ['wysokosc', { h_mm: 850 }], ['beton', { f_ck_mpa: 55 }], ['otulina', { c_nom_mm: 45 }], ['srednicaDolnych', { fi_dol_mm: 40 }],
    ['poleGornych', { as_gora_mm2: 0 }], ['srednicaStrzemion', { fi_strz_mm: 14 }], ['ramiona', { n_ciec_strz: 6 }], ['rozstaw', { s_strz_mm: 350 }],
    ['smuklosc', { l_eff_mm: 30_000 }], ['obciazenie', { m_qp_knm: 0.1 }], ['rozstaw', { s_strz_mm: Number.NaN }],
  ] as const)('mówi, że nie odpowiada: %s, %o', (cecha, zmiana) => {
    const szacunek = szacuj({ ...wzor, ...zmiana });
    expect(szacunek.odpowiada).toBe(false);
    expect(pozaZakresem({ ...wzor, ...zmiana }).map((p) => p.cecha)).toContain(cecha);
  });
});
