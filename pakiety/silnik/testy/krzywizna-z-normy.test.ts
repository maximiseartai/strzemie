import { describe, expect, it } from 'vitest';
import { analizuj, Liczba, nowyProjekt, sladObliczen, type Krok, type Projekt } from '../src/index.ts';
import { krokPelzaniaMocnego } from '../src/sgu/reologia-kroki.ts';
import { liniowe, przegubowe } from './pomoc.ts';

const [b, h, L, g, q] = [300, 500, 6, 20, 10];

const wzor = nowyProjekt();

const projekt: Projekt = {
  ...wzor, ciezarWlasny: false, przekroj: { ksztalt: 'prostokat', b, h }, belka: { dlugosc: L, podpory: przegubowe([0, L]) }, obciazenia: [liniowe('g', 'G', g, 0, L), liniowe('q', 'B', q, 0, L)],
  zbrojenie: { ...wzor.zbrojenie, prety: [{ id: 'dol', polozenie: 'dol', warstwa: 1, liczba: 4, srednica: 20, odX: 0, doX: L }] },
};

function kroki(warunek: string): readonly Krok[] {
  const wynik = analizuj(projekt);

  if (!wynik.ok) throw new Error('Tej belki nie da się policzyć.');

  return sladObliczen(wynik, warunek);
}

const slad = kroki('sgu-ugiecie-1');

const wynik = (symbol: string): number => slad.find((k) => k.symbol === symbol)?.wynik ?? Number.NaN;

const [fck, fcm, Es, Ecm, fctm] = [30, 38, 200_000, 22_000 * (38 / 10) ** 0.3, 0.3 * 30 ** (2 / 3)];

const { srodowisko: { wilgotnosc: RH, wiekObciazenia: t0 }, zbrojenie: { otulina, strzemiona: [strzemiono] } } = projekt;

const h0 = (2 * b * h) / (2 * (b + h));

const [alfa1, alfa2] = [(35 / fcm) ** 0.7, (35 / fcm) ** 0.2];

const phi = (1 + ((1 - RH / 100) / (0.1 * h0 ** (1 / 3))) * alfa1) * alfa2 * (16.8 / Math.sqrt(fcm)) * (1 / (0.1 + t0 ** 0.2));

const kh = h0 <= 200 ? 1 - (0.15 * (h0 - 100)) / 100 : 0.85 - (0.1 * (h0 - 200)) / 100;

const epsCs = kh * 0.85 * (220 + 110 * 4) * Math.exp((-0.12 * fcm) / 10) * 1e-6 * 1.55 * (1 - (RH / 100) ** 3) + 2.5 * (fck - 10) * 1e-6;

