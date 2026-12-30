import { describe, expect, it } from 'vitest';
import { nowyProjekt, zbudujModel, type Obciazenie, type Podpora, type Projekt } from '../src/index.ts';
import { calkujKrzywizne, przypadkiPodstawowe, rozwiazZeSztywnoscia } from '../src/statyka/belka.ts';
import { zlozStan } from '../src/statyka/kombinacje.ts';
import { podpora as zRodzajem } from './pomoc.ts';

const podpora = (id: string, x: number, zmiany: Partial<Podpora> = {}): Podpora =>
  zRodzajem(id, x, 'przegubowaNieprzesuwna', { szerokosc: 0, ...zmiany });
const utwierdzenie = (id: string, x: number, zmiany: Partial<Podpora> = {}) => zRodzajem(id, x, 'utwierdzenie', { szerokosc: 0, ...zmiany });

type BezOpisu<T> = T extends unknown ? Omit<T, 'id' | 'nazwa' | 'dzialanie'> & { dzialanie?: Obciazenie['dzialanie'] } : never;
const sila = (x: number, P: number, mimosrod = 0) => ({ rodzaj: 'sila', x, P, mimosrod }) as const;
const liniowe = (x1: number, x2: number, q1: number, q2 = q1, mimosrod = 0) => ({ rodzaj: 'liniowe', x1, x2, q1, q2, mimosrod }) as const;
const moment = (x: number, M: number) => ({ rodzaj: 'moment', x, M }) as const;
const temperatura = (roznica: number) => ({ rodzaj: 'temperatura', roznica }) as const;

function belka(dlugosc: number, podpory: Podpora[], obciazenia: BezOpisu<Obciazenie>[]): Projekt {
  const p = nowyProjekt();
  p.belka = { dlugosc, podpory };
  p.ciezarWlasny = false;
  p.obciazenia = obciazenia.map((o, i) => ({ id: `o${i}`, nazwa: `Obciążenie ${i}`, dzialanie: 'A', ...o }) as Obciazenie);
  return p;
}

/** Suma wszystkich obciążeń belki z możliwością odczytu wykresów w dowolnej stacji. */
function policz(projekt: Projekt) {
  const model = zbudujModel(projekt);
  const wynik = przypadkiPodstawowe(model);
  if (!wynik.ok) throw new Error(wynik.blad.opis);
  const stan = zlozStan(wynik.wartosc, new Float64Array(wynik.wartosc.length).fill(1));
  const { x } = model;
  const wMiejscu = (tablica: Float64Array) => (gdzie: number, strona: 'lewa' | 'prawa' = 'lewa') => {
    const i = strona === 'lewa' ? x.indexOf(gdzie) : x.lastIndexOf(gdzie);
    if (i < 0) throw new Error(`Brak stacji ${gdzie}`);
    return tablica[i]!;
  };
  return {
    EI: model.beton.Ecm * model.geometria.I * 1e-9,
    M: wMiejscu(stan.sily.M), V: wMiejscu(stan.sily.V), T: wMiejscu(stan.sily.T), w: wMiejscu(stan.ugiecie),
    R: stan.reakcje, stan, model, przypadki: wynik.wartosc,
  };
}

/** Zgodność do błędu zaokrągleń. `skala` podajemy, gdy wartość oczekiwana jest zerem. */
const rowne = (jest: number, ma: number, skala = Math.abs(ma)) => expect(Math.abs(jest - ma) / skala, `${jest} zamiast ${ma}`).toBeLessThan(1e-11);

