import { describe, expect, it } from 'vitest';
import { najwiekszyModul, policzUklad, RUCHY, type Rachunek, type Uklad } from '@strzemie/uklady';
import { losowyUklad } from '../../uklady/testy/losowy-uklad.ts';
import { EI, HAK, p, PRZEGUB, trzyma, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import {
  metodaPrzemieszczen, metodaSil, odPrzyczyn, odPrzypadku, reakcjePodpor, rownania, rownaniaPrzemieszczen, ukladyPodstawowe, wedlugPrzyczyn, znaczenieMetodyPrzemieszczen, znaczenieMetodySil,
  type MetodaPrzemieszczen, type Przyczyna, type ZnaczenieRownania,
} from '../src/index.ts';
import { prawieRuchomy, ramaZZajec } from './losowe-ramy.ts';

const SILY: readonly Przyczyna[] = ['sily'];

const WSZYSTKO: readonly Przyczyna[] = ['sily', 'osiadanie'];

const zdania = (z: ZnaczenieRownania): string[] => [z.zdanie, ...z.wyrazy.map((q) => q.zdanie)];

function przemieszczeniami(u: Uklad): MetodaPrzemieszczen {
  const wynik = metodaPrzemieszczen(u);

  if (!wynik.ok) throw new Error(wynik.powod);

  return wynik.metoda;
}

const ruchWezla = ({ stan, wynik }: Rachunek, wezel: string, ruch: 'x' | 'y' | 'wokolZ'): number => stan.ruch[6 * wynik.model.numerWezla.get(wezel)! + RUCHY.indexOf(ruch)]!;

const dwuprzeslowa = uklad({
  wezly: [w('A', 0, 0, PRZEGUB), w('B', 4, 0, WALEK), w('C', 10, 0, WALEK)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C')],
  obciazenia: [{ rodzaj: 'liniowe', prety: ['AB', 'BC'], q1: 12, q2: 12, x1: 0, x2: 10 }],
});

describe('co mówi równanie metody sił', () => {
  it('zdjęta podpora: przesuwy muszą się znieść, a δ to ten sam przesuw z dwóch przyczyn', () => {
    const [z] = znaczenieMetodySil(metodaSil(dwuprzeslowa, [{ co: 'podpora', wezel: 'B', ruch: 'y' }])!, SILY);

    expect(zdania(z!)).toEqual([
      'Podpora w B nie puszcza węzła w pionie, więc przesuwy od X₁ i obciążenia dają razem zero.',
      'Przesuw pionowy węzła B od samego X₁ = 1.',
      'Ten sam przesuw od samego obciążenia. Minus: przeciwnie do X₁.',
    ]);
  });

  it('przegub nad podporą: δ₁₁ = (l₁ + l₂)/3EI, δ₁P = q(l₁³ + l₂³)/24EI', () => {
    const [z] = znaczenieMetodySil(metodaSil(dwuprzeslowa, [{ co: 'koniec', pret: 'AB', koniec: 'do', ruch: 'obrot' }])!, SILY);

    expect(z!.zdanie).toBe('Pręt AB jest naprawdę sztywno połączony z węzłem B, więc obroty od X₁ i obciążenia dają razem zero.');
    expect(z!.wyrazy[0]!.zdanie).toBe('Obrót końca pręta AB względem węzła B od samego X₁ = 1.');
    expect(z!.wyrazy[0]!.wartosc * EI).toBeCloseTo(10 / 3, 4);
    expect(Math.abs(z!.wyrazy[1]!.wartosc) * EI).toBeCloseTo((12 * (4 ** 3 + 6 ** 3)) / 24, 3);
  });

  it('podpora, która osiadła, i sprężyna mają inną prawą stronę', () => {
    const osiadla = uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 5, 0, WALEK)], prety: [p('AB', 'A', 'B')], obciazenia: [{ rodzaj: 'osiadanie', wezel: 'B', ruch: { y: -10 } }] });
    const sprezysta = uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 5, 0, trzyma({ y: 500 }))], prety: [p('AB', 'A', 'B')], obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: 30 }] });
    const wB = [{ co: 'podpora', wezel: 'B', ruch: 'y' }] as const;

    expect(znaczenieMetodySil(metodaSil(osiadla, wB)!, ['osiadanie'])[0]!.zdanie).toBe('Podpora w B sama rusza się o Δ₁, więc przesuwy od X₁ i osiadania podpór dają razem Δ₁.');

    const [z] = znaczenieMetodySil(metodaSil(sprezysta, wB)!, SILY);

    expect(z!.zdanie).toBe('Sprężyna w B ugina się razem z tym miejscem, więc przesuwy od X₁ i obciążenia dają z ugięciem sprężyny razem zero.');
    expect(z!.wyrazy[0]!.wartosc).toBeCloseTo(5 ** 3 / (3 * EI) + 1 / 500, 6);
  });
});

