import { describe, expect, it } from 'vitest';

import { sladObliczen, type Krok, type Projekt } from '../src/index.ts';
import { dlugotrwale } from '../src/sgu/reologia.ts';

import { liniowe, policz, swobodna, wspornik } from './pomoc.ts';

const [B, H, ES] = [300, 500, 200_000];

const DO_SRODKA_PRETA = 25 + 8;

const pole = (liczba: number, srednica: number): number => (liczba * Math.PI * srednica ** 2) / 4;

interface Prety {
  readonly liczba: number;
  readonly srednica: number;
}

interface Zbrojenie {
  readonly rozciagane: Prety;
  readonly sciskane: Prety;
}

interface Faza {
  readonly I: number;
  readonly x: number;
  readonly S: number;
}

const polozenie = ({ rozciagane: r, sciskane: s }: Zbrojenie) => ({
  As: pole(r.liczba, r.srednica), As2: pole(s.liczba, s.srednica), d: H - DO_SRODKA_PRETA - r.srednica / 2, d2: DO_SRODKA_PRETA + s.srednica / 2,
});

function calyPrzekroj(z: Zbrojenie, alfa: number): Faza {
  const { As, As2, d, d2 } = polozenie(z);

  const [n, n2] = [(alfa - 1) * As, (alfa - 1) * As2];

  const x = ((B * H ** 2) / 2 + n * d + n2 * d2) / (B * H + n + n2);

  return { x, I: (B * x ** 3) / 3 + (B * (H - x) ** 3) / 3 + n * (d - x) ** 2 + n2 * (x - d2) ** 2, S: As * (d - x) - As2 * (x - d2) };
}

function przezRyse(z: Zbrojenie, alfa: number): Faza {
  const { As, As2, d, d2 } = polozenie(z);

  const [n, n2] = [alfa * As, (alfa - 1) * As2];

  const x = (-(n + n2) + Math.sqrt((n + n2) ** 2 + 2 * B * (n * d + n2 * d2))) / B;

  return { x, I: (B * x ** 3) / 3 + n * (d - x) ** 2 + n2 * (x - d2) ** 2, S: As * (d - x) - As2 * (x - d2) };
}

interface Beton {
  readonly Ecm: number;
  readonly fck: number;
  readonly fctm: number;
  readonly phi: number;
  readonly epsCs: number;
}

const momentRysujacy = (z: Zbrojenie, { Ecm, fctm }: Pick<Beton, 'Ecm' | 'fctm'>): number => {
  const { x, I } = calyPrzekroj(z, ES / Ecm);

  return (fctm * I) / (H - x);
};

function pelzanie(M: number, z: Zbrojenie, { Ecm, fck, fctm, phi }: Beton): number {
  const alfa = ES / Ecm;

  const { x, I } = M > momentRysujacy(z, { Ecm, fctm }) ? przezRyse(z, alfa) : calyPrzekroj(z, alfa);

  const kSigma = (M * x) / I / fck;

  return kSigma > 0.45 ? phi * Math.exp(1.5 * (kSigma - 0.45)) : phi;
}

function krzywizna(M: number, z: Zbrojenie, beton: Beton, poLatach: boolean): number {
  const EcEff = poLatach ? beton.Ecm / (1 + pelzanie(M, z, beton)) : beton.Ecm;

  const [alfa, beta, epsCs] = [ES / EcEff, poLatach ? 0.5 : 1, poLatach ? beton.epsCs : 0];

  const Mcr = momentRysujacy(z, beton);

  const zeta = M <= Mcr ? 0 : 1 - beta * (Mcr / M) ** 2;

  const zFazy = ({ I, S }: Faza): number => M / (EcEff * I) + (epsCs * alfa * S) / I;

  return zeta * zFazy(przezRyse(z, alfa)) + (1 - zeta) * zFazy(calyPrzekroj(z, alfa));
}

const KAWALKOW = 4000;

const calka = (f: (t: number) => number, L: number): number => Array.from({ length: KAWALKOW }, (_, i) => f(((i + 0.5) * L) / KAWALKOW)).reduce((a, b) => a + b, 0) * (L / KAWALKOW);

const ugiecieWSrodku = (kappa: (x: number) => number, L: number): number => calka((x) => kappa(x) * Math.min(x, L - x) * 0.5, L);

const ugiecieKonca = (kappa: (x: number) => number, L: number): number => calka((x) => kappa(x) * (L - x), L);

const zPretami = ({ rozciagane, sciskane }: Zbrojenie, rozciagana: 'dol' | 'gora') => (p: Projekt): void => {
  const [dol, gora] = rozciagana === 'dol' ? [rozciagane, sciskane] : [sciskane, rozciagane];

  for (const grupa of p.zbrojenie.prety) Object.assign(grupa, grupa.polozenie === 'dol' ? dol : gora);
};

