/** Statyka w dwóch płaszczyznach i wzdłuż belki. Wartości z podręczników (research/17) i ze wzorów zamkniętych. */
import { describe, expect, it } from 'vitest';
import {
  analizuj, geometriaPrzekroju, obwiedniaReakcji, obwiedniaSgn, przypadkiPodstawowe, wspolczynnikiStanu, zbudujModel, zlozStan, type Model, type Obciazenie, type Projekt, type Przypadek,
} from '../src/index.ts';
import { belkaNaPodporach, liniowe, sila, swobodna, wspornik } from './pomoc.ts';
import { max, min, przyklad, wKierunku, zgodne, zPunkty } from './przestrzen-pomoc.ts';

function rozwiaz(p: Projekt): { model: Model; przypadki: Przypadek[] } {
  const model = zbudujModel(p);
  const w = przypadkiPodstawowe(model);
  if (!w.ok) throw new Error(w.blad.opis);
  return { model, przypadki: w.wartosc };
}
/** Siły od wszystkich obciążeń tak, jak je położono. */
function razem(p: Projekt) {
  const { model, przypadki } = rozwiaz(p);
  return { model, ...zlozStan(przypadki, wspolczynnikiStanu(model, przypadki, 'teraz')) };
}
const w = (t: ArrayLike<number>, model: Model, x: number, zPrawej = false) => t[zPrawej ? model.x.lastIndexOf(x) : model.x.indexOf(x)]!;

describe('wały i belki w dwóch płaszczyznach z podręczników', () => {
  it.each(['DP-KH-14.9', 'DP-KH-14.10', 'DP-KH-14.11', 'DP-KH-14.17', 'DP-IIT', 'DP-CAL', 'DP-SPECBUD'])('%s: reakcje i momenty w obu płaszczyznach', (id) => {
    const { d, zlozone, w: zrodlo } = przyklad(id);
    const L = d('L_m');
    const pion = zlozone('sily_pion_x_kN', zPunkty);
    const bok = zlozone('sily_bok_x_kN', zPunkty);
    const { model, sily, reakcje } = razem(swobodna(L, [
      ...pion.map(([x, P], i) => sila(`p${i}`, 'G', x, P)), ...bok.map(([x, P], i) => wKierunku(sila(`b${i}`, 'G', x, P), { kat: 90 })),
    ]));
    const miejsca = [...new Set([...pion, ...bok].map(([x]) => x))].sort((a, b) => a - b);
    const litery = 'M_pion_B' in zrodlo ? 'BCD' : 'CD';
    const policzone: Record<string, number> = {
      RA_pion: reakcje[0]!.R, RB_pion: reakcje[1]!.R, RA_bok: reakcje[0]!.bok!.R, RB_bok: reakcje[1]!.bok!.R, M_bok_1: w(sily.bok!.M, model, miejsca[0]!),
    };
    miejsca.forEach((x, i) => {
      const [M, B] = [w(sily.M, model, x), w(sily.bok!.M, model, x)];
      Object.assign(policzone, { [`M_pion_${litery[i]}`]: M, [`M_bok_${litery[i]}`]: B, [`M_wyp_${litery[i]}`]: Math.hypot(M, B) });
    });
    let porownane = 0;
    for (const [nazwa, wartosc] of Object.entries(zrodlo)) if (nazwa in policzone && Number.isFinite(policzone[nazwa]!)) { zgodne(policzone[nazwa]!, wartosc, 1.1, `${id} ${nazwa}`); porownane++; }
    expect(porownane).toBeGreaterThanOrEqual(3);
  });

  it('EduPanda: wspornik z siłą pod kątem 30° i z obciążeniem pod kątem 45°', () => {
    const { w: a } = przyklad('NU-EDU-2');
    const s = razem(wspornik(6, [wKierunku(sila('P', 'G', 6, 20), { kat: 30 })])).sily;
    zgodne(s.M[0]!, a['M_pion']!, 0.1);
    zgodne(s.bok!.M[0]!, a['M_bok']!, 0.1);
    const { w: b } = przyklad('NU-EDU-2q');
    const q = razem(wspornik(4, [wKierunku(liniowe('q', 'G', 8, 0, 4), { kat: -45 })])).sily;
    zgodne(q.M[0]!, b['M_pion']!, 0.1);
    zgodne(q.bok!.M[0]!, b['M_bok']!, 0.1);
  });

  it('dźwigar załamany w planie: zginanie wysięgu skręca belkę, T = P·b', () => {
    const { d, w: z } = przyklad('PR-PWr-plan');
    const { sily, reakcje } = razem(wspornik(d('a_m'), [{ ...sila('P', 'G', d('a_m'), d('P_kN')), mimosrod: 1000 * d('b_m') } as Obciazenie]));
    zgodne(sily.M[0]!, z['M_12']!, 0.1);
    zgodne(Math.abs(sily.T[0]!), z['T_12']!, 0.1);
    zgodne(reakcje[0]!.R, z['V']!, 0.1);
  });

  it('FAO: płatew na dachu 30°. Obrót belki rozkłada pionowy ciężar na oba kierunki przekroju', () => {
    const { d, w: z } = przyklad('NU-FAO');
    const L = d('L_m');
    const kat = d('kat');
    // Wiatr działa prostopadle do połaci, czyli pod kątem obrotu belki.
    const { model, sily } = razem(swobodna(L, [liniowe('g', 'G', d('g_N_m') / 1000, 0, L), wKierunku(liniowe('w', 'G', d('w_N_m') / 1000, 0, L), { kat })], (p) => { p.belka.obrot = kat; }));
    zgodne(w(sily.M, model, L / 2), z['M_mocna']!, 0.5);
    zgodne(Math.abs(w(sily.bok!.M, model, L / 2)), z['M_slaba']!, 0.5);
  });
});

