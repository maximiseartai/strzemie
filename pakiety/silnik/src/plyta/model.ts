/** Płyta zamieniona na belkę 1000 mm × grubość, z prętami rozłożonymi co podany rozstaw. */
import { nowyProjekt } from '../domyslne.ts';
import { zaokraglijX, zbudujModel, type Model } from '../model.ts';
import { poleKola, type PretWPrzekroju } from '../przekroj/prety.ts';
import type { Projekt } from '../schemat.ts';
import type { Plyta, PretyPlyty } from './schemat.ts';
import { metodaDozwolona } from './wyrownanie.ts';

/** Szerokość liczonego pasma, mm. */
export const PASMO = 1000;

/** Pole prętów na metr szerokości, mm²/m. */
export const poleNaMetr = ({ srednica, rozstaw }: Pick<PretyPlyty, 'srednica' | 'rozstaw'>): number => (poleKola(srednica) * PASMO) / rozstaw;

/**
 * Belka, którą jest pasmo płyty. Ma całkowitą liczbę prętów, zaokrągloną w dół, bo tak zapisuje się je w belce.
 * Dokładne pole i położenie ma dopiero `modelPlyty`.
 */
export function projektPlyty(plyta: Plyta): Projekt {
  const { rodzaj: _, grubosc, zbrojenie: { otulina, odchylkaOtuliny, prety }, belka, ...wspolne } = plyta;
  return {
    ...wspolne,
    // Sąsiednie pasma nie dają temu przechylić się na bok.
    belka: { ...belka, stezonaZBoku: true },
    przekroj: { ksztalt: 'prostokat', b: PASMO, h: grubosc },
    zbrojenie: {
      otulina,
      ...(odchylkaOtuliny !== undefined && { odchylkaOtuliny }),
      prety: prety.map(({ rozstaw, ...g }) => ({ ...g, warstwa: 1, liczba: Math.max(1, Math.floor(PASMO / rozstaw)) })),
      strzemiona: [],
      polki: null,
    },
  };
}

/**
 * Pręty każdej grupy w pasmie. W metrze mieści się na przykład 5,26 pręta co 190 mm. Sztuk jest całkowita liczba, każda w prawdziwym rozstawie,
 * a ułamek dostają po równo, więc pole na metr, średnica i odstęp są dokładne.
 * Grupy, które leżą po tej samej stronie na tym samym odcinku, mijają się: jedna trafia między pręty drugiej.
 */
function pretyWPasmie(prety: readonly PretyPlyty[], wBelce: readonly PretWPrzekroju[][]): PretWPrzekroju[][] {
  return prety.map((g, indeksGrupy) => {
    const obok = prety.filter((q) => q.polozenie === g.polozenie && q.odX < g.doX && g.odX < q.doX);
    const przesuniecie = ((obok.indexOf(g) - (obok.length - 1) / 2) * Math.min(...obok.map((q) => q.rozstaw))) / obok.length;
    const n = Math.max(1, Math.round(PASMO / g.rozstaw));
    const { y, nieMiesciSie } = wBelce[indeksGrupy]![0]!;
    return Array.from({ length: n }, (_, nr) => ({
      indeksGrupy, nr, y, z: (nr - (n - 1) / 2) * g.rozstaw + przesuniecie, srednica: g.srednica, As: poleNaMetr(g) / n, ...(nieMiesciSie && { nieMiesciSie }),
    }));
  });
}

/** Tyle odcinków ma najkrótsze przęsło. Szczyt momentu między stacjami jest wtedy większy od policzonego najwyżej o 0,2%. */
const ODCINKOW_W_PRZESLE = 30;

/**
 * Silnik dzieli całą belkę na 160 odcinków. Płyta idzie przez kilkanaście żeber, więc w jednym przęśle zostałoby ich kilka i największy
 * moment wypadłby między stacjami. Dokładamy stacje w środku odcinków, a miejsca charakterystyczne zostają.
 */
function zagesc(model: Model): Model {
  const osie = model.projekt.belka.podpory.map((p) => p.x).sort((a, b) => a - b);
  const przesla = osie.slice(1).map((x, i) => x - osie[i]!).filter((l) => l > 0);
  const krok = Math.min(...przesla, model.projekt.belka.dlugosc) / ODCINKOW_W_PRZESLE;
  const x: number[] = [];
  const sekcja: number[] = [];
  model.x.forEach((v, i) => {
    const poprzednia = i > 0 ? model.x[i - 1]! : v;
    const ile = Math.ceil((v - poprzednia) / krok - 1e-9);
    for (let k = 1; k < ile; k++) {
      x.push(zaokraglijX(poprzednia + ((v - poprzednia) * k) / ile));
      sekcja.push(model.sekcjaStacji[i]!);
    }
    x.push(v);
    sekcja.push(model.sekcjaStacji[i]!);
  });
  return { ...model, x: Float64Array.from(x), sekcjaStacji: Uint16Array.from(sekcja) };
}

export function modelPlyty(plyta: Plyta): Model {
  const model = modelSprezysty(plyta);
  return plyta.metoda === 'plastyczna' && metodaDozwolona(model) ? { ...model, wyrownaneMomenty: true } : model;
}

export function modelSprezysty(plyta: Plyta): Model {
  const model = zagesc(zbudujModel(projektPlyty(plyta), { osPodpor: 'srodek' }));
  const prety = pretyWPasmie(plyta.zbrojenie.prety, model.prety);
  return {
    ...model, plyta, prety,
    sekcje: model.sekcje.map((s) => ({ ...s, prety: [...new Set(s.prety.map((p) => p.indeksGrupy))].flatMap((i) => prety[i]!) })),
  };
}

/** Płyta 12 cm na trzech żebrach co 2,4 m: od tego zaczyna, kto dodaje płytę. */
export function nowaPlyta(): Plyta {
  const { materialy: { ciezar, kruszywo, beton, stalPodluzna, stalStrzemion }, srodowisko, parametry } = nowyProjekt();
  const L = 4.8;
  const podpory = nowyProjekt().belka.podpory;
  return {
    rodzaj: 'plyta', wersja: 1, nazwa: 'Płyta stropu', grubosc: 120,
    belka: {
      dlugosc: L,
      podpory: [0, 2.4, L].map((x, i) => ({ ...podpory[i === 0 ? 0 : 1]!, id: 'ABC'[i]!, x, zespolona: true })),
    },
    materialy: { beton, stalPodluzna, stalStrzemion, kruszywo, ciezar },
    srodowisko,
    zbrojenie: {
      otulina: 20,
      prety: [
        { id: 'dol-1', polozenie: 'dol', srednica: 8, rozstaw: 190, odX: 0, doX: L },
        { id: 'gora-1', polozenie: 'gora', srednica: 8, rozstaw: 190, odX: 0, doX: L },
      ],
      rozdzielcze: { srednica: 6, rozstaw: 250 },
    },
    ciezarWlasny: true,
    obciazenia: [
      { id: 'q-g', nazwa: 'Warstwy podłogi', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: L, q1: 1.5, q2: 1.5, mimosrod: 0 },
      { id: 'q-q', nazwa: 'Użytkowe', dzialanie: 'B', rodzaj: 'liniowe', x1: 0, x2: L, q1: 3, q2: 3, mimosrod: 0 },
    ],
    parametry,
  };
}
