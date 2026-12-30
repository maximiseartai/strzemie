/**
 * Kombinacje obciążeń wg PN-EN 1990.
 *
 * Każda reguła (6.10, 6.10a, 6.14b...) to zestaw mnożników. Jedna funkcja `najgorsza` składa z nich największy skutek
 * w jednym miejscu, więc obwiednia i konkretna kombinacja pokazywana użytkownikowi nie mogą się rozjechać.
 * Skutkiem może być siła w przekroju, reakcja albo ugięcie: każde z nich ma własny najgorszy układ.
 */
import { TABELA_ODDZIALYWAN, type GrupaZmienna, type Psi } from '../dane/oddzialywania.ts';
import type { Model } from '../model.ts';
import { sinCos } from '../przekroj/kierunek.ts';
import type { Parametry } from '../schemat.ts';
import type { IdStanu, Obwiednia, Tablica, ZakresReakcji } from '../wyniki.ts';
import { ID_OSIADANIA, type Przypadek, type StanSprezysty } from './belka.ts';

/** Stan, w którym program szuka najgorszego układu. `teraz` to jeden układ, więc nie ma czego szukać. */
export type StanKombinacji = Exclude<IdStanu, 'teraz'>;

/** Obwiednia nośności: najbardziej niekorzystny skutek osobno w każdej stacji i dla każdej siły. */
export function obwiedniaSgn(model: Model, przypadki: readonly Przypadek[]): Obwiednia {
  const zestaw = zbudujZestaw(model, przypadki);
  const reguly = regulyStanu(model.projekt.parametry, zestaw, 'sgn');
  const [M, V, T] = (['M', 'V', 'T'] as const).map((sila) => zakres(zestaw, reguly, przypadki.map((p) => p.sily[sila])));
  const { bok, N } = przypadki[0]!.sily;
  const wBok = bok && (['M', 'V'] as const).map((sila) => zakres(zestaw, reguly, przypadki.map((p) => p.sily.bok![sila])));
  return {
    Mmin: M!.min, Mmax: M!.max, Vmin: V!.min, Vmax: V!.max, Tmin: T!.min, Tmax: T!.max,
    N: N ? zakres(zestaw, reguly, przypadki.map((p) => p.sily.N!)) : null,
    bok: wBok ? { Mmin: wBok[0]!.min, Mmax: wBok[0]!.max, Vmin: wBok[1]!.min, Vmax: wBok[1]!.max } : null,
  };
}

export interface Zakres {
  min: Tablica;
  max: Tablica;
}

/** Najmniejszy i największy moment w każdej stacji po wszystkich układach danego stanu. */
export function obwiedniaMomentow(model: Model, przypadki: readonly Przypadek[], stan: StanKombinacji): Zakres {
  const zestaw = zbudujZestaw(model, przypadki);
  return zakres(zestaw, regulyStanu(model.projekt.parametry, zestaw, stan), przypadki.map((p) => p.sily.M));
}

/** Szukanie najgorszych układów jednego stanu, gdy skutków jest wiele, np. moment w każdym z kilkunastu kierunków. */
export interface Wyszukiwarka {
  /** Najmniejszy i największy skutek w każdej stacji. @param skutki po jednej tablicy na przypadek */
  zakres(skutki: readonly Tablica[]): Zakres;
  /**
   * Układ, w którym skutek w jednym miejscu jest największy. Mnożniki przypadków zapisuje do `mnozniki`.
   * @param skutki po jednej liczbie na przypadek
   */
  uklad(skutki: Float64Array, mnozniki: Float64Array): void;
}

