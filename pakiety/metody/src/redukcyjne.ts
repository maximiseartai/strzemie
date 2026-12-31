import { bezResztek, najwiekszyModul, skalaSil, type Rachunek, type WiezUkladu } from '@strzemie/uklady';
import { metodaSil, rozwiaz, wspolczynnik } from './metodaSil.ts';
import { rozpiszPrace } from './praca.ts';
import { stanJednostkowy, type ZadaniePrzemieszczenia } from './przemieszczenie.ts';
import { sztywnoscWiezi } from './wiezi.ts';
import { odPrzyczyn, odPrzypadku, type Kierunek } from './zadanie.ts';

export interface TwierdzenieRedukcyjne {
  nadliczboweOdJedynki: number[];
  ruchZdjetychWiezi: number[];
  zPelnegoWykresu: number;
  zPodstawowego: number;
}

export function twierdzenieRedukcyjne(naPelnym: ZadaniePrzemieszczenia, naPodstawowym: ZadaniePrzemieszczenia, zdjete: readonly WiezUkladu[], kierunek: Kierunek): TwierdzenieRedukcyjne | null {
  const m = metodaSil({ ...naPelnym.uklad, przypadki: naPelnym.uklad.przypadki.slice(0, 1), obciazenia: [] }, zdjete);

  if (!m || zdjete.some((w) => sztywnoscWiezi(naPelnym.uklad, w) !== null)) return null;

  const rzeczywisty = odPrzyczyn(naPelnym.wynik, ['sily']);
  const najwiekszaSila = skalaSil(rzeczywisty.wynik, rzeczywisty.stan);
  const [jedynkaNaPelnym, jedynka] = [stanJednostkowy(naPelnym, kierunek), stanJednostkowy(naPodstawowym, kierunek)];
  const podatnosc = rozpiszPrace(jedynkaNaPelnym, jedynkaNaPelnym).razem;
  const naRzeczywistym = (jeden: Rachunek, wlasna = podatnosc): number => bezResztek(rozpiszPrace(jeden, rzeczywisty).razem, najwiekszaSila * wlasna);
  const stanyX = zdjete.map((_, i) => odPrzypadku(m.podstawowy, `X${i + 1}`));
  const nadliczbowe = rozwiaz(zdjete.map((_, i) => zdjete.map((_w, k) => wspolczynnik(m, i, k))), stanyX.map((x) => -rozpiszPrace(x, jedynka).razem));

  return {
    nadliczboweOdJedynki: nadliczbowe.map((X) => bezResztek(X, Math.max(1, najwiekszyModul(nadliczbowe)))),
    ruchZdjetychWiezi: stanyX.map((x, i) => naRzeczywistym(x, wspolczynnik(m, i, i))), zPelnegoWykresu: naRzeczywistym(jedynkaNaPelnym), zPodstawowego: naRzeczywistym(jedynka),
  };
}
