import type { Projekt } from '@strzemie/silnik';
import type { Teczka } from '@strzemie/strop';
import type { Uklad } from '@strzemie/uklady';
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { useProjekt } from './projekt.ts';
import { cofnijTeczke, ponowTeczke, useTeczka } from './teczka.ts';
import { cofnijUklad, ponowUklad, useUklad, wrocDoStropu, zamknijPret } from './uklad.ts';
import { useWidok } from './widok.ts';

export type Kierunek = 'przeszlosc' | 'przyszlosc';

type DokumentZElementami = Teczka | Uklad;

interface PracaWElemencie {
  odOtwarcia: DokumentZElementami | null;
  doPonowienia: number;
}

const NIC: PracaWElemencie = { odOtwarcia: null, doPonowienia: 0 };

const usePraca = create<PracaWElemencie>(() => NIC);

const stropPo = new WeakMap<Projekt | Uklad, Teczka>();

const ukladPo = new WeakMap<Projekt | Uklad, Uklad>();

const otwarty = () => {
  const { pret, zeStropu } = useUklad.getState();

  return pret ?? zeStropu;
};

const wElemencie = (kierunek: Kierunek): readonly (Projekt | Uklad)[] => (useUklad.getState().pret ? useProjekt : useUklad).getState()[kierunek];

const dokumentElementu = () => useTeczka.getState().teczka ?? useUklad.getState().uklad;

const naZewnatrz = (kierunek: Kierunek): readonly DokumentZElementami[] => (useTeczka.getState().teczka ? useTeczka : useUklad).getState()[kierunek];

function zapamietajSkutek(): void {
  if (!otwarty()) return;
  const { pret, uklad } = useUklad.getState();
  const { teczka } = useTeczka.getState();
  const stan = pret ? useProjekt.getState().projekt : uklad;

  if (!stan) return;

  if (teczka && !stropPo.has(stan)) stropPo.set(stan, teczka);
  else if (!teczka && uklad && !ukladPo.has(stan)) ukladPo.set(stan, uklad);
}

function rozdzielone<T>(przeszlosc: readonly T[], kroki: readonly (T | undefined)[]): T[] | null {
  const skutki = kroki.filter((k) => k !== undefined);
  const [pierwszy] = skutki;
  const od = pierwszy === undefined || skutki.length < kroki.length ? -1 : przeszlosc.lastIndexOf(pierwszy);

  return od < 0 ? null : [...przeszlosc.slice(0, od), ...skutki.filter((s, i) => s !== skutki[i - 1])];
}

function rozdzielKroki(): void {
  const stany = wElemencie('przeszlosc');

  if (useTeczka.getState().teczka) useTeczka.setState(({ przeszlosc }) => ({ gest: null, przeszlosc: rozdzielone(przeszlosc, stany.map((s) => stropPo.get(s))) ?? przeszlosc }));
  else useUklad.setState(({ przeszlosc }) => ({ gest: null, przeszlosc: rozdzielone(przeszlosc, stany.map((s) => ukladPo.get(s))) ?? przeszlosc }));
}

export function zmienPodElementem(zmiana: () => void): void {
  const element = otwarty();

  if (!element) return zmiana();
  const { widok } = useWidok.getState();
  const { odOtwarcia } = usePraca.getState();
  rozdzielKroki();

  if (useUklad.getState().pret) zamknijPret();
  else wrocDoStropu();
  zmiana();
  element.otworzPonownie();
  useWidok.setState({ widok });

  if (otwarty() && [...naZewnatrz('przeszlosc'), dokumentElementu()].includes(odOtwarcia)) usePraca.setState({ odOtwarcia, doPonowienia: 0 });
}

const krokNaZewnatrz = (kierunek: Kierunek): void => {
  if (useTeczka.getState().teczka) (kierunek === 'przeszlosc' ? cofnijTeczke : ponowTeczke)();
  else (kierunek === 'przeszlosc' ? cofnijUklad : ponowUklad)();
};

const poczatekWElemencie = (): DokumentZElementami | undefined => {
  const { pret, uklad } = useUklad.getState();
  const stan = pret ? useProjekt.getState().projekt : uklad;

  return stan ? (useTeczka.getState().teczka ? stropPo : ukladPo).get(stan) : undefined;
};

function krokowOd(dokument: DokumentZElementami | undefined): number {
  const kroki = naZewnatrz('przeszlosc');
  const nr = dokument === undefined ? -1 : kroki.lastIndexOf(dokument);

  return nr < 0 ? 0 : kroki.length - nr;
}

export function moznaPodElementem(kierunek: Kierunek): boolean {
  if (!otwarty() || wElemencie(kierunek).length > 0) return false;
  const { odOtwarcia, doPonowienia } = usePraca.getState();

  if (kierunek === 'przyszlosc') return doPonowienia > 0 && naZewnatrz('przyszlosc').length > 0;
  const poczatek = poczatekWElemencie();

  return poczatek !== undefined && poczatek !== odOtwarcia && naZewnatrz('przeszlosc').some((d) => d !== poczatek);
}

function naZmianePracy(f: () => void): () => void {
  const koniec = [useProjekt.subscribe(f), useUklad.subscribe(f), useTeczka.subscribe(f), usePraca.subscribe(f)];

  return () => koniec.forEach((k) => k());
}

export function useMoznaPodElementem(kierunek: Kierunek): boolean {
  const mozna = () => moznaPodElementem(kierunek);

  return useSyncExternalStore(naZmianePracy, mozna, mozna);
}

export function krokPodElementem(kierunek: Kierunek): void {
  const poczatek = poczatekWElemencie();
  const { doPonowienia } = usePraca.getState();
  zmienPodElementem(() => {
    for (let i = kierunek === 'przeszlosc' ? krokowOd(poczatek) : 0; i > 0; i--) krokNaZewnatrz(kierunek);
    krokNaZewnatrz(kierunek);
  });
  usePraca.setState({ doPonowienia: Math.max(doPonowienia + (kierunek === 'przeszlosc' ? 1 : -1), 0) });
}

useUklad.subscribe((s, przed) => {
  if ((s.pret ?? s.zeStropu) !== (przed.pret ?? przed.zeStropu)) usePraca.setState(otwarty() ? { odOtwarcia: dokumentElementu(), doPonowienia: 0 } : NIC);
  zapamietajSkutek();
});

useProjekt.subscribe(zapamietajSkutek);
