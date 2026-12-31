/**
 * Stopy z materiałów akademickich, książek i norm. Dane i wyniki są cytowane, rozwiązania nie. Gdy źródło ma pomyłkę, test pokazuje, gdzie.
 *
 * [O]  I. Dyka, UWM Olsztyn, Projekt posadowienia na stopach fundamentowych, http://pracownicy.uwm.edu.pl/i.dyka/fundament_pliki/stopa-2015.pdf
 * [S]  P. Srokosz, UWM Olsztyn, ta sama stopa ze zbrojeniem i przebiciem, https://uwm.edu.pl/edu/piotrsrokosz/stopa_EC7.pdf
 * [W]  Politechnika Wrocławska, przykład stropu hali, rozdz. 7, http://minch.pl/projekt/Hala%20zelbetowa.pdf
 * [A]  InterSoft, ArCADia-PRESS, Skrypt 6, s. E11-E15, http://pobierz.intersoft.pl/konkurs/EUROKODY/EUROKODY-Projektowanie-posadowien-bezposrednich.pdf
 * [M]  Evaluation of Eurocode 7, Dublin 2005, wzorcowe rozwiązanie przykładu 1, s. 77-80, https://www.is-argebau.de/Dokumente/42310413.pdf
 * [J]  JRC, Eurocode 2: Design of concrete buildings, EUR 26566, doi:10.2788/35386, stopa B-2, rozdz. 4.2.1,
 *      https://eurocodes.jrc.ec.europa.eu/publications/eurocode-2-background-appications-design-concrete-buildings-worked-examples
 * [C]  The Concrete Centre, Practical Design to Eurocode 2, wykład 10, s. 35-38,
 *      https://www.concretecentre.com/TCC/media/TCCMediaLibrary/PDF%20attachments/Lecture-10-Foundations-jb-23-Nov-17.pdf
 * [E]  EurocodeCalculator, Pad footing design to Eurocode 2, https://www.eurocodecalculator.com/blog/pad-footing-design-and-punching-shear-eurocode-2/
 * [K]  M. Knauff, P. Knyziak, Prosta metoda sprawdzania fundamentów ze względu na przebicie, Przegląd Budowlany 12/2013,
 *      https://www.przegladbudowlany.pl/2013/12/2013-12-PB-19-23-Knauff.pdf
 * [I]  I. Smith, Geotechnical Design to Eurocode 7, przykład 6.2, http://www.profiansmith.com
 */
import { describe, expect, it } from 'vitest';
import { betonKlasy, PARAMETRY_PL, stalGatunku } from '../src/index.ts';
import { krokiStopy, policzStope, przebicieNaObwodzie, type DaneStopy } from '../src/stopa/index.ts';
import { nosnoscGruntu, przesuw } from '../src/stopa/grunt.ts';
import { obliczeniowe, sily, stopa, zestaw } from './stopa-pomoc.ts';

/** Względna odchyłka. Źródła zaokrąglają po drodze, więc wolno tyle, ile podano. */
const blisko = (jest: number, ma: number, wolno: number) => expect(Math.abs(jest / ma - 1), `${jest} zamiast ${ma}`).toBeLessThanOrEqual(wolno);
const kwadrat = (bok: number) => ({ ksztalt: 'prostokat', L: bok, B: bok }) as const;
const parametry = (d: DaneStopy) => { if (d.grunt.rodzaj !== 'parametry') throw new Error('grunt'); return d.grunt; };
const krok = (d: DaneStopy, symbol: string, rozdzial: string) => {
  const k = krokiStopy(d, policzStope(d)).find((r) => r.id === rozdzial)!.czesci.flatMap((c) => c.kroki).find((q) => q.symbol === symbol);
  if (!k) throw new Error(`brak kroku ${symbol}`);
  return k.wynik;
};

