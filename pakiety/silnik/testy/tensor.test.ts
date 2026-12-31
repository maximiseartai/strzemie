import { describe, expect, it } from 'vitest';
import {
  aksjator,
  dewiator,
  dlugosc,
  dwaCzysteScinania,
  gdzieZnikajaLiniowe,
  glowne,
  hipotezaHubera,
  hipotezaTreski,
  iloczynSkalarny,
  kolaMohra,
  macierzTensora,
  najblizszeOsieGlowne,
  naPlaszczyznie,
  naprezeniaGlowne,
  naprezeniaZOdksztalcen,
  naprezenieHubera,
  niezmienniki,
  odczytajWielomian,
  odksztalceniaZNaprezen,
  odksztalceniaZPola,
  obroconeOsie,
  osiePomiedzy,
  OSIE,
  OSIE_UKLADU,
  razyWektor,
  rownaniaRownowagi,
  rozwiazanieTrygonometryczne,
  SKLADOWE,
  sredniaTensora,
  tensorWPunkcie,
  wartoscWielomianu,
  wOsiach,
  type Macierz3,
  type Tensor,
  type Wektor3,
  type Wielomian,
} from '../src/index.ts';
import { losowe } from './pomoc.ts';

const tensor = (s11: number, s22: number, s33: number, s12: number, s13: number, s23: number): Tensor => ({ 11: s11, 22: s22, 33: s33, 12: s12, 13: s13, 23: s23 });

const losowy = (r: ReturnType<typeof losowe>, skala = 200): Tensor => {
  const v = () => r.miedzy(-skala, skala);

  return tensor(v(), v(), v(), v(), v(), v());
};

const losowaOs = (r: ReturnType<typeof losowe>): Wektor3 => {
  const v: Wektor3 = [r.miedzy(-1, 1), r.miedzy(-1, 1), r.miedzy(-1, 1)];

  return [v[0] / dlugosc(v), v[1] / dlugosc(v), v[2] / dlugosc(v)];
};

function wielomian(zapis: string): Wielomian {
  const wynik = odczytajWielomian(zapis);

  if (!wynik.ok) throw new Error(`${zapis}: ${wynik.powod}`);

  return wynik.wielomian;
}

const wielomiany = (a: string, b: string, c: string) => [wielomian(a), wielomian(b), wielomian(c)] as const;

const blisko = (oczekiwane: readonly number[], cyfry = 2) => oczekiwane.map((v) => expect.closeTo(v, cyfry));

