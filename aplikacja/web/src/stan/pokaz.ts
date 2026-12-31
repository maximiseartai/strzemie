/**
 * Odtwarzanie pęknięcia. Najpierw obciążenie rośnie, potem płynie prawdziwy czas od pęknięcia, tylko zwolniony.
 * Bez Reacta i bez własnego zegara, więc każdą chwilę da się ustawić, zatrzymać i powtórzyć.
 */
import type { Chwila, Proba, PrzebiegZniszczenia } from '@strzemie/silnik';
import type { SiatkiRozpadu } from '../scena/rozpad-siatki.ts';
import { element, wymagane } from '@strzemie/silnik/krotki';

/** Ile razy najwyżej zwalniamy. Samo pęknięcie trwa kilka milisekund, więc bez tego nikt by go nie zobaczył. */
export const NAJWOLNIEJ = 10;
/** Na ekranie nic nie porusza się szybciej niż tyle metrów belki na sekundę: oko nadąża za połową wysokości belki na pół sekundy. */
const PREDKOSC_NA_EKRANIE = 0.45;
const ZWOLNIENIE_ODLAMKOW = 2.5;
const CZAS_PEKANIA = 0.09;
/** Połowa okna, w którym wygładzamy zmiany tempa, s. Skok tempa wygląda jak zacięcie. */
const WYGLADZENIE = 0.03;

export interface OsCzasu {
  /** Długość pokazu na ekranie, s. */
  dlugosc: number;
  /** Ile razy najwolniej płynie czas. */
  zwolnienie: number;
  prawdziwy(pokazane: number): number;
  wyswietlany(t: number): number;
}

/** Prędkość najszybszego końca którejś części, m/s, w klatce `k`. */
function najszybszaCzesc(p: PrzebiegZniszczenia, k: number): number {
  const a = Math.max(k - 1, 0);
  const b = Math.min(k + 1, p.klatki - 1);
  const dt = Math.max(b - a, 1) * p.dt;
  return p.czesci.reduce((m, c) => {
    const v = (i: number) => (wymagane(c.ruch[4 * b + i], 'ruch') - wymagane(c.ruch[4 * a + i], 'ruch')) / dt;
    const r = Math.max(c.doX - c.srodek.x, c.srodek.x - c.odX);
    return Math.max(m, Math.hypot(v(0), v(1)) + Math.abs(v(2)) * r + Math.abs(v(3)) * 0.3);
  }, 0);
}

/** Wolno tam, gdzie coś pęka albo szybko leci, a w prawdziwym tempie tam, gdzie belka dopiero siada. */
export function osCzasu(p: PrzebiegZniszczenia): OsCzasu {
  const n = Math.max(p.klatki, Math.ceil(p.czas / p.dt) + 1);
  const zwolnienia = Float64Array.from({ length: n }, (_, k) => {
    const t = k * p.dt;
    const ruch = k < p.klatki ? najszybszaCzesc(p, k) / PREDKOSC_NA_EKRANIE : 1;
    const pekniecie = p.mechanizm === 'zginanie' ? 0 : NAJWOLNIEJ * Math.max(0, 1 - t / CZAS_PEKANIA);
    const odlamki = p.odlamki.some((o) => !o.okruch && t > o.t && t < wymagane(o.lot.at(-1), 'punkt lotu kamery').t) ? ZWOLNIENIE_ODLAMKOW : 1;
    return Math.min(NAJWOLNIEJ, Math.max(1, ruch, pekniecie, odlamki));
  });
  const okno = Math.round(WYGLADZENIE / p.dt);
  const gladkie = zwolnienia.map((_, k) => {
    const wycinek = zwolnienia.subarray(Math.max(0, k - okno), k + okno + 1);
    return wycinek.reduce((s, v) => s + v, 0) / wycinek.length;
  });
  const suma = new Float64Array(n);
  for (let k = 1; k < n; k++) suma[k] = element(suma, k - 1) + ((wymagane(gladkie[k - 1], 'gładki punkt') + wymagane(gladkie[k], 'gładki punkt')) / 2) * p.dt;
  const dlugosc = element(suma, n - 1);
  return {
    dlugosc,
    zwolnienie: Math.round(gladkie.reduce((m, v) => Math.max(m, v), 1)),
    prawdziwy(pokazane) {
      if (pokazane >= dlugosc) return p.czas;
      let [a, b] = [0, n - 1];
      while (b - a > 1) {
        const s = (a + b) >> 1;
        if (element(suma, s) <= pokazane) a = s;
        else b = s;
      }
      return Math.min(p.czas, (a + (pokazane - element(suma, a)) / Math.max(element(suma, b) - element(suma, a), 1e-9)) * p.dt);
    },
    wyswietlany(t) {
      const k = Math.min(Math.max(t / p.dt, 0), n - 1.001);
      const a = Math.floor(k);
      return element(suma, a) + (element(suma, a + 1) - element(suma, a)) * (k - a);
    },
  };
}

