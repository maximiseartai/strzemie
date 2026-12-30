import { describe, expect, it } from 'vitest';
import {
  GATUNKI_STALI, KLASY_BETONU, nowyProjekt, PRZYKLADY, przypadkiPodstawowe, wspolczynnikiStanu, zbudujModel, zlozStan,
  type IdStanu, type Model, type PolaStanu, type Projekt, type Przypadek,
} from '../src/index.ts';
import { polaStanu, przygotujUzytkowanie, sladSgu, sprawdzeniaSgu } from '../src/sgu/index.ts';
import { zbrojenieMinimalne } from '../src/sgu/rysy.ts';
import { krzywiznaTemperatury, popekaneUkosnie } from '../src/sgu/pola.ts';

const STANY: IdStanu[] = ['teraz', 'sgn', 'charakterystyczna', 'quasiStala'];

function policz(projekt: Projekt): { model: Model; przypadki: Przypadek[]; stany: Record<IdStanu, PolaStanu> } {
  const model = zbudujModel(projekt);
  const przypadki = przypadkiPodstawowe(model);
  if (!przypadki.ok) throw new Error(przypadki.blad.opis);
  const sily = (stan: IdStanu) => zlozStan(przypadki.wartosc, wspolczynnikiStanu(model, przypadki.wartosc, stan)).sily;
  const charakterystyczna = polaStanu(model, sily('charakterystyczna'), 'charakterystyczna');
  const historia = { Mrys: [charakterystyczna.sily.M], ukosne: popekaneUkosnie(charakterystyczna) };
  const stany = Object.fromEntries(STANY.map((stan) =>
    [stan, polaStanu(model, sily(stan), stan, stan === 'quasiStala' ? historia : {})])) as Record<IdStanu, PolaStanu>;
  return { model, przypadki: przypadki.wartosc, stany };
}

const najwieksze = (t: Float64Array) => t.reduce((a, b) => Math.max(a, b), -Infinity);

/** Ta sama sztuczka co w sgu-przekroj.test.ts: losowe, ale powtarzalne. */
function losowe(ziarno: number) {
  let a = ziarno;
  const u = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  return { miedzy: (od: number, do_: number) => od + (do_ - od) * u(), wybierz: <T,>(z: readonly T[]): T => z[Math.floor(u() * z.length)]! };
}

/** Belki obciążone blisko momentu rysującego, bo tam rozstrzyga się, czy przekrój pęka. */
function losowaBelka(r: ReturnType<typeof losowe>): Projekt {
  const p = nowyProjekt();
  const L = r.miedzy(3, 10);
  p.belka.dlugosc = L;
  p.belka.podpory[1]!.x = L;
  if (r.wybierz([true, false])) p.belka.podpory.push({ ...p.belka.podpory[1]!, id: 'C', x: L * r.miedzy(0.3, 0.7) });
  p.przekroj = { ksztalt: 'prostokat', b: r.miedzy(200, 450), h: r.miedzy(300, 800) };
  p.materialy.beton = r.wybierz(KLASY_BETONU);
  p.materialy.stalPodluzna = r.wybierz(GATUNKI_STALI);
  p.srodowisko = { ekspozycja: 'XC3', wilgotnosc: r.miedzy(40, 90), wiekObciazenia: r.miedzy(3, 90) };
  p.zbrojenie.prety.forEach((g) => { g.doX = L; g.srednica = r.wybierz([12, 16, 20, 25]); g.liczba = r.wybierz([2, 3, 4]); });
  p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: L, srednica: 8, ramiona: 2, rozstaw: 200 }];
  p.obciazenia = [{ id: 'q', nazwa: 'q', dzialanie: 'A', rodzaj: 'liniowe', x1: 0, x2: L, q1: r.miedzy(2, 30), q2: r.miedzy(2, 30), mimosrod: 0 }];
  return p;
}

