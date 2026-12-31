/**
 * Własności, które muszą zachodzić dla każdej belki, sprawdzone na losowych układach z jawnym ziarnem,
 * oraz porównanie z klasycznym MES (przemieszczeniowym) napisanym tu niezależnie od silnika.
 */
import { describe, expect, it } from 'vitest';
import { nowyProjekt, zbudujModel, type Model, type Obciazenie, type Projekt } from '../src/index.ts';
import { kolejnePary } from '../src/krotki.ts';
import { podpora } from './pomoc.ts';
import { przypadkiPodstawowe, rozwiazZeSztywnoscia, type StanSprezysty } from '../src/statyka/belka.ts';
import { zlozStan } from '../src/statyka/kombinacje.ts';

const LICZBA_BELEK = 200;

/** mulberry32 */
function losowe(ziarno: number) {
  let a = ziarno;
  const ulamek = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  const calkowita = (od: number, do_: number) => od + Math.floor(ulamek() * (do_ - od + 1));
  return { calkowita, szansa: (p: number) => ulamek() < p, z: <T,>(lista: readonly T[]): T => lista[calkowita(0, lista.length - 1)]! };
}

/**
 * Belka stabilna, wszystkie położenia w pełnych centymetrach. Długości wielokrotne 6,4 m pomijamy: punkty siatki
 * leżą tam dokładnie na progu odrzucania, więc odbita belka mogłaby dostać inną liczbę stacji.
 */
function losowaBelka(ziarno: number): Projekt {
  const { calkowita, szansa, z } = losowe(ziarno);
  const p = nowyProjekt();
  const L = z([2, 3, 5, 6, 7, 9, 10, 11]) * 1.6;
  const cm = Math.round(L * 100);
  const x = () => calkowita(0, cm) / 100;
  const miejsca = new Set<number>();
  const ilePodpor = calkowita(1, 5);
  while (miejsca.size < ilePodpor) {
    const nowe = szansa(0.3) ? z([0, cm]) : calkowita(0, cm);
    if ([...miejsca].every((m) => Math.abs(m - nowe) >= 60)) miejsca.add(nowe);
    else if (szansa(0.05)) break;
  }
  p.belka = {
    dlugosc: L,
    podpory: [...miejsca].map((m, i) => podpora(`P${i}`, m / 100, miejsca.size === 1 || szansa(0.2) ? 'utwierdzenie' : 'przegubowaNieprzesuwna', {
      blokujeSkrecanie: i === 0 || szansa(0.6), szerokosc: 0, osiadanie: szansa(0.3) ? calkowita(-10, 10) : 0,
    })),
  };
  // Strefa strzemion wprowadza granicę sekcji, czyli podwojoną stację bez skoku sił.
  const [odX, doX] = [calkowita(0, cm - 20) / 100, L];
  p.zbrojenie = { ...p.zbrojenie, prety: [], strzemiona: [{ id: 's', odX, doX, srednica: 8, ramiona: 2, rozstaw: 150 }] };
  p.ciezarWlasny = szansa(0.5);
  p.obciazenia = Array.from({ length: calkowita(1, 6) }, (_, i): Obciazenie => {
    const wspolne = { id: `o${i}`, nazwa: `o${i}`, dzialanie: z(['G', 'A', 'snieg'] as const) };
    const wartosc = () => calkowita(-50, 50);
    const x1 = calkowita(0, cm - 10) / 100;
    const x2 = calkowita(Math.round(x1 * 100) + 5, cm) / 100;
    return z<() => Obciazenie>([
      () => ({ ...wspolne, rodzaj: 'sila', x: x(), P: wartosc(), mimosrod: z([0, 100, -40]) }),
      () => ({ ...wspolne, rodzaj: 'liniowe', x1, x2, q1: wartosc(), q2: wartosc(), mimosrod: z([0, 100, -40]) }),
      () => ({ ...wspolne, rodzaj: 'moment', x: szansa(0.4) ? z(p.belka.podpory).x : x(), M: wartosc() }),
      () => ({ ...wspolne, rodzaj: 'skrecajacy', x: x(), T: wartosc() }),
      () => ({ ...wspolne, rodzaj: 'skrecajace_liniowe', x1, x2, t1: wartosc(), t2: wartosc() }),
      () => ({ ...wspolne, rodzaj: 'pojazd', x: x() - 1, osie: [{ dx: 0, P: 30 }, { dx: 1.2, P: 80 }], przejazd: false }),
      () => ({ ...wspolne, rodzaj: 'temperatura', roznica: wartosc() }),
    ])();
  });
  return p;
}

