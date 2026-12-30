/** Własności fizyczne stanów granicznych nośności i działanie wzdłuż belki. Wartości oczekiwane liczone niezależnie od silnika. */
import { describe, expect, it } from 'vitest';
import {
  KLASY_BETONU, nowyProjekt, poleKola, zbudujModel,
  type GrupaPretow, type Model, type Obciazenie, type Obwiednia, type Projekt, type Przekroj, type Sprawdzenie,
} from '../src/index.ts';
import {
  dlugoscZakotwienia, nosnosciWzdluz, nosnoscScinania, nosnoscSkrecania, nosnoscZginania, podzialPretow, sladSprawdzenia,
  type IdSprawdzeniaSgn, type Strona,
} from '../src/sgn/index.ts';
import { limitCzasu, mierz } from './szybkosc.ts';

// --- Narzędzia ---

/** Powtarzalny generator liczb losowych (mulberry32). */
function losowe(ziarno: number) {
  let a = ziarno;
  const los = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  return {
    los,
    miedzy: (min: number, max: number) => min + (max - min) * los(),
    z: <T>(lista: readonly T[]): T => lista[Math.floor(los() * lista.length)]!,
  };
}

const grupa = (id: string, polozenie: GrupaPretow['polozenie'], liczba: number, srednica: number, zmiany: Partial<GrupaPretow> = {}): GrupaPretow =>
  ({ id, polozenie, warstwa: 1, liczba, srednica, odX: 0, doX: 6, ...zmiany });

function projekt(zmien: (p: Projekt) => void = () => {}): Projekt {
  const p = nowyProjekt();
  zmien(p);
  return p;
}
const strzemiona = (rozstaw: number, srednica = 8, ramiona = 2) => [{ id: 's', odX: 0, doX: 6, srednica, ramiona, rozstaw }];
const sila = (x: number, P: number): Obciazenie => ({ id: `P${x}`, nazwa: 'P', dzialanie: 'G', rodzaj: 'sila', x, P, mimosrod: 0 });

/** Siły w belce swobodnie podpartej 6 m wprost z równowagi: obciążenie równomierne, siły z projektu i stały moment skręcający. */
function swobodna(model: Model, q: number, T = 0): Obwiednia {
  const L = 6;
  const sily = model.projekt.obciazenia.flatMap((o) => (o.rodzaj === 'sila' ? [o] : []));
  const prawa = (i: number) => i > 0 && model.x[i] === model.x[i - 1];
  const V = model.x.map((x, i) => sily.reduce((s, { x: a, P }) => s + P * (1 - a / L) - (x > a || (x === a && prawa(i)) ? P : 0), q * (L / 2 - x)));
  const M = model.x.map((x) => sily.reduce((s, { x: a, P }) => s + P * (1 - a / L) * x - Math.max(0, x - a) * P, (q * x * (L - x)) / 2));
  const t = new Float64Array(model.x.length).fill(T);
  return { Mmin: M, Mmax: M, Vmin: V, Vmax: V, Tmin: t, Tmax: t };
}

function stale(model: Model, { M = 0, V = 0, T = 0 }): Obwiednia {
  const t = (v: number) => new Float64Array(model.x.length).fill(v);
  return { Mmin: t(Math.min(0, M)), Mmax: t(Math.max(0, M)), Vmin: t(0), Vmax: t(V), Tmin: t(0), Tmax: t(T) };
}

const wynikDla = (p: Projekt, sily: (m: Model) => Obwiednia, id: string): Sprawdzenie => {
  const m = zbudujModel(p);
  return nosnosciWzdluz(m, sily(m)).sprawdzenia.find((c) => c.id === id)!;
};
/** Pręty sięgają metr za lico, więc są w pełni zakotwione i wolno zmniejszyć siłę blisko podpory. */
const zakotwione = (p: Projekt): void => { for (const s of p.belka.podpory) s.zakotwienie = 1000; };
const wStacji = (m: Model, x: number): number => m.x.findIndex((v) => v >= x);

// --- Zginanie ---

/** Niezależne sprawdzenie: włókna betonu 0,5 mm i bisekcja po położeniu osi, bez wzorów zamkniętych. */
function calkowanieWlokien(model: Model, strona: Strona): { MRd: number; x: number } {
  const { beton, stal, geometria: { pasma, h }, projekt: { parametry: p } } = model;
  const s = model.sekcje[0]!;
  const fcd = (p.alfaCC * beton.fck) / p.gammaC;
  const fyd = stal.fyk / p.gammaS;
  const odSciskanej = (y: number) => (strona === 'dol' ? h - y : y);
  const wlokna = Array.from({ length: Math.round(h / 0.5) }, (_, i) => {
    const y = (i + 0.5) * 0.5;
    return { t: odSciskanej(y), b: pasma.find((w) => y >= w.y0 && y < w.y1)!.b };
  });
  const beton_ = (eps: number) => (eps <= 0 ? 0 : eps < beton.epsC2 ? fcd * (1 - (1 - eps / beton.epsC2) ** beton.n) : fcd);
  const stan = (x: number) => {
    const eps = (t: number) => (beton.epsCu2 * (x - t)) / x;
    let N = 0;
    let M = 0;
    for (const w of wlokna) {
      const F = beton_(eps(w.t)) * w.b * 0.5;
      N += F;
      M -= F * w.t;
    }
    for (const pret of s.prety) {
      const t = odSciskanej(pret.y);
      const e = eps(t);
      if (e > 0 && !(s.strzemiona && s.strzemiona.rozstaw <= 15 * pret.srednica)) continue;
      const F = pret.As * (Math.sign(e) * Math.min(Math.abs(e) * stal.Es, fyd) - beton_(e));
      N += F;
      M -= F * t;
    }
    return { N, M };
  };
  let [a, b] = [0.01, h];
  for (let i = 0; i < 50; i++) {
    const c = (a + b) / 2;
    if (stan(c).N < 0) a = c;
    else b = c;
  }
  return { MRd: stan(a).M / 1e6, x: a };
}

