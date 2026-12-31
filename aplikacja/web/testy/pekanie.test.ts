import { describe, expect, it } from 'vitest';
import { gdzieIDlaczego, nowyProjekt, probaModelu, projektStartowy, PRZEKROJE_DOMYSLNE, PRZYKLADY, ruchZniszczenia, zbudujModel, type Obciazenie, type Projekt, type RysaProby } from '@strzemie/silnik';
import { obciazenieTeraz, razem, wytrzymala } from '../src/proba/slowa.ts';
import { przyMnozniku, przystankiProby } from '../src/proba/zdarzenia.ts';
import { rosnaceObciazenie, rozstawWyposazenie } from '../src/scena/obciazenia.ts';
import { przerwyBelki } from '../src/scena/podpory.ts';
import { KOLUMNY } from '../src/scena/pola.ts';
import { siatkiRozpadu } from '../src/scena/rozpad-siatki.ts';
import { ksztaltUkosnej, lamaneRysy, rysyBelki, rysyZProby } from '../src/scena/rysy.ts';
import { CALE_DOJSCIE, NAJWOLNIEJ, osCzasu, trzyChwile, utworzPokaz } from '../src/stan/pokaz.ts';
import { probaPodCiezarem } from '../src/stan/wlasny-ciezar.ts';
import { zdanieKoncowe } from '../src/stan/zniszczenie.ts';
import { PRZYKLADY_ZE_STUDIOW } from '../src/przyklady/ze-studiow.ts';

const sila = (x: number, P: number) => ({ id: `P${x}`, nazwa: 'P', dzialanie: 'A' as const, rodzaj: 'sila' as const, x, P, mimosrod: 0 });

function zniszcz(zmien: (p: Projekt) => void, projekt = nowyProjekt()) {
  zmien(projekt);
  const model = zbudujModel(projekt);
  const w = probaModelu(model, { materialy: 'srednie' });
  if (!w.ok) throw new Error(w.powod);
  const przebieg = ruchZniszczenia(model, w.proba);
  return { model, proba: w.proba, przebieg, siatki: siatkiRozpadu(model, przebieg) };
}
const bezStrzemion = zniszcz((p) => { p.zbrojenie.strzemiona = []; p.zbrojenie.prety[0]!.srednica = 25; p.obciazenia = [sila(1.6, 100)]; });
const zgieta = zniszcz(() => {});

