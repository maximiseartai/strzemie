import { describe, expect, it } from 'vitest';
import { droga, Liczba, nowyProjekt, type Obciazenie, type Projekt } from '../src/index.ts';
import type { Krok } from '../src/wyniki.ts';
import { liniowe, przegubowe, utwierdzona } from './pomoc.ts';
import { policzTex } from './policz-tex.ts';
import { belkaUkosna, obrazUkosny, sladUkosny } from './slad-ukosny.ts';
import { sprawdzDroge } from './sprawdz-droge.ts';

const PRZYPADKI = [
  ['ściskana, z prętami w dwóch warstwach', belkaUkosna(2, { wBok: false, wzdluz: 'sciska', dwieWarstwy: true })],
  ['rozciągana', belkaUkosna(3, { wBok: false, wzdluz: 'rozciaga' })],
  ['zginana w dwóch płaszczyznach, z prętami w dwóch warstwach', belkaUkosna(3, { wBok: true, wzdluz: null, dwieWarstwy: true })],
  ['ściskana i zginana w dwóch płaszczyznach', belkaUkosna(4, { wBok: true, wzdluz: 'sciska' })],
] as const;

const wzdluz = (id: string, dzialanie: Obciazenie['dzialanie'], x: number, N: number): Obciazenie => ({ id, nazwa: id, dzialanie, rodzaj: 'sila', x, P: -N, mimosrod: 0, pochylenie: 90 });

const [L, b, h, G, Q] = [6, 300, 500, 200, 100];

function sciskana(): Projekt {
  const wzor = nowyProjekt();

  return {
    ...wzor, ciezarWlasny: false, przekroj: { ksztalt: 'prostokat', b, h }, belka: { dlugosc: L, podpory: przegubowe([0, L]) }, parametry: { ...wzor.parametry, kombinacja: '6.10' },
    obciazenia: [liniowe('g', 'G', 20, 0, L), wzdluz('N', 'G', L, G), wzdluz('Nq', 'B', L, Q)],
    zbrojenie: { ...wzor.zbrojenie, prety: (['dol', 'gora'] as const).map((polozenie) => ({ id: polozenie, polozenie, warstwa: 1, liczba: 4, srednica: 20, odX: 0, doX: L })) },
  };
}

function krok(kroki: readonly Krok[], symbol: string): Krok {
  const jest = kroki.find((k) => k.symbol === symbol);

  if (!jest) throw new Error(`W śladzie nie ma kroku ${symbol}.`);

  return jest;
}

const urwane = (kroki: readonly Krok[]): readonly string[] => kroki.flatMap((k) => (droga(Liczba.zKroku(k)).urwana.length > 0 ? [k.symbol] : []));

describe('droga zginania z siłą podłużną i w dwóch płaszczyznach', () => {
  it.each(PRZYPADKI)('belka %s: zmienia się dokładnie to, co świeci', (_, projekt) => {
    const { par, urwane: bezZrodel, zapomniane, naDarmo } = sprawdzDroge(projekt, obrazUkosny);

    expect({ zapomniane, naDarmo, bezZrodel }).toEqual({ zapomniane: [], naDarmo: [], bezZrodel: [] });
    expect(par).toBeGreaterThan(1000);
  });

  it.each(PRZYPADKI)('belka %s: podstawienie policzone z tekstu daje wynik kroku', (_, projekt) => {
    for (const { symbol, podstawienie, wynik } of sladUkosny(projekt).filter((k) => k.symbol !== 'x' && k.symbol !== String.raw`\alpha`)) {
      expect(Math.abs(policzTex(podstawienie) - wynik), `${symbol} = ${podstawienie}`).toBeLessThan(0.02 + 0.01 * Math.abs(wynik));
    }
  });

  it('siła podłużna to 1,35 · G + 1,5 · Q, a smukłość l₀ dzielone przez h/√12, 5.8.3.2(1)', () => {
    const kroki = sladUkosny(sciskana());
    const n = ((1.35 * G + 1.5 * Q) * 1e3) / (b * h * (30 / 1.4));

    expect(krok(kroki, 'N_{Ed}').podstawienie).toBe(String.raw`1{,}35 \cdot (-200{,}00) + 1{,}50 \cdot (-100{,}00)`);
    expect(krok(kroki, String.raw`\lambda_y`).wynik).toBeCloseTo((L * 1000 * Math.sqrt(12)) / h, 6);
    expect(krok(kroki, String.raw`\lambda_y`).podstawienie).toBe(String.raw`\frac{6000}{144{,}3}`);
    expect(krok(kroki, String.raw`\lambda_{lim,y}`).wynik).toBeCloseTo((20 * 0.7 * 1.1 * 0.7) / Math.sqrt(n), 6);
    expect(urwane(kroki)).toEqual([]);
  });

  it('drugi rząd smukłej belki: K_r z (5.36), K_φ = 1, bo λ > 75, a krzywizna ε_yd / 0,45d, 5.8.8.3, odchyłka l₀/400, 5.2(7), i siła 6.1(1)', () => {
    const wzor = sciskana();
    const smukla: Projekt = { ...wzor, przekroj: { ksztalt: 'prostokat', b, h: 250 }, obciazenia: wzor.obciazenia.map((o) => (o.id === 'g' ? { ...o, q1: 5, q2: 5 } : o)) };
    const kroki = sladUkosny(smukla);
    const { otulina, strzemiona: [strzemiono] } = smukla.zbrojenie;
    const [NEd, Ac, fcd, fyd] = [1.35 * G + 1.5 * Q, b * 250, 30 / 1.4, 500 / 1.15];
    const [n, omega, d] = [(NEd * 1e3) / (Ac * fcd), (8 * Math.PI * 100 * fyd) / (Ac * fcd), 250 - otulina - (strzemiono?.srednica ?? 0) - 10];
    const e2_m = (Math.min(1, (1 + omega - n) / (1 + omega - 0.4)) * (fyd / 200_000) * (L * 1000) ** 2) / (0.45 * d * 10) / 1000;
    const [M2, razem] = [krok(kroki, 'M_{2,y}'), krok(kroki, 'M_{Ed,y,razem}')];

    expect(krok(kroki, 'N_{Ed}').wynik).toBeCloseTo(-NEd, 6);
    expect(M2.wynik).toBeCloseTo(NEd * e2_m, 3);
    expect(razem.wynik).toBeCloseTo((1.35 * 5 * L ** 2) / 8 + NEd * (L / 400) + M2.wynik, 3);
  });

  it('odchyłka wykonania stoi we wzorze tylko tej płaszczyzny, w której ją przyjęto, 5.8.9(2)', () => {
    const razem = sladUkosny(sciskana()).filter((k) => k.symbol.endsWith(',razem}'));

    expect(razem).toHaveLength(2);
    expect(razem.filter((k) => k.wzor.includes('e_i'))).toHaveLength(1);
  });

  it('wspornik utwierdzony na początku belki: przekrój w x = 0 prowadzi do miejsca podpory', () => {
    const wzor = nowyProjekt();
    const kroki = sladUkosny({ ...wzor, ciezarWlasny: false, belka: { dlugosc: 2, podpory: przegubowe([0]).map(utwierdzona) }, obciazenia: [liniowe('g', 'G', 10, 0, 2)] });

    expect(Math.abs(krok(kroki, 'M_{Ed}').wynik)).toBeCloseTo((1.35 * 10 * 2 ** 2) / 2, 6);
    expect(urwane(kroki.filter((k) => k.symbol === 'M_{Ed}'))).toEqual([]);
  });
});
