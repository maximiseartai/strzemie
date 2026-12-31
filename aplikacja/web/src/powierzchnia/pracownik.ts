/**
 * Wątek z obliczeniami ściany i płyty. Ten sam kod działa w trzech: jeden liczy obraz przy każdym ruchu, drugi szuka kratownicy,
 * a trzeci liczy szczyt pod siłą na trzech siatkach, więc żadne z nich nie zatrzymuje przeciągania.
 */
import { mnoznikiTeraz, zaleznoscOdSiatki, type Powierzchnia, type Punkt, type Tarcza } from '@strzemie/powierzchnie';
import { licz, maDuzoPrzypadkow, podpowiedz, type Podpowiedz, type Wynik, type Zlecenie } from '@strzemie/edycja/powierzchnia-wynik';
import { zNaszegoWatku } from '../stan/watek.ts';

export type Praca =
  | { co: 'obraz'; zlecenie: Zlecenie }
  | { co: 'podpowiedz'; powierzchnia: Tarcza }
  | { co: 'szczyt'; powierzchnia: Powierzchnia; miejsce: Punkt; gestosc: number };
export type Oddane = { co: 'obraz'; wynik: Wynik; ms: number; /** To jest sam obraz, a pręty dopiero się liczą. */ dalej?: true } | { co: 'podpowiedz'; wynik: Podpowiedz } | { co: 'szczyt'; wynik: ReturnType<typeof zaleznoscOdSiatki> };

function wykonaj(p: Praca): Oddane {
  switch (p.co) {
    case 'obraz': { const start = performance.now(); const wynik = licz(p.zlecenie); return { co: 'obraz', wynik, ms: performance.now() - start }; }
    case 'podpowiedz': return { co: 'podpowiedz', wynik: podpowiedz(p.powierzchnia) };
    case 'szczyt': return { co: 'szczyt', wynik: zaleznoscOdSiatki(p.powierzchnia, mnoznikiTeraz(p.powierzchnia), p.miejsce, [p.gestosc]) };
    default: return p satisfies never;
  }
}
onmessage = zNaszegoWatku<Praca>((praca) => {
  if (praca.co === 'obraz' && !praca.zlecenie.wReku && maDuzoPrzypadkow(praca.zlecenie.powierzchnia)) postMessage({ co: 'obraz', wynik: licz({ ...praca.zlecenie, wReku: true }), ms: 0, dalej: true } satisfies Oddane);
  postMessage(wykonaj(praca));
});
