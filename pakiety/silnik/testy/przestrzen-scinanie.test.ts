/** Ścinanie w dwóch kierunkach, ze skręcaniem i z siłą podłużną. Rozprawa P. Marka, badania Hansapinyo, przykłady ECP (research/11 i 17). */
import { describe, expect, it } from 'vitest';
import { projektStartowy, type Projekt } from '../src/index.ts';
import { alfaCw, nosnoscBezStrzemion } from '../src/sgn/scinanie.ts';
import { krzyzulceUkosnie, regulaNaroza } from '../src/sgn/scinanie-bok.ts';
import { liniowe, policz, sila, swobodna, wspornik } from './pomoc.ts';
import { badania, max, modelZ, przyklad, zgodne } from './przestrzen-pomoc.ts';

const RAD = Math.PI / 180;

describe('reguła P. Marka dla siły ukośnej', () => {
  it.each([['SC-MARK-A', 1.0], ['SC-MARK-B', 0.7], ['SC-MARK-C', 0.8]])('%s: strzemiona i krzyżulce belki 300 × 400 pod 180 kN', (id) => {
    const { d, w } = przyklad(id);
    const [b, h, V, z] = [d('b'), d('h'), d('V'), d('z')];
    // α_V to położenie siły między pionem i przekątną.
    const tg = (d('alfa_V') * b) / h;
    const q = regulaNaroza(V / Math.hypot(1, tg), (V * tg) / Math.hypot(1, tg), b, h);
    expect(q.r).toBeCloseTo(d('alfa_V'), 9);
    zgodne(((q.pion * 1e3) / (z * 434.78 * w['cot']!)) * 10, w['Asw_cm2_m']!, 0.7);
    // Krzyżulce: b·z·0,75·f_cd/(cot + tan), a siła rośnie (1 + ⅔·√r) razy, f_cd = 0,85·30/1,5 = 17 MPa.
    const VRdmax = (b * z * 0.75 * 17) / (w['cot']! + 1 / w['cot']!) / 1e3 / q.krzyzulce;
    zgodne(VRdmax, w['V_Rdmax']!, 1);
  });

  it('pięć belek z badań: strzemiona niosą co najmniej tyle, ile mówi reguła, a tyle samo wyszło w niezależnym obliczeniu', () => {
    // Nośność strzemion belek nieobróconych tej samej serii: pionowych i poziomych ramion, kN.
    const serie: Record<string, [number, number]> = { 1: [97.5, 97.5], 2: [84.5, 21.8], 3: [122.6, 46.6] };
    for (const x of badania.scinanie_ukosne.belki) {
      const [pion, bok] = serie[x.id.at(-1)!]!;
      const q = regulaNaroza(Math.cos(x.kat * RAD), Math.sin(x.kat * RAD), x.b, x.h);
      const V = 1 / Math.max(q.pion / pion, q.bok / bok);
      zgodne(V, x.V_s_regula, 0.5, x.id);
      expect(V, x.id).toBeLessThan(x.V_s_badanie);
    }
  });

  it('przejście przez przekątną jest ciągłe, a przy małym kącie reguła schodzi do zwykłego ścinania', () => {
    const [b, h] = [300, 500];
    const u = (kat: number) => { const q = regulaNaroza(100 * Math.cos(kat * RAD), 100 * Math.sin(kat * RAD), b, h); return [q.pion / 240, q.bok / 130, (100 * q.krzyzulce) / krzyzulceUkosnie(q, 500, 420)]; };
    const przekatna = Math.atan(b / h) / RAD;
    u(przekatna - 1e-7).forEach((v, i) => zgodne(u(przekatna + 1e-7)[i]!, v, 0.01));
    expect(u(0)).toEqual([100 / 240, 0, 100 / 500]);
    zgodne(u(1e-7)[0]!, 100 / 240, 0.01);
    zgodne(u(90)[1]!, 100 / 130, 1e-6);
  });
});

