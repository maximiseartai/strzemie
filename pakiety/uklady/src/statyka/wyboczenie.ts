/**
 * Stateczność układu: ile razy mogą wzrosnąć wszystkie obciążenia, zanim konstrukcja się wyboczy, i jak się wtedy wygnie.
 *
 * Sztywność układu maleje, gdy rosną siły ściskające. Szukamy pierwszego mnożnika, przy którym przestaje być dodatnia. Dokładnie: każdy pręt
 * ma macierz z `pret-sciskany.ts`, a liczba ujemnych wartości własnych mówi, ile postaci wyboczenia już minęło (Wittrick i Williams).
 * Jak na zajęciach: macierz sztywności i macierz geometryczna z podziałem prętów na wybraną liczbę elementów.
 */
import type { Uwaga } from '@strzemie/silnik';
import type { Model, PretModelu } from '../model.ts';
import { zlozStany, type Policzony } from '../wyniki.ts';
import { ileUjemnych } from './macierz.ts';
import { kondensuj, macierzPreta, NA_PRZEDZIAL, ruchKoncow, WIELKOSCI, WSPOLCZYNNIKI } from './pret.ts';
import { jestNaciagniety, kawalkiNaciagnietego, macierzNaciagnietego, macierzZeSrodkiem, poProstej, przetnij } from './pret-naciagniety.ts';
import { macierzGeometryczna, przejdzZSila, type SilaPodluzna } from './pret-sciskany.ts';
import { podzielPrety, silyPodluzne, skrajneN, sklejStan, sredniaN, zagesc, type Podzielony } from './podzial.ts';
import { przygotujUklad, rozwiazUklad, zlozUklad, type Stan } from './rozwiaz.ts';
import { zbudujSiatke, type JalowyObrot, type Siatka } from './siatka.ts';

export interface Wyboczenie {
  /** Mnożnik krytyczny wszystkich obciążeń. null = nic nie jest ściskane albo rachunek się nie udał, i wtedy mówią o tym `uwagi`. */
  mnoznik: number | null;
  uwagi: Uwaga[];
  /** To samo z macierzą geometryczną, gdy pręt ma tyle elementów. null = przy takim podziale wyboczenia nie widać. */
  naZajeciach: { elementy: number; mnoznik: number | null }[];
  /**
   * Postać wyboczenia, z największym przesunięciem 1 m, do rysowania tymi samymi funkcjami co zwykły stan: `osOdksztalcona(postac.wynik, postac.stan, nr)`.
   * Jej wielkość nic nie znaczy, liczy się tylko kształt.
   */
  postac: { wynik: Policzony; stan: Stan } | null;
  /** Średnia siła podłużna w każdym pręcie przy obciążeniach bez mnożnika, kN, dodatnia = rozciąganie. */
  N: Float64Array;
}

export interface OpcjeWyboczenia {
  /** Na ile elementów dzielić pręt w rachunku z zajęć. Brak = 1. Pusta lista = tylko dokładnie. */
  elementy?: readonly number[];
  postac?: boolean;
}

const R = 12;
const bezZmian = (s: number): number => s;
/** Ściskanie mniejsze od tej części największej siły to zaokrąglenie. */
const SLAD = 1e-9;
const DOKLADNOSC = 1e-11;

/** Ile postaci wyboczenia minęło przy danym mnożniku i logarytm wyznacznika. */
interface Zanik {
  ujemne: number;
  logarytm: number;
}

function zwykleMacierze({ prety }: Model): Float64Array[] {
  return prety.map(({ L, cechy, podatnosc, dziala }) => macierzPreta(L, cechy.EA, cechy.GJ, podatnosc, dziala));
}

type Znaleziony = { mnoznik: number | null } | 'nieDaSie';

const NAJWIECEJ_KROKOW = 200;

const KROKOW_SIECZNA = 60;

const DALEJ_NIZ_STOI = 1.5;

