/**
 * Przykłady z podręczników, same dane i wyniki. Różnica do 1%, a większą tłumaczy komentarz przy liczbie.
 *
 * [T] M. Knauff, A. Golubińska, P. Knyziak, Tablice i wzory do projektowania konstrukcji żelbetowych, rozdziały 10, 14 i 18.
 * [K] M. Knauff, podręcznik obliczania konstrukcji żelbetowych według Eurokodu 2, z numerem strony starszego wydania.
 */
import { describe, expect, it } from 'vitest';
import { analizuj, wymiarujZginanie, zbudujModel, type Obciazenie, type Przekroj, type Projekt } from '../src/index.ts';
import { silaPrzyPodporach } from '../src/sgn/przypodporze.ts';
import { nosnoscBezStrzemion, nosnoscScinania, polaczeniePolki, stykiPolek } from '../src/sgn/scinanie.ts';
import { dlugoscZakotwienia } from '../src/sgn/zakotwienie.ts';
import { nosnoscZginania } from '../src/sgn/zginanie.ts';
import { pelzanie } from '../src/sgu/reologia.ts';
import { belkaNaPodporach, liniowe, policz, sila } from './pomoc.ts';

const zgodne = (jest: number, ma: number, procent = 1) => expect(Math.abs(jest / ma - 1) * 100, `${jest} zamiast ${ma}`).toBeLessThan(procent);

/** Belka 20 m z dokładnie podanym d: otulina wychodzi z niego i ze średnicy. Obciążenia bez współczynników. */
function belka(przekroj: Przekroj & { h: number }, d: number, fck: number, prety: { liczba: number; srednica: number }, zmien: (p: Projekt) => void = () => {}): Projekt {
  return belkaNaPodporach([0, 20], 20, [], (p) => {
    p.przekroj = przekroj;
    p.materialy.betonZBadan = { charakterystyczna: fck };
    p.zbrojenie.otulina = przekroj.h - d - 8 - prety.srednica / 2;
    p.zbrojenie.prety = [{ id: 'd', polozenie: 'dol', warstwa: 1, odX: 0, doX: 20, ...prety }];
    Object.assign(p.parametry, { gammaGsup: 1, gammaGinf: 1, ksi: 1 });
    for (const q of p.belka.podpory) q.szerokosc = 0;
    zmien(p);
  });
}
/** Średnica, przy której tyle prętów ma dokładnie to pole. */
const oPolu = (liczba: number, As: number) => ({ liczba, srednica: Math.sqrt((4 * As) / (liczba * Math.PI)) });
const wymiarowanie = (p: Projekt, MEd: number) => {
  const w = policz({ ...p, obciazenia: [sila('P', 'G', 10, MEd / 5)] });
  return wymiarujZginanie(w.model, w.analiza, 'dol')!;
};
const P = { ksztalt: 'prostokat', b: 300, h: 600 } as const;
const T = { ksztalt: 'teowy', bw: 400, h: 750, bf: 800, hf: 150, polka: 'gora' } as const;