describe('zarysowanie w kolejnych stanach', () => {
  const sprawdz = (projekt: Projekt, opis: string) => {
    const { model, stany: { charakterystyczna, quasiStala } } = policz(projekt);
    charakterystyczna.zarysowany.forEach((rysa, i) => {
      if (rysa) expect(quasiStala.zarysowany[i], `${opis}, x = ${model.x[i]}`).toBe(rysa);
    });
    return charakterystyczna.zarysowany.some((v) => v === 1) && charakterystyczna.zarysowany.some((v) => v === 0);
  };

  it('przekrój zarysowany w stanie charakterystycznym jest zarysowany także po latach, 100 losowych belek', () => {
    const r = losowe(3030);
    const czesciowoZarysowane = Array.from({ length: 100 }, (_, i) => sprawdz(losowaBelka(r), `belka ${i}`)).filter(Boolean);
    expect(czesciowoZarysowane.length).toBeGreaterThan(50);
  });

  it('belka balkonowa B3 pęka górą nad podporą i po latach rysa tam zostaje', () => {
    const { projekt } = PRZYKLADY.find((p) => p.id === 'B3')!;
    sprawdz(projekt, 'B3');
    const { model, stany } = policz(projekt);
    const gora = Array.from(model.x.keys()).filter((i) => stany.charakterystyczna.sily.M[i]! < 0 && stany.charakterystyczna.zarysowany[i] === 1);
    expect(gora.length).toBeGreaterThan(0);
    for (const i of gora) expect(stany.quasiStala.rysa[i]).toBeGreaterThan(0);
  });
});