export function wyszukiwarka(model: Model, przypadki: readonly Przypadek[], stan: StanKombinacji): Wyszukiwarka {
  const zestaw = zbudujZestaw(model, przypadki);
  const reguly = regulyStanu(model.projekt.parametry, zestaw, stan);
  const policzone = reguly.map((r) => wLiczbach(zestaw, r));
  const { jednostki } = zestaw;
  const wMiejscu = new Float64Array(jednostki.length);
  const mnoznikiJednostek = new Float64Array(jednostki.length);
  const wybrany = new Int16Array(jednostki.length);
  return {
    zakres: (skutki) => zakresWLiczbach(zestaw, policzone, skutki),
    uklad(skutki, mnozniki) {
      for (let k = 0; k < jednostki.length; k++) {
        const { warianty, czesciami } = jednostki[k]!;
        let najwiekszy = -Infinity;
        for (let nr = 0; nr < warianty.length; nr++) {
          let s = 0;
          for (const p of warianty[nr]!) if (!czesciami || skutki[p]! >= 0) s += skutki[p]!;
          if (s > najwiekszy) [najwiekszy, wybrany[k]] = [s, nr];
        }
        wMiejscu[k] = najwiekszy;
      }
      let regula = 0;
      let naj = -Infinity;
      for (let r = 0; r < policzone.length; r++) {
        const s = najgorszaWLiczbach(policzone[r]!, wMiejscu);
        if (s > naj) [naj, regula] = [s, r];
      }
      mnoznikiJednostek.fill(0);
      najgorsza(zestaw, reguly[regula]!, wMiejscu, mnoznikiJednostek);
      mnozniki.fill(0);
      for (let k = 0; k < jednostki.length; k++) {
        const { warianty, czesciami } = jednostki[k]!;
        for (const p of warianty[wybrany[k]!]!) if (!czesciami || skutki[p]! >= 0) mnozniki[p] = mnoznikiJednostek[k]!;
      }
    },
  };
}

/** Obwiednie reakcji z tych samych reguł co obwiednie sił. */
export function obwiedniaReakcji(model: Model, przypadki: readonly Przypadek[], stan: StanKombinacji): ZakresReakcji[] {
  const zestaw = zbudujZestaw(model, przypadki);
  return zakresReakcji(zestaw, regulyStanu(model.projekt.parametry, zestaw, stan), przypadki);
}

/** Równowaga położenia (EQU): 1,1 dla ciężaru, który unosi, 0,9 dla tego, który dociska. EN 1990, tablica A1.2(A). */
export const GAMMA_EQU = { niekorzystne: 1.1, korzystne: 0.9 } as const;

/** @param przypadki z `przypadkiRownowagi`, bo w EQU ten sam ciężar w jednym przęśle unosi podporę, a w innym ją dociska */
export function obwiedniaRownowagi(model: Model, przypadki: readonly Przypadek[]): ZakresReakcji[] {
  return zakresReakcji(zbudujZestaw(model, przypadki), [regulaRownowagi(model.projekt.parametry)], przypadki);
}

function zakresReakcji(zestaw: Zestaw, reguly: readonly Regula[], przypadki: readonly Przypadek[]): ZakresReakcji[] {
  const pola = ['R', 'M', 'T'] as const;
  const { min, max } = zakres(zestaw, reguly, przypadki.map((p) => Float64Array.from(p.reakcje.flatMap((r) => pola.map((q) => r[q])))));
  return przypadki[0]!.reakcje.map(({ idPodpory, x }, i) => ({
    idPodpory, x,
    Rmin: min[3 * i]!, Rmax: max[3 * i]!, Mmin: min[3 * i + 1]!, Mmax: max[3 * i + 1]!, Tmin: min[3 * i + 2]!, Tmax: max[3 * i + 2]!,
    ...pozaPionem(i),
  }));

  function pozaPionem(podpora: number): Pick<ZakresReakcji, 'bok' | 'wzdluz'> {
    const wzor = przypadki[0]!.reakcje[podpora]!;
    const jednej = (skutek: (p: Przypadek) => number[]) => zakres(zestaw, reguly, przypadki.map((p) => Float64Array.from(skutek(p))));
    const b = wzor.bok ? jednej((p) => [p.reakcje[podpora]!.bok!.R, p.reakcje[podpora]!.bok!.M]) : null;
    const w = typeof wzor.wzdluz === 'number' ? jednej((p) => [p.reakcje[podpora]!.wzdluz!]) : null;
    return {
      bok: b && { Rmin: b.min[0]!, Rmax: b.max[0]!, Mmin: b.min[1]!, Mmax: b.max[1]! },
      wzdluz: w && { min: w.min[0]!, max: w.max[0]! },
    };
  }
}

