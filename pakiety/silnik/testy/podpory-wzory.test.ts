/** Każdy rodzaj podpory i przegubu porównany z rozwiązaniem zamkniętym, wyprowadzonym ręcznie albo wziętym z materiałów akademickich. */
import { describe, expect, it } from 'vitest';
import { nowyProjekt, zbudujModel, type IdRodzajuPrzegubu, type Obciazenie, type Podpora, type Projekt, type PrzegubBelki, RODZAJE_PRZEGUBOW } from '../src/index.ts';
import { przypadkiPodstawowe } from '../src/statyka/belka.ts';
import { zlozStan } from '../src/statyka/kombinacje.ts';
import { liniowe, podpora, sila } from './pomoc.ts';

const przegub = (id: string, x: number, rodzaj: IdRodzajuPrzegubu = 'przegub'): PrzegubBelki => ({ id, x, zwalnia: { ...RODZAJE_PRZEGUBOW[rodzaj].zwalnia } });
const moment = (id: string, x: number, M: number): Obciazenie => ({ id, nazwa: id, dzialanie: 'G', rodzaj: 'moment', x, M });
const temperatura = (rownomierna: number, roznica = 0): Obciazenie => ({ id: 't', nazwa: 't', dzialanie: 'temperatura', rodzaj: 'temperatura', roznica, rownomierna });

function belka(dlugosc: number, podpory: Podpora[], obciazenia: Obciazenie[], przeguby?: PrzegubBelki[]): Projekt {
  const p = nowyProjekt();
  p.belka = { dlugosc, podpory, ...(przeguby && { przeguby }) };
  p.ciezarWlasny = false;
  p.obciazenia = obciazenia;
  return p;
}

function policz(projekt: Projekt) {
  const model = zbudujModel(projekt);
  const w = przypadkiPodstawowe(model);
  if (!w.ok) throw new Error(w.blad.opis);
  const stan = zlozStan(w.wartosc, new Float64Array(w.wartosc.length).fill(1));
  const { x } = model;
  const wMiejscu = (t: Float64Array) => (gdzie: number, strona: 'lewa' | 'prawa' = 'lewa') => {
    const i = strona === 'lewa' ? x.indexOf(gdzie) : x.lastIndexOf(gdzie);
    if (i < 0) throw new Error(`Brak stacji ${gdzie}`);
    return t[i]!;
  };
  return {
    model, EI: model.beton.Ecm * model.geometria.I * 1e-9, EA: (model.beton.Ecm * model.geometria.A) / 1000, R: stan.reakcje,
    M: wMiejscu(stan.sily.M), V: wMiejscu(stan.sily.V), w: wMiejscu(stan.ugiecie), N: stan.sily.N ? wMiejscu(stan.sily.N) : null,
  };
}

/** Zgodność do błędu zaokrągleń. `skala` podajemy, gdy wartość oczekiwana jest zerem. */
const rowne = (jest: number, ma: number, skala = Math.abs(ma)) => expect(Math.abs(jest - ma) / skala, `${jest} zamiast ${ma}`).toBeLessThan(1e-9);

const [L, q, P] = [6, 20, 60];
const G = (v: number, od = 0, dokad = L) => liniowe('q', 'G', v, od, dokad);