describe('co mówi równanie metody przemieszczeń', () => {
  const pietrowa = uklad({
    wezly: [w('1', 0, 0, PRZEGUB), w('2', 0, 3), w('3', 0, 6), w('4', 3, 3), w('5', 6, 0, UTWIERDZENIE), w('6', 6, 3), w('7', 6, 6), w('8', 10, 6), w('9', 10, 0, PRZEGUB)],
    prety: [p('12', '1', '2'), p('23', '2', '3', { koniecDo: HAK }), p('24', '2', '4', { koniecDo: HAK }), p('46', '4', '6'), p('56', '5', '6'), p('67', '6', '7'), p('37', '3', '7', { koniecOd: HAK }), p('78', '7', '8'), p('98', '9', '8')],
    obciazenia: [{ rodzaj: 'silaWezla', wezel: '4', P: 10 }],
  });

  it('rama z przegubem w dolnym ryglu: cztery obroty i trzy przesuwy, a zera mają powód', () => {
    const m = przemieszczeniami(pietrowa);
    const z = znaczenieMetodyPrzemieszczen(m, SILY);

    expect(m.niewiadome.filter((q) => q.co === 'obrot').map((q) => q.wezel)).toEqual(['2', '6', '7', '8']);
    expect(m.niewiadome).toHaveLength(7);
    expect(z[0]!.zdanie).toBe('Blokady w 2 naprawdę nie ma, więc jej moment musi być zerem. To równowaga momentów w węźle 2.');
    expect(zdania(z[1]!).slice(1, 5)).toEqual([
      'Zero: żaden pręt nie łączy sztywno 6 z 2.', 'Moment w blokadzie węzła 6, gdy sam węzeł 6 obróci się o 1 rad.', 'Ten sam moment, gdy sam węzeł 7 obróci się o 1 rad.', 'Zero: żaden pręt nie łączy sztywno 6 z 8.',
    ]);
  });
});

const wspolnyMianownik = (z: ZnaczenieRownania[], X: readonly number[]): number[] => z.map(({ wyrazy }) => najwiekszyModul(wyrazy.map((q) => q.wartosc * (q.stan === null ? 1 : X[q.stan]!))));

const suma = ({ wyrazy }: ZnaczenieRownania, X: readonly number[]): number => wyrazy.reduce((s, q) => s + q.wartosc * (q.stan === null ? 1 : X[q.stan]!), 0);

function zgodneZeZnakiem(z: ZnaczenieRownania): void {
  for (const { wartosc, zdanie } of z.wyrazy) {
    expect(zdanie.startsWith('Zero:'), zdanie).toBe(wartosc === 0);
    expect(zdanie.includes('Minus:'), zdanie).toBe(wartosc < 0);
  }
}

describe('losowe ramy: liczba przy zdaniu to przemieszczenie albo reakcja z osobnego rachunku', () => {
  it('metoda sił: przesuw węzła bez podpory z macierzy sztywności', () => {
    let policzone = 0;

    for (let ziarno = 1; policzone < 60; ziarno++) {
      const u = losowyUklad(ziarno, { przestrzen: false });
      const wynik = policzUklad(wedlugPrzyczyn(u));

      if (!wynik.ok || wynik.wyznaczalnosc.stopien === 0 || wynik.wyznaczalnosc.stopien > 4) continue;

      const [zdjete] = ukladyPodstawowe(wynik, 1);
      const m = zdjete ? metodaSil(u, zdjete) : null;

      if (!m) continue;

      const z = znaczenieMetodySil(m, WSZYSTKO);
      const { X, prawa } = rownania(m, WSZYSTKO);

      z.forEach((q, i) => {
        const wiez = m.zdjete[i]!;
        zgodneZeZnakiem(q);
        expect(suma(q, X) - prawa[i]!).toBeCloseTo(0, 9);

        if (wiez.co !== 'podpora' || m.podstawowy.model.osieWezlow[m.podstawowy.model.numerWezla.get(wiez.wezel)!]) return;

        const skala = najwiekszyModul(q.wyrazy.map((v) => v.wartosc));

        for (const { stan, wartosc } of q.wyrazy) {
          const rachunek = stan === null ? odPrzyczyn(m.podstawowy, WSZYSTKO) : odPrzypadku(m.podstawowy, `X${stan + 1}`);
          const podatnosc = stan === i ? m.podatnosci[i]! : 0;

          expect(Math.abs(ruchWezla(rachunek, wiez.wezel, wiez.ruch as 'x' | 'y' | 'wokolZ') + podatnosc - wartosc)).toBeLessThan(1e-5 * skala);
        }
      });
      policzone++;
    }
  });

  it('metoda przemieszczeń: reakcja w dodanej blokadzie z macierzy sztywności', () => {
    let policzone = 0;

    for (let ziarno = 1; policzone < 60; ziarno++) {
      const wynik = metodaPrzemieszczen(ramaZZajec(ziarno));

      if (!wynik.ok || wynik.metoda.niewiadome.length === 0 || prawieRuchomy(wynik.metoda)) continue;

      const { metoda: m } = wynik;
      const z = znaczenieMetodyPrzemieszczen(m, SILY);
      const niewiadome = rownaniaPrzemieszczen(m, SILY).z;
      const skale = wspolnyMianownik(z, niewiadome);

      z.forEach((q, i) => {
        const { co, wezel } = m.niewiadome[i]!;
        zgodneZeZnakiem(q);
        expect(Math.abs(suma(q, niewiadome))).toBeLessThanOrEqual(1e-6 * skale[i]!);
        expect(q.zdanie).toContain(`w ${wezel} naprawdę nie ma`);

        if (co !== 'obrot') return;

        for (const { stan, wartosc } of q.wyrazy) {
          const reakcja = reakcjePodpor(stan === null ? odPrzyczyn(m.podstawowy, SILY) : odPrzypadku(m.podstawowy, `z${stan + 1}`)).find((r) => r.wezel === wezel && r.ruch === 'wokolZ')!;
          const sprezyna = m.sprezyny.find((s) => s.kierunek === null && s.wezel === m.wprost.model.numerWezla.get(wezel));

          if (!sprezyna) expect(Math.abs(reakcja.wartosc - wartosc)).toBeLessThan(1e-4 * najwiekszyModul(q.wyrazy.map((v) => v.wartosc)));
        }
      });
      policzone++;
    }
  });
});