function policz(projekt: Projekt) {
  const model = zbudujModel(projekt);
  const wynik = przypadkiPodstawowe(model);
  if (!wynik.ok) throw new Error(wynik.blad.opis);
  const przypadki = wynik.wartosc;
  return { model, przypadki, stan: zlozStan(przypadki, new Float64Array(przypadki.length).fill(1)) };
}

/** Wypadkowe obciążeń wprost z projektu: siła w dół, jej moment względem x = 0 (z momentami skupionymi) i moment skręcający. */
function wypadkowe(p: Projekt) {
  const L = p.belka.dlugosc;
  let [sila, moment, skret] = [0, 0, 0];
  const dodaj = (P: number, x: number, e = 0) => {
    if (x < 0 || x > L) return;
    sila += P;
    moment += P * x;
    skret += (P * e) / 1000;
  };
  const trapez = (x1: number, x2: number, q1: number, q2: number) => {
    const Q = ((q1 + q2) / 2) * (x2 - x1);
    // Prostokąt i trójkąt osobno, żeby uniknąć dzielenia przez Q = 0.
    return { Q, S: q1 * (x2 - x1) * ((x1 + x2) / 2) + ((q2 - q1) / 2) * (x2 - x1) * (x1 + (2 * (x2 - x1)) / 3) };
  };
  if (p.ciezarWlasny) dodaj(0.3 * 0.5 * 25 * L, L / 2);
  for (const o of p.obciazenia) {
    if (o.rodzaj === 'sila') dodaj(o.P, o.x, o.mimosrod);
    if (o.rodzaj === 'liniowe') {
      const { Q, S } = trapez(o.x1, o.x2, o.q1, o.q2);
      sila += Q;
      moment += S;
      skret += (Q * o.mimosrod) / 1000;
    }
    if (o.rodzaj === 'moment') moment += o.M;
    if (o.rodzaj === 'skrecajacy') skret += o.T;
    if (o.rodzaj === 'skrecajace_liniowe') skret += trapez(o.x1, o.x2, o.t1, o.t2).Q;
    if (o.rodzaj === 'pojazd') for (const os of o.osie) dodaj(os.P, o.x + os.dx);
  }
  return { sila, moment, skret };
}

const najwieksze = (t: ArrayLike<number>) => Array.from(t).reduce((a, v) => Math.max(a, Math.abs(v)), 0);
const roznica = (a: ArrayLike<number>, b: ArrayLike<number>) => najwieksze(Array.from(a, (v, i) => v - b[i]!));
const suma = (t: number[]) => t.reduce((a, b) => a + b, 0);
const ziarna = Array.from({ length: LICZBA_BELEK }, (_, i) => i + 1);