/** Siła, która odrywa belkę od podpory, i ta, która ją dociska, w najgorszym układzie, kN, obie nieujemne. */
export interface Odrywanie {
  unosi: number;
  dociska: number;
  /** Mnożnik każdego przypadku w tym układzie. */
  mnozniki: Float64Array;
}

/**
 * Najgorszy układ dla docisku podpory o numerze `podpora`: największa różnica między siłą unoszącą a dociskającą.
 * @param rownowaga prawda = EQU na przypadkach z `przypadkiRownowagi`, fałsz = kombinacje nośności
 */
export function odrywanie(model: Model, przypadki: readonly Przypadek[], podpora: number, rownowaga: boolean): Odrywanie {
  const zestaw = zbudujZestaw(model, przypadki);
  const { parametry } = model.projekt;
  const reguly = rownowaga ? [regulaRownowagi(parametry)] : regulyStanu(parametry, zestaw, 'sgn');
  const { mnozniki } = najgorszyUklad(zestaw, reguly, przypadki.map((p) => -p.reakcje[podpora]!.R));
  let unosi = 0;
  let dociska = 0;
  przypadki.forEach((p, k) => {
    const R = mnozniki[k]! * p.reakcje[podpora]!.R;
    if (R < 0) unosi -= R;
    else dociska += R;
  });
  return { unosi, dociska, mnozniki };
}

/**
 * Układ, w którym podany skutek jest największy, jako mnożnik każdego przypadku. Skutek, którego obciążenie nie zmienia, zostawia je w kombinacji.
 * @param skutki skutek każdego przypadku ze współczynnikiem 1, dodatni = niekorzystny
 */
export function najgorszyUkladStanu(
  model: Model, przypadki: readonly Przypadek[], stan: StanKombinacji, skutki: ArrayLike<number>,
): { skutek: number; mnozniki: Float64Array } {
  const zestaw = zbudujZestaw(model, przypadki);
  return najgorszyUklad(zestaw, regulyStanu(model.projekt.parametry, zestaw, stan), skutki);
}

/**
 * Mnożnik każdego przypadku w jednym, konkretnym stanie, który można obejrzeć na belce.
 * `teraz` to obciążenia tak, jak je położono. Pozostałe stany to ta kombinacja, która daje największy bezwzględny moment
 * na belce. Obciążenie bez wpływu na ten moment (np. skręcające) zostaje w kombinacji.
 * Sprawdzenia korzystają z obwiedni, bo jeden układ nie jest najgorszy dla każdego przęsła i każdej podpory.
 */
export function wspolczynnikiStanu(model: Model, przypadki: readonly Przypadek[], stan: IdStanu): Float64Array {
  if (stan === 'teraz') return Float64Array.from(przypadki, (p) => (p.polozenie === null && p.zwrot !== -1 ? 1 : 0));

  const zestaw = zbudujZestaw(model, przypadki);
  const reguly = regulyStanu(model.projekt.parametry, zestaw, stan);
  if (przypadki[0]!.sily.bok) return ukladWypadkowego(zestaw, reguly, przypadki);
  const { min, max } = zakres(zestaw, reguly, przypadki.map((p) => p.sily.M));
  let miarodajna = { M: -Infinity, i: 0, znak: 1 };
  for (let i = 0; i < model.x.length; i++) {
    for (const [znak, M] of [[1, max[i]!], [-1, -min[i]!]] as const) {
      // Próg trzyma ten sam przekrój, gdy dwa symetryczne różnią się tylko zaokrągleniem.
      if (M - miarodajna.M > 1e-9 * Math.abs(M)) miarodajna = { M, i, znak };
    }
  }
  const { i, znak } = miarodajna;
  return najgorszyUklad(zestaw, reguly, przypadki.map((p) => znak * p.sily.M[i]!)).mnozniki;
}

