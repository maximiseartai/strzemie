import { describe, expect, it } from 'vitest';
import type { Uklad } from '@strzemie/uklady';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { p, PRZEGUB, trzyma, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import { funkcjePreta, macierzStatecznosci, momentyStanu, razyWiekszeWychylenie, statecznosc, wyznacznikWzgledny, type Statecznosc } from '../src/index.ts';

const EI = 10_000;

function policz(u: Uklad): Statecznosc {
  const wynik = statecznosc(u);

  if (!wynik.ok) throw new Error(wynik.powod);

  return wynik.statecznosc;
}

const wyrazy = (s: Statecznosc, i: number, k: number) => s.wspolczynniki[i]![k]!.wyrazy.map(({ razyEI, funkcja }) => [Number(razyEI.toFixed(4)), funkcja]);

describe('funkcje pręta z siłą podłużną', () => {
  it('bez siły są zwykłymi współczynnikami 4, 2, 6 i 3', () => {
    expect(funkcjePreta(0)).toEqual({ 'α′': 4, 'β′': 2, 'γ′': 6, 'α″': 3, 'κ': -0 });
  });

  it('szereg przy zerze i wzór dalej dają to samo, przy ściskaniu i rozciąganiu', () => {
    for (const nu2 of [0.01, -0.01]) {
      const [zSzeregu, zeWzoru] = [funkcjePreta(nu2 * (1 - 1e-9)), funkcjePreta(nu2 * (1 + 1e-9))];

      for (const f of ['α′', 'β′', 'γ′', 'α″', 'κ'] as const) expect(zeWzoru[f]).toBeCloseTo(zSzeregu[f], 7);
    }
  });

  it('α″ znika przy sile Eulera pręta przegubowego, a γ′ przy π, gdy oba końce są utwierdzone', () => {
    expect(funkcjePreta(Math.PI ** 2)['α″']).toBeCloseTo(0, 9);
    expect(funkcjePreta((2 * Math.PI) ** 2 * (1 - 1e-9))['γ′']).toBeCloseTo(0, 6);
  });
});

describe('słup Eulera', () => {
  const H = 4;

  const PRZESUWNE_UTWIERDZENIE = trzyma({ x: true, wokolZ: true });

  const slup = (dol: typeof PRZEGUB, gora?: typeof PRZEGUB): Uklad => uklad({ typy: [{ EI }], wezly: [w('A', 0, 0, dol), w('B', 0, H, gora)], prety: [p('AB', 'A', 'B')], obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: 1 }] });

  it.each([
    ['wspornik', slup(UTWIERDZENIE), 2],
    ['przegubowy', slup(PRZEGUB, trzyma({ x: true })), 1],
    ['utwierdzony i przegubowy', slup(UTWIERDZENIE, trzyma({ x: true })), 0.699156],
    ['obustronnie utwierdzony', slup(UTWIERDZENIE, PRZESUWNE_UTWIERDZENIE), 0.5],
    ['utwierdzony, na górze przesuw bez obrotu', slup(UTWIERDZENIE, trzyma({ wokolZ: true })), 1],
  ])('%s: długość wyboczeniowa', (_, u, mi) => {
    const s = policz(u);

    expect(s.prety[0]!.dlugoscWyboczeniowa! / H).toBeCloseTo(mi, 5);
    expect(s.mnoznikKrytyczny / ((Math.PI ** 2 * EI) / (mi * H) ** 2)).toBeCloseTo(1, 5);
  });
});

function pierwiastek(f: (x: number) => number, od: number, dokad: number): number {
  let [a, b] = [od, dokad];

  for (let i = 0; i < 80; i++) {
    const srodek = (a + b) / 2;

    if (Math.sign(f(srodek)) === Math.sign(f(a))) a = srodek;
    else b = srodek;
  }

  return (a + b) / 2;
}

const portal = (podpora: typeof PRZEGUB, h: number, l: number, razySztywniejszyRygiel: number): Uklad => uklad({
  typy: [{ EI }, { EI: EI * razySztywniejszyRygiel }],
  wezly: [w('A', 0, 0, podpora), w('B', 0, h), w('C', l, h), w('D', l, 0, podpora)],
  prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C', { przekroj: '2' }), p('DC', 'D', 'C')],
  obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: 1 }, { rodzaj: 'silaWezla', wezel: 'C', P: 1 }],
});

describe('rama portalowa z siłami na słupach', () => {
  it.each([[4, 6, 1], [3, 8, 2], [5, 5, 0.5]])('przegubowa, h = %f, l = %f, rygiel %f razy sztywniejszy: ν·tg ν = 6(I_r/l)/(I_s/h)', (h, l, k) => {
    const prawa = (6 * k * h) / l;
    const nu = pierwiastek((x) => x * Math.tan(x) - prawa, 1e-6, Math.PI / 2 - 1e-9);

    expect(Math.sqrt(policz(portal(PRZEGUB, h, l, k)).prety[0]!.nu2Krytyczne)).toBeCloseTo(nu, 6);
  });

  it.each([[4, 6, 1], [3, 8, 2], [5, 5, 0.5]])('utwierdzona, h = %f, l = %f, rygiel %f razy sztywniejszy: ν·ctg ν = −6(I_r/l)/(I_s/h)', (h, l, k) => {
    const prawa = (-6 * k * h) / l;
    const nu = pierwiastek((x) => x / Math.tan(x) - prawa, Math.PI / 2, Math.PI - 1e-9);

    expect(Math.sqrt(policz(portal(UTWIERDZENIE, h, l, k)).prety[0]!.nu2Krytyczne)).toBeCloseTo(nu, 6);
  });
});

