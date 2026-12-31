/**
 * Kombinacje obciążeń wg PN-EN 1990.
 *
 * Każda reguła (6.10, 6.10a, 6.14b...) to zestaw mnożników. Jedna funkcja `najgorsza` składa z nich największy skutek
 * w jednym miejscu, więc obwiednia i konkretna kombinacja pokazywana użytkownikowi nie mogą się rozjechać.
 * Skutkiem może być siła w przekroju, reakcja albo ugięcie: każde z nich ma własny najgorszy układ.
 */
import { NA_DACHU_OSOBNO, TABELA_ODDZIALYWAN, type GrupaZmienna, type ParametryKombinacji, type Psi } from '../dane/oddzialywania.ts';
import { sinCos } from '../przekroj/kat.ts';
import type { IdOddzialywania } from '../schemat.ts';
import type { RuchPodpor, IdStanu, Obwiednia, Sytuacja, Tablica, ZakresReakcji } from '../wyniki.ts';
import type { Przypadek, StanSprezysty } from './belka.ts';
import { BEZ_WAGI, JEDNAKOWA, nalezyDoGrupy, type GrupaTrwania, type WagaKombinacji } from './trwanie.ts';

/** Stan, w którym program szuka najgorszego układu. `teraz` to jeden układ, więc nie ma czego szukać. */
export type StanKombinacji = Exclude<IdStanu, 'teraz'>;

export interface WarunkiKombinacji {
  projekt: { parametry: ParametryKombinacji };
  sytuacja?: Sytuacja;
  waga?: WagaKombinacji;
}

export interface NajgorszyUklad {
  skutek: number;
  mnozniki: Float64Array;
  trwanie: GrupaTrwania;
}

/** Obwiednia nośności: najbardziej niekorzystny skutek osobno w każdej stacji i dla każdej siły. */
export function obwiedniaSgn(model: WarunkiKombinacji, przypadki: readonly Przypadek[]): Obwiednia {
  const zestaw = zbudujZestaw(model, przypadki);
  const reguly = regulyStanu(model, zestaw, 'sgn').map((r) => wLiczbach(zestaw, r));
  const M = zKierunku(zestaw, reguly, przypadki, 1, 0);
  const V = zakresWLiczbach(zestaw, reguly, przypadki.map((p) => p.sily.V));
  const { bok, N } = przypadki[0]!.sily;
  /** Siła, która w lustrzanym przypadku ma przeciwny znak. Idzie tą samą drogą co moment w bok, więc parę załatwia jedno przejście. */
  const obustronna = (sila: (p: Przypadek) => Tablica): Zakres => {
    const [pion, wBok] = [przypadki.map((p) => p.sily.M), przypadki.map(sila)];
    return zlozZakresy(zestaw.jednostki.map((j) => zakresyUkosne({ M: pion, B: wBok, lustra: zestaw.lustra }, [[0, 1]], j)[0]!), reguly);
  };
  const T = bok ? obustronna((p) => p.sily.T) : zakresWLiczbach(zestaw, reguly, przypadki.map((p) => p.sily.T));
  const wBok = bok && [zKierunku(zestaw, reguly, przypadki, 0, 1), obustronna((p) => p.sily.bok!.V)];
  return {
    Mmin: M.min, Mmax: M.max, Vmin: V.min, Vmax: V.max, Tmin: T.min, Tmax: T.max,
    N: N ? zakresWLiczbach(zestaw, reguly, przypadki.map((p) => p.sily.N!)) : null,
    bok: wBok ? { Mmin: wBok[0]!.min, Mmax: wBok[0]!.max, Vmin: wBok[1]!.min, Vmax: wBok[1]!.max } : null,
  };
}

export interface Zakres {
  min: Tablica;
  max: Tablica;
}

/** Najmniejszy i największy moment w każdej stacji po wszystkich układach danego stanu. */
export function obwiedniaMomentow(model: WarunkiKombinacji, przypadki: readonly Przypadek[], stan: StanKombinacji): Zakres {
  const zestaw = zbudujZestaw(model, przypadki);
  return zKierunku(zestaw, regulyStanu(model, zestaw, stan).map((r) => wLiczbach(zestaw, r)), przypadki, 1, 0);
}

/** Szukanie najgorszych układów jednego stanu, gdy skutków jest wiele, np. moment w każdym z kilkunastu kierunków. */
export interface Wyszukiwarka {
  /** Najmniejszy i największy skutek w każdej stacji. @param skutki po jednej tablicy na przypadek */
  zakres(skutki: readonly Tablica[]): Zakres;
  /** To samo dla momentu w kierunkach ukośnych: `cos·M + sin·M_bok`. */
  zakresyKierunkow(kierunki: readonly (readonly [cos: number, sin: number])[]): Zakres[];
  /**
   * Układ, w którym skutek w jednym miejscu jest największy. Mnożniki przypadków zapisuje do `mnozniki`.
   * @param skutki po jednej liczbie na przypadek
   */
  uklad(skutki: Float64Array, mnozniki: Float64Array): void;
  /** Siły w każdej stacji z jej własnego układu, tego, który wybrałby `uklad`. @param najgorsze z `najgorszeWarianty` dla tych samych przypadków */
  silyNajgorszych(najgorsze: NajgorszeWarianty): SilyUkladow;
}

/** Skutek w stacji `i` od przypadku: `N[i]·N + M[i]·M + bok[i]·M_bok`. */
export interface Wagi {
  N: Tablica;
  M: Tablica;
  bok: Tablica;
}