describe('nośność na zginanie', () => {
  it('zgadza się z całkowaniem włókien dla 200 losowych przekrojów', () => {
    const { los, miedzy, z } = losowe(20261230);
    const srednice = [12, 16, 20, 25, 32];
    const zliczone = { teowe: 0, przezbrojone: 0, boczne: 0, wysokieKlasy: 0 };
    for (let k = 0; k < 200; k++) {
      const bw = Math.round(miedzy(200, 600));
      const h = Math.round(miedzy(300, 1200));
      const przekroj: Przekroj = los() < 0.5 ? { ksztalt: 'prostokat', b: bw, h }
        : { ksztalt: 'teowy', bw, h, bf: bw + Math.round(miedzy(100, 1500)), hf: Math.round(miedzy(60, 200)), polka: z(['gora', 'dol']) };
      const p = projekt((q) => {
        q.przekroj = przekroj;
        q.materialy.beton = z(KLASY_BETONU);
        q.parametry.gammaC = z([1.2, 1.4, 1.5]);
        q.parametry.alfaCC = z([0.85, 1]);
        const prety = [grupa('d1', 'dol', 2 + Math.floor(los() * 7), z(srednice)), grupa('g1', 'gora', 2 + Math.floor(los() * 5), z(srednice))];
        if (los() < 0.4) prety.push(grupa('d2', 'dol', 2 + Math.floor(los() * 5), z(srednice), { warstwa: 2 }));
        if (los() < 0.3) prety.push(grupa('g2', 'gora', 2, z(srednice), { warstwa: 2 }));
        if (los() < 0.3 && h > 500) prety.push(grupa('b', 'bok', 4, z([12, 16])));
        q.zbrojenie.prety = prety;
        q.zbrojenie.strzemiona = los() < 0.2 ? [] : strzemiona(z([100, 200, 300, 400]));
      });
      const m = zbudujModel(p);
      const strona = z(['dol', 'gora'] as const);
      const n = nosnoscZginania(m, m.sekcje[0]!, strona);
      const w = calkowanieWlokien(m, strona);
      expect(n.MRd / w.MRd, `przekrój ${k}`).toBeCloseTo(1, 3);
      expect(Math.abs(n.x - w.x), `oś w przekroju ${k}`).toBeLessThan(0.5);
      zliczone.teowe += przekroj.ksztalt === 'teowy' ? 1 : 0;
      zliczone.przezbrojone += n.postac === 'przezbrojony' ? 1 : 0;
      zliczone.boczne += p.zbrojenie.prety.some((g) => g.polozenie === 'bok') ? 1 : 0;
      zliczone.wysokieKlasy += m.beton.fck > 50 ? 1 : 0;
    }
    // Losowanie musi trafić w każdy rodzaj przekroju, inaczej test niczego o nim nie mówi.
    expect(Math.min(...Object.values(zliczone))).toBeGreaterThan(10);
  });

  it('nie maleje, gdy przybywa stali, a po przezbrojeniu prawie przestaje rosnąć', () => {
    const wyniki = [12, 14, 16, 20, 25, 32, 40].map((srednica) => {
      const m = zbudujModel(projekt((p) => { p.zbrojenie.prety = [grupa('d', 'dol', 6, srednica)]; }));
      return nosnoscZginania(m, m.sekcje[0]!, 'dol');
    });
    for (let i = 1; i < wyniki.length; i++) expect(wyniki[i]!.MRd).toBeGreaterThan(wyniki[i - 1]!.MRd);
    expect(wyniki[0]!.postac).toBe('stalPlynie');
    expect(wyniki.at(-1)!.postac).toBe('przezbrojony');
    // Pole stali rośnie 1,56 raza, a nośność znacznie mniej.
    expect(wyniki.at(-1)!.MRd / wyniki.at(-2)!.MRd).toBeLessThan(1.15);
  });

  it('przekrój teowy z osią w półce jest równy prostokątowi o szerokości półki, a z półką rozciąganą prostokątowi o szerokości środnika', () => {
    const MRd = (przekroj: Przekroj, strona: Strona) => {
      const m = zbudujModel(projekt((p) => { p.przekroj = przekroj; p.zbrojenie.prety = [grupa('d', 'dol', 4, 20), grupa('g', 'gora', 4, 20)]; }));
      return nosnoscZginania(m, m.sekcje[0]!, strona);
    };
    const teowy = { ksztalt: 'teowy', bw: 300, h: 500, bf: 1200, hf: 120, polka: 'gora' } as const;
    const sciskana = MRd(teowy, 'dol');
    expect(sciskana.x).toBeLessThan(120);
    // Pręty mają to samo położenie w pionie, więc jedyna różnica to szerokość betonu.
    expect(sciskana.MRd).toBeCloseTo(MRd({ ksztalt: 'prostokat', b: 1200, h: 500 }, 'dol').MRd, 6);
    expect(MRd(teowy, 'gora').MRd).toBeCloseTo(MRd({ ksztalt: 'prostokat', b: 300, h: 500 }, 'gora').MRd, 6);
    // Ten sam przekrój do góry nogami.
    expect(MRd({ ...teowy, polka: 'dol' }, 'gora').MRd).toBeCloseTo(sciskana.MRd, 6);
  });

  it('liczy ściskane pręty tylko wtedy, gdy strzemiona trzymają je co najwyżej co 15 średnic', () => {
    const MRd = (rozstaw: number, gorne: boolean) => {
      const m = zbudujModel(projekt((p) => {
        p.zbrojenie.prety = [grupa('d', 'dol', 6, 25), ...(gorne ? [grupa('g', 'gora', 4, 12)] : [])];
        p.zbrojenie.strzemiona = strzemiona(rozstaw);
      }));
      return nosnoscZginania(m, m.sekcje[0]!, 'dol').MRd;
    };
    expect(MRd(180, true)).toBeGreaterThan(MRd(180, false) * 1.02);
    expect(MRd(190, true)).toBeCloseTo(MRd(190, false), 6);
  });
});

