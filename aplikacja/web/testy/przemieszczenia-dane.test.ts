import { describe, expect, it } from 'vitest';
import { policzUklad, stanTeraz, type ObciazenieUkladu, type RodzajObciazeniaUkladu, type Uklad } from '@strzemie/uklady';
import { obciazeniaOd, PRZYCZYNY, wedlugPrzyczyn } from '@strzemie/metody';
import { losowyUklad } from '../../../pakiety/uklady/testy/losowy-uklad.ts';
import { BRAK, polaObciazenia, ruchPodporyZadania, streszczenieObciazen } from '../src/przemieszczenia/pola-obciazenia.ts';
import { podmienObciazenie, PRZYKLADY, zadanieZ, zlozUklad, zPomiarami, zRuchemPodpory, bezTemperatury, type Zadanie } from '../src/przemieszczenia/zadania.ts';

const NA_BC = { id: 'o', przypadek: 'P', prety: ['BC'] };

const KAZDY_RODZAJ = {
  sila: { ...NA_BC, rodzaj: 'sila', x: 2, P: 5 },
  liniowe: { ...NA_BC, rodzaj: 'liniowe', x1: 0, x2: 4, q1: 3, q2: 6 },
  moment: { ...NA_BC, rodzaj: 'moment', x: 1, M: 4 },
  skrecajacy: { ...NA_BC, rodzaj: 'skrecajacy', x: 1, T: 2 },
  skrecajace_liniowe: { ...NA_BC, rodzaj: 'skrecajace_liniowe', x1: 0, x2: 2, t1: 1, t2: 2 },
  pojazd: { ...NA_BC, rodzaj: 'pojazd', x: 1, osie: [{ dx: 0, P: 10 }, { dx: 1.5, P: 20 }], przejazd: false },
  temperatura: { ...NA_BC, rodzaj: 'temperatura', roznica: 10, rownomierna: -15 },
  silaWezla: { id: 'o', przypadek: 'P', rodzaj: 'silaWezla', wezel: 'B', P: 7 },
  momentWezla: { id: 'o', przypadek: 'P', rodzaj: 'momentWezla', wezel: 'B', M: 7 },
  osiadanie: { id: 'o', przypadek: 'P', rodzaj: 'osiadanie', wezel: 'C', ruch: { y: -10 } },
} satisfies { readonly [R in RodzajObciazeniaUkladu]: Extract<ObciazenieUkladu, { rodzaj: R }> };

const zObciazeniem = (o: ObciazenieUkladu): Uklad => ({ ...PRZYKLADY.rama.uklad(), obciazenia: [o] });

const wyzerujWPanelu = (zadanie: Zadanie): Zadanie => {
  const uklad = wedlugPrzyczyn(zlozUklad(zadanie));

  const bezSil = [...obciazeniaOd(uklad, 'sily'), ...obciazeniaOd(uklad, 'temperatura')].reduce((z, { id }) => {
    const liczbaPol = polaObciazenia(obciazenieZadania(z, id), uklad).length;

    return Array.from({ length: liczbaPol }, (_, i) => i).reduce((q, i) => {
      const pole = polaObciazenia(obciazenieZadania(q, id), uklad)[i];

      return pole ? podmienObciazenie(q, pole.zmien(0)) : q;
    }, z);
  }, zadanie);

  return obciazeniaOd(uklad, 'osiadanie').reduce((z, { wezel }) => zRuchemPodpory(z, wezel, { x: 0, y: 0, wokolZ: 0 }), bezSil);
};

const obciazenieZadania = (z: Zadanie, id: string) => [...obciazeniaOd(z.uklad, 'sily'), ...obciazeniaOd(z.uklad, 'temperatura')].find((o) => o.id === id)!;

describe('panel danych opisuje ten sam układ, z którego jest wynik', () => {
  it.each(Object.values(KAZDY_RODZAJ))('$rodzaj nie jest „brak”', (o) => {
    const uklad = zObciazeniem(o);
    const [przyczyna] = PRZYCZYNY.filter((p) => obciazeniaOd(uklad, p).length > 0);
    expect(streszczenieObciazen(uklad, przyczyna!)).not.toBe(BRAK);
    expect(PRZYCZYNY.filter((p) => streszczenieObciazen(uklad, p) === BRAK)).toHaveLength(2);
  });

  it('własna konstrukcja z temperaturą: panel ją pokazuje, a nowe temperatury zastępują stare i dają się zabrać do zera', () => {
    const zadanie = zadanieZ(zObciazeniem(KAZDY_RODZAJ.temperatura));
    expect(streszczenieObciazen(wedlugPrzyczyn(zlozUklad(zadanie)), 'temperatura')).toBe('1 pręt');
    const zmierzone = zPomiarami(zadanie, { naZewnatrz: 25, wSrodku: -5, montaz: 5 });
    expect(obciazeniaOd(zlozUklad(zmierzone), 'temperatura').map((o) => o.roznica)).toEqual([30, 30]);
    expect(obciazeniaOd(zlozUklad(bezTemperatury(zmierzone)), 'temperatura')).toEqual([]);
  });

  it('kilka osiadań jednej podpory widać jako ich sumę', () => {
    const { osiadanie } = KAZDY_RODZAJ;
    const uklad = { ...zObciazeniem(osiadanie), obciazenia: [osiadanie, { ...osiadanie, id: 'drugie', ruch: { x: 3, y: -5 } }] };
    expect(ruchPodporyZadania(uklad, 'C')).toEqual({ x: 3, y: -15, wokolZ: 0 });
  });

  it('po wyzerowaniu wszystkich pól panelu w wyniku nie zostaje nic, na 60 losowych układach', () => {
    const sprawdzone = Array.from({ length: 90 }, (_, i) => losowyUklad(i + 1, { przestrzen: false })).filter((uklad) => {
      const przed = policzUklad(wedlugPrzyczyn(zlozUklad(zadanieZ(uklad))));

      if (!przed.ok) return false;
      const po = policzUklad(wedlugPrzyczyn(zlozUklad(wyzerujWPanelu(zadanieZ(uklad)))));

      if (!po.ok) throw new Error(po.uwagi[0]!.tresc);
      expect(stanTeraz(przed).W.some((v) => v !== 0), uklad.nazwa).toBe(true);
      expect(stanTeraz(po).W.every((v) => v === 0), uklad.nazwa).toBe(true);

      return true;
    });

    expect(sprawdzone.length).toBeGreaterThan(60);
  });
});
