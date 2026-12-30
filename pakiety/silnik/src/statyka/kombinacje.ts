/**
 * Kombinacje obciążeń wg PN-EN 1990.
 *
 * Każda reguła (6.10, 6.10a, 6.14b...) to zestaw mnożników. Jedna funkcja `najgorsza` składa z nich największy skutek
 * w jednym przekroju, więc obwiednia i konkretna kombinacja pokazywana użytkownikowi nie mogą się rozjechać.
 */
import { TABELA_ODDZIALYWAN, type GrupaZmienna, type Psi } from '../dane/oddzialywania.ts';
import type { Model } from '../model.ts';
import type { Parametry } from '../schemat.ts';
import type { IdStanu, Obwiednia, SilyWewnetrzne, Tablica } from '../wyniki.ts';
import { ID_OSIADANIA, type Przypadek, type StanSprezysty } from './belka.ts';

/** Obwiednia nośności: najbardziej niekorzystny skutek osobno w każdej stacji i dla każdej siły. */
export function obwiedniaSgn(model: Model, przypadki: readonly Przypadek[]): Obwiednia {
  const zestaw = zbudujZestaw(model, przypadki);
  const reguly = regulySgn(model.projekt.parametry, zestaw);
  const skladowa = (sila: keyof SilyWewnetrzne): [min: Tablica, max: Tablica] => {
    const zakresy = zestaw.jednostki.map((j) => zakresSkutku(przypadki, j, sila));
    const min = new Float64Array(model.x.length);
    const max = new Float64Array(model.x.length);
    const skutki = new Float64Array(zestaw.jednostki.length);
    const skrajny = () => reguly.reduce((m, r) => Math.max(m, najgorsza(zestaw, r, skutki)), -Infinity);
    for (let i = 0; i < max.length; i++) {
      zakresy.forEach((z, j) => { skutki[j] = z.max[i]!; });
      max[i] = skrajny();
      zakresy.forEach((z, j) => { skutki[j] = -z.min[i]!; });
      min[i] = -skrajny();
    }
    return [min, max];
  };
  const [Mmin, Mmax] = skladowa('M');
  const [Vmin, Vmax] = skladowa('V');
  const [Tmin, Tmax] = skladowa('T');
  return { Mmin, Mmax, Vmin, Vmax, Tmin, Tmax };
}

/**
 * Mnożnik każdego przypadku w jednym, konkretnym stanie.
 * `teraz` to obciążenia tak, jak je położono. Pozostałe stany to ta kombinacja, która daje największy bezwzględny moment
 * na belce. Obciążenie bez wpływu na ten moment (np. skręcające) zostaje w kombinacji.
 */
export function wspolczynnikiStanu(model: Model, przypadki: readonly Przypadek[], stan: IdStanu): Float64Array {
  if (stan === 'teraz') return Float64Array.from(przypadki, (p) => (p.polozenie === null ? 1 : 0));

  const zestaw = zbudujZestaw(model, przypadki);
  const reguly = stan === 'sgn' ? regulySgn(model.projekt.parametry, zestaw) : [REGULY_SGU[stan]];
  const zakresy = zestaw.jednostki.map((j) => zakresSkutku(przypadki, j, 'M'));
  const skutki = new Float64Array(zestaw.jednostki.length);
  const ustawSkutki = (i: number, znak: number) => {
    zakresy.forEach((z, j) => { skutki[j] = znak > 0 ? z.max[i]! : -z.min[i]!; });
  };

  let miarodajna = { M: -Infinity, i: 0, znak: 1, regula: reguly[0]! };
  for (let i = 0; i < model.x.length; i++) {
    for (const znak of [1, -1]) {
      ustawSkutki(i, znak);
      for (const regula of reguly) {
        const M = najgorsza(zestaw, regula, skutki);
        // Próg trzyma ten sam przekrój, gdy dwa symetryczne różnią się tylko zaokrągleniem.
        if (M - miarodajna.M > 1e-9 * Math.abs(M)) miarodajna = { M, i, znak, regula };
      }
    }
  }

  const { i, znak, regula } = miarodajna;
  const mnoznikiJednostek = new Float64Array(zestaw.jednostki.length);
  ustawSkutki(i, znak);
  najgorsza(zestaw, regula, skutki, mnoznikiJednostek);
  const wynik = new Float64Array(przypadki.length);
  zestaw.jednostki.forEach((jednostka, j) => {
    const skutek = (wariant: number[]) => znak * wariant.reduce((s, k) => s + przypadki[k]!.sily.M[i]!, 0);
    const dzialajacy = jednostka.warianty.reduce((a, b) => (skutek(b) > skutek(a) ? b : a));
    for (const k of dzialajacy) wynik[k] = mnoznikiJednostek[j]!;
  });
  return wynik;
}

export function zlozStan(przypadki: readonly Przypadek[], wspolczynniki: ArrayLike<number>): StanSprezysty {
  const n = przypadki[0]?.ugiecie.length ?? 0;
  const stan: StanSprezysty = {
    sily: { M: new Float64Array(n), V: new Float64Array(n), T: new Float64Array(n) },
    ugiecie: new Float64Array(n),
    reakcje: (przypadki[0]?.reakcje ?? []).map((r) => ({ ...r, R: 0, M: 0, T: 0 })),
  };
  przypadki.forEach((p, k) => {
    const c = wspolczynniki[k]!;
    if (c === 0) return;
    for (const [suma, skladnik] of [
      [stan.sily.M, p.sily.M], [stan.sily.V, p.sily.V], [stan.sily.T, p.sily.T], [stan.ugiecie, p.ugiecie],
    ] as const) {
      for (let i = 0; i < n; i++) suma[i]! += c * skladnik[i]!;
    }
    stan.reakcje.forEach((r, i) => {
      const { R, M, T } = p.reakcje[i]!;
      r.R += c * R;
      r.M += c * M;
      r.T += c * T;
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

const SGU = { staleNiekorzystne: 1, staleKorzystne: 1, osiadanieKorzystne: 1, wyjatkowe: false };

const REGULY_SGU: Record<Exclude<IdStanu, 'teraz' | 'sgn'>, Regula> = {
  /** 6.14b */
  charakterystyczna: { ...SGU, wiodace: () => 1, towarzyszace: ({ psi0 }) => psi0 },
  /** 6.16b */
  quasiStala: { ...SGU, wiodace: ({ psi2 }) => psi2, towarzyszace: ({ psi2 }) => psi2 },
};

// --- Zestaw ---

/** Część obciążenia, o której kombinacja decyduje osobno. Działa jeden z wariantów, a wariant to przypadki działające razem. */
type Jednostka = { warianty: number[][] } & (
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
    const warianty = przejazd ? numery.map((k) => [k]) : [numery];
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
        const osobno = model.projekt.parametry.szachownica && !przejazd;
        return (osobno ? numery.map((k) => [[k]]) : [warianty]).map((w) => ({ rola: 'zmienne', grupa, psi, warianty: w }));
      }
      default:
        return oddzialywanie satisfies never;
    }
  });
  return { jednostki, grupy: [...new Set(jednostki.flatMap((j) => (j.rola === 'zmienne' ? [j.grupa] : [])))] };
}

/** Największy i najmniejszy skutek jednostki w każdej stacji, po wszystkich wariantach. */
function zakresSkutku(przypadki: readonly Przypadek[], { warianty }: Jednostka, sila: keyof SilyWewnetrzne): { min: Tablica; max: Tablica } {
  const sumy = warianty.map((w) => sumaPrzypadkow(w.map((k) => przypadki[k]!.sily[sila])));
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
