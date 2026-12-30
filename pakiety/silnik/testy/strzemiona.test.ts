/** Miejsca strzemion: rozkład, wykaz, rysunek i warunki muszą mówić o tych samych strzemionach. */
import { describe, expect, it } from 'vitest';
import { miejscaStrzemion, nowyProjekt, rysunekDxf, sladObliczen, analizuj, wykazStali, zbudujModel, type Model, type Projekt } from '../src/index.ts';
import { przerwyStrzemion, rozstawZNormy } from '../src/strzemiona.ts';
import { liniowe, losowe, policz, sila, swobodna, zBledow } from './pomoc.ts';

const rozstawy = (m: Model, od: number, dokad: number) => m.sekcje.filter((s) => s.doX > od && s.odX < dokad && s.strzemiona).map((s) => s.strzemiona!.rozstaw);
const granicaTutaj = (m: Model, od: number, dokad: number) => Math.min(...m.sekcje.filter((s) => s.doX > od && s.odX < dokad).map((s) => rozstawZNormy(m, s)));

/** Belka z losowymi strefami i drugą warstwą prętów, która zaczyna się czasem dokładnie na ich granicy. */
function losoweStrefy(r: ReturnType<typeof losowe>): Projekt {
  const L = Math.round(r.miedzy(2, 12) * 100) / 100;
  const granice = [...new Set([0, ...Array.from({ length: r.z([1, 2, 3]) }, () => Math.round(r.los() * L * 100) / 100), L])].sort((a, b) => a - b);
  return swobodna(L, [liniowe('g', 'G', 10, 0, L)], (p) => {
    p.zbrojenie.strzemiona = granice.slice(1).map((doX, i) => ({ id: `s${i}`, odX: granice[i]!, doX, srednica: r.z([6, 8, 10]), ramiona: 2, rozstaw: r.z([75, 100, 150, 200, 250, 300, 340]) }));
    p.zbrojenie.prety.push({ id: 'd2', polozenie: 'dol', warstwa: 2, liczba: 4, srednica: 25, odX: r.z(granice.slice(0, -1)), doX: L });
  });
}

describe('rozkład strzemion', () => {
  it('na granicy stref 250 i 300 mm przerwa ma 275 mm, a nie 405', () => {
    const p = zBledow('przerwa-strzemion');
    const { model, jedno } = policz(p);
    const przerwy = przerwyStrzemion(model).map((q) => q.odleglosc);
    // Strefa 1,49 m co 250 mm to sześć strzemion co 248,3 mm, a 3,02 m co 300 mm to jedenaście co 274,5 mm.
    expect(miejscaStrzemion(model).map((s) => [s.x.length, Math.round(s.rozstaw * 10) / 10])).toEqual([[6, 248.3], [11, 274.5], [6, 248.3]]);
    expect(Math.max(...przerwy)).toBeLessThan(275);
    expect(jedno('rozstawStrzemion')).toMatchObject({ wartosc: 300, granica: expect.closeTo(342.75, 6), status: 'spelnione' });
    const w = analizuj(p);
    if (!w.ok) throw new Error('statyka');
    expect(sladObliczen(w, 'rozstawStrzemion').at(-1)!.opis).toContain('Najdłuższa przerwa na belce ma 275 mm');
  });

  it('gdy długość strefy dzieli się równo, strzemiona stoją dokładnie co wpisany rozstaw', () => {
    const [a, b] = miejscaStrzemion(zbudujModel(nowyProjekt()));
    expect([a!.x.length, a!.x[0], a!.rozstaw]).toEqual([10, expect.closeTo(0.075, 9), expect.closeTo(150, 9)]);
    expect([b!.x.length, b!.rozstaw]).toEqual([10, expect.closeTo(300, 9)]);
  });

  it('500 losowych belek: żadna przerwa nie przekracza większego z rozstawów ani normy, a strzemion jest co najmniej tyle, ile liczy nośność', () => {
    const r = losowe(77);
    let zgodnych = 0;
    for (let k = 0; k < 500; k++) {
      const p = losoweStrefy(r);
      const model = zbudujModel(p);
      const zgodna = model.sekcje.every((s) => s.strzemiona!.rozstaw <= rozstawZNormy(model, s));
      zgodnych += Number(zgodna);
      for (const { od, do: dokad, odleglosc } of przerwyStrzemion(model)) {
        expect(odleglosc, `belka ${k}, x = ${od}`).toBeLessThanOrEqual(Math.max(...rozstawy(model, od, dokad)) + 1e-6);
        if (zgodna) expect(odleglosc, `belka ${k}, x = ${od}`).toBeLessThanOrEqual(granicaTutaj(model, od, dokad) + 1e-6);
      }
      for (const s of miejscaStrzemion(model)) {
        const strefa = p.zbrojenie.strzemiona[s.indeksStrefy]!;
        // V_Rd,s liczy się z A_sw/s, więc na strzemię nie może przypadać dłuższy odcinek niż wpisany rozstaw.
        expect(((strefa.doX - strefa.odX) * 1000) / s.x.length, `belka ${k}`).toBeLessThanOrEqual(strefa.rozstaw + 1e-3);
      }
    }
    expect(zgodnych).toBeGreaterThan(50);
  });

  it('warunek widzi także przerwę, a nie tylko wpisane rozstawy', () => {
    const r = losowe(5);
    for (let k = 0; k < 60; k++) {
      const { model, jedno } = policz(losoweStrefy(r));
      const s = jedno('rozstawStrzemion');
      const najgorsza = Math.max(...przerwyStrzemion(model).map((q) => q.odleglosc / granicaTutaj(model, q.od, q.do)));
      expect(s.wytezenie, `belka ${k}`).toBeGreaterThanOrEqual(najgorsza - 1e-6);
    }
  });

  it('wykaz i rysunek mają te same miejsca, a podpis podaje prawdziwy rozstaw', () => {
    const p = zBledow('przerwa-strzemion');
    const w = wykazStali(p);
    expect(w.strzemiona.map((s) => s.x)).toEqual(miejscaStrzemion(zbudujModel(p)).map((s) => s.x));
    const dxf = rysunekDxf(p);
    expect(dxf).toContain('11%%c8 co 274');
    expect(dxf).not.toContain('co 300');
  });
});

