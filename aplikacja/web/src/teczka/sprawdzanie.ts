/**
 * Sprawdzenia elementów poza wątkiem ekranu, po jednym, od góry stropu w dół. Element, którego jeszcze nie policzono na nowo, jest
 * „nieaktualny”, więc po zmianie grubości płyty widać, jak ta zmiana schodzi piętro po piętrze.
 */
import { useEffect } from 'react';
import { create } from '../stan/magazyn.ts';
import type { Sprawdzenie } from '@strzemie/silnik';
import { doSprawdzenia, naGranicyElementu, stanElementu, type CoDobrac, type SkrotWyniku, type StanElementu, type Teczka } from '@strzemie/strop';
import { useTeczka } from '../stan/teczka.ts';
import Pracownik from './pracownik.ts?worker&inline';
import { silyStropu } from './stan.ts';

export interface Ocena {
  skrot: SkrotWyniku;
  /** Przekroczone warunki najgorszej sztuki. */
  sprawdzenia: Sprawdzenie[];
  pytania: Sprawdzenie[];
}

export type ZlecenieStropu =
  /** `teczka` tylko wtedy, gdy zmieniła się od poprzedniego zlecenia. */
  | { rodzaj: 'element'; nr: number; id: string; teczka: Teczka | null }
  | { rodzaj: 'dobor'; nr: number; teczka: Teczka; co: CoDobrac };
export type OdpowiedzPracownika =
  | { rodzaj: 'element'; nr: number; id: string; ocena: Ocena | null }
  | { rodzaj: 'dobor'; nr: number; teczka: Teczka };

interface Sprawdzanie {
  oceny: ReadonlyMap<string, Ocena>;
  /** Dobór całego stropu trwa. */
  dobiera: boolean;
}
export const useSprawdzanie = create<Sprawdzanie>(() => ({ oceny: new Map(), dobiera: false }));

export const sprawdzone = (oceny: ReadonlyMap<string, Ocena>): ReadonlyMap<string, SkrotWyniku> => new Map([...oceny].map(([id, o]) => [id, o.skrot]));

let pracownik: Worker | null = null;
let nr = 0;
/** Zlecenie, na które czekamy. Następne rusza dopiero po odpowiedzi, więc po serii zmian liczy się od razu najnowsza. */
let trwa: { nr: number; teczka: Teczka } | null = null;
let wyslana: Teczka | null = null;
let poDoborze: ((t: Teczka) => void) | null = null;

function uruchom(): Worker {
  const w = new Pracownik();
  w.onmessage = ({ data }: MessageEvent<OdpowiedzPracownika>) => {
    if (data.rodzaj === 'dobor') {
      useSprawdzanie.setState({ dobiera: false });
      poDoborze?.(data.teczka);
      poDoborze = null;
    } else if (trwa?.nr === data.nr) {
      const { teczka } = trwa;
      trwa = null;
      przyjmij(teczka, data.id, data.ocena);
    }
    nastepny();
  };
  w.onerror = () => {
    trwa = null;
    poDoborze = null;
    useSprawdzanie.setState({ dobiera: false });
  };
  return w;
}

/** Dokument wrócił z wątku jako kopia, a stan elementu poznaje się po tożsamości obiektu, więc wstawiamy własny. */
function przyjmij(teczka: Teczka, id: string, ocena: Ocena | null): void {
  const sily = silyStropu(teczka);
  const dokument = sily.ok ? sily.sztuki.get(`${id}#0`)?.dokument : undefined;
  useSprawdzanie.setState(({ oceny }) => {
    const nowe = new Map(oceny);
    if (ocena && dokument) nowe.set(id, { ...ocena, skrot: { ...ocena.skrot, wejscie: { ...ocena.skrot.wejscie, dokument } } });
    else nowe.delete(id);
    return { oceny: nowe };
  });
}

/** Następny element od góry, który nie pasuje już do obecnych sił. W trakcie ciągnięcia sprawdzenia czekają. */
function nastepny(): void {
  const { teczka, gest } = useTeczka.getState();
  if (!teczka || gest !== null || trwa || poDoborze) return;
  const [id] = doSprawdzenia(teczka, silyStropu(teczka), sprawdzone(useSprawdzanie.getState().oceny));
  if (id === undefined) return;
  pracownik ??= uruchom();
  trwa = { nr: ++nr, teczka };
  pracownik.postMessage({ rodzaj: 'element', nr, id, teczka: wyslana === teczka ? null : teczka } satisfies ZlecenieStropu);
  wyslana = teczka;
}

/** Uruchamia sprawdzanie, dopóki strop jest na ekranie. Praca w otwartym elemencie to jeden długi gest, więc sprawdzenia ruszają po powrocie. */
export function useSprawdzajStrop(): void {
  const [teczka, gest] = [useTeczka((s) => s.teczka), useTeczka((s) => s.gest)];
  useEffect(nastepny, [teczka, gest]);
}

/** Dobiera cały strop od płyty po stopę. `potem` dostaje strop sprzed doboru i po nim. */
export function dobierz(co: CoDobrac, potem: (przed: Teczka, po: Teczka) => void): void {
  const { teczka } = useTeczka.getState();
  if (!teczka || poDoborze) return;
  pracownik ??= uruchom();
  poDoborze = (po) => potem(teczka, po);
  useSprawdzanie.setState({ dobiera: true });
  pracownik.postMessage({ rodzaj: 'dobor', nr: ++nr, teczka, co } satisfies ZlecenieStropu);
}

export interface StanNaLiscie {
  stan: StanElementu;
  powod: string;
  /** null = jeszcze nie policzono albo nic tego elementu nie obciąża. */
  wytezenie: number | null;
  decyduje: Sprawdzenie | null;
  naGranicy: Sprawdzenie | null;
  ocena: Ocena | undefined;
}

export function stanNaLiscie(t: Teczka, oceny: ReadonlyMap<string, Ocena>, id: string): StanNaLiscie {
  const ocena = oceny.get(id);
  const naj = ocena?.skrot.wersje[ocena.skrot.miarodajny];
  return { ...stanElementu(t, silyStropu(t), sprawdzone(oceny), id), wytezenie: naj?.decyduje ? naj.wytezenie : null, decyduje: naj?.decyduje ?? null, naGranicy: naGranicyElementu(ocena?.skrot.wersje ?? []), ocena };
}
