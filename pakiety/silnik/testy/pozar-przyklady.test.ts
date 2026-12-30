/**
 * Opublikowane przykłady i próby z research/dane/przyklady-pozar.json, z tolerancjami zapisanymi przy każdym rekordzie.
 * Dwie prawdziwe próby w piecu mają status `porownanie`, bo źródła nie podają pełnych danych. Porównujemy je z niezależnym
 * skryptem w Pythonie, a różnicę względem próby tylko pokazujemy.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { nowyProjekt, obwiedniaSgn, poleKola, przypadkiPodstawowe, zbudujModel, type Model, type PretWPrzekroju, type Przekroj } from '../src/index.ts';
import { POZAR_PO_WLACZENIU, type UstawieniaPozaru } from '../src/pozar/index.ts';
import { KS_STRZEMION, odczytaj } from '../src/pozar/materialy.ts';
import { obwiedniaPozaru } from '../src/pozar/obciazenie.ts';
import { przekrojWOgniu, type PrzekrojWOgniu } from '../src/pozar/przekroj.ts';
import { nosnoscScinaniaWOgniu } from '../src/pozar/scinanie.ts';
import { odczytajTablice, odlegloscOsi, type BelkaWTablicy } from '../src/pozar/tablice.ts';
import { czasWyczerpania } from '../src/pozar/wzdluz.ts';
import { momentZOdksztalceniami, nosnoscIzotermy, nosnoscZginania } from '../src/pozar/zginanie.ts';

type Liczby = Record<string, number>;
interface Przyklad { id: string; wynik_zrodla: Record<string, number | boolean>; obliczenie_wlasne: Liczby; tolerancja_proc: number; status: 'zgodny' | 'porownanie' }
const { przyklady } = JSON.parse(
  readFileSync(new URL('../../../research/dane/przyklady-pozar.json', import.meta.url), 'utf8'),
) as { przyklady: Przyklad[] };

/** Belka o danym przekroju, wytrzymałościach i prętach. Pręty: odległość od boku środnika, od spodu, średnica, krotność. */
function belka(przekroj: Przekroj, fck: number, fyk: number, prety: readonly (readonly [bok: number, y: number, srednica: number, ile?: number])[], zmiany: Partial<UstawieniaPozaru> = {}) {
  const projekt = nowyProjekt();
  projekt.przekroj = przekroj;
  const wzor = zbudujModel(projekt);
  const model: Model = { ...wzor, beton: { ...wzor.beton, fck }, stal: { ...wzor.stal, fyk } };
  const o = przekrojWOgniu(model, { ...POZAR_PO_WLACZENIU, ...zmiany });
  const lista: PretWPrzekroju[] = prety.map(([bok, y, srednica, ile = 1], nr) => ({ indeksGrupy: 0, nr, y, z: model.geometria.bw / 2 - bok, srednica, As: ile * poleKola(srednica) }));
  return { model, o, prety: lista, T: (nr: number, t: number) => o.pret(lista[nr]!).T[t / 5]! };
}

const JRC: Przekroj = { ksztalt: 'teowy', bw: 250, h: 400, bf: 2611, hf: 180, polka: 'gora' };
const CERIB: Przekroj = { ksztalt: 'teowy', bw: 300, h: 430, bf: 2000, hf: 180, polka: 'gora' };
const DOL_JRC = [[44, 44, 16], [125, 44, 16], [206, 44, 16]] as const;

const podporaJrc = (ile: number) => (): Liczby => {
  const b = belka(JRC, 25, 500, [[125, 358, 12, ile]]);
  return { M_kNm: nosnoscIzotermy(b.o, b.prety, 'gora', 24).MRd };
};
const przesloJrc = (stalNaZimno: boolean) => (): Liczby => {
  const b = belka(JRC, 25, 500, DOL_JRC, { stalNaZimno });
  return { T_naroze: b.T(0, 120), T_srodek: b.T(1, 120), M_kNm: nosnoscIzotermy(b.o, b.prety, 'dol', 24).MRd };
};
const podporaCerib = (prety: Parameters<typeof belka>[3]) => (): Liczby => {
  const b = belka(CERIB, 25, 500, prety);
  return { M_kNm: nosnoscIzotermy(b.o, b.prety, 'gora', 24).MRd };
};
const R = [30, 60, 90, 120] as const;
const lund = (b: number, h: number, boki: readonly number[], krotnosc: number) => (): Liczby => {
  const q = belka({ ksztalt: 'prostokat', b, h }, 29.6, 370, boki.map((x) => [x, 40, 25, krotnosc] as const));
  return Object.fromEntries(R.flatMap((t) => [
    [`M_R${t}`, nosnoscIzotermy(q.o, q.prety, 'dol', t / 5).MRd], [`M_odkszt_R${t}`, momentZOdksztalceniami(q.o, q.prety, 'dol', t / 5)],
  ]));
};
const E1 = [40, 90, 150, 210, 260];
const E2 = [40, 90, 140, 200, 260, 310, 360];
const waska = (b: number, t: number) => (): Liczby => {
  const q = belka({ ksztalt: 'prostokat', b, h: 1000 }, 40, 220, [[b / 2, 50, 25]]);
  return { M_kNm: nosnoscIzotermy(q.o, q.prety, 'dol', t / 5).MRd };
};
const wTablicy = (b: number, a: number): BelkaWTablicy =>
  ({ uklad: 'ciagla', strony: 'trzy', b, bw: b, h: 500, Ac: b * 500, dEff: null, fck: 25, wapienne: false, a, aMin: a, aBok: a, jednaWarstwa: true });

