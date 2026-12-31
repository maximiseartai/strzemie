/** Web Worker ze sprawdzeniami elementów stropu. Jeden element trwa od kilku do kilkudziesięciu milisekund, a dobór całego stropu sekundy. */
import { dobierzStrop, policzSily, type Sily, type Teczka } from '@strzemie/strop';
import { config } from 'zod';
import { ocen } from './ocena.ts';
import type { OdpowiedzPracownika, ZlecenieStropu } from './sprawdzanie.ts';

config({ jitless: true });

let ostatnia: { teczka: Teczka; sily: Sily } | null = null;

onmessage = ({ data }: MessageEvent<ZlecenieStropu>) => {
  if (data.rodzaj === 'dobor') return postMessage({ rodzaj: 'dobor', nr: data.nr, teczka: dobierzStrop(data.teczka, data.co) } satisfies OdpowiedzPracownika);
  if (data.teczka) ostatnia = { teczka: data.teczka, sily: policzSily(data.teczka) };
  return postMessage({ rodzaj: 'element', nr: data.nr, id: data.id, ocena: ocen(ostatnia!, data.id) } satisfies OdpowiedzPracownika);
};