describe('pokaz pękania', () => {
  it('zwalnia najwyżej dziesięć razy, a kruche pęknięcie właśnie tyle', () => {
    const krucha = osCzasu(bezStrzemion.przebieg);
    const tempo = (t: number) => (krucha.wyswietlany(t + 0.004) - krucha.wyswietlany(t)) / 0.004;
    expect(tempo(0.004)).toBeGreaterThan(8);
    for (let t = 0; t < bezStrzemion.przebieg.czas - 0.01; t += 0.01) {
      expect(tempo(t)).toBeGreaterThan(0.999);
      expect(tempo(t)).toBeLessThan(NAJWOLNIEJ + 1e-6);
    }
    // Prawdziwe załamanie trwa ułamek sekundy, a pokaz od 2 do 4 sekund.
    expect(krucha.dlugosc).toBeGreaterThan(1.5);
    expect(krucha.dlugosc).toBeLessThan(4);
  });
  it('gra od rosnącego obciążenia do bezruchu i zawsze zatrzymuje się na końcu', () => {
    const p = utworzPokaz(bezStrzemion);
    let [poprzedni, klatki] = [-Infinity, 0];
    p.graj();
    let bylaChwilaZero = false;
    while (p.gra) {
      p.krok(1 / 60);
      expect(p.t).toBeGreaterThanOrEqual(poprzedni);
      bylaChwilaZero ||= p.t === 0;
      poprzedni = p.t;
      klatki++;
    }
    expect(p.t).toBe(bezStrzemion.przebieg.czas);
    expect(p.miejsce).toBe(1);
    expect(bylaChwilaZero).toBe(true);
    expect(klatki / 60).toBeLessThan(5);
  });
  it('zatrzymany stoi, a wznowiony rusza z tego samego miejsca', () => {
    const p = utworzPokaz(bezStrzemion);
    p.graj();
    for (let i = 0; i < 80; i++) p.krok(1 / 60);
    p.stoj();
    const { t } = p;
    p.krok(1);
    expect(p.t).toBe(t);
    p.graj();
    p.krok(1 / 60);
    expect(p.t).toBeGreaterThan(t);
    expect(p.t - t).toBeLessThan(1 / 60 + 1e-9);
  });
  it('miejsce na suwaku i chwila to ta sama rzecz zapisana na dwa sposoby', () => {
    const p = utworzPokaz(zgieta, CALE_DOJSCIE);
    for (const s of [0, 0.2, 0.69, 0.75, 0.9, 1]) {
      p.ustawMiejsce(s);
      expect(p.miejsce).toBeCloseTo(s, 6);
      expect(p.gra).toBe(false);
    }
    p.ustaw(p.chwilaObciazenia(0.4));
    expect(p.udzial).toBeCloseTo(0.4, 9);
    // Na belce obciążenie zwalnia przed pęknięciem, więc zamiana w drugą stronę jest inna.
    const krotki = utworzPokaz(zgieta);
    krotki.ustaw(krotki.chwilaObciazenia(0.8));
    expect(krotki.udzial).toBeCloseTo(0.8, 9);
  });
  it('w próbie zwalnia przy przystankach, a poza nimi obciążenie rośnie równo', () => {
    const p = utworzPokaz(zgieta, { ...CALE_DOJSCIE, przystanki: [0.5, 1] });
    const tempo = (udzial: number) => {
      p.ustaw(p.chwilaObciazenia(udzial));
      const { t } = p;
      p.graj();
      p.krok(1 / 60);
      return (p.t - t) * 60;
    };
    expect(tempo(0.2)).toBeCloseTo(1, 9);
    expect(tempo(0.4)).toBeCloseTo(1, 9);
    expect(tempo(0.5)).toBeLessThan(0.25);
    p.odPoczatku();
    let klatki = 0;
    while (p.t < 0) { p.krok(1 / 60); klatki++; }
    expect(klatki / 60).toBeGreaterThan(CALE_DOJSCIE.czas);
    expect(klatki / 60).toBeLessThan(1.5 * CALE_DOJSCIE.czas);
  });
  it('bez ruchu pokazuje trzy różne chwile: przed, w trakcie, zanim belka uderzy, i po', () => {
    const [przed, wTrakcie, po] = trzyChwile(bezStrzemion.przebieg);
    const uderzenie = bezStrzemion.przebieg.chwile.find((c) => c.rodzaj === 'uderzenie')!.t;
    expect(przed).toBeLessThan(0);
    expect(wTrakcie).toBeGreaterThan(0);
    expect(wTrakcie).toBeLessThan(uderzenie);
    expect(po).toBe(bezStrzemion.przebieg.czas);
  });
});

describe('zdanie po pęknięciu', () => {
  const z = (x: number | null, q = bezStrzemion) => zdanieKoncowe(q.model, q, x).replaceAll('\u202f', ' ');
  it('mówi gdzie i dlaczego, a obok tego, co ktoś zgadł', () => {
    expect(z(null)).toMatch(/^Pękła w \d,\d\d m, bo tam siła ścina belkę, a strzemion nie ma\.$/);
    expect(z(5)).toMatch(/^Twój wybór: 5,00 m\. Pękła w /);
  });
  it('nie mówi, że ktoś się pomylił, gdy o miejscu decydował przypadek', () => {
    const dwieSily = zniszcz((p) => { p.obciazenia = [sila(2, 100), sila(4, 100)]; p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 6, srednica: 10, ramiona: 2, rozstaw: 80 }]; });
    expect(z(2.2, dwieSily)).toMatch(/^Twój wybór: 2,20 m\. Mogła pęknąć także tutaj, a pękła w /);
  });
  it('przy utwierdzeniu nazywa ścianę zamiast zera', () => {
    expect(z(null, zniszcz(() => {}, structuredClone(PRZYKLADY.find((p) => p.id === 'B4')!.projekt)))).toMatch(/^Pękła przy ścianie, bo /);
  });
});