describe('zadania z wykładów z wytrzymałości materiałów', () => {
  it('aksjator i dewiator: 124, −115, 98 mają średnią 35,67', () => {
    const t = tensor(124, -115, 98, -36, 58, 21);

    expect(aksjator(t)['22']).toBeCloseTo(35.67, 2);
    expect(SKLADOWE.map((s) => dewiator(t)[s])).toEqual(blisko([88.33, -150.67, 62.33, -36, 58, 21]));
  });

  it('niezmienniki −45, −15032 i 866304', () => {
    const { I1, I2, I3 } = niezmienniki(tensor(120, -69, -96, 32, 16, 24));

    expect([I1, I2, I3]).toEqual(blisko([-45, -15_032, 866_304], 6));
  });

  it('wektor na płaszczyźnie o normalnej 0,6396, −0,6396, 0,4264', () => {
    const q = naPlaszczyznie(tensor(300, -100, -200, 50, -80, 120), [0.6396, -0.6396, 0.4264]);

    expect(q!.wektor).toEqual(blisko([125.79, 147.11, -213.2], 1));
  });

  it('kostka 0, −90, 60 ze ścinaniem 20: f = 17,4, −45 i 52,2', () => {
    const { wektor, normalna } = naPlaszczyznie(tensor(0, -90, 60, 0, 20, 0), [0, 0.5, 0.87])!;
    const L = Math.hypot(0.5, 0.87);

    expect(wektor.map((v) => v * L)).toEqual(blisko([17.4, -45, 52.2]));
    expect(dlugosc(normalna)).toBeCloseTo(1, 12);
  });

  it('prawo Hooke’a, E = 210 GPa i ν = 0,3: ε₂₂ = −0,586 ‰, γ₃₂ = 0,557 ‰', () => {
    const eps = odksztalceniaZNaprezen(tensor(120, -60, 90, 36, -29, 45), { EMPa: 210_000, nu: 0.3 });

    expect(1000 * eps['22']).toBeCloseTo((-60 - 0.3 * 210) / 210, 9);
    expect(2000 * eps['23']).toBeCloseTo(45 / 80.769, 4);
  });

  it('hipotezy: samo τ daje √3·τ i 2τ, a σ z −σ daje √3·σ i 2σ', () => {
    for (const t of [tensor(0, 0, 0, 0, 100, 0), tensor(100, 0, -100, 0, 0, 0)]) expect([hipotezaHubera(t), hipotezaTreski(t)]).toEqual(blisko([100 * Math.sqrt(3), 200], 9));

    expect(hipotezaHubera(tensor(120, 0, 0, 50, 0, 0))).toBeCloseTo(147.99, 2);
  });

  it('odkształcenia z pola przemieszczeń 2x₁² − 3x₂, x₁ + x₂² − 2x₃, x₃² + 2x₃', () => {
    const eps = odksztalceniaZPola(wielomiany('2x1^2 - 3x2', 'x1 + x2² - 2x3', 'x3² + 2x3'));

    expect(tensorWPunkcie(eps, [5, 7, 11])).toEqual(tensor(20, 14, 24, -1, 0, -1));
    expect(gdzieZnikajaLiniowe(eps)).toEqual({ gdzie: 'punkt', punkt: [expect.closeTo(0, 12), expect.closeTo(0, 12), -1] });
  });

  it('równania równowagi z siłami −1 i 2 są spełnione w kierunkach 1 i 3', () => {
    const [w1, w2, w3] = rownaniaRownowagi(
      { 11: wielomian('2x1'), 22: wielomian('2x2'), 33: wielomian('-x3'), 12: wielomian('x1x3'), 13: wielomian('-x3'), 23: wielomian('-x2') },
      wielomiany('-1', '-x3+2', '2'),
    );

    expect(w1.suma).toEqual([]);
    expect(w3.suma).toEqual([]);
    expect(wartoscWielomianu(w2.suma, [1, 2, 3])).toBe(3 + 2 - 0 - 3 + 2);
  });
});

describe('naprężenia główne', () => {
  it('na 500 losowych tensorach: σ·v = λ·v, osie prostopadłe i prawoskrętne, niezmienniki te same', () => {
    const r = losowe(1804);

    for (let proba = 0; proba < 500; proba++) {
      const t = losowy(r);
      const { wartosci, kierunki } = glowne(t);
      const { I1, I2, I3 } = niezmienniki(t);
      const [a, b, c] = wartosci;

      expect(a >= b && b >= c).toBe(true);
      expect([a + b + c, (a * b + b * c + c * a) / 200, (a * b * c) / 200 ** 2]).toEqual(blisko([I1, I2 / 200, I3 / 200 ** 2], 8));

      for (const i of OSIE) {
        expect(razyWektor(macierzTensora(t), kierunki[i])).toEqual(blisko(kierunki[i].map((v) => v * wartosci[i]), 8));

        for (const j of OSIE) expect(iloczynSkalarny(kierunki[i], kierunki[j])).toBeCloseTo(Number(i === j), 10);
      }

      const { promien, katStopnie } = rozwiazanieTrygonometryczne(t);

      expect([0, 1, 2].map((k) => sredniaTensora(t) + promien * Math.cos(((katStopnie - 120 * k) * Math.PI) / 180)).toSorted((x, y) => y - x)).toEqual(blisko(wartosci, 5));
    }
  });

  it('w płaskim stanie zgadzają się ze wzorem na dwa naprężenia główne', () => {
    const r = losowe(2);

    for (let proba = 0; proba < 100; proba++) {
      const [sigma, tau] = [r.miedzy(-200, 200), r.miedzy(-100, 100)];
      const { s1, s2 } = naprezeniaGlowne(sigma, tau);
      const t = tensor(sigma, 0, 0, tau, 0, 0);

      expect(glowne(t).wartosci).toEqual(blisko([Math.max(s1, 0), 0, Math.min(s2, 0)], 8));
      expect(hipotezaHubera(t)).toBeCloseTo(naprezenieHubera(sigma, tau), 8);
    }
  });

  it('równe ściskanie z każdej strony nie ma ścinania w żadnym układzie', () => {
    const t = tensor(-50, -50, -50, 0, 0, 0);

    expect(glowne(t).wartosci).toEqual([-50, -50, -50]);
    expect([hipotezaHubera(t), hipotezaTreski(t)]).toEqual([0, 0]);
  });
});

