import { describe, expect, it } from 'vitest';
import {
  nowyProjekt, przypadkiPodstawowe, rozwiazZeSztywnoscia, zbudujModel, type Projekt, type Proba,
} from '../src/index.ts';
import { krzywaMK } from '../src/nieliniowa/krzywa-mk.ts';
import { proba, type OpcjeProby } from '../src/nieliniowa/proba.ts';

const zbadaj = (projekt: Projekt, materialy: OpcjeProby['materialy'] = 'srednie'): Proba => {
  const w = proba(projekt, { materialy });
  if (!w.ok) throw new Error(w.powod);
  return w.proba;
};
const powod = (projekt: Projekt): string => {
  const w = proba(projekt, { materialy: 'srednie' });
  if (w.ok) throw new Error('próba się udała');
  return w.powod;
};
const zdarzenie = (p: Proba, rodzaj: Proba['postac']) => p.zdarzenia.find((z) => z.rodzaj === rodzaj);

/** Siła P w środku belki 6 m, strzemiona gęste, żeby decydowało zginanie. */
function silaWSrodku(P = 100): Projekt {
  const p = nowyProjekt();
  p.obciazenia = [{ id: 'P', nazwa: 'P', dzialanie: 'A', rodzaj: 'sila', x: 3, P, mimosrod: 0 }];
  p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 6, srednica: 10, ramiona: 2, rozstaw: 100 }];
  return p;
}

/** Dwa równe przęsła po 6 m pod obciążeniem równomiernym. */
function dwaPrzesla(): Projekt {
  const p = nowyProjekt();
  p.belka.dlugosc = 12;
  p.belka.podpory.push({ ...p.belka.podpory[1]!, id: 'C', x: 12 });
  p.zbrojenie.prety = [
    { id: 'd', polozenie: 'dol', warstwa: 1, liczba: 4, srednica: 20, odX: 0, doX: 12 },
    { id: 'g', polozenie: 'gora', warstwa: 1, liczba: 3, srednica: 16, odX: 0, doX: 12 },
  ];
  p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 12, srednica: 10, ramiona: 2, rozstaw: 100 }];
  p.obciazenia = [{ id: 'q', nazwa: 'q', dzialanie: 'A', rodzaj: 'liniowe', x1: 0, x2: 12, q1: 20, q2: 20, mimosrod: 0 }];
  return p;
}

