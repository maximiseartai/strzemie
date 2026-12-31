import { probaModelu } from '../nieliniowa/proba.ts';
import { drogaDoZawalenia, fazyBelki, mnoznikZawalenia, type FazaBelki, type OdcinekDrogi } from '../nieliniowa/po-peknieciu.ts';
import type { Projekt } from '../schemat.ts';
import type { KrokProby, Tablica } from '../wyniki.ts';
import { miarkaBelki, type Miarka } from './miarka.ts';
import { POMYLKI, zPomylka, type IdPomylki } from './pomylki.ts';
import { rozkladZawalenia, type Rozklad } from './rozklad.ts';

export interface PodSwoimObciazeniem {
  rysaMm: number;
  ugiecieMm: number;
}

export interface StanBelkiZPomylka {
  fazy: [FazaBelki, ...FazaBelki[]];
  mnoznik: number;
  rozklad: Rozklad;
  zakres: readonly [number, number];
  miarka: Miarka;
  podSwoim: PodSwoimObciazeniem | null;
}

export type Werdykt =
  | 'nieUniesie' | 'raczejNieUniesie' | 'dopokiNiePeknie' | 'nieWiadomo' | 'osobnePrzesla' | 'bezOstrzezenia'
  | 'szerokaRysa' | 'uniesieMniej' | 'szerszeRysy' | 'prawieNic';

export interface SkutekPomylki {
  pomylka: IdPomylki;
  projekt: Projekt;
  zmiana: string;
  przed: StanBelkiZPomylka;
  po: StanBelkiZPomylka;
  werdykt: Werdykt;
  nosnoscScinaniaRazyWPokazie: number;
  droga: OdcinekDrogi[];
}

export type WynikPomylki = { ok: true; skutek: SkutekPomylki } | { ok: false; powod: string };

const NIEMAL_NA_PEWNO = 0.95;

const RACZEJ = 2 / 3;

const POLOWA = 0.5;

const ZAUWAZALNIE = 0.1;

const WYRAZNY_UBYTEK = 0.15;

const RAZY_SZERSZE_RYSY = 1.25;

const SZEROKA_RYSA_MM = 1;

const WIDOCZNA_RYSA_MM = 0.2;

const najwieksza = (t: Tablica): number => t.reduce((naj, v) => (v > naj ? v : naj), 0);

function przyObciazeniuZProjektu(fazy: readonly FazaBelki[]): PodSwoimObciazeniem | null {
  if (mnoznikZawalenia(fazy) < 1) return null;

  const czynna = fazy.find(({ osobno: { zginanie, scinanie } }) => Math.min(zginanie.mnoznik, scinanie.mnoznik) >= 1);
  const wynik = czynna && probaModelu(czynna.model, { materialy: 'srednie' });

  if (!wynik?.ok) return null;

  const { kroki } = wynik.proba;
  const nr = Math.max(1, kroki.findIndex((k) => k.mnoznik >= 1));
  const [a, b] = [kroki[nr - 1]!, kroki[nr]!];
  const u = (1 - a.mnoznik) / (b.mnoznik - a.mnoznik);
  const miedzy = (pole: (k: KrokProby) => number): number => pole(a) + u * (pole(b) - pole(a));

  return { rysaMm: miedzy((k) => najwieksza(k.pola.rysa)), ugiecieMm: miedzy((k) => k.ugiecieMax) };
}

function zbadanaBelka(projekt: Projekt): { ok: true; stan: StanBelkiZPomylka } | { ok: false; powod: string } {
  const wynik = fazyBelki(projekt);

  if (!wynik.ok) return wynik;

  const { fazy } = wynik;

  if (fazy[0].osobno.skrecana) return { ok: false, powod: 'Tę belkę coś skręca, a pomyłki sprawdziliśmy tylko na belkach, które się zginają i ścinają.' };

  const rozklad = rozkladZawalenia(fazy);
  const miarka = miarkaBelki(fazy, rozklad);

  return { ok: true, stan: { fazy, mnoznik: mnoznikZawalenia(fazy), rozklad, miarka, zakres: miarka.wMiarce ? rozklad.typowo : rozklad.szeroko, podSwoim: przyObciazeniuZProjektu(fazy) } };
}