// --- Ścinanie ---

describe('nośność na ścinanie', () => {
  const przy = (rozstaw: number, zmien: (p: Projekt) => void = () => {}) => {
    const m = zbudujModel(projekt((p) => { p.zbrojenie.strzemiona = strzemiona(rozstaw); zmien(p); }));
    return nosnoscScinania(m, m.sekcje[0]!, { VEd: 100, MEd: 100, TEd: 0 });
  };

  it('rośnie z gęstością strzemion aż do zmiażdżenia betonu pod kątem 45°', () => {
    const wyniki = Array.from({ length: 30 }, (_, i) => przy(400 / 1.15 ** i));
    for (let i = 1; i < wyniki.length; i++) expect(wyniki[i]!.VRd).toBeGreaterThanOrEqual(wyniki[i - 1]!.VRd - 1e-9);
    // Ręcznie: 0,5·b_w·z·ν·f_cd = 0,5·300·411,3·0,528·21,43 = 698,0 kN
    expect(wyniki.at(-1)!.VRd).toBeCloseTo(698.0, 0);
    expect(wyniki.at(-1)!.cotTheta).toBe(1);
    expect(wyniki[0]!.cotTheta).toBe(2);
  });

  it('wybiera kąt dający większą nośność niż każdy inny z dopuszczonych', () => {
    for (const rozstaw of [40, 60, 90, 150, 300]) {
      const najlepsza = przy(rozstaw).VRd;
      for (let cot = 1; cot <= 2; cot += 0.05) {
        expect(przy(rozstaw, (p) => { p.parametry.cotTheta = cot; }).VRd).toBeLessThanOrEqual(najlepsza + 1e-9);
      }
    }
  });

  it('bez strzemion oddaje nośność samego betonu, a bez prętów zero', () => {
    const bez = przy(200, (p) => { p.zbrojenie.strzemiona = []; });
    expect(bez.VRds).toBe(0);
    expect(bez.VRd).toBe(bez.VRdc);
    expect(bez.al).toBe(bez.d);
    expect(przy(200, (p) => { p.zbrojenie.prety = []; }).VRd).toBe(0);
  });
});