const zModelu = ({ model }: ReturnType<typeof policz>): Beton => {
  const { phi, epsCs } = dlugotrwale(model);

  return { Ecm: model.beton28.Ecm, fck: model.beton28.fck, fctm: model.beton28.fctm, phi, epsCs };
};

const SLABE: Zbrojenie = { rozciagane: { liczba: 4, srednica: 20 }, sciskane: { liczba: 2, srednica: 12 } };

const MOCNE: Zbrojenie = { rozciagane: { liczba: 6, srednica: 25 }, sciskane: { liczba: 4, srednica: 20 } };

const PRZYPADKI = [
  ['bez rys', 5, SLABE], ['tuż po zarysowaniu', 10, SLABE], ['zwykłe obciążenie', 22, SLABE], ['beton ściśnięty ponad 0,45·f_ck, więc pełza mocniej, 3.1.4(4)', 45, MOCNE],
] as const;

const naPrzegubach = (q: number, L: number, zbrojenie: Zbrojenie) => {
  const wynik = policz(swobodna(L, [liniowe('g', 'G', q, 0, L)], zPretami(zbrojenie, 'dol')));

  return { wynik, beton: zModelu(wynik), M: (x: number): number => (q * x * (L * 1e3 - x)) / 2 };
};

describe.each(PRZYPADKI)('belka swobodnie podparta: %s, %i kN/m', (_, q, zbrojenie) => {
  const L = 6;

  const { wynik, beton, M } = naPrzegubach(q, L, zbrojenie);

  const wSrodku = (poLatachAlboOdRazu: boolean): number => ugiecieWSrodku((x) => krzywizna(M(x), zbrojenie, beton, poLatachAlboOdRazu), L * 1e3);

  const [poLatach, odRazu] = [wSrodku(true), wSrodku(false)];

  it('ugięcie po latach to całka z krzywizny średniej z pełzaniem i skurczem, 7.4.3(3) i 7.4.3(7), a granicą jest L/250, 7.4.1(4)', () => {
    const { wartosc, granica } = wynik.jedno('sgu-ugiecie-1');

    expect(Math.abs(wartosc / poLatach - 1)).toBeLessThan(0.0025);
    expect(granica).toBeCloseTo(6000 / 250, 9);
  });

  it('po wykonaniu ścianek belka wygina się jeszcze o różnicę ugięcia po latach i od razu, a granicą jest L/500, 7.4.1(5)', () => {
    const { wartosc, granica } = wynik.jedno('sgu-przyrost-1');

    expect(Math.abs(wartosc / (poLatach - odRazu) - 1)).toBeLessThan(0.004);
    expect(granica).toBeCloseTo(6000 / 500, 9);
  });

  it('kroki pokazują te same momenty bezwładności, moment rysujący, udział rys i krzywiznę w środku, 7.4.3(3)', () => {
    const slad = sladObliczen({ ok: true, ...wynik }, 'sgu-ugiecie-1');

    const krok = (symbol: string): Krok | undefined => slad.findLast((k) => k.symbol === symbol);

    const moment = M(3000);

    const alfa = (ES * (1 + pelzanie(moment, zbrojenie, beton))) / beton.Ecm;

    const Mcr = momentRysujacy(zbrojenie, beton);

    expect(krok('I_I')?.wynik).toBeCloseTo(calyPrzekroj(zbrojenie, alfa).I / 1e4, 3);
    expect(krok('I_{II}')?.wynik).toBeCloseTo(przezRyse(zbrojenie, alfa).I / 1e4, 3);
    expect(krok('M_{cr}')?.wynik).toBeCloseTo(Mcr / 1e6, 9);
    expect(krok(String.raw`\zeta`)?.wynik).toBeCloseTo(moment > Mcr ? 1 - 0.5 * (Mcr / moment) ** 2 : 0, 9);
    expect(krok(String.raw`\kappa`)?.wynik).toBeCloseTo(krzywizna(moment, zbrojenie, beton, true) * 1e6, 6);
    expect(krok(String.raw`\varphi_{nl}`)?.wynik ?? beton.phi).toBeCloseTo(pelzanie(moment, zbrojenie, beton), 9);
  });
});

it.each([[8, SLABE], [30, MOCNE]] as const)('wspornik, %i kN/m: koniec opada o całkę z krzywizny razy odległość od końca, a granica liczy się z podwójnej długości, 7.4.3(7) i 7.4.1(4)', (q, zbrojenie) => {
  const L = 2.5;

  const wynik = policz(wspornik(L, [liniowe('g', 'G', q, 0, L)], zPretami(zbrojenie, 'gora')));

  const beton = zModelu(wynik);

  const { wartosc, granica } = wynik.jedno('sgu-ugiecie-1');

  expect(Math.abs(wartosc / ugiecieKonca((x) => krzywizna((q * (2500 - x) ** 2) / 2, zbrojenie, beton, true), 2500) - 1)).toBeLessThan(0.0025);
  expect(granica).toBeCloseTo((2 * 2500) / 250, 9);
});
