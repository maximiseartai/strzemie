/**
 * Sprawdzenia elementów poza wątkiem ekranu, po jednym, od góry stropu w dół. Element, którego jeszcze nie policzono na nowo, jest
 * „nieaktualny”, więc po zmianie grubości płyty widać, jak ta zmiana schodzi piętro po piętrze.
 */
import { useEffect } from 'react';
import { create } from '../stan/magazyn.ts';
import type { Sprawdzenie } from '@strzemie/silnik';
import { doSprawdzenia, naGranicyElementu, stanElementu, teSameWejscia, wejscieElementu, type CoDobrac, type SkrotWyniku, type StanElementu, type Teczka, type Wejscie } from '@strzemie/strop';
import { kolejkaWatku } from '../stan/kolejka-watku.ts';
import { useTeczka } from '../stan/teczka.ts';
import type { PowodPorazki } from '../stan/wykonawcy.ts';
import Pracownik from './pracownik.ts?worker&inline';
import { silyStropu } from './stan.ts';

export interface Ocena {
  skrot: SkrotWyniku;
  /** Przekroczone warunki najgorszej sztuki. */
  sprawdzenia: Sprawdzenie[];
  pytania: Sprawdzenie[];
}

type PytanieStropu =
  | { readonly rodzaj: 'element'; readonly id: string; readonly nrTeczki: number; readonly teczka: Teczka }
  | { readonly rodzaj: 'dobor'; readonly teczka: Teczka; readonly co: CoDobrac };

type OdpowiedzStropu = { readonly rodzaj: 'element'; readonly ocena: Ocena | null } | { readonly rodzaj: 'dobor'; readonly teczka: Teczka };

export interface UmowaStropu {
  readonly pytanie: PytanieStropu;
  readonly odpowiedz: OdpowiedzStropu;
}

interface Nieudane {
  readonly wejscie: Wejscie;
  readonly powod: PowodPorazki;
}

interface Sprawdzanie {
  oceny: ReadonlyMap<string, Ocena>;
  nieudane: ReadonlyMap<string, Nieudane>;
  dobiera: boolean;
  nieDobrano: { readonly teczka: Teczka; readonly powod: PowodPorazki } | null;
}

export const useSprawdzanie = create<Sprawdzanie>(() => ({ oceny: new Map(), nieudane: new Map(), dobiera: false, nieDobrano: null }));

export const sprawdzone = (oceny: ReadonlyMap<string, Ocena>): ReadonlyMap<string, SkrotWyniku> => new Map([...oceny].map(([id, o]) => [id, o.skrot]));

const liczenie = kolejkaWatku<UmowaStropu>(() => new Pracownik(), {
  toSamo: (a, b) => a.rodzaj === 'element' && b.rodzaj === 'element' && a.id === b.id && a.teczka === b.teczka,
});

const DOBOR = Symbol('dobór stropu');

const pytajacy = new Map<string, symbol>();

function ktoPytaO(id: string): symbol {
  const kto = pytajacy.get(id) ?? Symbol(id);
  pytajacy.set(id, kto);

  return kto;
}

const numery = new WeakMap<Teczka, number>();

let ostatniNumer = 0;

function numer(teczka: Teczka): number {
  const nr = numery.get(teczka) ?? (ostatniNumer += 1);
  numery.set(teczka, nr);

  return nr;
}

function nieUdaloSie(t: Teczka, nieudane: ReadonlyMap<string, Nieudane>, id: string): PowodPorazki | null {
  const wtedy = nieudane.get(id);
  const teraz = wtedy && wejscieElementu(t, silyStropu(t), id);

  return wtedy && teraz && teSameWejscia(wtedy.wejscie, teraz) ? wtedy.powod : null;
}

/** Dokument wrócił z wątku jako kopia, a stan elementu poznaje się po tożsamości obiektu, więc wstawiamy własny. */
function przyjmij(teczka: Teczka, id: string, ocena: Ocena | null, powod: PowodPorazki): void {
  const wejscie = wejscieElementu(teczka, silyStropu(teczka), id);

  useSprawdzanie.setState((s) => {
    const [oceny, nieudane] = [new Map(s.oceny), new Map(s.nieudane)];
    oceny.delete(id);
    nieudane.delete(id);

    if (wejscie && ocena) oceny.set(id, { ...ocena, skrot: { ...ocena.skrot, wejscie } });
    else if (wejscie) nieudane.set(id, { wejscie, powod });

    return { oceny, nieudane };
  });
}

