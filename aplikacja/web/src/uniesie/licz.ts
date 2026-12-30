/** To, co liczy Web Worker: odpowiedź na pytanie i to, od jakiej wartości belka zacznie przeszkadzać. */
import { ileUniesieIstniejaca, type Niewiadoma, type OdpowiedzObciazenia, type Projekt, type Pytanie } from '@strzemie/silnik';

export interface ZadanieUniesie {
  projekt: Projekt;
  pytanie: Omit<Pytanie, 'warunki'>;
  niewiadome: readonly Niewiadoma[];
  zUgieciem: boolean;
}

export interface WynikUniesie {
  /** Przy niewiadomych to wariant ostrożny. */
  glowna: OdpowiedzObciazenia;
  /** null = wszystko o belce wiadomo. */
  prawdopodobnie: OdpowiedzObciazenia | null;
  /** To samo pytanie, ale belka ma się też nie wygiąć i nie popękać. null = `glowna` już to obejmuje. */
  uzytkowanie: OdpowiedzObciazenia | null;
  /** Co przyjęto za niewiadome. */
  zalozenia: string[];
}

export function policzUniesie({ projekt, pytanie, niewiadome, zUgieciem }: ZadanieUniesie): WynikUniesie {
  const zapytaj = (warunki: Pytanie['warunki']) => ileUniesieIstniejaca(projekt, { ...pytanie, warunki }, niewiadome);
  const o = zapytaj(zUgieciem ? 'nosnoscIUzytkowalnosc' : 'nosnosc');
  return {
    glowna: o.ostroznie, prawdopodobnie: niewiadome.length > 0 ? o.prawdopodobnie : null,
    uzytkowanie: zUgieciem ? null : zapytaj('nosnoscIUzytkowalnosc').ostroznie, zalozenia: o.zalozenia,
  };
}