/** Część pokazu przed pęknięciem, w której rośnie obciążenie. */
export interface Dojscie {
  /** Od jakiej części niszczącego obciążenia zaczynamy. */
  od: number;
  /** Ile trwa, s. */
  czas: number;
  /** Jaką część suwaka zajmuje. Zero, gdy obciążenie ma własny. */
  naSuwaku: number;
  /** Zwalnia przed pęknięciem. Suwak obciążenia musi być równomierny. */
  zwalnia: boolean;
  /** Części niszczącego obciążenia, przy których odtwarzanie zwalnia, bo jest na co popatrzeć. */
  przystanki: readonly number[];
}

/** Na belce pod obciążeniem użytkownika: krótko, bo pytanie brzmi, jak pęka, a nie przy jakiej sile. */
export const KROTKIE_DOJSCIE: Dojscie = { od: 0.55, czas: 0.9, naSuwaku: 0.12, zwalnia: true, przystanki: [] };

/** W próbie: od zera i równo, bo obciążenie ma tam własną oś. */
export const CALE_DOJSCIE: Dojscie = { od: 0, czas: 5, naSuwaku: 0, zwalnia: false, przystanki: [] };

/** Jak blisko przystanku, w częściach niszczącego obciążenia, i do jakiej części zwykłego tempa zwalnia odtwarzanie. */
const PRZY_PRZYSTANKU = { zasieg: 0.05, tempo: 0.2 };

/** Zależy tylko od miejsca, więc nie ma znaczenia, skąd odtwarzanie tam doszło ani czy ktoś je przerwał. */
function tempoDojscia(udzial: number, przystanki: readonly number[]): number {
  const najblizej = przystanki.reduce((d, p) => Math.min(d, Math.abs(udzial - p)), Infinity);
  const u = Math.min(najblizej / PRZY_PRZYSTANKU.zasieg, 1);
  return PRZY_PRZYSTANKU.tempo + (1 - PRZY_PRZYSTANKU.tempo) * u * u * (3 - 2 * u);
}

/** Oś obciążenia sięga do pęknięcia, a gdy belka pęka wcześniej, do obciążenia z projektu. W wielokrotnościach tego obciążenia. */
export const koniecOsi = ({ mnoznikGraniczny }: Pick<Proba, 'mnoznikGraniczny'>): number => Math.max(mnoznikGraniczny, 1);

/** Pęknięcie policzone do końca: ruch i gotowe kształty kawałków. */
export interface Zniszczona {
  readonly proba: Proba;
  readonly przebieg: PrzebiegZniszczenia;
  readonly siatki: SiatkiRozpadu;
}

export interface Pokaz extends Zniszczona {
  /** Belka nie unosi nawet samej siebie, więc rośnie także jej ciężar. */
  readonly podWlasnymCiezarem: boolean;
  readonly dojscie: Dojscie;
  /** s. Ujemne: obciążenie dopiero rośnie. Od zera: prawdziwy czas od pęknięcia. */
  readonly t: number;
  readonly gra: boolean;
  /** Obciążenie jako część niszczącego. */
  readonly udzial: number;
  /** Obciążenie jako wielokrotność tego z projektu. */
  readonly mnoznik: number;
  /** Chwila, w której obciążenie jest podaną częścią niszczącego. */
  chwilaObciazenia(udzial: number): number;
  /** Miejsce na suwaku, 0 do 1. */
  readonly miejsce: number;
  /** Ile razy najwolniej płynie czas na obrazie. */
  readonly zwolnienie: number;
  /** Ostatnie zdarzenie. null = belka jeszcze niesie. */
  readonly chwila: Chwila | null;
  ustaw(t: number): void;
  ustawMiejsce(s: number): void;
  naSuwaku(t: number): number;
  /** Od bieżącej chwili, a po końcu od początku. */
  graj(): void;
  odPoczatku(): void;
  stoj(): void;
  /** Przesuwa czas o `dt` sekund na ekranie. */
  krok(dt: number): void;
  posun(dt: number): void;
  sluchaj(f: () => void): () => void;
}

const lagodnie = (u: number) => 1 - (1 - u) ** 2;

export interface WspolneSterowanie {
  gra: () => boolean;
  graj: () => void;
  stoj: () => void;
}