describe('ugięcie w dwóch kierunkach', () => {
  /** Przelicza ugięcie na moduł ze źródła. */
  const przy = (E: number, model: Model, u: number) => (u * model.beton.Ecm) / E;

  it('kątownik pod pionową siłą ucieka w bok: MechClassroom i Hearn P1.6', () => {
    const { d, w: z } = przyklad('NU-MC-katownik');
    const p = wspornik(d('L_m'), [sila('P', 'G', d('L_m'), d('P'))], (q) => { q.przekroj = { ksztalt: 'katowy', bw: 10, h: 100, bf: 100, hf: 10, polka: 'dol', strona: 'prawa', usztywniony: false }; });
    const { model, ugiecie, ugiecieBok } = razem(p);
    const n = model.x.length - 1;
    const [pion, bok] = [przy(d('E'), model, ugiecie[n]!), przy(d('E'), model, ugiecieBok![n]!)];
    zgodne(pion, z['u_pion']!, 0.2);
    zgodne(Math.abs(bok), z['u_bok']!, 0.2);
    zgodne((Math.atan2(Math.abs(bok), pion) * 180) / Math.PI, z['kat_ugiecia']!, 0.2);

    const h = przyklad('NU-HE-P1.6');
    const t = razem(wspornik(h.d('L_m'), [sila('P', 'G', h.d('L_m'), h.d('P'))], (q) => { q.przekroj = { ksztalt: 'katowy', bw: 13, h: 130, bf: 76, hf: 13, polka: 'gora', strona: 'prawa', usztywniony: false }; }));
    const k = t.model.x.length - 1;
    // Źródło zaokrągla I z 4,28 do 4,0 mln mm⁴ i przez to ma ugięcie o 6,7% większe. Na jego liczbach ten sam wzór daje 8,76 mm (-1,1%).
    zgodne(przy(h.d('E'), t.model, Math.hypot(t.ugiecie[k]!, t.ugiecieBok![k]!)), h.w['u_wyp']!, 7);
    const [Ix, Iy, Ixy] = [h.d('I_x'), h.d('I_y'), h.d('I_xy')];
    const { I, Ibok, D } = t.model.geometria;
    const przelicz = (Math.hypot(Iy, Ixy) / (Ix * Iy - Ixy ** 2)) / (Math.hypot(Ibok, D) / (I * Ibok - D * D));
    zgodne(przy(h.d('E'), t.model, Math.hypot(t.ugiecie[k]!, t.ugiecieBok![k]!)) * przelicz, h.w['u_wyp']!, 1.2);
  });

  it('słup z mniejszą siłą w słabszą stronę ugina się w nią bardziej: u = PL³/3EI w każdym kierunku', () => {
    // Structure Bench podaje dwuteownik stalowy. Stosunek ugięć zależy tylko od sił i sztywności, więc sprawdzamy wzór na prostokącie.
    const { model, ugiecie, ugiecieBok } = razem(wspornik(4, [sila('x', 'G', 4, 10), wKierunku(sila('y', 'G', 4, 5), { kat: 90 })], (q) => { q.przekroj = { ksztalt: 'prostokat', b: 200, h: 500 }; }));
    const wzor = (P: number, b: number, h: number) => (P * 1e3 * 4000 ** 3) / (3 * model.beton.Ecm * ((b * h ** 3) / 12));
    zgodne(ugiecie.at(-1)!, wzor(10, 200, 500), 1e-6);
    zgodne(ugiecieBok!.at(-1)!, wzor(5, 500, 200), 1e-6);
    expect(ugiecieBok!.at(-1)!).toBeGreaterThan(ugiecie.at(-1)!);
  });
});