describe('ścinanie przy podporze', () => {
  // Podpory o szerokości 250 mm, d = 457 mm, więc przekrój w odległości d od lica leży w x = 0,582 m.
  it('dla obciążenia równomiernego bierze siłę z odległości d od lica, a zmiażdżenie sprawdza w licu', () => {
    const m = zbudujModel(projekt());
    const w = nosnosciWzdluz(m, swobodna(m, 50));
    expect(w.VEdMiarodajne[0]).toBeCloseTo(50 * (3 - 0.582), 6);
    expect(w.VEdMiarodajne[wStacji(m, 0.4)]).toBeCloseTo(50 * (3 - 0.582), 6);
    expect(w.VEdMiarodajne[wStacji(m, 1.2)]).toBeCloseTo(50 * (3 - m.x[wStacji(m, 1.2)]!), 6);
    expect(w.VEdMiarodajne.at(-1)).toBeCloseTo(50 * (3 - 0.582), 6);

    // Bez strzemion przy bardzo mocnym betonie na ścinanie decydowałoby lico: 0,5·b·d·ν·f_cd z pełną siłą 50·(3 − 0,125).
    const krotka = zbudujModel(projekt((p) => { p.parametry.cotTheta = 0.2; p.zbrojenie.strzemiona = strzemiona(30, 12); }));
    const s = wynikDla(krotka.projekt, (n) => swobodna(n, 50), 'scinanie');
    expect(s.wartosc).toBeCloseTo(50 * (3 - 0.125), 6);
    expect(s.punkt).toContain('6.9');
  });

  it('zmniejsza udział siły bliskiej podporze o β = a_v/2d', () => {
    const p = projekt((q) => { q.obciazenia = [sila(0.6, 200)]; q.zbrojenie.strzemiona = []; zakotwione(q); });
    const m = zbudujModel(p);
    const w = nosnosciWzdluz(m, swobodna(m, 0));
    // Bez strzemion pręty leżą niżej: d = 500 − 25 − 10 = 465 mm.
    // a_v = 0,6 − 0,125 = 0,475 m; β = 0,475/(2·0,465) = 0,5108; do podpory schodzi 200·(1 − 0,6/6) = 180 kN.
    expect(w.VEdMiarodajne[0]).toBeCloseTo(180 * 0.5108, 1);
    // Za siłą redukcji nie ma.
    expect(w.VEdMiarodajne[wStacji(m, 0.7)]).toBeCloseTo(20, 6);
  });

  it('nie zmniejsza siły, gdy pręty nie mieszczą nad podporą siły z ukośnego pasma V·a/z', () => {
    const zZakotwieniem = (mm?: number) => {
      const m = zbudujModel(projekt((q) => {
        q.obciazenia = [sila(0.6, 200)]; q.zbrojenie.strzemiona = [];
        for (const s of q.belka.podpory) if (mm !== undefined) s.zakotwienie = mm;
      }));
      return nosnosciWzdluz(m, swobodna(m, 0)).VEdMiarodajne[0]!;
    };
    // Cięgno 180·0,6/(0,9·0,465) = 258 kN w 4 fi 20: σ = 205,4 MPa, l_b,rqd = 5·205,4/3,2585 = 315 mm.
    // Otulina prętów 25 mm, więc α2 = 1 − 0,15·(25 − 20)/20 = 0,9625 i l_bd = 303 mm. Nad podporą jest 250 − 25 = 225 mm.
    expect(zZakotwieniem()).toBeCloseTo(180, 6);
    expect(zZakotwieniem(300)).toBeCloseTo(180, 6);
    expect(zZakotwieniem(306)).toBeCloseTo(180 * 0.5108, 1);
  });

  it('ze strzemionami korzysta z β tylko w granicach nośności strzemion między siłą a podporą (6.19)', () => {
    const wytezenie = (rozstaw: number) => wynikDla(
      projekt((q) => { q.obciazenia = [sila(0.6, 600)]; q.zbrojenie.strzemiona = strzemiona(rozstaw); q.zbrojenie.prety = [grupa('d', 'dol', 6, 25)]; zakotwione(q); }),
      (m) => swobodna(m, 0), 'scinanie',
    );
    // d = 454,5; a_v = 475; β = 0,52255. V_red = 540·β = 282,2; R = 100,53/100·0,75·475·434,8 = 155,7 kN, mniej niż V_Rd,s bez β.
    // Dlatego decyduje warunek bez β: 540/V_Rd,s, gdzie V_Rd,s = 100,53/100·409,05·434,8·2 = 357,6 kN.
    expect(wytezenie(100).wartosc).toBeCloseTo(540, 3);
    expect(wytezenie(100).wytezenie).toBeCloseTo(540 / 357.6, 2);
  });

  it('zmienia się w sposób ciągły, gdy siła jedzie od podpory do środka', () => {
    let poprzednie: number | null = null;
    for (let cm = 2; cm < 300; cm++) {
      const a = cm / 100;
      const m = zbudujModel(projekt((q) => { q.obciazenia = [sila(a, 200)]; q.zbrojenie.strzemiona = []; zakotwione(q); }));
      const w = nosnosciWzdluz(m, swobodna(m, 10));
      const max = Math.max(...w.VEdMiarodajne);
      if (poprzednie !== null) expect(Math.abs(max - poprzednie), `siła w ${a.toFixed(2)} m`).toBeLessThan(2.5);
      poprzednie = max;
    }
  });
});

// --- Skręcanie ---

