import { describe, expect, it } from 'vitest';
import { nowyProjekt, type Obciazenie, type Projekt } from '@strzemie/silnik';
import { utworzOsX } from '../src/os-x.ts';
import {
  dodajSile, magnesy, polozenie, przyciagnij, przyciaganieDla, punktyWymiarowania, punktyZaczepienia, ustawPolozenie, ustawWartosc,
  wartoscZRuchu, type Cel,
} from '../src/schemat/gest.ts';
import { policzUklad } from '../src/schemat/uklad.ts';
import { rozsun } from '../src/ui/etykiety.ts';

const sila = (id: string, x: number, P = 10): Obciazenie => ({ id, nazwa: id, dzialanie: 'A', rodzaj: 'sila', x, P, mimosrod: 0 });
const liniowe = (id: string, x1: number, x2: number, q1 = 10, q2 = q1): Obciazenie =>
  ({ id, nazwa: id, dzialanie: 'G', rodzaj: 'liniowe', x1, x2, q1, q2, mimosrod: 0 });
const calosc = (id: string): Cel => ({ co: 'obciazenie', id, czesc: 'calosc' });

function projekt(obciazenia: Obciazenie[], L = 6, podpory = [0, L]): Projekt {
  const p = nowyProjekt();
  const wzor = p.belka.podpory[0]!;
  return { ...p, obciazenia, belka: { dlugosc: L, podpory: podpory.map((x, i) => ({ ...wzor, id: `p${i}`, x })) } };
}

/** Ruch o `dx` metrów tak, jak robi to przeciąganie. */
function przeciagnij(p: Projekt, cel: Cel, dx: number, pxNaMetr = 111, dotyk = false, alt = false): Projekt {
  const { x } = przyciagnij(
    polozenie(p, cel)! + dx, punktyZaczepienia(p, cel), magnesy(p, cel), przyciaganieDla(pxNaMetr, dotyk, alt),
  );
  return ustawPolozenie(p, cel, x);
}

describe('przyciąganie', () => {
  it('trzyma siatkę 50 mm, na dotyku 100 mm, a z Alt 10 mm', () => {
    const p = projekt([sila('P1', 1)]);
    expect(polozenie(przeciagnij(p, calosc('P1'), 1.063), calosc('P1'))).toBe(2.05);
    expect(polozenie(przeciagnij(p, calosc('P1'), 1.063, 52, true), calosc('P1'))).toBe(2.1);
    expect(polozenie(przeciagnij(p, calosc('P1'), 1.063, 111, false, true), calosc('P1'))).toBe(2.06);
  });

  it('środek przęsła poza siatką przyciąga, a z Alt nie', () => {
    const p = projekt([sila('P1', 1)], 5.45);
    expect(polozenie(przeciagnij(p, calosc('P1'), 1.71), calosc('P1'))).toBe(2.725);
    expect(polozenie(przeciagnij(p, calosc('P1'), 1.71, 111, false, true), calosc('P1'))).toBe(2.71);
  });

  it('siłę da się postawić 50 mm od magnesu przy każdej gęstości ekranu', () => {
    const p = projekt([sila('P1', 1)]);
    for (const pxNaMetr of [12, 52, 111, 125, 250]) {
      expect(polozenie(przeciagnij(p, calosc('P1'), 1.95, pxNaMetr), calosc('P1'))).toBe(2.95);
    }
  });

  it('obciążenie rozłożone przyciąga się także swoim końcem', () => {
    const p = projekt([liniowe('q', 1, 2.32)]);
    const q = przeciagnij(p, calosc('q'), 0.66).obciazenia[0];
    expect(q).toMatchObject({ x1: 1.68, x2: 3 });
  });
});