describe(`${LICZBA_BELEK} losowych belek`, () => {
  it('reakcje równoważą obciążenia: siły, momenty i skręcanie', () => {
    for (const ziarno of ziarna) {
      const projekt = losowaBelka(ziarno);
      const { stan, model } = policz(projekt);
      const w = wypadkowe(projekt);
      const { reakcje: R } = stan;
      // Osiadania i temperatura dają siły wewnętrzne bez obciążenia, więc skalą są też największe siły w belce.
      const skala = 1 + Math.abs(w.sila) + najwieksze(stan.sily.V) + najwieksze(stan.sily.M) + najwieksze(stan.sily.T);
      const L = projekt.belka.dlugosc;
      const opis = `ziarno ${ziarno}`;
      expect(Math.abs(suma(R.map((r) => r.R)) - w.sila) / skala, opis).toBeLessThan(1e-12);
      expect(Math.abs(suma(R.map((r) => r.R * r.x - r.M)) - w.moment) / (skala * L), opis).toBeLessThan(1e-12);
      expect(Math.abs(suma(R.map((r) => r.T)) - w.skret) / skala, opis).toBeLessThan(1e-12);
      expect([...stan.sily.M, ...stan.sily.V, ...stan.sily.T, ...stan.ugiecie].every(Number.isFinite), opis).toBe(true);
      for (const p of projekt.belka.podpory) {
        expect(stan.ugiecie[model.x.indexOf(p.x)]!, opis).toBeCloseTo(p.osiadanie, 9);
      }
    }
  });

  it('skok V, M i T w każdej podwojonej stacji równa się temu, co tam przyłożono', () => {
    for (const ziarno of ziarna) {
      const projekt = losowaBelka(ziarno);
      const { model: { x }, stan: { sily, reakcje } } = policz(projekt);
      const skala = 1 + najwieksze(sily.V) + najwieksze(sily.M) + najwieksze(sily.T);
      for (let i = 1; i < x.length; i++) {
        if (x[i] !== x[i - 1]) continue;
        const tu = (v: number) => Math.abs(v - x[i]!) < 1e-7;
        let [V, M, T] = [0, 0, 0];
        for (const r of reakcje) if (tu(r.x)) { V += r.R; M += r.M; T += r.T; }
        for (const o of projekt.obciazenia) {
          if (o.rodzaj === 'sila' && tu(o.x)) { V -= o.P; T -= (o.P * o.mimosrod) / 1000; }
          if (o.rodzaj === 'moment' && tu(o.x)) M += o.M;
          if (o.rodzaj === 'skrecajacy' && tu(o.x)) T -= o.T;
          if (o.rodzaj === 'pojazd') for (const os of o.osie) if (tu(o.x + os.dx)) V -= os.P;
        }
        const jest = [sily.V[i]! - sily.V[i - 1]!, sily.M[i]! - sily.M[i - 1]!, sily.T[i]! - sily.T[i - 1]!];
        expect(roznica(jest, [V, M, T]) / skala, `ziarno ${ziarno}, x = ${x[i]}`).toBeLessThan(1e-12);
      }
    }
  });

  it('zgadza się z klasycznym MES przy skokowo zmiennej sztywności', () => {
    for (const ziarno of ziarna) {
      const projekt = losowaBelka(ziarno);
      const { model, przypadki } = policz(projekt);
      const { calkowita } = losowe(ziarno + 10_000);
      // Sztywność zmienia się tylko w stacjach podwojonych, więc oba modele opisują tę samą belkę.
      let EI = 1e5;
      const sztywnosc = Float64Array.from(model.x, (x, i) => (x === model.x[i - 1] ? (EI = calkowita(2, 20) * 1e4) : EI));
      const silnik = rozwiazZeSztywnoscia(model, new Float64Array(przypadki.length).fill(1), sztywnosc);
      if (!silnik.ok) throw new Error(silnik.blad.opis);
      const mes = klasycznyMes(model, sztywnosc);
      const { sily, ugiecie, reakcje } = silnik.wartosc;
      const opis = `ziarno ${ziarno}`;
      const wWezlach = (t: Float64Array) => mes.stacje.map((i) => t[i]!);
      // Próg ogranicza uwarunkowanie MES przy węzłach co centymetr, nie silnik.
      const skalaSil = 1 + najwieksze(sily.M) + najwieksze(sily.V);
      expect(roznica(wWezlach(sily.M), mes.M) / skalaSil, `M, ${opis}`).toBeLessThan(1e-7);
      expect(roznica(wWezlach(sily.V), mes.V) / skalaSil, `V, ${opis}`).toBeLessThan(1e-7);
      expect(roznica(wWezlach(ugiecie), mes.w) / (0.01 + najwieksze(ugiecie)), `w, ${opis}`).toBeLessThan(1e-7);
      expect(roznica(reakcje.map((r) => r.R), mes.R) / skalaSil, `R, ${opis}`).toBeLessThan(1e-7);
    }
  });

  it('jedno rozwiązanie sumy obciążeń równa się sumie rozwiązań z mnożnikami', () => {
    for (const ziarno of ziarna) {
      const { model, przypadki } = policz(losowaBelka(ziarno));
      const { calkowita } = losowe(ziarno + 20_000);
      const mnozniki = Float64Array.from(przypadki, () => calkowita(0, 6) / 4);
      const EI = model.beton.Ecm * model.geometria.I * 1e-9;
      const razem = rozwiazZeSztywnoscia(model, mnozniki, new Float64Array(model.x.length).fill(EI));
      if (!razem.ok) throw new Error(razem.blad.opis);
      porownaj(razem.wartosc, zlozStan(przypadki, mnozniki), `ziarno ${ziarno}`);
    }
  });

  it('odbicie lustrzane belki odbija wykresy', () => {
    for (const ziarno of ziarna) {
      const projekt = losowaBelka(ziarno);
      const { stan } = policz(projekt);
      const { stan: odbity } = policz(odbij(projekt));
      const zeZnakiem = (t: Float64Array, znak: number) => t.toReversed().map((v) => znak * v);
      porownaj(stan, {
        sily: { M: zeZnakiem(odbity.sily.M, 1), V: zeZnakiem(odbity.sily.V, -1), T: zeZnakiem(odbity.sily.T, -1) },
        ugiecie: zeZnakiem(odbity.ugiecie, 1),
        reakcje: odbity.reakcje.map((r) => ({ ...r, M: -r.M })),
      }, `ziarno ${ziarno}`);
    }
  });
});

