import { describe, expect, it } from 'vitest';
import { nowyProjekt, probaModelu, PRZEKROJE_DOMYSLNE, PRZYKLADY, ruchZniszczenia, zbudujModel, type Projekt, type RysaProby } from '@strzemie/silnik';
import { przyMnozniku, zdarzeniaProby } from '../src/proba/zdarzenia.ts';
import { ksztaltUkosnej, lamaneRysy, rysyBelki } from '../src/scena/rysy.ts';
import { CALE_DOJSCIE, NAJWOLNIEJ, osCzasu, trzyChwile, utworzPokaz } from '../src/stan/pokaz.ts';
import { zdanieKoncowe } from '../src/stan/zniszczenie.ts';

const sila = (x: number, P: number) => ({ id: `P${x}`, nazwa: 'P', dzialanie: 'A' as const, rodzaj: 'sila' as const, x, P, mimosrod: 0 });

function zniszcz(zmien: (p: Projekt) => void, projekt = nowyProjekt()) {
  zmien(projekt);
  const model = zbudujModel(projekt);
  const w = probaModelu(model, { materialy: 'srednie' });
  if (!w.ok) throw new Error(w.powod);
  return { model, proba: w.proba, przebieg: ruchZniszczenia(model, w.proba) };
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
    const p = utworzPokaz(bezStrzemion.proba, bezStrzemion.przebieg);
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
    const p = utworzPokaz(bezStrzemion.proba, bezStrzemion.przebieg);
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
    const p = utworzPokaz(zgieta.proba, zgieta.przebieg, CALE_DOJSCIE);
    for (const s of [0, 0.2, 0.69, 0.75, 0.9, 1]) {
      p.ustawMiejsce(s);
      expect(p.miejsce).toBeCloseTo(s, 6);
      expect(p.gra).toBe(false);
    }
    p.ustaw(p.chwilaObciazenia(0.4));
    expect(p.udzial).toBeCloseTo(0.4, 9);
    // Na belce obciążenie zwalnia przed pęknięciem, więc zamiana w drugą stronę jest inna.
    const krotki = utworzPokaz(zgieta.proba, zgieta.przebieg);
    krotki.ustaw(krotki.chwilaObciazenia(0.8));
    expect(krotki.udzial).toBeCloseTo(0.8, 9);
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
  it('od zginania obiega spód i boki, a na krawędziach się nie rozchodzi', () => {
    const lamane = lamaneRysy(zgieta.model, { x: 3, strona: 'dol', rodzaj: 'glowna' }, 5);
    const naKrawedzi = (y: number, z: number) => lamane.flatMap((l) => l.punkty).filter((q) => Math.abs(q.y - y) < 1e-9 && Math.abs(q.z - z) < 1e-9).map((q) => q.dx);
    const [a, b] = naKrawedzi(0, 0.15);
    expect(a).toBeCloseTo(b!, 9);
    expect(lamane.some((l) => l.punkty.every((q) => q.y > 0.499))).toBe(false);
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

describe('zdarzenia próby', () => {
  it('każdy rodzaj jest raz, na końcu zniszczenie, a ugięcie rośnie razem z obciążeniem', () => {
    const z = zdarzeniaProby(zgieta.proba);
    expect(z.at(-1)).toMatchObject({ nazwa: 'Pęka', mnoznik: zgieta.proba.mnoznikGraniczny });
    expect(new Set(z.map((q) => q.nazwa)).size).toBe(z.length);
    z.slice(1).forEach((q, i) => expect(q.ugiecie).toBeGreaterThanOrEqual(z[i]!.ugiecie));
  });
  it('między krokami liczy liniowo, a poza próbą trzyma się jej końców', () => {
    const { kroki } = zgieta.proba;
    const w = (m: number) => przyMnozniku(zgieta.proba, m, (k) => k.mnoznik);
    expect(w((kroki[3]!.mnoznik + kroki[4]!.mnoznik) / 2)).toBeCloseTo((kroki[3]!.mnoznik + kroki[4]!.mnoznik) / 2, 9);
    expect(w(-1)).toBe(kroki[0]!.mnoznik);
    expect(w(1e9)).toBeCloseTo(kroki.at(-1)!.mnoznik, 9);
  });
});
