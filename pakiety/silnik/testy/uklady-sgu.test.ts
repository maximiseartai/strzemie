/** Rysy, naprężenia i ugięcia z najgorszego układu dla każdego miejsca. Wzorcem jest pełny przegląd 2^n układów, każdy policzony osobno. */
import { describe, expect, it } from 'vitest';
import { analizuj, przypadkiPodstawowe, sladObliczen, zbudujModel, zlozStan, type Obciazenie, type Projekt, type Sprawdzenie } from '../src/index.ts';
import { TABELA_ODDZIALYWAN } from '../src/dane/oddzialywania.ts';
import { polaStanu } from '../src/sgu/index.ts';
import { mnoznikPelzania } from '../src/sgu/reologia.ts';
import { ugieciaPrzesel } from '../src/sgu/ugiecia.ts';
import { belkaNaPodporach, liniowe, losowe, policz, sila, swobodna } from './pomoc.ts';

const najwieksze = (t: Float64Array) => t.reduce((a, b) => Math.max(a, b), 0);

/** Każdy układ obciążeń zmiennych z osobna: siły prawie stałe i charakterystyczne. */
function* uklady(projekt: Projekt) {
  const model = zbudujModel(projekt);
  const wynik = przypadkiPodstawowe(model);
  if (!wynik.ok) throw new Error(wynik.blad.opis);
  const przypadki = wynik.wartosc;
  const zmienne = przypadki.flatMap((p, k) => (TABELA_ODDZIALYWAN[p.dzialanie].psi ? [k] : []));
  for (let maska = 0; maska < 2 ** zmienne.length; maska++) {
    const sily = (z: (k: number) => number) => zlozStan(przypadki, przypadki.map((_, k) => {
      const j = zmienne.indexOf(k);
      return j < 0 ? 1 : (maska >> j) & 1 ? z(k) : 0;
    })).sily;
    yield { model, maska, quasi: sily((k) => TABELA_ODDZIALYWAN[przypadki[k]!.dzialanie].psi!.psi2), char: sily(() => 1) };
  }
}

function losowaCiagla(r: ReturnType<typeof losowe>): Projekt {
  const osie = [r.los() < 0.3 ? r.miedzy(0.5, 2) : 0];
  for (let i = r.z([2, 3, 4]); i > 0; i--) osie.push(osie.at(-1)! + r.miedzy(3, 8));
  const L = osie.at(-1)! + (r.los() < 0.3 ? r.miedzy(0.5, 2) : 0);
  const obciazenia: Obciazenie[] = [liniowe('g', 'G', r.miedzy(3, 15), 0, L, r.miedzy(3, 15)), liniowe('q', r.z(['A', 'C', 'E']), r.miedzy(5, 25), 0, L, r.miedzy(5, 25))];
  if (r.los() < 0.4) obciazenia.push(sila('P', r.z(['G', 'E']), r.miedzy(0.3, L - 0.3), r.miedzy(10, 60)));
  return belkaNaPodporach(osie, L, obciazenia, (p) => {
    const h = r.z([350, 400, 450, 500, 600]);
    p.ciezarWlasny = true;
    p.przekroj = r.los() < 0.3 ? { ksztalt: 'teowy', bw: 300, h, bf: 1000, hf: 120, polka: 'gora' } : { ksztalt: 'prostokat', b: 300, h };
    p.materialy.beton = r.z(['C20/25', 'C30/37', 'C40/50']);
    p.srodowisko.wiekObciazenia = r.z([7, 28, 90]);
    p.zbrojenie.prety.forEach((g) => { g.liczba = r.z([2, 3, 4, 5]); g.srednica = r.z([16, 20]); });
  });
}

