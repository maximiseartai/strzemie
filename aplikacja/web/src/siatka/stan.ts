import { create } from 'zustand';

const KLUCZ = 'strzemie.siatka';

const NAJWIEKSZY_ROZSTAW_M = 100;

const NAJMNIEJSZY_ROZSTAW_M = 0.01;

interface Zapamietane {
  widac: boolean | null;
  rozstaw: number | null;
}

interface StanSiatki extends Zapamietane {
  domyslnie: boolean;
  krokNaEkranie: number;
}

const NIC: Zapamietane = { widac: null, rozstaw: null };

const poprawny = (v: number | null): number | null => (v !== null && v >= NAJMNIEJSZY_ROZSTAW_M && v <= NAJWIEKSZY_ROZSTAW_M ? v : null);

export function odczytajSiatke(tekst: string | null): Zapamietane {
  if (tekst === null) return NIC;

  try {
    const dane: Partial<Zapamietane> | null = JSON.parse(tekst);

    return { widac: dane?.widac === true || dane?.widac === false ? dane.widac : null, rozstaw: poprawny(Number(dane?.rozstaw ?? Number.NaN)) };
  } catch {
    return NIC;
  }
}

function zPamieci(): Zapamietane {
  try {
    return odczytajSiatke(globalThis.localStorage.getItem(KLUCZ));
  } catch {
    return NIC;
  }
}

function doPamieci({ widac, rozstaw }: Zapamietane): void {
  try {
    globalThis.localStorage.setItem(KLUCZ, JSON.stringify({ widac, rozstaw }));
  } catch {
    return;
  }
}

export const useSiatka = create<StanSiatki>(() => ({ ...zPamieci(), domyslnie: false, krokNaEkranie: 1 }));

const zapisz = (zmiana: Partial<Zapamietane>): void => {
  useSiatka.setState(zmiana);
  doPamieci(useSiatka.getState());
};

export const widacSiatke = ({ widac, domyslnie }: StanSiatki): boolean => widac ?? domyslnie;

export const pokazSiatke = (widac: boolean): void => zapisz({ widac });

export const przelaczSiatke = (): void => pokazSiatke(!widacSiatke(useSiatka.getState()));

export const ustawRozstaw = (rozstaw: number | null): void => zapisz({ rozstaw: poprawny(rozstaw) });

export const ustawDomyslna = (domyslnie: boolean): void => useSiatka.setState({ domyslnie });

export const ustawKrokNaEkranie = (krokNaEkranie: number): void => useSiatka.setState({ krokNaEkranie });
