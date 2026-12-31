import type { Uklad } from '@strzemie/uklady';
import { skladnik, type Pytanie } from './pytanie.ts';
import { LiczbaZMiejscem, Slad, type LiczbaZWzorem } from './slad.ts';
import { grubszaStopa, wiekszaStopa } from './zmiany.ts';
import { Nazwa, Zdanie } from './zdanie.ts';

const zeStopy = (s: Slad | null, rozdzial: string, symbol: string, ktory: 'pierwszy' | 'ostatni' = 'pierwszy'): LiczbaZWzorem | null => s && LiczbaZMiejscem.zRozdzialu(s, rozdzial, symbol, ktory);

export function pytaniaStopy(u: Uklad, wezel: string): Pytanie[] {
  const slad = Slad.stopy(u, wezel);

  if (!slad) return [];
  const nazwa = Nazwa.wezla(u, wezel);
  const wspolne = { element: 'stopa', rozumienie: false, cwiczenie: null, zmiana: null } as const;
  const wynik: (Pytanie | null)[] = [];

  const [mimosrod, rdzen] = [LiczbaZMiejscem.zWarunku(slad, 'rdzenStopy', 'wartosc'), LiczbaZMiejscem.zWarunku(slad, 'rdzenStopy', 'granica')];

  wynik.push(mimosrod && rdzen && {
    ...wspolne, id: 'stopa-rdzen', tresc: Zdanie.z('Czy od obciążeń stałych cała podstawa stopy ', nazwa, ' dociska grunt?'),
    odpowiedz: { rodzaj: 'porownanie', lewa: mimosrod, prawa: rdzen, coLewa: Zdanie.z('mimośród względem boku'), coPrawa: Zdanie.z('granica'), wieksza: Zdanie.z('Nie, siła wychodzi z rdzenia'), nieWieksza: Zdanie.z('Tak, siła jest w rdzeniu') }, krok: mimosrod,
  });

  const nacisk = (s: Slad | null) => zeStopy(s, 'naprezenia', 'q_{max}', 'ostatni');
  const [q, wieksza] = [nacisk(slad), wiekszaStopa(u, wezel)];

  wynik.push(q && {
    ...wspolne, id: 'stopa-nacisk', tresc: Zdanie.z('Jaki jest największy obliczeniowy nacisk pod krawędzią stopy ', nazwa, '?'),
    odpowiedz: { rodzaj: 'liczba', co: Zdanie.z('największy nacisk'), wlasciwa: q }, krok: q,
  });

  const wspornik = (s: Slad | null) => zeStopy(s, 'zginanie', 'M_{Ed,L}');
  const [M, MPo] = [wspornik(slad), wieksza && wspornik(Slad.stopy(wieksza.u, wezel))];

  const wysieg = skladnik(zeStopy(slad, 'zginanie', 's_{L}'), wieksza && zeStopy(Slad.stopy(wieksza.u, wezel), 'zginanie', 's_{L}'));

  wynik.push(wieksza && M && MPo && wysieg && {
    ...wspolne, id: 'stopa-wieksza', zmiana: { powod: Zdanie.z('Większa stopa wystaje dalej poza słup, więc nacisk gruntu zgina jej wspornik na większym ramieniu.'), skladniki: [wysieg], widok: 'stopa', przed: u, warianty: [{ nazwa: Zdanie.z('bok ', wieksza.nowa), u: wieksza.u }] }, tresc: Zdanie.z('Stopa ', nazwa, ' ma mieć bok ', wieksza.nowa, '. Co się stanie z momentem, który zgina jej wspornik?'),
    odpowiedz: { rodzaj: 'zmiana', co: Zdanie.z('moment wspornika'), przed: M, po: MPo }, krok: wysieg.at(-1)!,
  });

  const przebicie = (s: Slad | null) => zeStopy(s, 'przebicie', 'v_{Ed}');
  const grubsza = grubszaStopa(u, wezel);
  const [v, vPo] = [przebicie(slad), grubsza && przebicie(Slad.stopy(grubsza.u, wezel))];

  wynik.push(grubsza && v && vPo && {
    ...wspolne, id: 'stopa-grubsza', zmiana: { powod: Zdanie.z('Siła ze słupa rozkłada się na powierzchnię równą obwodowi razy wysokość użyteczna, a grubsza stopa ma tę wysokość większą.'), skladniki: [[v, vPo]], widok: 'stopa', przed: u, warianty: [{ nazwa: Zdanie.z('grubość ', grubsza.nowa), u: grubsza.u }] }, tresc: Zdanie.z('Stopa ', nazwa, ' ma mieć ', grubsza.nowa, ' grubości. Co się stanie z naprężeniem, które przebija beton?'),
    odpowiedz: { rodzaj: 'zmiana', co: Zdanie.z('naprężenie przy przebiciu'), przed: v, po: vPo }, krok: vPo,
  });

  const [prostokatny, trapezowy] = [zeStopy(slad, 'zginanie', 'M_{0,15}'), zeStopy(slad, 'zginanie', 'M_{tr}')];

  wynik.push(prostokatny && trapezowy && {
    ...wspolne, rozumienie: true, id: 'stopa-wsporniki', tresc: Zdanie.z('Która metoda da w stopie ', nazwa, ' więcej prętów?'),
    odpowiedz: { rodzaj: 'najwieksza', co: Zdanie.z('moment'), przed: null, opcje: [{ nazwa: Zdanie.z('wsporniki trapezowe'), ile: trapezowy }, { nazwa: Zdanie.z('wsporniki prostokątne'), ile: prostokatny }] }, krok: trapezowy,
  });

  return wynik.filter((p) => p !== null);
}