describe('pola stanu', () => {
  it('ugięcie niezarysowanej belki to 5qL⁴/384EI', () => {
    const p = nowyProjekt();
    p.zbrojenie.prety = [];
    p.ciezarWlasny = false;
    p.obciazenia = [{ id: 'q', nazwa: 'q', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: 6, q1: 5, q2: 5, mimosrod: 0 }];
    const { stany: { teraz } } = policz(p);
    expect(teraz.zarysowany.every((z) => z === 0)).toBe(true);
    // C30/37: Ecm = 22000·3,8^0,3 = 32 836,6 MPa, I = 300·500³/12 = 3,125·10⁹ mm⁴.
    const f = (5 * 5 * 6000 ** 4) / (384 * 22_000 * 3.8 ** 0.3 * 3.125e9);
    expect(najwieksze(teraz.ugiecie) / f).toBeCloseTo(1, 4);
  });

  it('pręty mają naprężenie tam, gdzie są, a strzemiona tylko w swoich strefach', () => {
    const p = nowyProjekt();
    p.zbrojenie.prety.push({ id: 'dol-2', polozenie: 'dol', warstwa: 1, liczba: 2, srednica: 20, odX: 1.5, doX: 4.5 });
    p.zbrojenie.strzemiona = p.zbrojenie.strzemiona.filter((s) => s.id !== 's-2');
    const { model, stany } = policz(p);
    for (const stan of STANY) {
      const { sigmaPretow, sigmaStrzemion } = stany[stan];
      model.x.forEach((x, i) => {
        const srodek = x > 1.5 && x < 4.5;
        if (x === 1.5 || x === 4.5) return;
        expect(Number.isFinite(sigmaPretow[2]![i]), `${stan}, dol-2 w ${x}`).toBe(srodek);
        expect(Number.isFinite(sigmaStrzemion[i]), `${stan}, strzemiona w ${x}`).toBe(!srodek);
        expect(Number.isFinite(sigmaPretow[0]![i])).toBe(true);
      });
    }
  });

  it('strzemiona pracują dopiero po przekroczeniu nośności samego betonu, a przy V = VRd,s osiągają granicę plastyczności', () => {
    const p = nowyProjekt();
    const { stany: male } = policz(p);
    expect(najwieksze(male.teraz.sigmaStrzemion)).toBe(0);
    p.obciazenia = [{ id: 'P', nazwa: 'P', dzialanie: 'G', rodzaj: 'sila', x: 3, P: 400, mimosrod: 0 }];
    p.ciezarWlasny = false;
    p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 6, srednica: 8, ramiona: 2, rozstaw: 200 }];
    const { model, stany } = policz(p);
    // V = 1,35·400/2 = 270 kN ponad VRd,s = 2·50,27/200·0,9·457·434,8·2 = 179,8 kN: strzemiona płyną.
    expect(stany.sgn.sigmaStrzemion[40]).toBeCloseTo(500 / 1.15, 6);
    // V = 200 kN bez współczynników: σ = V·s/(Asw·z·cot θ) = 200000·200/(100,53·411,3·2) = 483,7 MPa.
    expect(model.x[40]).toBeCloseTo(1.5, 6);
    expect(stany.teraz.sigmaStrzemion[40]).toBeCloseTo((200_000 * 200) / (2 * Math.PI * 16 * 0.9 * 457 * 2), 3);
  });

  it('oś obojętna: w całym przekroju w środku ciężkości, w rysie tam, gdzie b·x²/2 = αe·As·(d - x), a bez momentu jej nie ma', () => {
    const p = nowyProjekt();
    p.zbrojenie.prety = [p.zbrojenie.prety[0]!];
    p.ciezarWlasny = false;
    p.obciazenia = [{ id: 'P', nazwa: 'P', dzialanie: 'G', rodzaj: 'sila', x: 3, P: 60, mimosrod: 0 }];
    const { model, stany } = policz(p);
    const { yOsi, zarysowany } = stany.charakterystyczna;
    expect(yOsi[0]).toBeNaN();
    const bezRysy = model.x.findIndex((x) => x > 0.2);
    const alfa = 200_000 / (22_000 * 3.8 ** 0.3);
    const [As, d] = [400 * Math.PI, 457];
    expect(zarysowany[bezRysy]).toBe(0);
    expect(yOsi[bezRysy]).toBeCloseTo((150_000 * 250 + (alfa - 1) * As * 43) / (150_000 + (alfa - 1) * As), 6);
    const srodek = model.x.indexOf(3);
    const x = (alfa * As * (Math.sqrt(1 + (2 * 300 * d) / (alfa * As)) - 1)) / 300;
    expect(zarysowany[srodek]).toBe(1);
    expect(yOsi[srodek]).toBeCloseTo(500 - x, 6);
  });

  it('rysa spiralna nie zmienia naprężeń od zginania: przekrój bez rysy prostopadłej liczymy dalej jak cały', () => {
    const p = nowyProjekt();
    p.obciazenia = [{ id: 'T', nazwa: 'T', dzialanie: 'G', rodzaj: 'skrecajacy', x: 3, T: 120 }];
    const { model, stany: { teraz } } = policz(p);
    const i = model.x.findIndex((x) => x > 0.5);
    expect(teraz.zarysowany[i]).toBe(2);
    // Rysy spiralne co 0,6h, a domieszka ścinania od ciężaru własnego lekko je zagęszcza.
    expect(teraz.rozstawRysSkosnych[i]! / (0.6 * 500)).toBeCloseTo(1, 1);
    expect(teraz.rysaSkosna[i]).toBeGreaterThan(0);
    expect(teraz.rozstawRys[i]).toBe(0);
    expect(teraz.sigmaBetonuDol[i]).toBeCloseTo(-teraz.sigmaBetonuGora[i]!, 0);
  });

  it('po latach belka wygina się bardziej niż od razu, bo beton pełza i się kurczy', () => {
    const p = nowyProjekt();
    p.obciazenia = p.obciazenia.filter((o) => o.dzialanie === 'G');
    const { stany } = policz(p);
    expect(najwieksze(stany.quasiStala.ugiecie)).toBeGreaterThan(1.5 * najwieksze(stany.charakterystyczna.ugiecie));
  });

  it('cieplejsza góra wygina belkę w górę o αT·ΔT·L²/8h', () => {
    const p = nowyProjekt();
    p.ciezarWlasny = false;
    p.obciazenia = [{ id: 't', nazwa: 't', dzialanie: 'A', rodzaj: 'temperatura', roznica: 15 }];
    const model = zbudujModel(p);
    const zera = () => new Float64Array(model.x.length);
    const pola = polaStanu(model, { M: zera(), V: zera(), T: zera() }, 'teraz', { wymuszona: krzywiznaTemperatury(model, () => 1) });
    expect(Math.min(...pola.ugiecie)).toBeCloseTo((-10e-6 * 15 * 6000 ** 2) / (8 * 500), 6);
  });
});