describe('najgorszy układ obciążeń w użytkowalności', () => {
  it('trzecie przęsło belki 3 × 6 m wygina się o 15 mm, a nie o 1,2 mm z jednego układu', () => {
    // Belka „Ugięcie” z raportu 14: g = 8, q = 20 kN/m, magazyn, 4 fi 16 dołem i 4 fi 20 górą. Przegląd ręcznie położonych obciążeń dał 14,9 mm.
    const p = belkaNaPodporach([0, 6, 12, 18], 18, [liniowe('g', 'G', 8, 0, 18), liniowe('q', 'E', 20, 0, 18)], (q) => {
      q.ciezarWlasny = true;
      q.zbrojenie.prety[0]!.srednica = 16;
    });
    const { analiza, jedno } = policz(p);
    expect(jedno('sgu-ugiecie-3').wartosc).toBeGreaterThan(14.9 * 0.99);
    expect(jedno('sgu-ugiecie-3').wartosc).toBeLessThan(14.9 * 1.1);
    // Belka i obciążenie są symetryczne, więc przęsła skrajne muszą dać to samo.
    expect(jedno('sgu-ugiecie-1').wartosc).toBeCloseTo(jedno('sgu-ugiecie-3').wartosc, 1);
    // Stan do oglądania to dalej jeden układ.
    expect(najwieksze(analiza.stany.quasiStala.ugiecie)).toBeLessThanOrEqual(jedno('sgu-ugiecie-1').wartosc * (1 + 1e-9));

    const w = analizuj(p);
    if (!w.ok) throw new Error('statyka');
    expect(sladObliczen(w, 'sgu-ugiecie-3')[0]!.opis).toContain('tylko tu: przęsło 1, przęsło 3');
    expect(sladObliczen(w, 'sgu-ugiecie-2')[0]!.opis).toMatch(/tylko tu: przęsło 2\./);
  });

  it('o rysie nad podporą decydują oba sąsiednie przęsła, a ślad to mówi', () => {
    const w = analizuj(belkaNaPodporach([0, 6, 12, 18], 18, [liniowe('g', 'G', 10, 0, 18), liniowe('q', 'E', 20, 0, 18)], (q) => { q.zbrojenie.prety[1]!.liczba = 3; }));
    if (!w.ok) throw new Error('statyka');
    const rysa = w.analiza.sprawdzenia.find((q) => q.id === 'sgu-rysa')!;
    expect([6, 12]).toContain(rysa.x);
    const slad = sladObliczen(w, 'sgu-rysa');
    expect(slad[0]!.opis).toMatch(/tylko tu: przęsło (1, przęsło 2|2, przęsło 3)\./);
    // M_B = −0,1·g·L² − 0,1167·ψ2·q·L² (tablice belek trójprzęsłowych).
    expect(slad[0]!.wynik).toBeCloseTo(-0.1 * 10 * 36 - (7 / 60) * 0.8 * 20 * 36, 6);
    expect(slad.at(-1)!.wynik).toBe(rysa.wartosc);
  });

  it('200 losowych belek ciągłych: w żadnym z 2^n układów rysa, naprężenie ani ugięcie nie są większe', () => {
    const r = losowe(20261230);
    let porownan = 0;
    for (let k = 0; k < 200; k++) {
      const p = losowaCiagla(r);
      const { jedno } = policz(p);
      const wszystkie = [...uklady(p)];
      const momenty = wszystkie.map((u) => u.char.M);
      const historia = [Math.max, Math.min].map((f) => momenty[0]!.map((_, i) => f(...momenty.map((M) => M[i]!))));
      for (const { model, maska, quasi, char } of wszystkie) {
        const opis = `belka ${k}, układ ${maska.toString(2)}`;
        const poWszystkich = polaStanu(model, quasi, 'quasiStala', { Mrys: historia, zakres: 'ugiecie' });
        const sam = polaStanu(model, quasi, 'quasiStala', { Mrys: [char.M], zakres: 'ugiecie' });
        expect(najwieksze(poWszystkich.rysa), opis).toBeLessThanOrEqual(jedno('sgu-rysa').wartosc * 1.01 + 1e-9);
        const naprezenia = polaStanu(model, char, 'charakterystyczna', { zakres: 'przekroje' });
        const sigma = Math.max(...naprezenia.sigmaPretow.map((t) => najwieksze(t.map((v) => (Number.isNaN(v) ? 0 : v)))));
        // Sprawdzenie liczy pręty po pełzaniu, więc jego wartość jest nie mniejsza niż doraźna.
        expect(sigma, opis).toBeLessThanOrEqual(jedno('sgu-stal').wartosc * 1.01);
        ugieciaPrzesel(model, poWszystkich.ugiecie).przesla.forEach((q) => {
          // Koniec strefy zarysowanej wypada między stacjami, więc przy ugięciach poniżej 1 mm sam procent byłby za ostry.
          expect(Math.abs(q.w), `${opis}, część ${q.numer}`).toBeLessThanOrEqual(jedno(`sgu-ugiecie-${q.numer}`).wartosc * 1.01 + 0.001 * q.granica);
          porownan++;
        });
        // Belka, która nie widziała innych układów. Przy ugięciach rzędu 1 mm liczy się dokładność względem granicy.
        ugieciaPrzesel(model, sam.ugiecie).przesla.forEach((q) => {
          expect(Math.abs(q.w), `${opis}, część ${q.numer}, bez innych układów`).toBeLessThanOrEqual(jedno(`sgu-ugiecie-${q.numer}`).wartosc + 0.01 * q.granica);
        });
      }
    }
    expect(porownan).toBeGreaterThan(5000);
  }, 30_000);
});