/** Kierunki, w których szukamy największego momentu wypadkowego, stopnie od zginania w pionie. Drugą połowę koła dają minima. */
const KIERUNKI_WYPADKOWEGO = [0, 45, 90, 135];

/** Układ z największym momentem wypadkowym, gdy belka zgina się też w bok. */
function ukladWypadkowego(zestaw: Zestaw, reguly: readonly Regula[], przypadki: readonly Przypadek[]): Float64Array {
  let naj = { M: -Infinity, i: 0, cos: 1, sin: 0 };
  for (const kat of KIERUNKI_WYPADKOWEGO) {
    const [sin, cos] = sinCos(kat);
    const { min, max } = zakres(zestaw, reguly, przypadki.map((p) => p.sily.M.map((M, i) => cos * M + sin * p.sily.bok!.M[i]!)));
    for (let i = 0; i < max.length; i++) {
      for (const [znak, M] of [[1, max[i]!], [-1, -min[i]!]] as const) {
        if (M - naj.M > 1e-9 * Math.abs(M)) naj = { M, i, cos: znak * cos, sin: znak * sin };
      }
    }
  }
  const { i, cos, sin } = naj;
  return najgorszyUklad(zestaw, reguly, przypadki.map((p) => cos * p.sily.M[i]! + sin * p.sily.bok!.M[i]!)).mnozniki;
}

export function zlozStan(przypadki: readonly Przypadek[], wspolczynniki: ArrayLike<number>): StanSprezysty {
  const n = przypadki[0]?.ugiecie.length ?? 0;
  const wzor = przypadki[0]?.sily;
  const stan: StanSprezysty = {
    sily: {
      M: new Float64Array(n), V: new Float64Array(n), T: new Float64Array(n),
      N: wzor?.N ? new Float64Array(n) : null, bok: wzor?.bok ? { M: new Float64Array(n), V: new Float64Array(n) } : null,
    },
    ugiecie: new Float64Array(n),
    ugiecieBok: przypadki[0]?.ugiecieBok ? new Float64Array(n) : null,
    reakcje: (przypadki[0]?.reakcje ?? []).map((r) => ({
      ...r, R: 0, M: 0, T: 0, bok: r.bok ? { R: 0, M: 0 } : null, wzdluz: typeof r.wzdluz === 'number' ? 0 : null,
    })),
  };
  const { N, bok } = stan.sily;
  przypadki.forEach((p, k) => {
    const c = wspolczynniki[k]!;
    if (c === 0) return;
    for (const [suma, skladnik] of [
      [stan.sily.M, p.sily.M], [stan.sily.V, p.sily.V], [stan.sily.T, p.sily.T], [stan.ugiecie, p.ugiecie],
    ] as const) {
      for (let i = 0; i < n; i++) suma[i]! += c * skladnik[i]!;
    }
    if (N) for (let i = 0; i < n; i++) N[i]! += c * p.sily.N![i]!;
    if (bok) {
      for (let i = 0; i < n; i++) {
        bok.M[i]! += c * p.sily.bok!.M[i]!;
        bok.V[i]! += c * p.sily.bok!.V[i]!;
        stan.ugiecieBok![i]! += c * p.ugiecieBok![i]!;
      }
    }
    stan.reakcje.forEach((r, i) => {
      const { R, M, T, bok: b, wzdluz } = p.reakcje[i]!;
      r.R += c * R;
      r.M += c * M;
      r.T += c * T;
      if (r.bok && b) r.bok = { R: r.bok.R + c * b.R, M: r.bok.M + c * b.M };
      if (typeof wzdluz === 'number') r.wzdluz = r.wzdluz! + c * wzdluz;
    });
  });
  return stan;
}

// --- Reguły ---