describe('sprzężenie płaszczyzn w przekroju bez osi symetrii', () => {
  const katownik = (p: Projekt) => { p.przekroj = { ksztalt: 'katowy', bw: 300, h: 800, bf: 600, hf: 200, polka: 'dol', strona: 'prawa', usztywniony: false }; };
  const dwa = (zmien: (p: Projekt) => void) => razem(belkaNaPodporach([0, 6, 12], 12, [liniowe('q', 'G', 10, 0, 12)], (p) => { katownik(p); zmien(p); }));

  it('te same podpory w obu kierunkach: momenty jak w zwykłej belce, w bok zero, choć belka ucieka w bok', () => {
    const { model, sily, ugiecieBok } = dwa(() => {});
    zgodne(w(sily.M, model, 6), -(10 * 36) / 8, 1e-6);
    expect(max(sily.bok!.M.map(Math.abs))).toBeLessThan(1e-9);
    expect(max(ugiecieBok!.map(Math.abs))).toBeGreaterThan(0.09);
  });

  it('środkowa podpora nie trzyma w bok: moment nad nią zmienia się tak, jak wynika z warunku zerowego ugięcia', () => {
    const { model, sily, ugiecie, reakcje } = dwa((p) => { p.belka.podpory[1]!.wBok = { przesuw: 'wolny', obrot: 'wolny' }; });
    const { I, Ibok, D } = model.geometria;
    // W bok belka jest swobodna na 12 m i bez obciążenia, więc M_bok = 0, a wygina ją tylko podatność mieszana. W pionie zostaje
    // κ = M·I_bok/(E·W), czyli stała krotność zwykłej, więc moment nad podporą się nie zmienia, a zmienia się samo ugięcie w bok.
    zgodne(w(sily.M, model, 6), -45, 1e-6);
    expect(Math.abs(D)).toBeGreaterThan(0);
    expect(I * Ibok - D * D).toBeGreaterThan(0);
    expect(Math.abs(w(ugiecie, model, 6))).toBeLessThan(1e-9);
    expect(reakcje[1]!.bok).toEqual({ R: 0, M: 0 });
  });

  it('obciążenie w bok i środkowa podpora wolna w bok: zgodność ugięć z niezależnego całkowania obu krzywizn', () => {
    const { model, sily, ugiecie, ugiecieBok } = razem(belkaNaPodporach([0, 6, 12], 12, [liniowe('q', 'G', 10, 0, 12), wKierunku(liniowe('w', 'G', 4, 0, 12), { kat: 90 })], (p) => {
      katownik(p);
      p.belka.podpory[1]!.wBok = { przesuw: 'wolny', obrot: 'wolny' };
    }));
    const { I, Ibok, D } = model.geometria;
    const EW = model.beton.Ecm * (I * Ibok - D * D);
    // Metoda sił po obu płaszczyznach: ugięcie nad środkową podporą to całka z κ razy moment od jednostkowej siły w tym miejscu.
    const jednostkowy = model.x.map((x) => (x <= 6 ? x / 2 : (12 - x) / 2));
    const ugiecieSrodka = (kappa: (i: number) => number) => {
      let s = 0;
      for (let i = 1; i < model.x.length; i++) s += ((model.x[i]! - model.x[i - 1]!) * (kappa(i) * jednostkowy[i]! + kappa(i - 1) * jednostkowy[i - 1]!)) / 2;
      return s * 1e6;
    };
    const pion = ugiecieSrodka((i) => ((sily.M[i]! * Ibok + sily.bok!.M[i]! * D) * 1e6) / EW);
    const bok = ugiecieSrodka((i) => ((sily.bok!.M[i]! * I + sily.M[i]! * D) * 1e6) / EW);
    expect(Math.abs(pion)).toBeLessThan(2e-3 * max(ugiecieBok!));
    zgodne(bok, w(ugiecieBok!, model, 6), 0.1);
    expect(Math.abs(w(ugiecie, model, 6))).toBeLessThan(1e-9);
    // Wpływ jest prawdziwy: sam pion dałby nad podporą -45 kNm.
    expect(Math.abs(w(sily.M, model, 6) + 45)).toBeGreaterThan(5);
  });
});