it.each(PRZYKLADY_ZE_STUDIOW.map((p) => [p.id, p.projekt] as const))('%s: zdanie bez filmu wskazuje to samo miejsce i ten sam powód co film', (_, projekt) => {
  const model = zbudujModel(projekt);
  const w = probaModelu(model, { materialy: 'srednie' });

  if (!w.ok) return;
  const { x, mechanizm } = ruchZniszczenia(model, w.proba);
  expect(gdzieIDlaczego(model, w.proba)).toEqual({ x, mechanizm });
});

describe('rysy', () => {
  const siatka = (zmien: (p: Projekt) => void) => {
    const { model, proba } = zniszcz(zmien);
    return { model, proba, rysy: rysyBelki(model, proba.rysy) };
  };
  it('na przemian długie i krótkie w równych odstępach, na całej długości belki', () => {
    const { rysy } = siatka((p) => { p.nazwa = 'rozstaw'; });
    const dol = rysy.filter((r) => r.strona === 'dol' && (r.rodzaj === 'glowna' || r.rodzaj === 'krotka'));
    const s = dol[1]!.x - dol[0]!.x;
    expect(dol[0]!.x).toBeLessThan(1.4 * s);
    expect(dol.at(-1)!.x).toBeGreaterThan(6 - 1.4 * s);
    dol.slice(1).forEach((r, i) => {
      expect(r.x - dol[i]!.x).toBeCloseTo(s, 6);
      expect(r.rodzaj).not.toBe(dol[i]!.rodzaj);
    });
  });
  it('zmiana i przesunięcie siły nie rusza żadnej rysy od zginania', () => {
    const dol = (rysy: ReturnType<typeof rysyBelki>) => rysy.filter((r) => r.strona === 'dol' && r.rodzaj === 'glowna').map((r) => r.x);
    const ta = (P: number, x: number) => (p: Projekt) => { p.zbrojenie.otulina = 31; p.obciazenia = [sila(x, P)]; };
    const przed = dol(siatka(ta(80, 3)).rysy);
    expect(przed.length).toBeGreaterThan(5);
    expect(dol(siatka(ta(130, 3)).rysy)).toEqual(przed);
    expect(dol(siatka(ta(130, 1.2)).rysy)).toEqual(przed);
  });
  it('ukośna jest najbardziej stroma w środku i kończy się na prętach, a nie na spodzie', () => {
    const { model } = bezStrzemion;
    const yPretow = 0.045;
    const x = ksztaltUkosnej(model.geometria, 'dol', yPretow, false);
    const nachylenie = (y: number) => (x(y + 0.001) - x(y - 0.001)) / 0.002;
    expect(x(0.25)).toBeCloseTo(0, 9);
    expect((Math.atan(1 / nachylenie(0.2475)) * 180) / Math.PI).toBeCloseTo(41, 0);
    expect(nachylenie(0.06)).toBeGreaterThan(1.8 * nachylenie(0.2475));
    expect(nachylenie(0.43)).toBeGreaterThan(1.8 * nachylenie(0.2475));
    const najnizej = Math.min(...lamaneRysy(model, { x: 1.1, strona: 'dol', rodzaj: 'ukosna' }, 0).flatMap((l) => l.punkty.map((q) => q.y)));
    expect(najnizej).toBeGreaterThan(0.03);
  });
  it('w górnej półce teownika ukośna rysa spłaszcza się do 18 stopni', () => {
    const { geometria } = zbudujModel({ ...nowyProjekt(), przekroj: PRZEKROJE_DOMYSLNE.teowy });
    const x = ksztaltUkosnej(geometria, 'dol', 0.05, true);
    const podPolka = geometria.polki.find((p) => p.strona === 'gora')!.y0 / 1000;
    const y = (podPolka + 0.9 * (geometria.h / 1000)) / 2;
    expect((Math.atan(0.002 / (x(y + 0.001) - x(y - 0.001))) * 180) / Math.PI).toBeCloseTo(18, 0);
  });
  it.each(['prostokat', 'teowy', 'skrzynkowy', 'katowy'] as const)('%s: spirala przechodzi przez wszystkie ścianki bez przerwy, pod 45 stopni', (ksztalt) => {
    const model = zbudujModel({ ...nowyProjekt(), przekroj: PRZEKROJE_DOMYSLNE[ksztalt] });
    const lamane = lamaneRysy(model, { x: 3, strona: 'dol', rodzaj: 'spiralna' }, 0);
    const konce = lamane.map((l) => [l.punkty[0]!, l.punkty.at(-1)!] as const);
    const blisko = (a: { dx: number; y: number; z: number }, b: typeof a) => Math.hypot(a.dx - b.dx, a.y - b.y, a.z - b.z) < 1e-9;
    // Każdy koniec styka się z początkiem następnej ściany. Tylko dwa końce całego zwoju są wolne i leżą w tym samym miejscu przekroju.
    const wolne = konce.filter(([, k]) => !konce.some(([p]) => blisko(k, p)));
    expect(wolne).toHaveLength(1);
    const poczatek = konce.find(([p]) => !konce.some(([, k]) => blisko(k, p)))![0];
    expect(wolne[0]![1].y).toBeCloseTo(poczatek.y, 9);
    expect(wolne[0]![1].z).toBeCloseTo(poczatek.z, 9);
    for (const { punkty } of lamane) {
      const [a, b] = [punkty[0]!, punkty.at(-1)!];
      expect(b.dx - a.dx).toBeCloseTo(Math.hypot(b.y - a.y, b.z - a.z), 9);
    }
  });
  describe('spirala przy utwierdzeniu', () => {
    const { model, proba } = zniszcz((p) => { Object.assign(p, structuredClone(PRZYKLADY.find((q) => q.id === 'B3')!.projekt)); });
    const spirale = rysyBelki(model, proba.rysy, proba.kroki.at(-1)!.pola.sily).filter((r) => r.rodzaj === 'spiralna');
    it('jest bardziej stroma tam, gdzie zginanie rozciąga beton', () => {
      // Ręcznie, w x = 0,32 m: M = -37,1 kNm, T = 43,1 kNm. Góra: σ = 37,1·0,25/0,003125 = 2,97 MPa, τ = 43,1/15,71 = 2,74 MPa,
      // więc rysa stoi pod 90° - atan(2·2,74/2,97)/2 = 59°. W połowie wysokości zginanie nie działa i zostaje 45°.
      const kat = (naWysokosci: (y: number) => boolean) => {
        const katy = spirale.flatMap((r, nr) => lamaneRysy(model, r, nr).flatMap(({ punkty }) => punkty.slice(1).flatMap((q, k) => {
          const a = punkty[k]!;
          return Math.abs(r.x + (q.dx + a.dx) / 2 - 0.32) < 0.04 && naWysokosci(q.y) && naWysokosci(a.y) ? [(Math.atan2(Math.hypot(q.y - a.y, q.z - a.z), Math.abs(q.dx - a.dx)) * 180) / Math.PI] : [];
        })));
        expect(katy.length).toBeGreaterThan(0);
        return katy.reduce((s, v) => s + v, 0) / katy.length;
      };
      expect(Math.abs(kat((y) => y > 0.4999) - 59)).toBeLessThan(2);
      expect(Math.abs(kat((y) => Math.abs(y - 0.25) < 0.03) - 45)).toBeLessThan(2.5);
    });
    it('na tylnej ścianie każdy zwój przechodzi w następny', () => {
      const lewe = spirale.filter((r) => r.x < 1.2);
      const konce = lewe.map((r) => r.x + r.zwoj!.at(-1)!);
      const poczatki = spirale.map((r) => r.x + r.zwoj![0]!);
      const w = konce.filter((x) => x < 1.2);
      expect(w.length).toBeGreaterThan(1);
      for (const x of w) expect(Math.min(...poczatki.map((q) => Math.abs(q - x)))).toBeLessThan(0.012);
    });
  });
  it('od zginania obiega spód i boki, a na krawędziach się nie rozchodzi', () => {
    const lamane = lamaneRysy(zgieta.model, { x: 3, strona: 'dol', rodzaj: 'glowna' }, 5);
    const naKrawedzi = (y: number, z: number) => lamane.flatMap((l) => l.punkty).filter((q) => Math.abs(q.y - y) < 1e-9 && Math.abs(q.z - z) < 1e-9).map((q) => q.dx);
    const [a, b] = naKrawedzi(0, 0.15);
    expect(a).toBeCloseTo(b!, 9);
    expect(lamane.some((l) => l.punkty.every((q) => q.y > 0.499))).toBe(false);
  });
  it('dopóki próba się liczy, scena ma rysy z poprzedniej belki', () => {
    const { model, proba } = zniszcz(() => {});

    expect(rysyZProby(model, null)).toEqual(rysyBelki(model, null));
    expect(rysyZProby(model, proba)).toEqual(rysyBelki(model, proba.rysy, proba.kroki.at(-1)?.pola.sily));
  });

  it('dopóki nowa próba się liczy, zostają rysy z poprzedniej belki, ale nie poza jej końcem', () => {
    siatka((p) => { p.nazwa = 'dluga'; });
    const krotka = zbudujModel({ ...nowyProjekt(), belka: { ...nowyProjekt().belka, dlugosc: 3, podpory: nowyProjekt().belka.podpory.map((q, i) => ({ ...q, x: 3 * i })) } });
    const rysy = rysyBelki(krotka, null);
    expect(rysy.length).toBeGreaterThan(0);
    expect(rysy.every((r) => r.x <= 3)).toBe(true);
  });
  it('rysę ukośną bez strzemion zawsze bierze z bieżącej próby', () => {
    const jedna = (x: number): RysaProby[] => [{ x, strona: 'dol', rodzaj: 'ukosna', pochylenie: 1, mnoznik: 1 }];
    const { model } = bezStrzemion;
    rysyBelki(model, jedna(1.1));
    expect(rysyBelki(model, jedna(4.2)).filter((r) => r.rodzaj === 'ukosna').map((r) => r.x)).toEqual([4.2]);
  });
});

