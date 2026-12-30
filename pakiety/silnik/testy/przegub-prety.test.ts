/** Pręty przy przegubie: podział, siła przy zerowym momencie i jej zakotwienie, policzone tu osobno ze wzorów 8.4 i 9.2.1.4. */
import { describe, expect, it } from 'vitest';
import { analizuj, kawalkiPreta, RODZAJE_PRZEGUBOW, sladObliczen, wykazStali, type GrupaPretow, type IdRodzajuPrzegubu, type Projekt } from '../src/index.ts';
import { warunekBeta } from '../src/sgn/zakotwienie-podpory.ts';
import { potracenie90 } from '../src/wykaz/ksztalt.ts';
import { belkaNaPodporach, liniowe, podpora, policz, sila } from './pomoc.ts';

const przegub = (x: number, rodzaj: IdRodzajuPrzegubu = 'przegub', id = `p${x}`) => ({ id, x, zwalnia: { ...RODZAJE_PRZEGUBOW[rodzaj].zwalnia } });
const zPrzegubami = (L: number, ...przeguby: ReturnType<typeof przegub>[]): Projekt['belka'] => ({ dlugosc: L, podpory: [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', L, 'przegubowaPrzesuwna')], przeguby });
const pret = (polozenie: 'dol' | 'gora', odX: number, doX: number, liczba = 4, srednica = 16): GrupaPretow => ({ id: `${polozenie}${odX}`, polozenie, warstwa: 1, liczba, srednica, odX, doX });

describe('podział pręta w przegubie', () => {
  const b = zPrzegubami(18, przegub(10.8), przegub(7.2));
  it('pręt przez całą belkę to trzy kawałki, a każdy koniec wie, co go trzyma', () => {
    expect(kawalkiPreta(b, { odX: 0, doX: 18 })).toEqual([
      { od: 0, do: 7.2, lewy: 'koniecBelki', prawy: 'przegub' }, { od: 7.2, do: 10.8, lewy: 'przegub', prawy: 'przegub' }, { od: 10.8, do: 18, lewy: 'przegub', prawy: 'koniecBelki' },
    ]);
  });
  it.each([
    ['kończy się 3 cm przed osią, bo ma otulinę', { odX: 1, doX: 7.17 }, [{ od: 1, do: 7.2, lewy: 'wBelce', prawy: 'przegub' }]],
    ['wystaje 3 cm za oś', { odX: 1, doX: 7.23 }, [{ od: 1, do: 7.2, lewy: 'wBelce', prawy: 'przegub' }]],
    ['zaczyna się 3 cm za osią', { odX: 7.23, doX: 9 }, [{ od: 7.2, do: 9, lewy: 'przegub', prawy: 'wBelce' }]],
    ['kończy się pół metra wcześniej, więc przegub go nie dotyczy', { odX: 1, doX: 6.7 }, [{ od: 1, do: 6.7, lewy: 'wBelce', prawy: 'wBelce' }]],
  ] as const)('%s', (_, zakres, wynik) => expect(kawalkiPreta(b, zakres)).toEqual(wynik));
  it('łyżwa przenosi moment, więc trzyma pręt, a belka bez przegubów ma pręty takie, jak wpisano', () => {
    expect(kawalkiPreta(zPrzegubami(6, przegub(3, 'lyzwa')), { odX: 0, doX: 6 }).map((k) => [k.lewy, k.prawy])).toEqual([['koniecBelki', 'polaczenie'], ['polaczenie', 'koniecBelki']]);
    expect(kawalkiPreta(zPrzegubami(6), { odX: 0.5, doX: 6 })).toEqual([{ od: 0.5, do: 6, lewy: 'wBelce', prawy: 'koniecBelki' }]);
  });
});

/** Wspornik 2 m, na nim belka 5 m. Obciążenie tylko na belce, więc w przegubie V = 1,35·q·5/2. */
const q = 30;
const V = (1.35 * q * 5) / 2;
function wspornikZBelka(prety: GrupaPretow[], zmien: (p: Projekt) => void = () => {}): Projekt {
  return belkaNaPodporach([0, 7], 7, [liniowe('g', 'G', q, 2, 7)], (p) => {
    p.belka = { dlugosc: 7, podpory: [podpora('A', 0, 'utwierdzenie', { szerokosc: 400, zakotwienie: 900 }), podpora('B', 7, 'przegubowaPrzesuwna')], przeguby: [przegub(2)] };
    p.parametry = { ...p.parametry, kombinacja: '6.10', gammaGsup: 1.35, cotTheta: 2 };
    p.zbrojenie.prety = prety;
    zmien(p);
  });
}
const CIAGLE = () => [pret('dol', 0, 7, 4, 20), pret('gora', 0, 7, 5, 20)];

/** Zakotwienie zagiętego pręta, wzory (8.2) do (8.6). C30/37: f_ctk,0,05 = 0,7·0,3·30^(2/3). Zagięcie nic nie skraca, bo z boku nie ma 3 średnic betonu. */
const lbdZWzoru = (fi: number, F: number, As: number, dobra: boolean, gammaC: number) => {
  const fbd = (2.25 * (dobra ? 1 : 0.7) * 0.7 * 0.3 * 30 ** (2 / 3)) / gammaC;
  const lbrqd = (fi / 4) * ((F * 1e3) / As / fbd);
  return Math.max(lbrqd, 10 * fi, 100);
};
const pole = (n: number, fi: number) => (n * Math.PI * fi ** 2) / 4;

describe('siła w pręcie przy zerowym momencie, (9.3)', () => {
  it.each([[2, 1], [2.5, 1.25], [1.2, 1]])('ctg θ = %f daje F = V · max(a_l/z; 1) = %f V', (cotTheta, krotnie) => {
    const w = policz(wspornikZBelka(CIAGLE(), (p) => { p.parametry.cotTheta = cotTheta; p.parametry.cotThetaMin = 1; p.parametry.cotThetaMax = 2.5; }));
    const slad = sladObliczen({ ok: true, ...w } as never, 'zakotwieniePrzyPrzegubie');
    // a_l = z·ctg θ/2, 9.2.1.3(2).
    expect(slad.find((k) => k.symbol === 'F_{Ed}')!.wynik).toBeCloseTo(krotnie * V, 6);
  });

  it('po stronie wspornika ciągnie górne pręty, a po stronie belki dolne, i oba końce mają długość ze wzoru', () => {
    // Cienkie pręty z jednej strony naraz, żeby decydował znany koniec.
    for (const [prety, As, dobra] of [
      [[pret('gora', 0, 2, 5, 20), pret('gora', 0, 2, 2, 20), pret('gora', 2, 7, 2, 12), pret('dol', 0, 2, 2, 20), pret('dol', 2, 7, 12, 20)], pole(7, 20), false],
      [[pret('gora', 0, 7, 12, 20), pret('dol', 0, 2, 2, 20), pret('dol', 2, 7, 3, 20)], pole(3, 20), true],
    ] as const) {
      const p = wspornikZBelka(prety.map((g, i) => ({ ...g, id: `g${i}` })), (r) => { r.przekroj = { ksztalt: 'prostokat', b: 700, h: 600 }; });
      const { model, jedno } = policz(p);
      const s = jedno('zakotwieniePrzyPrzegubie');
      const lbd = lbdZWzoru(20, V, As, dobra, model.projekt.parametry.gammaC);
      expect(s.wartosc).toBeCloseTo(lbd, 6);
      // Między otulinami 25 mm i strzemionami 8 mm, minus średnica.
      expect(s.granica).toBeCloseTo(600 - 2 * (model.projekt.zbrojenie.otulina + 8) - 20, 9);
      expect(s).toMatchObject({ x: 2, status: 'blisko' });
      expect(s.opis).toContain('Zagnij pręty');
    }
  });

  it('gdy przegub stoi nad podporą, obie części leżą na jej połowie i ciągną dolne pręty', () => {
    const p = belkaNaPodporach([0, 5, 10], 10, [liniowe('g', 'G', q, 0, 10)], (r) => { r.belka.przeguby = [przegub(5)]; r.parametry = { ...r.parametry, kombinacja: '6.10', cotTheta: 2 }; });
    const { model, jedno } = policz(p);
    const s = jedno('zakotwieniePrzyPrzegubie');
    expect(s.wartosc).toBeCloseTo(lbdZWzoru(20, V, pole(4, 20), true, model.projekt.parametry.gammaC), 6);
    expect(s.granica).toBeCloseTo(125 - 25 + (500 - 2 * 33 - 20), 9);
    expect(jedno('doprowadzeniePretow').status).toBe('spelnione');
  });
});

describe('ta sama belka z prętami ciągłymi i zakończonymi przy przegubie', () => {
  const reczne = (luz: number) => [
    pret('dol', 0, 2 - luz, 4, 20), pret('dol', 2 + luz, 7, 4, 20), pret('gora', 0, 2 - luz, 5, 20), pret('gora', 2 + luz, 7, 5, 20),
  ];
  const wynik = (prety: GrupaPretow[]) => {
    const p = wspornikZBelka(prety);
    const w = analizuj(p);
    if (!w.ok) throw new Error('nie stoi');
    const { analiza } = w;
    return {
      sprawdzenia: analiza.sprawdzenia.map((s) => [s.id, s.status, s.wytezenie, s.opis]), MRd: [...analiza.nosnosci.MRdDol, ...analiza.nosnosci.MRdGora],
      prety: wykazStali(p, w).pozycje.map((k) => [k.liczba, k.srednica, k.dlugosc, k.ksztalt.odcinki]), uwagi: analiza.uwagi,
    };
  };
  it.each([0, 0.03])('luz %f m: nośności, warunki i wykaz są te same', (luz) => {
    const [ciagle, zakonczone] = [wynik(CIAGLE()), wynik(reczne(luz))];
    expect(zakonczone.sprawdzenia).toEqual(ciagle.sprawdzenia);
    expect(zakonczone.MRd).toEqual(ciagle.MRd);
    expect(zakonczone.prety).toEqual(ciagle.prety);
  });
  it('uwaga mówi, co program zrobił, i nie każe już dzielić prętów ręcznie', () => {
    const tresc = (prety: GrupaPretow[]) => wynik(prety).uwagi.map((u) => u.tresc).filter((t) => t.includes('dzieli tam pręty'));
    expect(tresc(CIAGLE())).toHaveLength(1);
    expect(tresc(reczne(0))).toHaveLength(0);
  });
});

describe('warunek jest czerwony', () => {
  const jedno = (prety: GrupaPretow[], zmien?: (p: Projekt) => void) => policz(wspornikZBelka(prety, zmien));
  it('gdy zagięty pręt się nie mieści: dwa grube pręty w niskiej belce', () => {
    const { jedno: s, model } = jedno([pret('dol', 0, 7, 2, 28), pret('gora', 0, 7, 2, 28)], (p) => { p.przekroj = { ksztalt: 'prostokat', b: 300, h: 300 }; });
    const w = s('zakotwieniePrzyPrzegubie');
    expect(w.wartosc).toBeCloseTo(lbdZWzoru(28, V, pole(2, 28), false, model.projekt.parametry.gammaC), 6);
    expect(w.granica).toBeCloseTo(300 - 66 - 28, 9);
    expect(w.status).toBe('przekroczone');
    expect(w.opis).toContain('nie mają gdzie się zakotwić');
  });
  it('gdy pręty by popłynęły, choć mieszczą się po zagięciu', () => {
    const w = jedno([pret('dol', 0, 7, 4, 20), pret('gora', 2, 7, 4, 20), pret('gora', 0, 2, 2, 8)], (p) => { p.przekroj = { ksztalt: 'prostokat', b: 300, h: 900 }; }).jedno('zakotwieniePrzyPrzegubie');
    expect(w.wytezenie).toBeCloseTo((V * 1e3) / pole(2, 8) / (500 / 1.15), 6);
    expect(w).toMatchObject({ status: 'przekroczone' });
    expect(w.opis).toContain('Dodaj tam pręty');
  });
  it('gdy po stronie rozciąganej nie ma prętów, a dolne kończące się pół metra przed przegubem dalej psują zginanie', () => {
    const bezGornych = jedno([pret('dol', 0, 7, 4, 20), pret('gora', 2, 7, 4, 20)]).jedno('zakotwieniePrzyPrzegubie');
    expect(bezGornych.wytezenie).toBe(Infinity);
    expect(bezGornych.opis).toContain('Pręty górne nie dochodzą do przegubu w x = 2,00 m');
    const zaKrotkie = jedno([pret('dol', 0, 2, 4, 20), pret('dol', 2.5, 7, 4, 20), pret('gora', 0, 7, 5, 20)]);
    expect(zaKrotkie.jedno('zakotwieniePrzyPrzegubie').status).toBe('przekroczone');
    expect(zaKrotkie.jedno('zginanie').status).toBe('przekroczone');
    expect(zaKrotkie.jedno('doprowadzeniePretow').opis).toContain('przegubu w x = 2,00 m');
  });
  it('a belka bez przegubu nie ma tego warunku wcale', () => {
    expect(policz(belkaNaPodporach([0, 6], 6, [liniowe('g', 'G', 10, 0, 6)])).analiza.sprawdzenia.some((s) => s.id === 'zakotwieniePrzyPrzegubie')).toBe(false);
    // Teleskop i łyżwa przenoszą moment, więc nie ma końca, w którym byłby zerowy.
    expect(jedno(CIAGLE(), (p) => { p.belka.przeguby = [przegub(2, 'teleskop')]; }).analiza.sprawdzenia.some((s) => s.id === 'zakotwieniePrzyPrzegubie')).toBe(false);
  });
});

it('wykaz: pręt kończy się otuliną przed osią przegubu, a ramię ma tyle, ile wynosi l_bd', () => {
  const p = wspornikZBelka([pret('dol', 0, 7, 4, 20), pret('gora', 0, 7, 3, 20)]);
  const w = analizuj(p);
  if (!w.ok) throw new Error('nie stoi');
  const prawe = wykazStali(p, w).prety.filter((k) => k.odX > 1.9 && w.model.projekt.zbrojenie.prety[k.indeksGrupy]!.polozenie === 'dol');
  expect(prawe).toHaveLength(4);
  const lbd = lbdZWzoru(20, V, pole(4, 20), true, w.model.projekt.parametry.gammaC);
  for (const k of prawe) {
    expect(k.odX).toBeCloseTo(2 + 0.025, 9);
    expect(k.ramieOd).toBe(Math.ceil((lbd + potracenie90(20)) / 10 - 1e-6) * 10);
  }
  // Górny pręt po tej stronie jest ściskany, więc kończy się na prosto.
  expect(wykazStali(p, w).prety.filter((k) => k.odX > 1.9 && k.y > 250).every((k) => k.ramieOd === 0)).toBe(true);
});

it.each([[6.3, false], [7.5, true]])('siła blisko podpory B, przegub w x = %f m: redukcję β wolno zastosować: %s', (x, wolno) => {
  // Górne pręty fi 25 mają nad podporą pełną siłę, gdy do przegubu razem z zagięciem mieści się l_bd = 25/4 · 434,8/f_bd, czyli ok. 1,2 m.
  const { analiza, model } = policz(belkaNaPodporach([0, 6, 12], 12, [liniowe('g', 'G', 10, 0, 12), sila('P', 'G', 5.6, 200)], (p) => {
    p.zbrojenie.prety = [pret('dol', 0, 12, 4, 20), pret('gora', 0, 12, 4, 25)];
    p.belka.przeguby = [przegub(x)];
  }));
  expect(warunekBeta(model, analiza.sgn)(model.projekt.belka.podpory[1]!, -1, 0.4, 250)).toBe(wolno);
});