/** Od góry stropu w dół pyta o każdy element, który nie pasuje już do obecnych sił. W trakcie ciągnięcia i doboru sprawdzenia czekają. */
function sprawdzaj(): void {
  const { teczka, gest } = useTeczka.getState();
  const { oceny, nieudane, dobiera } = useSprawdzanie.getState();
  const potrzebne = teczka && gest === null && !dobiera ? doSprawdzenia(teczka, silyStropu(teczka), sprawdzone(oceny)).filter((id) => !nieUdaloSie(teczka, nieudane, id)) : [];

  for (const [id, kto] of pytajacy) {
    if (!potrzebne.includes(id)) liczenie.odwolaj(kto);
  }

  if (!teczka) return;

  for (const id of potrzebne) {
    liczenie.zapytaj(ktoPytaO(id), { rodzaj: 'element', id, nrTeczki: numer(teczka), teczka }, (o) => przyjmij(teczka, id, o.wynik?.rodzaj === 'element' ? o.wynik.ocena : null, o.stan === 'nieudane' ? o.powod : 'awaria'));
  }
}

/** Uruchamia sprawdzanie, dopóki strop jest na ekranie. Praca w otwartym elemencie to jeden długi gest, więc sprawdzenia ruszają po powrocie. */
export function useSprawdzajStrop(): void {
  const [teczka, gest] = [useTeczka((s) => s.teczka), useTeczka((s) => s.gest)];
  const dobiera = useSprawdzanie((s) => s.dobiera);
  useEffect(sprawdzaj, [teczka, gest, dobiera]);
}

/** Dobiera cały strop od płyty po stopę. `potem` dostaje strop sprzed doboru i po nim. */
export function dobierz(co: CoDobrac, potem: (przed: Teczka, po: Teczka) => void): void {
  const { teczka } = useTeczka.getState();

  if (!teczka || useSprawdzanie.getState().dobiera) return;
  useSprawdzanie.setState({ dobiera: true, nieDobrano: null });
  sprawdzaj();

  liczenie.zapytaj(DOBOR, { rodzaj: 'dobor', teczka, co }, (o) => {
    useSprawdzanie.setState({ dobiera: false, nieDobrano: o.stan === 'nieudane' ? { teczka, powod: o.powod } : null });

    if (o.wynik?.rodzaj === 'dobor') potem(teczka, o.wynik.teczka);
  });
}

useTeczka.subscribe((s, przed) => {
  if (s.sesja === przed.sesja) return;
  liczenie.odwolaj(DOBOR);
  useSprawdzanie.setState({ dobiera: false, nieDobrano: null });
});

export interface StanNaLiscie {
  stan: StanElementu | 'nieudany';
  powod: string;
  /** null = jeszcze nie policzono albo nic tego elementu nie obciąża. */
  wytezenie: number | null;
  decyduje: Sprawdzenie | null;
  naGranicy: Sprawdzenie | null;
  ocena: Ocena | undefined;
  porazka: PowodPorazki | null;
}

export function stanNaLiscie(t: Teczka, { oceny, nieudane }: Pick<Sprawdzanie, 'oceny' | 'nieudane'>, id: string): StanNaLiscie {
  const ocena = oceny.get(id);
  const naj = ocena?.skrot.wersje[ocena.skrot.miarodajny];
  const stan = stanElementu(t, silyStropu(t), sprawdzone(oceny), id);
  const porazka = stan.stan === 'nieaktualny' ? nieUdaloSie(t, nieudane, id) : null;

  return {
    porazka, ...(porazka ? { stan: 'nieudany', powod: 'Nie udało się sprawdzić tego elementu.' } : stan),
    wytezenie: naj?.decyduje ? naj.wytezenie : null, decyduje: naj?.decyduje ?? null, naGranicy: naGranicyElementu(ocena?.skrot.wersje ?? []), ocena,
  };
}
