import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { nowyProjekt, ukladPrzesel, zbudujModel, type IdOddzialywania, type IdStanu, type Model, type Obciazenie, type Parametry, type Projekt } from '../src/index.ts';
import { TABELA_ODDZIALYWAN } from '../src/dane/oddzialywania.ts';
import { przypadkiPodstawowe, przypadkiRownowagi, type Przypadek } from '../src/statyka/belka.ts';
import { obwiedniaReakcji, obwiedniaRownowagi, obwiedniaSgn, wspolczynnikiStanu, zlozStan } from '../src/statyka/kombinacje.ts';
import { belkaNaPodporach, liniowe as rozlozone, przegubowe } from './pomoc.ts';

const { obwiednie, obciazenia_ruchome, kombinacje } = JSON.parse(
  readFileSync(new URL('./dane/schematy-wzory.json', import.meta.url), 'utf8'),
) as {
  obwiednie: {
    id: string;
    nazwa: string;
    dane: { liczba_przesel: number; L_przesla_mm: number; g_k_kN_m: number; q_k_kN_m: number };
    momenty_przeslowe: { M_max_kNm: number; x_mm: number }[];
    momenty_podporowe: { podpora: number; M_min_kNm: number; V_min_lewa_kN: number; V_max_prawa_kN: number }[];
  }[];
  obciazenia_ruchome: {
    id: string;
    nazwa: string;
    dane: { L_mm: number; P_kN: number; c_mm: number };
    oczekiwane: { wielkosc: 'M_max_max' | 'V_max_max'; wartosc: number; x_mm: number }[];
  }[];
  kombinacje: {
    id: string;
    nazwa: string;
    dane: { G_k: number; Q: { Q_k: number; psi0: number; psi2: number }[] };
    oczekiwane: Record<'w_6_10' | 'miarodajne_6_10a_6_10b' | 'charakterystyczna_6_14b' | 'quasi_stala_6_16b', number>;
  }[];
};

const liniowe = (id: string, dzialanie: IdOddzialywania, q: number, x1: number, x2: number): Obciazenie =>
  ({ id, nazwa: id, dzialanie, rodzaj: 'liniowe', x1, x2, q1: q, q2: q, mimosrod: 0 });
const sila = (id: string, dzialanie: IdOddzialywania, x: number, P: number): Obciazenie =>
  ({ id, nazwa: id, dzialanie, rodzaj: 'sila', x, P, mimosrod: 0 });

/** Belka na przegubach bez ciężaru własnego, żeby każdą liczbę dało się policzyć ręcznie. */
function belka(dlugosc: number, podpory: number[], obciazenia: Obciazenie[], parametry: Partial<Parametry> = {}): Projekt {
  const p = nowyProjekt();
  p.belka = {
    dlugosc,
    podpory: przegubowe(podpory, { szerokosc: 0 }, (i) => `P${i}`),
  };
  p.ciezarWlasny = false;
  p.obciazenia = obciazenia;
  p.parametry = { ...p.parametry, ...parametry };
  return p;
}

function policz(projekt: Projekt) {
  const model = zbudujModel(projekt);
  const wynik = przypadkiPodstawowe(model);
  if (!wynik.ok) throw new Error(wynik.blad.opis);
  const przypadki = wynik.wartosc;
  return {
    model, przypadki,
    lewa: (x: number) => model.x.indexOf(x),
    prawa: (x: number) => model.x.lastIndexOf(x),
    obwiednia: obwiedniaSgn(model, przypadki),
    stan: (id: IdStanu) => {
      const mnozniki = wspolczynnikiStanu(model, przypadki, id);
      const opis = Object.fromEntries(przypadki.flatMap((p, k) =>
        p.idObciazenia === 'ciezar-wlasny' ? [] : [[p.przeslo === null ? p.idObciazenia : `${p.idObciazenia}/${p.przeslo}`, Math.round(mnozniki[k]! * 1e9) / 1e9]]));
      return { mnozniki, opis, ...zlozStan(przypadki, mnozniki) };
    },
  };
}

const najwiekszy = (t: Float64Array) => t.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

