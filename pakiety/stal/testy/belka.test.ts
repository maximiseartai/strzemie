import { describe, expect, it } from 'vitest';
import { KOMBINACJA_PL } from '@strzemie/silnik/wspolne';
import { belkaZProfilem, dobierzProfil, krokiBelki, krokiUproszczone, policzBelke, probaProfilu, przekrojDwuteowy, przekrojeSerii, SERIE_BELEK, sprawdzeniaBelki, type BelkaBezProfilu, type KtoTrzymaPas, type WynikBelki } from '../src/index.ts';
import { policzTex } from '../../silnik/testy/policz-tex.ts';
import { klasaPrzyZginaniu } from '../src/klasa.ts';
import { nosnoscZeScinaniemNmm, nosnoscScinaniaN } from '../src/nosnosc.ts';
import { rownowaznyMoment, wspolczynnikZwichrzenia } from '../src/zwichrzenie.ts';

const STROP: BelkaBezProfilu = {
  rozpietoscM: 6, gatunek: 'S235', ktoTrzyma: { rodzaj: 'nikt' }, obciazenieNa: 'gornyPas', metoda: 'walcowane', ugiecieGraniczne: 250,
  skladniki: [{ dzialanie: 'G', kNm: 10 }, { dzialanie: 'B', kNm: 7.5 }], parametry: KOMBINACJA_PL,
};

function policz(nazwa: string, zmiany: Partial<BelkaBezProfilu> = {}): WynikBelki {
  const policzona = policzBelke(belkaZProfilem({ ...STROP, ...zmiany }, przekrojDwuteowy(nazwa)!).belka);

  if (!policzona.ok) throw new Error(policzona.powod);

  return policzona.wynik;
}

const trzyma = (...gdzieM: number[]): KtoTrzymaPas => ({ rodzaj: 'belki', gdzieM });

describe('kto trzyma górny pas', () => {
  it('im gęściej, tym większa nośność, a pod płytą zostaje cała nośność przekroju', () => {
    const nosnosci = [{ rodzaj: 'nikt' } as const, trzyma(3), trzyma(2, 4), trzyma(1.5, 3, 4.5), { rodzaj: 'plyta' } as const].map((ktoTrzyma) => policz('IPE 300', { ktoTrzyma }).MbRdKNm);

    expect(nosnosci).toEqual(nosnosci.toSorted((a, b) => a - b));
    expect(new Set(nosnosci.slice(0, 3)).size).toBe(3);
    expect(policz('IPE 300', { ktoTrzyma: { rodzaj: 'plyta' } }).zwichrzenie).toBeNull();
    expect(nosnosci[4]).toBe(policz('IPE 300').McRdKNm);
  });

  it('belka ucieka górnym pasem w bok i skręca się w tę samą stronę, a w stężeniu pas stoi', () => {
    const h = przekrojDwuteowy('IPE 300')!.h;
    const pas = (z: 1 | -1, { u, fi }: { u: number; fi: number }) => u + (z * h * fi) / 2;
    const bez = policz('IPE 300').zwichrzenie!.postac;
    const srodek = bez[24]!;

    expect(pas(1, srodek)).toBeCloseTo(1, 6);
    expect(Math.abs(pas(-1, srodek))).toBeLessThan(0.3);
    expect(bez[0]).toMatchObject({ x: 0, u: 0, fi: 0 });

    const wTrzecich = policz('IPE 300', { ktoTrzyma: trzyma(2, 4) }).zwichrzenie!.postac;

    for (const k of [16, 32]) expect(Math.abs(pas(1, wTrzecich[k]!))).toBeLessThan(1e-9);
    expect(Math.max(...wTrzecich.map((q) => Math.abs(pas(1, q))))).toBeGreaterThan(0.3);
  });

  it('obciążenie na górnym pasie wywraca belkę wcześniej niż obciążenie w osi', () => {
    expect(policz('IPE 300').zwichrzenie!.McrKNm).toBeLessThan(0.8 * policz('IPE 300', { obciazenieNa: 'os' }).zwichrzenie!.McrKNm);
  });
});

