/** Nośność przekroju na siłę podłużną i momenty w obu kierunkach naraz. Wartości z podręczników, z programów i z badań (research/11 i 17). */
import { describe, expect, it } from 'vitest';
import { nowyProjekt, zbudujModel } from '../src/index.ts';
import { graniceOsiowe, punktGraniczny, stanWKierunku, szukajRownowagi, type MaterialyGraniczne, type PrzekrojUkosny } from '../src/przekroj/ukosnie.ts';
import { stalDwuliniowa } from '../src/sgu/rownowaga.ts';
import { brylaNosnosci, krzywaNosnosci, poziomySily, wytezeniePunktu } from '../src/sgn/bryla.ts';
import { materialyGraniczne, przekrojUkosny } from '../src/sgn/ukosnie.ts';
import { mimosrodySciskania, smukloscW } from '../src/sgn/sciskanie.ts';
import { policz, sila, swobodna } from './pomoc.ts';
import { badania, materialy, max, min, modelZ, przyklad, wKierunku, zgodne, zLiczbaAlboZero, zPretami, zPrety, zPretyWTrojkach, zPunkty, zUkladPretow } from './przestrzen-pomoc.ts';

interface Pret { y: number; z: number; A_s: number }
const RAD = Math.PI / 180;
const prostokat = (b: number, h: number, prety: Pret[]) => zPretami(modelZ({ ksztalt: 'prostokat', b, h }), prety);
/** Moment w pionie przy samym zginaniu w pionie i danej sile ściskającej, kNm. */
const MRd = (p: PrzekrojUkosny, m: MaterialyGraniczne, sciskanie: number) => stanWKierunku(p, m, { N: -sciskanie * 1e3, M: 1e6, Mbok: 0 })!.M / 1e6;
const wytezenie = (p: PrzekrojUkosny, m: MaterialyGraniczne, N: number, M: number, Mbok: number) =>
  wytezeniePunktu(brylaNosnosci(p, m, poziomySily({ min: Math.min(N, 0), max: Math.max(N, 0) }, p.A, m.fcd), false), N, M, Mbok);

describe('zginanie z siłą podłużną', () => {
  it('ECP 6.1: cztery punkty obwiedni przekroju 500 × 1000', () => {
    const { zlozone, w } = przyklad('NM-ECP-6.1-obwiednia');
    const p = prostokat(500, 1000, zlozone('prety', zPrety));
    const m = materialy(30, 391 * 1.15, 1.5 / 0.85);
    // Źródło nie odejmuje betonu zajętego przez ściskane pręty: 5000·17 = 85 kN na rząd, na ramieniu 0,45 m. Dodajemy je z powrotem.
    // Zostaje różnica bloku prostokątnego i wykresu paraboliczno-prostokątnego, 3.1.7(1) i (3).
    zgodne(MRd(p, m, w['N_Rd2']! - 85) + 85 * 0.45, w['M_Rd2']!, 2);
    // Gdy strefa ściskana sięga prawie całego przekroju, wykres daje 4% mniej niż blok. Dla x = 950 mm liczymy to wprost z jego wypełnienia
    // 17/21 i środka 99/238 (α = 0,8095, β = 0,4160).
    const Fc = (17 / 21) * 17 * 500 * 950;
    const Fs = 5000 * (391 - 17);
    zgodne(MRd(p, m, (Fc + Fs) / 1e3), (Fc * (500 - (99 / 238) * 950) + Fs * 450) / 1e6, 0.1);
    zgodne(MRd(p, m, w['N_Rd3']! - 85) + 85 * 0.45, w['M_Rd3']!, 4);
    zgodne(-graniceOsiowe(p, m).sciskanie.N / 1e3 + 170, w['N_Rd4']!, 0.1);
  });

  it.each([['NM-CSI-002', 2374], ['NM-CSI-WALL-001', 4340]])('%s: przykłady programu ETABS', (id, N) => {
    const { d, zlozone, w } = przyklad(id);
    zgodne(MRd(prostokat(d('b'), d('h'), zlozone('prety', zPrety)), materialy(30, 460), N), Object.values(w)[0]!, 2);
  });

  it('nomogram Charalampakisa: 16 punktów od rozciągania po prawie osiowe ściskanie', () => {
    const { zlozone, w } = przyklad('NM-CHA-nomogram');
    const m = materialy(20, 500, 1.5 / 0.85);
    const fcd = 20 / 1.5;
    const odchylki = zlozone('punkty', zPunkty).map(([omega, ni]) => {
      const As = (omega * 500 * 1000 * fcd) / m.fyd / 2;
      const p = prostokat(500, 1000, As > 0 ? [{ y: 100, z: 0, A_s: As }, { y: 900, z: 0, A_s: As }] : [{ y: 100, z: 0, A_s: 1e-3 }]);
      return Math.abs(MRd(p, m, (ni * 5e5 * fcd) / 1e3) / ((w[`mu_omega${omega}_ni${ni}`]! * 5e5 * 1000 * fcd) / 1e6) - 1) * 100;
    });
    expect(odchylki).toHaveLength(16);
    expect(max(odchylki)).toBeLessThan(2);
  });
});