/**
 * Pierwszy mnożnik, przy którym pojawia się ujemna wartość własna. Najpierw połowienie, a gdy między końcami przedziału znika dokładnie jedna,
 * wyznacznik zmienia znak raz i szukamy jego zera sieczną.
 * @param gora od czego zacząć szukanie z góry
 * `jeszczeStoi` to mnożnik, przy którym układ na pewno się jeszcze nie wyboczył
 */
export function pierwszyZanik(licz: (mnoznik: number) => Zanik, gora: number, najwyzej: number, { jeszczeStoi = 0, dokladnosc = DOKLADNOSC }: { jeszczeStoi?: number; dokladnosc?: number } = {}): Znaleziony {
  if (!Number.isFinite(gora) || gora <= 0) return 'nieDaSie';
  let [a, b] = [jeszczeStoi, jeszczeStoi > 0 ? DALEJ_NIZ_STOI * jeszczeStoi : gora];
  let [wA, wB] = [licz(a), licz(b)];
  while (wB.ujemne === 0) {
    if (Number.isNaN(wB.logarytm)) return 'nieDaSie';

    if (b > najwyzej) return { mnoznik: null };
    [a, wA] = [b, wB];
    b *= 2;
    wB = licz(b);
  }
  /** Wagi końców przedziału. Gdy sieczna drugi raz z rzędu zostawia ten sam koniec, jego wartość maleje o połowę (Illinois). */
  let [cA, cB, strona] = [1, 1, 0];

  for (let krok = 0; b - a > dokladnosc * b; krok++) {
    if (krok > NAJWIECEJ_KROKOW || Number.isNaN(wA.logarytm) || Number.isNaN(wB.logarytm)) return 'nieDaSie';
    const sieczna = wB.ujemne === 1 && krok < KROKOW_SIECZNA ? a + ((b - a) * cA) / (cA + cB * Math.exp(Math.min(700, wB.logarytm - wA.logarytm))) : (a + b) / 2;
    // Tuż przy zerze sieczna trafia w koniec przedziału, a potrzebujemy punktu po obu stronach.
    const margines = 0.2 * dokladnosc * b;
    const s = Math.min(Math.max(sieczna, a + margines), b - margines);
    const w = licz(s);
    if (w.ujemne > 0) {
      if (wB.ujemne === 1 && strona === 1) cA /= 2;
      [b, wB, cB, strona] = [s, w, 1, 1];
    } else {
      if (strona === -1) cB /= 2;
      [a, wA, cA, strona] = [s, w, 1, -1];
    }
  }

  return { mnoznik: (a + b) / 2 };
}

const NIE_DA_SIE: Uwaga = {
  poziom: 'ostrzezenie', pole: 'prety', tresc: 'Siły krytycznej tego układu program nie umie policzyć, bo pręty za bardzo różnią się grubością. Sprawdź przekrój i materiał najcieńszego pręta.',
};

/** Pręt utwierdzony na obu końcach wybacza się przy 4π²EI/L², a w układzie nie później. Nieskończoność = nic nie jest ściskane. */
function najwyzejDlaPreta({ prety }: Model, granice: readonly Float64Array[], sily: readonly SilaPodluzna[]): number {
  const zakresy = sily.map((s, nr) => skrajneN(granice[nr]!, s));
  const skala = zakresy.reduce((m, z) => Math.max(m, Math.abs(z.min), Math.abs(z.max)), 0);

  return zakresy.reduce((naj, { min }, nr) => {
    const { podatnosc: { c11, c22 }, dziala, L } = prety[nr]!;
    if (min >= -SLAD * skala || !(dziala.pion || dziala.bok)) return naj;
    return Math.min(naj, (4 * Math.PI ** 2) / (Math.max(dziala.pion ? c11 : 0, dziala.bok ? c22 : 0) * -min * L * L));
  }, Infinity);
}

interface PrzySilach {
  readonly postacieZa: (mnoznik: number) => number;
  readonly mnoznik: (jeszczeStoi?: number, dokladnosc?: number) => Znaleziony | null;
}