describe('[O] Olsztyn: stopa 2 × 3 m na glinie, podejście 2*', () => {
  const d = stopa({
    L: 3, B: 2, h: 1, slup: { ksztalt: 'prostokat', L: 600, B: 400 }, glebokosc: 1.2, zasypka: 17, poziomSil: 1.2, grunt: { rodzaj: 'parametry', ciezar: 20.2, fi: 15.9, c: 21.7, cu: 76.1 },
    zestawy: [zestaw(sily(783, { HL: 76, ML: 6 }), sily(90, { HL: 42, ML: 41 }))],
  });
  const w = policzStope(d);
  const k = w.kombinacje[0]!;

  it('ciężary, mimośrody i naprężenia', () => {
    blisko(w.ciezar.zasypka, 19.58, 1e-3);
    expect(w.ciezar.beton).toBe(150);
    blisko(w.ciezar.slup, 1.2, 1e-9);
    blisko(k.charakterystyczne.calkowite.V, 1043.78, 1e-5);
    blisko(k.charakterystyczne.calkowite.e.L, 0.181, 3e-3);
    const stale = w.kombinacje.find((q) => q.nazwa === '1,35·G')!;
    blisko(stale.charakterystyczne.calkowite.e.L, 0.102, 5e-3);
    blisko(stale.obliczeniowe.calkowite.odpor!.max, 258.34, 1e-4);
    blisko(stale.obliczeniowe.calkowite.odpor!.min, 170.86, 1e-4);
  });

  it('nośność bez odpływu', () => {
    const n = nosnoscGruntu(d, parametry(d), k, 'bezOdplywu');
    blisko(n.pole.A, 5.277, 1e-4);
    blisko(n.Vd, 1422.6, 1e-5);
    // Źródło bierze s_c = 1,15 i i_c = 0,92, a potem dostaje 2327,4 zamiast 2316.
    blisko(n.Rd, 1662.4, 6e-3);
  });

  it('nośność z odpływem: w źródle 1568,7 kN, ale z podstawionych tam liczb wychodzi 1531 kN', () => {
    const zPodstawienia = (5.277 * (21.7 * 11.56 * 1.27 * 0.85 + 24.24 * 4.29 * 1.21 * 0.885 + 0.5 * 20.2 * 2 * 1.88 * 0.77 * 0.813)) / 1.4;
    const { Rd, wytezenie } = nosnoscGruntu(d, parametry(d), k, 'zOdplywem');
    blisko(Rd, zPodstawienia, 2e-3);
    blisko(Rd, 1531, 1e-3);
    expect(wytezenie).toBeLessThan(1);
    [['N_q', 4.29], ['N_c', 11.56], [String.raw`N_\gamma`, 1.88], ['s_q', 1.21], ['s_c', 1.27], [String.raw`s_\gamma`, 0.77], ['m', 1.43], ['i_q', 0.885], [String.raw`i_\gamma`, 0.813], ['i_c', 0.85]]
      .forEach(([symbol, ma]) => blisko(krok(d, symbol as string, 'grunt'), ma as number, 5e-3));
  });

  it('przesuw z odpływem i bez', () => {
    const [a, b] = [przesuw(d, k, 'zOdplywem')!, przesuw(d, k, 'bezOdplywu')!];
    blisko(a.Hd, 165.6, 1e-9);
    blisko(a.Rd, 177.4, 2e-3);
    blisko(b.Rd, 415.1, 1e-4);
  });
});

describe('[S] Olsztyn: zbrojenie tej samej stopy', () => {
  // Siły obliczeniowe z obciążeniem wyjątkowym i ramieniem 1 m.
  const d = stopa({
    L: 3, B: 2, h: 1, slup: { ksztalt: 'prostokat', L: 600, B: 400 }, zestawy: [obliczeniowe(sily(1205.05, { ML: 250.2 }))],
    zbrojenie: { L: { liczba: 13, srednica: 20 }, B: { liczba: 10, srednica: 20 } }, inne: { stal: { ...stalGatunku('B500SP'), fyk: 400 }, beton: betonKlasy('C16/20') },
  });
  const { zginanie: { L, B }, przebicie } = policzStope(d);

  it('momenty 0,15 szerokości za licem i zbrojenie', () => {
    blisko(L!.wspornik.dlugosc, 1.29, 1e-9);
    blisko(L!.M, 433.22, 1e-4);
    blisko(L!.d, 940, 1e-9);
    blisko(L!.As, 1472, 1e-3);
    blisko(B!.M, 222.81, 1e-4);
    blisko(B!.As, 774, 1e-3);
  });

  it('przebicie: k z tablicy 6.1 i nośność w odległości d', () => {
    const o = przebicieNaObwodzie(d, policzStope(d).ciezar, policzStope(d).kombinacje[0]!, 0.93)!;
    blisko(przebicie!.k, 1.46, 3e-3);
    // Źródło liczy stopień zbrojenia z h zamiast z d i zaokrągla go do 0,0014.
    blisko(o.vRd * Math.cbrt(0.0014 / przebicie!.ro), 0.493, 5e-3);
    // Obwód jest tam szerszy od stopy. Źródło zamyka go prostokątem wzdłuż krawędzi, my liczymy tylko to, co leży w betonie.
    expect(o.caly).toBe(false);
  });
});

