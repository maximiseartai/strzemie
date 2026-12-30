/**
 * „Sprawdź swoje liczby”. Każda odpowiedź przechodzi te same pytania w tej samej kolejności i zatrzymuje się na pierwszym „tak”:
 * dobrze, zły znak, typowy błąd z nazwy, zła jednostka, nie zgadza się.
 *
 * Wcześniejsza pomyłka nie psuje reszty: dalsze kroki liczymy od liczby studenta i mówimy, że krok jest dobry, a błąd leży wcześniej.
 */
import type { Obliczenie, Wyniki } from './element.ts';
import { ELEMENTY } from './elementy.ts';
import { wielkosciZadania, type Zadanie } from './format.ts';
import { zlozDane, type Wariant } from './warianty.ts';

export type Ocena =
  | { rodzaj: 'dobrze' }
  /** Krok jest dobry, tylko liczony od wcześniejszej złej liczby. `od` to wielkość, w której leży błąd. */
  | { rodzaj: 'dalej'; od: string }
  | { rodzaj: 'znak' }
  | { rodzaj: 'blad'; nazwa: string }
  /** Wpisana liczba jest `razy` razy większa od wyniku. */
  | { rodzaj: 'jednostka'; razy: number }
  | { rodzaj: 'nie' };

/** Potęgi dziesięciu, które powstają z pomylonych jednostek: mm i m, cm² i mm², kNm i Nmm. */
const POTEGI = [-6, -4, -3, -2, -1, 1, 2, 3, 4, 6] as const;
/** Najmniejsza różnica, przy której odpowiedź zaokrąglona do trzech cyfr jeszcze pasuje do liczby z błędem. */
const ZAOKRAGLENIE = 0.006;
const ZERO = 1e-6;

const blisko = (a: number, b: number, tolerancja: number): boolean => Math.abs(a - b) <= tolerancja * Math.abs(b) + ZERO;