function porownaj(a: StanSprezysty, b: StanSprezysty, opis: string) {
  const skala = 1 + najwieksze(a.sily.M) + najwieksze(a.sily.V) + najwieksze(a.sily.T);
  for (const k of ['M', 'V', 'T'] as const) expect(roznica(a.sily[k], b.sily[k]) / skala, `${k}, ${opis}`).toBeLessThan(1e-11);
  expect(roznica(a.ugiecie, b.ugiecie) / (0.01 + najwieksze(a.ugiecie)), `w, ${opis}`).toBeLessThan(1e-10);
  for (const k of ['R', 'M', 'T'] as const) {
    expect(roznica(a.reakcje.map((r) => r[k]), b.reakcje.map((r) => r[k])) / skala, `reakcja ${k}, ${opis}`).toBeLessThan(1e-11);
  }
}

function odbij(p: Projekt): Projekt {
  const L = p.belka.dlugosc;
  const x = (v: number) => Math.round((L - v) * 100) / 100;
  return {
    ...p,
    belka: { dlugosc: L, podpory: p.belka.podpory.map((s) => ({ ...s, x: x(s.x) })) },
    zbrojenie: { ...p.zbrojenie, strzemiona: p.zbrojenie.strzemiona.map((s) => ({ ...s, odX: x(s.doX), doX: x(s.odX) })) },
    obciazenia: p.obciazenia.map((o): Obciazenie => {
      switch (o.rodzaj) {
        case 'sila':
        case 'skrecajacy': return { ...o, x: x(o.x) };
        case 'moment': return { ...o, x: x(o.x), M: -o.M };
        case 'liniowe': return { ...o, x1: x(o.x2), x2: x(o.x1), q1: o.q2, q2: o.q1 };
        case 'skrecajace_liniowe': return { ...o, x1: x(o.x2), x2: x(o.x1), t1: o.t2, t2: o.t1 };
        case 'pojazd': {
          const dlugosc = Math.max(...o.osie.map((os) => os.dx));
          return { ...o, x: x(o.x + dlugosc), osie: o.osie.map((os) => ({ dx: dlugosc - os.dx, P: os.P })) };
        }
        case 'temperatura': return o;
        default: return o satisfies never;
      }
    }),
  };
}