describe('krzywizna belki prostokątnej policzona wzorami normy', () => {
  const alfaE = (Es * (1 + phi)) / Ecm;
  const [As, d] = [4 * Math.PI * 100, h - otulina - (strzemiono?.srednica ?? 0) - 10];
  const M = ((g + 0.3 * q) * L ** 2) / 8;
  const Mchar = ((g + q) * L ** 2) / 8;

  const fazaI = (alfa: number) => {
    const A = b * h + (alfa - 1) * As;
    const x = ((b * h * h) / 2 + (alfa - 1) * As * d) / A;

    return { x, I: (b * h ** 3) / 12 + b * h * (h / 2 - x) ** 2 + (alfa - 1) * As * (d - x) ** 2 };
  };

  const calkowity = fazaI(alfaE);
  const wChwiliRysy = fazaI(Es / Ecm);
  const Mcr = (fctm * wChwiliRysy.I) / (h - wChwiliRysy.x) / 1e6;
  const xII = (-alfaE * As + Math.sqrt((alfaE * As) ** 2 + 2 * b * alfaE * As * d)) / b;
  const III = (b * xII ** 3) / 3 + alfaE * As * (d - xII) ** 2;

  it('pełzanie z B.1 (B.4), (B.5), moduł z (7.20) i skurcz z 3.1.4(6)', () => {
    expect(wynik(String.raw`\varphi(\infty,t_0)`) / phi).toBeCloseTo(1, 3);
    expect(wynik('E_{c,eff}') / (Ecm / (1 + phi))).toBeCloseTo(1, 2);
    expect(wynik(String.raw`\varepsilon_{cs}`) / (epsCs * 1e3)).toBeCloseTo(1, 3);
  });

  it('bezwładność przed zarysowaniem i po nim oraz moment rysujący, 7.4.3(3)', () => {
    expect(wynik('I_I') / (calkowity.I / 1e4)).toBeCloseTo(1, 2);
    expect(wynik('M_{cr}') / Mcr).toBeCloseTo(1, 2);
    expect(wynik('I_{II}') / (III / 1e4)).toBeCloseTo(1, 2);
  });

  it('krzywizna średnia (7.18) z udziałem (7.19) od największego momentu i skurczem (7.21)', () => {
    const zeta = 1 - 0.5 * (Mcr / Mchar) ** 2;
    const Ec = Ecm / (1 + phi);
    const [kI, kII] = [{ x: calkowity.x, I: calkowity.I }, { x: xII, I: III }].map(({ x, I }) => (M * 1e6) / (Ec * I) + (epsCs * alfaE * As * (d - x)) / I);

    if (kI === undefined || kII === undefined) throw new Error('Brakuje krzywizny jednej z faz.');

    expect(wynik(String.raw`\zeta`)).toBeCloseTo(zeta, 2);
    expect(wynik(String.raw`\kappa`) / ((zeta * kII + (1 - zeta) * kI) * 1e6)).toBeCloseTo(1, 2);
  });

  it('ugięcie to całka z krzywizny, 7.4.3(7), a granica to L/250, 7.4.1(4)', () => {
    const [Ec, odcinkow] = [Ecm / (1 + phi), 2000];
    const [bezMomentu, zRysa] = [{ x: calkowity.x, I: calkowity.I }, { x: xII, I: III }].map(({ x, I }) => (MqpNmm: number) => MqpNmm / (Ec * I) + (epsCs * alfaE * As * (d - x)) / I);

    if (!bezMomentu || !zRysa) throw new Error('Brakuje krzywizny jednej z faz.');
    const krok = (L * 1000) / 2 / odcinkow;

    const polowa = Array.from({ length: odcinkow }, (_, i) => (i + 0.5) * krok).reduce((suma, x) => {
      const ksztalt = (x * (L * 1000 - x)) / 2;
      const [quasi, char] = [(g + 0.3 * q) * ksztalt, (g + q) * ksztalt];
      const zeta = char / 1e6 <= Mcr ? 0 : 1 - 0.5 * ((Mcr * 1e6) / char) ** 2;

      return suma + (zeta * zRysa(quasi) + (1 - zeta) * bezMomentu(quasi)) * (x / 2) * krok;
    }, 0);

    expect(wynik('f') / (2 * polowa)).toBeCloseTo(1, 1);
    expect(wynik('f_{lim}')).toBeCloseTo((L * 1000) / projekt.parametry.ugiecieGraniczne, 6);
  });

  it('przyrost po wykonaniu ścianek to różnica ugięcia po latach i od razu, 7.4.1(5)', () => {
    const przyrost = kroki('sgu-przyrost-1');
    const [poLatach, odRazu, razem] = [String.raw`f_\infty`, 'f_0', String.raw`\Delta f`].map((symbol) => przyrost.find((k) => k.symbol === symbol)?.wynik ?? Number.NaN);

    expect((poLatach ?? 0) / wynik('f')).toBeCloseTo(1, 2);
    expect(razem).toBeCloseTo((poLatach ?? 0) - (odRazu ?? 0), 9);
  });

  it('mocno ściśnięty beton pełza szybciej: φ · e^(1,5 · (k_σ - 0,45)), 3.1.4(4)', () => {
    const krok = krokPelzaniaMocnego(Liczba.przyjeta('Pełzanie na próbę', 2, ''), Liczba.przyjeta('Naprężenie na próbę', 0.6, ''));

    expect(krok.wynik).toBeCloseTo(2 * Math.exp(1.5 * 0.15), 9);
  });
});
