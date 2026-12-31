import { describe, expect, it } from 'vitest';
import { analizuj, nowyProjekt, silyZTablic, wspolczynnikiTablic, type Obciazenie, type Projekt } from '../src/index.ts';
import { podpora } from './pomoc.ts';

const ROWNOMIERNE = [
  { przesel: 2, przesla: [[0.070, 0.096], [0.070, 0.096]], podpory: [[-0.125, -0.125]], zPrawej: [[0.375, 0.437], [0.625, 0.625]] },
  { przesel: 3, przesla: [[0.080, 0.101], [0.025, 0.075], [0.080, 0.101]], podpory: [[-0.100, -0.117], [-0.100, -0.117]], zPrawej: [[0.400, 0.450], [0.500, 0.583], [0.600, 0.617]] },
  { przesel: 4, przesla: [[0.077, 0.100], [0.036, 0.081]], podpory: [[-0.107, -0.121], [-0.071, -0.107]], zPrawej: [[0.393, 0.446], [0.536, 0.603], [0.464, 0.571]] },
  { przesel: 5, przesla: [[0.078, 0.100], [0.033, 0.079], [0.046, 0.086]], podpory: [[-0.105, -0.120], [-0.079, -0.111]], zPrawej: [[0.395, 0.447], [0.526, 0.598], [0.500, 0.591]] },
] as const;

const SKUPIONE = [
  { ksztalt: [1 / 2], przesel: 2, przesla: [[0.156, 0.203]], podpory: [[-0.188, -0.188]] },
  { ksztalt: [1 / 2], przesel: 3, przesla: [[0.175, 0.213], [0.100, 0.175]], podpory: [[-0.150, -0.175]] },
  { ksztalt: [1 / 3, 2 / 3], przesel: 2, przesla: [[0.222, 0.278]], podpory: [[-0.333, -0.333]] },
  { ksztalt: [1 / 3, 2 / 3], przesel: 3, przesla: [[0.244, 0.289], [0.067, 0.200]], podpory: [[-0.267, -0.311]] },
] as const;

const DOKLADNOSC_TABLIC = 0.0011;

const zgodne = (nasze: readonly { readonly stale: number; readonly zmienne: number }[], druk: readonly (readonly [number, number])[]): void => {
  for (const [i, [g, q]] of druk.entries()) {
    expect(Math.abs(nasze[i]!.stale - g)).toBeLessThan(DOKLADNOSC_TABLIC);
    expect(Math.abs(nasze[i]!.zmienne - q)).toBeLessThan(DOKLADNOSC_TABLIC);
  }
};

function belka(przesla: readonly number[], obciazenia: Obciazenie[], kombinacja: Projekt['parametry']['kombinacja'] = '6.10', szerokoscPodpor = 0): Projekt {
  const p = nowyProjekt();
  const osie = [0, ...przesla.map((_, i) => przesla.slice(0, i + 1).reduce((s, l) => s + l, 0))];

  return {
    ...p, ciezarWlasny: false, parametry: { ...p.parametry, kombinacja }, obciazenia,
    belka: { ...p.belka, dlugosc: osie.at(-1)!, podpory: osie.map((x, i) => podpora('ABCDEF'[i]!, x, i === 0 ? 'przegubowaNieprzesuwna' : 'przegubowaPrzesuwna', { szerokosc: szerokoscPodpor })) },
    zbrojenie: { ...p.zbrojenie, prety: p.zbrojenie.prety.map((g) => ({ ...g, odX: 0, doX: osie.at(-1)! })), strzemiona: p.zbrojenie.strzemiona.slice(0, 1).map((z) => ({ ...z, odX: 0, doX: osie.at(-1)! })) },
  };
}

const naCalej = (id: string, dzialanie: 'G' | 'B', q: number, L: number): Obciazenie => ({ id, nazwa: id, dzialanie, rodzaj: 'liniowe', x1: 0, x2: L, q1: q, q2: q, mimosrod: 0 });

const sila = (id: string, dzialanie: 'G' | 'B', P: number, x: number): Obciazenie => ({ id, nazwa: id, dzialanie, rodzaj: 'sila', x, P, mimosrod: 0 });

function policz(p: Projekt): NonNullable<ReturnType<typeof silyZTablic>> {
  const w = analizuj(p);

  if (!w.ok) throw new Error(w.uwagi.map((u) => u.tresc).join(' '));
  const t = silyZTablic(p, w.analiza);

  if (!t) throw new Error('Tablice nie pasują do tej belki.');

  return t;
}

