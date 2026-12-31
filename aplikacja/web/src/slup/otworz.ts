/** Drogi do słupa: z ramy i z belki, która na nim leży. Słup ze stropu otwiera `teczka/otworz.ts`, bo należy do niego. */
import { create } from 'zustand';
import type { Uklad } from '@strzemie/uklady';
import { migawka } from '../stan/dokument.ts';
import { jestSamymSlupem, otworzUklad, pokazSlup, useUklad } from '../stan/uklad.ts';
import { useWidok, type SkadPrzyszedl } from '../stan/widok.ts';
import { zacznijOd } from './stan.ts';

interface Powrot {
  nazwa: string;
  wroc: (uklad: Uklad) => void;
}
/** Skąd ktoś przyszedł. Należy do otwartego dokumentu, więc po otwarciu innego powrotu już nie ma. */
export const usePowrot = create<{ sesja: number; powrot: Powrot | null }>(() => ({ sesja: -1, powrot: null }));

/** Obraz podjeżdża z miejsca, w którym słup było widać w ramie, więc widać, skąd się wziął. Czyta to pierwszy kadr. */
export const zRamy = { jest: false };

const naSlup = (): void => useWidok.setState({ strona: 'belka', widok: '3d', panel: null, otwarte: null, zaznaczenie: null, x: null, xPrzypiety: null });

/** Otwiera słup, który jest już elementem `slup` w układzie. `powrot` = nazwa i droga powrotu, brak = słup jest samodzielnym dokumentem. */
export function otworzSlup(uklad: Uklad, idElementu: string, powrot?: Powrot): void {
  otworzUklad(uklad);
  const element = uklad.elementy?.find((e) => e.id === idElementu);
  if (!jestSamymSlupem(uklad) && element && 'prety' in element) pokazSlup(element.prety[0]!);
  usePowrot.setState({ sesja: useUklad.getState().sesja, powrot: powrot ?? null });
  naSlup();
}

/** Widok konstrukcji, z którego otwarto słup. Powrót prowadzi do niego, a nie do tego, na którym ktoś skończył. */
let skad: SkadPrzyszedl = { strona: 'belka', widok: '3d' };

/** Słup z konstrukcji na ekranie. Dokument zostaje ten sam. @param zestaw numer zestawu sił, z którym się otwiera. Brak = ten, który decyduje */
export function otworzSlupRamy(idPreta: string, zestaw: number | null = null): void {
  const { strona, widok } = useWidok.getState();
  skad = { strona, widok };
  // Obraz podjeżdża tylko z rysunku. W zestawieniu nie widać miejsca, z którego mógłby ruszyć.
  zRamy.jest = strona === 'belka' && widok === '3d';
  zacznijOd({ zestaw });
  pokazSlup(idPreta);
  naSlup();
}
export function wrocDoRamy(): void {
  pokazSlup(null);
  useWidok.setState(skad);
}

/** Słup pod belką jest osobnym dokumentem, a „Wróć” oddaje belkę razem z jej historią. */
export function otworzSlupPodBelka(uklad: Uklad, nazwaBelki: string): void {
  otworzSlup(uklad, uklad.elementy![0]!.id, { nazwa: nazwaBelki, wroc: migawka() });
}
