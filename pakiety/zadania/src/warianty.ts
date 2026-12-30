/**
 * Warianty: wszystkie kombinacje w kolejności z ziarna, a z nich po kolei te, które spełniają warunki. Numer na liście to miejsce w tej
 * kolejce, więc nikt nie ma tego samego, a następna grupa bierze dalsze numery.
 */
import type { PowodOdrzucenia, Wyniki } from './element.ts';
import { ELEMENTY, type DaneElementu } from './elementy.ts';
import { ileKombinacji, wartosciParametru, wielkosciZadania, type Zadanie } from './format.ts';
import { wstaw } from './sciezki.ts';
import { BladWzoru, type Wartosc } from './wzor.ts';

export interface Wariant {
  numer: number;
  parametry: Record<string, Wartosc>;
  dane: DaneElementu;
  wyniki: Readonly<Wyniki>;
}

export interface Kolejka {
  readonly warianty: readonly Wariant[];
  /** Wszystkich kombinacji zakresów. */
  readonly kombinacji: number;
  readonly sprawdzonych: number;
  readonly odrzucone: Readonly<Record<PowodOdrzucenia, number>>;
  /** Prawda, gdy dalej nic już nie ma. */
  readonly koniec: boolean;
  /** Dolicza do tego numeru albo do końca kombinacji. */
  doNumeru(numer: number): void;
}

/** Tyle odrzuconych z rzędu znaczy, że zakresy są nie do użycia. Bez tego miliard złych kombinacji zawiesiłby program. */
const NAJWIECEJ_Z_RZEDU = 1500;

/** Mulberry32: krótki generator, który z tego samego ziarna daje te same liczby w każdej przeglądarce. */
function losowe(ziarno: number): () => number {
  let s = ziarno;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Tasowanie Fishera i Yatesa po jednej karcie. Pamięta tylko karty już przełożone, więc działa od razu także przy miliardzie kombinacji. */
function* potasowane(ile: number, ziarno: number): Generator<number, void> {
  const los = losowe(ziarno);
  const przelozone = new Map<number, number>();
  for (let i = 0; i < ile; i++) {
    const j = i + Math.floor(los() * (ile - i));
    yield przelozone.get(j) ?? j;
    przelozone.set(j, przelozone.get(i) ?? i);
    przelozone.delete(i);
  }
}

export function kolejka(zadanie: Zadanie): Kolejka {
  const element = ELEMENTY[zadanie.element];
  // Kolejność zmiennych w pliku nic nie znaczy, więc przepisanie pliku innym programem nie zmienia wariantów.
  const osie = Object.keys(zadanie.parametry).sort().map((s) => ({ s, wartosci: wartosciParametru(zadanie.parametry[s]!) }));
  const kombinacji = ileKombinacji(zadanie.parametry);
  const kolej = potasowane(kombinacji, zadanie.ziarno);
  const zmieniane = Object.keys(zadanie.dane).sort();
  // Pytania nie mają wpływu na kolejkę: dopisane po rozdaniu kartek nie mogą zmienić numerów.
  const wielkosci = wielkosciZadania(zadanie).map((w) => w.id);
  const wydane = new Set<string>();
  const warianty: Wariant[] = [];
  const odrzucone: Record<PowodOdrzucenia, number> = { dane: 0, uklad: 0, mechanizm: 0, zbrojenie: 0, warunek: 0 };
  let [sprawdzonych, zRzedu, koniec] = [0, 0, false];

  /** Powód odrzucenia, `null` = ta sama belka już była. */
  const sprobuj = (nr: number): PowodOdrzucenia | Omit<Wariant, 'numer'> | null => {
    const parametry: Record<string, Wartosc> = {};
    let reszta = nr;
    for (const { s, wartosci } of osie) {
      parametry[s] = wartosci[reszta % wartosci.length]!;
      reszta = Math.floor(reszta / wartosci.length);
    }
    const zmieniony = zlozDane(zadanie, parametry);
    if (!zmieniony) return 'dane';
    // Dwie kombinacje dają czasem tę samą belkę, na przykład gdy we wzorze stoi suma dwóch zmiennych.
    const odcisk = JSON.stringify(zmieniane.map((sciezka) => sciezka.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], zmieniony)));
    if (wydane.has(odcisk)) return null;
    wydane.add(odcisk);
    const wynik = element.policz(zmieniony, zadanie.wzor);
    if (!wynik.ok) return wynik.powod;
    const { wyniki } = wynik;
    // Bez którejś z wielkości, na przykład bez momentu u góry, to już inny schemat niż we wzorze.
    if (!wielkosci.every((w) => Number.isFinite(wyniki[w]))) return 'uklad';
    const wGranicach = ([w, [od, dokad]]: [string, [number, number]]) => wyniki[w] !== undefined && wyniki[w] >= od && wyniki[w] <= dokad;
    if (!Object.entries(zadanie.dopuszczalne).every(wGranicach)) return 'warunek';
    return { parametry, dane: zmieniony, wyniki };
  };

  return {
    warianty, kombinacji, odrzucone,
    get sprawdzonych() { return sprawdzonych; },
    get koniec() { return koniec; },
    doNumeru(numer) {
      while (warianty.length < numer && !koniec) {
        const nastepna = kolej.next();
        if (nastepna.done || zRzedu >= NAJWIECEJ_Z_RZEDU) {
          koniec = true;
          return;
        }
        sprawdzonych++;
        const wynik = sprobuj(nastepna.value);
        if (typeof wynik === 'object' && wynik !== null) {
          warianty.push({ numer: warianty.length + 1, ...wynik });
          zRzedu = 0;
        } else {
          zRzedu++;
          if (wynik) odrzucone[wynik]++;
        }
      }
    },
  };
}

/** Wzór z wstawionymi liczbami. null = tych liczb element nie przyjmuje. */
export function zlozDane({ element, wzor, dane }: Zadanie, parametry: Readonly<Record<string, Wartosc>>, blad: Readonly<Record<string, Wartosc>> = {}): DaneElementu | null {
  try {
    const zmieniony = wstaw(wzor, { ...dane, ...blad }, parametry);
    const wynik = zmieniony === null ? null : ELEMENTY[element].zDane.safeParse(zmieniony);
    return wynik?.success ? wynik.data : null;
  } catch (e) {
    if (e instanceof BladWzoru) return null;
    throw e;
  }
}

/** Ile różnych belek da się rozdać. Gdy nie sprawdzono wszystkich kombinacji, to szacunek z tych, które już policzono. */
export function ileRoznych(k: Pick<Kolejka, 'warianty' | 'kombinacji' | 'sprawdzonych' | 'koniec'>): { ile: number; dokladnie: boolean } {
  if (k.koniec || k.sprawdzonych === k.kombinacji) return { ile: k.warianty.length, dokladnie: true };
  const ile = (k.kombinacji * k.warianty.length) / Math.max(k.sprawdzonych, 1);
  const rzad = 10 ** Math.max(Math.floor(Math.log10(Math.max(ile, 1))) - 1, 0);
  return { ile: Math.max(Math.round(ile / rzad) * rzad, k.warianty.length), dokladnie: false };
}
