/** Liczenie wariantów kawałkami: przykłady widać od razu, a reszta dochodzi, gdy nikt nie zmienił zadania w międzyczasie. */
import { ileRoznych, kolejka, wykrywalnosc, type Kolejka, type PowodOdrzucenia, type Wariant, type Wyniki, type Zadanie } from '@strzemie/zadania';

export interface Zlecenie {
  zadanie: Zadanie;
  /** Numery do klucza. */
  od: number;
  ile: number;
  /** Czy potrzebne są też przykłady, liczba różnych belek i wykrywanie błędów. Student ich nie potrzebuje. */
  podglad: boolean;
}

export interface Postep {
  /** Pierwsze belki z kolejki, do pokazania i do rozrzutu wyników. */
  probka: Wariant[];
  roznych: { ile: number; dokladnie: boolean };
  sprawdzonych: number;
  odrzucone: Record<PowodOdrzucenia, number>;
  /** null = jeszcze się liczy. */
  bledy: { nazwa: string; udzial: Wyniki }[] | null;
  klucz: Wariant[] | null;
}

/** Tyle belek wystarcza, żeby oszacować całość i zobaczyć rozrzut wyników. */
const PROBKA = 60;
/** Tyle kombinacji liczymy do końca, więc zamiast „około” stoi dokładna liczba. */
const DO_KONCA = 400;
/** Błędy liczy się osobno na każdej belce, więc na mniejszej próbce. */
const NA_BLEDY = 16;

/** Od pytań i błędów numery nie zależą, więc po ich zmianie kolejka zostaje. */
const wyznaczaNumery = ({ element, wzor, parametry, dane, dopuszczalne, ziarno }: Zadanie): string => JSON.stringify([element, wzor, parametry, dane, dopuszczalne, ziarno]);
let ostatnia: { klucz: string; kolejka: Kolejka } | null = null;

export function* licz({ zadanie, od, ile, podglad }: Zlecenie): Generator<Postep, undefined> {
  const klucz = wyznaczaNumery(zadanie);
  if (ostatnia?.klucz !== klucz) ostatnia = { klucz, kolejka: kolejka(zadanie) };
  const k = ostatnia.kolejka;
  const postep: Postep = { probka: [], roznych: ileRoznych(k), sprawdzonych: 0, odrzucone: k.odrzucone, bledy: null, klucz: null };
  const zProbka = () => ({ ...postep, probka: k.warianty.slice(0, PROBKA), roznych: ileRoznych(k), sprawdzonych: k.sprawdzonych, odrzucone: { ...k.odrzucone } });
  if (podglad) {
    for (const n of [6, NA_BLEDY, PROBKA]) {
      k.doNumeru(n);
      yield Object.assign(postep, zProbka());
    }
    postep.bledy = wykrywalnosc(zadanie, k.warianty.slice(0, NA_BLEDY));
    yield postep;
  }
  const doKtorego = od + ile - 1;
  for (let n = Math.min(k.warianty.length, doKtorego); n < doKtorego && !k.koniec;) {
    n = Math.min(n + 40, doKtorego);
    k.doNumeru(n);
    yield postep;
  }
  postep.klucz = k.warianty.slice(od - 1, doKtorego);
  yield postep;
  if (podglad && k.kombinacji <= DO_KONCA) {
    k.doNumeru(k.kombinacji);
    yield Object.assign(postep, zProbka());
  }

  return undefined;
}
