import type { Tresc } from '@strzemie/dokumenty';
import { plytaKwadratowa } from '@strzemie/edycja/powierzchnia-wzory';
import { rygielRamy } from '@strzemie/edycja/rygiel';
import { ustawPrzekroj } from '@strzemie/edycja/slup';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import type { Odpowiedz, Polecenie } from '@strzemie/narzedzia';
import { projektStartowy, nowyProjekt, type Projekt } from '@strzemie/silnik';
import { stropHali, ustawGrubosc } from '@strzemie/strop';
import { ID_SLUPA, type Uklad } from '@strzemie/uklady';
import { vi } from 'vitest';
import { otworzNaEkranie } from '../src/agent/ekran.ts';
import { wykonaj } from '../src/agent/okno.ts';
import * as powiadomienia from '../src/api/powiadomienia.tsx';
import { otworzPrzyklad } from '../src/api/zapis.ts';
import { cofnijNaEkranie, dokument, jestBelka, jestPowierzchnia, jestTeczka, jestUkladem, otworzTresc, ponowNaEkranie, zakoncz, zmienNazwe } from '../src/stan/dokument.ts';
import { odwolajGestPowierzchni, usePowierzchnia, zakonczGestPowierzchni, zmienPowierzchnie } from '../src/stan/powierzchnia.ts';
import { cofnij, useProjekt, zakonczGest, zmienProjekt } from '../src/stan/projekt.ts';
import { odwolajGestTeczki, useTeczka, zakonczGestTeczki, zmienTeczke } from '../src/stan/teczka.ts';
import { odwolajGest, useUklad, wrocDoStropu, zakonczGestUkladu, zamknijPret, zmienUklad } from '../src/stan/uklad.ts';
import { moznaPodElementem, type Kierunek } from '../src/stan/w-elemencie.ts';
import { migawka as migawkaRysunku, type Migawka } from '../src/schemat/useGesty.ts';

export type RodzajDokumentu = 'belka' | 'plyta' | 'rama' | 'strop';

export type KtoryElement = 'pierwszy' | 'drugi';

function ramaZeZbrojeniemRygli(): Uklad {
  const rama = zbudujZaczatek('pietra', { przesla: 2, rozpietosc: 6, pietra: 1, wysokosc: 3.5, ramy: 1, rozstaw: 5, uzytkowe: 10, wiatr: 2 });

  return ['DE', 'EF'].reduce((u, id) => {
    const { doUkladu, poczatek } = rygielRamy(u, id);

    return doUkladu({ ...poczatek });
  }, rama);
}

const NOWY: Record<RodzajDokumentu, () => Tresc> = {
  belka: nowyProjekt,
  plyta: plytaKwadratowa,
  rama: ramaZeZbrojeniemRygli,
  strop: stropHali,
};

const ID: Record<'rama' | 'strop', Record<KtoryElement, string>> = { rama: { pierwszy: 'DE', drugi: 'EF' }, strop: { pierwszy: 'zebro', drugi: 'slup' } };

const GEST = 'ruch';

const PRZEKROJ_NA_POCZATKU_H = 500;

const belkaZ = (p: Projekt, h: number): Projekt => ({ ...p, przekroj: { ...p.przekroj, h } });

const ramaZ = (u: Uklad, v: number): Uklad => ({ ...u, obciazenia: u.obciazenia.map((o, i) => (i === 0 ? { ...o, nazwa: `Obciążenie ${v}` } : o)) });

function rysunekZ(t: Tresc, v: number): Tresc {
  if (jestTeczka(t)) return ustawGrubosc(t, 'plyta', 160 + 10 * v);

  if (jestUkladem(t)) return ramaZ(t, v);

  if (jestPowierzchnia(t)) return { ...t, grubosc: 160 + 10 * v };

  return belkaZ(t, PRZEKROJ_NA_POCZATKU_H + 10 * v);
}

function wysokoscNaEkranie(): number {
  const { pret, uklad } = useUklad.getState();
  const [przekroj] = uklad?.przekroje ?? [];

  if (pret) return useProjekt.getState().projekt.przekroj.h;

  if (przekroj?.rodzaj !== 'ksztalt' || przekroj.ksztalt.ksztalt !== 'prostokat') throw new Error('Słup nie ma przekroju prostokątnego.');

  return przekroj.ksztalt.h;
}

