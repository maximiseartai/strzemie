/**
 * Słupy z książek i skryptów. Liczby są przepisane ze źródeł, a różnice większe od zaokrągleń opisuje komentarz przy teście.
 *
 * [TCC] Worked Examples to Eurocode 2, The Concrete Centre, CCIP-041, rozdział 5:
 *       https://www.concretecentre.com/TCC/media/TCCMediaLibrary/Events/Online%20course/CCIP_Worked_Examples_EC2.pdf
 * [JRC] Eurocode 2: Design of concrete buildings, worked examples, JRC 2014, rozdział 3.2.2.4: https://eurocodes.jrc.ec.europa.eu/sites/default/files/2022-06/report_wse_EC2_buildings.pdf
 * [HALA] Projekt stropu hali, Politechnika Wrocławska: http://minch.pl/projekt/Hala%20zelbetowa.pdf
 */
import { describe, expect, it } from 'vitest';
import { betonKlasy, geometriaSlupa, materialySlupa, nosnoscPrzySile, policzSlup, stalGatunku, wymiarujSlup, type SmukloscSlupa } from '../src/index.ts';
import { boki, slup, UK, zbrojenie, zestaw } from './slup-pomoc.ts';

const kwadrat = (a: number) => ({ ksztalt: 'prostokat', b: a, h: a }) as const;
const UPROSZCZENIA = { imperfekcja: 'uproszczona', przyblizoneAB: true } as const;
/** Zgodność co do części wartości ze źródła. */
const blisko = (wynik: number, zrodlo: number, czesc: number) => expect(Math.abs(wynik - zrodlo) / Math.abs(zrodlo), `${wynik} wobec ${zrodlo}`).toBeLessThan(czesc);

/**
 * Smukłość graniczna przy r_m źródła. Źródła dzielą same momenty z obciążeń, a pierwszy rząd zawiera też imperfekcję (5.8.1), więc granica silnika
 * jest niższa. Reszta wzoru (5.13N) ma się zgadzać.
 */
const przyRm = ({ granica, C, rm }: SmukloscSlupa, zrodla: number) => {
  expect(rm!).toBeGreaterThan(zrodla);
  return (granica / C) * (1.7 - zrodla);
};