interface Regula {
  staleNiekorzystne: number;
  staleKorzystne: number;
  /** Osiadania, które odciąża, nie wolno być pewnym, więc w nośności je pomijamy. */
  osiadanieKorzystne: number;
  wiodace: (psi: Psi) => number;
  towarzyszace: (psi: Psi) => number;
  /** Czy działa (jedno naraz) obciążenie wyjątkowe. */
  wyjatkowe: boolean;
}

function regulySgn(p: Parametry, zestaw: Zestaw): Regula[] {
  const podstawowa = { staleNiekorzystne: p.gammaGsup, staleKorzystne: p.gammaGinf, osiadanieKorzystne: 0, wyjatkowe: false };
  const towarzyszace = ({ psi0 }: Psi) => p.gammaQ * psi0;
  const reguly: Regula[] = p.kombinacja === '6.10'
    ? [{ ...podstawowa, wiodace: () => p.gammaQ, towarzyszace }]
    : [
        { ...podstawowa, wiodace: towarzyszace, towarzyszace },
        { ...podstawowa, staleNiekorzystne: p.ksi * p.gammaGsup, wiodace: () => p.gammaQ, towarzyszace },
      ];
  // 6.11b. Nośności liczymy ze zwykłymi współczynnikami materiałowymi, co jest po bezpiecznej stronie.
  if (zestaw.jednostki.some((j) => j.rola === 'wyjatkowe')) {
    reguly.push({
      staleNiekorzystne: 1, staleKorzystne: 1, osiadanieKorzystne: 0,
      wiodace: ({ psi1 }) => psi1, towarzyszace: ({ psi2 }) => psi2, wyjatkowe: true,
    });
  }
  return reguly;
}

function regulyStanu(p: Parametry, zestaw: Zestaw, stan: StanKombinacji): Regula[] {
  return stan === 'sgn' ? regulySgn(p, zestaw) : [REGULY_SGU[stan]];
}

/** 6.10 z zestawem A. Osiadanie, które dociska podporę, pomijamy tak jak w nośności. */
const regulaRownowagi = ({ gammaQ }: Parametry): Regula => ({
  staleNiekorzystne: GAMMA_EQU.niekorzystne, staleKorzystne: GAMMA_EQU.korzystne, osiadanieKorzystne: 0,
  wiodace: () => gammaQ, towarzyszace: ({ psi0 }) => gammaQ * psi0, wyjatkowe: false,
});

const SGU = { staleNiekorzystne: 1, staleKorzystne: 1, osiadanieKorzystne: 1, wyjatkowe: false };

const REGULY_SGU: Record<Exclude<StanKombinacji, 'sgn'>, Regula> = {
  /** 6.14b */
  charakterystyczna: { ...SGU, wiodace: () => 1, towarzyszace: ({ psi0 }) => psi0 },
  /** 6.16b */
  quasiStala: { ...SGU, wiodace: ({ psi2 }) => psi2, towarzyszace: ({ psi2 }) => psi2 },
};

// --- Zestaw ---

/**
 * Część obciążenia, o której kombinacja decyduje osobno. Działa jeden z wariantów, a wariant to przypadki działające razem.
 * `czesciami` znaczy, że z wybranego wariantu działają tylko te przypadki, które szkodzą: wiatr wieje w jedną stronę naraz, ale nie na każde przęsło.
 */
type Jednostka = { warianty: number[][]; czesciami?: true } & (
  | { rola: 'stale'; osiadanie: boolean }
  | { rola: 'zmienne'; grupa: GrupaZmienna; psi: Psi }
  | { rola: 'wyjatkowe' }
);

interface Zestaw {
  jednostki: Jednostka[];
  /** Grupy zmienne obecne w projekcie, kandydatki na wiodącą. */
  grupy: GrupaZmienna[];
}