export function statecznoscModelu(model: Model, granice: readonly Float64Array[]): (sily: readonly SilaPodluzna[]) => PrzySilach {
  const siatka = zbudujSiatke(model);
  const zwykle = zwykleMacierze(model);
  const { jalowe } = zlozUklad(model, siatka, (nr) => zwykle[nr]!, bezZmian, bezZmian);

  return (sily) => {
    const przeciete = model.prety.map((p, nr) => przetnij(p, granice[nr]!, sily[nr]!));

    const licz = (mnoznik: number): Zanik => {
      const macierze = przeciete.map((p) => macierzZeSrodkiem(p, mnoznik));
      const zanik = ileUjemnychWUkladzie(model, siatka, (nr) => macierze[nr]!.k, jalowe);

      return macierze.reduce((suma, m) => ({ ujemne: suma.ujemne + m.ujemne, logarytm: suma.logarytm + m.logarytm }), zanik);
    };

    return {
      postacieZa: (mnoznik) => licz(mnoznik).ujemne,
      mnoznik: (jeszczeStoi = 0, dokladnosc = DOKLADNOSC) => {
        const gora = najwyzejDlaPreta(model, granice, sily);

        return gora === Infinity ? null : pierwszyZanik(licz, gora, 1e9 * gora, { jeszczeStoi, dokladnosc });
      },
    };
  };
}

/** @param mnozniki po jednym na przypadek. Brak = obciążenia tak, jak je położono */
export function wyboczenie(wynik: Policzony, mnozniki: readonly number[] = wynik.stany.map(() => 1), { elementy = [1], postac = true }: OpcjeWyboczenia = {}): Wyboczenie {
  const { model, obciazenia: { granice }, przedzialy } = wynik;
  const sily = silyPodluzne(granice, przedzialy, zlozStany(wynik.stany, mnozniki).W);
  const N = Float64Array.from(sily, (s, nr) => sredniaN(granice[nr]!, s));
  const znaleziony = najwyzejDlaPreta(model, granice, sily) === Infinity ? null : statecznoscModelu(model, granice)(sily).mnoznik();

  if (znaleziony === null) return { mnoznik: null, naZajeciach: elementy.map((e) => ({ elementy: e, mnoznik: null })), postac: null, N, uwagi: [] };
  if (znaleziony === 'nieDaSie') return { mnoznik: null, naZajeciach: [], postac: null, N, uwagi: [NIE_DA_SIE] };
  const { mnoznik } = znaleziony;
  return {
    mnoznik, N, uwagi: [],
    naZajeciach: elementy.map((e) => {
      const z = elementami(podzielPrety(model, granice, sily, () => e), mnoznik ?? najwyzejDlaPreta(model, granice, sily));

      return { elementy: e, mnoznik: z === null || z === 'nieDaSie' ? null : z.mnoznik };
    }),
    postac: postac && mnoznik !== null ? postacWyboczenia(wynik, granice, sily, mnoznik) : null,
  };
}

function ileUjemnychWUkladzie(model: Model, siatka: Siatka, macierz: (nr: number) => Float64Array, jalowe: readonly JalowyObrot[]): Zanik {
  const { K, prety } = zlozUklad(model, siatka, macierz, bezZmian, bezZmian, jalowe);
  const wynik = ileUjemnych(K, siatka.profil);
  for (const { kondensacja } of prety) {
    for (const { przekatna } of kondensacja.usuniete) {
      if (przekatna === 0) continue;
      if (przekatna < 0) wynik.ujemne++;
      wynik.logarytm += Math.log(Math.abs(przekatna));
    }
  }
  return wynik;
}

function elementami({ model, granice, sily }: Podzielony, start: number): Znaleziony | null {
  const siatka = zbudujSiatke(model);
  if (siatka.profil.n === 0) return null;
  const zwykle = zwykleMacierze(model);
  const pary = model.prety.map((p, nr) => zPrzegubami(p, zwykle[nr]!, macierzGeometryczna(p, sredniaN(granice[nr]!, sily[nr]!))));
  // Przeguby są już w macierzach, więc dla reszty rachunku pręty są połączone sztywno.
  const sztywny: Model = { ...model, prety: model.prety.map((p) => ({ ...p, konce: p.konce.map(() => Infinity) })) };
  const { jalowe } = zlozUklad(sztywny, siatka, (nr) => pary[nr]!.k, bezZmian, bezZmian);
  return pierwszyZanik((mnoznik) => ileUjemnychWUkladzie(sztywny, siatka, (nr) => pary[nr]!.k.map((v, i) => v + mnoznik * pary[nr]!.g[i]!), jalowe), start, 1e6 * start);
}