describe('siła podłużna', () => {
  const N = (P: number, x: number, z: object = {}) => ({ ...sila('N', 'G', x, P), pochylenie: 90, ...z }) as Obciazenie;

  it('trzyma ją pierwsza podpora od lewej, a dalej belka jest wolna', () => {
    const { model, sily, reakcje } = razem(swobodna(6, [N(100, 4)]));
    expect(w(sily.N!, model, 4)).toBeCloseTo(100, 9);
    expect(w(sily.N!, model, 4, true)).toBeCloseTo(0, 9);
    expect(reakcje.map((r) => r.wzdluz)).toEqual([expect.closeTo(100, 9), 0]);
    expect([max(sily.bok!.M.map(Math.abs)), max(sily.M.map(Math.abs))]).toEqual([0, 0]);
  });

  it('między dwiema podporami rozkłada się w stosunku odległości, N_A = P·b/L', () => {
    const { model, sily } = razem(swobodna(6, [N(90, 2)], (p) => { p.belka.podpory[1]!.wiezy.wzdluz = 'zablokowany'; }));
    expect(w(sily.N!, model, 2)).toBeCloseTo(60, 9);
    expect(w(sily.N!, model, 2, true)).toBeCloseTo(-30, 9);
  });

  it('ukośne cięgno: składowe P·cos β i P·sin β, a poza środkiem ciężkości także moment', () => {
    const { model, sily } = razem(wspornik(3, [{ ...sila('S', 'G', 3, 40), pochylenie: 30, wysokosc: 500 } as Obciazenie]));
    expect(sily.N![0]).toBeCloseTo(20, 9);
    // Siła na górnej krawędzi rozciąga górę: M = -P·cos β·L - P·sin β·h/2.
    expect(sily.M[0]).toBeCloseTo(-40 * Math.cos(Math.PI / 6) * 3 - 20 * 0.25, 9);
    expect(w(sily.M, model, 3)).toBeCloseTo(-20 * 0.25, 9);
  });

  it('obciążenie rozłożone wzdłuż: N liniowo, a przyłożone na górze zgina belkę momentem rozłożonym m = n·h/2', () => {
    const o = { ...liniowe('n', 'G', 10, 0, 6), pochylenie: 90, wysokosc: 500 } as Obciazenie;
    const { model, sily, reakcje } = razem(swobodna(6, [o]));
    expect(sily.N![0]).toBeCloseTo(60, 9);
    expect(w(sily.N!, model, 3)).toBeCloseTo(30, 9);
    // M' = V + m, a na obu końcach M = 0, więc V = -m na całej belce i moment nigdzie się nie pojawia.
    expect(max(sily.M.map(Math.abs))).toBeLessThan(1e-9);
    expect(reakcje[0]!.R).toBeCloseTo(-2.5, 9);
    expect(razem(wspornik(3, [{ ...liniowe('n', 'G', 10, 0, 3), pochylenie: 90, wysokosc: 500 } as Obciazenie])).sily.M[0]).toBeCloseTo(-10 * 0.25 * 3, 9);
  });

  it('ogrzana belka między sztywnymi podporami: N = -E·A·α·ΔT, a ochłodzona najwyżej do siły rysującej', () => {
    const t = (dT: number, trzyma: boolean) => {
      const { model, przypadki } = rozwiaz(swobodna(6, [{ id: 't', nazwa: 't', dzialanie: 'temperatura', rodzaj: 'temperatura', roznica: 0, rownomierna: dT }], (p) => { if (trzyma) p.belka.podpory[1]!.wiezy.wzdluz = 'zablokowany'; }));
      return { model, N: przypadki[1]!.sily.N ?? null };
    };
    const { model, N: cieplo } = t(10, true);
    zgodne(cieplo![50]!, -(model.beton.Ecm * 150_000 * 1e-5 * 10) / 1e3, 1e-6);
    zgodne(t(-40, true).N![50]!, (model.beton.fctm * 150_000) / 1e3, 1e-6);
    expect(t(10, false).N).toBeNull();
  });
});