export function sprawdzarka(zadanie: Zadanie, wariant: Pick<Wariant, 'parametry' | 'dane'>): (odpowiedzi: Readonly<Wyniki>) => Record<string, Ocena> {
  const element = ELEMENTY[zadanie.element];
  const poprawne = element.policzZBledem(wariant.dane);
  if (!poprawne) throw new Error('Wariant, którego nie da się policzyć, nie powinien trafić do sprawdzenia.');
  // Belka z błędem jest droga do policzenia, a pytań jest kilka, więc liczymy ją raz i dopiero wtedy, gdy jest potrzebna.
  const bledy = zadanie.typoweBledy.map((b) => {
    let gotowe: Obliczenie | null | undefined;
    return {
      nazwa: b.nazwa,
      policz: () => {
        if (gotowe === undefined) {
          const dane = zlozDane(zadanie, wariant.parametry, b.zmiana);
          gotowe = dane && element.policzZBledem(dane);
        }
        return gotowe;
      },
    };
  });
  const bezZnaku = new Set(wielkosciZadania(zadanie).filter((w) => w.bezZnaku).map((w) => w.id));

  return (odpowiedzi) => {
    const oceny: Record<string, Ocena> = {};
    /** Złe liczby, od których student liczył dalej. */
    const przyjete: Wyniki = {};
    for (const { wielkosc, tolerancja: t } of zadanie.pytania) {
      const wpisane = odpowiedzi[wielkosc];
      if (wpisane === undefined || !Number.isFinite(wpisane)) continue;
      const wartosc = bezZnaku.has(wielkosc) ? Math.abs(wpisane) : wpisane;
      const dobra = poprawne.wyniki[wielkosc]!;
      // Najpierw liczba poprawna, a gdy nie pasuje, ta, która wychodzi z wcześniejszych liczb studenta.
      const odSwoich = poprawne.odLiczb(przyjete).map((w) => w[wielkosc]).filter((v): v is number => v !== undefined && Number.isFinite(v) && !blisko(v, dobra, 1e-9));
      const wzorce = [dobra, ...odSwoich];
      const ocena = ((): Ocena => {
        if (blisko(wartosc, dobra, t)) return { rodzaj: 'dobrze' };
        if (odSwoich.some((v) => blisko(wartosc, v, t))) return { rodzaj: 'dalej', od: zrodloBledu(poprawne, przyjete, wielkosc) };
        if (wzorce.some((w) => Math.abs(w) > ZERO && blisko(-wartosc, w, t))) return { rodzaj: 'znak' };
        const nazwa = typowyBlad(wartosc, wielkosc, t);
        if (nazwa) return { rodzaj: 'blad', nazwa };
        const potega = POTEGI.find((n) => wzorce.some((w) => Math.abs(w) > ZERO && blisko(Math.abs(wartosc), Math.abs(w) * 10 ** n, t)));
        return potega === undefined ? { rodzaj: 'nie' } : { rodzaj: 'jednostka', razy: 10 ** potega };
      })();
      oceny[wielkosc] = ocena;
      // Zły znak i zła jednostka to pomyłka w zapisie, a nie w liczbie, od której idą dalsze kroki.
      if (ocena.rodzaj === 'blad' || ocena.rodzaj === 'nie') przyjete[wielkosc] = wartosc;
    }
    return oceny;

    /** Najbliższy z błędów, które dają tę liczbę. Błąd, który zepsułby już wcześniejszą dobrą odpowiedź, odpada. */
    function typowyBlad(wartosc: number, wielkosc: string, t: number): string | null {
      const dobre = zadanie.pytania.filter((p) => oceny[p.wielkosc]?.rodzaj === 'dobrze');
      let naj: { nazwa: string; roznica: number } | null = null;
      for (const b of bledy) {
        const obliczenie = b.policz();
        if (!obliczenie || dobre.some((p) => !blisko(obliczenie.wyniki[p.wielkosc] ?? NaN, poprawne!.wyniki[p.wielkosc]!, 1.5 * p.tolerancja))) continue;
        for (const zla of new Set([obliczenie.wyniki, ...obliczenie.odLiczb(przyjete)].map((w) => w[wielkosc]))) {
          if (zla === undefined || !Number.isFinite(zla) || !blisko(wartosc, zla, Math.max(t / 2, ZAOKRAGLENIE))) continue;
          const roznica = Math.abs(wartosc - zla);
          if (!naj || roznica < naj.roznica) naj = { nazwa: b.nazwa, roznica };
        }
      }
      return naj?.nazwa ?? null;
    }
  };
}

/** Pierwsza zła liczba, od której ta wielkość zależy. */
function zrodloBledu(poprawne: Obliczenie, przyjete: Readonly<Wyniki>, wielkosc: string): string {
  const dobra = poprawne.wyniki[wielkosc]!;
  return Object.keys(przyjete).find((w) => poprawne.odLiczb({ [w]: przyjete[w]! }).some((v) => !blisko(v[wielkosc] ?? NaN, dobra, 1e-9))) ?? Object.keys(przyjete)[0]!;
}

/** Jaka część belek zdradza ten błąd w odpowiedzi na każdą z wielkości, od 0 do 1. Zero przy wszystkich pytaniach znaczy, że błędu nikt nie zauważy. */
export function wykrywalnosc(zadanie: Zadanie, warianty: readonly Wariant[], domyslna = 0.02): { nazwa: string; udzial: Wyniki }[] {
  const element = ELEMENTY[zadanie.element];
  const tolerancja = new Map(zadanie.pytania.map((p) => [p.wielkosc, p.tolerancja]));
  const wielkosci = wielkosciZadania(zadanie).map((w) => w.id);
  return zadanie.typoweBledy.map((b) => {
    const zle = warianty.map((w) => {
      const dane = zlozDane(zadanie, w.parametry, b.zmiana);
      return (dane && element.policzZBledem(dane))?.wyniki;
    });
    return {
      nazwa: b.nazwa,
      udzial: Object.fromEntries(wielkosci.map((id) => [id, warianty.filter((w, i) => {
        const [dobra, zla] = [w.wyniki[id], zle[i]?.[id]];
        return dobra !== undefined && zla !== undefined && !blisko(zla, dobra, tolerancja.get(id) ?? domyslna);
      }).length / Math.max(warianty.length, 1)])),
    };
  });
}
