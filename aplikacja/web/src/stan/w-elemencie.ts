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

export const czyJestOtwartyElement = (): boolean => otwarty() !== null;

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

const dokumentPo = (stan: Projekt | Uklad): DokumentZElementami | undefined => (useTeczka.getState().teczka ? stropPo : ukladPo).get(stan);

function dokumentPrzedPracaTutaj(): DokumentZElementami | undefined {
  const { pret, uklad } = useUklad.getState();
  const stan = pret ? useProjekt.getState().projekt : uklad;

  return stan ? dokumentPo(stan) : undefined;
}

export function jestKrokPozaElementem(kierunek: Kierunek): boolean {
  if (!otwarty() || wElemencie(kierunek).length > 0) return false;

  if (kierunek === 'przyszlosc') return naZewnatrz('przyszlosc').length > 0;
  const przedPraca = dokumentPrzedPracaTutaj();

  return naZewnatrz('przeszlosc').some((d) => d !== przedPraca);
}

export function moznaPodElementem(kierunek: Kierunek): boolean {
  if (!jestKrokPozaElementem(kierunek)) return false;
  const { odOtwarcia, doPonowienia } = usePraca.getState();

  return kierunek === 'przyszlosc' ? doPonowienia > 0 : dokumentPrzedPracaTutaj() !== odOtwarcia;
}

export const jestKrokWElemencie = (kierunek: Kierunek): boolean => otwarty() !== null && wElemencie(kierunek).length > 0;

function przeniesCofnieteNaZewnatrz(przedPraca: DokumentZElementami | undefined, cofniete: readonly DokumentZElementami[]): void {
  const od = przedPraca === undefined ? -1 : naZewnatrz('przeszlosc').lastIndexOf(przedPraca);

  if (useTeczka.getState().teczka) useTeczka.setState((s) => ({ przyszlosc: [...cofniete as Teczka[], ...s.przyszlosc], ...(od >= 0 && { teczka: przedPraca as Teczka, przeszlosc: s.przeszlosc.slice(0, od) }) }));
  else useUklad.setState((s) => ({ przyszlosc: [...cofniete as Uklad[], ...s.przyszlosc], ...(od >= 0 && { uklad: przedPraca as Uklad, przeszlosc: s.przeszlosc.slice(0, od) }) }));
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
  const przedPraca = dokumentPrzedPracaTutaj();
  const cofniete = wElemencie('przyszlosc').map(dokumentPo).filter((d) => d !== undefined);
  const { doPonowienia } = usePraca.getState();
  zmienPodElementem(() => {
    if (kierunek === 'przeszlosc') przeniesCofnieteNaZewnatrz(przedPraca, cofniete);
    krokNaZewnatrz(kierunek);
  });
  usePraca.setState({ doPonowienia: kierunek === 'przeszlosc' ? doPonowienia + cofniete.length + 1 : doPonowienia - 1 });
}

useUklad.subscribe((s, przed) => {
  if ((s.pret ?? s.zeStropu) !== (przed.pret ?? przed.zeStropu)) usePraca.setState(otwarty() ? { odOtwarcia: dokumentElementu(), doPonowienia: 0 } : NIC);
  zapamietajSkutek();
});

useProjekt.subscribe(zapamietajSkutek);