describe('[W] Wrocław: stopa 2,3 × 2,3 m pod słupem hali', () => {
  const zeSlupa = (V: number, H: number, M: number, id: string) => obliczeniowe(sily(V, { HL: H, HB: H, ML: M, MB: M }), 1, id);
  const d = stopa({
    L: 2.3, B: 2.3, h: 0.65, slup: kwadrat(450), glebokosc: 1.1, zasypka: 18.5, naziom: 6, naziomZObuStron: true, grunt: { rodzaj: 'parametry', ciezar: 18.5, fi: 32, c: 0 },
    zestawy: [zeSlupa(3683, 21.16, 33.54, 'I'), zeSlupa(4463, 3.48, 12.6, 'II')], zbrojenie: { L: { liczba: 23, srednica: 16 }, B: { liczba: 23, srednica: 16 } },
    // Źródło nie powiększa ciężaru stopy.
    inne: { stal: stalGatunku('34GS'), parametry: { ...PARAMETRY_PL, gammaGsup: 1 } },
  });
  const w = policzStope(d);
  const [I, II] = [w.kombinacje[0]!, w.kombinacje[1]!];

  it('ciężary i mimośród', () => {
    blisko(w.ciezar.beton, 85.96, 1e-4);
    blisko(w.ciezar.zasypka + w.ciezar.naziom, 72.88, 2e-3);
    blisko(I.charakterystyczne.calkowite.e.L, 0.0124, 0.01);
    blisko(II.charakterystyczne.calkowite.V, 4622, 1e-4);
  });

  it('współczynniki i opór gruntu', () => {
    const n = nosnoscGruntu(d, parametry(d), I, 'zOdplywem');
    blisko(krok(d, 'N_q', 'grunt'), 23.18, 1e-3);
    blisko(krok(d, String.raw`N_\gamma`, 'grunt'), 27.72, 1e-3);
    blisko(krok(d, "q'", 'grunt'), 26.35, 1e-3);
    // Źródło podaje 5023, a wiersz niżej 4949 kN. Z podstawionych tam liczb wychodzi 4963. Zaokrągla też i_q oraz i_γ do 0,99, a są 0,988 i 0,981.
    const zPodstawienia = ((26.53 * 23.18 * 1.53 * 0.99 + 0.5 * 18.5 * 2.28 * 27.72 * 0.7 * 0.99) * 2.28 * 2.28) / 1.4;
    blisko(zPodstawienia, 4963, 1e-3);
    blisko(n.Rd, zPodstawienia, 0.015);
  });

  it('moment 958 kNm. Zbrojenie dzielone przez f_yd, nie przez f_yk jak w źródle: 50,6 zamiast 43,8 cm²', () => {
    const { L } = w.zginanie;
    expect(L!.wspornik.dlugosc).toBeCloseTo(0.9925, 9);
    blisko(L!.M, 958, 0.01);
    const As = (fy: number) => (L!.M * 1e4) / ((fy / 10) * 0.9 * L!.d * 10);
    blisko(L!.As / 100, As(410 / 1.15), 1e-9);
    blisko(As(410) * (L!.d / 590), 43.84, 0.01);
    blisko(L!.As / 100 / As(410), 1.15, 1e-9);
  });

  it('przebicie: źródło sprawdza tylko obwód 2d, który cały wychodzi poza stopę. Bliżej słupa stopa się nie mieści: 108%', () => {
    expect(0.225 + 2 * 0.59).toBeGreaterThan(2.3 / 2);
    const o = w.przebicie!.krytyczny!;
    expect(o.caly).toBe(true);
    // Ten sam obwód ręcznie, bez momentu, który daje tu 1,5%.
    const [a, D, q] = [o.a, 0.584, 4463 / 5.29];
    const V = 4463 - q * (0.45 ** 2 + 4 * 0.45 * a + Math.PI * a * a);
    const vEd = V / ((1.8 + 2 * Math.PI * a) * D * 1e3);
    const vRd = ((0.18 / 1.4) * (1 + Math.sqrt(200 / 584)) * Math.cbrt((100 * 4624 * 25) / (2300 * 584)) * 2 * D) / a;
    blisko(o.wytezenie, vEd / vRd, 0.02);
    expect(vEd / vRd).toBeGreaterThan(1.05);
    // W1 i β ze źródła, wzór (6.41) dla tego samego obwodu.
    const [c, dL] = [0.45, 0.59];
    blisko(c * c * 0.5 + c * c + 4 * c * dL + 16 * dL * dL + 2 * Math.PI * dL * c, 8.65, 0.02);
  });
});