describe('[T] zginanie', () => {
  it('prostokąt 300 × 600, d = 550, C25/30, 18,84 cm²: x = 189,0 mm, M_Rd = 386,3 kNm', () => {
    const m = zbudujModel(belka(P, 550, 25, oPolu(6, 1884)));
    const n = nosnoscZginania(m, m.sekcje[0]!, 'dol');
    zgodne(n.x, 189);
    zgodne(n.MRd, 386.3);
  });
  it('ten sam przekrój, M_Ed = 386 kNm: μ = 0,2382, A_s = 18,76 cm²', () => {
    const w = wymiarowanie(belka(P, 550, 25, { liczba: 4, srednica: 25 }), 386);
    zgodne(w.muEff, 0.2382);
    zgodne(w.As1, 1876);
  });
  it('C80/95, M_Ed = 387 kNm: A_s = 16,96 cm² z prostokąta i nośność 387 kNm z wykresu parabolicznego', () => {
    zgodne(wymiarowanie(belka(P, 550, 80, { liczba: 4, srednica: 25 }), 387).As1, 1696);
    const m = zbudujModel(belka(P, 550, 80, oPolu(6, 1696)));
    zgodne(nosnoscZginania(m, m.sekcje[0]!, 'dol').MRd, 387);
  });
  it('M_Ed = 700 kNm, zbrojenie podwójne, a₂ = 50 mm: A_s2 = 4,53 i A_s1 = 38,33 cm²', () => {
    // Źródło liczy beton z paraboli, a wymiarowanie z prostokąta, stąd 1% w prętach rozciąganych.
    const w = wymiarowanie(belka(P, 550, 25, { liczba: 3, srednica: 50 }, (p) => p.zbrojenie.prety.push({ id: 'g', polozenie: 'gora', warstwa: 1, liczba: 2, srednica: 50, odX: 0, doX: 20 })), 700);
    zgodne(w.As2, 453);
    zgodne(w.As1, 3833, 1.1);
  });
  it('teowy 800 × 150 na 400, d = 700, f_cd = 20 MPa, M_Ed = 1700 kNm: A_s = 63,92 cm²', () => {
    zgodne(wymiarowanie(belka(T, 700, 28, { liczba: 4, srednica: 46 }), 1700).As1, 6392);
    const m = zbudujModel(belka(T, 700, 28, oPolu(6, 6392)));
    zgodne(nosnoscZginania(m, m.sekcje[0]!, 'dol').MRd, 1700);
  });
});

describe('[T] ścinanie', () => {
  const teowa = (rozstaw: number, srednica: number) => {
    const m = zbudujModel(belka({ ksztalt: 'teowy', bw: 300, h: 500, bf: 900, hf: 120, polka: 'gora' }, 450, 25, oPolu(4, 945), (p) => { p.zbrojenie.strzemiona[0]!.rozstaw = rozstaw * ((Math.PI * srednica ** 2) / 2 / (srednica === 8 ? 100 : 200)); p.zbrojenie.strzemiona[0]!.srednica = srednica; p.zbrojenie.otulina = 50 - srednica - Math.sqrt(945 / Math.PI) / 2; }));
    return { m, s: m.sekcje[0]! };
  };
  it('beton bez strzemion: 60,59 i 83,09 kN w belce 400 × 450, 84,15 kN na metr płyty', () => {
    const m = zbudujModel(belka({ ksztalt: 'prostokat', b: 400, h: 500 }, 450, 20, oPolu(6, 900)));
    zgodne(nosnoscBezStrzemion(m, { b: 400, d: 450, Asl: 0 }), 60.59);
    zgodne(nosnoscBezStrzemion(m, { b: 400, d: 450, Asl: 900 }), 83.09);
    const plyta = zbudujModel(belka({ ksztalt: 'prostokat', b: 1000, h: 200 }, 170, 25, oPolu(6, 500)));
    zgodne(nosnoscBezStrzemion(plyta, { b: 1000, d: 170, Asl: 0 }), 84.15);
  });
  it('strzemiona 1,0 cm² co 209,7 mm przenoszą 168 kN przy ctg θ = 2', () => {
    const { m, s } = teowa(209.7, 8);
    const v = nosnoscScinania(m, s, { VEd: 168, MEd: 0, TEd: 0 });
    zgodne(v.VRd, 168);
    zgodne(v.cotTheta, 2);
  });
  it('strzemiona 2,0 cm² co 91,7 mm przenoszą 550 kN przy ctg θ = 1,432, siła w prętach rośnie o 393,8 kN', () => {
    const { m, s } = teowa(91.7, 12);
    const v = nosnoscScinania(m, s, { VEd: 550, MEd: 0, TEd: 0 });
    zgodne(v.VRd, 550);
    zgodne(v.cotTheta, 1.432);
    zgodne((550 * v.al) / 405, 393.8);
  });
});