describe('rodzaje podpór', () => {
  it('łyżwa na końcu: belka jest połową przęsła dwa razy dłuższego', () => {
    // Przęsło 2L pod q: moment w środku q(2L)²/8 = qL²/2, ugięcie 5q(2L)⁴/384EI.
    const s = policz(belka(L, [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', L, 'utwierdzeniePrzesuwneWPoprzek')], [G(q)]));
    rowne(s.R[0]!.R, q * L);
    rowne(s.R[1]!.R, 0, q * L);
    rowne(s.R[1]!.M, -(q * L ** 2) / 2);
    rowne(s.M(L), (q * L ** 2) / 2);
    rowne(s.V(L), 0, q * L);
    rowne(s.w(L), (1000 * 5 * q * (2 * L) ** 4) / (384 * s.EI));
  });

  it('utwierdzenie i łyżwa: momenty jak w obustronnie utwierdzonym przęśle 2L', () => {
    const s = policz(belka(L, [podpora('A', 0, 'utwierdzenie'), podpora('B', L, 'utwierdzeniePrzesuwneWPoprzek')], [G(q)]));
    rowne(s.M(0), -(q * L ** 2) / 3);
    rowne(s.M(L), (q * L ** 2) / 6);
    rowne(s.w(L), (1000 * q * L ** 4) / (24 * s.EI));
  });

  it('siła na końcu prowadzonym łyżwą: P·L³/12EI', () => {
    const s = policz(belka(L, [podpora('A', 0, 'utwierdzenie'), podpora('B', L, 'utwierdzeniePrzesuwneWPoprzek')], [sila('P', 'G', L, P)]));
    rowne(s.R[0]!.R, P);
    rowne(s.M(0), (-P * L) / 2);
    rowne(s.M(L), (P * L) / 2);
    rowne(s.w(L), (1000 * P * L ** 3) / (12 * s.EI));
  });

  it('teleskop trzyma w pionie i na obrót jak utwierdzenie, a wzdłuż puszcza', () => {
    const obciazenia: Obciazenie[] = [G(q), { ...sila('N', 'G', 2, 90), pochylenie: 90 } as Obciazenie];
    const s = policz(belka(L, [podpora('A', 0, 'utwierdzenie'), podpora('B', L, 'utwierdzeniePrzesuwneWzdluz')], obciazenia));
    rowne(s.M(0), -(q * L ** 2) / 12);
    rowne(s.M(L), -(q * L ** 2) / 12);
    rowne(s.R[0]!.wzdluz!, 90);
    rowne(s.R[1]!.wzdluz!, 0, 90);
  });

  it('podpory sprężyste: belka opada o R/k i nie zmienia sił', () => {
    const k = [8000, 20_000];
    const s = policz(belka(L, k.map((sztywnosc, i) => podpora('AB'[i]!, i * L, 'sprezysta', { wiezy: { pion: { sztywnosc }, wzdluz: 'wolny', obrot: 'wolny' } })), [G(q)]));
    const R = (q * L) / 2;
    rowne(s.M(3), (q * L ** 2) / 8);
    k.forEach((sztywnosc, i) => { rowne(s.R[i]!.R, R); rowne(s.w(i * L), (1000 * R) / sztywnosc); });
    rowne(s.w(3), (1000 * 5 * q * L ** 4) / (384 * s.EI) + (1000 * R * (1 / k[0]! + 1 / k[1]!)) / 2);
  });

  it('środkowa podpora sprężysta: reakcja z porównania ugięć', () => {
    const k = 15_000;
    const s = policz(belka(L, [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', 3, 'sprezysta', { wiezy: { pion: { sztywnosc: k }, wzdluz: 'wolny', obrot: 'wolny' } }), podpora('C', L, 'przegubowaPrzesuwna')], [G(q)]));
    // Bez podpory środek opada o 5qL⁴/384EI, a siła R podnosi go o RL³/48EI.
    const R = ((5 * q * L ** 4) / (384 * s.EI)) / (L ** 3 / (48 * s.EI) + 1 / k);
    rowne(s.R[1]!.R, R);
    rowne(s.w(3), (1000 * R) / k);
  });

  it('osiadanie podpory sprężystej w belce ciągłej', () => {
    const [k, d] = [15_000, 10];
    const s = policz(belka(L, [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', 3, 'sprezysta', { osiadanie: d, wiezy: { pion: { sztywnosc: k }, wzdluz: 'wolny', obrot: 'wolny' } }), podpora('C', L, 'przegubowaPrzesuwna')], []));
    // Podstawa sprężyny schodzi o d, belka ciągnie ją w górę: R(L³/48EI + 1/k) = -d.
    const R = -(d / 1000) / (L ** 3 / (48 * s.EI) + 1 / k);
    rowne(s.R[1]!.R, R);
    rowne(s.w(3), d + (1000 * R) / k);
  });

  it('utwierdzenie sprężyste z obu stron: moment między przegubem a pełnym utwierdzeniem', () => {
    const c = 12_000;
    const wiezy = { pion: 'zablokowany', wzdluz: 'wolny', obrot: { sztywnosc: c } } as const;
    const s = policz(belka(L, [podpora('A', 0, 'utwierdzenieSprezyste', { wiezy }), podpora('B', L, 'utwierdzenieSprezyste', { wiezy })], [G(q)]));
    // Obrót swobodnego końca qL³/24EI zmniejsza moment X: X·L/2EI + X/c = qL³/24EI.
    const X = ((q * L ** 3) / (24 * s.EI)) / (L / (2 * s.EI) + 1 / c);
    rowne(s.M(0), -X);
    rowne(s.M(L), -X);
    rowne(s.M(3), (q * L ** 2) / 8 - X);
  });
});

describe('przeguby', () => {
  it('utwierdzenie, przegub, podpora przesuwna: przęsło zawieszone oddaje połowę siły wspornikowi', () => {
    const [a, b] = [2, 4];
    const s = policz(belka(a + b, [podpora('A', 0, 'utwierdzenie'), podpora('B', a + b, 'przegubowaPrzesuwna')], [G(q)], [przegub('p', a)]));
    const Vp = (q * b) / 2;
    rowne(s.M(a), 0, q * b ** 2);
    rowne(s.R[1]!.R, Vp);
    rowne(s.R[0]!.R, Vp + q * a);
    rowne(s.M(0), -(Vp * a + (q * a ** 2) / 2));
    rowne(s.w(a), 1000 * ((Vp * a ** 3) / (3 * s.EI) + (q * a ** 4) / (8 * s.EI)));
  });

  it('dwa utwierdzenia i przegub w środku: M = qL²/8 w ścianach', () => {
    const s = policz(belka(L, [podpora('A', 0, 'utwierdzenie'), podpora('B', L, 'utwierdzeniePrzesuwneWzdluz')], [G(q)], [przegub('p', 3)]));
    // Z symetrii siła w przegubie jest zerowa, więc to dwa wsporniki o wysięgu L/2.
    rowne(s.M(0), -(q * L ** 2) / 8);
    rowne(s.w(3), (1000 * q * (L / 2) ** 4) / (8 * s.EI));
  });

  it('łyżwa w środku obustronnie utwierdzonego przęsła: siła tuż obok nie przechodzi na drugą stronę', () => {
    const s = policz(belka(L, [podpora('A', 0, 'utwierdzenie'), podpora('B', L, 'utwierdzeniePrzesuwneWzdluz')], [sila('P', 'G', 2.5, P)], [przegub('l', 3, 'lyzwa')]));
    // Cała siła idzie w lewo. Moment w łyżwie X wyrównuje obroty: P·2,5²/2 = X·L.
    const X = (P * 2.5 ** 2) / 2 / L;
    rowne(s.R[0]!.R, P);
    rowne(s.R[1]!.R, 0, P);
    rowne(s.M(3), X);
    rowne(s.M(L), X);
    rowne(s.M(0), X - P * 2.5);
    rowne(s.V(3), 0, P);
    // Obie części mają w łyżwie ten sam obrót, ale każda swoje ugięcie.
    expect(Math.abs(s.w(3, 'lewa') - s.w(3, 'prawa'))).toBeGreaterThan(0.1);
    rowne(s.w(3, 'prawa'), (-1000 * X * 3 ** 2) / (2 * s.EI));
  });

  it('przegub nad podporą zamienia belkę ciągłą w dwie swobodne', () => {
    const s = policz(belka(10, [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', 4, 'przegubowaPrzesuwna'), podpora('C', 10, 'przegubowaPrzesuwna')], [G(q, 0, 10)], [przegub('p', 4)]));
    rowne(s.M(4), 0, q * 16);
    rowne(s.M(2), (q * 4 ** 2) / 8);
    rowne(s.M(7), (q * 6 ** 2) / 8);
    rowne(s.R[1]!.R, (q * 10) / 2);
  });

  it('moment skupiony przyłożony w przegubie obciąża część po jego prawej', () => {
    const s = policz(belka(L, [podpora('A', 0, 'utwierdzenie'), podpora('B', L, 'przegubowaPrzesuwna')], [moment('m', 2, 40)], [przegub('p', 2)]));
    rowne(s.M(2, 'lewa'), 0, 40);
    rowne(s.M(2, 'prawa'), 40);
    rowne(s.R[1]!.R, 10);
    rowne(s.M(0), 20);
  });

  it('osiadanie w belce Gerbera wygina ją bez żadnych sił', () => {
    const s = policz(belka(L, [podpora('A', 0, 'utwierdzenie'), podpora('B', L, 'przegubowaPrzesuwna', { osiadanie: 12 })], [], [przegub('p', 2)]));
    expect(Math.max(...[0, 2, L].map((x) => Math.abs(s.M(x))))).toBeLessThan(1e-9);
    rowne(s.w(2), 0, 12);
    rowne(s.w(L), 12);
  });
});

describe('siła wzdłuż belki', () => {
  it('ogrzanie między sztywnymi podporami ściska pełną siłą, a sprężysta podpora ją zmniejsza', () => {
    const [dT, k] = [20, 40_000];
    const sztywna = policz(belka(L, [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', L, 'przegubowaNieprzesuwna')], [temperatura(dT)]));
    rowne(sztywna.N!(3), -sztywna.EA * 1e-5 * dT);
    const wiezy = { pion: 'zablokowany', wzdluz: { sztywnosc: k }, obrot: 'wolny' } as const;
    const s = policz(belka(L, [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', L, 'przegubowaNieprzesuwna', { wiezy })], [temperatura(dT)]));
    // Wydłużenie αΔT·L dzieli się między ściśnięcie belki N·L/EA i podpory N/k.
    const N = (1e-5 * dT * L) / (L / s.EA + 1 / k);
    rowne(s.N!(3), -N);
    rowne(s.R[1]!.wzdluz!, N);
  });

  it('teleskop w belce uwalnia ją od temperatury', () => {
    const s = policz(belka(L, [podpora('A', 0, 'utwierdzenie'), podpora('B', L, 'utwierdzenie')], [temperatura(-30)], [przegub('t', 2, 'teleskop')]));
    expect(s.N).toBeNull();
    const zSila = policz(belka(L, [podpora('A', 0, 'utwierdzenie'), podpora('B', L, 'utwierdzenie')], [temperatura(-30), { ...sila('N', 'G', 4, 50), pochylenie: 90 } as Obciazenie], [przegub('t', 2, 'teleskop')]));
    rowne(zSila.N!(1.5), 0, 50);
    rowne(zSila.N!(2, 'prawa'), 0, 50);
    rowne(zSila.R[1]!.wzdluz!, 50);
    rowne(zSila.N!(L), -50);
  });
});

describe('zadania akademickie', () => {
  it('Politechnika Wrocławska, W. Pakos: utwierdzenie, łyżwa, podpora i przegub w jednej belce', () => {
    // https://zdb.pwr.edu.pl/pakos/do_pobrania/MATERIALY%20DYDAKTYNCZE_BELKA_rev_01.pdf, składowa pionowa. Siła P₂ działa na ramieniu 2 m.
    const s = policz(belka(14, [podpora('A', 0, 'utwierdzenie'), podpora('B', 5, 'przegubowaPrzesuwna'), podpora('C', 14, 'przegubowaPrzesuwna')], [
      G(1, 0, 9), sila('P3', 'G', 10.5, -2), sila('P2', 'G', 12, 4), moment('M', 12, 8),
    ], [przegub('1', 2, 'lyzwa'), przegub('2', 9)]));
    [2, 5.6, 3.4].forEach((R, i) => rowne(s.R[i]!.R, R));
    rowne(s.R[0]!.M, 0.1);
    for (const [x, M, strona] of [[2, 2.1], [5, -2.4], [10.5, -2.1], [12, -1.2, 'lewa'], [12, 6.8, 'prawa']] as const) rowne(s.M(x, strona), M);
    for (const [x, V, strona] of [[2, 0], [5, -3, 'lewa'], [5, 2.6, 'prawa'], [9, -1.4], [12, 0.6, 'lewa'], [12, -3.4, 'prawa']] as const) rowne(s.V(x, strona), V, 1);
  });

  describe('Politechnika Poznańska, A. Gawęcki, przykłady 4 i 6 w rozdziale 15: dwa przeguby, siła w przegubie i siła podłużna', () => {
    // https://mieczyslaw.kuczma.pracownik.put.poznan.pl/15.pdf, s. 9-10 i 18
    const podpory = [podpora('1', 0, 'przegubowaPrzesuwna'), podpora('4', 6, 'przegubowaPrzesuwna'), podpora('8', 14.5, 'utwierdzenie')];
    const przeguby = [przegub('5', 7.5), przegub('7', 11.5)];

    it('reakcje i siły wewnętrzne', () => {
      const s = policz(belka(14.5, podpory, [
        G(20, 0, 3), moment('M', 4.5, -12), sila('P6', 'G', 9.5, 32), sila('P7', 'G', 11.5, -45), { ...sila('N', 'G', 0, -30), pochylenie: 90 } as Obciazenie,
      ], przeguby));
      [43, 33, -29].forEach((R, i) => rowne(s.R[i]!.R, R));
      // Tekst na s. 10 podaje M₈ = 30 kNm. To pomyłka w druku: na rysunku i w równaniu (h) jest 87.
      rowne(-s.R[2]!.M, 87);
      rowne(s.R[2]!.wzdluz!, -30);
      for (const [x, M, strona] of [[3, 39], [4.5, 13.5, 'lewa'], [4.5, 1.5, 'prawa'], [6, -24], [9.5, 32], [14.5, 87]] as const) rowne(s.M(x, strona), M);
      for (const [x, V, strona] of [[0, 43], [3, -17], [6, -17, 'lewa'], [6, 16, 'prawa'], [9.5, 16, 'lewa'], [9.5, -16, 'prawa'], [11.5, -16, 'lewa'], [11.5, 29, 'prawa'], [14.5, 29]] as const) rowne(s.V(x, strona), V);
      for (const x of [0, 6, 11.5, 14.5]) rowne(s.N!(x), 30);
    });

    it('linie wpływu: jednostkowa siła jedzie po belce', () => {
      const przy = (x: number) => policz(belka(14.5, podpory, [sila('P', 'G', x, 1), sila('z3', 'G', 3, 0), sila('z4', 'G', 4.5, 0)], przeguby));
      const lamana = (punkty: readonly (readonly [number, number])[], x: number) => {
        const i = Math.max(1, punkty.findIndex(([a]) => a >= x));
        const [[a, u], [b, v]] = [punkty[i - 1]!, punkty[i]!];
        return u + ((v - u) * (x - a)) / (b - a);
      };
      for (const x of [0.75, 2, 3.6, 5.2, 6.8, 7.5, 9, 11.5, 13]) {
        const s = przy(x);
        rowne(s.R[1]!.R, lamana([[0, 0], [7.5, 1.25], [11.5, 0], [14.5, 0]], x), 1);
        rowne(s.R[2]!.R, lamana([[0, 0], [7.5, 0], [11.5, 1], [14.5, 1]], x), 1);
        rowne(s.M(14.5), lamana([[0, 0], [7.5, 0], [11.5, -3], [14.5, 0]], x), 1);
        rowne(s.M(3), lamana([[0, 0], [3, 1.5], [7.5, -0.75], [11.5, 0], [14.5, 0]], x), 1);
        rowne(s.V(4.5), x < 4.5 ? -x / 6 : lamana([[4.5, 0.25], [7.5, -0.25], [11.5, 0], [14.5, 0]], x), 1);
      }
    });
  });
});