/** Nośność względem nośności przed pożarem, w każdej klatce. */
const wzgledem0 = (o: PrzekrojWOgniu, prety: PretWPrzekroju[], M0: number) =>
  Float64Array.from(o.pole.czasy, (_, k) => nosnoscZginania(o, prety, 'dol', k).MRd / M0);

const LICZ: Record<string, () => Liczby | Record<string, boolean>> = {
  'JRC12-przeslo': przesloJrc(false),
  'JRC12-podpora': podporaJrc(9),
  'JRC12-podpora-skrajna': podporaJrc(7),
  'JRC14-podpora': podporaJrc(9),
  'JRC14-podpora-skrajna': podporaJrc(7),
  'JRC14-przeslo': przesloJrc(true),
  'JRC12-scinanie': () => {
    const b = belka(JRC, 25, 500, []);
    // Źródło podaje temperaturę strzemienia, b_fi i z_fi, więc wstawiamy je wprost: d = z/0,9.
    const stal = 547;
    const ramie = { z: 0, T: new Float64Array(49).fill(stal), reszta: new Float64Array(49).fill(odczytaj(KS_STRZEMION, stal)) };
    const wzor = b.model.sekcje[0]!;
    const sekcja = {
      ...wzor, prety: [{ indeksGrupy: 0, nr: 0, y: 400 - 345 / 0.9, z: 0, srednica: 16, As: 603 }],
      strzemiona: { ...wzor.strzemiona!, srednica: 6, ramiona: 2, rozstaw: 175, Asw: 2 * poleKola(6), Asw1: poleKola(6) },
    };
    const n = nosnoscScinaniaWOgniu(b.o, sekcja, 'dol', 24, { b: 180, dol: 0, gora: 0 }, { y: 110, ramiona: [ramie, ramie] }, { cotTheta: 2.5, zakotwione: 1 });
    return { ks_P: ramie.reszta[0]!, VRds_kN: n.VRds, VRdmax_kN: n.VRdmax };
  },
  'JRC12-tablica': () => ({ klasa: odczytajTablice(wTablicy(250, 44)).klasa, a_wymagane_R120: odlegloscOsi('5.6', 120, 250)! }),
  'CER11-tablica': () => ({ R120_spelnione: odczytajTablice(wTablicy(300, 48)).klasa >= 120 }),
  'CER11-przeslo': () => {
    const b = belka(CERIB, 25, 500, [40, 56, 142, 158, 244, 260].map((x) => [x, 48, 16] as const));
    return { T1: b.T(0, 120), T2: b.T(1, 120), T3: b.T(2, 120), M_kNm: nosnoscIzotermy(b.o, b.prety, 'dol', 24).MRd };
  },
  'CER11-zachod': podporaCerib([[150, 380, 20, 4], [150, 362, 16, 2]]),
  'CER11-wschod': podporaCerib([[150, 380, 20, 4]]),
  'JRC14-eta': () => {
    const projekt = nowyProjekt();
    projekt.ciezarWlasny = false;
    projekt.parametry.kombinacja = '6.10';
    const q = (id: string, dzialanie: 'G' | 'B', q1: number) => ({ id, nazwa: id, dzialanie, rodzaj: 'liniowe', x1: 0, x2: 6, q1, q2: q1, mimosrod: 0 }) as const;
    projekt.obciazenia = [q('g', 'G', 7.5), q('q', 'B', 2)];
    const model = zbudujModel(projekt);
    const przypadki = przypadkiPodstawowe(model);
    if (!przypadki.ok) throw new Error(przypadki.blad.opis);
    const srodek = model.x.indexOf(3);
    return { eta_fi: obwiedniaPozaru(model, przypadki.wartosc).Mmax[srodek]! / obwiedniaSgn(model, przypadki.wartosc).Mmax[srodek]! };
  },
  'LUND-E1a': lund(300, 500, E1, 1),
  'LUND-E1b': lund(300, 500, E1, 2),
  'LUND-E2a': lund(400, 650, E2, 1),
  'LUND-E2b': lund(400, 650, E2, 2),
  'LUND-E2a-mechanika': () => {
    const q = belka({ ksztalt: 'prostokat', b: 400, h: 650 }, 29.6, 370, E2.map((x) => [x, 40, 25] as const));
    const zeZrodla: Record<number, number[]> = { 30: [205, 125, 121, 121], 60: [443, 287, 265, 260], 90: [590, 416, 375, 369], 120: [692, 515, 460, 449] };
    return Object.fromEntries(R.map((t) => {
      const o: PrzekrojWOgniu = {
        ...q.o,
        pret: ({ z }) => {
          const nr = Math.round(q.prety.findIndex((p) => Math.abs(Math.abs(p.z) - Math.abs(z)) < 1e-9));
          const T = new Float64Array(49).fill(zeZrodla[t]![nr]!);
          return { T, reszta: T.map((v) => odczytaj(q.o.krzyweStali.sy, v)) };
        },
      };
      return [`M_R${t}`, nosnoscIzotermy(o, q.prety, 'dol', t / 5).MRd];
    }));
  },
  'LUND-B1': () => {
    const q = belka({ ksztalt: 'teowy', bw: 300, h: 600, bf: 1200, hf: 200, polka: 'gora' }, 29.6, 370, [50, 100, 150, 200, 250].flatMap((x) => [[x, 50, 25], [x, 100, 25]] as const));
    return Object.fromEntries(R.map((t) => [`M_R${t}`, nosnoscIzotermy(q.o, q.prety, 'dol', t / 5).MRd]));
  },
  'LUND-D7': waska(160, 120),
  'LUND-D9': waska(200, 180),
  'PROBA-Dotreppe-Franssen': () => {
    const q = belka({ ksztalt: 'prostokat', b: 200, h: 600 }, 15, 300, [[51, 51, 22], [100, 51, 22], [149, 51, 22]]);
    const M0 = 168.3;
    const zapas = (wykorzystanie: number) => czasWyczerpania(wzgledem0(q.o, q.prety, M0).map((m) => m / wykorzystanie));
    return { czas_zniszczenia_min: zapas(0.263), czas_z_ciezarem_wlasnym_min: zapas(0.263 + (3 * 6.5 ** 2) / 8 / M0) };
  },
  'PROBA-ITB-belka': () => {
    const q = belka({ ksztalt: 'prostokat', b: 150, h: 450 }, 25, 500, [[31, 31, 12]]);
    const { T } = q.o.pret(q.prety[0]!);
    const k = T.findIndex((t) => t > 557);
    return { T_60min: q.T(0, 60), T_30min: q.T(0, 30), czas_L30_min: 5 * (k - 1 + (557 - T[k - 1]!) / (T[k]! - T[k - 1]!)) };
  },
};