describe('granice wzorów', () => {
  it('bez smukłości nie ma redukcji, a przy bardzo dużej nośność dąży do momentu krytycznego', () => {
    for (const metoda of ['walcowane', 'ogolna'] as const) {
      expect(wspolczynnikZwichrzenia(0.1, 'c', metoda, 1).chiMod).toBe(1);
      expect(wspolczynnikZwichrzenia(30, 'c', metoda, 1).chi * 30 ** 2).toBeCloseTo(1, 0);
    }

    expect(wspolczynnikZwichrzenia(0.4, 'c', 'walcowane', 1).chi).toBe(1);
    expect(wspolczynnikZwichrzenia(0.4 + 1e-9, 'c', 'walcowane', 1).chi).toBeCloseTo(1, 1);
  });

  it('równoważny moment: stały daje 1, a równomierne obciążenie bez momentów na końcach 0,95', () => {
    expect(rownowaznyMoment([1, 1], 1)).toBeCloseTo(1, 12);
    expect(rownowaznyMoment([0, 0], 1)).toBe(0.95);
    expect(rownowaznyMoment([0, 1], 0.75)).toBeCloseTo(0.8, 12);
    expect(rownowaznyMoment([-1, -1], 0.5)).toBeCloseTo(0.5, 12);
    expect(rownowaznyMoment([1, -1], -0.5)).toBeCloseTo(0.6, 12);
    expect(rownowaznyMoment([-0.5, 0.25], 1)).toBeCloseTo(0.95, 12);
  });

  it('przy pełnej sile poprzecznej środnik nie niesie już momentu, a do połowy nośności nic nie traci', () => {
    const p = przekrojDwuteowy('IPE 300')!;
    const V = nosnoscScinaniaN(p, 235);
    const [caly, same] = [nosnoscZeScinaniemNmm(p, p.WplY, 235, 0.5 * V), nosnoscZeScinaniemNmm(p, p.WplY, 235, V)];

    expect(caly).toBe(p.WplY * 235);
    expect(nosnoscZeScinaniemNmm(p, p.WplY, 235, 3 * V)).toBe(same);
    expect(same).toBeCloseTo((p.WplY - ((p.h - 2 * p.tf) ** 2 * p.tw) / 4) * 235, 0);
  });

  it('każdy IPE i HEB ze stali S235 i S355 przenosi zginanie co najmniej sprężyście', () => {
    for (const p of (['IPE', 'HEB'] as const).flatMap(przekrojeSerii)) for (const fy of [235, 355]) expect(klasaPrzyZginaniu(p, fy).klasa, `${p.nazwa}, ${fy}`).toBeLessThan(4);
  });
});

describe('dobór', () => {
  it('bierze najlżejszy profil, który spełnia wszystko, a każdy lżejszy coś przekracza', () => {
    for (const ktoTrzyma of [{ rodzaj: 'nikt' }, trzyma(3), { rodzaj: 'plyta' }] as const) {
      const { wybrany, zaLekkie } = dobierzProfil({ ...STROP, ktoTrzyma }, ['IPE', 'HEB']);

      expect(wybrany!.decyduje!.wytezenie).toBeLessThanOrEqual(1);
      expect(zaLekkie.every((p) => p.przekroj.A <= wybrany!.przekroj.A && p.decyduje!.status === 'przekroczone')).toBe(true);
    }
  });

  it('bez trzymania pasa trzeba cięższej belki niż pod płytą', () => {
    const [bez, plyta] = ([{ rodzaj: 'nikt' }, { rodzaj: 'plyta' }] as const).map((ktoTrzyma) => dobierzProfil({ ...STROP, ktoTrzyma }, ['IPE']).wybrany!);

    expect([bez!.przekroj.nazwa, bez!.decyduje!.id]).toEqual(['IPE 360', 'stal-zwichrzenie']);
    expect([plyta!.przekroj.nazwa, plyta!.decyduje!.id]).toEqual(['IPE 300', 'stal-ugiecie']);
  });

  it('gdy żaden profil nie wystarcza, mówi to, zamiast oddać najcięższy', () => {
    expect(dobierzProfil({ ...STROP, rozpietoscM: 30, skladniki: [{ dzialanie: 'B', kNm: 100 }] }, ['IPE', 'HEB']).wybrany).toBeNull();
  });
});