describe('skręcanie razem ze ścinaniem', () => {
  const skrecany = (zmien: (p: Projekt) => void = () => {}) => projekt((p) => {
    p.przekroj = { ksztalt: 'prostokat', b: 350, h: 500 };
    p.zbrojenie.prety = [grupa('d', 'dol', 5, 20), grupa('g', 'gora', 3, 16), grupa('b', 'bok', 2, 16)];
    p.zbrojenie.strzemiona = strzemiona(100, 10);
    zmien(p);
  });
  const wytezenie = (p: Projekt, sily: { M?: number; V?: number; T?: number }) =>
    wynikDla(p, (m) => stale(m, sily), 'scinanieISkrecanie').wytezenie;

  it('sam znajduje kąt, przy którym belka przechodzi, jeśli taki kąt istnieje', () => {
    const { miedzy } = losowe(7);
    let graniczne = 0;
    for (let k = 0; k < 150; k++) {
      const sily = { M: miedzy(0, 220), V: miedzy(50, 450), T: miedzy(10, 60) };
      const najlepszyReczny = Math.min(...Array.from({ length: 41 }, (_, i) => wytezenie(skrecany((p) => { p.parametry.cotTheta = 1 + i / 40; }), sily)));
      const dobrany = wytezenie(skrecany(), sily);
      if (najlepszyReczny <= 1) expect(dobrany, JSON.stringify(sily)).toBeLessThanOrEqual(1);
      if (najlepszyReczny > 0.8 && najlepszyReczny <= 1) graniczne++;
    }
    expect(graniczne).toBeGreaterThan(10);
    // Ponad 6000 przeliczeń: zwykle 4 s, a gdy procesor jest zajęty czym innym, nawet 40 s.
  }, 120_000);

  it('dzieli pręty pasa na części, które sumują się do całości', () => {
    const m = zbudujModel(skrecany());
    for (const [MEd, MPrzesuniety, T] of [[80, 100, 20], [150, 150, 45], [0, 30, 20], [-60, -40, 30]] as const) {
      const MRd = nosnoscZginania(m, m.sekcje[0]!, 'dol').MRd;
      const { z } = nosnoscZginania(m, m.sekcje[0]!, 'gora');
      const c = podzialPretow(m, m.sekcje[0]!, 'dol', { MEd, MPrzesuniety, MRd, zSciskania: z, TEd: T, cotTheta: 1.5 });
      expect(c.zginanie + c.scinanie + c.skrecanie + c.wolne).toBeCloseTo(c.calkowite, 9);
      // Główne pręty i połowa bocznych.
      expect(c.calkowite).toBeCloseTo(5 * poleKola(20) + poleKola(16), 9);
      expect(Math.min(c.zginanie, c.scinanie, c.skrecanie)).toBeGreaterThanOrEqual(0);
    }
  });

  it('zginanie w pasie ściskanym odciąża pręty od skręcania', () => {
    const m = zbudujModel(skrecany());
    const s = m.sekcje[0]!;
    const { MRd } = nosnoscZginania(m, s, 'gora');
    const { z } = nosnoscZginania(m, s, 'dol');
    const czesc = (M: number) => podzialPretow(m, s, 'gora', { MEd: -M, MPrzesuniety: -M, MRd, zSciskania: z, TEd: 30, cotTheta: 1 }).skrecanie;
    expect(czesc(0) - czesc(10)).toBeCloseTo((10e6 / z) / (500 / 1.15), 6);
    expect(czesc(200)).toBe(0);
  });

  it('oba składniki rosną liniowo z siłami, więc połowa sił daje połowę wykorzystania', () => {
    const p = skrecany((q) => { q.parametry.cotTheta = 1.3; });
    expect(wytezenie(p, { M: 50, V: 150, T: 20 }) * 2).toBeCloseTo(wytezenie(p, { M: 100, V: 300, T: 40 }), 9);
  });

  it('nie pozwala nadmiarowi dolnych prętów zastąpić górnych', () => {
    const m = (dolne: number, gorne: number) => zbudujModel(skrecany((p) => { p.zbrojenie.prety = [grupa('d', 'dol', dolne, 16), grupa('g', 'gora', gorne, 16)]; }));
    const T = (n: Model) => nosnoscSkrecania(n, n.sekcje[0]!, 1).TRdsPodluzne;
    expect(T(m(8, 2))).toBeCloseTo(T(m(2, 2)), 9);
    expect(T(m(4, 4))).toBeCloseTo(2 * T(m(2, 2)), 9);
  });

  it('bez skręcania oba sprawdzenia zostają na liście jako nieDotyczy', () => {
    const m = zbudujModel(projekt());
    const w = nosnosciWzdluz(m, swobodna(m, 30));
    for (const id of ['skrecanie', 'scinanieISkrecanie']) {
      expect(w.sprawdzenia.find((s) => s.id === id)).toMatchObject({ status: 'nieDotyczy', opis: 'Brak skręcania.', wytezenie: 0 });
    }
    expect(Math.max(...w.wytezenia.scinanieISkrecanie)).toBe(0);
  });
});

// --- Wzdłuż belki ---