describe('przykład policzony ręcznie: belka 6 m ze wspornikiem 2 m', () => {
  // g = 10 kN/m i siła stała 20 kN na końcu wspornika, użytkowe A 15 kN/m na całości.
  // Nad podporą B: g -20, P -40, q na wsporniku -30 kNm.
  // W x = 3 m: g 45 - 10 = 35, P -20, q w przęśle 67,5, q na wsporniku -15 kNm.
  const projekt = (parametry: Partial<Parametry> = {}) => belka(8, [0, 6], [
    liniowe('g', 'G', 10, 0, 8), sila('P', 'G', 8, 20), liniowe('q', 'A', 15, 0, 8),
  ], parametry);

  it('6.10a i 6.10b: stałe osobno niekorzystne i korzystne, zmienne tylko niekorzystne', () => {
    const { obwiednia: o, lewa } = policz(projekt());
    // 6.10b: 0,85*1,35*(-60) + 1,5*(-30) = -113,85, więcej niż 6.10a: -112,5
    expect(o.Mmin[lewa(6)]).toBeCloseTo(-113.85, 9);
    expect(o.Mmax[lewa(6)]).toBeCloseTo(-60, 9);
    // 6.10b: 1,1475*35 + 1,0*(-20) + 1,5*67,5
    expect(o.Mmax[lewa(3)]).toBeCloseTo(121.4125, 9);
    // 6.10b: 1,0*35 + 1,1475*(-20) + 1,5*(-15)
    expect(o.Mmin[lewa(3)]).toBeCloseTo(-10.45, 9);
  });

  it('6.10', () => {
    const { obwiednia: o, lewa } = policz(projekt({ kombinacja: '6.10' }));
    expect(o.Mmin[lewa(6)]).toBeCloseTo(1.35 * -60 + 1.5 * -30, 9);
    expect(o.Mmax[lewa(3)]).toBeCloseTo(1.35 * 35 - 20 + 1.5 * 67.5, 9);
  });

  it('bez szachownicy obciążenie zmienne działa w całości albo wcale', () => {
    const { obwiednia: o, lewa } = policz(projekt({ szachownica: false }));
    expect(o.Mmax[lewa(3)]).toBeCloseTo(1.1475 * 35 - 20 + 1.5 * 52.5, 9);
    expect(o.Mmin[lewa(3)]).toBeCloseTo(35 - 1.35 * 20, 9);
  });

  it('stan sgn to jedna kombinacja, ta z największym momentem', () => {
    const { stan, obwiednia } = policz(projekt());
    const sgn = stan('sgn');
    expect(sgn.opis).toEqual({ g: 1.1475, P: 1, 'q/0': 1.5, 'q/1': 0 });
    // Przęsło: reakcja 33,975*3 - (22,95 + 40)/6 = 91,43 kN, moment do 91,43^2 / (2*33,975) = 123,0, nad podporą 113,85 kNm.
    expect(najwiekszy(sgn.sily.M)).toBeCloseTo(123.03, 1);
    expect(najwiekszy(sgn.sily.M)).toBeCloseTo(najwiekszy(obwiednia.Mmax), 9);
  });

  it('stany użytkowalności i stan bez współczynników', () => {
    const { stan } = policz(projekt());
    // Decyduje podpora: -60 - 30 = -90 kNm. W przęśle najwięcej 65^2 / (2*25) = 84,5 kNm.
    // Obciążenie przęsła nie zmienia momentu nad podporą, więc zostaje.
    expect(stan('charakterystyczna').opis).toEqual({ g: 1, P: 1, 'q/0': 1, 'q/1': 1 });
    expect(najwiekszy(stan('charakterystyczna').sily.M)).toBeCloseTo(90, 9);
    expect(stan('quasiStala').opis).toEqual({ g: 1, P: 1, 'q/0': 0.3, 'q/1': 0.3 });
    expect(najwiekszy(stan('quasiStala').sily.M)).toBeCloseTo(60 + 0.3 * 30, 9);
    expect(stan('teraz').opis).toEqual({ g: 1, P: 1, 'q/0': 1, 'q/1': 1 });
    expect(stan('teraz').reakcje.reduce((s, r) => s + r.R, 0)).toBeCloseTo(80 + 20 + 120, 9);
  });
});

/** Kategorie z tymi samymi psi, których użyto w pliku. */
const KATEGORIE: Record<string, IdOddzialywania[]> = {
  'KO-01': ['A', 'snieg'], 'KO-02': ['A'], 'KO-03': ['E'], 'KO-04': ['snieg', 'wiatr'], 'KO-05': ['A'],
};