/**
 * Elementy Hermite'a, stopnie swobody w i w', podpory jako usunięte stopnie swobody. Węzły w miejscach
 * charakterystycznych i co 1/20 belki: gęstsza siatka psuje uwarunkowanie, a rozwiązanie w węzłach jest i tak dokładne.
 */
function scinanaBelka({ belka, obciazenia }: Projekt, Ecm: number): number | null {
  const [b, h] = [0.3, 0.5];
  const osie = belka.podpory.map((p) => p.x).toSorted((a, c) => a - c);
  const naKoncach = [[0, Math.min(...osie)], [Math.max(...osie), belka.dlugosc]] as const;
  const utwierdzona = belka.podpory.some((p) => p.wiezy.obrot === 'zablokowany');
  const zSila = (od: number, dokad: number) => obciazenia.some((o) => (o.rodzaj === 'sila' ? [o.x] : o.rodzaj === 'pojazd' ? o.osie.map((os) => o.x + os.dx) : []).some((x) => x >= od && x <= dokad));
  const przesla = kolejnePary(osie).map(([od, dokad]) => dokad - od);
  const wsporniki = naKoncach.flatMap(([od, dokad]) => (dokad - od > 1e-6 && (utwierdzona || zSila(od, dokad)) ? [2 * (dokad - od)] : []));

  return Math.min(...przesla, ...wsporniki) < 3 * h ? ((Ecm * 1000) / 2.4) * (5 / 6) * b * h : null;
}

