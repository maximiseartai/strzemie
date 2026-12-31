/** Web Worker ze sprawdzeniami elementów stropu. Jeden element trwa od kilku do kilkudziesięciu milisekund, a dobór całego stropu sekundy. */
import { dobierzStrop, policzSily, sprawdzElement, type SkrotWyniku, type Teczka, type WynikElementu } from '@strzemie/strop';
import { czyPozar, type Sprawdzenie } from '@strzemie/silnik';
import { config } from 'zod';
import type { Ocena, OdpowiedzPracownika, ZlecenieStropu } from './sprawdzanie.ts';

config({ jitless: true });

let ostatnia: { teczka: Teczka; sily: ReturnType<typeof policzSily> } | null = null;

function sprawdzenia(w: WynikElementu): readonly Sprawdzenie[] {
  if (w.rodzaj === 'plyta' || w.rodzaj === 'belka') {
    const { wynik } = w.wersje[w.miarodajny]!;
    return wynik.ok ? wynik.analiza.sprawdzenia : [];
  }
  const { wynik } = w.wersje[w.miarodajny]!;
  return wynik?.ok ? wynik.wynik.sprawdzenia : [];
}

function ocen(teczka: Teczka, id: string): Ocena | null {
  const w = sprawdzElement(teczka, ostatnia!.sily, id);
  if (!w) return null;
  const wersje = w.wersje.map(({ nry, wytezenie, decyduje, blad }) => ({ nry, wytezenie, decyduje, ...(blad && { blad }) }));
  const skrot: SkrotWyniku = { rodzaj: w.rodzaj, wejscie: w.wejscie, miarodajny: w.miarodajny, wersje };
  const wszystkie = sprawdzenia(w);
  return { skrot, sprawdzenia: wszystkie.filter((s) => s.status === 'przekroczone'), pytania: wszystkie.filter((s) => czyPozar(s.id) && s.przyjete !== undefined) };
}

onmessage = ({ data }: MessageEvent<ZlecenieStropu>) => {
  if (data.rodzaj === 'dobor') return postMessage({ rodzaj: 'dobor', nr: data.nr, teczka: dobierzStrop(data.teczka, data.co) } satisfies OdpowiedzPracownika);
  if (data.teczka) ostatnia = { teczka: data.teczka, sily: policzSily(data.teczka) };
  return postMessage({ rodzaj: 'element', nr: data.nr, id: data.id, ocena: ocen(ostatnia!.teczka, data.id) } satisfies OdpowiedzPracownika);
};