describe('[TCC] 5.1, słup skrajny 300 × 300, zadanie 13 z research/22c', () => {
  const dane = slup({
    przekroj: kwadrat(300), prety: zbrojenie(boki(2, 25), 28.5), l: 3.75, l0: 3.187, zestawy: [zestaw(1620, [38.5, -38.5])], opcje: UPROSZCZENIA, reszta: { parametry: UK },
  });
  const w = policzSlup(dane).zestawy[0]!;

  it('smukłość i granica', () => {
    blisko(w.kierunki.pion.smuklosc.lambda, 36.8, 0.001);
    blisko(przyRm(w.kierunki.pion.smuklosc, -1), 40.4, 0.001);
    // Z imperfekcją granica to 32,9, więc słup jest smukły. W źródle jest krępy. Decyduje i tak koniec słupa, więc moment jest ten sam.
    expect(w.kierunki.pion.smuklosc.smukly).toBe(true);
    expect(w.kierunki.pion.zImperfekcja[0].decyduje).toBe('koniec');
  });
  it('moment obliczeniowy razem z imperfekcją', () => {
    blisko(w.kierunki.pion.MEd, 51.4, 0.001);
    expect(w.kierunki.pion.zImperfekcja[0]).toMatchObject({ Mmin: expect.closeTo(32.4, 3) });
  });
  it('potrzebne zbrojenie, w źródle 1296 mm² z nomogramu', () => {
    const z = wymiarujSlup(dane, 'trwala', 'pion', 1620, 51.4, 'symetryczne')!;
    blisko(z.As1 + z.As2, 1296, 0.05);
  });
  it('1296 mm² przenosi od 47,2 do 51,7 kNm, zależnie od modelu betonu', () => {
    // Średnica dobrana tak, żeby cztery pręty miały dokładnie to pole.
    const fi = Math.sqrt(1296 / Math.PI);
    const cienszy = slup({ przekroj: kwadrat(300), zestawy: [], prety: zbrojenie(boki(2, fi), 49 - 8 - fi / 2), reszta: { parametry: UK } });
    const [g, m] = [geometriaSlupa(cienszy), materialySlupa(cienszy, 'trwala')];
    // structuralcodes 0.8.0 dla tego samego przekroju: 47,19 bez betonu w miejscu prętów, a 49,49 z nim. Silnik go wycina, tak jak w belce.
    blisko(nosnoscPrzySile(g, m, 1620, 1, 0).MRd, 47.19, 0.001);
    blisko(nosnoscPrzySile(g, m, 1620 - (m.fcd * g.As) / 1e3, 1, 0).MRd, 49.49, 0.001);
    // 51,7 kNm z research/22c to prostokątny wykres naprężeń i beton brutto, tak jak we wzorach z zajęć.
    const z = wymiarujSlup(cienszy, 'trwala', 'pion', 1620, 51.7, 'symetryczne')!;
    blisko(z.As1 + z.As2, 1296, 0.04);
  });
  it('nośność 4φ25 z nomogramu i wzór (5.39)', () => {
    blisko(w.kierunki.pion.MRd, 76.1, 0.025);
    blisko(w.ukosne.NRd, 2383.9, 0.001);
    blisko(w.ukosne.a, 1.48, 0.003);
  });
  it('strzemiona: 8 mm i co 180 mm przy końcach', () => {
    const { sprawdzenia } = policzSlup(dane);
    expect(sprawdzenia.find((s) => s.id === 'rozstawPrzyKoncachSlupa')!.granica).toBeCloseTo(180);
    expect(sprawdzenia.find((s) => s.id === 'srednicaStrzemionSlupa')!.granica).toBeCloseTo(6.25);
  });
});

describe('[TCC] 5.2, słup skrajny z większym momentem', () => {
  const dane = slup({
    przekroj: kwadrat(300), prety: zbrojenie(boki(2, 25), 34.5), l: 3.45, l0: [3.158, 2.7], zestawy: [zestaw(1129.6, [89.6, 0])], opcje: UPROSZCZENIA, reszta: { parametry: UK },
  });
  it('smukłość i moment', () => {
    const { pion } = policzSlup(dane).zestawy[0]!.kierunki;
    blisko(pion.smuklosc.lambda, 36.5, 0.002);
    blisko(pion.MEd, 98.5, 0.001);
  });
  it('zbrojenie symetryczne szukaniem strefy ściskanej: x = 212 mm, 1628 mm²', () => {
    const z = wymiarujSlup(dane, 'trwala', 'pion', 1129.6, 98.5, 'symetryczne')!;
    expect(z.mimosrod).toBe('maly');
    blisko(z.xEff / 0.8, 212, 0.002);
    blisko(z.As1 + z.As2, 1628, 0.002);
  });
});

describe('[TCC] 5.3, słup wewnętrzny 500 × 500 z dużą siłą', () => {
  it('smukłość graniczna z momentami o przeciwnych znakach', () => {
    const w = policzSlup(slup({
      przekroj: kwadrat(500), prety: zbrojenie(boki(4, 32, 2), 35), beton: 'C50/60', l: 4.2, l0: 3.478, zestawy: [zestaw(8933, [109.3, -84.9])], opcje: UPROSZCZENIA, reszta: { parametry: UK },
    })).zestawy[0]!.kierunki.pion;
    blisko(w.smuklosc.lambda, 24.1, 0.002);
    blisko(w.smuklosc.n, 1.26, 0.002);
    // Źródło zaokrągla C do 2,48, a dokładnie jest 2,477.
    blisko(przyRm(w.smuklosc, -84.9 / 109.3), 34.0, 0.003);
    expect(w.MEd).toBeCloseTo(109.3 + 8933 * 3.478 / 400, 1);
  });
});