describe('współczynniki belek ciągłych o równych przęsłach, tablice z podręczników', () => {
  it.each(ROWNOMIERNE)('$przesel przęsła, obciążenie równomierne', ({ przesel, przesla, podpory, zPrawej }) => {
    const w = wspolczynnikiTablic(przesel, 'rownomierne');
    zgodne(w.przesla.map((p) => p.max), przesla);
    zgodne(w.podpory, podpory);
    zgodne(w.zPrawej, zPrawej);
  });

  it.each(SKUPIONE)('$przesel przęsła, siły w $ksztalt', ({ przesel, ksztalt, przesla, podpory }) => {
    const w = wspolczynnikiTablic(przesel, ksztalt);
    zgodne(w.przesla.map((p) => p.max), przesla);
    zgodne(w.podpory, podpory);
  });

  it('najmniejszy moment w środkowym z trzech przęseł to 0,025·g i −0,050·q', () => {
    const { min } = wspolczynnikiTablic(3, 'rownomierne').przesla[1]!;
    zgodne([min], [[0.025, -0.050]]);
  });
});

describe('siły z tablic obok sił z programu', () => {
  it.each([[2, '6.10'], [3, '6.10'], [4, '6.10ab'], [5, '6.10ab']] as const)('%i równych przęseł, %s: podpory i ścinanie zgadzają się do 0,5%', (przesel, kombinacja) => {
    const L = przesel * 6;
    const { wiersze } = policz(belka(Array.from({ length: przesel }, () => 6), [naCalej('g', 'G', 12, L), naCalej('q', 'B', 18, L)], kombinacja));

    for (const w of wiersze.filter((q) => q.nazwa.startsWith('Podpora'))) expect(Math.abs(w.zTablic / w.zProgramu - 1), w.nazwa).toBeLessThan(5e-3);

    for (const w of wiersze.filter((q) => q.nazwa.startsWith('Przęsło'))) expect(w.zTablic / w.zProgramu - 1, w.nazwa).toBeGreaterThan(-5e-3);
  });

  it('podciąg z żebrami w jednej trzeciej: siły skupione liczy się razy l, a ciężar razy l²', () => {
    const sily = [2, 4, 8, 10, 14, 16].flatMap((x) => [sila(`g${x}`, 'G', 60, x), sila(`q${x}`, 'B', 90, x)]);
    const zwykla = belka([6, 6, 6], [naCalej('w', 'G', 5, 18), ...sily]);
    const t = policz({ ...zwykla, parametry: { ...zwykla.parametry, gammaGinf: zwykla.parametry.gammaGsup } });
    const nadB = t.wiersze.find((w) => w.nazwa === 'Podpora B')!;
    expect(nadB.zTablic).toBeCloseTo(-(0.1 * 1.35 * 5 * 36 + (4 / 15) * 1.35 * 60 * 6 + (14 / 45) * 1.5 * 90 * 6), 6);
    expect(Math.abs(nadB.zTablic / nadB.zProgramu - 1)).toBeLessThan(5e-3);
  });

  it('szeroka podpora: program zmniejsza moment o R·t/8, 5.3.2.2(4), a tablice o tym nie wiedzą', () => {
    const [waska, szeroka] = [0, 250].map((t) => policz(belka([6, 6, 6], [naCalej('g', 'G', 12, 18), naCalej('q', 'B', 18, 18)], '6.10', t)).wiersze);
    const nadB = (w: typeof waska): { readonly zTablic: number; readonly zProgramu: number } => w!.find((q) => q.nazwa === 'Podpora B')!;
    const R = szeroka!.reduce((s, q) => s + (q.nazwa.startsWith('Podpora B, ') ? Math.abs(q.zProgramu) : 0), 0);
    expect(nadB(szeroka).zTablic).toBeCloseTo(nadB(waska).zTablic, 9);
    expect(nadB(szeroka).zProgramu - nadB(waska).zProgramu).toBeCloseTo((R * 0.25) / 8, 1);
  });

  it.each([
    ['jedno przęsło', belka([6], [naCalej('g', 'G', 12, 6)])],
    ['przęsła różne o ponad 20%', belka([4, 6], [naCalej('g', 'G', 12, 10)])],
    ['obciążenie tylko na kawałku', belka([6, 6], [{ ...naCalej('g', 'G', 12, 12), x2: 6 } as Obciazenie])],
    ['siła tylko w jednym przęśle', belka([6, 6], [naCalej('g', 'G', 12, 12), sila('P', 'B', 50, 3)])],
  ])('%s: tablic nie ma', (_, p) => {
    const w = analizuj(p);
    expect(w.ok && silyZTablic(p, w.analiza)).toBeNull();
  });
});