describe('przyrost ugięcia i strzałka odwrotna', () => {
  const strop = (L: number, zmien?: (p: Projekt) => void) => policz(swobodna(L, [liniowe('g', 'G', 10, 0, L), liniowe('q', 'A', 8, 0, L)], zmien));

  it('przyrost po wykonaniu podanych ścianek ma granicę L/500, którą można zmienić albo wyłączyć', () => {
    const sciankiPodane = (p: Projekt) => { p.belka.przyrostGraniczny = 500; };
    expect(strop(5, sciankiPodane).jedno('sgu-przyrost-1')).toMatchObject({ granica: 10, status: 'spelnione' });
    const dluga = strop(8.5, sciankiPodane).jedno('sgu-przyrost-1');
    expect(dluga).toMatchObject({ granica: 17, status: 'przekroczone' });
    expect(dluga.przyjete).toBeUndefined();
    // Samo ugięcie mieści się w L/250, więc bez tego warunku belka byłaby zielona.
    expect(strop(8.5).jedno('sgu-ugiecie-1').status).not.toBe('przekroczone');
    expect(strop(8.5, (p) => { p.belka.przyrostGraniczny = 350; }).jedno('sgu-przyrost-1').granica).toBeCloseTo(8500 / 350, 9);
    expect(strop(8.5, (p) => { p.belka.przyrostGraniczny = null; }).jedno('sgu-przyrost-1')).toBeUndefined();
  });

  it('ścianki, o których projekt nie mówi, są pytaniem: liczby te same, ale belka nie jest za słaba', () => {
    const [pytanie, podane] = [strop(8.5), strop(8.5, (p) => { p.belka.przyrostGraniczny = 500; })].map((b) => b.jedno('sgu-przyrost-1')) as [Sprawdzenie, Sprawdzenie];
    expect(pytanie).toMatchObject({ przyjete: 'belka.przyrostGraniczny', status: 'nieDotyczy' });
    expect(pytanie.opis).toMatch(/^Jeśli staną na niej ścianki, mogą popękać/);
    for (const pole of ['wartosc', 'granica', 'wytezenie', 'x'] as const) expect(pytanie[pole], pole).toBe(podane[pole]);
    expect(pytanie.wytezenie).toBeGreaterThan(1);
    // Krótka belka nie zaszkodziłaby im tak czy inaczej.
    expect(strop(5).jedno('sgu-przyrost-1')).toMatchObject({ przyjete: 'belka.przyrostGraniczny', status: 'spelnione' });
  });

  it('lekkie ścianki zebrane ze stropu znaczą, że będą stały, chyba że użytkownik temu zaprzeczy', () => {
    const zeStropu = (scianki: number, zmien: (p: Projekt) => void = () => {}) => strop(8.5, (p) => {
      const q = p.obciazenia[1]!;
      if (q.rodzaj !== 'liniowe') throw new Error('obciążenie');
      q.zeStropu = { czesc: 'zmienne', strop: { id: 's', nazwa: 'Strop', warstwy: [], uzytkowanie: 'A-stropy', q: 2, scianki, rozklad: { rodzaj: 'pasmo', szerokosc: 4 } } };
      zmien(p);
    }).jedno('sgu-przyrost-1');
    expect(zeStropu(0.8)).toMatchObject({ status: 'przekroczone', granica: 17 });
    expect(zeStropu(0)).toMatchObject({ status: 'nieDotyczy', przyjete: 'belka.przyrostGraniczny' });
    expect(zeStropu(0.8, (p) => { p.belka.przyrostGraniczny = null; })).toBeUndefined();
  });

  it('przyrost to ugięcie końcowe minus doraźne od obciążeń stałych', () => {
    const p = swobodna(6, [liniowe('g', 'G', 10, 0, 6)]);
    const { model, jedno } = policz(p);
    // Belka niezarysowana od samego g: f_0 = 5·g·L⁴/(384·E·I), a M_g = 45 kNm przekracza M_cr, więc liczymy ją krótko obciążoną jak w stanie `charakterystyczna` z β = 1.
    const M = model.x.map((x) => (10 * x * (6 - x)) / 2);
    const zera = new Float64Array(M.length);
    const char = polaStanu(model, { M, V: zera, T: zera }, 'charakterystyczna');
    // β = 0,5 daje mniejszą pomoc betonu niż β = 1, więc prawdziwe f_0 jest mniejsze, a przyrost większy.
    expect(jedno('sgu-przyrost-1').wartosc).toBeGreaterThan(jedno('sgu-ugiecie-1').wartosc - najwieksze(char.ugiecie) - 1e-9);
    expect(jedno('sgu-przyrost-1').wartosc).toBeLessThan(jedno('sgu-ugiecie-1').wartosc);
  });

  it('strzałka odwrotna odejmuje się od ugięcia, ale nie od przyrostu', () => {
    const [bez, z] = [strop(7), strop(7, (p) => { p.belka.strzalkaOdwrotna = 10; })];
    expect(z.jedno('sgu-ugiecie-1').wartosc).toBeCloseTo(bez.jedno('sgu-ugiecie-1').wartosc - 10, 6);
    expect(z.jedno('sgu-przyrost-1').wartosc).toBe(bez.jedno('sgu-przyrost-1').wartosc);
    expect(strop(7, (p) => { p.belka.strzalkaOdwrotna = 30; }).analiza.uwagi.some((u) => u.pole === 'belka.strzalkaOdwrotna')).toBe(true);
    expect(z.analiza.uwagi.some((u) => u.pole === 'belka.strzalkaOdwrotna')).toBe(false);
  });
});