describe.each(kombinacje)('$id $nazwa', ({ id, dane, oczekiwane }) => {
  const kategorie = KATEGORIE[id]!;
  // Belka 4 m: moment w środku to w*L^2/8 = 2w.
  const oblicz = (kombinacja: Parametry['kombinacja']) => policz(belka(4, [0, 4], [
    liniowe('g', 'G', dane.G_k, 0, 4), ...dane.Q.map((q, i) => liniowe(`q${i}`, kategorie[i]!, q.Q_k, 0, 4)),
  ], { kombinacja }));

  it('zgadza się z wartościami z research', () => {
    expect(dane.Q.map((q) => q.psi0)).toEqual(kategorie.map((k) => TABELA_ODDZIALYWAN[k].psi!.psi0));
    const ab = oblicz('6.10ab');
    const srodek = ab.lewa(2);
    expect(oblicz('6.10').obwiednia.Mmax[srodek]! / 2).toBeCloseTo(oczekiwane.w_6_10, 4);
    expect(ab.obwiednia.Mmax[srodek]! / 2).toBeCloseTo(oczekiwane.miarodajne_6_10a_6_10b, 4);
    expect(ab.stan('charakterystyczna').sily.M[srodek]! / 2).toBeCloseTo(oczekiwane.charakterystyczna_6_14b, 4);
    if (dane.Q.every((q, i) => q.psi2 === TABELA_ODDZIALYWAN[kategorie[i]!].psi!.psi2)) {
      expect(ab.stan('quasiStala').sily.M[srodek]! / 2).toBeCloseTo(oczekiwane.quasi_stala_6_16b, 4);
    }
  });
});

describe('wybór obciążenia wiodącego', () => {
  const w = (obciazenia: [IdOddzialywania, number][]) => {
    const { obwiednia, stan, lewa } = policz(belka(4, [0, 4], obciazenia.map(([d, q], i) => liniowe(`o${i}`, d, q, 0, 4)), { kombinacja: '6.10' }));
    return { w: obwiednia.Mmax[lewa(2)]! / 2, mnozniki: Object.values(stan('sgn').opis) };
  };

  it('wiodące jest to, które daje więcej', () => {
    // Śnieg wiodący: 1,5*6 + 1,5*0,6*5 = 13,5. Wiatr wiodący: 1,5*5 + 1,5*0,5*6 = 12.
    expect(w([['snieg', 6], ['wiatr', 5]])).toEqual({ w: expect.closeTo(13.5, 9), mnozniki: [1.5, 0.9] });
  });

  it('wszystkie kategorie użytkowe są razem jednym oddziaływaniem', () => {
    // 1,5*(4 + 3) + 1,5*0,5*2, a nie 1,5*4 + 1,5*0,7*3 + ...
    expect(w([['A', 4], ['C', 3], ['snieg', 2]])).toEqual({ w: expect.closeTo(12, 9), mnozniki: [1.5, 1.5, 0.75] });
  });

  it('użytkowe dachu nie działa razem ze śniegiem ani z wiatrem, 1991-1-1, 3.3.2(1)', () => {
    expect(w([['H', 4], ['snieg', 1]])).toEqual({ w: expect.closeTo(1.5 * 4, 9), mnozniki: [1.5, 0] });
    expect(w([['H', 2], ['snieg', 3], ['wiatr', 1]])).toEqual({ w: expect.closeTo(1.5 * 3 + 1.5 * 0.6, 9), mnozniki: [0, 1.5, 0.9] });
  });

  it('strop pod dachem działa i z użytkowym dachu, i ze śniegiem, ale nie z oboma naraz', () => {
    expect(w([['B', 3], ['H', 2], ['snieg', 1]])).toEqual({ w: expect.closeTo(1.5 * (3 + 2), 9), mnozniki: [1.5, 1.5, 0] });
    expect(w([['B', 3], ['H', 1], ['snieg', 4]])).toEqual({ w: expect.closeTo(1.5 * 4 + 1.5 * 0.7 * 3, 9), mnozniki: [expect.closeTo(1.05, 9), 0, 1.5] });
  });
});

const wspornikowyDach = (dzialania: readonly IdOddzialywania[]) => belka(9, [2, 7], [liniowe('g', 'G', 3, 0, 9), ...([['H', 5], ['snieg', 4], ['wiatr', -6]] as const).flatMap(([d, q]) => (dzialania.includes(d) ? [liniowe(d, d, q, 0, 2), liniowe(`${d}2`, d, q / 2, 2, 9)] : []))]);