describe('ślad obliczeń', () => {
  const przypadki = SERIE_BELEK.flatMap((seria) => przekrojeSerii(seria).filter((_, i) => i % 4 === 1)).flatMap((p) => ([{ rodzaj: 'nikt' }, trzyma(3), { rodzaj: 'plyta' }] as const).flatMap((ktoTrzyma) => (['walcowane', 'ogolna'] as const).map((metoda) => ({ p, dane: { ...STROP, gatunek: 'S355', ktoTrzyma, metoda } as const }))));

  it('każdy krok i każde sprawdzenie ma normę z wydaniem albo mówi, że jest z mechaniki lub z literatury', () => {
    for (const { p, dane } of przypadki) {
      const { belka, obciazenie } = belkaZProfilem(dane, p);
      const policzona = policzBelke(belka);

      if (!policzona.ok) continue;
      const kroki = krokiBelki(belka, policzona.wynik, { pas: { rozstawM: 2.5, staleKNm2: 4, zmienneKNm2: 3 }, o: obciazenie }).flatMap((g) => g.kroki);


      for (const k of [...kroki, ...sprawdzeniaBelki(belka, policzona.wynik)]) expect(k.norma ?? k.skad, k.punkt).toMatch(/^(?:EC3-1-1:2006|EC3-1-5:2008|EC0:2004|mechanika|literatura)$/);

      for (const k of kroki) expect(`${k.podstawienie}${k.wzor}${k.opis}`, k.symbol).not.toMatch(/NaN|undefined|Infinity/);
      expect(kroki.every((k) => Number.isFinite(k.wynik))).toBe(true);
    }
  });

  it('liczby podstawione do wzoru dają wynik, który stoi pod nim', () => {
    for (const { p, dane } of przypadki) {
      const { belka, obciazenie } = belkaZProfilem(dane, p);
      const policzona = policzBelke(belka);

      if (!policzona.ok) continue;

      for (const g of [...krokiBelki(belka, policzona.wynik, { pas: null, o: obciazenie }), krokiUproszczone(belka, policzona.wynik)]) {
        for (const k of g?.kroki ?? []) {
          if (!('wynik' in k)) continue;
          const liczby = k.podstawienie.split('=').at(-1)!;

          if (liczby.includes(String.raw`\text`)) continue;
          const wartosc = policzTex(k.podstawienie.includes('=') ? liczby.replace(/\}$/, '') : liczby);

          expect(Math.abs(wartosc - k.wynik), `${p.nazwa}, ${g!.nazwa}: ${k.symbol} = ${k.podstawienie} = ${wartosc}, zapisano ${k.wynik}`).toBeLessThanOrEqual(Math.max(0.006 * Math.abs(k.wynik), 0.006));
        }
      }
    }
  });

  it('granica w sprawdzeniu to ostatnia liczba w krokach', () => {
    const { belka } = belkaZProfilem(STROP, przekrojDwuteowy('IPE 300')!);
    const policzona = policzBelke(belka);

    if (!policzona.ok) throw new Error(policzona.powod);
    const kroki = new Map(krokiBelki(belka, policzona.wynik).map((g) => [g.id, g.kroki.at(-1)!.wynik]));

    for (const s of sprawdzeniaBelki(belka, policzona.wynik)) if (s.status !== 'nieDotyczy') expect(kroki.get(s.id), s.id).toBe(s.granica);
  });
});

describe('dobór w każdej klatce przeciągania', () => {
  it('profil, który nie wystarcza nawet z trzymanym pasem, odpada bez liczenia zwichrzenia, a wybór jest ten sam', () => {
    const odNajlzejszego = SERIE_BELEK.flatMap(przekrojeSerii).toSorted((a, b) => a.A - b.A);

    for (const [rozpietoscM, ktoTrzyma] of [[4, trzyma(2)], [6, { rodzaj: 'nikt' }], [6, trzyma(1.5)], [9, { rodzaj: 'nikt' }], [12, trzyma(4, 8)]] as const) {
      const dane = { ...STROP, rozpietoscM, ktoTrzyma };
      const wprost = odNajlzejszego.find((p) => probaProfilu(dane, p).spelnia);

      expect(dobierzProfil(dane, SERIE_BELEK).wybrany?.przekroj.nazwa).toBe(wprost?.nazwa);
    }
  });
});