/** W każdej stacji wariant każdej jednostki, który daje największy skutek, i ten skutek. Nie zależy od stanu. Układ: jednostka po jednostce, w niej stacje. */
export interface NajgorszeWarianty {
  wagi: Wagi;
  wybrany: Int32Array;
  skutek: Float64Array;
}

export interface SilyUkladow {
  N: Tablica;
  M: Tablica;
  bok: Tablica;
}

export function wyszukiwarka(model: WarunkiKombinacji, przypadki: readonly Przypadek[], stan: StanKombinacji): Wyszukiwarka {
  const zestaw = zbudujZestaw(model, przypadki);
  const reguly = regulyStanu(model, zestaw, stan);
  const policzone = reguly.map((r) => wLiczbach(zestaw, r));
  const { jednostki } = zestaw;
  const wMiejscu = new Float64Array(jednostki.length);
  const mnoznikiJednostek = new Float64Array(jednostki.length);
  const wybrany = new Int32Array(jednostki.length);
  /** Mnożnik każdej jednostki w najgorszej regule dla skutków w `wMiejscu`. */
  const dobierzMnozniki = (): void => {
    let regula = 0;
    let naj = -Infinity;
    for (let r = 0; r < policzone.length; r++) {
      const s = najgorszaWLiczbach(policzone[r]!, wMiejscu);
      if (s > naj) [naj, regula] = [s, r];
    }
    mnoznikiJednostek.fill(0);
    najgorsza(zestaw, reguly[regula]!, wMiejscu, mnoznikiJednostek);
  };
  return {
    zakres: (skutki) => zakresWLiczbach(zestaw, policzone, skutki),
    zakresyKierunkow(kierunki) {
      policzKierunki(zestaw, przypadki, kierunki);
      return kierunki.map(([cos, sin]) => zKierunku(zestaw, policzone, przypadki, cos, sin));
    },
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
      dobierzMnozniki();
      mnozniki.fill(0);
      for (let k = 0; k < jednostki.length; k++) {
        const { warianty, czesciami } = jednostki[k]!;
        for (const p of warianty[wybrany[k]!]!) if (!czesciami || skutki[p]! >= 0) mnozniki[p] = mnoznikiJednostek[k]!;
      }
    },
    silyNajgorszych({ wagi, wybrany: warianty, skutek }) {
      const n = wagi.M.length;
      const wynik = { N: new Float64Array(n), M: new Float64Array(n), bok: new Float64Array(n) };
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < jednostki.length; k++) wMiejscu[k] = skutek[k * n + i]!;
        dobierzMnozniki();
        let [N, M, B] = [0, 0, 0];
        for (let k = 0; k < jednostki.length; k++) {
          const c = mnoznikiJednostek[k]!;
          if (c === 0) continue;
          const j = jednostki[k]!;
          for (const p of j.warianty[warianty[k * n + i]!]!) {
            const { M: m, N: s, bok } = przypadki[p]!.sily;
            if (j.czesciami && skutekWStacji(wagi, przypadki[p]!, i) < 0) continue;
            M += c * m[i]!;
            if (bok) B += c * bok.M[i]!;
            if (s) N += c * s[i]!;
          }
        }
        [wynik.N[i], wynik.M[i], wynik.bok[i]] = [N, M, B];
      }
      return wynik;
    },
  };
}

const skutekWStacji = ({ N, M, bok }: Wagi, { sily }: Przypadek, i: number): number => N[i]! * (sily.N?.[i] ?? 0) + M[i]! * sily.M[i]! + bok[i]! * (sily.bok?.M[i] ?? 0);

/** Przegląd wariantów wspólny dla wszystkich stanów. Przejazd ma ich setki, więc każdy przechodzimy raz, stacja po stacji. */
export function najgorszeWarianty(model: WarunkiKombinacji, przypadki: readonly Przypadek[], wagi: Wagi): NajgorszeWarianty {
  const { jednostki } = zbudujZestaw(model, przypadki);
  const n = wagi.M.length;
  const wybrany = new Int32Array(jednostki.length * n);
  const skutek = new Float64Array(jednostki.length * n).fill(-Infinity);
  const zera = new Float64Array(n);
  const suma = new Float64Array(n);
  jednostki.forEach(({ warianty, czesciami }, k) => {
    const [naj, ktory] = [skutek.subarray(k * n, (k + 1) * n), wybrany.subarray(k * n, (k + 1) * n)];
    warianty.forEach((wariant, nr) => {
      if (wariant.length === 1 && !czesciami) {
        const p = wariant[0]!;
        const { N, M, bok } = przypadki[p]!.sily;
        const lustro = (q: number) => przypadki[q]?.lustro === true;
        // Drugi z pary porównał już pierwszy, a te same momenty niczego nie zmienią, bo wygrywa pierwszy wariant z równych.
        if ((nr > 0 && lustro(p)) || powtarza(przypadki, p, nr)) return;
        porownajSkutek(naj, ktory, nr, wagi, N ?? zera, M, bok?.M ?? zera, nr + 1 < warianty.length && lustro(p + 1));
        return;
      }
      suma.fill(0);
      for (const p of wariant) dodajSkutek(suma, wagi, przypadki[p]!, zera, czesciami === true);
      for (let i = 0; i < n; i++) if (suma[i]! > naj[i]!) { naj[i] = suma[i]!; ktory[i] = nr; }
    });
  });
  return { wagi, wybrany, skutek };
}