export const wyraznieMniej = (przed: Rozklad, po: Rozklad): boolean => po.mediana < (1 - WYRAZNY_UBYTEK) * przed.mediana;

export function ocenSkutek({ rozklad: przed, podSwoim: rysyPrzed }: StanBelkiZPomylka, { rozklad: po, podSwoim: rysyPo }: StanBelkiZPomylka): Werdykt {
  if (po.podSwoimObciazeniem >= NIEMAL_NA_PEWNO) return 'nieUniesie';

  if (po.udzial.pekniecieBetonu >= POLOWA) return 'dopokiNiePeknie';

  if (po.udzial.osobnePrzesla >= POLOWA && po.podSwoimObciazeniem < POLOWA) return 'osobnePrzesla';

  if (po.podSwoimObciazeniem >= RACZEJ) return 'raczejNieUniesie';

  if (po.podSwoimObciazeniem > 1 - NIEMAL_NA_PEWNO) return 'nieWiadomo';

  if (po.bezOstrzezenia >= przed.bezOstrzezenia + ZAUWAZALNIE) return 'bezOstrzezenia';

  if (rysyPo && rysyPo.rysaMm >= SZEROKA_RYSA_MM && rysyPrzed && rysyPrzed.rysaMm < SZEROKA_RYSA_MM) return 'szerokaRysa';

  if (wyraznieMniej(przed, po)) return 'uniesieMniej';

  return rysyPrzed && rysyPo && rysyPo.rysaMm >= WIDOCZNA_RYSA_MM && rysyPo.rysaMm > RAZY_SZERSZE_RYSY * rysyPrzed.rysaMm ? 'szerszeRysy' : 'prawieNic';
}

const ZAPAS_POKAZU = 0.999;

function abyPokazacSciecie({ fazy: [{ osobno: { zginanie, scinanie, wytezenieScinaniemPrzedPlynieciem } }], rozklad: { scinanieRazyPrzyScieciu } }: StanBelkiZPomylka): number {
  return scinanieRazyPrzyScieciu === null || scinanie.mnoznik < zginanie.mnoznikPlyniecia ? 1 : Math.min(1, scinanieRazyPrzyScieciu, ZAPAS_POKAZU * wytezenieScinaniemPrzedPlynieciem);
}

function zPomylkaNa(projekt: Projekt, pomylka: IdPomylki, przed: ReturnType<typeof zbadanaBelka>): WynikPomylki {
  if (!przed.ok) return przed;

  if (przed.stan.rozklad.podSwoimObciazeniem > 1 - NIEMAL_NA_PEWNO) return { ok: false, powod: 'Ta belka już bez pomyłki może nie unieść tego, co na niej leży. Najpierw popraw projekt.' };

  const belka = zPomylka(projekt, pomylka, przed.stan.fazy[0].osobno.zginanie);

  if (!belka.ok) return belka;

  const po = zbadanaBelka(belka.projekt);

  if (!po.ok) return po;

  const werdykt = ocenSkutek(przed.stan, po.stan);

  return { ok: true, skutek: { pomylka, projekt: belka.projekt, zmiana: belka.zmiana, przed: przed.stan, po: po.stan, werdykt, droga: drogaDoZawalenia(po.stan.fazy), nosnoscScinaniaRazyWPokazie: werdykt === 'bezOstrzezenia' ? abyPokazacSciecie(po.stan) : 1 } };
}

export const skutekPomylki = (projekt: Projekt, pomylka: IdPomylki): WynikPomylki => zPomylkaNa(projekt, pomylka, zbadanaBelka(projekt));

export function skutkiPomylek(projekt: Projekt): { pomylka: IdPomylki; wynik: WynikPomylki }[] {
  const przed = zbadanaBelka(projekt);

  return POMYLKI.map((pomylka) => ({ pomylka, wynik: zPomylkaNa(projekt, pomylka, przed) }));
}