describe('skręcanie i temperatura boczna', () => {
  it('wiatr w połowie wysokości nie skręca prostokąta, a na wysokości barierki skręca: T = P·(y - h/2)', () => {
    const T = (wysokosc?: number) => razem(swobodna(6, [wKierunku(sila('w', 'wiatr', 3, 10), { kat: 90, ...(wysokosc !== undefined && { wysokosc }) })])).reakcje.map((r) => r.T);
    expect(T()).toEqual([0, 0]);
    expect(T(250)).toEqual([0, 0]);
    expect(T(1600)[0]! + T(1600)[1]!).toBeCloseTo(10 * 1.35, 9);
  });

  it.each([
    [{ ksztalt: 'katowy', bw: 250, h: 710, bf: 750, hf: 120, polka: 'gora', strona: 'prawa', usztywniony: false }, 591.4],
    [{ ksztalt: 'teowy', bw: 240, h: 490, bf: 600, hf: 150, polka: 'gora' }, 354.0],
    [{ ksztalt: 'dwuteowy', h: 900, bw: 180, bg: 500, hg: 150, bd: 400, hd: 180, skosG: 60, skosD: 80 }, 526.1],
    [{ ksztalt: 'trapezowy', bg: 500, bd: 200, h: 600 }, 363.7],
    [{ ksztalt: 'skrzynkowy', b: 700, h: 900, tw: 150, tg: 200, td: 120, wspornik: 0 }, 511.0],
  ] as const)('środek ścinania jak w sectionproperties 3.10.2: %o', (przekroj, wzorzec) => {
    expect(Math.abs(geometriaPrzekroju(przekroj).yScinania - wzorzec) / przekroj.h).toBeLessThan(0.005);
  });

  it('przekrój symetryczny względem poziomej osi ma środek ścinania w połowie wysokości', () => {
    for (const p of [{ ksztalt: 'dwuteowy', h: 900, bw: 180, bg: 500, hg: 150, bd: 500, hd: 150, skosG: 0, skosD: 0 }, { ksztalt: 'skrzynkowy', b: 600, h: 800, tw: 150, tg: 120, td: 120, wspornik: 0 }] as const) {
      expect(geometriaPrzekroju(p).yScinania).toBeCloseTo(p.h / 2, 3);
    }
  });

  it('cieplejszy przód wygina belkę ku patrzącemu o αΔT·L²/8b', () => {
    const { model, ugiecieBok, sily } = razem(swobodna(6, [{ id: 't', nazwa: 't', dzialanie: 'temperatura', rodzaj: 'temperatura', roznica: 0, roznicaBok: 12 }]));
    zgodne(w(ugiecieBok!, model, 3), (1e-5 * 12 * 6000 ** 2) / 8 / 300, 1e-6);
    expect(max(sily.bok!.M.map(Math.abs))).toBeLessThan(1e-9);
  });
});