function klasycznyMes(model: Model, EI: Float64Array) {
  const GA = scinanaBelka(model.projekt, model.beton.Ecm);
  const { projekt } = model;
  const L = projekt.belka.dlugosc;
  const naSiatce = (i: number) => Math.abs((model.x[i]! / L) * 20 - Math.round((model.x[i]! / L) * 20)) < 1e-9;
  const zalamania = projekt.obciazenia.flatMap((o) => ('x1' in o ? [o.x1, o.x2] : []));
  const podwojona = (i: number) => model.x[i] === model.x[i - 1] || model.x[i] === model.x[i + 1];
  const stacje = [...model.x.keys()].filter((i) => podwojona(i) || naSiatce(i) || zalamania.some((z) => Math.abs(z - model.x[i]!) < 1e-7));
  const x = [...new Set(stacje.map((i) => model.x[i]!))];
  const wezel = (v: number) => x.findIndex((w) => Math.abs(w - v) < 1e-7);
  const N = 2 * x.length;
  const K = Array.from({ length: N }, () => new Float64Array(N));
  const F = new Float64Array(N);
  const elementy = x.slice(1).map((xb, e) => {
    const h = xb - x[e]!;
    const srodek = (xb + x[e]!) / 2;
    const ei = EI[model.x.lastIndexOf(x[e]!)]!;
    const fi = GA === null ? 0 : (12 * ei) / (GA * h * h);
    const k = [
      [12, 6 * h, -12, 6 * h],
      [6 * h, (4 + fi) * h * h, -6 * h, (2 - fi) * h * h],
      [-12, -6 * h, 12, -6 * h],
      [6 * h, (2 - fi) * h * h, -6 * h, (4 + fi) * h * h],
    ].map((w) => w.map((v) => (v * ei) / h ** 3 / (1 + fi)));
    let [qa, qb, kappa] = [0, 0, 0];
    if (projekt.ciezarWlasny) { qa += 3.75; qb += 3.75; }
    for (const o of projekt.obciazenia) {
      if (o.rodzaj === 'liniowe' && o.x1 < srodek && srodek < o.x2) {
        const q = (v: number) => o.q1 + ((o.q2 - o.q1) * (v - o.x1)) / (o.x2 - o.x1);
        qa += q(x[e]!);
        qb += q(xb);
      }
      if (o.rodzaj === 'temperatura') kappa -= (10e-6 * o.roznica) / 0.5;
    }
    // Siły węzłowe zastępujące obciążenie liniowe i krzywiznę wymuszoną.

    const [srednie, przyrost] = [(qa + qb) / 2, (qb - qa) / 2];
    const [momentPrzyrostu, silaPrzyrostu] = [(przyrost * h * h) / 60 / (1 + fi), przyrost * h * (1 / 6 + 1 / 30 / (1 + fi))];
    const f = [
      (srednie * h) / 2 - silaPrzyrostu,
      (srednie * h * h) / 12 - momentPrzyrostu + ei * kappa,
      (srednie * h) / 2 + silaPrzyrostu,
      (-srednie * h * h) / 12 - momentPrzyrostu - ei * kappa,
    ];
    for (let i = 0; i < 4; i++) {
      F[2 * e + i]! += f[i]!;
      for (let j = 0; j < 4; j++) K[2 * e + i]![2 * e + j]! += k[i]![j]!;
    }
    return { k, f };
  });
  const przyloz = (v: number, P: number, M: number) => {
    if (v < -1e-9 || v > L + 1e-9) return;
    F[2 * wezel(v)]! += P;
    F[2 * wezel(v) + 1]! += M;
  };
  for (const o of projekt.obciazenia) {
    if (o.rodzaj === 'sila') przyloz(o.x, o.P, 0);
    // Moment zgodny z zegarem obraca przekrój w dół po prawej, czyli zwiększa w'.
    if (o.rodzaj === 'moment') przyloz(o.x, 0, o.M);
    if (o.rodzaj === 'pojazd') for (const os of o.osie) przyloz(o.x + os.dx, os.P, 0);
  }

  const zadane = new Map<number, number>();
  for (const p of projekt.belka.podpory) {
    zadane.set(2 * wezel(p.x), p.osiadanie / 1000);
    if (p.wiezy.obrot === 'zablokowany') zadane.set(2 * wezel(p.x) + 1, 0);
  }
  const wolne = Array.from({ length: N }, (_, i) => i).filter((i) => !zadane.has(i));
  const A = wolne.map((i) => Float64Array.from(wolne, (j) => K[i]![j]!));
  const b = wolne.map((i) => F[i]! - suma([...zadane].map(([j, u]) => K[i]![j]! * u)));
  for (let i = 0; i < wolne.length; i++) {
    for (let r = i + 1; r < Math.min(i + 4, wolne.length); r++) {
      const m = A[r]![i]! / A[i]![i]!;
      for (let j = i; j < Math.min(i + 4, wolne.length); j++) A[r]![j]! -= m * A[i]![j]!;
      b[r]! -= m * b[i]!;
    }
  }
  const u = new Float64Array(N);
  for (const [i, v] of zadane) u[i] = v;
  for (let i = wolne.length - 1; i >= 0; i--) {
    let s = b[i]!;
    for (let j = i + 1; j < Math.min(i + 4, wolne.length); j++) s -= A[i]![j]! * u[wolne[j]!]!;
    u[wolne[i]!] = s / A[i]![i]!;
  }

  const konce = elementy.map(({ k, f }, e) => k.map((w, i) => suma(w.map((v, j) => v * u[2 * e + j]!)) - f[i]!));
  const stacja = (i: number, lewy: (r: number[]) => number, prawy: (r: number[]) => number) => {
    const n = x.indexOf(model.x[i]!);
    const druga = i > 0 && model.x[i] === model.x[i - 1];
    // Pierwsza stacja pary należy do elementu po lewej, druga do elementu po prawej.
    return n > 0 && !druga ? prawy(konce[n - 1]!) : lewy(konce[n]!);
  };
  return {
    stacje,
    V: stacje.map((i) => stacja(i, (r) => -r[0]!, (r) => r[2]!)),
    M: stacje.map((i) => stacja(i, (r) => r[1]!, (r) => -r[3]!)),
    w: stacje.map((i) => 1000 * u[2 * x.indexOf(model.x[i]!)]!),
    R: projekt.belka.podpory.map((p) => {
      const i = 2 * wezel(p.x);
      return F[i]! - suma(Array.from(K[i]!, (v, j) => v * u[j]!));
    }),
  };
}
