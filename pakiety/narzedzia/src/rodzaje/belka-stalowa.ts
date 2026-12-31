import {
  elementStalowy, gdzieStezenieM, NAJWIECEJ_STEZEN, profilBelki, rozpietoscBelki, rozstawStezeniaRowno, stropBelki, ustawKtoTrzyma, ustawProfilBelki, ustawRozpietoscBelki, ustawRozstawBelek, ustawStezeniaWMetrach, wynikBelkiStalowej,
  wynikPretaStalowego, zmienElementStalowy,
} from '@strzemie/edycja/belka-stalowa';
import { jestLiczba, jestLista, jestTekstem, type Json, type PolaJson } from '@strzemie/edycja/json';
import { ZASTRZEZENIE_BELKI_STALOWEJ } from '@strzemie/edycja/zastrzezenia';
import { ulozStrop } from '@strzemie/edycja/warstwy-rygla';
import { ID_CIEZARU_WLASNEGO, type Krok, type Strop } from '@strzemie/silnik';
import { krokiUproszczone, przekrojDwuteowy, SERIE_BELEK } from '@strzemie/stal';
import { GRANICE_BELKI_STALOWEJ, zalozeniaBelki, zElementBelkaStalowa, type BelkaStalowaUkladu, type PretStalowyUkladu, type Uklad } from '@strzemie/uklady';
import { przyjmij, ustawPole } from '../sciezka.ts';
import { BladNarzedzia } from '../typ.ts';
import { liczba, nieLiczy, zdania, type Liczba, type Rachunek } from '../wspolne.ts';
import { cudze, idy, zdanie } from '../zdanie.ts';
import { ustawPoleStropu } from './pole-stropu.ts';
import { silyWPretach } from './sily-ramy.ts';
import { jakoLiczba, jakoNapis, jakoTekst, nieDodaje, type Edytor } from './typ.ts';

const KTO_TRZYMA = ['nikt', 'belki', 'plyta'] as const;

const zUstawieniaStali = zElementBelkaStalowa.pick({ gatunek: true, obciazenieNa: true, metoda: true, ugiecieGraniczne: true, oparcie: true, zebra: true });

const USTAWIENIA: ReadonlySet<string> = new Set(Object.keys(zUstawieniaStali.shape));

function krokiStali(b: BelkaStalowaUkladu | PretStalowyUkladu, id: string): readonly Krok[] {
  const grupa = b.kroki.find((g) => g.id === id)?.kroki ?? [];

  return id === 'stal-zwichrzenie' && b.rodzaj === 'rownomierna' ? [...grupa, ...(krokiUproszczone(b.belka, b.wynik)?.kroki ?? [])] : grupa;
}

export function rachunekStali(u: Uklad, idElementu = elementStalowy(u).id): Rachunek {
  const b = wynikPretaStalowego(u, idElementu);

  if (!b.ok) return nieLiczy(zdania(b.uwagi));

  return { sprawdzenia: b.sprawdzenia, bledy: [], niesprawdzone: zdania(b.pominiete), nieObejmuje: [ZASTRZEZENIE_BELKI_STALOWEJ], uwagi: [], kroki: (id) => krokiStali(b, id) };
}

function gornyPas(u: Uklad): PolaJson {
  const { gornyPas: pas } = elementStalowy(u);

  return pas.trzyma === 'belki' ? { trzyma: pas.trzyma, gdzie: pas.czescDlugosci.map((_, nr) => gdzieStezenieM(u, nr)) } : { trzyma: pas.trzyma };
}

function stropDlaAgenta(u: Uklad): PolaJson | undefined {
  const strop = stropBelki(u);

  if (!strop) return undefined;
  const { id: _, rozklad, ...reszta } = strop;

  return { ...reszta, rozstaw: rozklad.szerokosc };
}

function dane(u: Uklad): PolaJson {
  const e = elementStalowy(u);

  return { nazwa: u.nazwa, rozpietosc: rozpietoscBelki(u), profil: profilBelki(u), gatunek: e.gatunek, gornyPas: gornyPas(u), strop: stropDlaAgenta(u), ciezarWlasny: u.przypadki.some((p) => p.id === ID_CIEZARU_WLASNEGO && p.ciezarWlasny), ...zalozeniaBelki(e), oparcie: e.oparcie, zebra: e.zebra };
}

function liczby(u: Uklad): Liczba[] {
  const b = wynikBelkiStalowej(u);

  if (!b.ok) return [];
  const { wynik: w, obciazenie } = b;
  const nosnosc = 'nośność belki stalowej';

  return [
    liczba('M_Ed, w środku', w.MEdKNm, 'kNm', 'najgorsza kombinacja obliczeniowa'), liczba('V_Ed, przy podporze', w.VEdKN, 'kN', 'najgorsza kombinacja obliczeniowa'),
    liczba('M_c,Rd, nośność przekroju przy zginaniu', w.McRdKNm, 'kNm', nosnosc), liczba('M_b,Rd, nośność ze zwichrzeniem', w.MbRdKNm, 'kNm', nosnosc),
    ...(w.zwichrzenie ? [liczba('M_cr, sprężysty moment krytyczny', w.zwichrzenie.McrKNm, 'kNm', 'zwichrzenie z energii')] : []), liczba('klasa przekroju', w.klasa.klasa, '', nosnosc),
    liczba('ugięcie', w.ugiecieMm, 'mm', 'kombinacja charakterystyczna'), liczba('ciężar własny belki', obciazenie.ciezarBelkiKNm, 'kN/m', 'przekrój z tablic'),
  ];
}