describe('siła podłużna przy ścinaniu', () => {
  it('ECP 6.3: beton bez strzemion pod ściskaniem 5 MPa', () => {
    const { d, w } = przyklad('SP-ECP-6.3');
    const model = modelZ({ ksztalt: 'prostokat', b: 100, h: 200 }, (p) => { p.materialy.beton = 'C40/50'; p.parametry = { ...p.parametry, gammaC: 1.5 }; });
    const N = -d('sigma_cp') * 100 * 200 / 1e3;
    zgodne(nosnoscBezStrzemion(model, { b: 100, d: 175, Asl: 0, N: { min: N, max: N } }), w['V_Rdc_zarysowany']!, 0.1);
    // Rozciąganie działa w drugą stronę i nigdy nie daje nośności ujemnej.
    const bez = nosnoscBezStrzemion(model, { b: 100, d: 175, Asl: 0 });
    zgodne(nosnoscBezStrzemion(model, { b: 100, d: 175, Asl: 0, N: { min: 0, max: 40 } }), bez - 0.15 * 2 * 100 * 175 / 1e3, 0.1);
    expect(nosnoscBezStrzemion(model, { b: 100, d: 175, Asl: 0, N: { min: 0, max: 400 } })).toBe(0);
  });

  it('α_cw z (6.11.cN) dopiero powyżej 0,6·f_cd, a niższe ściskanie nie podnosi nośności krzyżulców', () => {
    const model = modelZ({ ksztalt: 'prostokat', b: 300, h: 500 });
    const fcdA = (30 / 1.4) * 150_000 / 1e3;
    const przy = (n: number) => alfaCw(model, { min: -n * fcdA, max: 0 });
    expect([przy(0.1), przy(0.5), przy(0.6)]).toEqual([1, 1, expect.closeTo(1, 9)]);
    expect(przy(0.8)).toBeCloseTo(0.5, 9);
    expect(przy(1.1)).toBe(0);
  });
});

describe('cała belka', () => {
  const podKatem = (kat: number, zmien: (p: Projekt) => void = () => {}) => {
    const p = projektStartowy();
    for (const o of p.obciazenia) if (o.rodzaj === 'sila' || o.rodzaj === 'liniowe') o.kat = kat;
    zmien(p);
    return policz(p);
  };

  it('strzemiona belki startowej w kierunkach z tabeli 4.2 w research/17', () => {
    const scinanie = (kat: number) => podKatem(kat, (p) => { p.ciezarWlasny = false; p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 6, srednica: 8, ramiona: 2, rozstaw: 150 }]; }).jedno('scinanie');
    const [prosto, ukosnie] = [scinanie(0), scinanie(20)];
    // Ta sama siła, ukośnie o 20°: tabela daje 240 i 154 kN, więc wytężenie rośnie około 1,5 raza.
    expect(ukosnie.wytezenie / prosto.wytezenie).toBeGreaterThan(1.3);
    expect(ukosnie.wytezenie / prosto.wytezenie).toBeLessThan(1.8);
    expect(ukosnie.opis).toMatch(/W pionie działa .* kN, a w bok .* kN/);
  });

  it('skręcanie dokłada się w ściance, w której płynie razem ze ścinaniem: razem jest gorzej niż osobno', () => {
    const wariant = (kat: number, mimosrod: number) => policz(wspornik(3, [{ ...liniowe('q', 'G', 25, 0, 3), kat, mimosrod } as never]));
    const [ukos, skret] = [wariant(25, 0), wariant(25, 120)];
    expect(ukos.jedno('scinanieISkrecanie').status).toBe('nieDotyczy');
    expect(skret.jedno('scinanieISkrecanie').wytezenie).toBeGreaterThan(skret.jedno('scinanie').wytezenie);
    expect(skret.jedno('scinanieISkrecanie').wytezenie).toBeGreaterThan(skret.jedno('skrecanie').wytezenie);
  });

  it('skrzynka: każda ścianka ma swoją siłę, V/2 ± T/(2·wysokość rury), i decyduje najbardziej obciążona', () => {
    const skrzynka = (p: Projekt) => { p.przekroj = { ksztalt: 'skrzynkowy', b: 600, h: 800, tw: 150, tg: 150, td: 150, wspornik: 0 }; };
    const w = (kat: number, mimosrod: number) => policz(swobodna(8, [{ ...sila('P', 'G', 4, 300), kat, mimosrod } as never], skrzynka));
    const u = [w(0, 0), w(30, 0), w(30, 400)].map((r) => Math.max(r.jedno('scinanie').wytezenie, r.jedno('scinanieISkrecanie').wytezenie));
    // Skrzynka nie ma reguły naroża: przy 30° składowa pionowa maleje i ścianki pionowe pracują lżej.
    expect(u[1]!).toBeLessThan(u[0]! * 1.05);
    expect(u[2]!).toBeGreaterThan(u[1]!);
  });

  it('reguła ma jedno pochylenie krzyżulców dla obu kierunków, a nośności w bok trafiają do wyników', () => {
    const { analiza, model } = podKatem(30);
    const bok = analiza.nosnosciBok!;
    expect(bok).not.toBeNull();
    const i = 5;
    expect(model.x[i]!).toBeLessThan(1);
    expect(bok.VRds[i]!).toBeGreaterThan(0);
    expect(bok.VRdmax[i]!).toBeGreaterThan(bok.VRds[i]!);
    expect(max(bok.MRd)).toBeGreaterThan(0);
    expect(podKatem(0).analiza.nosnosciBok ?? null).toBeNull();
  });
});