function skrajneReakcje(dzialania: readonly IdOddzialywania[]): number[] {
  const { model, przypadki } = policz(wspornikowyDach(dzialania));

  return [obwiedniaRownowagi(model, przypadkiRownowagi(model, przypadki)), obwiedniaReakcji(model, przypadki, 'charakterystyczna'), obwiedniaReakcji(model, przypadki, 'sgn')].flatMap((r) => r.flatMap((p) => [p.Rmax, -p.Rmin]));
}

describe('użytkowe dachu w równowadze i użytkowalności', () => {
  it('reakcje biorą większą z dwóch: bez użytkowego dachu i bez śniegu z wiatrem', () => {
    const [razem, klimat, uzytkowe] = [skrajneReakcje(['H', 'snieg', 'wiatr']), skrajneReakcje(['snieg', 'wiatr']), skrajneReakcje(['H'])];

    razem.forEach((v, i) => expect(v, String(i)).toBeCloseTo(Math.max(klimat[i]!, uzytkowe[i]!), 9));
  });
});

describe('obwiednia i pełny przegląd układów', () => {
  const przyklady: [string, Projekt][] = [
    ['trzy przęsła, trzy grupy zmienne', belka(17, [0, 5, 11, 17], [
      liniowe('g', 'G', 12, 0, 17), sila('G2', 'G', 8, 25),
      liniowe('q', 'A', 14, 0, 17), liniowe('s', 'snieg', 6, 3, 13), liniowe('w', 'wiatr', -9, 0, 17), sila('P', 'E', 2.4, 30),
    ])],
    ['dwa wsporniki, 6.10', belka(12, [2, 7, 10.5], [
      liniowe('g', 'G', 8, 0, 12), sila('G2', 'G', 0, 15),
      liniowe('q', 'B', 10, 0, 12), liniowe('s', 'snieg', 5, 0, 12), { id: 'm', nazwa: 'm', dzialanie: 'wiatr', rodzaj: 'moment', x: 7, M: 20 },
    ], { kombinacja: '6.10' })],
    ['dach ze śniegiem, wiatrem i użytkowym H, nad stropem B', belka(11, [0, 5, 11], [
      liniowe('g', 'G', 6, 0, 11), liniowe('h', 'H', 2.4, 0, 11), liniowe('s', 'snieg', 4, 0, 11), liniowe('w', 'wiatr', -3, 0, 11), sila('P', 'B', 8, 12),
    ])],
  ];

  it.each(przyklady)('%s', (_, projekt) => {
    const { model, przypadki, obwiednia } = policz(projekt);
    const { gammaGsup, gammaGinf, gammaQ, ksi, kombinacja } = projekt.parametry;
    const grupa = (d: IdOddzialywania) => TABELA_ODDZIALYWAN[d].grupa;
    const psi0 = (d: IdOddzialywania) => TABELA_ODDZIALYWAN[d].psi?.psi0 ?? 0;
    // Każdy wzór z każdym wiodącym: (mnożnik stałych niekorzystnych, mnożnik wiodącego, grupa wiodąca).
    const warianty = ['uzytkowe', 'snieg', 'wiatr'].flatMap((wiodace) => kombinacja === '6.10'
      ? [{ wiodace, sup: gammaGsup, lead: () => gammaQ }]
      : [{ wiodace, sup: gammaGsup, lead: (d: IdOddzialywania) => gammaQ * psi0(d) }, { wiodace, sup: ksi * gammaGsup, lead: () => gammaQ }]);

    const bity = (dzialania: readonly IdOddzialywania[]) => przypadki.reduce((s, p, k) => (dzialania.includes(p.dzialanie) ? s | (1 << k) : s), 0);
    const [dach, klimat] = [bity(['H']), bity(['snieg', 'wiatr'])];

    for (let i = 0; i < model.x.length; i += 7) {
      for (const [sila, min, max] of [['M', 'Mmin', 'Mmax'], ['V', 'Vmin', 'Vmax']] as const) {
        let [najmniej, najwiecej] = [Infinity, -Infinity];
        for (const { wiodace, sup, lead } of warianty) {
          for (let uklad = 0; uklad < 2 ** przypadki.length; uklad++) {
            if ((uklad & dach) !== 0 && (uklad & klimat) !== 0) continue;
            let suma = 0;
            przypadki.forEach((p, k) => {
              const wlaczony = (uklad >> k) & 1;
              const d = p.dzialanie;
              const mnoznik = d === 'G' ? (wlaczony ? sup : gammaGinf) : wlaczony * (grupa(d) === wiodace ? lead(d) : gammaQ * psi0(d));
              suma += mnoznik * p.sily[sila][i]!;
            });
            najmniej = Math.min(najmniej, suma);
            najwiecej = Math.max(najwiecej, suma);
          }
        }
        expect(obwiednia[min][i], `${min} w x = ${model.x[i]}`).toBeCloseTo(najmniej, 8);
        expect(obwiednia[max][i], `${max} w x = ${model.x[i]}`).toBeCloseTo(najwiecej, 8);
      }
    }
  });
});