describe('[A] InterSoft: słup przesunięty o 20 cm, siły w dwóch kierunkach, woda', () => {
  const d = stopa({
    L: 3.5, B: 2.2, h: 0.6, slup: { ksztalt: 'prostokat', L: 600, B: 400 }, przesuniecie: { L: -0.2, B: 0 }, glebokosc: 1.2, zasypka: 18.5,
    grunt: { rodzaj: 'parametry', ciezar: 23, fi: 16, c: 25, cu: 60, woda: 0.6, tarcie: 16 },
    zestawy: [zestaw(sily(730, { ML: 160, HL: -70 }), sily(150, { MB: 65, ML: 120, HB: 35, HL: -85 }))], zbrojenie: { otulina: 70, L: { liczba: 11, srednica: 16 }, B: { liczba: 14, srednica: 16 } },
  });
  const w = policzStope(d);
  const k = w.kombinacje[0]!;

  it('siły w spodzie i mimośrody', () => {
    // Źródło liczy zasypkę także w miejscu słupa: 85,47 zamiast 82,81 kN.
    blisko(w.ciezar.zasypka, 85.47 - 0.24 * 0.6 * 18.5, 1e-4);
    blisko(w.ciezar.beton - w.ciezar.wypor, 70.18, 1e-3);
    blisko(k.obliczeniowe.efektywne.V, 1420.62, 3e-3);
    blisko(k.obliczeniowe.calkowite.V, 1481.81, 3e-3);
    blisko(k.charakterystyczne.MSlupa.B, 86, 1e-9);
    blisko(k.charakterystyczne.MSlupa.L, 187, 1e-9);
    blisko(k.obliczeniowe.H, 228.12, 1e-4);
    expect(k.charakterystyczne.calkowite.e.B).toBeCloseTo(0.08, 2);
    expect(Math.abs(k.charakterystyczne.calkowite.e.L)).toBeCloseTo(0.01, 2);
  });

  it('nośność i przesuw', () => {
    const g = parametry(d);
    blisko(nosnoscGruntu(d, g, k, 'zOdplywem').Rd, 2043.93, 0.012);
    blisko(nosnoscGruntu(d, g, k, 'bezOdplywu').Rd, 1706.48, 5e-3);
    blisko(przesuw(d, k, 'zOdplywem')!.Rd, 269.97, 3e-3);
    // Źródło bierze pole efektywne 7,10 m², a norma pole, które dociska grunt: tu całą podstawę.
    blisko((przesuw(d, k, 'bezOdplywu')!.Rd * 7.1) / 7.7, 387.36, 2e-3);
  });
});