describe('nośność wzdłuż belki', () => {
  it('narasta liniowo na długości zakotwienia od końca pręta', () => {
    const m = zbudujModel(projekt((p) => {
      p.zbrojenie.prety = [grupa('d', 'dol', 2, 20), grupa('k', 'dol', 2, 20, { odX: 1.5, doX: 4.5 })];
      p.zbrojenie.strzemiona = strzemiona(150);
    }));
    const { nosnosci: { MRdDol } } = nosnosciWzdluz(m, swobodna(m, 20));
    // cd = min(33; połowa odstępu (214/3 − 20)/2 = 25,67), α2 = 0,9575. l_bd = 0,9575·(20/4)·434,78/3,2585 = 638,8 mm
    const lbd = 0.6388;
    const [dwa, cztery] = [MRdDol[wStacji(m, 1)]!, MRdDol[wStacji(m, 3)]!];
    expect(dlugoscZakotwienia(m, 20, { przyczepnosc: 'dobra', cd: 25.667 }).lbd / 1000).toBeCloseTo(lbd, 3);
    expect(cztery / dwa).toBeGreaterThan(1.85);
    for (const x of [1.6, 1.8, 2, 2.1]) {
      const i = wStacji(m, x);
      const udzial = (m.x[i]! - 1.5) / lbd;
      // Moment jest prawie liniowy względem pola stali, odchyłka to zmiana ramienia.
      expect((MRdDol[i]! - dwa) / (cztery - dwa)).toBeCloseTo(udzial, 1);
    }
    expect(MRdDol[wStacji(m, 2.2)]).toBeCloseTo(cztery, 6);
    expect(MRdDol[0]).toBeCloseTo(dwa, 6);
  });

  it('przesuwa wykres momentów o a_l i nie przekracza największego momentu', () => {
    const m = zbudujModel(projekt());
    const o = swobodna(m, 30);
    const { sgnPrzesunieta: { Mmax } } = nosnosciWzdluz(m, o);
    const M = (x: number) => (30 * x * (6 - x)) / 2;
    // a_l = 0,9·457·2/2 = 411,3 mm
    expect(Mmax[0]).toBeCloseTo(M(0.4113), 1);
    expect(Mmax[wStacji(m, 1)]).toBeCloseTo(M(m.x[wStacji(m, 1)]! + 0.4113), 1);
    expect(Math.max(...Mmax)).toBeCloseTo(M(3), 9);
  });

  it('przy momencie nad podporą liczy górne pręty, a ich brak pokazuje jako przekroczenie', () => {
    const wsp = (gorne: number) => projekt((p) => { p.zbrojenie.prety = [grupa('d', 'dol', 2, 16), ...(gorne ? [grupa('g', 'gora', gorne, 20)] : [])]; });
    expect(wynikDla(wsp(4), (m) => stale(m, { M: -100, V: 50 }), 'zginanie').status).toBe('spelnione');
    const bez = wynikDla(wsp(0), (m) => stale(m, { M: -100, V: 50 }), 'zginanie');
    expect(bez.status).toBe('przekroczone');
    expect(bez.opis).toContain('Dodaj pręty górne');
  });

  it('gdy pręty zaczynają się za późno, każe je przedłużyć, a nie dodać', () => {
    const p = projekt((q) => { q.zbrojenie.prety = [grupa('d', 'dol', 2, 16), grupa('g', 'gora', 4, 20, { odX: 3 })]; });
    const m = zbudujModel(p);
    const w = nosnosciWzdluz(m, stale(m, { M: -100, V: 50 }));
    // Moment jest stały na całej belce, więc pręty muszą sięgać jej końca.
    expect(w.sprawdzenia.find((s) => s.id === 'zginanie')!.opis).toContain('Doprowadź je do końca belki');
    expect(w.uwagi).toEqual([]);
  });

  it('przyjmuje belkę bez strzemion, bez prętów i całkiem bez zbrojenia, bez NaN w wynikach', () => {
    for (const [prety, strzem] of [[true, false], [false, true], [false, false]]) {
      for (const T of [0, 5]) {
        const m = zbudujModel(projekt((p) => {
          if (!prety) p.zbrojenie.prety = [];
          if (!strzem) p.zbrojenie.strzemiona = [];
        }));
        const w = nosnosciWzdluz(m, swobodna(m, 5, T));
        const tablice = [...Object.values(w.nosnosci), ...Object.values(w.wytezenia), w.sgnPrzesunieta.Mmax, w.VEdMiarodajne];
        expect(tablice.some((t) => t.some(Number.isNaN))).toBe(false);
        expect(w.sprawdzenia.some((s) => Number.isNaN(s.wytezenie))).toBe(false);
        expect(w.sprawdzenia.find((s) => s.id === 'zginanie')!.status).toBe(prety ? 'spelnione' : 'przekroczone');
      }
    }
  });

  it('ostrzega przed efektem skali tylko w belce bez strzemion o d > 600 mm', () => {
    const uwagi = (h: number, strzem: boolean) => {
      const m = zbudujModel(projekt((p) => { p.przekroj = { ksztalt: 'prostokat', b: 300, h }; if (!strzem) p.zbrojenie.strzemiona = []; }));
      return nosnosciWzdluz(m, swobodna(m, 5)).uwagi.map((u) => u.tresc).join();
    };
    expect(uwagi(700, false)).toContain('85%');
    expect(uwagi(700, true)).toBe('');
    expect(uwagi(600, false)).toBe('');
  });

  mierz('liczy domyślną belkę 6 m w mniej niż 2 ms', { retry: 2 }, () => {
    const m = zbudujModel(nowyProjekt());
    const o = swobodna(m, 33);
    const czasy = Array.from({ length: 400 }, () => {
      const start = performance.now();
      nosnosciWzdluz(m, o);
      return performance.now() - start;
    }).slice(200).sort((a, b) => a - b);
    expect(czasy[100]).toBeLessThan(limitCzasu(2));
  });
});

// --- Sprawdzenia i rady ---

describe('rada przy przekroczeniu', () => {
  it('liczba prętów z opisu wystarcza na zginanie i nie jest przesadzona', () => {
    for (const q of [45, 55, 65, 75]) {
      const belka = (n: number) => projekt((p) => { p.przekroj = { ksztalt: 'prostokat', b: 500, h: 500 }; p.zbrojenie.prety[0]!.liczba = n; });
      const sily = (m: Model) => swobodna(m, q);
      const { opis, status } = wynikDla(belka(3), sily, 'zginanie');
      expect(status).toBe('przekroczone');
      const dodaj = Number(/(\d+) pręt\S* fi 20/.exec(opis)![1]);
      expect(wynikDla(belka(3 + dodaj), sily, 'zginanie').wytezenie).toBeLessThanOrEqual(1);
      expect(wynikDla(belka(3 + dodaj - 2), sily, 'zginanie').wytezenie).toBeGreaterThan(1);
    }
  });

  it('rozstaw strzemion z opisu wystarcza na ścinanie, a 20 mm większy już nie', () => {
    for (const q of [80, 120, 180]) {
      const belka = (rozstaw: number) => projekt((p) => { p.zbrojenie.strzemiona = strzemiona(rozstaw); p.zbrojenie.prety[0]!.liczba = 8; });
      const sily = (m: Model) => swobodna(m, q);
      const co = Number(/najwyżej (\d+) mm/.exec(wynikDla(belka(300), sily, 'scinanie').opis)![1]);
      expect(wynikDla(belka(co), sily, 'scinanie').wytezenie).toBeLessThanOrEqual(1);
      expect(wynikDla(belka(co + 20), sily, 'scinanie').wytezenie).toBeGreaterThan(1);
    }
  });

  it('gdy miażdży się beton, każe powiększyć przekrój, a nie zagęszczać strzemiona', () => {
    const s = wynikDla(projekt((p) => { p.zbrojenie.strzemiona = strzemiona(50, 12); }), (m) => stale(m, { V: 800 }), 'scinanie');
    expect(s.status).toBe('przekroczone');
    expect(s.opis).toContain('gęstsze strzemiona nie pomogą');
  });

  it('każe przedłużyć pręt, który kończy się za wcześnie, a po przedłużeniu warunek jest spełniony', () => {
    const belka = (odX: number) => projekt((p) => {
      p.zbrojenie.prety = [grupa('d', 'dol', 2, 20), grupa('k', 'dol', 2, 20, { odX, doX: 6 })];
      p.zbrojenie.strzemiona = strzemiona(150);
    });
    const sily = (m: Model) => swobodna(m, 45);
    const { opis } = wynikDla(belka(1.8), sily, 'zginanie');
    const o = Number(/Przedłuż je o co najmniej (\d+) mm/.exec(opis)![1]);
    expect(wynikDla(belka(1.8 - o / 1000), sily, 'zginanie').wytezenie).toBeLessThanOrEqual(1.01);
    expect(wynikDla(belka(1.8 - o / 1000 + 0.1), sily, 'zginanie').wytezenie).toBeGreaterThan(1);
  });
});