function wGranicach(wartosc: Json, gdzie: string, [od, dokad]: readonly [number, number]): number {
  const v = jakoLiczba(wartosc, gdzie);

  if (v < od || v > dokad) throw new BladNarzedzia(zdanie`${cudze(gdzie)} to liczba od ${od} do ${dokad} m.`);

  return v;
}

function profil(v: Json): string {
  if (jestTekstem(v) && przekrojDwuteowy(v)) return v;
  throw new BladNarzedzia(zdanie`Belka stalowa jest dwuteownikiem ${idy(SERIE_BELEK)}, na przykład IPE 300 albo HEB 200. Najlżejszy, który wystarczy, podaje dobierz.`);
}

function belkiTrzymajace(u: Uklad, gdzie: Json): Uklad {
  if (jestLiczba(gdzie) && Number.isInteger(gdzie) && gdzie >= 0 && gdzie <= NAJWIECEJ_STEZEN) return rozstawStezeniaRowno(u, gdzie);
  const po = jestLista(gdzie) && gdzie.every(jestLiczba) ? ustawStezeniaWMetrach(u, gdzie) : null;

  if (!po) throw new BladNarzedzia(zdanie`„gornyPas.gdzie” to lista miejsc w metrach od lewej podpory, najwyżej ${NAJWIECEJ_STEZEN}, co najmniej 0,2 m od siebie i 0,05 m od podpór, albo liczba belek rozstawionych równo.`);

  return po;
}

function ustawGornyPas(u: Uklad, [pole, ...dalej]: readonly string[], wartosc: Json): Uklad {
  if (pole === 'trzyma' && dalej.length === 0) return ustawKtoTrzyma(u, jakoTekst(wartosc, 'gornyPas.trzyma', KTO_TRZYMA));

  if (pole === 'gdzie' && dalej.length === 0) return belkiTrzymajace(u, wartosc);
  throw new BladNarzedzia(zdanie`Ustaw gornyPas.trzyma albo gornyPas.gdzie.`);
}

function ustawStrop(u: Uklad, strop: Strop | null, kroki: readonly string[], wartosc: Json, gdzie: string): Uklad {
  if (!strop) throw new BladNarzedzia(zdanie`Na tej belce nie leży strop.`);

  if (kroki.length === 1 && kroki[0] === 'rozstaw') return ustawRozstawBelek(u, strop, wGranicach(wartosc, gdzie, GRANICE_BELKI_STALOWEJ.rozstaw));

  if (kroki.length === 0) throw new BladNarzedzia(zdanie`Ustaw jedno pole stropu, na przykład strop.q, strop.rozstaw albo strop.warstwy.`);

  return ulozStrop(u, ustawPoleStropu(strop, kroki, wartosc));
}

export const edytorBelkiStalowej: Edytor<Uklad> = {
  co: 'belka stalowa',
  dane,
  czesci: () => [],
  rachunek: rachunekStali,
  liczby,
  sily: (u, x) => silyWPretach(u, elementStalowy(u).prety[0]!, x),
  ustaw: (u, kroki, wartosc, gdzie) => {
    const [a = '', ...dalej] = kroki;

    if (a === 'gornyPas') return ustawGornyPas(u, dalej, wartosc);

    if (a === 'strop') return ustawStrop(u, stropBelki(u), dalej, wartosc, gdzie);

    if (dalej.length > 0) throw new BladNarzedzia(zdanie`Belka stalowa nie ma pola ${cudze(gdzie)}. Pola podaje opis.`);

    if (a === 'nazwa') return { ...u, nazwa: jakoNapis(wartosc, gdzie) };

    if (a === 'rozpietosc') return ustawRozpietoscBelki(u, wGranicach(wartosc, gdzie, GRANICE_BELKI_STALOWEJ.rozpietosc));

    if (a === 'profil') return ustawProfilBelki(u, profil(wartosc));

    if (USTAWIENIA.has(a)) {
      const { gatunek, obciazenieNa, metoda, ugiecieGraniczne, oparcie, zebra } = elementStalowy(u);

      return zmienElementStalowy(u, przyjmij(ustawPole({ gatunek, obciazenieNa, metoda, ugiecieGraniczne, oparcie, zebra }, kroki, wartosc), zUstawieniaStali));
    }

    throw new BladNarzedzia(zdanie`Belka stalowa nie ma pola ${cudze(gdzie)}. Pola podaje opis.`);
  },
  dodaj: (_, rodzaj) => nieDodaje('Belka stalowa', [])(rodzaj),
  usun: (_, id) => { throw new BladNarzedzia(zdanie`Belka stalowa nie ma części do usunięcia, więc ${cudze(id)} też nie. Obciążenie zmienia się przez strop, a stężenia przez gornyPas.`); },
};
