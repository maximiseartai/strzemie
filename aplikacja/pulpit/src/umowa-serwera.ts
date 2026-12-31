/** Wiadomości między oknem a procesem serwera. */
export type DoSerwera =
  | { typ: 'start'; plikBazy: string; port: number; token: string }
  | { typ: 'ileNowych' | 'przenies'; nr: number; sciezka: string }
  | { typ: 'zamknij' };

export type OdSerwera =
  | { typ: 'gotowy'; port: number }
  | { typ: 'niepowodzenie'; powod: PowodAwarii; tresc: string }
  | { typ: 'wynik'; nr: number; ile: number }
  | { typ: 'blad'; nr: number; tresc: string };

export type PowodAwarii = 'baza' | 'port';