describe('przystanki próby', () => {
  it('są najwyżej trzy: pierwsza rysa, płynięcie i pęknięcie, a ugięcie rośnie razem z obciążeniem', () => {
    const p = przystankiProby(zgieta.proba);
    expect(p.map((q) => q.nazwa)).toEqual(['Pierwsza rysa', 'Pręty płyną', 'Pęka']);
    expect(p.at(-1)!.mnoznik).toBe(zgieta.proba.mnoznikGraniczny);
    p.slice(1).forEach((q, i) => {
      expect(q.mnoznik).toBeGreaterThan(p[i]!.mnoznik);
      expect(q.ugiecie).toBeGreaterThanOrEqual(p[i]!.ugiecie);
    });
    // Bez strzemion pręty nie zdążą popłynąć, a rysa ukośna nie jest już pierwszą.
    expect(przystankiProby(bezStrzemion.proba).map((q) => q.nazwa)).toEqual(['Pierwsza rysa', 'Pęka']);
  });
  it('między krokami liczy liniowo, a poza próbą trzyma się jej końców', () => {
    const { kroki } = zgieta.proba;
    const w = (m: number) => przyMnozniku(zgieta.proba, m, (k) => k.mnoznik);
    expect(w((kroki[3]!.mnoznik + kroki[4]!.mnoznik) / 2)).toBeCloseTo((kroki[3]!.mnoznik + kroki[4]!.mnoznik) / 2, 9);
    expect(w(-1)).toBe(kroki[0]!.mnoznik);
    expect(w(1e9)).toBeCloseTo(kroki.at(-1)!.mnoznik, 9);
  });
});