const zlec = (polecenie: Polecenie): Promise<Odpowiedz> => wykonaj({ kto: 'Próba', wazneDo: Date.now() + 15_000, polecenie });

async function wersja(): Promise<string> {
  const m = await zlec({ co: 'migawka' });

  if (m.stan !== 'migawka') throw new Error('Okno nie oddało dokumentu.');

  return m.wersja;
}

const zrobione = ({ stan }: Odpowiedz): void => { if (stan !== 'zrobiono') throw new Error(`Agent dostał odpowiedź „${stan}”.`); };

const otwarty = () => useUklad.getState().pret ?? useUklad.getState().zeStropu;

export class Ekran {
  readonly rodzaj: RodzajDokumentu;
  dymek = false;
  private readonly wysokosciNaPoczatku = new Map<string, number>();
  private klik: (() => void) | undefined;
  private sprzedRuchu: Migawka | undefined;

  constructor(rodzaj: RodzajDokumentu) {
    this.rodzaj = rodzaj;
    otworzTresc(rysunekZ(NOWY[rodzaj](), 0), null);

    vi.spyOn(powiadomienia, 'powiadom').mockImplementation(({ tytul, onPrzycisk }) => {
      const odAgenta = tytul.startsWith('Agent:');
      this.klik = onPrzycisk;
      this.dymek = odAgenta;

      return { bezPrzycisku: () => { if (odAgenta) this.dymek = false; } };
    });
  }

  private wysokosc(v: number): number {
    return (this.wysokosciNaPoczatku.get(otwarty()?.element.id ?? '') ?? PRZEKROJ_NA_POCZATKU_H) + 10 * v;
  }

  zmien(v: number, gest: string | null = null): void {
    const { pret, zeStropu } = useUklad.getState();
    const h = this.wysokosc(v);

    if (pret || this.rodzaj === 'belka') zmienProjekt((p) => belkaZ(p, h), gest);
    else if (zeStropu) zmienUklad((u) => ustawPrzekroj(u, ID_SLUPA, { ksztalt: 'prostokat', b: 350, h }), gest);
    else if (this.rodzaj === 'strop') zmienTeczke((t) => ustawGrubosc(t, 'plyta', 160 + 10 * v), gest);
    else if (this.rodzaj === 'rama') zmienUklad((u) => ramaZ(u, v), gest);
    else zmienPowierzchnie((q) => ({ ...q, grubosc: 160 + 10 * v }), gest);
  }

  ciagnij(v: number): void {
    if (!this.trwaRuch()) this.sprzedRuchu = migawkaRysunku();

    this.zmien(v, GEST);
  }

  pusc(): void {
    this.sprzedRuchu = undefined;

    if (this.wBelce()) zakonczGest();
    else if (this.rodzaj === 'plyta') zakonczGestPowierzchni();
    else if (useUklad.getState().zeStropu || this.rodzaj === 'rama') zakonczGestUkladu();
    else zakonczGestTeczki();
  }

  private trwaRuch(): boolean {
    const store = this.wBelce() ? useProjekt : this.rodzaj === 'plyta' ? usePowierzchnia : useUklad.getState().zeStropu || this.rodzaj === 'rama' ? useUklad : useTeczka;

    return store.getState().gest === GEST;
  }

  private wBelce(): boolean {
    return useUklad.getState().pret !== null || this.rodzaj === 'belka';
  }

  przerwij(): void {
    if (this.wBelce()) useProjekt.setState(this.sprzedRuchu ?? migawkaRysunku());
    else if (this.rodzaj === 'plyta') odwolajGestPowierzchni();
    else if (useUklad.getState().zeStropu || this.rodzaj === 'rama') odwolajGest(GEST);
    else odwolajGestTeczki();
    this.pusc();
  }

  porzucWpis(): void {
    if (useProjekt.getState().gest !== null) cofnij();
    this.pusc();
  }

  piszNazwe(v: number): void {
    zmienNazwe(`Nazwa ${v}`);
  }

  zatwierdzNazwe(): void {
    zakoncz();
  }

  porzucNazwe(): void {
    cofnijNaEkranie();
    zakoncz();
  }

  async otworz(ktory: KtoryElement = 'pierwszy'): Promise<void> {
    if (this.rodzaj !== 'rama' && this.rodzaj !== 'strop') throw new Error('Tylko rama i strop mają elementy.');

    if (!(await otworzNaEkranie(ID[this.rodzaj][ktory]))) throw new Error('Element się nie otworzył.');
    const id = ID[this.rodzaj][ktory];

    if (!this.wysokosciNaPoczatku.has(id)) this.wysokosciNaPoczatku.set(id, wysokoscNaEkranie());
  }

