import { skutkiPomylek, zdanieLiczby, zdanieSkutku, type IdPomylki, type OdcinekDrogi, type Projekt, type Werdykt } from '@strzemie/silnik';

export interface MozliwaPomylka {
  id: IdPomylki;
  ok: true;
  projekt: Projekt;
  zmiana: string;
  werdykt: Werdykt;
  skutek: string;
  liczba: string;
  bezOstrzezenia: { przed: number; po: number };
  droga: OdcinekDrogi[];
  nosnoscScinaniaRazy: number;
}

export type PoliczonaPomylka = MozliwaPomylka | { id: IdPomylki; ok: false; powod: string };

export function policzPomylki(projekt: Projekt): PoliczonaPomylka[] {
  return skutkiPomylek(projekt).map(({ pomylka: id, wynik }) => {
    if (!wynik.ok) return { id, ok: false, powod: wynik.powod };

    const { skutek } = wynik;
    const { projekt: zPomylka, zmiana, werdykt, przed, po, droga, nosnoscScinaniaRazyWPokazie: nosnoscScinaniaRazy } = skutek;

    return { id, ok: true, projekt: zPomylka, zmiana, werdykt, skutek: zdanieSkutku(skutek), liczba: zdanieLiczby(skutek), bezOstrzezenia: { przed: przed.rozklad.bezOstrzezenia, po: po.rozklad.bezOstrzezenia }, droga, nosnoscScinaniaRazy };
  });
}