describe.each(obwiednie)('$id $nazwa', ({ dane, momenty_przeslowe, momenty_podporowe }) => {
  const L = dane.L_przesla_mm / 1000;
  const dlugosc = L * dane.liczba_przesel;
  const { obwiednia: o, lewa, prawa } = policz(belka(dlugosc, Array.from({ length: dane.liczba_przesel + 1 }, (_, i) => i * L), [
    liniowe('g', 'G', dane.g_k_kN_m, 0, dlugosc), liniowe('q', 'A', dane.q_k_kN_m, 0, dlugosc),
    // Zerowe siły dają stacje w miejscach odczytu.
    ...momenty_przeslowe.map((m, i) => sila(`x${i}`, 'G', m.x_mm / 1000, 0)),
  ], { kombinacja: '6.10' }));

  it('zgadza się w przęsłach i nad podporami', () => {
    for (const m of momenty_przeslowe) expect(o.Mmax[lewa(m.x_mm / 1000)]! / m.M_max_kNm).toBeCloseTo(1, 5);
    for (const p of momenty_podporowe) {
      const x = (p.podpora - 1) * L;
      expect(o.Mmin[lewa(x)]! / p.M_min_kNm).toBeCloseTo(1, 5);
      expect(o.Vmin[lewa(x)]! / p.V_min_lewa_kN).toBeCloseTo(1, 5);
      expect(o.Vmax[prawa(x)]! / p.V_max_prawa_kN).toBeCloseTo(1, 5);
    }
  });
});

describe('przejazd pojazdu', () => {
  const pojazd = (osie: { dx: number; P: number }[], x = 1): Obciazenie =>
    ({ id: 'v', nazwa: 'Pojazd', dzialanie: 'F', rodzaj: 'pojazd', x, osie, przejazd: true });
  const bezWspolczynnikow = { kombinacja: '6.10', gammaQ: 1 } as const;

  it('jedna oś: obwiednia zgadza się z liniami wpływu w każdej stacji', () => {
    const [L, P] = [6, 60];
    const { model: { x }, obwiednia: o } = policz(belka(L, [0, L], [pojazd([{ dx: 0, P }])], bezWspolczynnikow));
    for (let i = 0; i < x.length; i++) {
      expect(o.Mmax[i]).toBeCloseTo((P * x[i]! * (L - x[i]!)) / L, 9);
      expect(o.Vmax[i]).toBeCloseTo((P * (L - x[i]!)) / L, 9);
      expect(o.Vmin[i]).toBeCloseTo((-P * x[i]!) / L, 9);
    }
  });

  it.each(obciazenia_ruchome)('$id $nazwa', ({ dane, oczekiwane }) => {
    const L = dane.L_mm / 1000;
    const osie = [{ dx: 0, P: dane.P_kN }, ...(dane.c_mm > 0 ? [{ dx: dane.c_mm / 1000, P: dane.P_kN }] : [])];
    const { obwiednia: o, lewa } = policz(belka(L, [0, L], [pojazd(osie)], bezWspolczynnikow));
    for (const { wielkosc, wartosc, x_mm } of oczekiwane) {
      const t = wielkosc === 'M_max_max' ? o.Mmax : o.Vmax;
      expect(Math.max(...t) / wartosc, wielkosc).toBeCloseTo(1, 5);
      expect(t[lewa(x_mm / 1000)]! / wartosc, wielkosc).toBeCloseTo(1, 5);
    }
  });

  it('w konkretnym stanie pojazd stoi w jednym miejscu: najgorszym albo tam, gdzie go położono', () => {
    const { przypadki, stan, obwiednia } = policz(belka(12, [0, 6, 12], [liniowe('g', 'G', 5, 0, 12), pojazd([{ dx: 0, P: 40 }, { dx: 1.5, P: 90 }])]));
    const dzialajace = (id: IdStanu) => {
      const { mnozniki } = stan(id);
      return przypadki.flatMap((p, k) => (p.idObciazenia === 'v' && mnozniki[k] !== 0 ? [{ polozenie: p.polozenie, mnoznik: mnozniki[k] }] : []));
    };
    expect(dzialajace('teraz')).toEqual([{ polozenie: null, mnoznik: 1 }]);
    expect(dzialajace('sgn')).toEqual([{ polozenie: expect.any(Number), mnoznik: 1.5 }]);
    expect(najwiekszy(stan('sgn').sily.M)).toBeCloseTo(Math.max(najwiekszy(obwiednia.Mmax), najwiekszy(obwiednia.Mmin)), 9);
  });
});