describe('obciążenie w próbie', () => {
  const startowa = projektStartowy();
  const zwykle = (tekst: string) => tekst.replaceAll('\u202f', ' ');
  it('sumuje to, co wpisał użytkownik, a gdy jednej liczby nie ma, mówi procentem', () => {
    // 8 i 10 kN/m na 6 m i 30 kN: 48 + 60 + 30.
    expect(razem(startowa)).toBe(138);
    const moment: Obciazenie = { id: 'm', nazwa: 'M', dzialanie: 'G', rodzaj: 'moment', x: 3, M: 20 };
    expect(razem({ ...startowa, obciazenia: [...startowa.obciazenia, moment] })).toBeNull();
    expect(razem({ ...startowa, obciazenia: [sila(2, 30), sila(4, -10)] })).toBeNull();
    expect(obciazenieTeraz(0, 138)).toEqual(['Belka bez obciążenia', '']);
    expect(obciazenieTeraz(0.5, 138).map(zwykle)).toEqual(['Obciążenie 69 kN', '50% tego, co wpisano']);
    expect(obciazenieTeraz(1, 138).map(zwykle)).toEqual(['Obciążenie 138 kN', 'tyle, ile wpisano']);
    expect(obciazenieTeraz(1.6, null)[0]).toBe('Obciążenie: 160% tego, co wpisano');
  });
  it.each([[2.29, 'Wytrzymała 316 kN, 2,3 razy więcej, niż wpisano.'], [1.2, 'Wytrzymała 166 kN, o 20% więcej, niż wpisano.'], [1, 'Wytrzymała 138 kN, tyle, ile wpisano.'], [0.77, 'Wytrzymała tylko 106 kN, 77% tego, co wpisano.']])('na końcu porównuje z wpisanym: %s', (mnoznik, zdanie) => {
    expect(zwykle(wytrzymala(mnoznik, 138))).toBe(zdanie);
  });
  it('strzałki i liczby rosną równo od zera, a na końcu są takie jak zawsze', () => {
    const model = zbudujModel(startowa);
    const pokaz = { mnoznik: 0, proba: { ...zgieta.proba, mnoznikGraniczny: 2 } };
    const o = rosnaceObciazenie(model, 0.6, pokaz);
    const h = model.geometria.h / 1000;
    const szczyt = () => Math.max(...o.teraz().elementy.filter((e) => e.zaznaczenie.rodzaj === 'obciazenie').flatMap((e) => e.punkty.map((p) => p.y - h)));
    expect(o.teraz().stozki).toHaveLength(0);
    expect(szczyt()).toBe(0);
    pokaz.mnoznik = 2;
    const [pelny, zwykly] = [szczyt(), rozstawWyposazenie(model, 0.6)];
    expect(o.teraz().stozki.map((s) => s.macierz.elements)).toEqual(zwykly.stozki.map((s) => s.macierz.elements));
    for (const mnoznik of [0.1, 0.5, 1.3]) {
      pokaz.mnoznik = mnoznik;
      expect(szczyt()).toBeCloseTo((pelny * mnoznik) / 2, 9);
      expect(o.teraz().stozki).toHaveLength(zwykly.stozki.length);
    }
    expect(o.teraz().etykiety.map((e) => zwykle(e.tekst))).toEqual(['10,4 kN/m', '13,0 kN/m', '39,0 kN']);
  });
  it('gdy belka pęka przed obciążeniem z projektu, pełna strzałka to nadal to obciążenie', () => {
    const pokaz = { mnoznik: 0.8, proba: { ...zgieta.proba, mnoznikGraniczny: 0.8 } };
    const o = rosnaceObciazenie(zbudujModel(startowa), 0.6, pokaz);
    const gora = (w: ReturnType<typeof rozstawWyposazenie>) => w.elementy.at(-1)!.punkty[1]!.y - 0.5;
    expect(gora(o.teraz())).toBeCloseTo(0.8 * gora(o.pelne), 9);
  });
});

