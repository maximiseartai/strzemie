import type { Uwaga } from '@strzemie/silnik';
import { mnoznikiTeraz, type Uklad } from '@strzemie/uklady';
import { doMiejsc } from '@strzemie/silnik/zapis';
import { liczbyDoPorownania, zapiszSaf, zapiszStr, zapiszXlsx, type DoDopisania, type JezykRobota, type LiczbyDoPorownania } from '@strzemie/wymiana';
import { nazwaPliku } from '../api/klient.ts';
import { pobierzPlik } from '../api/zapis.ts';
import type { TabelaKonstrukcji } from '../uklad/tabele.ts';

export const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export interface DoRobota {
  bajty: Uint8Array<ArrayBuffer>;
  prety: ReadonlyMap<string, number>;
  wezly: ReadonlyMap<string, number>;
  razem: number;
  recznie: readonly DoDopisania[];
  liczby: LiczbyDoPorownania | null;
  uwagi: readonly Uwaga[];
}

export type WynikZapisu<T> = { ok: true; wartosc: T } | { ok: false; uwagi: readonly Uwaga[] };

export function doRobota(u: Uklad, jezyk: JezykRobota): WynikZapisu<DoRobota> {
  const z = zapiszStr(u, jezyk);

  if (!z.ok) return { ok: false, uwagi: z.uwagi };
  const { bajty, prety, wezly, razem, recznie, wPliku } = z.wartosc;

  return { ok: true, wartosc: { bajty, prety, wezly, razem, recznie, liczby: liczbyDoPorownania(wPliku), uwagi: z.uwagi } };
}

export const RAZEM_W_SAF = 'RAZEM';

export interface DoSaf {
  bajty: Uint8Array<ArrayBuffer>;
  uwagi: readonly Uwaga[];
}

export async function doSaf(u: Uklad): Promise<WynikZapisu<DoSaf>> {
  const teraz = mnoznikiTeraz(u.przypadki);
  const razem = { id: RAZEM_W_SAF, nazwa: 'Wszystko naraz', mnozniki: Object.fromEntries(u.przypadki.flatMap((c, k) => (teraz[k] ? [[c.id, 1]] : []))) };
  const z = await zapiszSaf({ ...u, kombinacje: [...(u.kombinacje ?? []), razem] });

  return z.ok ? { ok: true, wartosc: { bajty: z.wartosc.bajty, uwagi: z.uwagi } } : { ok: false, uwagi: z.uwagi };
}

const NAJDLUZSZA_NAZWA_ARKUSZA = 31;

const MIEJSC_W_ARKUSZU = 6;

export const tabeleDoXlsx = (tabele: readonly TabelaKonstrukcji[]): Promise<Uint8Array<ArrayBuffer>> => zapiszXlsx(tabele.map(({ nazwa, pierwsza, druga, kolumny, wiersze }) => ({
  nazwa: nazwa.slice(0, NAJDLUZSZA_NAZWA_ARKUSZA),
  wiersze: [
    [pierwsza, ...(druga ? [druga] : []), ...kolumny.map((k) => `${k.naglowek} [${k.jednostka}]`)],
    ...wiersze.map((w) => [w.nazwa, ...(druga ? [w.miejsce] : []), ...w.wartosci.map((v) => doMiejsc(v, MIEJSC_W_ARKUSZU))]),
  ],
})));

export const pobierzXlsx = async (tabele: readonly TabelaKonstrukcji[], nazwa: string): Promise<void> => pobierzPlik(await tabeleDoXlsx(tabele), XLSX, nazwaPliku(`${nazwa} tabele`, 'xlsx'));