describe('warunki konstrukcyjne', () => {
  const warunek = (id: string, zmien: (p: Projekt) => void = () => {}, T = 0) => wynikDla(projekt(zmien), (m) => swobodna(m, 33, T), id);

  const GRANICE: [id: string, granica: number, miejsca: number, zmien?: ((p: Projekt) => void) | undefined, T?: number][] = [
    // 0,26·2,896/500·300·457 = 206,5 mm²
    ['zbrojenieMinimalne', 2.065, 2],
    // 0,04·300·500
    ['zbrojenieMaksymalne', 60, 6],
    // Tabela 3.3 w research/01: 0,088% dla C30
    ['stopienStrzemion', 0.088, 3],
    // 0,75·457
    ['rozstawStrzemion', 342.75, 6],
    // Przy skręcaniu u/8 = 2·(300 + 500)/8
    ['rozstawStrzemion', 200, 6, undefined, 5],
    // d_g + 5 = 21, a dla kruszywa 8 mm decyduje 20
    ['odstepPretow', 21, 6],
    ['odstepPretow', 20, 6, (p) => { p.materialy.kruszywo = 8; }],
    // XC1 i C30/37: S3, c_dur = 10. Pręt 20 + 10 − strzemię 8 = 22
    ['otulina', 22, 6],
    // XC3, C30/37: S4, c_dur = 25, strzemię 25 + 10 = 35
    ['otulina', 35, 6, (p) => { p.srodowisko.ekspozycja = 'XC3'; }],
    // XD3, C45/55: S3, c_dur = 40
    ['otulina', 50, 6, (p) => { p.srodowisko.ekspozycja = 'XD3'; p.materialy.beton = 'C45/55'; }],
    // Jedna czwarta z 12,57 cm²
    ['doprowadzeniePretow', 3.1416, 3],
    // Szerokość podpory 250 mm bez otuliny 25 mm
    ['zakotwienieNaPodporze', 225, 6],
  ];
  it.each(GRANICE)('%s ma granicę %s', (id, granica, miejsca, zmien, T) => {
    expect(warunek(id, zmien, T).granica).toBeCloseTo(granica, miejsca);
  });

  it('zakotwienie na podporze liczy siłę V·a_l/z', () => {
    // V = 99 kN, cot θ = 2, więc F = 99 kN. Dwa pręty fi 12: σ = 99000/226,2 = 437,7 MPa, l_b,rqd = 3·437,7/3,2585 = 403 mm.
    const dwaPrety = (zakotwienie?: number) => warunek('zakotwienieNaPodporze', (p) => {
      p.zbrojenie.prety = [grupa('d', 'dol', 2, 12)];
      if (zakotwienie !== undefined) p.belka.podpory[1]!.zakotwienie = p.belka.podpory[0]!.zakotwienie = zakotwienie;
    });
    // Prosty: α2 = 0,7375 (cd = 33), więc 297 mm.
    expect(dwaPrety(300)).toMatchObject({ status: 'blisko', granica: 300 });
    expect(dwaPrety(300).wartosc).toBeCloseTo(297, 0);
    expect(dwaPrety(290).status).toBe('przekroczone');
    // Bez podanej długości prosty pręt się nie mieści w 225 mm, a zagięty tak. Zagięcie go nie skraca: z boku jest 33 mm, mniej niż 3·12.
    const s = dwaPrety();
    expect(s.wartosc).toBeCloseTo(403, 0);
    // To zmiana na rysunku, więc nie zwykłe „spełnione”.
    expect(s.status).toBe('blisko');
    expect(s.opis).toContain('Zagnij');
  });

  it('wykrywa pręty niedoprowadzone do podpory', () => {
    const s = warunek('doprowadzeniePretow', (p) => { p.zbrojenie.prety[0]!.odX = 0.5; });
    expect(s).toMatchObject({ status: 'przekroczone', x: 0, wartosc: 0 });
    expect(s.opis).toContain('podpory A');
  });

  it('wykrywa za ciasną warstwę', () => {
    // 9 fi 20 w szerokości 214 mm: (214 − 8·20)/8 = 6,75 mm w świetle
    const s = warunek('odstepPretow', (p) => { p.zbrojenie.prety[0]!.liczba = 9; });
    expect(s.wartosc).toBeCloseTo(6.75, 6);
    expect(s.status).toBe('przekroczone');
  });

  it('wymaga pręta w każdym narożu i co 350 mm tylko przy skręcaniu', () => {
    expect(warunek('pretyNaObwodzie').status).toBe('nieDotyczy');
    // Między osiami dolnych i górnych prętów 461 − 43 = 418 mm
    expect(warunek('pretyNaObwodzie', undefined, 5)).toMatchObject({ wartosc: 418, status: 'przekroczone' });
    expect(warunek('pretyNaObwodzie', (p) => { p.zbrojenie.prety.push(grupa('b', 'bok', 2, 12)); }, 5).status).toBe('spelnione');
  });
});