function zbudujZestaw(model: Model, przypadki: readonly Przypadek[]): Zestaw {
  const obciazenia = new Map<string, number[]>();
  przypadki.forEach((p, k) => {
    const lista = obciazenia.get(p.idObciazenia);
    if (lista) lista.push(k);
    else obciazenia.set(p.idObciazenia, [k]);
  });
  const jednostki = [...obciazenia].flatMap(([id, numery]): Jednostka[] => {
    const oddzialywanie = TABELA_ODDZIALYWAN[przypadki[numery[0]!]!.dzialanie];
    const przejazd = numery.some((k) => przypadki[k]!.polozenie !== null);
    const wDwieStrony = !przejazd && numery.some((k) => przypadki[k]!.zwrot === -1);
    const zwrot = (z: 1 | -1) => numery.filter((k) => przypadki[k]!.zwrot === z);
    const warianty = przejazd ? numery.map((k) => [k]) : wDwieStrony ? [zwrot(1), zwrot(-1)] : [numery];
    switch (oddzialywanie.grupa) {
      case 'stale':
        return [{ rola: 'stale', osiadanie: id === ID_OSIADANIA, warianty }];
      case 'wyjatkowe':
        return [{ rola: 'wyjatkowe', warianty }];
      case 'uzytkowe':
      case 'suwnica':
      case 'snieg':
      case 'wiatr':
      case 'temperatura': {
        const { grupa, psi } = oddzialywanie;
        // Przy szachownicy każde przęsło jest osobną jednostką, inaczej obciążenie działa w całości albo wcale.
        const { szachownica } = model.projekt.parametry;
        if (wDwieStrony) return [{ rola: 'zmienne', grupa, psi, warianty, ...(szachownica && { czesciami: true }) }];
        const osobno = szachownica && !przejazd;
        return (osobno ? numery.map((k) => [[k]]) : [warianty]).map((w) => ({ rola: 'zmienne', grupa, psi, warianty: w }));
      }
      default:
        return oddzialywanie satisfies never;
    }
  });
  return { jednostki, grupy: [...new Set(jednostki.flatMap((j) => (j.rola === 'zmienne' ? [j.grupa] : [])))] };
}

/** Reguła rozpisana na jednostki zestawu, żeby w każdej stacji zostało samo dodawanie. Daje te same liczby co `najgorsza`. */
interface RegulaWLiczbach {
  /** Mnożnik skutku niekorzystnego i korzystnego. */
  niekorzystny: Float64Array;
  korzystny: Float64Array;
  /** O ile większy jest mnożnik, gdy grupa jednostki jest wiodąca. */
  wiodacy: Float64Array;
  /** Numer grupy w `Zestaw.grupy`, -1 = nie jest zmienna, -2 = wyjątkowa. */
  grupa: Int8Array;
  wyjatkowe: boolean;
  zyski: Float64Array;
}

const wLiczbach = ({ jednostki, grupy }: Zestaw, r: Regula): RegulaWLiczbach => {
  const w: RegulaWLiczbach = {
    niekorzystny: new Float64Array(jednostki.length), korzystny: new Float64Array(jednostki.length), wiodacy: new Float64Array(jednostki.length),
    grupa: new Int8Array(jednostki.length).fill(-1), wyjatkowe: r.wyjatkowe, zyski: new Float64Array(grupy.length),
  };
  jednostki.forEach((j, k) => {
    if (j.rola === 'stale') [w.niekorzystny[k], w.korzystny[k]] = [r.staleNiekorzystne, j.osiadanie ? r.osiadanieKorzystne : r.staleKorzystne];
    else if (j.rola === 'wyjatkowe') w.grupa[k] = -2;
    else {
      const c = r.towarzyszace(j.psi);
      [w.niekorzystny[k], w.wiodacy[k], w.grupa[k]] = [c, r.wiodace(j.psi) - c, grupy.indexOf(j.grupa)];
    }
  });
  return w;
};

