/** Siły jako tabela: wspólna postać wyników z SAF, Robota, Soldisa i ze schowka. Znaki i jednostki są nasze. */
import { policzUklad, przedzialyPreta, stanKombinacji, wartosc, wykresPreta, type Policzony, type Stan, type Uklad, type Wielkosc } from '@strzemie/uklady';

export const WIELKOSCI_SIL = ['N', 'V', 'M', 'T', 'Vbok', 'Mbok'] as const satisfies readonly Wielkosc[];
export type WielkoscSily = (typeof WIELKOSCI_SIL)[number];

/** Brak wielkości = program jej nie podał. To nie jest zero. W miejscu skoku są dwa wiersze: pierwszy z lewej, drugi z prawej. */
export interface WierszSil extends Partial<Record<WielkoscSily, number>> {
  /** Nazwa pręta z tamtego programu. Może to być ciąg kilku naszych prętów. */
  pret: string;
  /** Przypadek albo kombinacja. */
  przypadek: string;
  /** m od początku pręta. */
  x: number;
}

/** Siły w każdym pręcie i przypadku. @param gestosc na ile części dzielimy odcinek między obciążeniami */
export function silyUkladu(wynik: Policzony, gestosc = 4): WierszSil[] {
  const { prety, przypadki } = wynik.model.uklad;
  return przypadki.flatMap((c, k) => prety.flatMap((p, nr) => {
    const { x, sily } = wykresPreta(wynik, wynik.stany[k]!, nr, gestosc);
    return Array.from(x, (v, i): WierszSil => ({
      pret: p.id, przypadek: c.id, x: v, N: sily.N[i]!, V: sily.V[i]!, M: sily.M[i]!, T: sily.T[i]!, Vbok: sily.bok.V[i]!, Mbok: sily.bok.M[i]!,
    }));
  }));
}

/** Która wielkość z obcego programu zgadza się z naszą, a która nie. */
export interface Zgodnosc {
  wielkosc: WielkoscSily;
  /** Największa różnica względem największej siły tego rodzaju (albo momentu razy metr), 0,01 = 1%. */
  roznica: number;
  /** Tyle samo co do wartości, tylko z odwrotnym znakiem. Tamten program inaczej umawia się co do strony. */
  odwrotnyZnak: boolean;
  gdzie: WierszSil;
}

/**
 * Liczy ten sam układ naszym silnikiem i porównuje z tabelą. To jest dowód, że osie, znaki i jednostki przeszły dobrze, a nie wiara w opis
 * formatu. @param czesci obcy pręt to ciąg naszych prętów. Brak wpisu = ten sam pręt.
 */
export function sprawdzSily(uklad: Uklad, sily: readonly WierszSil[], czesci: ReadonlyMap<string, readonly string[]> = new Map()): Zgodnosc[] | null {
  const wynik = policzUklad(uklad);
  if (!wynik.ok) return null;
  const { numerPreta, prety } = wynik.model;
  const stany = new Map<string, Stan>([
    ...uklad.przypadki.map((c, k) => [c.id, wynik.stany[k]!] as const), ...(uklad.kombinacje ?? []).map((k) => [k.id, stanKombinacji(wynik, k.id)] as const),
  ]);
  const zebrane = new Map<WielkoscSily, { ich: number; nasze: readonly [number, number]; w: WierszSil }[]>(WIELKOSCI_SIL.map((q) => [q, []]));
  for (const w of sily) {
    const stan = stany.get(w.przypadek);
    const ciag = czesci.get(w.pret) ?? [w.pret];
    if (!stan || !ciag.every((id) => numerPreta.has(id))) continue;
    let [od, k] = [0, 0];
    while (k < ciag.length - 1 && w.x > od + prety[numerPreta.get(ciag[k]!)!]!.L + 1e-9) od += prety[numerPreta.get(ciag[k++]!)!]!.L;
    for (const q of WIELKOSCI_SIL) {
      const ich = w[q];
      if (ich !== undefined) zebrane.get(q)!.push({ ich, nasze: zObuStron(wynik, stan, ciag.slice(k).map((id) => numerPreta.get(id)!), w.x - od, q), w });
    }
  }
  const najwieksza = (qs: readonly WielkoscSily[]) => qs.flatMap((q) => zebrane.get(q)!).reduce((m, { ich, nasze }) => Math.max(m, Math.abs(ich), Math.abs(nasze[0])), 0);
  const [F, M] = [najwieksza(['N', 'V', 'Vbok']), najwieksza(['M', 'T', 'Mbok'])];
  return WIELKOSCI_SIL.flatMap((wielkosc): Zgodnosc[] => {
    const lista = zebrane.get(wielkosc)!;
    if (lista.length === 0) return [];
    // Siły w belce bez obciążeń są zerem, więc skala bierze się też z drugiego rodzaju wielkości.
    const skala = Math.max(wielkosc === 'N' || wielkosc.startsWith('V') ? F : M, 1e-3 * Math.max(F, M), 1e-12);
    const zeZnakiem = (znak: 1 | -1) => lista.map(({ ich, nasze, w }) => ({ r: Math.min(...nasze.map((n) => Math.abs(znak * ich - n))) / skala, w })).reduce((a, b) => (b.r > a.r ? b : a));
    const [zwykle, odwrotne] = [zeZnakiem(1), zeZnakiem(-1)];
    const odwrotnyZnak = zwykle.r > 0.01 && odwrotne.r < 0.1 * zwykle.r;
    const { r, w } = odwrotnyZnak ? odwrotne : zwykle;
    return [{ wielkosc, roznica: r, odwrotnyZnak, gdzie: w }];
  });
}

/** Wartość tuż przed miejscem x i tuż za nim. Różnią się tylko tam, gdzie coś skacze. */
function zObuStron(wynik: Policzony, stan: Stan, numery: readonly number[], x: number, q: WielkoscSily): [number, number] {
  const czesci = przedzialyPreta(wynik, stan, numery[0]!, q);
  const BLISKO = 1e-7;
  const lewa = czesci.find((p) => x <= p.do + BLISKO) ?? czesci.at(-1)!;
  const naKoncu = x >= czesci.at(-1)!.do - BLISKO;
  const nastepny = naKoncu && numery.length > 1 ? przedzialyPreta(wynik, stan, numery[1]!, q)[0]! : null;
  const prawa = czesci.findLast((p) => x >= p.od - BLISKO) ?? czesci[0]!;
  return [wartosc(lewa.a, x - lewa.od), nastepny ? wartosc(nastepny.a, 0) : wartosc(prawa.a, x - prawa.od)];
}