describe('belka, która nie unosi własnego ciężaru', () => {
  const slaba = (L: number, obciazenia: Projekt['obciazenia']) => zbudujModel({
    ...nowyProjekt(), obciazenia, zbrojenie: { ...nowyProjekt().zbrojenie, prety: [], strzemiona: [] },
    belka: { ...nowyProjekt().belka, dlugosc: L, podpory: nowyProjekt().belka.podpory.map((q, i) => ({ ...q, x: L * i })) },
  });
  it('pęka tam, gdzie moment od ciężaru i siły jest największy', () => {
    // 0,3·0,5·25 = 3,75 kN/m i 5 kN w x = 5 m. Lewa reakcja 22,5 + 5·7/12 = 25,42 kN, więc siła poprzeczna znika w (25,42 - 5)/3,75 = 5,44 m.
    const w = probaPodCiezarem(slaba(12, [sila(5, 5)]), 'srednie')!;
    expect(w.proba.mnoznikGraniczny).toBeLessThan(1);
    const { zniszczenie } = w.proba;
    if (!('x' in zniszczenie)) throw new Error(`Pękła inaczej: ${zniszczenie.rodzaj}.`);
    expect(Math.abs(zniszczenie.x - 5.44)).toBeLessThan(0.1);
  });
  it('nie pęka, gdy się trzyma', () => {
    expect(probaPodCiezarem(slaba(6, []), 'srednie')).toBeNull();
  });
});