describe('obciążenie w obie strony i obwiednie', () => {
  const wiatr = (obustronne: boolean) => wKierunku(liniowe('w', 'wiatr', 4, 0, 12), { kat: 90, obustronne });
  const dwuprzeslowa = (obustronne: boolean) => {
    const { model, przypadki } = rozwiaz(belkaNaPodporach([0, 6, 12], 12, [liniowe('g', 'G', 10, 0, 12), wiatr(obustronne)]));
    return { model, przypadki, o: obwiednia(model, przypadki) };
  };
  const obwiednia = (model: Model, przypadki: Przypadek[]) => obwiedniaSgn(model, przypadki);

  it('daje symetryczną obwiednię, ale w obu przęsłach naraz wieje z tej samej strony', () => {
    const { model, przypadki, o } = dwuprzeslowa(true);
    const p = model.x.indexOf(6);
    // Oba przęsła obciążone w tę samą stronę: M = -qL²/8 nad podporą. Przeciwne strony dałyby zero, a nie więcej.
    zgodne(o.bok!.Mmin[p]!, (-1.5 * 4 * 36) / 8, 1e-6);
    zgodne(o.bok!.Mmax[p]!, (1.5 * 4 * 36) / 8, 1e-6);
    // W przęśle najgorzej jest, gdy wieje tylko na nie: 0,0957·qL² zamiast 0,0703·qL².
    zgodne(max(o.bok!.Mmax.slice(0, model.x.indexOf(3))), 1.5 * 4 * 36 * (49 / 512), 0.1);
    const r = obwiedniaReakcji(model, przypadki, 'sgn')[1]!;
    zgodne(r.bok!.Rmax, 1.5 * 1.25 * 4 * 6, 1e-6);
    expect(r.bok!.Rmin).toBeCloseTo(-r.bok!.Rmax, 9);
  });

  it('bez tej opcji druga strona nie jest sprawdzana', () => {
    const { o } = dwuprzeslowa(false);
    expect(min(o.bok!.Mmin)).toBeCloseTo((-1.5 * 4 * 36) / 8, 6);
    expect(max(o.bok!.Mmax)).toBeLessThan((1.5 * 4 * 36) / 8);
  });

  it('suwnica pcha szynę na zmianę w obie strony i skręca belkę ramieniem do środka ścinania', () => {
    const o: Obciazenie = { id: 's', nazwa: 's', dzialanie: 'suwnica', rodzaj: 'pojazd', x: 3, osie: [{ dx: 0, P: 80 }], przejazd: false, poziome: { H: 8, ramie: 150 } };
    const { model, przypadki } = rozwiaz(swobodna(6, [o]));
    const sgn = obwiednia(model, przypadki);
    const i = model.x.indexOf(3);
    zgodne(sgn.bok!.Mmax[i]!, (1.5 * 8 * 6) / 4, 1e-6);
    expect(sgn.bok!.Mmin[i]).toBeCloseTo(-sgn.bok!.Mmax[i]!, 9);
    zgodne(max(sgn.Tmax), (1.5 * 8 * (0.25 + 0.15)) / 2, 1e-6);
    zgodne(sgn.Mmax[i]!, (1.5 * 80 * 6) / 4, 1e-6);
  });
});

describe('belka trzymana przez strop i belka, której nic nie trzyma', () => {
  it('strop bierze całą siłę boczną, a w belce zostaje skręcanie', () => {
    const w1 = analizuj(swobodna(6, [liniowe('g', 'G', 5, 0, 6), wKierunku(liniowe('w', 'wiatr', 2, 0, 6), { kat: 90, wysokosc: 750, obustronne: true })], (p) => { p.belka.stezonaZBoku = true; }));
    if (!w1.ok) throw new Error('statyka');
    expect(w1.analiza.sgn.bok).toBeNull();
    expect(w1.analiza.strop).toEqual({ q: expect.closeTo(1.5 * 2, 9), P: 0 });
    zgodne(max(w1.analiza.sgn.Tmax), (1.5 * 2 * 0.5 * 6) / 2, 1e-6);
    expect(w1.analiza.uwagi.some((u) => /Strop trzyma belkę z boku.*3,0 kN\/m/.test(u.tresc))).toBe(true);
  });

  it('bez podparcia w bok albo wzdłuż wynikiem jest zdanie, a nie wyjątek', () => {
    const bezBoku = analizuj(swobodna(6, [wKierunku(sila('w', 'G', 3, 5), { kat: 90 })], (p) => { p.belka.podpory[1]!.wBok = { przesuw: 'wolny', obrot: 'wolny' }; }));
    const bezWzdluz = analizuj(swobodna(6, [wKierunku(sila('n', 'G', 3, 5), { pochylenie: 90 })], (p) => { p.belka.podpory[0]!.wiezy.wzdluz = 'wolny'; }));
    expect([bezBoku.ok, bezWzdluz.ok]).toEqual([false, false]);
    if (!bezBoku.ok && !bezWzdluz.ok) expect([bezBoku.uwagi[0]!.tresc, bezWzdluz.uwagi[0]!.tresc].join(' ')).toMatch(/przesunie się w bok.*przesunie się wzdłuż/);
  });
});