// --- Ślad ---

/** Liczy wartość podstawienia zapisanego w LaTeX-u. Zna tylko te polecenia, których używa silnik. */
function policzTex(tex: string): number {
  let s = tex.replaceAll('{,}', '.');
  const ulamek = /\\frac\{([^{}]*)\}\{([^{}]*)\}/;
  while (/\\frac|\\sqrt|\^\{/.test(s)) {
    const przed = s;
    s = s.replace(ulamek, '(($1)/($2))').replace(/\\sqrt\{([^{}]*)\}/, 'Math.sqrt($1)').replace(/\^\{([^{}]*)\}/, '**($1)');
    if (s === przed) throw new Error(`Nieznany zapis: ${s}`);
  }
  s = s.replaceAll(String.raw`\cdot`, '*').replaceAll('^', '**').replaceAll(String.raw`\max`, 'Math.max').replaceAll(String.raw`\min`, 'Math.min').replaceAll(';', ',');
  if (!/^[\d\s.,+\-*/()]*$/.test(s.replaceAll(/Math\.(sqrt|max|min)/g, ''))) throw new Error(`Nieznany zapis: ${s}`);
  return new Function(`return ${s}`)() as number;
}

describe('ślad obliczeń', () => {
  const PRZYPADKI: [nazwa: string, p: Projekt, q: number, T: number][] = [
    ['belka domyślna', projekt(), 33, 0],
    ['bez strzemion', projekt((p) => { p.zbrojenie.strzemiona = []; }), 10, 0],
    ['siła przy podporze', projekt((p) => { p.obciazenia = [sila(0.7, 150)]; p.zbrojenie.strzemiona = []; }), 5, 0],
    ['skręcanie', projekt((p) => { p.zbrojenie.prety.push(grupa('b', 'bok', 2, 12)); p.zbrojenie.strzemiona = strzemiona(100, 10); }), 40, 12],
    ['teowa z ukróconymi prętami, C70', projekt((p) => {
      p.przekroj = { ksztalt: 'teowy', bw: 300, h: 600, bf: 900, hf: 100, polka: 'gora' };
      p.materialy.beton = 'C70/85';
      p.zbrojenie.prety.push(grupa('k', 'dol', 2, 25, { warstwa: 2, odX: 1, doX: 5 }));
    }), 90, 4],
  ];
  const ID: IdSprawdzeniaSgn[] = [
    'zginanie', 'scinanie', 'skrecanie', 'scinanieISkrecanie', 'polkaISrodnik', 'zbrojenieMinimalne', 'zbrojenieMaksymalne', 'stopienStrzemion',
    'rozstawStrzemion', 'rozstawRamion', 'odstepPretow', 'otulina', 'doprowadzeniePretow', 'zakotwienieNaPodporze', 'pretyNaObwodzie',
  ];

  it.each(PRZYPADKI)('%s: podstawione liczby dają zapisany wynik', (_, p, q, T) => {
    const m = zbudujModel(p);
    const o = swobodna(m, q, T);
    let policzone = 0;
    for (const id of ID) {
      for (const k of sladSprawdzenia(m, o, id)) {
        expect(k.podstawienie + k.wzor, k.symbol).not.toMatch(/\d\.\d|NaN|Infinity|undefined/);
        expect([k.opis.length > 20, k.punkt.length > 0], k.symbol).toEqual([true, true]);
        if (k.podstawienie.includes('=')) {
          // Równowaga sił: obie strony równania muszą się zgadzać.
          const [lewa, prawa] = k.podstawienie.split('=').map(policzTex);
          expect(lewa! / prawa!, `${id}: ${k.symbol}`).toBeCloseTo(1, 2);
        } else {
          const wartosc = policzTex(k.podstawienie);
          expect(Math.abs(wartosc - k.wynik), `${id}: ${k.symbol} = ${k.podstawienie} = ${wartosc}, zapisano ${k.wynik}`)
            .toBeLessThanOrEqual(Math.max(0.006 * Math.abs(k.wynik), 0.06));
        }
        policzone++;
      }
    }
    expect(policzone).toBeGreaterThan(30);
  });

  it('ostatni krok jest równy wykorzystaniu pokazanemu w sprawdzeniu', () => {
    for (const [, p, q, T] of PRZYPADKI) {
      const m = zbudujModel(p);
      const o = swobodna(m, q, T);
      const { sprawdzenia } = nosnosciWzdluz(m, o);
      for (const id of ['zginanie', 'scinanie', 'skrecanie', 'scinanieISkrecanie'] as const) {
        const ostatni = sladSprawdzenia(m, o, id).at(-1);
        expect(ostatni?.wynik ?? 0, id).toBeCloseTo(sprawdzenia.find((s) => s.id === id)!.wytezenie, 9);
      }
    }
  });
});
