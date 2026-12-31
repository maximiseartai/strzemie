/** Próby poza wątkiem ekranu. Dwie części programu, które pytają o tę samą belkę, dostają jedno liczenie. */
import type { Projekt, Proba } from '@strzemie/silnik';
import { kolejkaKawalkow } from './kolejka-watku.ts';
import type { KawalekProby, Materialy, RuchBelki, Zlecenie } from './zniszczenie.worker.ts';

export type { Materialy } from './zniszczenie.worker.ts';

export interface Badanie {
  proba: Proba | null;
  /** Dlaczego próby nie da się zrobić. Gdy mimo to jest `proba`, belka pęka pod własnym ciężarem i `proba` mówi gdzie. */
  powod: string | null;
  /** null, dopóki nie jest policzony albo gdy nie był potrzebny. */
  ruch: RuchBelki | BrakRuchu | null;
}

export type BrakRuchu = 'przerwany' | 'awaria';

export const jestRuchem = (ruch: Badanie['ruch']): ruch is RuchBelki => ruch !== null && ruch !== 'przerwany' && ruch !== 'awaria';

/**
 * Tyle czekamy na sam ruch, ms. Zwykle trwa do 0,2 s, na wolnym komputerze sekundę. Tylko bardzo cienkie belki, na przykład 14 cm na 24 mm,
 * wymagają tak drobnych kroków czasu, że liczyłyby się pół minuty, a w tym czasie nie dałoby się zbadać żadnej następnej.
 */
export const NAJDLUZEJ_MS = 5000;

type Policzone = { readonly co: 'nosnosc'; readonly mnoznik: number | null } | { readonly co: 'proba'; readonly badanie: Badanie };

export interface UmowaProb {
  readonly pytanie: Zlecenie;
  readonly kawalek: KawalekProby;
  readonly odpowiedz: Policzone;
}

function dolacz(dotad: Policzone | null, kawalek: KawalekProby): Policzone {
  if (kawalek.co === 'nosnosc') return kawalek;
  const wczesniej: Badanie = dotad?.co === 'proba' ? dotad.badanie : { proba: null, powod: null, ruch: null };

  return { co: 'proba', badanie: kawalek.co === 'ruch' ? { ...wczesniej, ruch: kawalek.ruch } : { proba: kawalek.proba, powod: kawalek.powod, ruch: null } };
}

function toSamo(a: Zlecenie, b: Zlecenie): boolean {
  if (a.projekt !== b.projekt) return false;

  if (a.co === 'nosnosc' || b.co === 'nosnosc') return a.co === b.co;

  return a.materialy === b.materialy && a.ruch === b.ruch && a.nosnoscScinaniaRazy === b.nosnoscScinaniaRazy;
}

const liczenie = kolejkaKawalkow<UmowaProb>(() => new Worker(new URL('./zniszczenie.worker.ts', import.meta.url), { type: 'module' }), dolacz, {
  toSamo, gdyNiktNieCzeka: () => 'przerwijPoKawalku', najdluzejPoKawalkuMs: NAJDLUZEJ_MS,
});

const pytajacy = new Map<string, symbol>();

function kto(nazwa: string): symbol {
  const znany = pytajacy.get(nazwa) ?? Symbol(nazwa);
  pytajacy.set(nazwa, znany);

  return znany;
}

/** Ile razy trzeba zwiększyć obciążenie, żeby belka pękła. Odpowiedź nie przychodzi, gdy zdążyło ją zastąpić nowsze pytanie. */
export function zapytajONosnosc(projekt: Projekt, gotowe: (mnoznik: number | null) => void): void {
  if (typeof Worker === 'undefined') return;
  liczenie.zapytaj(kto('nosnosc'), { co: 'nosnosc', projekt }, ({ wynik }) => gotowe(wynik?.co === 'nosnosc' ? wynik.mnoznik : null));
}

/** Próba ma kilka MB, więc pamiętamy tylko ostatnie: tyle wystarcza, żeby cofnięcie zmiany działało od razu. */
const PAMIETANE = 6;
const pamiec = new Map<string, Badanie>();
const numery = new WeakMap<Projekt, number>();
let ostatniNumer = 0;

function klucz(projekt: Projekt, materialy: Materialy, nosnoscScinaniaRazy: number): string {
  let nr = numery.get(projekt);
  if (nr === undefined) numery.set(projekt, (nr = ++ostatniNumer));
  return `${nr} ${materialy} ${nosnoscScinaniaRazy}`;
}

function zapamietaj(k: string, b: Badanie): void {
  pamiec.delete(k);
  pamiec.set(k, b);
  for (const stary of [...pamiec.keys()].slice(0, -PAMIETANE)) pamiec.delete(stary);
}

/**
 * Bada belkę. `gotowe` woła od razu, gdy wynik jest w pamięci, a dwa razy, gdy po próbie przychodzi jeszcze ruch.
 * `nazwa` rozdziela pytających: nowe pytanie zastępuje tylko poprzednie od tej samej części programu.
 */
export function zbadaj(nazwa: string, projekt: Projekt, materialy: Materialy, ruch: 'zawsze' | 'gdyPeka', gotowe: (b: Badanie) => void, nosnoscScinaniaRazy = 1): void {
  const k = klucz(projekt, materialy, nosnoscScinaniaRazy);
  const znane = pamiec.get(k);

  if (znane && !(znane.proba && !znane.ruch && (ruch === 'zawsze' || znane.proba.mnoznikGraniczny <= 1))) {
    liczenie.odwolaj(kto(nazwa));

    return gotowe(znane);
  }

  if (typeof Worker === 'undefined') return;
  let proba: Badanie | null = null;

  liczenie.zapytaj(kto(nazwa), { co: 'proba', projekt, materialy, ruch, nosnoscScinaniaRazy }, ({ stan, wynik }) => {
    const badanie = wynik?.co === 'proba' ? wynik.badanie : { proba: null, powod: null, ruch: null };
    const bezRuchu = proba ?? badanie;
    const juzPowiedziane = proba !== null;

    if (badanie.proba || badanie.powod !== null) proba = bezRuchu;

    if (stan === 'nieudane') return gotowe({ ...bezRuchu, ruch: 'awaria' });
    const cale = { ...bezRuchu, ruch: stan === 'zaDlugo' ? 'przerwany' as const : badanie.ruch };

    if (stan !== 'liczy') zapamietaj(k, cale);

    if (!juzPowiedziane || cale.ruch !== null) gotowe(cale);
  });
}