describe('próba belki swobodnie podpartej', () => {
  it('siła niszcząca wynika z nośności przekroju: P = 4(Mu - Mg)/L', () => {
    const projekt = silaWSrodku();
    const model = zbudujModel(projekt);
    for (const materialy of ['srednie', 'obliczeniowe'] as const) {
      const { Mu, Mcr, My } = krzywaMK(model, model.sekcje[0]!, 'dol', materialy);
      // Ciężar własny 3,75 kN/m działa od początku i nie rośnie.
      const Mg = (3.75 * 36) / 8;
      const mnoznik = (M: number) => (4 * (M - Mg)) / 6 / 100;
      const p = zbadaj(projekt, materialy);
      expect(p.mnoznikGraniczny / mnoznik(Mu)).toBeCloseTo(1, 3);
      expect(zdarzenie(p, 'zarysowanie')!.mnoznik).toBeCloseTo(mnoznik(Mcr), 5);
      expect(zdarzenie(p, 'uplastycznienie')!.mnoznik).toBeCloseTo(mnoznik(My!), 5);
      expect(p.postac).toBe('zmiazdzenie');
      expect(p.zdarzenia.every((z) => z.rodzaj !== 'scinanie')).toBe(true);
      expect(zdarzenie(p, 'zmiazdzenie')!.x).toBe(3);
    }
  });

  it('dwa razy większe obciążenie daje dwa razy mniejszy mnożnik i ten sam przebieg', () => {
    const [a, b] = [zbadaj(silaWSrodku(100)), zbadaj(silaWSrodku(200))];
    expect(b.mnoznikGraniczny).toBeCloseTo(a.mnoznikGraniczny / 2, 5);
    expect(b.zdarzenia.map((z) => z.opis)).toEqual(a.zdarzenia.map((z) => z.opis));
  });

  it('kroki idą od samego ciężaru do zniszczenia, ugięcie rośnie, a rysy nie znikają', () => {
    for (const projekt of [nowyProjekt(), silaWSrodku(), dwaPrzesla()]) {
      const p = zbadaj(projekt);
      expect(p.kroki.length).toBeGreaterThanOrEqual(40);
      expect(p.kroki.length).toBeLessThanOrEqual(80);
      expect(p.kroki[0]!.mnoznik).toBe(0);
      expect(p.kroki.at(-1)!.mnoznik).toBe(p.mnoznikGraniczny);
      p.kroki.slice(1).forEach((k, i) => {
        const poprzedni = p.kroki[i]!;
        expect(k.mnoznik).toBeGreaterThan(poprzedni.mnoznik);
        expect(k.ugiecieMax).toBeGreaterThan(poprzedni.ugiecieMax * (1 - 1e-6));
        poprzedni.pola.zarysowany.forEach((rysa, s) => { if (rysa) expect(k.pola.zarysowany[s]).toBeGreaterThan(0); });
      });
      for (const z of p.zdarzenia) expect(p.kroki[z.krok]!.mnoznik).toBeCloseTo(z.mnoznik, 9);
      expect(p.zdarzenia.map((z) => z.mnoznik)).toEqual(p.zdarzenia.map((z) => z.mnoznik).sort((a, b) => a - b));
    }
  });

  it('za mało prętów: belka pęka i od razu traci nośność', () => {
    const projekt = silaWSrodku();
    projekt.zbrojenie.prety = [{ id: 'd', polozenie: 'dol', warstwa: 1, liczba: 2, srednica: 6, odX: 0, doX: 6 }];
    const p = zbadaj(projekt);
    expect(p.postac).toBe('zerwaniePreta');
    expect(zdarzenie(p, 'zarysowanie')!.mnoznik).toBeCloseTo(p.mnoznikGraniczny, 6);
    expect(zdarzenie(p, 'uplastycznienie')).toBeUndefined();
  });

  it('za dużo prętów: miażdży się beton, a stal nie płynie', () => {
    const projekt = silaWSrodku();
    projekt.przekroj = { ksztalt: 'prostokat', b: 500, h: 500 };
    projekt.zbrojenie.prety = [1, 2, 3].map((warstwa) => ({ id: `d${warstwa}`, polozenie: 'dol', warstwa, liczba: 7, srednica: 32, odX: 0, doX: 6 }));
    projekt.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 6, srednica: 16, ramiona: 6, rozstaw: 60 }];
    const p = zbadaj(projekt);
    expect(p.postac).toBe('zmiazdzenie');
    expect(zdarzenie(p, 'uplastycznienie')).toBeUndefined();
  });

  it('bez strzemion belkę niszczy rysa ukośna tam, gdzie V najwcześniej osiąga średnią z trzech wzorów', () => {
    const projekt = nowyProjekt();
    projekt.zbrojenie.strzemiona = [];
    const p = zbadaj(projekt);
    expect(p.postac).toBe('scinanie');
    // d = 500 - 25 - 10 = 465 mm (bez strzemienia), As = 1256,6 mm², fcm = 38 MPa, D = 16 mm, więc d_dg = 32 mm.
    // Nośność maleje z M/V, a siła z odległością od podpory, więc szukamy przekroju, który ustępuje pierwszy.
    const d = 0.465;
    const ro = (400 * Math.PI) / (300 * 465);
    const VRc = (x: number) => {
      const acs = Math.max((3 * x - x ** 2 / 2) / (3 - x), d);
      const av = Math.min(Math.sqrt((acs / 4) * d), d);
      const a = acs + d;
      const norma2023 = 0.66 * Math.cbrt(100 * ro * 38 * (32 / (av * 1000))) * 0.9;
      const niwa = 0.2 * Math.cbrt(100 * ro * 38) * (1 / d) ** 0.25 * (0.75 + (1.4 * d) / a);
      // 38 MPa = 5511,5 psi, 16 mm = 0,6299 cala, 465 mm = 18,307 cala, więc d0 = 3800·√0,6299/5511,5^(2/3) = 9,666 cala.
      const bazant = (13.3 * ro ** (3 / 8) * (1 + d / a) * Math.sqrt(5511.5 / (1 + 18.307 / 9.666))) / 145.04;
      return Math.cbrt(norma2023 * niwa * bazant) * 300 * d;
    };
    const przekroje = Array.from({ length: 200 }, (_, i) => 0.125 + d + i * 0.01).filter((x) => x < 2.8);
    const q = (x: number) => VRc(x) / (3 - x);
    const x = przekroje.reduce((m, v) => (q(v) < q(m) ? v : m));
    expect(p.mnoznikGraniczny).toBeCloseTo((q(x) - 3.75) / 22, 2);
    expect(Math.min(zdarzenie(p, 'scinanie')!.x, 6 - zdarzenie(p, 'scinanie')!.x)).toBeCloseTo(x, 1);
  });

  it('skręcanie bez strzemion ukręca belkę', () => {
    const projekt = silaWSrodku();
    projekt.zbrojenie.strzemiona = [];
    projekt.obciazenia = [{ id: 'T', nazwa: 'T', dzialanie: 'A', rodzaj: 'skrecajacy', x: 3, T: 20 }];
    expect(zbadaj(projekt).postac).toBe('skrecanie');
  });
});