  wroc(): void {
    if (useUklad.getState().pret) zamknijPret();
    else wrocDoStropu();
  }

  async agentZmienia(v: number): Promise<void> {
    const { tresc } = dokument();
    zrobione(await zlec({ co: 'zapisz', wersja: await wersja(), tresc: rysunekZ(tresc, v), opis: `zmiana ${v}` }));
  }

  async agent(co: 'cofnij' | 'ponow'): Promise<void> {
    zrobione(await zlec({ co, wersja: await wersja() }));
  }

  kliknijDymek(): void {
    this.klik?.();
  }

  async otworzPrzykladIWroc(): Promise<void> {
    await otworzPrzyklad(projektStartowy());

    if (dokument().zrodlo !== null || !jestBelka(dokument().tresc)) throw new Error('Przykład się nie otworzył.');
    this.klik?.();
    await vi.waitFor(() => { if (jestBelka(dokument().tresc)) throw new Error('Dokument jeszcze nie wrócił.'); });
  }

  readonly cofnij = cofnijNaEkranie;

  readonly ponow = ponowNaEkranie;
}

const poId = (a: { readonly id: string }, b: { readonly id: string }): number => a.id.localeCompare(b.id);

const bezCzasu = (t: Tresc): string => JSON.stringify({ ...t, agent: t.agent?.map(({ co }) => co), ...(jestUkladem(t) && { elementy: t.elementy?.toSorted(poId) }) });

const NIE_MA: readonly Tresc[] = [];

interface Stos {
  readonly teraz: Tresc;
  readonly przeszlosc: readonly Tresc[];
  readonly przyszlosc: readonly Tresc[];
}

function stos(): Stos {
  const [q, t, u, p] = [usePowierzchnia.getState(), useTeczka.getState(), useUklad.getState(), useProjekt.getState()];

  if (q.powierzchnia) return { teraz: q.powierzchnia, przeszlosc: q.przeszlosc, przyszlosc: q.przyszlosc };

  if (t.teczka) return { teraz: t.teczka, przeszlosc: t.przeszlosc, przyszlosc: t.przyszlosc };

  if (u.uklad) return { teraz: u.uklad, przeszlosc: u.przeszlosc, przyszlosc: u.przyszlosc };

  return { teraz: p.projekt, przeszlosc: p.przeszlosc, przyszlosc: p.przyszlosc };
}

export interface Widac {
  readonly dok: string;
  readonly przed: readonly string[];
  readonly po: readonly string[];
  readonly element: string;
  readonly cofnij: boolean;
  readonly ponow: boolean;
}

export function widac(): Widac {
  const { teraz, przeszlosc, przyszlosc } = stos();
  const { pret } = useUklad.getState();
  const element = otwarty();
  const wElemencie = (kierunek: Kierunek): readonly Tresc[] => (element ? (pret ? useProjekt : useUklad).getState()[kierunek] : NIE_MA);
  const swieci = (kierunek: Kierunek): boolean => moznaPodElementem(kierunek) || (element ? wElemencie(kierunek) : { przeszlosc, przyszlosc }[kierunek]).length > 0;

  return {
    dok: bezCzasu(teraz), przed: przeszlosc.map(bezCzasu), po: przyszlosc.map(bezCzasu),
    element: element ? `${element.element.id} ${wElemencie('przeszlosc').length} ${wElemencie('przyszlosc').length}` : '',
    cofnij: swieci('przeszlosc'), ponow: swieci('przyszlosc'),
  };
}

export const idElementu = (rodzaj: RodzajDokumentu, ktory: string): string => ((rodzaj === 'rama' || rodzaj === 'strop') && (ktory === 'pierwszy' || ktory === 'drugi') ? ID[rodzaj][ktory] : ktory);

export function bezSerweraIOkna(): void {
  let numer = 0;

  vi.stubGlobal('fetch', (_: string, { method = 'GET' }: RequestInit = {}) => {
    numer += 1;

    return Promise.resolve(Response.json(method === 'GET' ? [] : { id: `p${numer}`, rewizja: 1, nazwa: '', zmieniono: '2026-12-30T00:00:00Z' }));
  });
  vi.stubGlobal('document', { visibilityState: 'visible' });
}