describe('[TCC] 5.4, smukły słup 350 × 350', () => {
  // d = 291 mm w źródle to odległość skrajnych prętów. Norma każe przy prętach na bokach wziąć (5.35), więc sam rachunek K_r, K_φ porównujemy osobno.
  const dane = slup({
    przekroj: kwadrat(350), prety: zbrojenie(boki(3, 32, 1), 35), l: 4, l0: [2.965, 2.62], zestawy: [zestaw(1824.1, [146.1, 0], [114.5, 0])], opcje: { ...UPROSZCZENIA, pelzanie: 2.4, udzialDlugotrwaly: 108.1 / 159.5 }, reszta: { parametry: UK },
  });
  const w = policzSlup(dane).zestawy[0]!;
  it('smukły w jednym kierunku, krępy w drugim', () => {
    blisko(w.kierunki.pion.smuklosc.lambda, 29.3, 0.003);
    blisko(przyRm(w.kierunki.pion.smuklosc, 0), 27.9, 0.006);
    expect([w.kierunki.pion.smuklosc.smukly, w.kierunki.bok.smuklosc.smukly]).toEqual([true, false]);
  });
  it('K_φ i moment na końcu, który decyduje', () => {
    blisko(w.kierunki.pion.krzywizna.Kfi, 1.5, 0.005);
    blisko(w.kierunki.pion.MEd, 159.5, 0.002);
    expect(w.kierunki.pion.zImperfekcja[0].decyduje).toBe('koniec');
    // Źródło bierze na przegubie M₀₁ = 0, a norma każe doliczyć tam imperfekcję, 13,5 kNm.
    blisko(w.kierunki.pion.zImperfekcja[0].M0e - 0.4 * w.kierunki.pion.zImperfekcja[0].M01, 95.7, 0.005);
  });
  it('drugi rząd: K_r i e₂ dla zbrojenia i wysokości użytecznej ze źródła', () => {
    // 4φ32 i 4φ25, ω = 1,08.
    const inne = policzSlup({ ...dane, zbrojenie: zbrojenie({ uklad: 'boki', dol: { liczba: 3, srednica: 32 }, gora: { liczba: 3, srednica: 32 }, przod: { liczba: 1, srednica: 7 }, tyl: { liczba: 1, srednica: 7 } }, 35) }).zestawy[0]!.kierunki.pion;
    const { krzywizna: k, smuklosc: s } = inne;
    expect(k.Kr).toBeCloseTo((1 + s.omega - s.n) / (0.6 + s.omega), 10);
    // Prawie całe zbrojenie leży w dwóch rzędach, więc (5.35) daje prawie d = 291 mm.
    blisko(k.d, 291, 0.004);
    const zrodlo = (0.71 * 1.5 * 434.8) / (200_000 * 0.45 * 291) * 2965 ** 2 / 10;
    blisko((k.e2 / k.Kr) * 0.71, zrodlo, 0.01);
  });
  it('zginanie ukośne: 8φ32 wystarcza', () => {
    blisko(w.ukosne.NRd, 350 * 350 * 17 / 1e3 + 8 * 804.25 * 434.8 / 1e3, 0.001);
    // Źródło dostaje 0,98 z nośności odczytanej z nomogramu, 240,5 kNm. Dokładna jest o 13% większa, bo nomogram ma pręty bliżej środka.
    expect(w.kierunki.pion.MRd).toBeGreaterThan(240.5);
    expect(w.ukosne.suma).toBeLessThan(0.98);
    expect(w.ukosne.wytezenie).toBeLessThan(1);
    expect(w.ukosne.mimosrody).toBeGreaterThan(0.2);
  });
});