describe('[M] wzorcowe rozwiązanie: kwadratowa stopa, podejście 2', () => {
  const zadanie = (bok: number, woda?: number) => stopa({
    L: bok, B: bok, h: 0.8, slup: kwadrat(400), grunt: { rodzaj: 'parametry', ciezar: 22, fi: 35, c: 0, cu: 200, ...(woda !== undefined && { woda }) },
    zestawy: [zestaw(sily(900), sily(600))], inne: { ciezar: 24 },
  });

  it('bez odpływu wystarcza bok 1,57 m, a 1,56 m już nie', () => {
    const d = zadanie(1.57);
    const n = nosnoscGruntu(d, parametry(d), policzStope(d).kombinacje[0]!, 'bezOdplywu');
    blisko(n.Vd, 2178.9, 1e-4);
    blisko(n.Rd, 2203.6, 1e-4);
    const mniejsza = zadanie(1.55);
    expect(nosnoscGruntu(mniejsza, parametry(mniejsza), policzStope(mniejsza).kombinacje[0]!, 'bezOdplywu').wytezenie).toBeGreaterThan(1);
  });

  it('z odpływem i wodą do terenu 1,87 m, a 1,86 m już nie', () => {
    const n = (bok: number) => { const d = zadanie(bok, 0); return nosnoscGruntu(d, parametry(d), policzStope(d).kombinacje[0]!, 'zOdplywem'); };
    blisko(n(1.87).Vd, 2168.9, 2e-4);
    blisko(n(1.87).Rd, 2174.6, 2e-3);
    expect(n(1.87).wytezenie).toBeLessThan(1);
    expect(n(1.86).wytezenie).toBeGreaterThan(1);
  });
});

describe('[J] JRC: stopa B-2, zbrojenie i zakotwienie przy krawędzi', () => {
  const d = stopa({
    L: 2, B: 2, h: 0.8, slup: kwadrat(500), zestawy: [obliczeniowe(sily(1418 * 4))],
    zbrojenie: { otulina: 40, L: { liczba: 17, srednica: 16 }, B: { liczba: 17, srednica: 16 } }, inne: { parametry: { ...PARAMETRY_PL, gammaC: 1.5 } },
  });
  const { zginanie: { B }, zakotwienie } = policzStope(d);

  it('siła i pole prętów', () => {
    blisko(B!.d, 736, 1e-9);
    blisko((B!.M / B!.z) * 1e3, 1457.9, 1e-3);
    blisko(B!.As, 3353, 1e-3);
  });

  it('siła do zakotwienia w odległości h/2 od krawędzi', () => {
    const z = zakotwienie.B!;
    expect(z.x).toBeCloseTo(0.4, 9);
    blisko(z.Fs, 1071, 1e-3);
    expect(z.dostepne).toBe(360);
    // Tablica 4.1.2 podaje 500 mm przy pełnej granicy plastyczności, źródło skaluje ją do siły: 360 mm. U nas otulina 40 mm też skraca.
    blisko((z.lbd * (500 / 1.15)) / z.sigma, 500, 0.01);
    expect(z.wytezenie).toBeCloseTo(1, 1);
  });
});

describe('[C] The Concrete Centre: stopa 2,4 × 2,4 × 0,5 m', () => {
  const d = stopa({
    L: 2.4, B: 2.4, h: 0.5, slup: kwadrat(350), zestawy: [zestaw(sily(600), sily(505))], opcje: { przekroj: 'lico', ramie: 0.95 },
    zbrojenie: { L: { liczba: 10, srednica: 16 }, B: { liczba: 10, srednica: 16 } }, inne: { beton: betonKlasy('C30/37'), parametry: { ...PARAMETRY_PL, gammaC: 1.5 } },
  });
  const w = policzStope(d);

  it('moment w licu i zbrojenie', () => {
    blisko(w.zginanie.L!.M, 343, 3e-3);
    // Źródło liczy z średnim d = 434 mm.
    blisko((w.zginanie.L!.As * w.zginanie.L!.d) / 434, 1914, 5e-3);
  });

  it('ścinanie w odległości d i przebicie na obwodzie 2d', () => {
    blisko(w.przebicie!.d, 434, 1e-9);
    blisko(w.scinanie!.VEd / 2.4, 161, 0.02);
    const o = przebicieNaObwodzie(d, w.ciezar, w.kombinacje[0]!, 0.868)!;
    blisko(o.u, 6.854, 1e-4);
    blisko(o.VEdRed, 560, 5e-3);
    blisko(o.vEd, 0.188, 5e-3);
  });

  it('obwód 2d nie jest najgorszy: bliżej słupa beton jest wykorzystany mocniej', () => {
    const naDwochD = przebicieNaObwodzie(d, w.ciezar, w.kombinacje[0]!, 0.868)!;
    expect(w.przebicie!.krytyczny!.a).toBeLessThan(0.6);
    expect(w.przebicie!.krytyczny!.wytezenie).toBeGreaterThan(1.3 * naDwochD.wytezenie);
  });
});