describe('wzory zamknięte', () => {
  const L = 6;
  const [P, q, M0] = [60, 20, 30];
  const dwiePodpory = [podpora('A', 0), podpora('B', L)];

  it('belka swobodnie podparta, siła w odległości a', () => {
    const [a, b] = [4, 2];
    const s = policz(belka(L, dwiePodpory, [sila(a, P)]));
    rowne(s.M(a), (P * a * b) / L);
    rowne(s.V(a, 'lewa'), (P * b) / L);
    rowne(s.V(a, 'prawa'), (-P * a) / L);
    rowne(s.w(a), (1000 * P * a ** 2 * b ** 2) / (3 * s.EI * L));
    rowne(s.R[0]!.R, 20);
    rowne(s.R[1]!.R, 40);
  });

  it('belka swobodnie podparta, obciążenie równomierne', () => {
    const s = policz(belka(L, dwiePodpory, [liniowe(0, L, q)]));
    rowne(s.M(3), (q * L ** 2) / 8);
    rowne(s.w(3), (1000 * 5 * q * L ** 4) / (384 * s.EI));
    // Przy podporze skrajnej V to reakcja, nie zero.
    rowne(s.V(0), 60);
    rowne(s.V(L), -60);
  });

  it('belka swobodnie podparta, obciążenie trójkątne rosnące w prawo', () => {
    const s = policz(belka(L, dwiePodpory, [liniowe(0, L, 0, q)]));
    const x = 4.5;
    rowne(s.M(x), ((q * L * x) / 6) * (1 - (x / L) ** 2));
    rowne(s.w(x), (1000 * q * x * (7 * L ** 4 - 10 * L ** 2 * x ** 2 + 3 * x ** 4)) / (360 * L * s.EI));
    rowne(s.R[1]!.R, (q * L) / 3);
  });

  it('belka swobodnie podparta, moment skupiony w przęśle', () => {
    const s = policz(belka(L, dwiePodpory, [moment(2, M0)]));
    rowne(s.M(2, 'lewa'), (-M0 * 2) / L);
    rowne(s.M(2, 'prawa'), (M0 * 4) / L);
    rowne(s.V(2, 'lewa'), -M0 / L);
    rowne(s.V(2, 'prawa'), -M0 / L);
  });

  it('wspornik z siłą i momentem na swobodnym końcu', () => {
    const l = 2.5;
    const s = policz(belka(l, [utwierdzenie('A', 0)], [sila(l, P), moment(l, M0)]));
    rowne(s.M(0), -P * l - M0);
    rowne(s.M(l), -M0);
    rowne(s.V(l), P);
    rowne(s.w(l), 1000 * ((P * l ** 3) / 3 + (M0 * l ** 2) / 2) / s.EI);
    rowne(s.R[0]!.R, P);
    rowne(s.R[0]!.M, -P * l - M0);
  });

  it('wspornik utwierdzony z prawej, obciążenie równomierne', () => {
    const l = 2.5;
    const s = policz(belka(l, [utwierdzenie('B', l)], [liniowe(0, l, q)]));
    rowne(s.M(l), (-q * l ** 2) / 2);
    rowne(s.V(l), -q * l);
    rowne(s.w(0), (1000 * q * l ** 4) / (8 * s.EI));
    // Skok wykresu M z -62,5 do zera poza belką.
    rowne(s.R[0]!.M, (q * l ** 2) / 2);
  });

  it('belka obustronnie utwierdzona, obciążenie równomierne', () => {
    const s = policz(belka(L, [utwierdzenie('A', 0), utwierdzenie('B', L)], [liniowe(0, L, q)]));
    rowne(s.M(0), (-q * L ** 2) / 12);
    rowne(s.M(L), (-q * L ** 2) / 12);
    rowne(s.M(3), (q * L ** 2) / 24);
    rowne(s.w(3), (1000 * q * L ** 4) / (384 * s.EI));
  });

  it('belka obustronnie utwierdzona, siła niesymetryczna', () => {
    const [a, b] = [4, 2];
    const s = policz(belka(L, [utwierdzenie('A', 0), utwierdzenie('B', L)], [sila(a, P)]));
    rowne(s.M(0), (-P * a * b ** 2) / L ** 2);
    rowne(s.M(L), (-P * a ** 2 * b) / L ** 2);
    rowne(s.w(a), (1000 * P * a ** 3 * b ** 3) / (3 * s.EI * L ** 3));
  });

  it('utwierdzenie i przegub, obciążenie równomierne', () => {
    const s = policz(belka(L, [utwierdzenie('A', 0), podpora('B', L)], [liniowe(0, L, q)]));
    rowne(s.M(0), (-q * L ** 2) / 8);
    rowne(s.R[0]!.R, (5 * q * L) / 8);
    rowne(s.R[1]!.R, (3 * q * L) / 8);
  });

  it('belka dwuprzęsłowa, obciążenie równomierne', () => {
    const s = policz(belka(2 * L, [podpora('A', 0), podpora('B', L), podpora('C', 2 * L)], [liniowe(0, 2 * L, q)]));
    rowne(s.M(L, 'lewa'), (-q * L ** 2) / 8);
    rowne(s.M(L, 'prawa'), (-q * L ** 2) / 8);
    rowne(s.V(L, 'lewa'), (-5 * q * L) / 8);
    rowne(s.V(L, 'prawa'), (5 * q * L) / 8);
    rowne(s.R[1]!.R, (10 * q * L) / 8);
  });

  it('belka trójprzęsłowa, obciążenie równomierne', () => {
    const s = policz(belka(3 * L, [0, 1, 2, 3].map((i) => podpora(`P${i}`, i * L)), [liniowe(0, 3 * L, q)]));
    rowne(s.M(L), (-q * L ** 2) / 10);
    rowne(s.M(2 * L), (-q * L ** 2) / 10);
    rowne(s.M(1.5 * L), (q * L ** 2) / 40);
    rowne(s.R[0]!.R, 0.4 * q * L);
    rowne(s.R[1]!.R, 1.1 * q * L);
  });

  it('belka przewieszona, siła na końcu wspornika', () => {
    const a = 2;
    const s = policz(belka(L + a, [podpora('A', 0), podpora('B', L)], [sila(L + a, P)]));
    rowne(s.M(L), -P * a);
    rowne(s.w(L + a), (1000 * P * a ** 2 * (L + a)) / (3 * s.EI));
    rowne(s.R[0]!.R, (-P * a) / L);
    rowne(s.V(L + a), P);
  });

  it('moment skupiony nad podporą pośrednią daje różne M z lewej i z prawej', () => {
    // Równe przęsła: obie strony węzła mają tę samą sztywność, więc moment dzieli się po połowie.
    const s = policz(belka(2 * L, [podpora('A', 0), podpora('B', L), podpora('C', 2 * L)], [moment(L, M0)]));
    rowne(s.M(L, 'lewa'), -M0 / 2);
    rowne(s.M(L, 'prawa'), M0 / 2);
  });

  it('osiadanie podpory środkowej belki dwuprzęsłowej', () => {
    const s = policz(belka(2 * L, [podpora('A', 0), podpora('B', L, { osiadanie: 10 }), podpora('C', 2 * L)], []));
    rowne(s.M(L), (3 * s.EI * 0.01) / L ** 2);
    rowne(s.w(L), 10);
  });

  it('osiadanie utwierdzonej podpory', () => {
    const s = policz(belka(L, [utwierdzenie('A', 0), utwierdzenie('B', L, { osiadanie: 10 })], []));
    rowne(s.M(0), (-6 * s.EI * 0.01) / L ** 2);
    rowne(s.M(L), (6 * s.EI * 0.01) / L ** 2);
    rowne(s.w(3), 5);
  });

  // Góra cieplejsza o 15 °C, h = 500 mm: krzywizna 10e-6 * 15 / 0,5 = 3e-4 1/m, belka wygina się w górę.
  const kappa = 3e-4;

  it('różnica temperatur wygina belkę swobodnie podpartą bez momentu', () => {
    const s = policz(belka(L, dwiePodpory, [temperatura(15)]));
    rowne(s.M(3), 0, 1);
    rowne(s.w(3), (-1000 * kappa * L ** 2) / 8);
  });

  it('różnica temperatur w belce utwierdzonej i dwuprzęsłowej rozciąga dół', () => {
    const utw = policz(belka(L, [utwierdzenie('A', 0), utwierdzenie('B', L)], [temperatura(15)]));
    rowne(utw.M(3), utw.EI * kappa);
    rowne(utw.w(3), 0, 1);
    const ciagla = policz(belka(2 * L, [podpora('A', 0), podpora('B', L), podpora('C', 2 * L)], [temperatura(15)]));
    rowne(ciagla.M(L), 1.5 * ciagla.EI * kappa);
  });

  it('skręcanie między podporami blokującymi obrót', () => {
    const s = policz(belka(L, dwiePodpory, [{ rodzaj: 'skrecajacy', x: 2, T: 24 }]));
    rowne(s.T(2, 'lewa'), 16);
    rowne(s.T(2, 'prawa'), -8);
    rowne(s.R[0]!.T, 16);
    rowne(s.R[1]!.T, 8);
    const rozlozone = policz(belka(L, dwiePodpory, [{ rodzaj: 'skrecajace_liniowe', x1: 0, x2: L, t1: 8, t2: 8 }]));
    rowne(rozlozone.T(0), 24);
    rowne(rozlozone.T(L), -24);
    rowne(rozlozone.T(3), 0, 24);
  });

  it('mimośród zamienia siłę i obciążenie liniowe na moment skręcający', () => {
    const s = policz(belka(L, dwiePodpory, [sila(3, P, 200), liniowe(0, L, q, q, -50)]));
    // Siła: 60*0,2 = 12 kNm, po 6 na podporę. Liniowe: -20*0,05*6 = -6 kNm, po -3 na podporę.
    rowne(s.T(0), 3);
    rowne(s.R[1]!.T, 3);
  });

  it('podpora bez blokady skręcania przepuszcza moment skręcający', () => {
    const s = policz(belka(8, [podpora('A', 0), podpora('B', L, { blokujeSkrecanie: false })], [{ rodzaj: 'skrecajacy', x: 8, T: 10 }]));
    rowne(s.T(0), 10);
    rowne(s.T(8), 10);
    expect(s.R[1]!.T).toBe(0);
  });

  it('ciężar własny z pola przekroju i ciężaru objętościowego', () => {
    const p = belka(L, dwiePodpory, []);
    p.ciezarWlasny = true;
    // 0,3 * 0,5 * 25 = 3,75 kN/m
    rowne(policz(p).M(3), (3.75 * L ** 2) / 8);
  });
});