describe('pełzanie nieliniowe', () => {
  it('mnożnik (3.7): tabela z raportu 12', () => {
    for (const [k, m] of [[0.3, 1], [0.45, 1], [0.5, 1.08], [0.6, 1.25], [0.7, 1.45]] as const) expect(mnoznikPelzania(k)).toBeCloseTo(m, 2);
  });

  const belka = (q: number, wiek = 28) => swobodna(6, [liniowe('g', 'G', q, 0, 6)], (p) => { p.srodowisko.wiekObciazenia = wiek; });

  it('ponad 0,45·f_ck to informacja, a nie przekroczenie, i większe ugięcie', () => {
    const mocno = policz(belka(38));
    const s = mocno.jedno('sgu-beton-quasi-stala');
    expect(s.wytezenie).toBeGreaterThan(1);
    expect(s.status).toBe('nieDotyczy');
    expect(mocno.analiza.uwagi.some((u) => u.tresc.includes('pełza wtedy mocniej'))).toBe(true);
    const liniowo = analizuj(belka(38), { pelzanieLiniowe: true });
    if (!liniowo.ok) throw new Error('statyka');
    const f = liniowo.analiza.sprawdzenia.find((q) => q.id === 'sgu-ugiecie-1')!.wartosc;
    expect(mocno.jedno('sgu-ugiecie-1').wartosc).toBeGreaterThan(f * 1.01);

    const slabo = policz(belka(15));
    expect(slabo.jedno('sgu-beton-quasi-stala').status).toBe('spelnione');
    expect(slabo.analiza.uwagi).toEqual([]);
  });

  it('granica zależy od wytrzymałości w chwili obciążenia: C30/37 po 7 dniach ma 9,7 MPa zamiast 13,5', () => {
    expect(policz(belka(15)).jedno('sgu-beton-quasi-stala').granica).toBeCloseTo(13.5, 9);
    // β_cc = exp(0,25·(1 − 2)) = 0,7788, f_cm = 29,59, f_ck = 21,59.
    expect(policz(belka(15, 7)).jedno('sgu-beton-quasi-stala').granica).toBeCloseTo(0.45 * (38 * Math.exp(-0.25) - 8), 9);
  });
});