describe('zamiana gestu na zmianę projektu', () => {
  it('obciążenie rozłożone zatrzymuje się na końcu belki i zachowuje długość', () => {
    expect(przeciagnij(projekt([liniowe('q', 1, 4)]), calosc('q'), 9).obciazenia[0]).toMatchObject({ x1: 3, x2: 6 });
  });

  it('krawędź nie mija drugiej krawędzi', () => {
    const p = projekt([liniowe('q', 1, 4)]);
    expect(przeciagnij(p, { co: 'obciazenie', id: 'q', czesc: 'poczatek' }, 4).obciazenia[0]).toMatchObject({ x1: 3.95, x2: 4 });
    expect(przeciagnij(p, { co: 'obciazenie', id: 'q', czesc: 'koniec' }, -4).obciazenia[0]).toMatchObject({ x1: 1, x2: 1.05 });
  });

  it('podpora nie mija sąsiedniej', () => {
    const p = projekt([], 12, [0, 5, 10]);
    expect(przeciagnij(p, { co: 'podpora', id: 'p1' }, 8).belka.podpory[1]!.x).toBe(9.9);
    expect(przeciagnij(p, { co: 'podpora', id: 'p1' }, -8).belka.podpory[1]!.x).toBe(0.1);
  });

  it('granica stref przesuwa koniec jednej i początek drugiej', () => {
    const { strzemiona } = przeciagnij(projekt([]), { co: 'granica', nr: 0 }, 0.5).zbrojenie;
    expect(strzemiona.map((s) => [s.odX, s.doX])).toEqual([[0, 2], [2, 4.5], [4.5, 6]]);
  });

  it('oś pojazdu może zjechać z belki, ale nie cały pojazd', () => {
    const wozek: Obciazenie = { id: 'w', nazwa: 'Wózek', dzialanie: 'E', rodzaj: 'pojazd', x: 3, osie: [{ dx: 0, P: 90 }, { dx: 2, P: 30 }], przejazd: false };
    expect(polozenie(przeciagnij(projekt([wozek]), calosc('w'), -9), calosc('w'))).toBe(-2);
  });

  it('brak ruchu zwraca ten sam projekt, więc nie powstaje krok cofania', () => {
    const p = projekt([sila('P1', 2)]);
    expect(przeciagnij(p, calosc('P1'), 0.01)).toBe(p);
    expect(ustawWartosc(p, 'P1', 'cala', 10)).toBe(p);
  });

  it('ruch w górę zwiększa wartość, 3 px na krok', () => {
    expect(wartoscZRuchu(60, -30, false, false)).toBe(70);
    expect(wartoscZRuchu(60, 30, true, false)).toBe(-40);
    expect(wartoscZRuchu(60, -30, false, true)).toBe(61);
    expect(wartoscZRuchu(2500, -30, false, false)).toBe(2600);
  });

  it('nowa wartość pojazdu dzieli się na osie w tych samych proporcjach', () => {
    const wozek: Obciazenie = { id: 'w', nazwa: 'Wózek', dzialanie: 'E', rodzaj: 'pojazd', x: 0, osie: [{ dx: 0, P: 90 }, { dx: 2, P: 30 }], przejazd: false };
    const o = ustawWartosc(projekt([wozek]), 'w', 'cala', 240).obciazenia[0];
    expect(o).toMatchObject({ osie: [{ P: 180 }, { P: 60 }] });
  });

  it('nowa siła dostaje pierwszą wolną nazwę', () => {
    expect(dodajSile(projekt([sila('P1', 1), sila('P3', 2)]), 4).id).toBe('P2');
  });

  it('wymiary sięgają najbliższych podpór, a na wsporniku końca belki', () => {
    const podpory = [0, 5, 10];
    expect(punktyWymiarowania(projekt([sila('P1', 7)], 12, podpory), calosc('P1'))).toEqual([5, 7, 10]);
    expect(punktyWymiarowania(projekt([sila('P1', 11)], 12, podpory), calosc('P1'))).toEqual([10, 11, 12]);
    expect(punktyWymiarowania(projekt([liniowe('q', 6, 8)], 12, podpory), calosc('q'))).toEqual([5, 6, 8, 10]);
  });
});

describe('rozsuwanie etykiet', () => {
  it('dwie bliskie odsuwają się po równo od swojego środka', () => {
    // Razem 40 + 4 + 40 = 84 wokół 105, więc od 63 do 147.
    expect(rozsun([{ srodek: 100, rozmiar: 40 }, { srodek: 110, rozmiar: 40 }], 0, 500, 4)).toEqual([83, 127]);
  });

  it('daleka zostaje na miejscu, a przy krawędzi żadna nie wychodzi poza rysunek', () => {
    expect(rozsun([{ srodek: 5, rozmiar: 40 }, { srodek: 20, rozmiar: 40 }, { srodek: 300, rozmiar: 40 }], 0, 500, 4)).toEqual([20, 64, 300]);
    expect(rozsun([{ srodek: 495, rozmiar: 40 }, { srodek: 480, rozmiar: 40 }], 0, 500, 4)).toEqual([480, 436]);
  });

  it('przesuwana etykieta zostaje pod palcem, ustępują sąsiednie', () => {
    const [przesuwana, sasiad] = rozsun([{ srodek: 100, rozmiar: 40, waga: 1000 }, { srodek: 110, rozmiar: 40 }], 0, 500, 4);
    expect(przesuwana).toBeCloseTo(100, 0);
    expect(sasiad! - przesuwana!).toBeCloseTo(44, 6);
  });

  it('na belce z dziesięcioma bliskimi siłami podpisy na siebie nie nachodzą', () => {
    const sily = [2, 2.05, 2.1, 2.15, 2.2, 2.3, 2.4, 2.5, 5.95, 6].map((x, i) => sila(`P${i}`, x, 100 + i));
    const p = projekt([...sily, liniowe('q', 0, 6), liniowe('s', 1.5, 3, 0, 8)]);
    for (const szerokosc of [390, 740, 820]) {
      const { podpisy } = policzUklad(p, utworzOsX(6, szerokosc), false, null);
      expect(podpisy).toHaveLength(13);
      for (const [i, a] of podpisy.entries()) {
        for (const b of podpisy.slice(i + 1)) {
          const obok = Math.abs(a.x - b.x) >= (a.szerokosc + b.szerokosc) / 2 - 0.01;
          expect(obok || Math.abs(a.y - b.y) >= 15, `${szerokosc}: ${a.id} i ${b.id}`).toBe(true);
        }
      }
    }
  });

  it('przy czterdziestu obciążeniach w oknie telefonu żaden podpis nie wychodzi poza rysunek, a przesuwane obciążenie ma swój', () => {
    const p = projekt(Array.from({ length: 40 }, (_, i) => sila(`P${i}`, 0.15 * i, 100 + i)));
    const { podpisy } = policzUklad(p, utworzOsX(6, 390), false, { id: 'P7', ktora: 'cala', dopisek: '' });
    expect(podpisy.length).toBeGreaterThan(5);
    expect(podpisy.map((q) => q.id)).toContain('P7');
    for (const q of podpisy) {
      expect(q.x - q.szerokosc / 2, q.id).toBeGreaterThanOrEqual(0);
      expect(q.x + q.szerokosc / 2, q.id).toBeLessThanOrEqual(390);
    }
  });
});