describe('krańce belki i obciążenia poza nią', () => {
  it('siła na swobodnym końcu wchodzi do sił wewnętrznych obu końców', () => {
    const s = policz(belka(10, [podpora('A', 2), podpora('B', 8)], [sila(0, 7), moment(0, 5), sila(10, 11)]));
    rowne(s.V(0), -7);
    rowne(s.M(0), 5);
    rowne(s.V(10), 11);
    rowne(s.M(2), 5 - 14);
    rowne(s.M(8), -22);
  });

  it('część obciążenia wystająca poza belkę nie działa', () => {
    const s = policz(belka(6, [podpora('A', 0), podpora('B', 6)], [liniowe(0, 12, 0, 40), sila(9, 100)]));
    const naBelce = policz(belka(6, [podpora('A', 0), podpora('B', 6)], [liniowe(0, 6, 0, 20)]));
    rowne(s.M(3), naBelce.M(3));
    rowne(s.R[1]!.R, naBelce.R[1]!.R);
  });

  it('kolejność końców obciążenia liniowego nie ma znaczenia', () => {
    const podpory = [podpora('A', 0), podpora('B', 6)];
    rowne(policz(belka(6, podpory, [liniowe(5, 1, 30, 10)])).M(3), policz(belka(6, podpory, [liniowe(1, 5, 10, 30)])).M(3));
  });
});