/** Obie macierze pręta z przegubem. Kształt wygięcia bierzemy ze zwykłej sztywności, tak jak w tablicach dla pręta z przegubem. */
function zPrzegubami(p: PretModelu, k: Float64Array, g: Float64Array): { k: Float64Array; g: Float64Array } {
  if (p.konce.every((s) => s === Infinity)) return { k, g };
  const { k: skondensowana, usuniete } = kondensuj(k, p.konce);
  const zera = new Float64Array(usuniete.length);
  /** Ruchy końców pręta od pojedynczych ruchów węzłów, kolumnami. */
  const T = Array.from({ length: R }, (_, j) => {
    const d = new Float64Array(R);
    d[j] = 1;
    ruchKoncow(usuniete, d, zera);
    return d;
  });
  return { k: skondensowana, g: Float64Array.from({ length: R * R }, (_, nr) => {
    const [a, b] = [T[Math.floor(nr / R)]!, T[nr % R]!];
    let s = 0;
    for (let i = 0; i < R; i++) if (a[i] !== 0) for (let j = 0; j < R; j++) s += a[i]! * g[i * R + j]! * b[j]!;
    return s;
  }) };
}

/** Tuż pod mnożnikiem krytycznym układ na każde obciążenie odpowiada swoją postacią wyboczenia. */
function postacWyboczenia(wynik: Policzony, caleGranice: readonly Float64Array[], caleSily: readonly SilaPodluzna[], krytyczny: number): Wyboczenie['postac'] {
  const mnoznik = krytyczny * (1 - 1e-8);

  const { model, granice, sily, pierwsze } = podzielPrety(
    wynik.model, caleGranice, caleSily, (p) => Math.max(2, kawalkiNaciagnietego(p, mnoznik * skrajneN(caleGranice[p.nr]!, caleSily[p.nr]!).max)),
  );

  const siatka = zbudujSiatke(model);
  const zwykle = zwykleMacierze(model);
  const { jalowe } = zlozUklad(model, siatka, (nr) => zwykle[nr]!, bezZmian, bezZmian);
  const zakresy = sily.map((s, nr) => skrajneN(granice[nr]!, s));
  const naciagniete = model.prety.map((p) => jestNaciagniety(p, mnoznik * zakresy[p.nr]!.max));
  const N = zakresy.map((z, nr) => (naciagniete[nr] ? 0 : mnoznik * Math.max(Math.abs(z.min), Math.abs(z.max))));
  // Siły bez żadnej symetrii, żeby żadna postać nie była do nich prostopadła.
  const wezly = Float64Array.from({ length: 6 * model.wezly.length }, (_, i) => Math.sin(1 + 1.7 * i) * (i % 6 < 3 ? 1 : 0.3));
  const gotowy = przygotujUklad(model, siatka, (nr) => macierzNaciagnietego(model.prety[nr]!, granice[nr]!, sily[nr]!, mnoznik).k, bezZmian, bezZmian, 0, jalowe);
  const gesto = zagesc({ przypadki: [{ prety: model.prety.map(() => null), wezly, ruchPodpor: null }], granice, pominiete: [] }, model.prety, N);
  const silyGesto = gesto.granice.map((g, nr) => rozdzielSile(granice[nr]!, sily[nr]!, g));

  const { stany: [stan], przedzialy } = rozwiazUklad(gotowy, gesto, (p, g, o, s, W, gdzie) => {
    if (!naciagniete[p.nr]) przejdzZSila(p, g, silyGesto[p.nr]!, mnoznik, o, s, W, gdzie);
  });

  for (const p of model.prety) if (naciagniete[p.nr]) poProstej(p, gesto.granice[p.nr]!, stan!, przedzialy[p.nr]! * NA_PRZEDZIAL);

  return znormalizuj(wynik, stan!, gesto.granice, przedzialy, pierwsze);
}

