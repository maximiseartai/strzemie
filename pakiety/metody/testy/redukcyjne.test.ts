import { expect, it } from 'vitest';
import { najwiekszyModul, policzUklad, type Uklad } from '@strzemie/uklady';
import { losowyUklad } from '../../uklady/testy/losowy-uklad.ts';
import { p, PRZEGUB, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import { kierunkiPunktu, przygotujPrzemieszczenie, twierdzenieRedukcyjne, ukladyPodstawowe, wedlugPrzyczyn, type Punkt, type TwierdzenieRedukcyjne } from '../src/index.ts';

function przyPunkcie(u: Uklad, punkt: Punkt): TwierdzenieRedukcyjne[] {
  const zPodporami = wedlugPrzyczyn(u);
  const wynik = policzUklad(zPodporami);

  if (!wynik.ok || wynik.wyznaczalnosc.stopien === 0 || wynik.wyznaczalnosc.stopien > 4) return [];

  const [zdjete] = ukladyPodstawowe(wynik, 1);

  if (!zdjete) return [];

  const [pelne, podstawowe] = [przygotujPrzemieszczenie(zPodporami, punkt), przygotujPrzemieszczenie(zPodporami, punkt, zdjete)];

  return pelne.ok && podstawowe.ok ? kierunkiPunktu(zPodporami, punkt).flatMap((k) => twierdzenieRedukcyjne(pelne, podstawowe, zdjete, k) ?? []) : [];
}

it('belka utwierdzona i podparta: siła 1 w środku daje na podporze 5/16, a ugięcie 7Pl³/768EI wychodzi z obu wykresów', () => {
  const belka = uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('K', 2, 0), w('B', 4, 0, WALEK)], prety: [p('AK', 'A', 'K'), p('KB', 'K', 'B')], obciazenia: [{ rodzaj: 'silaWezla', wezel: 'K', P: 24 }] });
  const pionowo = przyPunkcie(belka, { wezel: 'K' })[1]!;
  const ugiecie = (7 * 24 * 4 ** 3) / (768 * 10_000);

  expect(Math.abs(pionowo.nadliczboweOdJedynki[0]!)).toBeCloseTo(5 / 16, 6);
  expect(pionowo.zPelnegoWykresu).toBeCloseTo(ugiecie, 8);
  expect(pionowo.zPodstawowego).toBeCloseTo(ugiecie, 8);
  expect(pionowo.ruchZdjetychWiezi[0]! / ugiecie).toBeCloseTo(0, 6);
});

it('losowe ramy: zdjęte więzi się nie ruszają, więc oba wykresy od siły 1 dają to samo', () => {
  let policzone = 0;

  for (let ziarno = 1; policzone < 150; ziarno++) {
    const u = losowyUklad(ziarno, { przestrzen: false, sameSily: true });

    for (const { nadliczboweOdJedynki, ruchZdjetychWiezi, zPelnegoWykresu, zPodstawowego } of przyPunkcie(u, { wezel: u.wezly.at(-1)!.id })) {
      const dopisane = nadliczboweOdJedynki.map((X, i) => X * ruchZdjetychWiezi[i]!);
      const skala = najwiekszyModul([zPelnegoWykresu, zPodstawowego]);

      expect(Math.abs(zPodstawowego + dopisane.reduce((s, v) => s + v, 0) - zPelnegoWykresu), `ziarno ${ziarno}`).toBeLessThanOrEqual(1e-5 * skala + 1e-9);
      expect(Math.abs(zPodstawowego - zPelnegoWykresu), `ziarno ${ziarno}`).toBeLessThanOrEqual(1e-4 * skala + 1e-8);
      policzone++;
    }
  }
});

it('sprężyna w zdjętej więzi ugina się naprawdę, więc tego uproszczenia nie ma', () => {
  const naSprezynie = uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 3, 0, { wiezy: { ...WALEK.wiezy, y: { sztywnosc: 800 } } }), w('C', 6, 0, WALEK)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C')], obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: 10 }] });
  const pelne = przygotujPrzemieszczenie(wedlugPrzyczyn(naSprezynie), { wezel: 'C' });
  const zdjete = [{ co: 'podpora', wezel: 'B', ruch: 'y' }] as const;
  const podstawowe = przygotujPrzemieszczenie(wedlugPrzyczyn(naSprezynie), { wezel: 'C' }, zdjete);

  expect(pelne.ok && podstawowe.ok && twierdzenieRedukcyjne(pelne, podstawowe, zdjete, 'obrot')).toBeNull();
});