describe('podział na przypadki', () => {
  const podpory = [podpora('A', 1), podpora('B', 5), podpora('C', 9)];

  it('obciążenie zmienne dzieli na przęsła i wsporniki, stałe zostawia w całości', () => {
    const { przypadki } = policz(belka(10, podpory, [liniowe(0, 7, 10), { ...liniowe(0, 10, 5), dzialanie: 'G' }]));
    const opis = przypadki.map((p) => [p.idObciazenia, p.przeslo, Math.round(p.reakcje.reduce((s, r) => s + r.R, 0) * 1e9) / 1e9]);
    expect(opis).toEqual([
      ['ciezar-wlasny', null, 0],
      ['o0', 0, 10], ['o0', 1, 40], ['o0', 2, 20],
      ['o1', null, 50],
    ]);
  });

  it('pojazd bez przejazdu to jeden przypadek, a osie poza belką nie działają', () => {
    const { przypadki } = policz(belka(10, podpory, [{ rodzaj: 'pojazd', x: 8, osie: [{ dx: 0, P: 30 }, { dx: 5, P: 90 }], przejazd: false }]));
    expect(przypadki.map((p) => [p.idObciazenia, p.polozenie])).toEqual([['ciezar-wlasny', null], ['o0', null]]);
    rowne(przypadki[1]!.reakcje.reduce((s, r) => s + r.R, 0), 30);
  });
});