describe('[E] stopa 2,4 × 2,4 × 0,5 m pod słupem 400 mm, obwód po obwodzie', () => {
  const d = stopa({
    L: 2.4, B: 2.4, h: 0.5, slup: kwadrat(400), glebokosc: 1, zasypka: 18, zestawy: [zestaw(sily(900), sily(400))], opcje: { przekroj: 'lico', ramie: 1 }, grunt: { rodzaj: 'opor', q: 400, wartosc: 'obliczeniowy' },
    zbrojenie: { otulina: 40, L: { liczba: 19, srednica: 12 }, B: { liczba: 19, srednica: 12 } },
    inne: { beton: betonKlasy('C30/37'), parametry: { ...PARAMETRY_PL, gammaC: 1.5, alfaCC: 0.85 } },
  });
  const w = policzStope(d);

  it('nacisk na grunt, moment, zbrojenie i ścinanie', () => {
    blisko(w.grunt.opor!.sigma, 343.8, 1e-3);
    blisko(w.zginanie.L!.M, 378.13, 1e-4);
    blisko(w.zginanie.L!.As, 1960.73, 1e-3);
    blisko(w.zginanie.L!.AsMin, 1641, 1e-3);
    const { VEd, VRdc } = w.scinanie!;
    blisko(VEd, 412.9 + 315.1 * 2.4 * 0.012, 1e-3);
    blisko(VRdc, 448.25 * (442 / 454), 0.02);
  });

  it('16 obwodów z tabeli i najgorszy z nich', () => {
    const tabela = [
      [224, 1.189, 1.652], [269, 1.057, 1.376], [314, 0.943, 1.179], [358, 0.845, 1.034], [403, 0.757, 0.918], [448, 0.678, 0.826], [493, 0.606, 0.751], [538, 0.541, 0.688],
      [582, 0.482, 0.636], [627, 0.427, 0.59], [672, 0.375, 0.551], [717, 0.327, 0.516], [762, 0.282, 0.486], [806, 0.24, 0.459], [851, 0.199, 0.435], [896, 0.16, 0.413],
    ] as const;
    for (const [a, vEd, vRd] of tabela) {
      const o = przebicieNaObwodzie(d, w.ciezar, w.kombinacje[0]!, a / 1e3)!;
      expect(Math.abs(o.vEd - vEd), `v_Ed w ${a} mm: ${o.vEd}`).toBeLessThan(0.004);
      expect(Math.abs(o.vRd - vRd), `v_Rd w ${a} mm: ${o.vRd}`).toBeLessThan(0.004);
    }
    const { krytyczny, lico } = w.przebicie!;
    blisko(krytyczny!.a, 0.407, 0.03);
    blisko(krytyczny!.wytezenie, 0.75 / 0.909, 2e-3);
    blisko(lico.vEd, 2.532, 1e-3);
  });

  it('zakotwienie w odległości h/2', () => {
    const z = w.zakotwienie.L!;
    blisko(z.R, 189.1, 1e-3);
    blisko(z.ze, 0.935, 1e-3);
    blisko(z.Fs, 432.6, 1e-3);
    expect(z.dostepne).toBe(210);
    blisko(z.lbrqd, 199, 3e-3);
  });
});

