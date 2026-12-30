/** Web Worker ze sprawdzeniami elementów stropu. Jeden element trwa od kilku do kilkudziesięciu milisekund, a dobór zbrojenia całego stropu sekundy. */
import { policzSily, przelicz, sprawdzElement, zazbroj, type SkrotWyniku, type Teczka } from '@strzemie/strop';
import type { WynikAnalizy } from '@strzemie/silnik';
import { config } from 'zod';
import type { Ocena, OdpowiedzPracownika, ZlecenieStropu } from './sprawdzanie.ts';

config({ jitless: true });

let ostatnia: { teczka: Teczka; sily: ReturnType<typeof policzSily> } | null = null;

function ocen(teczka: Teczka, id: string): Ocena | null {
  const w = sprawdzElement(teczka, ostatnia!.sily, id);
  if (!w) return null;
  const wersje = w.wersje.map(({ nry, wytezenie, decyduje }) => ({ nry, wytezenie, decyduje }));
  const skrot: SkrotWyniku = { rodzaj: w.rodzaj, wejscie: w.wejscie, miarodajny: w.miarodajny, wersje };
  if (w.rodzaj === 'plyta' || w.rodzaj === 'belka') {
    const wynik: WynikAnalizy = w.wersje[w.miarodajny]!.wynik;
    return { skrot, sprawdzenia: wynik.ok ? wynik.analiza.sprawdzenia.filter((s) => s.status === 'przekroczone') : [] };
  }
  return { skrot, sprawdzenia: [] };
}

onmessage = ({ data }: MessageEvent<ZlecenieStropu>) => {
  if (data.rodzaj === 'zazbroj') return postMessage({ rodzaj: 'zazbroj', nr: data.nr, teczka: zazbroj(przelicz(data.teczka)) } satisfies OdpowiedzPracownika);
  if (data.teczka) ostatnia = { teczka: data.teczka, sily: policzSily(data.teczka) };
  return postMessage({ rodzaj: 'element', nr: data.nr, id: data.id, ocena: ocen(ostatnia!.teczka, data.id) } satisfies OdpowiedzPracownika);
};