describe('belka z przegubem albo łyżwą', () => {
  const zeStudiow = (id: string) => structuredClone(PRZYKLADY_ZE_STUDIOW.find((p) => p.id === id)!.projekt);
  const gerbera = zniszcz(() => {}, zeStudiow('S1'));

  it('w szczelinie przegubu nie ma ani betonu, ani prętów, ani strzemion, przed pęknięciem i po nim', () => {
    const { model, przebieg, siatki } = gerbera;
    const szczeliny = przebieg.polaczenia.map(({ od, do: doo }) => ({ od, do: doo }));
    expect(szczeliny).toHaveLength(2);
    expect(przerwyBelki(model).map(({ od, do: doo }) => ({ od, do: doo }))).toEqual(szczeliny);
    // Załamanie, które tablica pól rozmywa między dwiema kolumnami, mieści się w szczelinie.
    for (const g of szczeliny) expect(g.do - g.od).toBeGreaterThan((2 * model.projekt.belka.dlugosc) / (KOLUMNY - 1));
    const wSzczelinie = (x: number) => szczeliny.some((g) => x > g.od + 1e-4 && x < g.do - 1e-4);
    for (const { atrybuty } of [siatki.beton, siatki.krawedzie]) {
      const { dane } = atrybuty.position!;
      for (let i = 0; i < dane.length; i += 3) expect(wSzczelinie(dane[i]!)).toBe(false);
    }
    for (const { atrybuty: { aOd, aDo } } of [siatki.prety, siatki.strzemiona]) {
      for (let i = 0; i < aOd!.dane.length; i += 4) {
        const [a, b] = [aOd!.dane[i]!, aDo!.dane[i]!];
        expect(szczeliny.some((g) => Math.min(a, b) < g.od - 1e-4 && Math.max(a, b) > g.do + 1e-4)).toBe(false);
        expect(wSzczelinie(a) || wSzczelinie(b)).toBe(false);
      }
    }
  });

  it('każda część belki Gerbera ma beton, pręty i strzemiona z własnym numerem', () => {
    const { przebieg: { czesci }, siatki } = gerbera;
    const numery = (dane: Float32Array, skladowe: number, ktora: number) => new Set(Array.from({ length: dane.length / skladowe }, (_, i) => dane[skladowe * i + ktora]!));
    const wszystkie = new Set(czesci.map((_, i) => i));
    expect(numery(siatki.beton.atrybuty.aCzesc!.dane, 1, 0)).toEqual(wszystkie);
    expect(numery(siatki.prety.atrybuty.aOd!.dane, 4, 3)).toEqual(wszystkie);
    expect(numery(siatki.strzemiona.atrybuty.aOd!.dane, 4, 3)).toEqual(wszystkie);
  });

  it('gdy pęka w łyżwie, zdanie mówi o łyżwie, a nie o ścianie', () => {
    const { model, proba, przebieg } = zniszcz(() => {}, zeStudiow('S3'));
    expect(zdanieKoncowe(model, { proba, przebieg }, null)).toMatch(/^Pękła przy łyżwie, bo /);
  });
});
