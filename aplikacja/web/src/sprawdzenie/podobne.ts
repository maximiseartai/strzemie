/**
 * Szuka belek z laboratoriów podobnych do belki użytkownika.
 *
 * Najpierw wirtualna próba mówi, jak i gdzie belka się zniszczy. Porównujemy ją tylko z belkami zniszczonymi w ten sam sposób,
 * a cechy bierzemy z tego miejsca. Belka jest podobna, gdy żadna cecha nie różni się bardziej niż o swoją krotność z `NAJWYZEJ`.
 */
import { nosnoscProby, type Analiza, type Model } from '@strzemie/silnik';
import type { BelkaZbadana, Cechy, IdGrupy } from './typy.ts';
import { element, klucze, wymagane } from '@strzemie/silnik/krotki';

export type Sposob = 'zginanie' | 'scinanie' | 'skrecanie';
export type Cecha = keyof Cechy;

/**
 * Ile razy cecha może być większa albo mniejsza. Szerokość prawie nie zmienia naprężeń, więc wolno jej więcej,
 * a wysokość zmienia wytrzymałość na ścinanie (efekt skali), więc mniej.
 */
const NAJWYZEJ: Record<Sposob, Partial<Record<Cecha, number>>> = {
  zginanie: { b: 2.5, d: 1.75, fc: 1.5, ro: 1.5, ad: 2 },
  scinanie: { b: 2.5, d: 1.5, fc: 1.5, ro: 1.5, ad: 1.5, row: 2 },
  skrecanie: { b: 1.75, h: 1.75, fc: 1.5, ro: 1.75, row: 1.75 },
};

/** Tyle belek pokazujemy, każdą z innego badania, bo belki jednej serii są prawie bliźniacze i nie potwierdzają się nawzajem. */
const ILE = 5;

export interface Podobna { belka: BelkaZbadana; odleglosc: number }

export type Podobienstwo =
  | { stan: 'sa'; sposob: Sposob; cechy: Cechy; podobne: Podobna[]; od: number; do: number }
  /** Najbliższa belka i cecha, która odbiega w niej najbardziej. */
  | { stan: 'brak'; powod: 'cecha'; sposob: Sposob; cechy: Cechy; najblizsza: BelkaZbadana; cecha: Cecha }
  | { stan: 'brak'; powod: 'ksztalt' }
  | { stan: 'brak'; powod: 'zlozone' }
  | { stan: 'brak'; powod: 'proba'; opis: string };

const roznica = (b: BelkaZbadana): number => b.model / b.zmierzone - 1;

const GRUPY: Record<Sposob, (maStrzemiona: boolean) => IdGrupy> = {
  zginanie: () => 'zginanie',
  scinanie: (maStrzemiona) => (maStrzemiona ? 'scinanieZeStrzemionami' : 'scinanieBezStrzemion'),
  skrecanie: () => 'skrecanie',
};

/** Jak daleko od siebie leżą dwie belki: 1 = cecha na granicy podobieństwa. Cechy, których źródło nie podaje, nie liczą się. */
function odleglosci(sposob: Sposob, a: Cechy, b: Cechy): [Cecha, number][] {
  const najwyzej = NAJWYZEJ[sposob];

  return klucze(najwyzej).flatMap((cecha): [Cecha, number][] => {
    const ile = najwyzej[cecha];

    if (ile === undefined) return [];
    const [x, y] = [a[cecha], b[cecha]];
    if (x === undefined || y === undefined || (x === 0 && y === 0)) return [];
    return [[cecha, Math.abs(Math.log(x / y)) / Math.log(ile)]];
  });
}

const najdalsza = (o: [Cecha, number][]): [Cecha, number] => o.reduce((a, b) => (b[1] > a[1] ? b : a));

export function znajdzPodobne(sposob: Sposob, cechy: Cechy, belki: readonly BelkaZbadana[]): Podobienstwo {
  const grupa = GRUPY[sposob](cechy.row > 0);
  const kandydaci = belki
    .filter((b) => b.grupa === grupa && (b.cechy.row > 0) === (cechy.row > 0))
    .map((belka) => {
      const o = odleglosci(sposob, cechy, belka.cechy);
      return { belka, najgorsza: najdalsza(o), odleglosc: Math.sqrt(o.reduce((s, [, v]) => s + v * v, 0) / o.length) };
    })
    .sort((a, b) => a.odleglosc - b.odleglosc);
  const serie = new Set<string>();
  const podobne = kandydaci.filter(({ belka, najgorsza }) => {
    if (najgorsza[1] > 1 || serie.has(belka.seria)) return false;
    serie.add(belka.seria);
    return true;
  }).slice(0, ILE).map(({ belka, odleglosc }) => ({ belka, odleglosc }));
  if (podobne.length === 0) {
    const { belka, najgorsza: [cecha] } = kandydaci.reduce((a, b) => (b.najgorsza[1] < a.najgorsza[1] ? b : a));
    return { stan: 'brak', powod: 'cecha', sposob, cechy, najblizsza: belka, cecha };
  }
  const r = podobne.map((p) => roznica(p.belka));
  return { stan: 'sa', sposob, cechy, podobne, od: Math.min(...r), do: Math.max(...r) };
}