describe('[T] belka ciągła i beton', () => {
  it('płyta 3 × 5 m, g = 6, q = 2,2: 22,13, -27,0 w osi, -25,54 po ścięciu nad podporą, 10,50 kNm', () => {
    const momenty = (szerokosc: number) => {
      const w = analizuj(belkaNaPodporach([0, 5, 10, 15], 15, [liniowe('g', 'G', 6, 0, 15), liniowe('q', 'A', 2.2, 0, 15)], (p) => { p.przekroj = { ksztalt: 'prostokat', b: 1000, h: 200 }; for (const q of p.belka.podpory) q.szerokosc = szerokosc; }));
      if (!w.ok) throw new Error('nie policzono');
      const { sgn, x } = w.analiza;
      return { skrajne: Math.max(...sgn.Mmax), podpora: Math.min(...sgn.Mmin), srodkowe: Math.max(...sgn.Mmax.filter((_, i) => x[i]! > 5 && x[i]! < 10)) };
    };
    const w = momenty(200);
    zgodne(w.skrajne, 22.13);
    zgodne(w.srodkowe, 10.5);
    zgodne(w.podpora, -25.54);
    zgodne(momenty(0).podpora, -27);
  });
  it('belka 2 × 6 m, g = 24, q = 27 (już obliczeniowe): 152,8 i -229,5 kNm, 124,9 i 191,2 kN', () => {
    const { analiza: { sgn } } = policz(belkaNaPodporach([0, 6, 12], 12, [liniowe('g', 'G', 24, 0, 12), liniowe('q', 'A', 27, 0, 12)], (p) => {
      Object.assign(p.parametry, { gammaGsup: 1, gammaGinf: 1, gammaQ: 1, ksi: 1, kombinacja: '6.10' });
      for (const q of p.belka.podpory) q.szerokosc = 0;
    }));
    zgodne(Math.max(...sgn.Mmax), 152.8);
    zgodne(Math.min(...sgn.Mmin), -229.5);
    zgodne(sgn.Vmax[0]!, 124.9);
    zgodne(Math.max(...sgn.Vmax), 191.2);
  });
  it('pełzanie końcowe, f_cm = 38 MPa, h₀ = 300 mm, 50%, obciążenie po 28 dniach: 2,23', () => zgodne(pelzanie({ fcm: 38, t0: 28, RH: 50, h0: 300 }).phi, 2.23));
});

describe('[K] zginanie, s. 214-219, f_yd = 420 MPa', () => {
  const Q = { ksztalt: 'prostokat', b: 300, h: 500 } as const;
  const stal = (p: Projekt) => { p.parametry.gammaS = 500 / 420; };
  const nosnosc = (As: number, zmien: (p: Projekt) => void = () => {}) => {
    const m = zbudujModel(belka(Q, 450, 25, oPolu(4, As), (p) => { stal(p); zmien(p); }));
    return nosnoscZginania(m, m.sekcje[0]!, 'dol');
  };
  /** Prętów jest tu dowolna liczba, bo wymiarowanie bierze z nich tylko wysokość użyteczną. */
  const zM = (fck: number, M: number, zmien: (p: Projekt) => void = () => {}) => wymiarowanie(belka(Q, 450, fck, { liczba: 2, srednica: 32 }, (p) => { stal(p); zmien(p); }), M);

  it('A_s = 13,55 cm²: x = 131,3 mm, M_Rd = 225 kNm', () => {
    const n = nosnosc(1355);
    zgodne(n.x, 131.3);
    zgodne(n.MRd, 225);
  });
  it('A_s = 35 cm²: 406,3 kNm przy x zatrzymanym na granicy, a z równowagi do 3,5% więcej', () => {
    const { MRd } = nosnosc(3500);
    expect(MRd).toBeGreaterThan(406.3);
    zgodne(MRd, 406.3, 3.5);
  });
  it('tyle samo prętów góra i dołem, trzymanych strzemionami: 233,7 kNm', () => {
    const { MRd } = nosnosc(1355, (p) => {
      const { liczba, srednica } = oPolu(4, 1355);
      p.zbrojenie.prety.push({ id: 'g', polozenie: 'gora', warstwa: 1, liczba, srednica, odX: 0, doX: 20 });
    });
    zgodne(MRd, 233.7);
  });
  it('M_Ed = 225 kNm: μ = 0,2074, A_s = 13,55 cm²', () => {
    const w = zM(25, 225);
    zgodne(w.muEff, 0.2074);
    zgodne(w.As1, 1355);
  });
  it.each([[225, 1241], [450, 2599]])('C80/95, M_Ed = %i kNm: A_s = %i mm²', (M, As) => zgodne(zM(80, M).As1, As));
  it('M_Ed = 450 kNm, zbrojenie podwójne: 2,61 i 31,65 cm²', () => {
    const w = zM(25, 450, (p) => p.zbrojenie.prety.push({ id: 'g', polozenie: 'gora', warstwa: 1, liczba: 2, srednica: 32, odX: 0, doX: 20 }));
    // Źródło liczy beton z paraboli, a wymiarowanie z prostokąta.
    zgodne(w.As2, 261, 1.8);
    zgodne(w.As1, 3165, 1.3);
  });
  it('teowy 800 × 150 na 400, d = 700, f_cd = 20 MPa, M_Ed = 1700 kNm: μ = 0,2423, A_s = 66,20 cm²', () => {
    const w = wymiarowanie(belka(T, 700, 28, { liczba: 4, srednica: 46 }, stal), 1700);
    zgodne(w.muEff, 0.2423);
    zgodne(w.As1, 6620);
  });
});

