/** Skale kolorów. Każda jest przywiązana do materiału lub granicy, więc kolor znaczy to samo po zmianie obciążenia. */
import type { Model } from '@strzemie/silnik';
import type { Wielkosc } from '../format.ts';
import { ZAKRES } from '../pozar/obraz.ts';
import type { IdMapy } from '../stan/widok.ts';
import type { Wytrzymalosci } from '../stan/wytrzymalosci.ts';
import { zapisKrotko } from '@strzemie/silnik/zapis';
import { wymagane } from '@strzemie/silnik/krotki';

export const NAZWA_MAPY: Record<IdMapy, string> = {
  wytezenie: 'Wytężenie', ugiecie: 'Ugięcie', betonNaprezenia: 'Naprężenia w betonie', stalNaprezenia: 'Naprężenia w stali', rysy: 'Rysy', temperatura: 'Temperatura', brak: 'Bez kolorów',
};

export interface Skala {
  tytul: string;
  wielkosc: Wielkosc;
  /** Wartość na dole paska. Ujemna = skala dwubiegunowa z zerem w połowie. */
  dol: number;
  gora: number;
  /** Kolory CSS od dołu do góry paska. */
  kolory: readonly [string, string, string];
  /** Znaczenie końców paska. null, gdy mówią je same liczby. */
  slowoGora: string | null;
  slowoDol: string | null;
  /** Co znaczy czerwony koniec paska. */
  ponad: string;
}

/** Beton bez naprężeń ma kolor samego betonu, więc zostaje na wierzchu to, co pracuje. */
export const NAPREZENIA = ['var(--sciskanie)', 'color-mix(in oklab, var(--tekst) 15%, var(--tlo))', 'var(--rozciaganie)'] as const;
/** Jedna rampa na wszystkie wielkości. Naraz widać jedną mapę, a jej nazwa stoi przy legendzie. */
export const RAMPA = ['var(--dane-1)', 'var(--dane-2)', 'var(--dane-3)'] as const;

export const skalaBetonu = (w: Wytrzymalosci): Skala => ({
  tytul: 'Beton', wielkosc: 'sigmaBetonu', dol: -w.fc, gora: w.fct, kolory: NAPREZENIA,
  slowoGora: 'rozciąganie', slowoDol: 'ściskanie', ponad: 'ponad wytrzymałość',
});

export const skalaStali = (w: Wytrzymalosci): Skala => ({
  tytul: 'Stal', wielkosc: 'sigmaStali', dol: -w.fy, gora: w.fy, kolory: NAPREZENIA,
  slowoGora: 'rozciąganie', slowoDol: 'ściskanie', ponad: 'stal płynie',
});

/** Skala wielkości jednakowej dla całego przekroju. null = mapa jej nie ma. */
export function skalaPrzekroju(mapa: IdMapy, { projekt }: Model): Skala | null {
  switch (mapa) {
    case 'wytezenie':
      return {
        tytul: 'Wytężenie', wielkosc: 'procent', dol: 0, gora: 100,
        kolory: RAMPA,
        slowoGora: null, slowoDol: null, ponad: 'przekroczone',
      };
    case 'ugiecie':
      return {
        tytul: 'Ugięcie', wielkosc: 'ugiecie', dol: 0,
        gora: (projekt.belka.dlugosc * 1000) / projekt.parametry.ugiecieGraniczne,
        kolory: RAMPA,
        slowoGora: null, slowoDol: null, ponad: 'przekroczone',
      };
    case 'rysy':
      return {
        tytul: 'Rysy', wielkosc: 'rysa', dol: 0, gora: projekt.parametry.wMax,
        kolory: RAMPA,
        slowoGora: null, slowoDol: null, ponad: 'przekroczone',
      };
    case 'temperatura':
      return {
        tytul: 'Temperatura', wielkosc: 'temperatura', dol: ZAKRES.od, gora: ZAKRES.do,
        kolory: RAMPA,
        slowoGora: null, slowoDol: null, ponad: '',
      };
    case 'brak':
    case 'betonNaprezenia':
    case 'stalNaprezenia':
      return null;
    default:
      return mapa satisfies never;
  }
}

/** Największa wartość bez znaku. */
export const najwieksza = (t: ArrayLike<number>): number =>
  Array.from(t).reduce((m, v) => (Number.isFinite(v) ? Math.max(m, Math.abs(v)) : m), 0);

/** Miejsce wartości na pasku, 0 = dół, 1 = góra. Poza paskiem wynik wychodzi poza ten zakres. */
export const naPasku = ({ dol, gora }: Skala, wartosc: number): number =>
  dol < 0 ? 0.5 + (0.5 * wartosc) / (wartosc >= 0 ? gora : -dol) : (wartosc - dol) / (gora - dol);

/** Najdłuższy odcinek między podporami albo wspornik, m. */
export function najdluzszyOdcinek({ projekt: { belka } }: Model): number {
  const wezly = [...new Set([0, ...belka.podpory.map((p) => p.x), belka.dlugosc])].sort((a, b) => a - b);
  return Math.max(...wezly.slice(1).map((x, i) => x - wymagane(wezly[i], 'węzeł')));
}

/** Największe ugięcie na ekranie, m. Bardziej ugięta belka dotknęłaby podłogi. */
export const najwiekszeUgiecieNaEkranie = (model: Model): number =>
  Math.min(0.05 * najdluzszyOdcinek(model), (0.8 * model.geometria.h) / 1000);

/** Zwykła granica ugięcia, na którą dobieramy powiększenie: długość przęsła przez tyle. */
const ZWYKLE_UGIECIE = 250;
/** Od takiej części miejsca pod belką obraz ugina się coraz wolniej. */
const SWOBODNIE = 0.6;

/**
 * Ile razy powiększyć ugięcie. Powiększenie zależy tylko od wymiarów belki, więc większe obciążenie zawsze wygląda na większe ugięcie,
 * a sztywny balkon na sztywny. Dopiero gdy belka prawie dotyka podłogi, rośnie na obrazie wolniej, ale nadal rośnie.
 */
export function skalaUgiecia(model: Model, ugiecieMax: number, powiekszone = true): number {
  const miejsce = najwiekszeUgiecieNaEkranie(model) * 1000;
  const stala = powiekszone ? ([10, 5, 2].find((m) => m * najdluzszyOdcinek(model) * 1000 <= ZWYKLE_UGIECIE * miejsce) ?? 1) : 1;
  const w = stala * ugiecieMax;
  const prog = SWOBODNIE * miejsce;
  if (!Number.isFinite(w) || w <= prog) return stala;
  return ((prog + (miejsce - prog) * (1 - Math.exp(-(w - prog) / (miejsce - prog)))) / w) * stala;
}

const razy = (v: number) => zapisKrotko(v, v >= 2 ? 0 : 1);
/** „×10”. Pusty, gdy kształt na obrazie jest prawdziwy. */
export const mnoznikSlownie = (skala: number): string => (skala > 0.95 && skala < 1.05 ? '' : skala > 1 ? `×${razy(skala)}` : `÷${razy(1 / skala)}`);

/** Czym kształt na obrazie różni się od prawdziwej belki. */
export function opisSkali(skala: number, skret: number | null = null): string {
  const ugiecie = mnoznikSlownie(skala) === '' ? 'Ugięcie w prawdziwej skali' : skala > 1 ? `Ugięcie powiększone ${razy(skala)} razy`
    : `Ugięcie pomniejszone ${razy(1 / skala)} razy, żeby belka zmieściła się na ekranie`;
  return skret === null || skret === 1 ? ugiecie : `${ugiecie}, skręcenie ${razy(skret)} razy`;
}