describe('zginanie w dwóch kierunkach', () => {
  it('Mark: płaszczyzna odkształceń teownika pod N = -100 kN, M = 600 i M_bok = -150 kNm', () => {
    const { d, zlozone, w } = przyklad('ZB-MARK-T');
    const model = modelZ({ ksztalt: 'teowy', bw: 200, h: 600, bf: 600, hf: 160, polka: 'gora' });
    const p = zPretami(model, zlozone('prety_y_z_As', zPretyWTrojkach).map(([y, z, A_s]) => ({ y, z, A_s })));
    const fyd = d('f_yd');
    const o = szukajRownowagi(p, { rodzaj: 'parabola', fcd: d('f_cd'), epsC2: 0.002, n: 2 }, stalDwuliniowa(200_000, fyd, fyd, 1, 1), false);
    // Stal płynie, więc dochodzimy do obciążenia krokami.
    let s = { e0: 0, ky: 0, kz: 0 };
    for (let i = 1; i <= 20; i++) s = o({ N: -5e3 * i, M: 30e6 * i, Mbok: -7.5e6 * i }, s)!;
    // Źródło mierzy odkształcenie środkowe na wysokości y0 = 377 mm.
    const eps = (y: number, z: number) => (s.e0 + s.ky * (y - model.geometria.yc) + s.kz * z) * 1e3;
    zgodne(-s.ky * 1e6, w['kappa_pion']!, 2);
    zgodne(Math.abs(s.kz) * 1e6, w['kappa_bok']!, 2);
    for (const [nazwa, y, z] of [['eps_As1', 60, -40], ['eps_As2', 60, 40], ['eps_As3', 520, -40], ['eps_As4', 520, 40], ['eps_As6', 520, 240], ['eps_naroze_min', 600, 300]] as const) {
      zgodne(eps(y, z), w[nazwa]!, 2, nazwa);
    }
  });

  it('SOFiSTiK 5: słup 400 × 500 z prętami na obwodzie, N = 1600 kN, M = 500 i 450 kNm', () => {
    const { zlozone, w } = przyklad('UK-SOF-5');
    const p = prostokat(400, 500, zlozone('prety_uklad', zUkladPretow).map((q) => ({ ...q, A_s: q.udzial * w['A_s_tot']! })));
    // Zbrojenie ze źródła ma być wykorzystane dokładnie w całości. Źródło liczy stal ze wzmocnieniem (k = 1,05) i nie odejmuje betonu
    // zajętego przez pręty, stąd u nas o 4% więcej.
    zgodne(wytezenie(p, materialy(35, 500, 1.5 / 0.85), -1600, 500, 450), 1, 4.5);
  });

  it('Chiorean: skrzynka 610 × 610 pod N = 2542 kN i momentami w dwóch kierunkach', () => {
    const { zlozone, w } = przyklad('UK-CHI-skrzynka');
    const p = zPretami(modelZ({ ksztalt: 'skrzynkowy', b: 609.6, h: 609.6, tw: 127, tg: 127, td: 127, wspornik: 0 }), zlozone('prety_uklad', zUkladPretow).map((q) => ({ ...q, A_s: q.udzial * w['A_s_tot']! })));
    // Źródło ma gałąź betonu opadającą o 15%, my poziomą, stąd 2% mniej.
    zgodne(wytezenie(p, { fcd: 23.443, epsC2: 0.002, epsCu2: 0.0038, n: 2, fyd: 413.69, Es: 200_000 }, -2541.7, 645.6, 322.8), 1, 3);
  });

  it.each([['UK-TCC-5.1', 30], ['UK-TCC-5.3', 50], ['UK-TCC-5.4', 30]])('%s: słupy z The Concrete Centre, które źródło uznaje za wystarczające, też u nas się mieszczą', (id, fck) => {
    const { d, zlozone } = przyklad(id);
    const p = prostokat(d('b'), d('h'), zlozone('prety', zPrety));
    const m = materialy(fck, 500, 1.5 / 0.85);
    const [N, My, Mz] = [-d('N_Ed'), d('M_Edy'), d('M_Edz')];
    const u = wytezenie(p, m, N, My, Mz);
    expect(u).toBeLessThan(1);
    // Bryła wobec stanu granicznego na tej samej prostej, znalezionego połowieniem: najwyżej 2,5% zapasu i nigdy na niebezpieczną stronę.
    let [a, b] = [0.5, 3];
    for (let i = 0; i < 50; i++) {
      const s = (a + b) / 2;
      const q = stanWKierunku(p, m, { N: N * s * 1e3, M: My, Mbok: Mz });
      if (q && Math.hypot(q.M, q.Mbok) / 1e6 > s * Math.hypot(My, Mz)) a = s; else b = s;
    }
    expect(u * a).toBeGreaterThan(1 - 1e-6);
    expect(u * a).toBeLessThan(1.025);
  });

  it('15 belek z badań Pavlikova: nośność i kąt osi obojętnej', () => {
    // [y od spodu, z od osi, średnica, granica plastyczności]
    const drobne = (y: number): [number, number, number, number][] => [[221, -61, 6, 357], [221, 61, 6, 357], [y, -61, 6, 357], [y, 61, 6, 357]];
    const uklady: Record<string, [number, number, number, number][]> = {
      1: [[40, -19, 25, 379], ...drobne(31)], 2: [[40, -29, 25, 379], ...drobne(31)], 3: [[40, -19, 18, 542], ...drobne(34)],
      4: [[23, -57, 14, 581], [74, -57, 14, 581], [23, 57, 14, 581], [221, -61, 6, 357], [221, 61, 6, 357]],
    };
    const model = modelZ({ ksztalt: 'prostokat', b: 160, h: 240 });
    const wyniki = badania.zginanie_ukosne.belki.map((b) => {
      const uklad = uklady[b.id[3]!]!;
      const fy = uklad[0]![3];
      // Pręty φ6 mają inną granicę plastyczności, więc przeliczamy ich pole na stal główną.
      const p = zPretami(model, uklad.map(([y, z, fi, f]) => ({ y, z, A_s: ((Math.PI * fi * fi) / 4) * (f / fy) })));
      const epsC1 = Math.min(0.7 * b.f_cm ** 0.31, 2.8) / 1000;
      const rownowaga = szukajRownowagi(p, { rodzaj: 'nieliniowe', fcm: b.f_cm, Ecm: b.E_cm, epsC1, epsCu1: 0.0035 }, stalDwuliniowa(200_000, fy, fy, 1, 1), false);
      // Zwiększamy moment, aż przekrój przestaje go przenosić albo beton kruszy się w narożu.
      const sprezyscie = { e0: 0, ky: -1e6 / (b.E_cm * p.I), kz: 0 };
      let [M, krok, s] = [0, 2, sprezyscie];
      while (krok > 0.01) {
        const n = rownowaga({ N: 0, M: (M + krok) * 1e6 * Math.cos(b.beta * RAD), Mbok: -(M + krok) * 1e6 * Math.sin(b.beta * RAD) }, s);
        const naroze = n ? Math.min(...[-120, 120].map((y) => n.e0 + n.ky * y + Math.min(n.kz * 80, -n.kz * 80))) : -1;
        if (n && naroze > -0.0035) [M, s] = [M + krok, n]; else krok /= 2;
      }
      return { ...b, M, os: Math.atan2(s.kz, -s.ky) / -RAD };
    });
    const stosunki = wyniki.map((x) => x.M_badanie / x.M);
    const srednia = stosunki.reduce((s, v) => s + v, 0) / stosunki.length;
    const cv = Math.sqrt(stosunki.reduce((s, v) => s + (v - srednia) ** 2, 0) / stosunki.length) / srednia;
    expect(wyniki).toHaveLength(15);
    // Badanie do obliczenia: średnio 1,06 i rozrzut 6%, tyle samo co w niezależnym obliczeniu wzorem (3.14).
    expect(srednia).toBeGreaterThan(1);
    expect(srednia).toBeLessThan(1.1);
    expect(cv).toBeLessThan(0.08);
    for (const x of wyniki) {
      zgodne(x.M, x.M_wlasne, 2, x.id);
      expect(Math.abs(x.os - x.kat_osi_badanie), `${x.id}: oś ${x.os} wobec ${x.kat_osi_badanie}`).toBeLessThan(8);
    }
  });

  it('belka startowa: tabela 4.2 z research/17, policzona niezależnym programem', () => {
    const { model } = policz(nowyProjekt());
    const [p, m] = [przekrojUkosny(model, model.sekcje[0]!), materialyGraniczne(model)];
    for (const [stopnie, M, Mbok] of [[0, 229.3, 0], [2, 228.3, 8], [5, 224.9, 19.7], [10, 215, 37.9], [20, 175.7, 63.9], [30, 129.9, 75], [45, 78.8, 78.8]] as const) {
      const q = stanWKierunku(p, m, { N: 0, M: Math.cos(stopnie * RAD), Mbok: Math.sin(stopnie * RAD) })!;
      expect(q.M / 1e6, `${stopnie}°`).toBeCloseTo(M, 0);
      expect(q.Mbok / 1e6, `${stopnie}°`).toBeCloseTo(Mbok, 0);
    }
  });
});

