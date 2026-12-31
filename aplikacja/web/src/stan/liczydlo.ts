/** Kolejka do wątku, który liczy próby. Robi jedną rzecz naraz, a z czekających zostaje najnowsza od każdego pytającego. */
import type { Projekt, Proba } from '@strzemie/silnik';
import type { Materialy, RuchBelki, Wiadomosc, Zlecenie } from './zniszczenie.worker.ts';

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

type Odpowiedz = Wiadomosc | { readonly co: BrakRuchu; readonly koniec: true };

/**
 * Tyle czekamy na sam ruch, ms. Zwykle trwa do 0,2 s, na wolnym komputerze sekundę. Tylko bardzo cienkie belki, na przykład 14 cm na 24 mm,
 * wymagają tak drobnych kroków czasu, że liczyłyby się pół minuty, a w tym czasie nie dałoby się zbadać żadnej następnej.
 */
export const NAJDLUZEJ_MS = 5000;

interface Czekajace {
  zlecenie: Zlecenie;
  odbior: (w: Odpowiedz) => void;
  /** Prawda, gdy odpowiedź była już w pamięci i wątku nie trzeba pytać. */
  zPamieci?: () => boolean;
}

let pracownik: Worker | null = null;
let liczone: Czekajace | null = null;
let zegar: ReturnType<typeof setTimeout> | undefined;
const czekajace = new Map<string, Czekajace>();

function odbierz(w: Odpowiedz): void {
  const z = liczone;
  clearTimeout(zegar);
  if (w.koniec) liczone = null;
  // Czas liczy się dopiero od próby, więc wolno pobierany kod obliczeń niczego nie przerywa.
  else zegar = setTimeout(przerwij, NAJDLUZEJ_MS);
  z?.odbior(w);
  wezNastepne();
}

/** Trwającego obliczenia nie da się zatrzymać inaczej niż razem z wątkiem. Następne zlecenie uruchomi nowy. */
function porzucWatek(co: BrakRuchu): void {
  pracownik?.terminate();
  pracownik = null;
  odbierz({ co, koniec: true });
}

const przerwij = (): void => porzucWatek('przerwany');

function uruchom(): Worker {
  const w = new Worker(new URL('./zniszczenie.worker.ts', import.meta.url), { type: 'module' });
  w.onmessage = ({ data }: MessageEvent<Wiadomosc>) => odbierz(data);
  w.onerror = () => porzucWatek('awaria');
  return w;
}

function wezNastepne(): void {
  if (typeof Worker === 'undefined') return;
  for (const [kto, z] of czekajace) {
    if (liczone) return;
    czekajace.delete(kto);
    if (z.zPamieci?.()) continue;
    liczone = z;
    (pracownik ??= uruchom()).postMessage(z.zlecenie);
  }
}

function zlec(kto: string, z: Czekajace): void {
  // Usunięcie przed dopisaniem przesuwa zlecenie na koniec kolejki.
  czekajace.delete(kto);
  czekajace.set(kto, z);
  wezNastepne();
}

/** Ile razy trzeba zwiększyć obciążenie, żeby belka pękła. Odpowiedź nie przychodzi, gdy zdążyło ją zastąpić nowsze pytanie. */
export function zapytajONosnosc(projekt: Projekt, gotowe: (mnoznik: number | null) => void): void {
  zlec('nosnosc', { zlecenie: { co: 'nosnosc', projekt }, odbior: (w) => gotowe(w.co === 'nosnosc' ? w.mnoznik : null) });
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

/**
 * Bada belkę. `gotowe` woła od razu, gdy wynik jest w pamięci, a dwa razy, gdy po próbie przychodzi jeszcze ruch.
 * `kto` rozdziela pytających: nowe pytanie zastępuje tylko poprzednie od tej samej części programu.
 */
export function zbadaj(kto: string, projekt: Projekt, materialy: Materialy, ruch: 'zawsze' | 'gdyPeka', gotowe: (b: Badanie) => void, nosnoscScinaniaRazy = 1): void {
  const k = klucz(projekt, materialy, nosnoscScinaniaRazy);
  const zPamieci = (): boolean => {
    const b = pamiec.get(k);
    const brakRuchu = b?.proba && !b.ruch && (ruch === 'zawsze' || b.proba.mnoznikGraniczny <= 1);
    if (!b || brakRuchu) return false;
    gotowe(b);
    return true;
  };
  if (zPamieci()) {
    czekajace.delete(kto);
    return;
  }
  const zapamietaj = (b: Badanie) => {
    pamiec.delete(k);
    pamiec.set(k, b);
    for (const stary of [...pamiec.keys()].slice(0, -PAMIETANE)) pamiec.delete(stary);
    gotowe(b);
  };
  let [proba, powod]: [Proba | null, string | null] = [null, null];
  zlec(kto, {
    zPamieci, zlecenie: { co: 'proba', projekt, materialy, ruch, nosnoscScinaniaRazy },
    odbior(w) {
      if (w.co === 'awaria') gotowe({ proba, powod, ruch: w.co });
      else if (w.co === 'proba') {
        [proba, powod] = [w.proba, w.powod];
        zapamietaj({ proba, powod, ruch: null });
      } else if (w.co !== 'nosnosc') zapamietaj({ proba, powod, ruch: w.co === 'ruch' ? w.ruch : w.co });
    },
  });
}
