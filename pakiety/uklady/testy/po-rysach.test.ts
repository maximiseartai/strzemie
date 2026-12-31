import { wymagane } from '@strzemie/silnik/wspolne';
import { describe, expect, it } from 'vitest';
import { policzUklad, przedzialyPreta, ramaPoRysach, wartosc, zUklad, type Policzony, type PretPoRysach, type Uklad } from '../src/index.ts';
import { HAK, losowe, p, PRZEGUB, trzyma, uklad, UTWIERDZENIE, w } from './pomoc.ts';

const KAWALKOW = 200;

interface Zmiana {
  readonly razyPodatnosc: number;
  readonly krzywizna1M?: number;
}

function policz(u: Uklad): Policzony {
  const wynik = policzUklad(u);

  if (!wynik.ok) throw new Error(wynik.uwagi[0]?.tresc);

  return wynik;
}

function zRysami({ model }: Policzony, zmiany: ReadonlyMap<string, Zmiana>): ReadonlyMap<number, PretPoRysach> {
  return new Map(model.prety.flatMap(({ nr, dane, L, cechy }) => {
    const zmiana = zmiany.get(dane.id);

    if (!zmiana) return [];

    const punkty = Array.from({ length: KAWALKOW }, (_, i) => ({ xM: ((i + 0.5) * L) / KAWALKOW, wagaM: L / KAWALKOW, podatnosc1M_KNm: zmiana.razyPodatnosc / (cechy.E * cechy.I), krzywiznaBezMomentu1M: zmiana.krzywizna1M ?? 0 }));

    return [[nr, { punkty, podatnoscWzdluz1KN: 1 / cechy.EA, skrocenieOdSkurczu: 0 }] as const];
  }));
}

function momentyKoncow(wynik: Policzony, pret: string): [number, number] {
  const nr = wymagane(wynik.model.numerPreta.get(pret), `pręt ${pret}`);
  const kawalki = przedzialyPreta(wynik, wymagane(wynik.stany[0], 'stan'), nr, 'M');
  const [pierwszy, ostatni] = [wymagane(kawalki[0], 'przedział'), wymagane(kawalki.at(-1), 'przedział')];

  return [wartosc(pierwszy.a, 0), wartosc(ostatni.a, ostatni.do - ostatni.od)];
}

const RYGLE = ['BC', 'CE'];

const EI = { slup: 30_000, rygiel: 60_000 };

function rama(ziarno: number, EIrygla = EI.rygiel, zagiecie1M = 0): Uklad {
  const r = losowe(ziarno);
  const [H, L1, L2, skos] = [r.miedzy(3, 5), r.miedzy(4, 8), r.miedzy(4, 8), r.miedzy(0, 1)];
  const obciazony = zagiecie1M === 0;

  return uklad({
    wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, H), w('C', L1, H + skos), w('D', L1, 0, ziarno % 3 === 0 ? trzyma({ x: true, y: 20_000, wokolZ: 5000 }) : PRZEGUB), w('E', L1 + L2, H), w('F', L1 + L2, 0, UTWIERDZENIE)],
    typy: [{ EI: EI.slup, EA: 4e6 }, { EI: EIrygla, EA: 5e6, h: 500, alfaT: 1e-5 }],
    prety: [p('AB', 'A', 'B'), p('DC', 'D', 'C'), p('FE', 'F', 'E'), p('BC', 'B', 'C', { przekroj: '2' }), p('CE', 'C', 'E', { przekroj: '2', ...(ziarno % 2 === 0 && { koniecOd: HAK }) })],
    obciazenia: obciazony ? [
      { id: 'q', rodzaj: 'liniowe', prety: ['BC'], x1: 0, x2: Math.hypot(L1, skos), q1: r.miedzy(10, 40), q2: r.miedzy(10, 40) },
      { id: 'P', rodzaj: 'sila', prety: ['CE'], x: r.miedzy(1, 3), P: r.miedzy(20, 80) },
    ] : [{ id: 't', rodzaj: 'temperatura', prety: RYGLE, roznica: (-zagiecie1M * 0.5) / 1e-5 }],
  });
}

const ZIARNA = [1, 2, 3, 4, 5, 6];

const E_KPA = 30e6;

const CM4_W_M4 = 1e8;

const przekrojWlasny = (id: string, EIkNm2: number): Uklad['przekroje'][number] => ({ id, rodzaj: 'wlasny', A: 1500, I: (CM4_W_M4 * EIkNm2) / E_KPA, Av: 20 });