describe('strzemiona za gęsto, 8.2(2)', () => {
  it('co 10 mm z fi 8 zostaje 2 mm na beton', () => {
    expect(policz(zBledow('strzemiona-co-10-mm')).jedno('rozstawStrzemion')).toMatchObject({ warunek: 'min', punkt: '8.2(2)', wartosc: expect.closeTo(2, 6), granica: 21, status: 'przekroczone' });
  });

  it('granica to większa z liczb: średnica, kruszywo + 5 i 20 mm', () => {
    const r = losowe(8);
    let gestych = 0;
    for (let k = 0; k < 120; k++) {
      const [srednica, rozstaw, kruszywo] = [r.z([6, 8, 10, 12, 16]), r.z([20, 24, 25, 30, 32, 40, 48, 50, 60]), r.z([8, 16, 32])];
      const s = policz(swobodna(6, [liniowe('g', 'G', 10, 0, 6)], (p) => { p.materialy.kruszywo = kruszywo; p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 6, srednica, ramiona: 2, rozstaw }]; })).jedno('rozstawStrzemion');
      const gesto = rozstaw - srednica < Math.max(srednica, kruszywo + 5, 20) - 1e-6;
      gestych += Number(gesto);
      expect(s.status === 'przekroczone', `fi ${srednica} co ${rozstaw}, kruszywo ${kruszywo}`).toBe(gesto);
    }
    expect(gestych).toBeGreaterThan(20);
  });
});

it('między siłą a podporą liczą się strzemiona, które tam stoją, (6.19)', () => {
  const belka = (rozstaw: number) => swobodna(6, [sila('P', 'G', 0.75, 260)], (p) => {
    p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 6, srednica: 10, ramiona: 2, rozstaw }];
    p.zbrojenie.prety[0]!.srednica = 25;
    for (const q of p.belka.podpory) q.zakotwienie = 800;
    // Przy cot θ = 2 wariant bez β jest zawsze korzystniejszy, więc (6.19) nie wchodzi do gry.
    p.parametry.cotTheta = 1;
  });
  const krok = (rozstaw: number) => {
    const w = analizuj(belka(rozstaw));
    if (!w.ok) throw new Error('statyka');
    return sladObliczen(w, 'scinanie').find((q) => q.symbol === 'V_{Rd,s,av}');
  };
  // a_v = 625 mm od lica w x = 0,125, środkowe trzy czwarte to x od 0,203 do 0,672. Co 250 mm stoją tam dwa strzemiona: w 0,375 i 0,625.
  const f = (500 / 1.15) * 157.08e-3;
  expect(krok(250)!.wynik).toBeCloseTo(Math.min(2, (0.75 * 625) / 250) * f, 1);
  // Co 300 mm: w 0,45 stoi jedno, a z A_sw/s wychodziłoby 1,56.
  expect(krok(300)!.wynik).toBeCloseTo(f, 1);
  expect(krok(300)!.opis).toContain('Liczymy te, które tam stoją: 1.');
});