function najgorszaWLiczbach({ niekorzystny, korzystny, wiodacy, grupa, wyjatkowe, zyski }: RegulaWLiczbach, skutki: Float64Array): number {
  let skala = 0;
  for (let k = 0; k < skutki.length; k++) skala = Math.max(skala, Math.abs(skutki[k]!));
  const prog = -1e-9 * skala;
  zyski.fill(0);
  let suma = 0;
  let najWyjatkowe = -Infinity;
  for (let k = 0; k < skutki.length; k++) {
    const s = skutki[k]!;
    const g = grupa[k]!;
    if (g === -2) {
      if (wyjatkowe && s >= prog && s > najWyjatkowe) najWyjatkowe = s;
    } else if (s >= prog) {
      suma += niekorzystny[k]! * s;
      if (g >= 0) zyski[g]! += wiodacy[k]! * s;
    } else if (g < 0) suma += korzystny[k]! * s;
  }
  if (zyski.length > 0) {
    let naj = zyski[0]!;
    for (let g = 1; g < zyski.length; g++) if (zyski[g]! > naj) naj = zyski[g]!;
    suma += naj;
  }
  return najWyjatkowe > -Infinity ? suma + najWyjatkowe : suma;
}

/** Najmniejszy i największy skutek w każdym miejscu, każdy z własnego układu. @param skutki po jednej tablicy na przypadek */
const zakres = (zestaw: Zestaw, reguly: readonly Regula[], skutki: readonly Tablica[]): Zakres =>
  zakresWLiczbach(zestaw, reguly.map((r) => wLiczbach(zestaw, r)), skutki);

function zakresWLiczbach({ jednostki }: Zestaw, reguly: readonly RegulaWLiczbach[], skutki: readonly Tablica[]): Zakres {
  const zakresy = jednostki.map((j) => zakresJednostki(skutki, j));
  const n = skutki[0]!.length;
  const min = new Float64Array(n);
  const max = new Float64Array(n);
  const wMiejscu = new Float64Array(jednostki.length);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < zakresy.length; j++) wMiejscu[j] = zakresy[j]!.max[i]!;
    let naj = -Infinity;
    for (const r of reguly) naj = Math.max(naj, najgorszaWLiczbach(r, wMiejscu));
    max[i] = naj;
    for (let j = 0; j < zakresy.length; j++) wMiejscu[j] = -zakresy[j]!.min[i]!;
    naj = -Infinity;
    for (const r of reguly) naj = Math.max(naj, najgorszaWLiczbach(r, wMiejscu));
    min[i] = -naj;
  }
  return { min, max };
}

/** Układ, który daje największy skutek w jednym miejscu, rozpisany na przypadki. */
function najgorszyUklad(zestaw: Zestaw, reguly: readonly Regula[], skutki: ArrayLike<number>): { skutek: number; mnozniki: Float64Array } {
  const dzialajace = zestaw.jednostki.map((j) => j.warianty.reduce((a, b) => (sumaWariantu(j, b, skutki) > sumaWariantu(j, a, skutki) ? b : a)));
  const wMiejscu = Float64Array.from(dzialajace, (w, k) => sumaWariantu(zestaw.jednostki[k]!, w, skutki));
  const regula = reguly.reduce((a, b) => (najgorsza(zestaw, b, wMiejscu) > najgorsza(zestaw, a, wMiejscu) ? b : a));
  const mnoznikiJednostek = new Float64Array(zestaw.jednostki.length);
  const skutek = najgorsza(zestaw, regula, wMiejscu, mnoznikiJednostek);
  const mnozniki = new Float64Array(skutki.length);
  dzialajace.forEach((wariant, j) => { for (const k of wariant) if (dziala(zestaw.jednostki[j]!, skutki[k]!)) mnozniki[k] = mnoznikiJednostek[j]!; });
  return { skutek, mnozniki };
}

/** Czy przypadek z wybranego wariantu bierze udział w układzie. */
const dziala = (j: Jednostka, skutek: number): boolean => !j.czesciami || skutek >= 0;

const sumaWariantu = (j: Jednostka, wariant: readonly number[], skutki: ArrayLike<number>): number =>
  wariant.reduce((s, k) => (dziala(j, skutki[k]!) ? s + skutki[k]! : s), 0);