const zeScinaniem = (ziarno: number, EIrygla = EI.rygiel): Uklad => {
  const u = rama(ziarno);

  return zUklad.parse({ ...u, scinanie: true, materialy: [{ id: 'm', rodzaj: 'wlasny', nazwa: 'm', E: E_KPA / 1e3 }], prety: u.prety.map((q) => ({ ...q, material: 'm' })), przekroje: [przekrojWlasny('1', EI.slup), przekrojWlasny('2', EIrygla)] });
};

describe('zgodność węzłów po zmianie sztywności prętów', () => {
  it.each(ZIARNA)('gdy siła poprzeczna też wygina pręty, poprawka dalej jest taka, jak z ramy policzonej od nowa, rama %i', (ziarno) => {
    const [cala, slabsza] = [policz(zeScinaniem(ziarno)), policz(zeScinaniem(ziarno, EI.rygiel / 4))];
    const poprawki = ramaPoRysach(cala, zRysami(cala, new Map(RYGLE.map((id) => [id, { razyPodatnosc: 4 }]))))?.odObciazenia(wymagane(cala.stany[0], 'stan'));

    expect(momentyKoncow(cala, 'BC')[1]).not.toBeCloseTo(momentyKoncow(policz({ ...zeScinaniem(ziarno), scinanie: false }), 'BC')[1], 1);

    for (const id of RYGLE) {
      const [przed, po] = [momentyKoncow(cala, id), momentyKoncow(slabsza, id)];
      const { poczatekKNm, koniecKNm } = wymagane(poprawki?.get(wymagane(cala.model.numerPreta.get(id), id)), 'poprawka');

      expect(poczatekKNm).toBeCloseTo(po[0] - przed[0], 1);
      expect(koniecKNm).toBeCloseTo(po[1] - przed[1], 1);
    }
  });

  it.each(ZIARNA)('rygle o czterokrotnej podatności: poprawka jest taka, jak z ramy policzonej od nowa z EI/4, rama %i', (ziarno) => {
    const [cala, slabsza] = [policz(rama(ziarno)), policz(rama(ziarno, EI.rygiel / 4))];
    const poprawki = ramaPoRysach(cala, zRysami(cala, new Map(RYGLE.map((id) => [id, { razyPodatnosc: 4 }]))))?.odObciazenia(wymagane(cala.stany[0], 'stan'));

    for (const id of RYGLE) {
      const [przed, po] = [momentyKoncow(cala, id), momentyKoncow(slabsza, id)];
      const { poczatekKNm, koniecKNm } = wymagane(poprawki?.get(wymagane(cala.model.numerPreta.get(id), id)), 'poprawka');

      expect(Math.abs(po[0] - przed[0]) + Math.abs(po[1] - przed[1])).toBeGreaterThan(1);
      expect(poczatekKNm).toBeCloseTo(po[0] - przed[0], 1);
      expect(koniecKNm).toBeCloseTo(po[1] - przed[1], 1);
    }
  });

  it.each(ZIARNA)('stała krzywizna rygli daje te same momenty, co ogrzanie jednej strony, rama %i', (ziarno) => {
    const [bezObciazen, ogrzana] = [policz(rama(ziarno)), policz(rama(ziarno, EI.rygiel, 0.001))];
    const poprawki = ramaPoRysach(bezObciazen, zRysami(bezObciazen, new Map(RYGLE.map((id) => [id, { razyPodatnosc: 1, krzywizna1M: 0.001 }]))))?.odSkurczu();

    for (const id of RYGLE) {
      const [poczatek, koniec] = momentyKoncow(ogrzana, id);
      const { poczatekKNm, koniecKNm } = wymagane(poprawki?.get(wymagane(bezObciazen.model.numerPreta.get(id), id)), 'poprawka');

      expect(Math.abs(poczatek) + Math.abs(koniec)).toBeGreaterThan(1);
      expect(poczatekKNm).toBeCloseTo(poczatek, 2);
      expect(koniecKNm).toBeCloseTo(koniec, 2);
    }
  });

  it('gdy każdy pręt mięknie tak samo, momenty się nie zmieniają', () => {
    const wynik = policz(rama(7));
    const mieksze = zRysami(wynik, new Map(['AB', 'DC', 'FE', ...RYGLE].map((id) => [id, { razyPodatnosc: 3 }])));
    const wzdluz = new Map([...mieksze].map(([nr, q]) => [nr, { ...q, podatnoscWzdluz1KN: 3 * q.podatnoscWzdluz1KN }]));
    const poprawki = ramaPoRysach(wynik, wzdluz)?.odObciazenia(wymagane(wynik.stany[0], 'stan'));

    expect(Math.max(...[...(poprawki?.values() ?? [])].flatMap((q) => [Math.abs(q.poczatekKNm), Math.abs(q.koniecKNm)]))).toBeLessThan(0.02);
  });
});