export function utworzPokaz({ proba, przebieg, siatki }: Zniszczona, dojscie: Dojscie = KROTKIE_DOJSCIE, podWlasnymCiezarem = false, wspolne: WspolneSterowanie | null = null): Pokaz {
  const os = osCzasu(przebieg);
  const { czas } = przebieg;
  const sluchacze = new Set<() => void>();
  let t = -dojscie.czas;
  let gra = false;
  /** Położenie na osi ekranu. Czas liczymy z niego, a nie na odwrót, bo inaczej błąd by narastał. */
  let pokazane = 0;
  const powiadom = () => { for (const f of sluchacze) f(); };
  const ustawT = (nowe: number) => {
    t = Math.min(Math.max(nowe, -dojscie.czas), czas);
    pokazane = os.wyswietlany(Math.max(t, 0));
  };
  const udzial = () => {
    const u = Math.min(Math.max(1 + t / dojscie.czas, 0), 1);
    return dojscie.od + (1 - dojscie.od) * (dojscie.zwalnia ? lagodnie(u) : u);
  };
  const naSuwaku = (v: number) => (v < 0 ? dojscie.naSuwaku * (1 + v / dojscie.czas) : dojscie.naSuwaku + (1 - dojscie.naSuwaku) * (v >= czas ? 1 : os.wyswietlany(v) / os.dlugosc));

  const posun = (dt: number): void => {
    if (t < 0) {
      // Pęknięcie zaczyna się zawsze od chwili zero, także gdy klatka przyszła za późno.
      t = Math.min(t + dt * tempoDojscia(udzial(), dojscie.przystanki), 0);
      pokazane = 0;
    } else {
      pokazane += dt;
      t = os.prawdziwy(pokazane);
      if (t >= czas) gra = false;
    }
    powiadom();
  };

  return {
    proba, przebieg, siatki, podWlasnymCiezarem, dojscie, naSuwaku, zwolnienie: os.zwolnienie,
    get t() { return t; },
    get gra() { return wspolne ? wspolne.gra() : gra; },
    get udzial() { return udzial(); },
    get mnoznik() { return udzial() * proba.mnoznikGraniczny; },
    chwilaObciazenia(udzial) {
      const v = Math.min(Math.max((udzial - dojscie.od) / (1 - dojscie.od), 0), 1);
      return dojscie.czas * ((dojscie.zwalnia ? 1 - Math.sqrt(1 - v) : v) - 1);
    },
    get miejsce() { return naSuwaku(t); },
    get chwila() { return t < 0 ? null : (przebieg.chwile.findLast((c) => c.t <= t + 1e-6) ?? null); },
    ustaw(nowe) {
      gra = false;
      ustawT(nowe);
      powiadom();
    },
    ustawMiejsce(s) {
      gra = false;
      ustawT(s < dojscie.naSuwaku ? (s / dojscie.naSuwaku - 1) * dojscie.czas : s >= 1 ? czas : os.prawdziwy(((s - dojscie.naSuwaku) / (1 - dojscie.naSuwaku)) * os.dlugosc));
      powiadom();
    },
    graj() {
      if (wspolne) {
        wspolne.graj();

        return;
      }

      if (t >= czas) ustawT(-dojscie.czas);
      gra = true;
      powiadom();
    },
    odPoczatku() {
      ustawT(-dojscie.czas);
      gra = true;
      powiadom();
    },
    stoj() {
      if (wspolne) {
        wspolne.stoj();

        return;
      }

      if (!gra) return;
      gra = false;
      powiadom();
    },
    krok(dt) {
      if (gra) posun(dt);
    },
    posun,
    sluchaj(f) {
      sluchacze.add(f);
      return () => void sluchacze.delete(f);
    },
  };
}

/** Zdarzenia warte kreski na suwaku. Bezruch to po prostu jego koniec. */
export const chwilePekania = ({ chwile }: PrzebiegZniszczenia): number[] => chwile.filter((c) => c.rodzaj !== 'spoczynek').map((c) => c.t);

/**
 * Trzy nieruchome chwile zamiast filmu: tuż przed pęknięciem, w trakcie i po wszystkim. Środkowa pokazuje ostatnie zdarzenie
 * przed uderzeniem o podłogę, bo widać na niej już, co puściło.
 */
export function trzyChwile({ chwile, czas }: PrzebiegZniszczenia): [przed: number, wTrakcie: number, po: number] {
  const upadek = chwile.find((c) => c.rodzaj === 'uderzenie')?.t ?? 0.6 * czas;
  const ostatnie = chwile.findLast((c) => c.t > 0 && c.t < upadek && c.rodzaj !== 'spoczynek')?.t ?? upadek / 2;
  return [-1e-6, Math.min(ostatnie + 0.04, (ostatnie + upadek) / 2), czas];
}