const rownanieRamyZCwiczen = (lambda2: number): number => 1.75 * (funkcjePreta(28.8 * lambda2)['α″'] / 216 + 1 / 9 - (0.8 * lambda2) / 6) - 1 / 9;

it('rama z ćwiczeń: słup 6 m z przegubem pod siłą 0,8P, rygiel 4 m, słup 3 m na przegubie', () => {
  const s = policz(uklad({
    typy: [{ EI }],
    wezly: [w('0', 0, 0, UTWIERDZENIE), w('1', 0, 6), w('2', 4, 6), w('3', 4, 3, PRZEGUB)],
    prety: [p('01', '0', '1'), p('12', '1', '2', { koniecOd: { obrot: 'wolny' } }), p('32', '3', '2')],
    obciazenia: [{ rodzaj: 'silaWezla', wezel: '1', P: 0.8 }],
  }));

  expect(s.prety.map((q) => Number(q.nu2PrzezLambda2.toFixed(4)))).toEqual([28.8, 0, 0]);
  expect(wyrazy(s, 0, 0)).toEqual([[1.75, null]]);
  expect(wyrazy(s, 0, 1)).toEqual([[-0.3333, null]]);
  expect(wyrazy(s, 1, 1)).toEqual([[0.1111, null], [0.0046, 'α″']]);
  expect(s.wspolczynniki[1]![1]!.razyLambda2EI).toBeCloseTo(-0.8 / 6, 6);

  expect(momentyStanu(s, 1).map(({ pret, koniec, wyrazy: m }) => [s.prety[pret]!.id, koniec, Number(m[0]!.razyEI.toFixed(4)), m[0]!.funkcja])).toEqual([['01', 'od', -0.0278, 'α″'], ['32', 'do', -0.3333, null]]);

  expect(s.lambda2Krytyczne).toBeCloseTo(pierwiastek(rownanieRamyZCwiczen, 0.01, 0.6), 7);
  expect(s.z).toEqual([1, expect.closeTo(1.75 * 3, 4)]);
});

function losowaRama(r: ReturnType<typeof losowe>): Uklad {
  const [h, l, d] = [r.miedzy(3, 6), r.miedzy(3, 8), r.miedzy(0, 1.5)];
  const przegub = { obrot: 'wolny' } as const;

  return uklad({
    typy: [{ EI }, { EI: EI * r.miedzy(0.5, 4) }],
    wezly: [w('A', 0, 0, r.z([UTWIERDZENIE, PRZEGUB])), w('B', d, h), w('C', d + l, h), w('D', d + l, 0, r.z([UTWIERDZENIE, PRZEGUB])), w('E', d + 2 * l, h, r.z([WALEK, PRZEGUB, UTWIERDZENIE]))],
    prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C', { przekroj: '2', ...(r.los() < 0.3 && { koniecDo: przegub }) }), p('DC', 'D', 'C'), p('CE', 'C', 'E', { przekroj: '2' })],
    obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: r.miedzy(0, 3) }, { rodzaj: 'silaWezla', wezel: 'C', P: r.miedzy(0.2, 3) }, { rodzaj: 'silaWezla', wezel: 'B', P: r.miedzy(-1, 1), pochylenie: 90 }],
  });
}

it('na losowych ramach wyznacznik znika tam, gdzie silnik liczy wyboczenie bez wzorów z zajęć', () => {
  const r = losowe(142);
  let przesuwne = 0;

  for (let proba = 0; proba < 150; proba++) {
    const s = policz(losowaRama(r));

    expect(s.mnoznikKrytyczny / s.mnoznikDokladny, `próba ${proba}`).toBeCloseTo(1, 5);

    if (s.wybaczaSie === 'pręt między węzłami') continue;

    przesuwne++;
    expect(wyznacznikWzgledny(s, s.lambda2Krytyczne * 0.999) > 0).toBe(true);
    expect(wyznacznikWzgledny(s, s.lambda2Krytyczne * 1.001) < 0).toBe(true);
    const M = macierzStatecznosci(s, s.lambda2Krytyczne);
    const reszta = M.map((wiersz) => wiersz.reduce((suma, v, k) => suma + v * s.z[k]!, 0));
    const skala = Math.max(...M.flat().map(Math.abs)) * Math.max(...s.z.map(Math.abs));

    reszta.forEach((v) => expect(Math.abs(v)).toBeLessThan(1e-6 * skala));
  }

  expect(przesuwne).toBeGreaterThan(75);
});

it('przy samej sile krytycznej wychylenie nie ma końca, a wcześniej tylko rośnie', () => {
  const r = losowe(9);

  for (let proba = 0; proba < 20; proba++) {
    const s = policz(losowaRama(r));
    const razy = [0, 0.3, 0.6, 0.9, 0.99, 1 - 1e-6].map((u) => razyWiekszeWychylenie(s, u * s.mnoznikKrytyczny));

    expect(razy[0]).toBeCloseTo(1, 9);
    expect(razy).toEqual(razy.toSorted((a, b) => a - b));
    expect(razy[5]).toBeGreaterThan(1000);
    expect(razyWiekszeWychylenie(s, s.mnoznikKrytyczny)).toBe(Infinity);
  }
});

it('bez ściskanych prętów nie ma czego wyboczyć', () => {
  const wynik = statecznosc(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 4, 0)], prety: [p('AB', 'A', 'B')], obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: 5 }] }));

  expect(wynik).toEqual({ ok: false, powod: expect.stringContaining('Żaden pręt nie jest ściskany') });
});