describe('belki, których nie da się policzyć', () => {
  const blad = (p: Projekt) => {
    const model = zbudujModel(p);
    const podstawowe = przypadkiPodstawowe(model);
    const zeSztywnoscia = rozwiazZeSztywnoscia(model, new Float64Array(50), new Float64Array(model.x.length).fill(1));
    if (podstawowe.ok || zeSztywnoscia.ok) return null;
    expect(zeSztywnoscia.blad).toEqual(podstawowe.blad);
    return podstawowe.blad;
  };

  it('jedna podpora przegubowa to mechanizm, a jedno utwierdzenie nie', () => {
    expect(blad(belka(6, [podpora('A', 3)], [sila(1, 10)]))?.rodzaj).toBe('mechanizm');
    expect(blad(belka(6, [utwierdzenie('A', 3)], [sila(1, 10)]))).toBeNull();
  });

  it('skręcanie bez blokady to błąd z listą obciążeń, a bez skręcania belka się liczy', () => {
    const podpory = [podpora('A', 0, { blokujeSkrecanie: false }), podpora('B', 6, { blokujeSkrecanie: false })];
    expect(blad(belka(6, podpory, [sila(3, 10), sila(2, 10, 50)]))).toMatchObject({ rodzaj: 'brakPodporySkretnej', idObciazen: ['o1'] });
    expect(blad(belka(6, podpory, [sila(3, 10)]))).toBeNull();
  });

  it('podpory w tym samym miejscu i poza belką', () => {
    expect(blad(belka(6, [podpora('A', 2), podpora('B', 2), podpora('C', 6)], []))).toMatchObject({ rodzaj: 'podporyWTymSamymMiejscu', idPodpor: ['A', 'B'] });
    expect(blad(belka(6, [podpora('A', 0), podpora('B', 6), podpora('C', 7)], []))).toMatchObject({ rodzaj: 'podporaPozaBelka', idPodpory: 'C' });
  });
});

describe('ugięcie z krzywizny', () => {
  const najwieksze = (t: Float64Array) => t.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

  it('stała krzywizna daje parabolę między podporami i styczną na wsporniku', () => {
    const model = zbudujModel(belka(8, [podpora('A', 0), podpora('B', 6)], []));
    const w = calkujKrzywizne(model, new Float64Array(model.x.length).fill(0.002));
    rowne(w[model.x.indexOf(3)]!, (1000 * 0.002 * 6 ** 2) / 8);
    // Obrót podpory B to kappa*L/2 w górę, wspornik 2 m dokłada własne ugięcie kappa*a^2/2.
    rowne(w[model.x.indexOf(8)]!, 1000 * (-0.002 * 3 * 2 - (0.002 * 2 ** 2) / 2));
  });

  it('na wsporniku liczy od utwierdzenia', () => {
    const model = zbudujModel(belka(3, [utwierdzenie('B', 3)], []));
    const w = calkujKrzywizne(model, new Float64Array(model.x.length).fill(-0.002));
    rowne(w[0]!, (1000 * 0.002 * 3 ** 2) / 2);
    expect(w[w.length - 1]).toBe(0);
  });

  it('z krzywizny sprężystej odtwarza ugięcie belki ciągłej z osiadaniem', () => {
    const s = policz(belka(14, [utwierdzenie('A', 0), podpora('B', 5, { osiadanie: 4 }), podpora('C', 11)], [liniowe(0, 14, 20), sila(8, 50)]));
    const w = calkujKrzywizne(s.model, s.stan.sily.M.map((M) => M / s.EI));
    // Między stacjami krzywizna jest tu liniowa, a naprawdę paraboliczna: błąd rzędu (1/160)^2 na przęsło.
    const roznica = najwieksze(w.map((v, i) => v - s.stan.ugiecie[i]!));
    expect(roznica / najwieksze(s.stan.ugiecie)).toBeLessThan(1e-3);
    rowne(w[s.model.x.indexOf(5)]!, 4);
  });

  it('krzywiznę niezgodną z podporami belki ciągłej uzupełnia tak, że podpory zostają na miejscu', () => {
    // Stała krzywizna na belce dwuprzęsłowej to przypadek temperatury: przęsło jak utwierdzone i podparte.
    const model = zbudujModel(belka(12, [podpora('A', 0), podpora('B', 6), podpora('C', 12)], []));
    const w = calkujKrzywizne(model, new Float64Array(model.x.length).fill(0.002));
    for (const x of [0, 6, 12]) rowne(w[model.x.indexOf(x)]!, 0, 1);
    // kappa*L^2/8 od krzywizny minus M*L^2/16EI od momentu podporowego 1,5*kappa*EI = kappa*L^2/32.
    rowne(w[model.x.indexOf(3)]!, (1000 * 0.002 * 36) / 32);
  });
});
