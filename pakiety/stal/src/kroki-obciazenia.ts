import { ciag, czlon, Liczba, podstaw, wpiszKrotko, zCzegoMnoznik, type Czlon, type IdOddzialywania, type ParametryKombinacji } from '@strzemie/silnik/wspolne';
import type { ObciazenieBelki } from './obciazenie.ts';
import { znaczaco, type Slad } from './pret-slad.ts';

const S = String.raw;

export interface PasStropu {
  rozstawM: number;
  staleKNm2: number;
  zmienneKNm2: number;
}

export interface ZebraneObciazenie {
  o: ObciazenieBelki;
  pas: PasStropu | null;
  parametry: ParametryKombinacji;
}

export interface ObciazeniaWKrokach {
  obliczeniowe: Liczba;
  charakterystyczne: Czlon;
}

interface Skladnik {
  dzialanie: IdOddzialywania;
  mnoznik: number;
}

const krotko = (liczba: Liczba): Czlon => wpiszKrotko(liczba, 4);

function zNormy(parametry: ParametryKombinacji, { dzialanie, mnoznik }: Skladnik): Czlon {
  const [pierwszy, ...reszta] = (zCzegoMnoznik(parametry, dzialanie, mnoznik) ?? []).map(({ parametr, wartosc }) => wpiszKrotko(Liczba.zNormy(wartosc, { norma: 'EC0:2004', punkt: parametr ? 'tabl. A1.2(B)' : 'tabl. A1.1' }), 4));

  return pierwszy ? ciag([pierwszy, ...reszta], S` \cdot `) : wpiszKrotko(Liczba.zNormy(mnoznik, { norma: 'EC0:2004', punkt: '6.4.3.2' }), 4);
}

const razem = (czlony: readonly Czlon[]): Czlon => czlony.reduce((a, b) => czlon`${a} + ${b}`);

export function krokiObciazenia({ o, pas, parametry }: ZebraneObciazenie, { krok }: Slad): ObciazeniaWKrokach {
  const dane = Liczba.dane(o);
  const zPasa = pas && Liczba.dane(pas);
  const rozstaw = zPasa && krotko(zPasa.rozstawM);
  const ciezar = krotko(dane.ciezarBelkiKNm);
  const nr = o.skladniki.map((s, i) => ({ ...s, zapis: dane.skladniki.slice(i, i + 1).map((d) => krotko(d.kNm)) }));
  const [wlasny, ...inne] = nr;
  const [stale, zmienne] = [inne.filter((s) => s.dzialanie === 'G'), inne.filter((s) => s.dzialanie !== 'G')];

  const gk = krok({
    symbol: 'g_k', nazwa: 'Obciążenie stałe', punkt: 'EC0, 4.1.2', jednostka: 'kN/m', wynik: o.staleKNm, opis: pas ? 'Belka zbiera strop z pasa o szerokości równej rozstawowi belek i niesie jeszcze siebie.' : 'Wszystko, co leży na belce na stałe, razem z nią samą.',
    wzor: pas ? S`g_k = g_{stropu} \cdot a + g_{belki}` : S`g_k = \sum g + g_{belki}`,
    ...podstaw`${zPasa && rozstaw ? czlon`${krotko(zPasa.staleKNm2)} \cdot ${rozstaw} + ${ciezar}` : razem([...stale.flatMap((s) => s.zapis), ciezar])}`,
  });

  const qk = zmienne.length === 0 ? null : krok({
    symbol: 'q_k', nazwa: 'Obciążenie zmienne', punkt: 'EC0, 4.1.2', jednostka: 'kN/m', wynik: o.zmienneKNm, opis: pas ? 'Obciążenie użytkowe z tego samego pasa stropu.' : 'Obciążenia, które przychodzą i odchodzą.',
    wzor: pas ? S`q_k = q_{stropu} \cdot a` : S`q_k = \sum q`, ...podstaw`${zPasa && rozstaw ? czlon`${krotko(zPasa.zmienneKNm2)} \cdot ${rozstaw}` : razem(zmienne.flatMap((s) => s.zapis))}`,
  });

  const jednakoweStale = stale.every((s) => s.mnoznik === wlasny?.mnoznik);
  const [jednoZmienne, ...wiecejZmiennych] = zmienne;
  const zMnoznikiem = (s: (typeof nr)[number]): readonly Czlon[] => (s.mnoznik > 0 ? s.zapis.map((v) => czlon`${zNormy(parametry, s)} \cdot ${v}`) : []);
  const odStalych = wlasny && jednakoweStale ? [czlon`${zNormy(parametry, wlasny)} \cdot ${znaczaco(gk, 3)}`] : [...(wlasny ? [wlasny] : []), ...stale].flatMap(zMnoznikiem);
  const odZmiennych = qk && jednoZmienne && wiecejZmiennych.length === 0 && jednoZmienne.mnoznik > 0 ? [czlon`${zNormy(parametry, jednoZmienne)} \cdot ${znaczaco(qk, 3)}`] : zmienne.flatMap(zMnoznikiem);

  return {
    obliczeniowe: krok({
      symbol: 'q_{Ed}', nazwa: 'Obciążenie obliczeniowe', punkt: 'EC0, 6.4.3.2', jednostka: 'kN/m', wynik: o.obliczenioweKNm, opis: 'Najgorsza kombinacja obciążeń, z zapasem bezpieczeństwa.',
      wzor: zmienne.length === 0 ? S`q_{Ed} = \gamma_G \cdot g_k` : S`q_{Ed} = \gamma_G \cdot g_k + \sum \gamma_Q \cdot q_k`, ...podstaw`${razem([...odStalych, ...odZmiennych])}`,
    }),
    charakterystyczne: qk ? czlon`(${znaczaco(gk, 3)} + ${znaczaco(qk, 3)})` : znaczaco(gk, 3),
  };
}