describe('[K] ścinanie, s. 351-379, f_yd = 434 MPa', () => {
  const stal = (p: Projekt) => { p.parametry.gammaS = 500 / 434; };
  const Q = { ksztalt: 'prostokat', b: 300, h: 500 } as const;
  /** Belka z siłami już obliczeniowymi i podporami o podanej szerokości, z prętami do samych końców. */
  const zeSilami = (przekroj: Przekroj & { h: number }, d: number, L: number, szerokosc: number, As: number, obciazenia: Obciazenie[]) => policz(belkaNaPodporach([0, L], L, obciazenia, (p) => {
    p.przekroj = przekroj;
    p.materialy.beton = 'C25/30';
    const prety = oPolu(6, As);
    p.zbrojenie.otulina = przekroj.h - d - 8 - prety.srednica / 2;
    p.zbrojenie.prety = [{ id: 'd', polozenie: 'dol', warstwa: 1, odX: 0, doX: L, ...prety }];
    Object.assign(p.parametry, { gammaGsup: 1, gammaGinf: 1, ksi: 1 });
    for (const q of p.belka.podpory) q.szerokosc = szerokosc;
    stal(p);
  }));
  const przyPodporze = ({ model, analiza }: ReturnType<typeof zeSilami>, d: number) => silaPrzyPodporach(model, analiza.sgn, model.sekcje.map(() => d));
  const zeStrzemionami = (Asw: number, rozstaw: number) => {
    const m = zbudujModel(belka(Q, 450, 25, oPolu(4, 945), stal));
    return { m, s: { ...m.sekcje[0]!, strzemiona: { ...m.sekcje[0]!.strzemiona!, Asw, rozstaw } } };
  };

  it('beton bez strzemion, 300 × 450, C20/25: 45,44 kN bez prętów i 62,3 kN przy 0,5%', () => {
    const m = zbudujModel(belka(Q, 450, 20, oPolu(4, 675)));
    zgodne(nosnoscBezStrzemion(m, { b: 300, d: 450, Asl: 0 }), 45.44);
    zgodne(nosnoscBezStrzemion(m, { b: 300, d: 450, Asl: 675 }), 62.3);
  });
  it('płyta 5 m, d = 170, 13,6 kN/m: 34,0 i 30,33 kN, beton 84,15 kN, zmiażdżenie 819 kN', () => {
    const w = zeSilami({ ksztalt: 'prostokat', b: 1000, h: 200 }, 170, 5, 200, 500, [liniowe('g', 'G', 13.6, 0, 5)]);
    const v = przyPodporze(w, 170);
    zgodne(w.analiza.sgn.Vmax[0]!, 34);
    zgodne(v.wOdleglosciD[0]!, 30.33);
    zgodne(nosnoscBezStrzemion(w.model, { b: 1000, d: 170, Asl: 0 }), 84.15);
    zgodne(nosnoscScinania({ ...w.model }, { ...w.model.sekcje[0]!, strzemiona: null }, { VEd: 1, MEd: 1, TEd: 0 }).VRdmax, 819);
  });
  it('ta sama płyta z siłą 97,5 kN w odległości a_v = 190 mm: 81,0 kN po zmniejszeniu', () => {
    const w = zeSilami({ ksztalt: 'prostokat', b: 1000, h: 200 }, 170, 5, 200, 2500, [liniowe('g', 'G', 13.6, 0, 5), sila('P', 'G', 0.29, 97.5)]);
    zgodne(przyPodporze(w, 170).zBeta[0]!, 81);
  });
  it('belka 6 m, 70 kN/m: 210 i 168 kN, beton 75 kN, strzemiona 1,0 cm² co 209,3 mm przy ctg θ = 2', () => {
    const w = zeSilami(Q, 450, 6, 300, 945, [liniowe('g', 'G', 70, 0, 6)]);
    const v = przyPodporze(w, 450);
    zgodne(w.analiza.sgn.Vmax[0]!, 210);
    zgodne(v.wOdleglosciD[0]!, 168);
    const { m, s } = zeStrzemionami(100, 209.3);
    const n = nosnoscScinania(m, s, { VEd: 168, MEd: 1, TEd: 0 });
    zgodne(n.VRdc, 75);
    zgodne(n.VRds, 168);
    zgodne(n.cotTheta, 2);
  });
  it('ta sama belka z siłą 100 kN w odległości a_v = 0,5 m: siła zmniejsza się do 49,4 kN', () => {
    const w = zeSilami(Q, 450, 6, 300, 1900, [liniowe('g', 'G', 70, 0, 6), sila('P', 'G', 0.65, 100)]);
    // Źródło dodaje do niej obciążenie ciągłe z osi podpory, 210 kN. Silnik bierze je z odległości d, 168 kN, 6.2.1(8).
    zgodne(przyPodporze(w, 450).zBeta[0]!, 259.4 - 210 + 168);
  });
  it('V_Ed = 550 kN: ctg θ = 1,432, strzemiona 2,0 cm² co 91,5 mm', () => {
    const { m, s } = zeStrzemionami(200, 91.5);
    const n = nosnoscScinania(m, s, { VEd: 550, MEd: 1, TEd: 0 });
    zgodne(n.VRd, 550);
    zgodne(n.cotTheta, 1.432);
  });
  it.each([[0.1, 234.3], [0.2, 468.7], [0.3, 536.9], [0.4, 574], [0.5, 585.8], [0.7, 585.8]])('nośność przy strzemionach o sile %d·C: %d kN', (S, V) => {
    const C = 1171.65;
    const { m, s } = zeStrzemionami(200, (200 * 434 * 405) / (S * C * 1e3));
    zgodne(nosnoscScinania(m, s, { VEd: 100, MEd: 1, TEd: 0 }).VRd, V);
  });
});