describe('[JRC] słup B2, 500 × 500', () => {
  it('drugi rząd z nominalnej krzywizny', () => {
    const w = policzSlup(slup({
      przekroj: kwadrat(500), prety: zbrojenie(boki(5, 20, 3), 28), l: 4, l0: 3.1, zestawy: [zestaw(4384, [42, 42])], opcje: { przyblizoneAB: true, pelzanie: 1, udzialDlugotrwaly: 0.4 }, reszta: { parametry: { ...UK, alfaCC: 1 } },
    })).zestawy[0]!.kierunki.pion;
    // Smukłość w źródle liczy się z 3,46/h, stąd 21,5, a nie podane 22,5: 3,46 · 3,1 / 0,5 = 21,5. Pomyłka źródła.
    blisko(w.smuklosc.lambda, (3.46 * 3.1) / 0.5, 0.002);
    blisko(w.smuklosc.n, 0.88, 0.005);
    // Moment z obciążeń (42 kNm) jest mniejszy niż od imperfekcji, więc C = 0,7 jak w źródle.
    blisko(w.smuklosc.granica, 11.5, 0.002);
    expect(w.smuklosc.smukly).toBe(true);
    blisko(w.krzywizna.Kfi, 1.14, 0.005);
    expect(w.mimosrody.thetaI).toBeCloseTo(1 / 200, 10);
  });
  it('K_r dla ρ = 3%', () => {
    const omega = (0.03 * 435) / 20;
    expect((1 + omega - 0.88) / (1 + omega - 0.4)).toBeCloseTo(0.62, 2);
  });
});

describe('[HALA] słup 450 × 450, zadanie 14 z research/22c', () => {
  const zrodlo = { gammaC: 1.4, fcd: 17.9 };
  const licz = (fyk: number, otulina: number) => {
    const dane = slup({
      przekroj: kwadrat(450), prety: zbrojenie(boki(2, 32), otulina), beton: 'C25/30', l: 4.15, l0: 2.449, zestawy: [zestaw(4463.08, [12.6, -1.86])],
      reszta: { stal: { ...stalGatunku('B500B'), fyk }, parametry: { ...UK, gammaC: zrodlo.gammaC, alfaCC: 1 } }, opcje: { imperfekcja: 'uproszczona' },
    });
    return { dane, w: policzSlup(dane).zestawy[0]!.kierunki.pion };
  };
  it('nośność 77 do 87 kNm przy potrzebie 89: słup jest o włos za słaby', () => {
    const { dane, w } = licz(420 * 1.15, 21.5);
    // structuralcodes 0.8.0 dla tego samego przekroju: 77,13 kNm bez betonu w miejscu prętów i 86,88 z nim.
    blisko(w.MRd, 77.13, 0.001);
    const [g, m] = [geometriaSlupa(dane), materialySlupa(dane, 'trwala')];
    blisko(nosnoscPrzySile(g, m, 4463.08 - (m.fcd * g.As) / 1e3, 1, 0).MRd, 86.88, 0.01);
    blisko(licz(500, 21.5).w.MRd, 85.42, 0.001);
    blisko(w.zImperfekcja[0].Mmin, 4463.08 * 0.02, 0.001);
  });
  it('λ = 18,84, a granica zależy od tego, skąd jest moment', () => {
    const { w } = licz(420 * 1.15, 21.5);
    blisko(w.smuklosc.lambda, 18.84, 0.002);
    // Źródło bierze C = 1,85 z samych obciążeń i słup wychodzi krępy. Moment z obciążeń (12,6 kNm) jest jednak mniejszy niż od imperfekcji (27 kNm),
    // a wtedy uwaga do 5.8.3.1(1) każe wziąć C = 0,7.
    expect(w.smuklosc.rm).toBeNull();
    expect(w.smuklosc.C).toBeCloseTo(0.7);
    expect(w.smuklosc.granica / 0.7 * 1.85).toBeGreaterThan(18.84);
  });
  it('f_cd = 17,9 MPa', () => expect(materialySlupa({ beton: betonKlasy('C25/30'), stal: stalGatunku('B500B'), parametry: { ...UK, gammaC: 1.4, alfaCC: 1 } }, 'trwala').fcd).toBeCloseTo(zrodlo.fcd, 1));
});