describe('obracana kostka', () => {
  it('obrót nie zmienia niezmienników ani hipotez, a w osiach głównych ścinanie znika', () => {
    const r = losowe(360);

    for (let proba = 0; proba < 200; proba++) {
      const t = losowy(r);
      const osie = obroconeOsie(OSIE_UKLADU, losowaOs(r), r.miedzy(-3, 3));
      const obrocony = wOsiach(t, osie);

      expect(Object.values(niezmienniki(obrocony)).slice(0, 1)).toEqual(blisko([niezmienniki(t).I1], 8));
      expect(hipotezaHubera(obrocony)).toBeCloseTo(hipotezaHubera(t), 7);

      const cel = najblizszeOsieGlowne(t, osie);
      const droga = [0.25, 0.5, 0.75, 1].map((u) => osiePomiedzy(osie, cel, u));
      const naKoncu = wOsiach(t, droga[3]!);

      expect([naKoncu['12'], naKoncu['13'], naKoncu['23']]).toEqual(blisko([0, 0, 0], 6));

      for (const posrednie of droga) for (const i of OSIE) for (const j of OSIE) expect(iloczynSkalarny(posrednie[i], posrednie[j])).toBeCloseTo(Number(i === j), 9);

      const kat = (a: Macierz3) => Math.acos(Math.min((OSIE.reduce<number>((suma, i) => suma + iloczynSkalarny(a[i], osie[i]), 0) - 1) / 2, 1));

      expect(kat(droga[1]!)).toBeCloseTo(kat(droga[3]!) / 2, 6);
      expect(kat(cel)).toBeLessThan((100 * Math.PI) / 180);
    }
  });

  it('naprężenia na dowolnej płaszczyźnie leżą między trzema kołami Mohra', () => {
    const r = losowe(77);

    for (let proba = 0; proba < 300; proba++) {
      const t = losowy(r);
      const { sigma, tau, wektor } = naPlaszczyznie(t, losowaOs(r))!;
      const [duze, prawe, lewe] = kolaMohra(glowne(t).wartosci);
      const odSrodka = (k: { srodek: number }) => Math.hypot(sigma - k.srodek, tau);

      expect(Math.hypot(sigma, tau)).toBeCloseTo(dlugosc(wektor), 8);
      expect(odSrodka(duze)).toBeLessThanOrEqual(duze.promien + 1e-9);
      expect(odSrodka(prawe)).toBeGreaterThanOrEqual(prawe.promien - 1e-9);
      expect(odSrodka(lewe)).toBeGreaterThanOrEqual(lewe.promien - 1e-9);
    }
  });

  it('płaszczyzna bez normalnej nie istnieje', () => expect(naPlaszczyznie(tensor(1, 2, 3, 0, 0, 0), [0, 0, 0])).toBeNull());
});