describe('[K] Knauff i Knyziak: krytyczny obwód stopy 3,7 × 3,7 m', () => {
  const zadanie = (M: number) => stopa({
    L: 3.7, B: 3.7, h: 0.9, slup: { ksztalt: 'prostokat', L: 400, B: 300 }, zestawy: [obliczeniowe(sily(3395, { ML: M }))],
    zbrojenie: { otulina: 54, L: { liczba: 20, srednica: 16 }, B: { liczba: 20, srednica: 16 } }, inne: { beton: betonKlasy('C30/37') },
  });
  const p = policzStope(zadanie(0)).przebicie!;

  it('położenie obwodu, siła i naprężenie', () => {
    blisko(p.d, 830, 1e-9);
    // Źródło odczytuje z wykresu 0,584 m. Maksimum jest płaskie, więc niżej szukamy go wprost ze wzorów (5) i (6).
    const omega = (a: number) => ((3.7 ** 2 - (0.12 + 1.4 * a + Math.PI * a * a)) * a) / (1.4 + 2 * Math.PI * a);
    const najwieksza = Array.from({ length: 1660 }, (_, i) => (i + 1) / 1e3).reduce((x, a) => (omega(a) > omega(x) ? a : x));
    blisko(p.krytyczny!.a, najwieksza, 5e-3);
    blisko(omega(0.584), omega(najwieksza), 1e-3);
    const o = przebicieNaObwodzie(zadanie(0), policzStope(zadanie(0)).ciezar, policzStope(zadanie(0)).kombinacje[0]!, 0.584)!;
    blisko(o.VEdRed, 2897, 1e-3);
    blisko(o.u, 5.069, 1e-3);
    blisko(1.15 * o.vEd, 0.792, 2e-3);
    blisko(o.vRd, 0.992, 4e-3);
    blisko(p.vRdMax, 4.526, 2e-3);
    blisko(1.15 * p.lico.vEd, 3.36, 2e-3);
  });

  it('z momentem 300 kNm', () => {
    const d = zadanie(300);
    const w = policzStope(d);
    const { lico } = w.przebicie!;
    blisko(lico.W.L, 0.2, 1e-9);
    blisko(lico.beta, 1.392, 1e-3);
    blisko(lico.vEd, 4.066, 2e-3);
    const o = przebicieNaObwodzie(d, w.ciezar, w.kombinacje[0]!, 0.584)!;
    blisko(o.W.L, 2.648, 1e-3);
    // Źródło dzieli moment przez całą siłę, a wzór (6.51) przez zmniejszoną. U nas β jest więc większe.
    blisko(1 + ((o.beta - 1) * o.VEdRed) / 3395, 1.107, 2e-3);
  });
});

describe('[I] stopa 2 × 2 m na glinie zwałowej', () => {
  const d = stopa({
    L: 2, B: 2, h: 0.5, slup: kwadrat(400), glebokosc: 1.5, zasypka: 20, poziomSil: 1.5, grunt: { rodzaj: 'parametry', ciezar: 20, fi: 28, c: 0, cu: 200, woda: 0 }, zestawy: [zestaw(sily(800), sily(350))],
  });
  it('ciężary, siła obliczeniowa i opór charakterystyczny', () => {
    const w = policzStope(d);
    const k = w.kombinacje[0]!;
    blisko(w.ciezar.beton + w.ciezar.slup, 54, 1e-9);
    blisko(w.ciezar.zasypka, 76.8, 1e-9);
    blisko(k.obliczeniowe.calkowite.V, 1781.6, 1e-4);
    blisko(k.obliczeniowe.efektywne.V, 1702.1, 1e-4);
    blisko(nosnoscGruntu(d, parametry(d), k, 'bezOdplywu').Rk, 5054.4, 1e-3);
    // Z tych samych współczynników, co w źródle: N_q = 14,72, N_γ = 14,59, s_q = 1,47, s_γ = 0,7.
    blisko(nosnoscGruntu(d, parametry(d), k, 'zOdplywem').Rk, 4 * (15.29 * 14.72 * 1.47 + 0.5 * 10.19 * 2 * 14.59 * 0.7), 2e-3);
  });
});
