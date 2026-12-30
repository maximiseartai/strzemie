/** Trzy tematy ułożone z naszych danych na wzór zadań opisanych w research/22b, 22c i 22d. Uruchomiony wprost zapisuje pliki w `tematy/`. */
import { writeFileSync } from 'node:fs';
import { nowyProjekt, RODZAJE_PODPOR, RODZAJE_PRZEGUBOW, type IdRodzajuPodpory, type Obciazenie, type Podpora, type Projekt } from '@strzemie/silnik';
import { daneZWyboru, gotoweBledy, pola, zapiszZadanie, type Parametr, type Pytanie, type Wybor, type Zadanie } from '../src/index.ts';

const podpora = (id: string, x: number, rodzaj: IdRodzajuPodpory): Podpora => ({ id, x, wiezy: RODZAJE_PODPOR[rodzaj].wiezy, blokujeSkrecanie: true, szerokosc: 250, osiadanie: 0 });
const rownomierne = (id: string, nazwa: string, dzialanie: 'G' | 'A', q: number, L: number): Obciazenie => ({ id, nazwa, dzialanie, rodzaj: 'liniowe', x1: 0, x2: L, q1: q, q2: q, mimosrod: 0 });

export function belka(nazwa: string, L: number, zmiany: Omit<Partial<Projekt>, 'belka'> & { podpory: Podpora[]; przeguby?: number[] }): Projekt {
  const { podpory, przeguby, ...reszta } = zmiany;
  const wzor = nowyProjekt();
  return {
    ...wzor, nazwa,
    belka: { dlugosc: L, podpory, ...(przeguby && { przeguby: przeguby.map((x, i) => ({ id: String(i + 1), x, zwalnia: RODZAJE_PRZEGUBOW.przegub.zwalnia })) }) },
    zbrojenie: {
      ...wzor.zbrojenie,
      prety: [{ id: 'd', polozenie: 'dol', warstwa: 1, liczba: 4, srednica: 20, odX: 0, doX: L }, { id: 'g', polozenie: 'gora', warstwa: 1, liczba: 4, srednica: 20, odX: 0, doX: L }],
      strzemiona: [{ id: 's', odX: 0, doX: L, srednica: 8, ramiona: 2, rozstaw: 150 }],
    },
    ...reszta,
  };
}

const pytania = (lista: Record<string, number>): Pytanie[] => Object.entries(lista).map(([wielkosc, tolerancja]) => ({ wielkosc, tolerancja, punkty: 1 }));

/** Zadanie takie, jakie powstaje z klikania: symbol po nazwie pola i zakres po symbolu. */
export function zKlikania(tytul: string, wzor: Projekt, wybor: Wybor, zakresy: Record<string, Parametr>, reszta: Pick<Zadanie, 'pytania' | 'ziarno'> & Partial<Zadanie>): Zadanie {
  const dane = daneZWyboru(wzor, wybor);
  return {
    format: 'strzemie-zadanie', wersja: 1, tytul, element: 'belka', wzor, parametry: zakresy, dane, dopuszczalne: {},
    typoweBledy: gotoweBledy(wzor, dane), zapis: { poprzeczna: 'V', cyfry: 4 }, ...reszta,
  };
}