describe('[K] półka ze środnikiem, s. 387-390, belka 2 × 6 m, płyta 120 mm zginana w poprzek siłą 144,7 kN/m', () => {
  const model = zbudujModel(belka({ ksztalt: 'teowy', bw: 300, h: 500, bf: 1860, hf: 120, polka: 'gora' }, 450, 25, oPolu(4, 804), (p) => {
    Object.assign(p.parametry, { gammaC: 25 / 17.9, gammaS: 500 / 434 });
    p.zbrojenie.polki = { srednica: 8, rozstaw: 120, zamkniete: false, zginaniePlyty: (144.7 / 434) * 10 };
  }));
  it('ściskana w przęśle: 0,814 MPa, 48,8 kN/m na sam styk i 169,1 kN/m razem ze zginaniem płyty', () => {
    const n = polaczeniePolki(model, { VEd: 124.9 - 0.1 * 51 * 6, z: 405, styk: stykiPolek(model, model.sekcje[0]!, 'dol')[0]! })!;
    zgodne(n.vEd, 0.8138);
    zgodne(n.prog, 0.516);
    zgodne(n.AsfNaS * 434, 48.78);
    zgodne(n.zeZginaniem! * 434, 169.1);
  });
  it('rozciągana nad podporą: 1,031 MPa, 99,0 i 194,2 kN/m', () => {
    // Dwa z siedmiu prętów leżą po jednej stronie środnika. Źródło zaokrągla 2/7 do 0,29.
    const n = polaczeniePolki(model, { VEd: 191.2 - 0.06 * 51 * 6, z: 405, styk: { strona: 'gora', rodzaj: 'rozciagana', hf: 120, zaStykiem: 2, calosc: 7 } })!;
    zgodne(n.vEd, 1.031, 1.6);
    zgodne(n.AsfNaS * 434, 98.98, 1.6);
    zgodne(n.zeZginaniem! * 434, 194.2);
  });
});