describe('krzywe i bryła nośności', () => {
  const p = (() => {
    const model = modelZ({ ksztalt: 'dwuteowy', bw: 150, h: 700, bg: 400, hg: 120, bd: 300, hd: 140, skosG: 0, skosD: 0 });
    return zPretami(model, [-100, 0, 100].flatMap((z) => [{ y: 45, z, A_s: 491 }, { y: 655, z, A_s: 314 }]));
  })();
  const m = materialy(35, 500);

  it('krzywa z odcinków odstaje od dokładnej najwyżej o 1% w bezpieczną stronę', () => {
    const b = brylaNosnosci(p, m, poziomySily(null, p.A, m.fcd), false);
    for (let stopnie = 0; stopnie < 360; stopnie += 7) {
      const q = stanWKierunku(p, m, { N: 0, M: Math.cos(stopnie * RAD), Mbok: Math.sin(stopnie * RAD) })!;
      const u = wytezeniePunktu(b, 0, q.M / 1e6, q.Mbok / 1e6);
      // Krzywa dwuteownika ma płytkie wklęsłości, które wielokąt wypukły ścina. Kosztuje to najwyżej 0,2%.
      expect(u, `${stopnie}°`).toBeGreaterThan(0.998);
      expect(u, `${stopnie}°`).toBeLessThan(1.01);
    }
  });

  it('wytężenie to odwrotność mnożnika obciążeń: rośnie proporcjonalnie, a na krzywej wynosi 1', () => {
    for (const N of [-900, 250]) {
      const b = brylaNosnosci(p, m, poziomySily({ min: Math.min(N, 0), max: Math.max(N, 0) }, p.A, m.fcd), false);
      expect(wytezeniePunktu(b, N / 2, 60, 15)).toBeCloseTo(wytezeniePunktu(b, N, 120, 30) / 2, 9);
      const q = stanWKierunku(p, m, { N: N * 1e3, M: 1, Mbok: 0.3 })!;
      zgodne(wytezeniePunktu(b, N, q.M / 1e6, q.Mbok / 1e6), 1, 2);
    }
  });

  it('strop z boku zostawia zwykłe zginanie w pionie', () => {
    const k = krzywaNosnosci(p, m, 0, true)!;
    const dol = punktGraniczny(p, m, 0, 0).M / 1e6;
    zgodne(max(k.punkty.map(([M]) => M)), dol, 1e-6);
    expect(min(k.punkty.map(([M]) => M))).toBeLessThan(0);
  });
});