describe('szczególne oddziaływania', () => {
  it('wyjątkowe wchodzi tylko do kombinacji 6.11b, po jednym naraz i bez gamma', () => {
    const { obwiednia, stan, lewa } = policz(belka(4, [0, 4], [
      liniowe('g', 'G', 10, 0, 4), liniowe('q', 'A', 6, 0, 4), liniowe('a1', 'wyjatkowe', 20, 0, 4), liniowe('a2', 'wyjatkowe', 5, 0, 4),
    ]));
    // 10 + 20 + psi1*6 = 33 kN/m, więcej niż 6.10b: 11,475 + 9
    expect(obwiednia.Mmax[lewa(2)]! / 2).toBeCloseTo(33, 9);
    expect(stan('charakterystyczna').sily.M[lewa(2)]! / 2).toBeCloseTo(16, 9);
  });

  it('osiadanie, które odciąża, nie zmniejsza momentu obliczeniowego', () => {
    const zOsiadaniem = (osiadanie: number) => {
      const p = belka(12, [0, 6, 12], [liniowe('g', 'G', 20, 0, 12)]);
      p.belka.podpory[1]!.osiadanie = osiadanie;
      return policz(p);
    };
    const { obwiednia, lewa, stan } = zOsiadaniem(5);
    // Ujemny moment nad podporą środkową: 1,35 * (-20 * 36 / 8), osiadanie działa tu przeciwnie.
    expect(obwiednia.Mmin[lewa(6)]).toBeCloseTo(-121.5, 9);
    expect(obwiednia.Mmax[lewa(6)]).toBeGreaterThan(-90);
    // W użytkowalności osiadanie jest zawsze.
    expect(stan('quasiStala').ugiecie[lewa(6)]).toBeCloseTo(5, 9);
  });

  it('obciążenie skręcające zostaje w stanie sgn, choć nie zmienia momentu zginającego', () => {
    const { stan } = policz(belka(6, [0, 6], [liniowe('g', 'G', 10, 0, 6), { id: 't', nazwa: 't', dzialanie: 'A', rodzaj: 'skrecajacy', x: 3, T: 8 }]));
    expect(stan('sgn').opis['t/0']).toBeGreaterThan(0);
    expect(najwiekszy(stan('teraz').sily.T)).toBeCloseTo(4, 9);
  });
});

describe('układ przęseł', () => {
  const trzy = (zmien?: (p: Projekt) => void) => zbudujModel(belkaNaPodporach([0, 6, 12, 18], 18, [rozlozone('g', 'G', 8, 0, 18), rozlozone('q', 'A', 12, 0, 18)], zmien));
  const gdzie = (m: Model, sila: 'M' | 'V', x: number, znak: 1 | -1) => ukladPrzesel(m, sila, m.x.findIndex((v) => v >= x - 1e-9), znak)?.map((p) => p.obciazone);

  it('trzy przęsła: układy z tablic Winklera dla przęsła, podpory i siły przy podporze', () => {
    const m = trzy();
    expect(gdzie(m, 'M', 2.4, 1)).toEqual([true, false, true]);
    expect(gdzie(m, 'M', 9, 1)).toEqual([false, true, false]);
    expect(gdzie(m, 'M', 6, -1)).toEqual([true, true, false]);
    expect(gdzie(m, 'V', 0, 1)).toEqual([true, false, true]);
    expect(ukladPrzesel(m, 'M', 0, 1)!.map((p) => [p.od, p.do])).toEqual([[0, 6], [6, 12], [12, 18]]);
  });

  it('jedno przęsło i sam ciężar nie mają czego wybierać', () => {
    expect(ukladPrzesel(zbudujModel(belkaNaPodporach([0, 6], 6, [rozlozone('q', 'A', 12, 0, 6)])), 'M', 5, 1)).toBeNull();
    expect(ukladPrzesel(trzy((p) => { p.obciazenia.pop(); }), 'M', 5, 1)).toBeNull();
  });
});