const gerbera = (): Zadanie => zKlikania(
  'Belka przegubowa: reakcje i siły',
  belka('Belka przegubowa', 10.5, {
    podpory: [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', 6, 'przegubowaPrzesuwna'), podpora('C', 10.5, 'przegubowaPrzesuwna')], przeguby: [7.5], ciezarWlasny: false,
    przekroj: { ksztalt: 'prostokat', b: 300, h: 600 },
    obciazenia: [rownomierne('q', 'Obciążenie ciągłe', 'G', 12, 10.5), { id: 'P', nazwa: 'Siła', dzialanie: 'G', rodzaj: 'sila', x: 2, P: 40, mimosrod: 0 }],
  }),
  { 'przeslo:0': 'L1', 'przeslo:1': 'L2', 'miejsce:belka.przeguby.0.x': 'a', 'miejsce:obciazenia.1.x': 'c', 'obciazenia.0.q1': 'q', 'obciazenia.1.P': 'P' },
  {
    L1: { nazwa: 'Rozpiętość AB', jednostka: 'm', od: 5, do: 7, co: 0.5 }, L2: { nazwa: 'Rozpiętość BC', jednostka: 'm', od: 4, do: 5.5, co: 0.5 },
    a: { nazwa: 'Przegub od podpory B', jednostka: 'm', od: 1, do: 1.6, co: 0.2 }, c: { nazwa: 'Siła od podpory A', jednostka: 'm', od: 1.5, do: 2, co: 0.25 },
    q: { nazwa: 'Obciążenie ciągłe', jednostka: 'kN/m', od: 8, do: 16, co: 2 }, P: { nazwa: 'Siła', jednostka: 'kN', od: 30, do: 60, co: 10 },
  },
  { ziarno: 1201, pytania: pytania({ R_A: 0.02, R_B: 0.02, R_C: 0.02, M_max: 0.02, M_min: 0.02, V_max: 0.02 }) },
);

const teowa = (): Zadanie => zKlikania(
  'Belka teowa: zginanie, ścinanie, rysa i ugięcie',
  belka('Belka teowa', 6, {
    podpory: [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', 6, 'przegubowaPrzesuwna')],
    przekroj: { ksztalt: 'teowy', bw: 250, h: 500, bf: 900, hf: 100, polka: 'gora' },
    obciazenia: [rownomierne('g', 'Stałe', 'G', 14, 6), rownomierne('q', 'Użytkowe', 'A', 10, 6), { id: 'P', nazwa: 'Ściana', dzialanie: 'G', rodzaj: 'sila', x: 2, P: 25, mimosrod: 0 }],
  }),
  { 'przeslo:0': 'L', 'obciazenia.0.q1': 'g', 'obciazenia.1.q1': 'q', 'przekroj.h': 'h', 'materialy.beton': 'beton' },
  {
    L: { nazwa: 'Rozpiętość AB', jednostka: 'm', od: 5, do: 7, co: 0.25 }, g: { nazwa: 'Stałe', jednostka: 'kN/m', od: 10, do: 18, co: 2 }, q: { nazwa: 'Użytkowe', jednostka: 'kN/m', od: 6, do: 14, co: 2 },
    h: { nazwa: 'Wysokość', jednostka: 'mm', od: 450, do: 600, co: 50 }, beton: { nazwa: 'Beton', z: ['C25/30', 'C30/37', 'C35/45'] },
  },
  { ziarno: 1202, pytania: pytania({ M_Ed: 0.02, V_Ed: 0.02, d: 0.01, mi: 0.03, ksi: 0.03, dzeta: 0.01, A_s1: 0.03, w_k: 0.05, u: 0.05 }) },
);

/** Ten napisany jest ręcznie: jedna rozpiętość na oba przęsła i wzory z mnożeniem. */
function zebro(): Zadanie {
  const wzor = belka('Żebro stropu', 12, {
    podpory: [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', 6, 'przegubowaPrzesuwna'), podpora('C', 12, 'przegubowaPrzesuwna')], przekroj: { ksztalt: 'prostokat', b: 250, h: 500 },
    obciazenia: [rownomierne('g', 'Ciężar stropu', 'G', 12, 12), rownomierne('p', 'Użytkowe', 'A', 14, 12)],
  });
  const dane = {
    'belka.dlugosc': '=2*L', 'belka.podpory.1.x': '=L', 'belka.podpory.2.x': '=2*L', 'zbrojenie.prety.0.doX': '=2*L', 'zbrojenie.prety.1.doX': '=2*L', 'zbrojenie.strzemiona.0.doX': '=2*L',
    'obciazenia.0.x2': '=2*L', 'obciazenia.0.q1': '=g*s', 'obciazenia.0.q2': '=g*s', 'obciazenia.1.x2': '=2*L', 'obciazenia.1.q1': '=p*s', 'obciazenia.1.q2': '=p*s', 'przekroj.h': '=h', 'materialy.beton': '=beton',
  };
  return {
    format: 'strzemie-zadanie', wersja: 1, tytul: 'Żebro dwuprzęsłowe stropu płytowo-żebrowego', element: 'belka', wzor, dane,
    parametry: {
      L: { nazwa: 'Rozpiętość żebra', jednostka: 'm', od: 5, do: 7, co: 0.25 }, s: { nazwa: 'Rozstaw żeber', jednostka: 'm', z: [1.8, 2, 2.2, 2.4] },
      g: { nazwa: 'Ciężar stropu', jednostka: 'kN/m²', od: 4, do: 6, co: 0.5 }, p: { nazwa: 'Obciążenie użytkowe', jednostka: 'kN/m²', od: 3, do: 7.5, co: 1.5 },
      h: { nazwa: 'Wysokość', jednostka: 'mm', z: [450, 500, 550] }, beton: { nazwa: 'Beton', z: ['C25/30', 'C30/37'] },
    },
    dopuszczalne: { ksi: [0.05, 0.4], ksi_podpora: [0.08, 0.45] },
    pytania: pytania({ M_Ed: 0.02, M_Ed_podpora: 0.02, V_Ed: 0.02, ksi: 0.03, A_s1: 0.03, ksi_podpora: 0.03, A_s1_podpora: 0.03 }),
    typoweBledy: gotoweBledy(wzor, dane), zapis: { poprzeczna: 'T', cyfry: 4 }, ziarno: 1203,
  };
}

export const TEMATY = { gerbera, teowa, zebro } as const;

if (import.meta.main) {
  for (const [nazwa, zrob] of Object.entries(TEMATY)) writeFileSync(`${import.meta.dirname}/tematy/${nazwa}.zadanie.json`, `${zapiszZadanie(zrob())}\n`);
  console.log(pola(zebro().wzor).map((p) => `${p.id} ${p.symbol}`).join('\n'));
}