it('prawo Hooke’a w obie strony wraca do tego samego tensora', () => {
  const r = losowe(205);

  for (let proba = 0; proba < 200; proba++) {
    const t = losowy(r);
    const material = { EMPa: r.miedzy(1000, 210_000), nu: r.miedzy(0, 0.45) };

    expect(Object.values(naprezeniaZOdksztalcen(odksztalceniaZNaprezen(t, material), material))).toEqual(blisko(Object.values(t), 7));
  }
});

const miejsceBezOdksztalcen = (a: string, b: string, c: string) => gdzieZnikajaLiniowe(odksztalceniaZPola(wielomiany(a, b, c)));

describe('zapis wielomianu', () => {
  it.each([
    ['6x1x3 + 4x2x3 − 2x3', 6 * 2 * 5 + 4 * 3 * 5 - 2 * 5],
    ['-2x₁x₂ − 8x₁ + 4x₂x₃', -2 * 2 * 3 - 8 * 2 + 4 * 3 * 5],
    ['0,5·x^2*y', 0.5 * 4 * 3],
    ['5/2 x3', 12.5],
    ['x1/4', 0.5],
    ['3(x1 - 2x2)^2', 3 * 16],
    ['-(x1 + x2) + -3', -8],
    ['x1³', 8],
    ['', 0],
  ])('%s w punkcie (2, 3, 5)', (zapis, oczekiwane) => expect(wartoscWielomianu(wielomian(zapis), [2, 3, 5])).toBeCloseTo(oczekiwane, 12));

  it.each([
    ['x4', 'Zmienne to x1, x2 i x3'],
    ['x10', 'Zmienne to x1, x2 i x3'],
    ['sin(x1)', 'Użyj liczb'],
    ['2x1 +', 'brakuje liczby albo zmiennej'],
    ['(x1 + 2', 'Brakuje nawiasu'],
    ['x1)', 'Nawias'],
    ['1/x1', 'Dzielić można tylko przez liczbę'],
    ['1/0', 'Dzielić można tylko przez liczbę'],
    ['x1^2,5', 'Potęga ma być liczbą całkowitą'],
    ['x1^99', 'najwyżej 9'],
  ])('%s nie jest wielomianem', (zapis, powod) => expect(odczytajWielomian(zapis)).toEqual({ ok: false, powod: expect.stringContaining(powod) }));

  it('gdy odkształcenia liniowe nie mają wspólnego zera albo zerują się na prostej', () => {
    expect(miejsceBezOdksztalcen('x1', 'x2²', 'x3²')).toEqual({ gdzie: 'nigdzie' });
    expect(miejsceBezOdksztalcen('x2', 'x3', 'x1')).toEqual({ gdzie: 'wszędzie' });
    expect(miejsceBezOdksztalcen('x1² - 4x1', 'x3', 'x2')).toEqual({ gdzie: 'wiele punktów', ustalone: [{ os: 0, wartosc: 2 }] });
    expect(miejsceBezOdksztalcen('x1³', 'x2²', 'x3')).toEqual({ gdzie: 'równania wyższego stopnia' });
  });
});

it('dewiator w kierunkach głównych to suma dwóch czystych ścinań', () => {
  const { miedzy } = losowe(8);

  for (let i = 0; i < 50; i++) {
    const t = tensor(miedzy(-90, 90), miedzy(-90, 90), miedzy(-90, 90), miedzy(-40, 40), miedzy(-40, 40), miedzy(-40, 40));
    const osobno = dwaCzysteScinania(t).map(({ osie: [dodatnia, ujemna], tau }) => OSIE.map((os) => (os === dodatnia ? tau : os === ujemna ? -tau : 0)));
    const srednia = sredniaTensora(t);

    glowne(t).wartosci.forEach((v, os) => expect(osobno[0]![os]! + osobno[1]![os]!).toBeCloseTo(v - srednia, 9));
  }
});