describe('próba belki ciągłej', () => {
  it('momenty z redystrybucją są tymi, które daje sztywność sieczna w solverze statyki', () => {
    const projekt = dwaPrzesla();
    const model = zbudujModel(projekt);
    const przypadki = przypadkiPodstawowe(model);
    if (!przypadki.ok) throw new Error(przypadki.blad.opis);
    const p = zbadaj(projekt);
    for (const krok of [5, 25, 45, p.kroki.length - 1].map((i) => p.kroki[i]!)) {
      const { sily: { M }, krzywizna } = krok.pola;
      // Przy M bliskim zera iloraz traci sens, ale tam sztywność prawie nie wpływa na momenty.
      const EI = M.map((m, i) => (Math.abs(m) > 1e-6 ? m / krzywizna[i]! : 1e5));
      const wspolczynniki = przypadki.wartosc.map((x) => (x.idObciazenia === 'q' ? krok.mnoznik : 1));
      const sieczna = rozwiazZeSztywnoscia(model, wspolczynniki, EI);
      if (!sieczna.ok) throw new Error(sieczna.blad.opis);
      const Mmax = M.reduce((a, m) => Math.max(a, Math.abs(m)), 0);
      // Różnica bierze się z tego, że solver interpoluje między stacjami podatność, a próba krzywiznę.
      M.forEach((m, i) => expect(Math.abs(sieczna.wartosc.sily.M[i]! - m) / Mmax).toBeLessThan(0.015));
      const ugiecieSieczne = sieczna.wartosc.ugiecie.reduce((a, w) => Math.max(a, Math.abs(w)), 0);
      // Solver zna tylko zginanie, a próba dodaje odkształcenia postaciowe: przy L/h = 12 kilka procent.
      expect(krok.ugiecieMax / ugiecieSieczne).toBeGreaterThan(1);
      expect(krok.ugiecieMax / ugiecieSieczne).toBeLessThan(1.08);
    }
  });

  it('gdy górne pręty płyną nad podporą, belka niesie dalej, aż płyną też w przęśle', () => {
    const projekt = dwaPrzesla();
    const model = zbudujModel(projekt);
    const p = zbadaj(projekt);
    const gora = zdarzenie(p, 'uplastycznienieGora')!;
    const dol = zdarzenie(p, 'uplastycznienie')!;
    expect(gora.x).toBe(6);
    expect(gora.mnoznik).toBeLessThan(dol.mnoznik);
    // Sprężyście moment nad podporą to qL²/8, a w przęśle 9qL²/128. Na końcu te proporcje są odwrócone.
    const M = p.kroki.at(-1)!.pola.sily.M;
    const [podpora, przeslo] = [Math.min(...M), Math.max(...M)];
    expect(-podpora / krzywaMK(model, model.sekcje[0]!, 'gora', 'srednie').Mu).toBeCloseTo(1, 2);
    expect(przeslo).toBeGreaterThan(krzywaMK(model, model.sekcje[0]!, 'dol', 'srednie').My!);
    // Równowaga przęsła: moment w środku to qL²/8 pomniejszone o połowę podporowego.
    const q = 3.75 + 20 * p.mnoznikGraniczny;
    const srodek = p.x.indexOf(3);
    expect(M[srodek]).toBeCloseTo((q * 36) / 8 + podpora / 2, 6);
  });

  it('osiadanie podpory działa od początku i przyspiesza rysę, ale nie zmienia nośności ciągliwej belki', () => {
    const bez = zbadaj(dwaPrzesla());
    const osiadla = dwaPrzesla();
    osiadla.belka.podpory[0]!.osiadanie = 5;
    const z = zbadaj(osiadla);
    expect(zdarzenie(z, 'zarysowanie')!.mnoznik).toBeLessThan(zdarzenie(bez, 'zarysowanie')!.mnoznik);
    expect(Math.abs(z.mnoznikGraniczny / bez.mnoznikGraniczny - 1)).toBeLessThan(0.05);
  });
});

describe('belki, których nie da się zbadać', () => {
  it('podaje powód zamiast wyjątku', () => {
    const bezObciazen = nowyProjekt();
    bezObciazen.obciazenia = [];
    expect(powod(bezObciazen)).toMatch(/nie ma czego zwiększać/);

    const mechanizm = nowyProjekt();
    mechanizm.belka.podpory = [mechanizm.belka.podpory[0]!];
    expect(powod(mechanizm)).toMatch(/obróci się/);

    const zaSlaba = nowyProjekt();
    zaSlaba.belka.dlugosc = 14;
    zaSlaba.belka.podpory[1]!.x = 14;
    zaSlaba.zbrojenie.prety = [];
    expect(powod(zaSlaba)).toMatch(/własnego ciężaru/);
  });
});