describe('ściskanie: mimośrody i drugi rząd', () => {
  it.each(['UK-TCC-5.1', 'UK-TCC-5.4'])('%s: smukłość, granica smukłości i mimośród drugiego rzędu', (id) => {
    const { d, zlozone, w } = przyklad(id);
    const [N, L] = [d('N_Ed'), d('l_0') / 1000];
    const prety = zlozone('prety', zPrety);
    const model = zbudujModel(swobodna(L, [], (p) => {
      p.przekroj = { ksztalt: 'prostokat', b: d('b'), h: d('h') };
      p.parametry = { ...p.parametry, gammaC: 1.5, alfaCC: 0.85 };
      p.zbrojenie.prety = (['dol', 'bok', 'gora'] as const).map((polozenie) => ({ id: polozenie, polozenie, warstwa: 1, liczba: 2, srednica: 32, odX: 0, doX: L }));
    }));
    const sekcje = model.sekcje.map((s) => ({ ...s, prety: prety.map((q, nr) => ({ indeksGrupy: 1 + Math.sign(q.y - d('h') / 2), nr, y: q.y, z: q.z, srednica: 32, As: q.A_s })) }));
    const s = smukloscW(mimosrodySciskania({ ...model, sekcje }, model.x.map(() => -N), zlozone('fi_ef', zLiczbaAlboZero))!.pion, 10);
    zgodne(s.lambda, w['lambda']!, 0.5);
    // Źródło zna momenty na końcach słupa i bierze C = 1,7 - r_m. Belka ma największy moment w przęśle, więc C = 0,7, 5.8.3.1(1).
    zgodne((s.granica * (1.7 - d('r_m'))) / 0.7, w['lambda_lim']!, 0.5);
    if (!('e_2' in w)) return;
    // Źródło bierze K_r dla słabszego zbrojenia, które przyjęło na początku. Na jego obecnych prętach wychodzi 16,5 mm, o 5,6% więcej.
    zgodne(s.e2 * 1000, 16.4748, 0.5);
    zgodne(s.Kfi, w['K_fi']!, 0.5);
  });

  it('ściskana belka bez zginania ma i tak najmniejszy mimośród h/30, a co najmniej 20 mm, 6.1(4)', () => {
    const p = swobodna(3, [wKierunku(sila('N', 'G', 3, 600), { pochylenie: -90 })], (q) => { q.przekroj = { ksztalt: 'prostokat', b: 300, h: 900 }; });
    const { analiza, jedno } = policz(p);
    expect(analiza.sgn.N!.min[10]).toBeCloseTo(-810, 6);
    const zginanie = jedno('zginanie');
    // Mimośrody mają tylko sens przy sile 810 kN: 900/30 = 30 mm w pionie i 20 mm w bok.
    expect(zginanie.wytezenie).toBeGreaterThan(0.1);
    expect(zginanie.wytezenie).toBeLessThan(0.5);
  });
});
