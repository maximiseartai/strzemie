/** Słup, który jest na ekranie, z wybranym zestawem sił. Każdy widok bierze go stąd, więc wszystkie mówią o tym samym. */
import { useUklad as useUkladOkna } from '../powloka/uklad.ts';
import { jestSamymSlupem, useSlupNaEkranie, useUklad } from '../stan/uklad.ts';
import { useStanSlupa } from './stan.ts';
import { wynikSlupa, type PoliczonySlup, type WynikEkranu } from './wynik.ts';

export interface PropsWidoku {
  w: PoliczonySlup;
  idPreta: string;
  /** Zestaw sił na rysunkach. */
  nr: number;
  /** Słup samodzielny, a nie z ramy. */
  sam: boolean;
  telefon: boolean;
}

/** null = słupa już nie ma, bo zamykany ekran rysuje się jeszcze raz. `widok` jest null, gdy nie da się go policzyć. */
export function useSlup(): { idPreta: string; wynik: WynikEkranu; widok: PropsWidoku | null; nr: number; telefon: boolean } | null {
  const uklad = useUklad((s) => s.uklad);
  const idPreta = useSlupNaEkranie();
  const zestaw = useStanSlupa((s) => s.zestaw);
  const telefon = useUkladOkna() === 'telefon';
  if (!uklad || idPreta === null) return null;
  const wynik = wynikSlupa(uklad, idPreta);
  const nr = wynik.ok ? Math.min(zestaw ?? wynik.s.wynik.miarodajny, wynik.s.dane.zestawy.length - 1) : 0;
  return { idPreta, wynik, nr, telefon, widok: wynik.ok ? { w: wynik, idPreta, nr, sam: jestSamymSlupem(uklad), telefon } : null };
}