/** N w krótszych przedziałach. */
export function rozdzielSile(granice: Float64Array, sila: Float64Array, nowe: Float64Array): Float64Array {
  const wynik = new Float64Array(3 * (nowe.length - 1));
  let j = 0;
  for (let i = 0; i < nowe.length - 1; i++) {
    const srodek = (nowe[i]! + nowe[i + 1]!) / 2;
    while (j < granice.length - 2 && srodek > granice[j + 1]!) j++;
    const t = nowe[i]! - granice[j]!;
    wynik[3 * i] = sila[3 * j]! + t * (sila[3 * j + 1]! + t * sila[3 * j + 2]!);
    wynik[3 * i + 1] = sila[3 * j + 1]! + 2 * t * sila[3 * j + 2]!;
    wynik[3 * i + 2] = sila[3 * j + 2]!;
  }
  return wynik;
}

/** Stan z kawałków prętów w numeracji układu, przeskalowany do największego przesunięcia 1 m. */
function znormalizuj(wynik: Policzony, s: Stan, granice: readonly Float64Array[], przedzialy: Int32Array, pierwsze: Int32Array): NonNullable<Wyboczenie['postac']> {
  const { model } = wynik;
  const [u, w, b] = (['u', 'w', 'wbok'] as const).map((q) => WIELKOSCI.indexOf(q) * WSPOLCZYNNIKI) as [number, number, number];
  let naj = { ile: 0, znak: 1 };
  const porownaj = (x: number, y: number, z: number) => {
    const ile = Math.hypot(x, y, z);
    // Kierunek postaci jest dowolny, więc ustalamy go raz: największe przesunięcie w dodatnią stronę.
    if (ile > naj.ile * (1 + 1e-6)) naj = { ile, znak: Math.sign([x, y, z].reduce((p, q) => (Math.abs(q) > Math.abs(p) + 1e-9 * ile ? q : p))) || 1 };
  };
  model.prety.forEach(({ osie: o }, p) => {
    for (let i = przedzialy[pierwsze[p]!]! * NA_PRZEDZIAL; i < przedzialy[pierwsze[p + 1]!]! * NA_PRZEDZIAL; i += NA_PRZEDZIAL) {
      const [wzdluz, dol, bok] = [s.W[i + u]!, s.W[i + w]!, s.W[i + b]!];
      porownaj(o[0]! * wzdluz - o[3]! * dol + o[6]! * bok, o[1]! * wzdluz - o[4]! * dol + o[7]! * bok, o[2]! * wzdluz - o[5]! * dol + o[8]! * bok);
    }
  });
  for (let i = 0; i < 6 * model.wezly.length; i += 6) porownaj(s.ruch[i]!, s.ruch[i + 1]!, s.ruch[i + 2]!);
  const c = naj.znak / naj.ile;
  const razy = (t: Float64Array) => t.map((v) => c * v);
  const caly = sklejStan(model, pierwsze, s);
  const stan: Stan = { ruch: razy(caly.ruch), reakcje: razy(caly.reakcje), konce: razy(caly.konce), laczniki: razy(caly.laczniki), W: razy(caly.W) };
  const calePrety = model.prety.map((p, nr) => {
    const kawalki = pierwsze[nr + 1]! - pierwsze[nr]!;
    const h = p.L / kawalki;

    return Float64Array.from([0, ...Array.from({ length: kawalki }, (_, i) => [...granice[pierwsze[nr]! + i]!].slice(1).map((x) => i * h + x)).flat()]);
  });
  return {
    stan, wynik: {
      ...wynik, stany: [stan], uwagi: [], przedzialy: Int32Array.from(pierwsze, (p) => przedzialy[p]!),
      obciazenia: { przypadki: [{ prety: model.prety.map(() => null), wezly: new Float64Array(6 * model.wezly.length), ruchPodpor: null }], granice: calePrety, pominiete: [] },
    },
  };
}
