/** Metoda przemieszczeń: zadania z zajęć liczba po liczbie i 200 losowych układów wobec silnika. */
import { describe, expect, it } from 'vitest';
import type { Uklad } from '@strzemie/uklady';
import { losowyUklad } from '../../uklady/testy/losowy-uklad.ts';
import { EI, p, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import {
  kierunkiPunktu, kontrolaStatyczna, kontroleRozwiazania, metodaPrzemieszczen, odPrzyczyn, pracaObciazen, PROG_KONTROLI, przemieszczenie, przygotujPrzemieszczenie, PRZYCZYNY, reakcjeBlokad, rownaniaPrzemieszczen, ruchPunktu, silyKoncowe, stanPrzy, type MetodaPrzemieszczen, type Przyczyna,
} from '../src/index.ts';

const POZNAN = 'https://przemyslaw.litewka.pracownik.put.poznan.pl';
const jakWZrodle = (nasza: number, zrodlo: number, wzgledem = 2e-3) => expect(Math.abs(nasza - zrodlo), `${nasza} zamiast ${zrodlo}`).toBeLessThanOrEqual(wzgledem * Math.abs(zrodlo));

function metoda(u: Uklad): MetodaPrzemieszczen {
  const w = metodaPrzemieszczen(u);
  if (!w.ok) throw new Error(w.powod);
  return w.metoda;
}

describe(`zadanie 8: rama przesuwna, słup 3 m, rygiel 5 m, ${POZNAN}/metoda-przemieszczen-przyklad3.pdf`, () => {
  const rama = uklad({
    wezly: [w('0', 0, 0, UTWIERDZENIE), w('1', 0, 3), w('2', 5, 3, WALEK)], prety: [p('01', '0', '1'), p('12', '1', '2')],
    obciazenia: [
      { rodzaj: 'silaWezla', wezel: '1', P: 10, pochylenie: 90 }, { rodzaj: 'silaWezla', wezel: '1', P: 12 }, { rodzaj: 'momentWezla', wezel: '1', M: -4 },
      { rodzaj: 'sila', prety: ['01'], x: 1.5, P: 16, pochylenie: 90 }, { rodzaj: 'liniowe', prety: ['12'], x1: 0, x2: 5, q1: 8, q2: 8 },
      { rodzaj: 'osiadanie', wezel: '0', ruch: { x: 5, y: -8, wokolZ: -6 } }, { rodzaj: 'osiadanie', wezel: '2', ruch: { y: -20 } },
    ],
  });
  const m = metoda(rama);
  const M = (s: { momenty: { od: number; do: number }[] }) => [s.momenty[0]!.od, s.momenty[0]!.do, s.momenty[1]!.od];

  it('dwie niewiadome: obrót węzła 1 i przesuw węzła 2, a rygiel z przegubem na końcu', () => {
    expect(m.niewiadome).toEqual([{ co: 'obrot', wezel: '1' }, { co: 'przesuw', wezel: '2', ruch: 'x' }]);
    expect(m.prety.map((q) => q.typ)).toEqual(['utwierdzony', 'przegubDo']);
  });
  it('łańcuch kinematyczny: słup obraca się o 1/3, rygiel tylko się przesuwa', () => {
    expect(m.jednostkowe[1]!.ruch.psi).toEqual([expect.closeTo(1 / 3, 12), 0]);
    expect(m.jednostkowe[1]!.ruch.wezly[1]).toEqual([expect.closeTo(1, 12), 0]);
  });
  it('momenty w stanach ze wzorów transformacyjnych', () => {
    M(m.jednostkowe[0]!).forEach((v, i) => jakWZrodle(v / EI, [0.6667, 1.3333, 0.6][i]!, 1e-4));
    expect(M(m.jednostkowe[1]!).map((v) => v / EI)).toEqual([expect.closeTo(-0.66667, 5), expect.closeTo(-0.66667, 5), 0]);
    expect(M(m.od.sily)).toEqual([expect.closeTo(-6, 9), expect.closeTo(6, 9), expect.closeTo(-25, 9)]);
  });
  it('współczynniki i wyrazy wolne, z pracą każdej siły', () => {
    [[1.9333, -0.6667], [-0.6667, 0.4444]].forEach((w, i) => w.forEach((v, k) => jakWZrodle(m.r[i]![k]! / EI, v, 2e-4)));
    expect(m.wolne.sily).toEqual([expect.closeTo(-15, 9), expect.closeTo(-18, 9)]);
    const praca = pracaObciazen(m, 1).filter((q) => q.praca !== 0);
    expect(praca.map((q) => [q.gdzie, q.praca])).toEqual([['1', expect.closeTo(10, 9)], ['01', expect.closeTo(8, 9)]]);
  });
  it('przemieszczenia, momenty, siły poprzeczne i podłużne', () => {
    const { z } = rownaniaPrzemieszczen(m, ['sily']);
    jakWZrodle(z[0]! * EI, 45.02, 5e-4);
    jakWZrodle(z[1]! * EI, 108.04, 5e-4);
    const s = silyKoncowe(m, ['sily'], z);
    jakWZrodle(s.prety[0]!.M.od, -48.02, 5e-4);
    jakWZrodle(s.prety[0]!.M.do, -6);
    jakWZrodle(s.prety[1]!.M.od, 2.01, 6e-3);
    jakWZrodle(s.prety[0]!.T.od, 26.01, 5e-4);
    jakWZrodle(s.prety[0]!.T.do, 10.01, 2e-3);
    jakWZrodle(s.prety[1]!.T.od, 19.6);
    jakWZrodle(s.prety[1]!.T.do, -20.4);
    jakWZrodle(s.prety[0]!.N.od, -31.6);
    expect(s.prety[1]!.N.od).toBeCloseTo(0, 8);
    // Kto po drodze zaokrągla do czterech cyfr, trafia w liczby ze źródła do 0,1%.
    const reczne = rownaniaPrzemieszczen(m, ['sily'], 4).z.map((v) => v * EI);
    jakWZrodle(reczne[0]!, 45.02, 1e-3);
    jakWZrodle(reczne[1]!, 108.04, 1e-3);
  });
  it('osiadania: kąty prętów, momenty w stanie Δ i przemieszczenia', () => {
    expect(m.od.osiadanie.ruch.psi).toEqual([expect.closeTo(-0.005 / 3, 9), expect.closeTo(0.0024, 9)]);
    M(m.od.osiadanie).forEach((v, i) => jakWZrodle(v / EI, [0.01133, 0.007333, -0.00144][i]!, 5e-4));
    jakWZrodle(m.wolne.osiadanie[0]! / EI, 0.005893, 1e-3);
    jakWZrodle(m.wolne.osiadanie[1]! / EI, -0.006222, 1e-3);
    const { z } = rownaniaPrzemieszczen(m, ['osiadanie']);
    jakWZrodle(z[0]!, 0.003689, 3e-3);
    jakWZrodle(z[1]!, 0.01954, 3e-3);
  });
  it('kontrola kinematyczna: znane przemieszczenia wychodzą do 1% także z czterech cyfr i z osiadaniami', () => {
    for (const przyczyny of [['sily'], ['osiadanie'], ['sily', 'osiadanie']] as const) {
      const kontrole = kontroleRozwiazania(m.wprost, stanPrzy(m, przyczyny, rownaniaPrzemieszczen(m, przyczyny, 4).z), przyczyny);
      expect(kontrole.length).toBeGreaterThan(1);
      for (const k of kontrole) expect(k.blad, JSON.stringify(k.wiez)).toBeLessThan(PROG_KONTROLI);
    }
  });
  it('kontrola statyczna: suma sił i momentów, a z czterech cyfr błąd poniżej 1%', () => {
    const k = kontrolaStatyczna(m, ['sily'], rownaniaPrzemieszczen(m, ['sily'], 4).z);
    expect(Math.abs(k.X)).toBeLessThan(0.01 * k.najwiekszaSila);
    expect(Math.abs(k.Y)).toBeLessThan(0.01 * k.najwiekszaSila);
    expect(Math.abs(k.M)).toBeLessThan(0.01 * k.najwiekszyMoment);
    expect(k.wezly).toHaveLength(1);
    expect(Math.abs(k.wezly[0]!.M)).toBeLessThan(0.01 * k.wezly[0]!.najwiekszy);
  });
});

/** Losowy układ z tego, co mają zadania: pręty nierozciągliwe, przeguby, sprężyny pod podporami, podpory pod kątem. */
function doMetody(u: Uklad): Uklad {
  const przegub = (k: Uklad['prety'][number]['koniecOd']) => (k?.obrot === 'wolny' || k?.obrotWBok === 'wolny' ? { obrot: 'wolny' as const } : undefined);
  return { ...u, prety: u.prety.map(({ koniecOd, koniecDo, obrot: _o, ...q }) => ({ ...q, ...(przegub(koniecOd) && { koniecOd: { obrot: 'wolny' as const } }), ...(przegub(koniecDo) && { koniecDo: { obrot: 'wolny' as const } }) })) };
}

/**
 * Losowe węzły stają czasem tak, że o ich przesuwie decyduje już tylko wydłużenie prętów. Siły podłużne są wtedy dziesiątki razy większe od momentów,
 * a pręt „nierozciągliwy” z zajęć i bardzo sztywny z silnika to dwa różne układy.
 */
const prawieRuchomy = (m: MetodaPrzemieszczen): boolean => m.podstawowy.stany.some(({ konce }) => {
  const [N, M] = [konce.reduce((s, v, i) => (i % 6 === 0 ? Math.max(s, Math.abs(v)) : s), 0), konce.reduce((s, v, i) => (i % 6 === 5 ? Math.max(s, Math.abs(v)) : s), 0)];
  return N > 1e-3 && N > 15 * M;
});

describe('200 losowych układów: metoda przemieszczeń daje te same siły co silnik', () => {
  const zadania: { m: MetodaPrzemieszczen; ziarno: number }[] = [];
  let [prawieRuchome, odrzucone] = [0, 0];
  for (let ziarno = 1; zadania.length < 200; ziarno++) {
    const m = metodaPrzemieszczen(doMetody(losowyUklad(ziarno, { przestrzen: false })));
    if (!m.ok) odrzucone++;
    else if (prawieRuchomy(m.metoda)) prawieRuchome++;
    else zadania.push({ m: m.metoda, ziarno });
  }

  it('są wśród nich przesuwne, ze sprężynami, wspornikami i przegubami', () => {
    const ile = (f: (m: MetodaPrzemieszczen) => boolean) => zadania.filter(({ m }) => f(m)).length;
    expect(ile((m) => m.niewiadome.some((z) => z.co === 'przesuw'))).toBeGreaterThan(80);
    expect(ile((m) => m.sprezyny.length > 0)).toBeGreaterThan(30);
    expect(ile((m) => m.prety.some((q) => q.typ !== 'utwierdzony'))).toBeGreaterThan(80);
    expect(Math.max(...zadania.map(({ m }) => m.niewiadome.length))).toBeGreaterThan(6);
    // Odrzucone nie stoją albo mają ogrzane pręty wciśnięte między podpory.
    expect(prawieRuchome).toBeLessThan(80);
    expect(odrzucone).toBeLessThan(200);
  });

  it('każdy stan z blokadami ma momenty i reakcje takie jak silnik', () => {
    for (const { m, ziarno } of zadania) {
      const { model } = m.podstawowy;
      const stany = [...PRZYCZYNY.map((q) => m.od[q]), ...m.jednostkowe];
      stany.forEach((s, c) => {
        const q = m.podstawowy.stany[c]!;
        const skala = Math.max(1e-3, ...s.momenty.flatMap((v) => [Math.abs(v.od), Math.abs(v.do)]));
        m.prety.forEach(({ nr, od, do: dokad }) => {
          const k = model.prety[nr]!;
          const zegar = (i: number) => -k.osie[8]! * q.konce[12 * nr + i + 5]!;
          expect(Math.abs(zegar(0) - s.momenty[nr]!.od) / skala, `ziarno ${ziarno}, stan ${c}, pręt ${nr} w ${od}`).toBeLessThan(2e-4);
          expect(Math.abs(zegar(6) - s.momenty[nr]!.do) / skala, `ziarno ${ziarno}, stan ${c}, pręt ${nr} w ${dokad}`).toBeLessThan(2e-4);
        });
      });
    }
  });

  it('rᵢₖ = rₖᵢ, blokady po rozwiązaniu nic nie trzymają, a M, T i N są takie jak wprost z silnika', () => {
    for (const { m, ziarno } of zadania) {
      m.r.forEach((w, i) => w.forEach((v, k) => expect(Math.abs(v - m.r[k]![i]!), `ziarno ${ziarno}`).toBeLessThan(1e-7 * Math.sqrt(m.r[i]![i]! * m.r[k]![k]!))));
      for (const przyczyny of [['sily'], ['temperatura'], ['osiadanie'], PRZYCZYNY] as readonly (readonly Przyczyna[])[]) {
        const { z } = rownaniaPrzemieszczen(m, przyczyny);
        const s = silyKoncowe(m, przyczyny, z);
        const silnik = odPrzyczyn(m.wprost, przyczyny).stan;
        const skala = Math.max(1, silnik.konce.reduce((q, v) => Math.max(q, Math.abs(v)), 0));
        reakcjeBlokad(m, przyczyny, z).forEach((R) => expect(Math.abs(R)).toBeLessThan(1e-6 * skala));
        m.wprost.model.prety.forEach(({ osie }, nr) => {
          const k = silnik.konce.subarray(12 * nr, 12 * nr + 12);
          const opis = `ziarno ${ziarno}, ${przyczyny.join()}, pręt ${nr}`;
          // T na kartce nie zależy od tego, z której strony narysowano pręt.
          const strona = Math.sign(osie[0]! * osie[4]! - osie[1]! * osie[3]!);
          for (const [nasza, jego] of [
            [s.prety[nr]!.M.od, -osie[8]! * k[5]!], [s.prety[nr]!.M.do, -osie[8]! * k[11]!], [s.prety[nr]!.T.od, strona * k[1]!], [s.prety[nr]!.T.do, -strona * k[7]!], [s.prety[nr]!.N.od, -k[0]!], [s.prety[nr]!.N.do, k[6]!],
          ] as const) expect(Math.abs(nasza - jego) / skala, `${opis}: ${nasza} i ${jego}`).toBeLessThan(2e-4);
        });
        s.reakcje.forEach((R, w) => R && [silnik.reakcje[6 * w]!, -silnik.reakcje[6 * w + 1]!, -silnik.reakcje[6 * w + 5]!].forEach((v, i) => expect(Math.abs(R[i]! - v) / skala, `ziarno ${ziarno}, reakcja w ${w}`).toBeLessThan(2e-4)));
        const c = kontrolaStatyczna(m, przyczyny, z);
        expect(Math.abs(c.X) + Math.abs(c.Y)).toBeLessThan(1e-6 * skala);
        expect(Math.abs(c.M)).toBeLessThan(1e-5 * skala);
        // Rysunek bierze stan z blokadami, więc on też musi być tym samym układem.
        stanPrzy(m, przyczyny, z).stan.konce.forEach((v, i) => expect(Math.abs(v - silnik.konce[i]!) / skala, `rysunek, ziarno ${ziarno}`).toBeLessThan(2e-4));
      }
    }
  });
});

describe('obrót po dwóch stronach przegubu', () => {
  /** Dwa wsporniki połączone przegubem, EI = 10 000: siła 30 kN w przegubie dzieli się na nie odwrotnie do podatności l³/3EI. */
  const gerber = uklad({
    wezly: [w('A', 0, 0, UTWIERDZENIE), w('C', 2, 0), w('B', 5, 0, UTWIERDZENIE)], prety: [{ ...p('AC', 'A', 'C'), koniecDo: { obrot: 'wolny' } }, p('CB', 'C', 'B')], obciazenia: [{ rodzaj: 'silaWezla', wezel: 'C', P: 30 }],
  });
  const z = przygotujPrzemieszczenie(gerber, { wezel: 'C' });
  if (!z.ok) throw new Error('belka ma stać');
  const [P1, P2] = [(30 * 27) / 35, (30 * 8) / 35];

  it('każda strona ma swój obrót, a wzajemny jest ich różnicą', () => {
    expect(z.kierunki).toEqual(['poziomo', 'pionowo', 'obrot:AC', 'obrot:CB', 'obrot:']);
    const [lewa, prawa] = [(P1 * 4) / (2 * EI), (-P2 * 9) / (2 * EI)];
    for (const [k, wynik] of [['obrot:AC', lewa], ['obrot:CB', prawa], ['obrot:', prawa - lewa]] as const) {
      expect(ruchPunktu(z, ['sily'], k)).toBeCloseTo(wynik, 9);
      expect(przemieszczenie(z, ['sily'], k).razem).toBeCloseTo(wynik, 9);
    }
  });
  it('bez przegubu obrót jest jeden, a przy podporze przegubowej ma go tylko pręt', () => {
    expect(kierunkiPunktu(gerber, { wezel: 'A' })).toEqual(['poziomo', 'pionowo', 'obrot']);
    const naPodporze = uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 4, 0, WALEK)], prety: [{ ...p('AB', 'A', 'B'), koniecOd: { obrot: 'wolny' } }], obciazenia: [{ rodzaj: 'liniowe', prety: ['AB'], x1: 0, x2: 4, q1: 6, q2: 6 }] });
    const q = przygotujPrzemieszczenie(naPodporze, { wezel: 'A' });
    if (!q.ok) throw new Error('belka ma stać');
    expect(q.kierunki).toEqual(['poziomo', 'pionowo', 'obrot:AB']);
    // Belka swobodnie podparta: ql³/24EI.
    expect(przemieszczenie(q, ['sily'], 'obrot:AB').razem).toBeCloseTo((6 * 64) / (24 * EI), 9);
  });
  it('na losowych układach praca wirtualna daje to samo co odkształcenie', () => {
    let ile = 0;
    for (let i = 0; i < 150; i++) {
      // Także z przekrojami obróconymi o 90° i z odkształceniem od ścinania.
      const plaski = losowyUklad(i, { przestrzen: false });
      for (const wezel of plaski.wezly.map((q) => q.id)) {
        const strony = kierunkiPunktu(plaski, { wezel }).filter((k) => k.startsWith('obrot:'));
        if (strony.length === 0) continue;
        const q = przygotujPrzemieszczenie(plaski, { wezel });
        if (!q.ok) continue;
        const skala = Math.max(...strony.map((k) => Math.abs(ruchPunktu(q, PRZYCZYNY, k))), 1e-6);
        for (const k of strony) expect(Math.abs(przemieszczenie(q, PRZYCZYNY, k).razem - ruchPunktu(q, PRZYCZYNY, k)) / skala, `${i} ${wezel} ${k}`).toBeLessThan(1e-5);
        ile += strony.length;
      }
    }
    expect(ile).toBeGreaterThan(100);
  });
});