describe('schematy, które się wykluczają, i wersje tej samej konstrukcji', () => {
  // Belka 6 m, siły w środku: moment w środku = P·L/4 = 1,5·P.
  const sily = (lista: [string, IdOddzialywania, number][]) => policz(belka(6, [0, 6], lista.map(([id, dzialanie, P]) => sila(id, dzialanie, 3, P))));
  const srodek = ({ model, przypadki }: ReturnType<typeof sily>, zmien: (p: Przypadek, k: number) => Partial<Przypadek>) => {
    const lista = przypadki.map((p, k): Przypadek => ({ ...p, ...zmien(p, k) }));
    const o = obwiedniaSgn(model, lista);
    return { lista, model, max: o.Mmax[model.x.indexOf(3)]!, min: o.Mmin[model.x.indexOf(3)]! };
  };
  const zGrupa = (p: Przypadek) => (p.idObciazenia.startsWith('S') ? { grupa: 'snieg' } : {});

  it('z grupy działa tylko najgorszy schemat', () => {
    const b = sily([['S1', 'snieg', 10], ['S2', 'snieg', 14], ['S3', 'snieg', -20]]);
    expect(srodek(b, () => ({})).max).toBeCloseTo(1.5 * 1.5 * 24, 9);
    expect(srodek(b, zGrupa).max).toBeCloseTo(1.5 * 1.5 * 14, 9);
    expect(srodek(b, zGrupa).min).toBeCloseTo(1.5 * 1.5 * -20, 9);
  });
  it('schemat z grupy działa w całości, także z przęsłem, które odciąża', () => {
    const p = policz(belka(12, [0, 6, 12], [rozlozone('S1', 'snieg', 10, 0, 12), rozlozone('S2', 'snieg', 5, 0, 12)]));
    const wPrzesle = (przypadki: Przypadek[]) => obwiedniaSgn(p.model, przypadki).Mmax[p.model.x.indexOf(2.25)]!;
    // Belka dwuprzęsłowa: 0,0703·q·L² w miejscu 0,375·L przy pełnym obciążeniu, a więcej, gdy obciążone jest samo przęsło.
    expect(wPrzesle(p.przypadki.map((q) => ({ ...q, ...zGrupa(q) })))).toBeCloseTo((1.5 * 9 * 10 * 36) / 128, 6);
    expect(wPrzesle(p.przypadki)).toBeGreaterThan(1.5 * 0.09 * 15 * 36);
  });
  it('wersje się nie mieszają, a użytkowalność bierze pierwszą', () => {
    const b = sily([['G', 'G', 10], ['Q', 'A', 10], ['G', 'G', 10], ['Q', 'A', 10]]);
    const razy = [1, 1, 1.2, 0.5];
    // Pierwszy przypadek to zerowy ciężar własny, który należy do każdej wersji.
    const { lista, model, max } = srodek(b, (p, k) => (k === 0 ? {} : { wersja: k <= 2 ? 'prosta' : 'prawo', ...zlozStan([p], [razy[k - 1]!]) }));
    const [prosta, prawo] = [[10, 10], [12, 5]].map(([G, Q]) => 1.5 * Math.max(1.35 * G! + 0.7 * 1.5 * Q!, 0.85 * 1.35 * G! + 1.5 * Q!)) as [number, number];
    expect(max).toBeCloseTo(Math.max(prosta, prawo), 9);
    expect(obwiedniaSgn(model, lista.map((p) => (p.wersja === 'prosta' ? { ...p, ...zlozStan([p], [0.1]) } : p))).Mmax[model.x.indexOf(3)]).toBeCloseTo(prawo, 9);
    const M = (stan: IdStanu) => zlozStan(lista, wspolczynnikiStanu(model, lista, stan)).sily.M[model.x.indexOf(3)]!;
    expect(M('charakterystyczna')).toBeCloseTo(1.5 * 20, 9);
    expect(M('teraz')).toBeCloseTo(1.5 * 20, 9);
  });
});