/** Czy jeden z dwóch poprzednich wariantów ma dokładnie te same momenty: `zaOsiami` w belka.ts oddaje te same tablice. */
const powtarza = (przypadki: readonly Przypadek[], p: number, nr: number): boolean => [1, 2].some((k) => {
  if (k > nr) return false;
  const [a, b] = [przypadki[p]!.sily, przypadki[p - k]!.sily];
  return a.M === b.M && a.bok?.M === b.bok?.M && a.N === b.N;
});

/** Jeden wariant to jeden przypadek, np. ustawienie pojazdu. @param para następny wariant to jego lustro, z tą samą tablicą M i przeciwną w bok */
function porownajSkutek(naj: Float64Array, ktory: Int32Array, nr: number, { N: wN, M: wM, bok: wB }: Wagi, N: Tablica, M: Tablica, B: Tablica, para: boolean): void {
  for (let i = 0; i < naj.length; i++) {
    const wspolny = wN[i]! * N[i]! + wM[i]! * M[i]!;
    const bok = wB[i]! * B[i]!;
    if (wspolny + bok > naj[i]!) {
      naj[i] = wspolny + bok;
      ktory[i] = nr;
    }
    if (para && wspolny - bok > naj[i]!) {
      naj[i] = wspolny - bok;
      ktory[i] = nr + 1;
    }
  }
}

function dodajSkutek(suma: Tablica, { N: wN, M: wM, bok: wB }: Wagi, { sily }: Przypadek, zera: Tablica, tylkoSzkodliwe: boolean): void {
  const { M } = sily;
  const [N, B] = [sily.N ?? zera, sily.bok?.M ?? zera];
  for (let i = 0; i < suma.length; i++) {
    const s = wN[i]! * N[i]! + wM[i]! * M[i]! + wB[i]! * B[i]!;
    if (!tylkoSzkodliwe || s >= 0) suma[i]! += s;
  }
}

/** Obwiednie reakcji z tych samych reguł co obwiednie sił. */
export function obwiedniaReakcji(model: WarunkiKombinacji, przypadki: readonly Przypadek[], stan: StanKombinacji): ZakresReakcji[] {
  const zestaw = zbudujZestaw(model, przypadki);
  return zakresReakcji(zestaw, regulyStanu(model, zestaw, stan), przypadki);
}

export const uzytkoweDachuOsobno = (przypadki: readonly NaKtorymDachu[]): boolean => (['uzytkowe', 'klimat'] as const).every((co) => przypadki.some((p) => naDachu(p) === co));

export const osobneNaDachu = <T extends NaKtorymDachu>(dzialania: readonly T[]): readonly (readonly T[])[] =>
  (uzytkoweDachuOsobno(dzialania) ? (['uzytkowe', 'klimat'] as const).map((co) => dzialania.filter((d) => naDachu(d) !== co)) : [dzialania]);

/** Równowaga położenia (EQU): 1,1 dla ciężaru, który unosi, 0,9 dla tego, który dociska. EN 1990, tablica A1.2(A). */
export const GAMMA_EQU = { niekorzystne: 1.1, korzystne: 0.9 } as const;

/** @param przypadki z `przypadkiRownowagi`, bo w EQU ten sam ciężar w jednym przęśle unosi podporę, a w innym ją dociska */
export function obwiedniaRownowagi(model: WarunkiKombinacji, przypadki: readonly Przypadek[]): ZakresReakcji[] {
  const zestaw = zbudujZestaw(model, przypadki);
  return zakresReakcji(zestaw, regulyRownowagi(model.projekt.parametry, zestaw), przypadki);
}