describe('23 przykłady z publikacji', () => {
  it('każdy rekord ma swoje obliczenie', () => {
    expect(przyklady.map((p) => p.id).sort()).toEqual(Object.keys(LICZ).sort());
  });

  it.each(przyklady.filter((p) => p.status === 'zgodny').map((p) => [p.id, p] as const))('%s', (id, p) => {
    const wynik = LICZ[id]!();
    for (const [nazwa, zrodlo] of Object.entries(p.wynik_zrodla)) {
      const policzone = wynik[nazwa]!;
      if (typeof zrodlo === 'boolean') expect(policzone, nazwa).toBe(zrodlo);
      else expect.soft(Math.abs((Number(policzone) / zrodlo - 1) * 100), `${nazwa}: ${Number(policzone).toFixed(2)} wobec ${zrodlo}`).toBeLessThanOrEqual(p.tolerancja_proc);
    }
  });

  it.each(przyklady.filter((p) => p.status === 'porownanie').map((p) => [p.id, p] as const))('%s: próba w piecu, zgodność z niezależnym skryptem do 3%%', (id, p) => {
    const wynik = LICZ[id]!();
    for (const nazwa of Object.keys(wynik)) {
      expect.soft(Math.abs(Number(wynik[nazwa]) / p.obliczenie_wlasne[nazwa]! - 1), `${nazwa}: ${wynik[nazwa]} wobec ${p.obliczenie_wlasne[nazwa]}`).toBeLessThan(0.03);
    }
  });
});