describe('sprawdzenia użytkowalności', () => {
  const sprawdzenia = (projekt: Projekt) => {
    const { model, przypadki, stany } = policz(projekt);
    const wynik = sprawdzeniaSgu(przygotujUzytkowanie(model, przypadki));
    const slad = (id: string) => sladSgu(model, przypadki, id);
    return { model, stany, ...wynik, slad, jedno: (id: string) => wynik.sprawdzenia.find((s) => s.id === id)! };
  };

  it('każdy ślad kończy się tą samą wartością, którą pokazuje sprawdzenie', () => {
    const p = nowyProjekt();
    p.srodowisko.ekspozycja = 'XD1';
    const s = sprawdzenia(p);
    const wynik = (id: string, symbol: string) => s.slad(id).find((k) => k.symbol === symbol)!.wynik;
    expect(wynik('sgu-rysa', 'w_k')).toBe(s.jedno('sgu-rysa').wartosc);
    expect(wynik('sgu-ugiecie-1', 'f')).toBe(s.jedno('sgu-ugiecie-1').wartosc);
    expect(wynik('sgu-stal', String.raw`\sigma_s`)).toBe(s.jedno('sgu-stal').wartosc);
    expect(wynik('sgu-beton-charakterystyczna', String.raw`\sigma_c`)).toBe(s.jedno('sgu-beton-charakterystyczna').wartosc);
    expect(wynik('sgu-as-min-dol', 'A_{s,min}')).toBe(s.jedno('sgu-as-min-dol').granica);
    expect(s.jedno('sgu-rysa').wartosc).toBeCloseTo(najwieksze(s.stany.quasiStala.rysa), 9);
    for (const { id } of s.sprawdzenia) {
      for (const k of s.slad(id)) {
        expect(k.podstawienie, `${id}, ${k.symbol}`).not.toMatch(/NaN|Infinity|undefined|\d\.\d/);
        expect(k.punkt, `${id}, ${k.symbol}`).not.toBe('');
      }
    }
  });

  it('polskie k1 = 1,0: granica dla betonu to pełne fck, ale tylko w klasach XD i XS', () => {
    const p = nowyProjekt();
    expect(sprawdzenia(p).jedno('sgu-beton-charakterystyczna').status).toBe('nieDotyczy');
    p.srodowisko.ekspozycja = 'XD1';
    expect(sprawdzenia(p).jedno('sgu-beton-charakterystyczna').granica).toBe(30);
    expect(sprawdzenia(p).jedno('sgu-beton-quasi-stala').granica).toBeCloseTo(13.5, 9);
    expect(sprawdzenia(p).jedno('sgu-stal').granica).toBe(400);
  });

  it('ugięcie każdego przęsła i wspornika ma własną granicę, a wspornik podwójną długość', () => {
    const p = nowyProjekt();
    p.belka.dlugosc = 8;
    p.belka.podpory[1]!.x = 6;
    p.obciazenia.forEach((o) => { if (o.rodzaj === 'liniowe') o.x2 = 8; });
    p.zbrojenie.prety.forEach((g) => { g.doX = 8; });
    const s = sprawdzenia(p);
    expect(s.jedno('sgu-ugiecie-1').granica).toBeCloseTo(24, 9);
    expect(s.jedno('sgu-ugiecie-2').granica).toBeCloseTo(16, 9);
    expect(s.jedno('sgu-ugiecie-2').nazwa).toBe('Ugięcie, prawy wspornik');
    expect(najwieksze(s.wytezenia.ugiecie)).toBeCloseTo(Math.max(s.jedno('sgu-ugiecie-1').wytezenie, s.jedno('sgu-ugiecie-2').wytezenie), 9);
  });

  it('cieńsze pręty o tym samym polu dają węższe rysy', () => {
    const grube = nowyProjekt();
    grube.zbrojenie.prety[0] = { ...grube.zbrojenie.prety[0]!, liczba: 2, srednica: 28 };
    const cienkie = nowyProjekt();
    cienkie.zbrojenie.prety[0] = { ...cienkie.zbrojenie.prety[0]!, liczba: 8, srednica: 14 };
    expect(sprawdzenia(cienkie).jedno('sgu-rysa').wartosc).toBeLessThan(sprawdzenia(grube).jedno('sgu-rysa').wartosc);
  });

  it('zbrojenie minimalne prostokąta: 0,4·k·fctm·Act/fyk', () => {
    const p = nowyProjekt();
    p.zbrojenie.prety = [p.zbrojenie.prety[0]!];
    p.przekroj = { ksztalt: 'prostokat', b: 300, h: 550 };
    const model = zbudujModel(p);
    // αe = 6,091, As = 1256,6, d = 507: środek przekroju sprowadzonego 266,3 mm od spodu. k = 1 - 0,35·250/500 = 0,825.
    const A = 300 * 550 + (200_000 / (22_000 * 3.8 ** 0.3) - 1) * 400 * Math.PI;
    const yc = (300 * 550 * 275 + (A - 300 * 550) * 43) / A;
    const oczekiwane = (0.4 * 0.825 * 0.3 * 30 ** (2 / 3) * 300 * yc) / 500;
    expect(zbrojenieMinimalne(model, model.sekcje[0]!, 'dol').AsMin).toBeCloseTo(oczekiwane, 6);
  });
});