/** Największy i najmniejszy skutek jednostki w każdym miejscu, po wszystkich wariantach. */
function zakresJednostki(skutki: readonly Tablica[], { warianty, czesciami }: Jednostka): Zakres {
  if (czesciami) {
    const czesc = (znak: 1 | -1) => warianty.map((w) => sumaPrzypadkow(w.map((k) => skutki[k]!.map((v) => (v * znak > 0 ? v : 0)))));
    const skrajne = (tablice: Tablica[], f: (a: number, b: number) => number) => tablice.reduce((a, b) => a.map((v, i) => f(v, b[i]!)));
    return { min: skrajne(czesc(-1), Math.min), max: skrajne(czesc(1), Math.max) };
  }
  const sumy = warianty.map((w) => sumaPrzypadkow(w.map((k) => skutki[k]!)));
  if (sumy.length === 1) return { min: sumy[0]!, max: sumy[0]! };
  const min = sumy[0]!.slice();
  const max = sumy[0]!.slice();
  for (const s of sumy) {
    for (let i = 0; i < s.length; i++) {
      const v = s[i]!;
      if (v < min[i]!) min[i] = v;
      if (v > max[i]!) max[i] = v;
    }
  }
  return { min, max };
}

function sumaPrzypadkow(tablice: Tablica[]): Tablica {
  if (tablice.length === 1) return tablice[0]!;
  const suma = new Float64Array(tablice[0]!.length);
  for (const t of tablice) for (let i = 0; i < suma.length; i++) suma[i]! += t[i]!;
  return suma;
}

/**
 * Największa suma skutków w jednym przekroju przy danej regule.
 * @param skutki skutek charakterystyczny każdej jednostki, dodatni = niekorzystny
 * @param mnozniki gdy podane, dostaje mnożnik każdej jednostki
 */
function najgorsza({ jednostki, grupy }: Zestaw, r: Regula, skutki: Float64Array, mnozniki?: Float64Array): number {
  let skala = 0;
  for (let k = 0; k < skutki.length; k++) skala = Math.max(skala, Math.abs(skutki[k]!));
  // Skutek na poziomie zaokrągleń to zero: takie obciążenie nie odciąża.
  const prog = -1e-9 * skala;

  let suma = 0;
  const zyski: Record<GrupaZmienna, number> = { uzytkowe: 0, suwnica: 0, snieg: 0, wiatr: 0, temperatura: 0 };
  let wyjatkowe = -1;
  for (let k = 0; k < jednostki.length; k++) {
    const j = jednostki[k]!;
    const s = skutki[k]!;
    const niekorzystne = s >= prog;
    switch (j.rola) {
      case 'stale': {
        const c = niekorzystne ? r.staleNiekorzystne : j.osiadanie ? r.osiadanieKorzystne : r.staleKorzystne;
        suma += c * s;
        if (mnozniki) mnozniki[k] = c;
        break;
      }
      case 'zmienne': {
        if (!niekorzystne) break;
        const c = r.towarzyszace(j.psi);
        suma += c * s;
        zyski[j.grupa] += (r.wiodace(j.psi) - c) * s;
        if (mnozniki) mnozniki[k] = c;
        break;
      }
      case 'wyjatkowe':
        if (r.wyjatkowe && niekorzystne && (wyjatkowe < 0 || s > skutki[wyjatkowe]!)) wyjatkowe = k;
        break;
      default:
        j satisfies never;
    }
  }
  if (grupy.length > 0) {
    const wiodaca = grupy.reduce((a, b) => (zyski[b] > zyski[a] ? b : a));
    suma += zyski[wiodaca];
    if (mnozniki) {
      jednostki.forEach((j, k) => {
        if (j.rola === 'zmienne' && j.grupa === wiodaca && skutki[k]! >= prog) mnozniki[k] = r.wiodace(j.psi);
      });
    }
  }
  if (wyjatkowe >= 0) {
    suma += skutki[wyjatkowe]!;
    if (mnozniki) mnozniki[wyjatkowe] = 1;
  }
  return suma;
}