/** Największa wartość bez znaku na odcinku stacji. */
const najwieksza = (t: Float64Array, od = 0, do_ = t.length): number => t.subarray(od, do_).reduce((m, v) => Math.max(m, Math.abs(v)), 0);

/**
 * Stosunek M / V na odcinku wokół stacji `i`, na którym siła poprzeczna nie zmienia znaku. W laboratorium to odległość siły od podpory.
 * W miejscu największego momentu siła poprzeczna jest zerowa, więc bierzemy najbliższy odcinek, na którym działa. NaN = nie działa nigdzie.
 */
function odcinekScinania({ M, V }: { M: Float64Array; V: Float64Array }, i: number): number {
  const prog = 1e-6 * najwieksza(V);
  const dziala = (k: number) => Math.abs(V[k] ?? 0) > prog;
  const obok = V.findIndex((_, k) => dziala(i - k) || dziala(i + k));
  if (obok < 0) return Number.NaN;
  const srodek = dziala(i - obok) ? i - obok : i + obok;
  const swoj = (k: number) => dziala(k) && element(V, k) * element(V, srodek) > 0;
  let [od, do_] = [srodek, srodek + 1];
  while (swoj(od - 1)) od--;
  while (swoj(do_)) do_++;
  return najwieksza(M, od, do_) / najwieksza(V, od, do_);
}

/** Sposób zniszczenia i cechy bieżącej belki albo powód, dla którego nie ma jej z czym porównać. */
export function cechyBelki(model: Model, { stany: { teraz: { sily } } }: Analiza): { sposob: Sposob; cechy: Cechy } | Extract<Podobienstwo, { stan: 'brak' }> {
  const { przekroj } = model.projekt;
  // Wszystkie zbadane belki, które mamy, są prostokątne.
  if (przekroj.ksztalt !== 'prostokat') return { stan: 'brak', powod: 'ksztalt' };
  const proba = nosnoscProby(model, { materialy: 'srednie' });
  if (!proba.ok) return { stan: 'brak', powod: 'proba', opis: proba.powod };
  const { b, h } = przekroj;
  const { zniszczenie: z } = proba;
  const x = z.rodzaj === 'rysaUkosna' ? z.xSrodka : z.x;
  const i = model.x.reduce((n, v, k) => (Math.abs(v - x) < Math.abs(wymagane(model.x[n], 'wartość') - x) ? k : n), 0);
  const { prety, strzemiona } = wymagane(model.sekcje[wymagane(model.sekcjaStacji[i], 'sekcja stacji')], 'sekcja');
  const pole = (lista: typeof prety) => lista.reduce((s, p) => s + p.As, 0);
  const wspolne = { b, h, fc: model.beton.fcm };
  if (z.rodzaj === 'rysaSpiralna') {
    const T = najwieksza(sily.T);
    if (najwieksza(sily.M) > T / 4 || (najwieksza(sily.V) * b) / 1000 > T / 4) return { stan: 'brak', powod: 'zlozone' };
    return { sposob: 'skrecanie', cechy: { ...wspolne, ro: (100 * pole(prety)) / (b * h), row: strzemiona ? (100 * strzemiona.Asw1) / (b * strzemiona.rozstaw) : 0 } };
  }
  const rozciagane = prety.filter((p) => (z.strona === 'dol' ? p.y < h / 2 : p.y > h / 2));
  const As = pole(rozciagane);
  if (As === 0) return { stan: 'brak', powod: 'proba', opis: 'Belka nie ma prętów tam, gdzie pęka.' };
  const y = rozciagane.reduce((s, p) => s + p.As * p.y, 0) / As;
  const d = z.strona === 'dol' ? h - y : y;
  const a = 1000 * odcinekScinania(sily, i);
  return {
    sposob: z.rodzaj === 'rysaUkosna' ? 'scinanie' : 'zginanie',
    cechy: {
      ...wspolne, d, ro: (100 * As) / (b * d), ...(Number.isNaN(a) ? {} : { ad: a / d }),
      row: strzemiona ? (100 * strzemiona.Asw) / (b * strzemiona.rozstaw) : 0,
    },
  };
}

export function podobneBelki(model: Model, analiza: Analiza, belki: readonly BelkaZbadana[]): Podobienstwo {
  const w = cechyBelki(model, analiza);
  return 'stan' in w ? w : znajdzPodobne(w.sposob, w.cechy, belki);
}
