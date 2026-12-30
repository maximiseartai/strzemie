/** Składanie zestawu w kilku wątkach. Wynik nie zależy od liczby wątków, bo porcje odbieramy w kolejności ciągu. */
import { Worker } from 'node:worker_threads';
import { SCHEMAT_BELKI, zZestaw, type IdZakresu, type IdZbioru, type Losowanie, type Rekord, type Zestaw } from './rekord.ts';
import { zalozeniaZestawu } from './belka.ts';
import { PRZEDROSTKI, przeplec, ziarnoCzesci, type Czesc, type Porcja, type WynikKandydata } from './losowanie.ts';
import pakietSilnika from '../../silnik/package.json' with { type: 'json' };

/** Silnik, który policzy nowy zestaw. */
export const WERSJA_SILNIKA = `${pakietSilnika.name} ${pakietSilnika.version}`;

const NAJWIECEJ_WATKOW = 4;
/** Na wątek przypada co najmniej tyle belek. Dla mniejszych zestawów start wątku trwa dłużej niż liczenie. */
const BELEK_NA_WATEK = 150;
/** Kandydatów w porcji. W `trudny` prawie wszyscy odpadają od razu, więc porcja może być większa. */
const PORCJA: Record<IdZakresu, number> = { podstawowy: 128, poza_zakresem: 128, trudny: 2048 };
/** Tylu kandydatów na jedną przyjętą belkę oznacza, że zakres jest źle ustawiony. */
const NAJWIECEJ_PROB_NA_BELKE = 5000;

export interface OpcjeZestawu {
  zbior: IdZbioru;
  ziarno: number;
  czesci: readonly Czesc[];
  /** Klucze przekrojów z innych zbiorów, których ten nie może powtórzyć. */
  pomin?: ReadonlySet<string>;
}

export async function generujZestaw({ zbior, ziarno, czesci, pomin = new Set() }: OpcjeZestawu): Promise<Zestaw> {
  const razem = czesci.reduce((s, c) => s + c.liczba, 0);
  const watki = Array.from({ length: Math.min(NAJWIECEJ_WATKOW, Math.ceil(razem / BELEK_NA_WATEK)) }, otworzWatek);
  try {
    const listy: WynikCzesci[] = [];
    for (const [nr, czesc] of czesci.entries()) {
      listy.push(await zbierz(watki, { zakres: czesc.zakres, ziarno: ziarnoCzesci(ziarno, zbior, nr), pomin }, czesc.liczba));
    }
    const rekordy = przeplec(listy.map((l) => l.belki), ziarno)
      .map((r, i) => ({ id: `${PRZEDROSTKI[zbior]}-${String(i + 1).padStart(6, '0')}`, zbior, ...r }));
    return zZestaw.parse({
      schemat: SCHEMAT_BELKI, norma: 'PN-EN 1992-1-1:2008 + NA (Ap3:2018-08)', silnik: WERSJA_SILNIKA,
      ziarno, zalozenia: zalozeniaZestawu(), losowanie: listy.map((l) => l.losowanie), rekordy,
    });
  } finally {
    await Promise.all(watki.map((w) => w.zamknij()));
  }
}

interface Watek {
  policz(porcja: Porcja): Promise<WynikKandydata[]>;
  zamknij(): Promise<unknown>;
}

function otworzWatek(): Watek {
  const watek = new Worker(new URL('./robotnik.ts', import.meta.url));
  const oczekujace: PromiseWithResolvers<WynikKandydata[]>[] = [];
  watek.on('message', (wynik: WynikKandydata[]) => oczekujace.shift()!.resolve(wynik));
  watek.on('error', (e) => { for (const o of oczekujace.splice(0)) o.reject(e); });
  return {
    policz(porcja) {
      const o = Promise.withResolvers<WynikKandydata[]>();
      // Porcje zlecone na zapas mogą zostać porzucone, więc ich błąd nie może być nieobsłużony.
      o.promise.catch(() => {});
      oczekujace.push(o);
      watek.postMessage(porcja);
      return o.promise;
    },
    zamknij: () => watek.terminate(),
  };
}

interface WynikCzesci {
  belki: Omit<Rekord, 'id' | 'zbior'>[];
  losowanie: Losowanie;
}

async function zbierz(watki: Watek[], wspolne: Omit<Porcja, 'od' | 'ile'>, liczba: number): Promise<WynikCzesci> {
  const belki: WynikCzesci['belki'] = [];
  const odrzucone: Losowanie['odrzucone'] = {};
  const ile = PORCJA[wspolne.zakres];
  let kandydaci = 0;
  let zlecone = 0;
  const wDrodze: Promise<WynikKandydata[]>[] = [];
  const zlec = () => {
    wDrodze.push(watki[zlecone % watki.length]!.policz({ ...wspolne, od: zlecone * ile, ile }));
    zlecone++;
  };
  while (belki.length < liczba) {
    if (kandydaci > liczba * NAJWIECEJ_PROB_NA_BELKE) throw new Error(`Za mało wykonalnych belek w zakresie ${wspolne.zakres}.`);
    while (wDrodze.length < 2 * watki.length) zlec();
    for (const wynik of await wDrodze.shift()!) {
      if (belki.length === liczba) break;
      kandydaci++;
      if (typeof wynik === 'string') odrzucone[wynik] = (odrzucone[wynik] ?? 0) + 1;
      else belki.push(wynik);
    }
  }
  return { belki, losowanie: { zakres: wspolne.zakres, przyjete: belki.length, kandydaci, odrzucone } };
}