describe('[K] moment nad podporą, s. 275-283, i beton, s. 51-74', () => {
  const nad = (przesla: number[], szerokosc: number, zespolona: boolean, obciazenia: Obciazenie[]) => {
    const osie = przesla.reduce<number[]>((x, l) => [...x, x.at(-1)! + l], [0]);
    const w = analizuj(belkaNaPodporach(osie, osie.at(-1)!, obciazenia, (p) => {
      p.przekroj = { ksztalt: 'prostokat', b: 1000, h: 200 };
      p.belka.podpory.forEach((q, i) => { Object.assign(q, i > 0 && i < osie.length - 1 ? { szerokosc, zespolona } : { szerokosc: 0 }); });
      if (obciazenia.length === 1) Object.assign(p.parametry, { gammaGsup: 1, gammaGinf: 1, ksi: 1 });
    }));
    if (!w.ok) throw new Error('nie policzono');
    return { sgn: w.analiza.sgn, x: w.analiza.x, podpora: w.analiza.sgn.nadPodporami!.podpory[0]! };
  };
  it.each([
    // Źródło pomija w licu q·t²/8, przy szerokiej podporze 2%.
    { l: 5, t: 600, os: 3.125, sciety: 2.656, lico: 2.188, odchylka: 2.1 }, { l: 4.8, t: 200, os: 2.88, sciety: 2.73, lico: 2.58, odchylka: 1 },
  ])('2 × $l m, podpora $t mm, q = 1: w osi $os, po ścięciu $sciety, w licu $lico kNm', ({ l, t, os, sciety, lico, odchylka }) => {
    const q = [liniowe('g', 'G', 1, 0, 2 * l)];
    const oparta = nad([l, l], t, false, q).podpora;
    zgodne(oparta.wOsi, os);
    zgodne(oparta.przyjety, sciety);
    zgodne(nad([l, l], t, true, q).podpora.lico!, lico, odchylka);
  });
  it('3 × 5 m, g = 6, q = 2,2: 22,13 i 10,5 w przęsłach, 27,0 w osi i 25,54 kNm po ścięciu, reakcja 58,41 kN', () => {
    const { sgn, x, podpora } = nad([5, 5, 5], 200, false, [liniowe('g', 'G', 6, 0, 15), liniowe('q', 'A', 2.2, 0, 15)]);
    zgodne(Math.max(...sgn.Mmax), 22.13);
    zgodne(Math.max(...sgn.Mmax.filter((_, i) => x[i]! > 5 && x[i]! < 10)), 10.5);
    zgodne(podpora.wOsi, 27);
    zgodne(podpora.przyjety, 25.54);
    zgodne(podpora.reakcja!, 58.41);
  });
  it.each([['S', 2.27], ['N', 2.23], ['R', 2.14]] as const)('pełzanie końcowe z cementem %s: %d', (cement, phi) => {
    // Źródło przybliża wpływ cementu, a silnik bierze wzór (B.9).
    zgodne(pelzanie({ fcm: 38, t0: 28, RH: 50, h0: 300, cement }).phi, phi, 1.5);
  });
  it('podstawowa długość zakotwienia w C25/30 przy γ_C = 1,5: 40,3 średnicy', () => {
    const m = zbudujModel(belka(P, 550, 25, { liczba: 4, srednica: 20 }, (p) => { p.parametry.gammaC = 1.5; }));
    zgodne(dlugoscZakotwienia(m, 20, { przyczepnosc: 'dobra' }).lbrqd / 20, 40.3);
  });
});