function zakresReakcji(zestaw: Zestaw, reguly: readonly Regula[], przypadki: readonly Przypadek[]): ZakresReakcji[] {
  const wzor = przypadki[0]!.reakcje;
  const zBokiem = wzor.some((r) => r.bok);
  const wzdluz = wzor.some((r) => typeof r.wzdluz === 'number');
  // Po sześć liczb na podporę: R, M, T, a potem R i M w bok i siła wzdłuż belki.
  const zakresy = (zestaw.reakcje ??= (() => {
    const skutki = przypadki.map((p) => {
      const t = new Float64Array(6 * wzor.length);
      p.reakcje.forEach((r, i) => {
        [t[6 * i], t[6 * i + 1], t[6 * i + 2]] = [r.R, r.M, r.T];
        if (r.bok) [t[6 * i + 3], t[6 * i + 4]] = [r.bok.R, r.bok.M];
        if (typeof r.wzdluz === 'number') t[6 * i + 5] = r.wzdluz;
      });
      return t;
    });
    return zestaw.jednostki.map((j) => zakresJednostki(skutki, j));
  })());
  const { min, max } = zlozZakresy(zakresy, reguly.map((r) => wLiczbach(zestaw, r)));
  return wzor.map(({ idPodpory, x }, i) => {
    const [a, b] = [(k: number) => min[6 * i + k]!, (k: number) => max[6 * i + k]!];
    return {
      idPodpory, x, Rmin: a(0), Rmax: b(0), Mmin: a(1), Mmax: b(1), Tmin: a(2), Tmax: b(2),
      bok: zBokiem ? { Rmin: a(3), Rmax: b(3), Mmin: a(4), Mmax: b(4) } : null,
      wzdluz: wzdluz ? { min: a(5), max: b(5) } : null,
    };
  });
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
export function odrywanie(model: WarunkiKombinacji, przypadki: readonly Przypadek[], podpora: number, rownowaga: boolean): Odrywanie {
  const zestaw = zbudujZestaw(model, przypadki);
  const reguly = rownowaga ? regulyRownowagi(model.projekt.parametry, zestaw) : regulyStanu(model, zestaw, 'sgn');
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
  model: WarunkiKombinacji, przypadki: readonly Przypadek[], stan: StanKombinacji, skutki: ArrayLike<number>,
): NajgorszyUklad {
  const zestaw = zbudujZestaw(model, przypadki);
  return najgorszyUklad(zestaw, regulyStanu(model, zestaw, stan), skutki);
}

/**
 * Ten sam wybór szkodliwych dla konstrukcji, która nie jest belką, np. dla płyty: każde działanie jest w całości albo wcale.
 * Kombinacje podstawowe, bez sytuacji wyjątkowej. Oddaje funkcję, która ze skutków w jednym miejscu robi mnożniki działań.
 */
export function wyborSzkodliwych(dzialania: readonly IdOddzialywania[], parametry: ParametrySgn): (skutki: ArrayLike<number>) => Float64Array {
  const zestaw = nowyZestaw(dzialania.map((dzialanie, i) => ({ idObciazenia: String(i), dzialanie, polozenie: null })), false);
  const reguly = regulySgn({ projekt: { parametry }, sytuacja: 'trwala' }, zestaw);
  return (skutki) => najgorszyUklad(zestaw, reguly, skutki).mnozniki;
}

/**
 * Mnożnik każdego przypadku w jednym, konkretnym stanie, który można obejrzeć na belce.
 * `teraz` to obciążenia tak, jak je położono. Pozostałe stany to ta kombinacja, która daje największy bezwzględny moment
 * na belce. Obciążenie bez wpływu na ten moment (np. skręcające) zostaje w kombinacji.
 * Sprawdzenia korzystają z obwiedni, bo jeden układ nie jest najgorszy dla każdego przęsła i każdej podpory.
 */
export function wspolczynnikiStanu(model: WarunkiKombinacji, przypadki: readonly Przypadek[], stan: IdStanu): Float64Array {
  if (stan === 'teraz') return jakPolozono(przypadki);

  const zestaw = zbudujZestaw(model, przypadki);
  const reguly = regulyStanu(model, zestaw, stan);
  if (przypadki[0]!.sily.bok) return ukladWypadkowego(zestaw, reguly, przypadki);
  const { min, max } = zKierunku(zestaw, reguly.map((r) => wLiczbach(zestaw, r)), przypadki, 1, 0);
  let miarodajna = { M: -Infinity, i: 0, znak: 1 };
  for (let i = 0; i < max.length; i++) {
    for (const [znak, M] of [[1, max[i]!], [-1, -min[i]!]] as const) {
      // Próg trzyma ten sam przekrój, gdy dwa symetryczne różnią się tylko zaokrągleniem.
      if (M - miarodajna.M > 1e-9 * Math.abs(M)) miarodajna = { M, i, znak };
    }
  }
  const { i, znak } = miarodajna;
  return najgorszyUklad(zestaw, reguly, przypadki.map((p) => znak * p.sily.M[i]!)).mnozniki;
}

/** Obciążenia tak, jak je położono. Ze schematów, które się wykluczają, działa pierwszy. */
function jakPolozono(przypadki: readonly Przypadek[]): Float64Array {
  const wersja = przypadki.find((p) => p.wersja !== undefined)?.wersja;
  const pierwszy = new Map<string, string>();
  for (const { grupa, idObciazenia } of przypadki) if (grupa !== undefined && !pierwszy.has(grupa)) pierwszy.set(grupa, idObciazenia);
  return Float64Array.from(przypadki, (p) => Number(
    p.polozenie === null && p.zwrot !== -1 && (p.wersja === undefined || p.wersja === wersja) && (p.grupa === undefined || pierwszy.get(p.grupa) === p.idObciazenia),
  ));
}

/** Kierunki, w których szukamy największego momentu wypadkowego, stopnie od zginania w pionie. Drugą połowę koła dają minima. */
const KIERUNKI_WYPADKOWEGO = [0, 45, 90, 135];

/** Układ z największym momentem wypadkowym, gdy belka zgina się też w bok. */
function ukladWypadkowego(zestaw: Zestaw, reguly: readonly Regula[], przypadki: readonly Przypadek[]): Float64Array {
  const policzone = reguly.map((r) => wLiczbach(zestaw, r));
  let naj = { M: -Infinity, i: 0, cos: 1, sin: 0 };
  policzKierunki(zestaw, przypadki, KIERUNKI_WYPADKOWEGO.map((kat) => { const [sin, cos] = sinCos(kat); return [cos, sin] as const; }));
  for (const kat of KIERUNKI_WYPADKOWEGO) {
    const [sin, cos] = sinCos(kat);
    const { min, max } = zKierunku(zestaw, policzone, przypadki, cos, sin);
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
  const zlozRuch = (ruchy: (RuchPodpor | undefined)[]): RuchPodpor | undefined => {
    if (!ruchy[0]) return undefined;
    const suma = (ktory: keyof RuchPodpor) => ruchy[0]![ktory].map((_, i) => ruchy.reduce((s, r, k) => s + wspolczynniki[k]! * r![ktory][i]!, 0));
    return { przesuw: suma('przesuw'), obrot: suma('obrot') };
  };
  const [podatne, podatneWBok] = [zlozRuch(przypadki.map((p) => p.sily.podatne)), zlozRuch(przypadki.map((p) => p.sily.bok?.podatne))];
  if (podatne) stan.sily.podatne = podatne;
  if (bok && podatneWBok) stan.sily.bok = { ...bok, podatne: podatneWBok };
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
  /** Której wersji konstrukcji dotyczy. */
  wersja?: string | undefined;
  trwanie: GrupaTrwania;
  pomija?: NaDachu;
}

type NaDachu = 'uzytkowe' | 'klimat';

const osobnoNaDachu = (reguly: readonly Regula[], { jednostki }: Pick<Zestaw, 'jednostki'>): Regula[] =>
  (dzialaOsobno(jednostki) ? reguly.flatMap((r): Regula[] => [{ ...r, pomija: 'klimat' }, { ...r, pomija: 'uzytkowe' }]) : [...reguly]);

const dzialaOsobno = (jednostki: readonly Jednostka[]): boolean => (['uzytkowe', 'klimat'] as const).every((co) => jednostki.some((j) => j.naDachu === co));

type ParametrySgn = Omit<ParametryKombinacji, 'szachownica'>;

function regulySgn({ projekt: { parametry: p }, sytuacja }: { projekt: { parametry: ParametrySgn }; sytuacja?: Sytuacja }, zestaw: Zestaw): Regula[] {
  // 6.11b. Norma daje jej mniejsze współczynniki materiałów, więc `sgn/sytuacje.ts` liczy ją osobno.
  const wyjatkowa: Regula = {
    staleNiekorzystne: 1, staleKorzystne: 1, osiadanieKorzystne: 0,
    wiodace: ({ psi1 }) => psi1, towarzyszace: ({ psi2 }) => psi2, wyjatkowe: true, trwanie: BEZ_WAGI,
  };
  if (sytuacja === 'wyjatkowa') return osobnoNaDachu([wyjatkowa], zestaw);
  const podstawowa = { staleNiekorzystne: p.gammaGsup, staleKorzystne: p.gammaGinf, osiadanieKorzystne: 0, wyjatkowe: false, trwanie: BEZ_WAGI };
  const towarzyszace = ({ psi0 }: Psi) => p.gammaQ * psi0;
  const reguly: Regula[] = p.kombinacja === '6.10'
    ? [{ ...podstawowa, wiodace: () => p.gammaQ, towarzyszace }]
    : [
        { ...podstawowa, wiodace: towarzyszace, towarzyszace },
        { ...podstawowa, staleNiekorzystne: p.ksi * p.gammaGsup, wiodace: () => p.gammaQ, towarzyszace },
      ];
  if (sytuacja !== 'trwala' && zestaw.jednostki.some((j) => j.rola === 'wyjatkowe')) reguly.push(wyjatkowa);
  return osobnoNaDachu(reguly, zestaw);
}

export type CzynnikMnoznika = { readonly parametr: 'gammaGsup' | 'gammaGinf' | 'gammaQ' | 'ksi'; readonly wartosc: number } | { readonly parametr: null; readonly wartosc: number };

const zParametru = (p: ParametryKombinacji, parametr: 'gammaGsup' | 'gammaGinf' | 'gammaQ' | 'ksi'): CzynnikMnoznika => ({ parametr, wartosc: p[parametr] });

const zTablicy = (wartosc: number): CzynnikMnoznika => ({ parametr: null, wartosc });

export interface ZeStanu {
  readonly sytuacja?: Sytuacja | undefined;
  readonly stan?: StanKombinacji | undefined;
}

function mozliweMnozniki(p: ParametryKombinacji, dzialanie: IdOddzialywania, { sytuacja, stan = 'sgn' }: ZeStanu): readonly (readonly CzynnikMnoznika[])[] {
  const { psi } = TABELA_ODDZIALYWAN[dzialanie];

  if (stan === 'charakterystyczna') return [[zTablicy(1)], ...(psi ? [[zTablicy(psi.psi0)]] : [])];

  if (stan === 'quasiStala') return [psi ? [zTablicy(psi.psi2)] : [zTablicy(1)]];

  if (sytuacja === 'wyjatkowa') return [[zTablicy(1)], ...(psi ? [[zTablicy(psi.psi1)], [zTablicy(psi.psi2)]] : [])];

  if (dzialanie === 'G') return [[zParametru(p, 'gammaGsup')], [zParametru(p, 'gammaGinf')], [zParametru(p, 'ksi'), zParametru(p, 'gammaGsup')]];

  return psi ? [[zParametru(p, 'gammaQ')], [zTablicy(psi.psi0), zParametru(p, 'gammaQ')]] : [[zTablicy(1)]];
}

export function zCzegoMnoznik(p: ParametryKombinacji, dzialanie: IdOddzialywania, mnoznik: number, zeStanu: ZeStanu = {}): readonly CzynnikMnoznika[] | null {
  return mozliweMnozniki(p, dzialanie, zeStanu).find((czynniki) => Math.abs(czynniki.reduce((iloczyn, c) => iloczyn * c.wartosc, 1) - mnoznik) < 1e-9) ?? null;
}

function regulyStanu(model: WarunkiKombinacji, zestaw: Zestaw, stan: StanKombinacji): Regula[] {
  const { wersje } = zestaw;
  // Odchyłek pionu nie bierze się do użytkowalności, 5.2(3), więc tam zostaje wersja podstawowa.
  if (stan !== 'sgn') return osobnoNaDachu([{ ...REGULY_SGU[stan], wersja: wersje[0] }], zestaw);
  const podstawowe = regulySgn(model, zestaw);
  const reguly = (model.waga ?? JEDNAKOWA).flatMap((trwanie) => podstawowe.map((r) => ({ ...r, trwanie })));

  return wersje.length === 0 ? reguly : wersje.flatMap((wersja) => reguly.map((r) => ({ ...r, wersja })));
}

/** 6.10 z zestawem A. Osiadanie, które dociska podporę, pomijamy tak jak w nośności. */
const regulyRownowagi = ({ gammaQ }: ParametryKombinacji, zestaw: Zestaw): Regula[] => osobnoNaDachu([{
  wersja: zestaw.wersje[0],
  staleNiekorzystne: GAMMA_EQU.niekorzystne, staleKorzystne: GAMMA_EQU.korzystne, osiadanieKorzystne: 0,
  wiodace: () => gammaQ, towarzyszace: ({ psi0 }) => gammaQ * psi0, wyjatkowe: false, trwanie: BEZ_WAGI,
}], zestaw);

const SGU = { staleNiekorzystne: 1, staleKorzystne: 1, osiadanieKorzystne: 1, wyjatkowe: false, trwanie: BEZ_WAGI };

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
type Jednostka = { dzialanie: IdOddzialywania; warianty: number[][]; czesciami?: true; wersja?: string; naDachu?: NaDachu } & (
  | { rola: 'stale'; osiadanie: boolean }
  | { rola: 'zmienne'; grupa: GrupaZmienna; psi: Psi }
  | { rola: 'wyjatkowe' }
);

interface Zestaw {
  jednostki: Jednostka[];
  /** Grupy zmienne obecne w projekcie, kandydatki na wiodącą. */
  grupy: GrupaZmienna[];
  /** Wersje konstrukcji, pierwsza jest podstawowa. Pusta = jest jedna. */
  wersje: string[];
  szachownica: boolean;
  /** Które przypadki są lustrem poprzedniego. */
  lustra: boolean[];
  /** Zakresy momentu w policzonych już kierunkach, po jednym na jednostkę. Nie zależą od stanu, więc każdy kierunek liczymy raz. */
  kierunki: Map<string, Zakres[]>;
  /** To samo dla reakcji wszystkich podpór. */
  reakcje?: Zakres[];
}

/** Zestaw zależy tylko od przypadków i szachownicy, a pyta o niego każdy stan osobno. */
const zestawy = new WeakMap<readonly Przypadek[], Zestaw>();

function zbudujZestaw(model: WarunkiKombinacji, przypadki: readonly Przypadek[]): Zestaw {
  const { szachownica } = model.projekt.parametry;
  const gotowy = zestawy.get(przypadki);
  if (gotowy?.szachownica === szachownica) return gotowy;
  const zestaw = nowyZestaw(przypadki, szachownica);
  zestawy.set(przypadki, zestaw);
  return zestaw;
}

type OpisPrzypadku = Pick<Przypadek, 'idObciazenia' | 'dzialanie' | 'polozenie' | 'zwrot' | 'lustro' | 'grupa' | 'wersja' | 'osiadanie' | 'pozaDachem'>;

type NaKtorymDachu = Pick<OpisPrzypadku, 'dzialanie' | 'pozaDachem'>;

function naDachu({ dzialanie, pozaDachem }: NaKtorymDachu): NaDachu | null {
  if (dzialanie === NA_DACHU_OSOBNO.uzytkowe) return 'uzytkowe';
  const { grupa } = TABELA_ODDZIALYWAN[dzialanie];

  return !pozaDachem && NA_DACHU_OSOBNO.klimat.some((g) => g === grupa) ? 'klimat' : null;
}

function nowyZestaw(przypadki: readonly OpisPrzypadku[], szachownica: boolean): Zestaw {
  const osobne = new Map<string, number[]>();
  przypadki.forEach(({ wersja = '', grupa, idObciazenia, osiadanie = false }, k) => {
    const klucz = JSON.stringify([wersja, grupa === undefined ? 'obciazenie' : 'grupa', grupa ?? idObciazenia, osiadanie]);
    const lista = osobne.get(klucz);
    if (lista) lista.push(k);
    else osobne.set(klucz, [k]);
  });
  const jednostki = [...osobne.values()].flatMap((numery): Jednostka[] => {
    const { dzialanie, grupa: wykluczanie, osiadanie = false, wersja } = przypadki[numery[0]!]!;
    const oddzialywanie = TABELA_ODDZIALYWAN[dzialanie];
    const przejazd = numery.some((k) => przypadki[k]!.polozenie !== null);
    const wDwieStrony = !przejazd && numery.some((k) => przypadki[k]!.zwrot === -1);
    const zwrot = (z: 1 | -1) => numery.filter((k) => przypadki[k]!.zwrot === z);
    const warianty = wykluczanie !== undefined ? wCalosci(przypadki, numery) : przejazd ? numery.map((k) => [k]) : wDwieStrony ? [zwrot(1), zwrot(-1)] : [numery];
    const [dach, ...inne] = new Set(numery.map((k) => naDachu(przypadki[k]!)));
    const wspolne = { dzialanie, warianty, ...(wersja !== undefined && { wersja }), ...(dach && inne.length === 0 && { naDachu: dach }) };
    switch (oddzialywanie.grupa) {
      case 'stale':
        return [{ rola: 'stale', osiadanie, ...wspolne }];
      case 'wyjatkowe':
        return [{ rola: 'wyjatkowe', ...wspolne }];
      case 'uzytkowe':
      case 'suwnica':
      case 'snieg':
      case 'wiatr':
      case 'temperatura': {
        const zmienna = { rola: 'zmienne', grupa: oddzialywanie.grupa, psi: oddzialywanie.psi } as const;
        // Przy szachownicy każde przęsło jest osobną jednostką, inaczej obciążenie działa w całości albo wcale.
        if (wykluczanie === undefined && wDwieStrony) return [{ ...zmienna, ...wspolne, ...(szachownica && { czesciami: true }) }];
        const osobno = szachownica && !przejazd && wykluczanie === undefined;
        return osobno ? numery.map((k) => ({ ...zmienna, ...wspolne, warianty: [[k]] })) : [{ ...zmienna, ...wspolne }];
      }
      default:
        return oddzialywanie satisfies never;
    }
  });
  return {
    jednostki, grupy: [...new Set(jednostki.flatMap((j) => (j.rola === 'zmienne' ? [j.grupa] : [])))], wersje: [...new Set(przypadki.flatMap((p) => p.wersja ?? []))],
    szachownica, lustra: przypadki.map((p) => p.lustro === true), kierunki: new Map(),
  };
}

/** Każdy schemat grupy, a w nim każdy zwrot i każde ustawienie pojazdu, to jeden wariant z całym swoim obciążeniem. */
function wCalosci(przypadki: readonly OpisPrzypadku[], numery: readonly number[]): number[][] {
  const warianty = new Map<string, number[]>();
  for (const k of numery) {
    const { idObciazenia, zwrot = 1, polozenie } = przypadki[k]!;
    const klucz = JSON.stringify([idObciazenia, zwrot, polozenie]);
    const lista = warianty.get(klucz);
    if (lista) lista.push(k);
    else warianty.set(klucz, [k]);
  }
  return [...warianty.values()];
}

/** Czy reguła dotyczy innej wersji konstrukcji albo krótszych obciążeń nie bierze. */
const pozaRegula = (j: Jednostka, r: Regula): boolean => (j.wersja !== undefined && j.wersja !== r.wersja) || (r.pomija !== undefined && j.naDachu === r.pomija) || !nalezyDoGrupy(r.trwanie, j.dzialanie);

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
  waga: number;
  zyski: Float64Array;
}

const wLiczbach = ({ jednostki, grupy }: Zestaw, r: Regula): RegulaWLiczbach => {
  const w: RegulaWLiczbach = {
    niekorzystny: new Float64Array(jednostki.length), korzystny: new Float64Array(jednostki.length), wiodacy: new Float64Array(jednostki.length),
    grupa: new Int8Array(jednostki.length).fill(-1), wyjatkowe: r.wyjatkowe, waga: r.trwanie.waga, zyski: new Float64Array(grupy.length),
  };
  jednostki.forEach((j, k) => {
    // Zera we wszystkich mnożnikach znaczą, że jednostki w tej regule nie ma.
    if (pozaRegula(j, r)) return;
    if (j.rola === 'stale') [w.niekorzystny[k], w.korzystny[k]] = [r.staleNiekorzystne, j.osiadanie ? r.osiadanieKorzystne : r.staleKorzystne];
    else if (j.rola === 'wyjatkowe') w.grupa[k] = -2;
    else {
      const c = r.towarzyszace(j.psi);
      [w.niekorzystny[k], w.wiodacy[k], w.grupa[k]] = [c, r.wiodace(j.psi) - c, grupy.indexOf(j.grupa)];
    }
  });
  return w;
};

function najgorszaWLiczbach({ niekorzystny, korzystny, wiodacy, grupa, wyjatkowe, waga, zyski }: RegulaWLiczbach, skutki: Float64Array): number {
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
  return waga * (najWyjatkowe > -Infinity ? suma + najWyjatkowe : suma);
}

/** Najmniejszy i największy skutek w każdym miejscu, każdy z własnego układu. @param skutki po jednej tablicy na przypadek */
const zakresWLiczbach = ({ jednostki }: Zestaw, reguly: readonly RegulaWLiczbach[], skutki: readonly Tablica[]): Zakres =>
  zlozZakresy(jednostki.map((j) => zakresJednostki(skutki, j)), reguly);

/** Zakres momentu w kierunku ukośnym, `cos·M + sin·M_bok`. */
function zKierunku(zestaw: Zestaw, reguly: readonly RegulaWLiczbach[], przypadki: readonly Przypadek[], cos: number, sin: number): Zakres {
  policzKierunki(zestaw, przypadki, [[cos, sin]]);
  return zlozZakresy(zestaw.kierunki.get(`${cos}/${sin}`)!, reguly);
}

/** Zakresy we wszystkich podanych kierunkach naraz, bo każde ustawienie pojazdu wystarczy wtedy przeczytać raz. */
function policzKierunki({ jednostki, kierunki, lustra }: Zestaw, przypadki: readonly Przypadek[], lista: readonly (readonly [cos: number, sin: number])[]): void {
  const nowe = lista.filter(([cos, sin]) => !kierunki.has(`${cos}/${sin}`));
  if (nowe.length === 0) return;
  const M = przypadki.map((p) => p.sily.M);
  const B = przypadki.map((p) => p.sily.bok?.M) as Tablica[];
  const wJednostkach = jednostki.map((j) => (nowe.length === 1 && nowe[0]![1] === 0 && nowe[0]![0] === 1 ? [zakresJednostki(M, j)] : zakresyUkosne({ M, B, lustra }, nowe, j)));
  nowe.forEach(([cos, sin], k) => kierunki.set(`${cos}/${sin}`, wJednostkach.map((z) => z[k]!)));
}

function zlozZakresy(zakresy: readonly Zakres[], reguly: readonly RegulaWLiczbach[]): Zakres {
  const n = zakresy[0]!.min.length;
  const min = new Float64Array(n);
  const max = new Float64Array(n);
  const wMiejscu = new Float64Array(zakresy.length);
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
function najgorszyUklad(zestaw: Zestaw, reguly: readonly Regula[], skutki: ArrayLike<number>): NajgorszyUklad {
  const dzialajace = zestaw.jednostki.map((j) => j.warianty.reduce((a, b) => (sumaWariantu(j, b, skutki) > sumaWariantu(j, a, skutki) ? b : a)));
  const wMiejscu = Float64Array.from(dzialajace, (w, k) => sumaWariantu(zestaw.jednostki[k]!, w, skutki));
  const regula = reguly.reduce((a, b) => (najgorsza(zestaw, b, wMiejscu) > najgorsza(zestaw, a, wMiejscu) ? b : a));
  const mnoznikiJednostek = new Float64Array(zestaw.jednostki.length);
  const skutek = najgorsza(zestaw, regula, wMiejscu, mnoznikiJednostek);
  const mnozniki = new Float64Array(skutki.length);
  dzialajace.forEach((wariant, j) => { for (const k of wariant) if (dziala(zestaw.jednostki[j]!, skutki[k]!)) mnozniki[k] = mnoznikiJednostek[j]!; });
  return { skutek, mnozniki, trwanie: regula.trwanie };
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
  // Przejazd z siłami w bok w obie strony ma tę samą tablicę zginania w pionie dwa razy z rzędu.
  const sumy = warianty.map((w) => sumaPrzypadkow(w.map((k) => skutki[k]!))).filter((t, k, wszystkie) => k === 0 || t !== wszystkie[k - 1]);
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

/** To samo co `zakresJednostki` dla `cos·M + sin·B` w kilku kierunkach, ale przejazd nie zostawia po sobie osobnej tablicy na każde położenie. */
function zakresyUkosne(
  { M, B, lustra }: { M: readonly Tablica[]; B: readonly Tablica[]; lustra: readonly boolean[] }, kierunki: readonly (readonly [number, number])[], j: Jednostka,
): Zakres[] {
  const { warianty } = j;
  if (j.czesciami || warianty.some((w) => w.length !== 1)) {
    const uzyte = new Set(warianty.flat());
    return kierunki.map(([cos, sin]) => zakresJednostki(M.map((m, k) => (uzyte.has(k) ? m.map((v, i) => cos * v + sin * B[k]![i]!) : m)), j));
  }
  const pierwszy = warianty[0]![0]!;
  const zakresy = kierunki.map(([cos, sin]): Zakres => {
    const min = M[pierwszy]!.map((v, i) => cos * v + sin * B[pierwszy]![i]!);
    return { min, max: warianty.length === 1 ? min : min.slice() };
  });
  if (warianty.length === 1) return zakresy;
  for (let nr = 0; nr < warianty.length; nr++) {
    const k = warianty[nr]![0]!;
    const para = nr + 1 < warianty.length && lustra[k + 1] === true;
    if (para) nr++;
    // To samo ustawienie pojazdu widziane zza osi ma te same tablice.
    const [byloM, byloB] = para ? [M[k - 2], B[k - 2]] : [M[k - 1], B[k - 1]];
    if (nr > (para ? 1 : 0) && byloM === M[k] && byloB === B[k]) continue;
    for (let q = 0; q < kierunki.length; q++) {
      const { min, max } = zakresy[q]!;
      if (para) rozszerzPara(min, max, M[k]!, B[k]!, kierunki[q]![0], kierunki[q]![1]);
      else rozszerz(min, max, M[k]!, B[k]!, kierunki[q]![0], kierunki[q]![1]);
    }
  }
  return zakresy;
}

function rozszerz(min: Tablica, max: Tablica, M: Tablica, B: Tablica, cos: number, sin: number): void {
  for (let i = 0; i < min.length; i++) {
    const v = cos * M[i]! + sin * B[i]!;
    if (v < min[i]!) min[i] = v;
    if (v > max[i]!) max[i] = v;
  }
}

/** To samo naraz dla `B` i dla `-B`. */
function rozszerzPara(min: Tablica, max: Tablica, M: Tablica, B: Tablica, cos: number, sin: number): void {
  for (let i = 0; i < min.length; i++) {
    const pion = cos * M[i]!;
    const bok = Math.abs(sin * B[i]!);
    if (pion - bok < min[i]!) min[i] = pion - bok;
    if (pion + bok > max[i]!) max[i] = pion + bok;
  }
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
    if (pozaRegula(j, r)) continue;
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
        if (j.rola === 'zmienne' && j.grupa === wiodaca && skutki[k]! >= prog && !pozaRegula(j, r)) mnozniki[k] = r.wiodace(j.psi);
      });
    }
  }
  if (wyjatkowe >= 0) {
    suma += skutki[wyjatkowe]!;
    if (mnozniki) mnozniki[wyjatkowe] = 1;
  }
  return r.trwanie.waga * suma;
}
