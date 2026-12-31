/**
 * Wątek z obliczeniami ściany i płyty. Ten sam kod działa w trzech: jeden liczy obraz przy każdym ruchu, drugi szuka kratownicy,
 * a trzeci liczy szczyt pod siłą na trzech siatkach, więc żadne z nich nie zatrzymuje przeciągania.
 */
import { mnoznikiTeraz, wartoscNaSiatce, type NaSiatce, type Powierzchnia, type Punkt, type Tarcza } from '@strzemie/powierzchnie';
import { licz, maDuzoPrzypadkow, podpowiedz, type Podpowiedz, type Wynik, type Zlecenie } from '@strzemie/edycja/powierzchnia-wynik';
import { odpowiadajKawalkami } from '../stan/pracownik.ts';

export type Praca =
  | { readonly co: 'obraz'; readonly zlecenie: Zlecenie }
  | { readonly co: 'podpowiedz'; readonly powierzchnia: Tarcza }
  | { readonly co: 'szczyt'; readonly powierzchnia: Powierzchnia; readonly miejsce: Punkt; readonly gestosci: readonly number[] };

export type Oddane =
  | { readonly co: 'obraz'; readonly wynik: Wynik; readonly ms: number }
  | { readonly co: 'podpowiedz'; readonly wynik: Podpowiedz }
  | { readonly co: 'szczyt'; readonly wartosci: readonly NaSiatce[] };

export interface UmowaPowierzchni {
  readonly pytanie: Praca;
  readonly kawalek: Oddane;
  readonly odpowiedz: Oddane;
}

function* wykonaj(p: Praca): Generator<Oddane, Oddane> {
  switch (p.co) {
    case 'obraz': {
      if (!p.zlecenie.wReku && maDuzoPrzypadkow(p.zlecenie.powierzchnia)) yield { co: 'obraz', wynik: licz({ ...p.zlecenie, wReku: true }), ms: 0 };
      const start = performance.now();
      const wynik = licz(p.zlecenie);

      return { co: 'obraz', wynik, ms: performance.now() - start };
    }

    case 'podpowiedz': return { co: 'podpowiedz', wynik: podpowiedz(p.powierzchnia) };

    case 'szczyt': {
      const wartosci: NaSiatce[] = [];

      for (const gestosc of p.gestosci) {
        if (wartosci.length > 0) yield { co: 'szczyt', wartosci: [...wartosci] };
        wartosci.push(wartoscNaSiatce(p.powierzchnia, mnoznikiTeraz(p.powierzchnia), p.miejsce, gestosc));
      }

      return { co: 'szczyt', wartosci };
    }

    default: return p satisfies never;
  }
}

odpowiadajKawalkami<UmowaPowierzchni>(wykonaj);
