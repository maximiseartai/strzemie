import type { Uklad } from '@strzemie/uklady';
import { konce, pret } from '@strzemie/edycja/uklad';
import type { Pytanie } from './pytanie.ts';
import { LiczbaZMiejscem, Slad, type LiczbaZWzorem } from './slad.ts';
import { cienszePretySlupa, jestUtwierdzony, naPrzegubach, wyzszySlup } from './zmiany.ts';
import { Nazwa, Zdanie } from './zdanie.ts';

const smuklosc = (s: Slad | null): LiczbaZWzorem | null => s && LiczbaZMiejscem.zRozdzialu(s, 'slup-smuklosc', String.raw`\lambda_y`);

const doObliczen = (s: Slad | null): LiczbaZWzorem | null => s && LiczbaZMiejscem.zRozdzialu(s, 'dlugoscWyboczeniowa', 'l_{0,y}', 'ostatni');

const rozstaw = (s: Slad | null): LiczbaZWzorem | null => s && LiczbaZMiejscem.zRozdzialu(s, 'slup-konstrukcja', 's_{cl,tmax}');

function skadDlugosc(s: Slad, l0: LiczbaZWzorem): LiczbaZWzorem {
  const zWezlow = LiczbaZMiejscem.zRozdzialu(s, 'dlugoscWyboczeniowa', 'l_{0,y}');

  return zWezlow?.wartosc === l0.wartosc ? zWezlow : l0;
}

export function pytaniaSlupa(u: Uklad, id: string): Pytanie[] {
  const slad = Slad.slupa(u, id);

  if (!slad) return [];
  const nazwa = Nazwa.preta(u, id);
  const wspolne = { element: 'slup', rozumienie: false, cwiczenie: null, zmiana: null } as const;
  const wynik: (Pytanie | null)[] = [];

  const [lambda, granica] = [smuklosc(slad), LiczbaZMiejscem.zRozdzialu(slad, 'slup-smuklosc', String.raw`\lambda_{lim,y}`)];

  wynik.push(lambda && granica && {
    ...wspolne, rozumienie: true, id: 'slup-drugi-rzad', tresc: Zdanie.z('Czy w słupie ', nazwa, ' trzeba policzyć efekty drugiego rzędu w płaszczyźnie ramy?'),
    odpowiedz: { rodzaj: 'porownanie', lewa: lambda, prawa: granica, coLewa: Zdanie.z('smukłość'), coPrawa: Zdanie.z('granica'), wieksza: Zdanie.z('Tak, słup jest za smukły, żeby je pominąć'), nieWieksza: Zdanie.z('Nie, słup jest dość krępy') }, krok: granica,
  });

  const l0 = doObliczen(slad);

  wynik.push(l0 && {
    ...wspolne, id: 'slup-l0', tresc: Zdanie.z('Jaką długość wyboczeniową ma słup ', nazwa, ' w płaszczyźnie ramy?'),
    odpowiedz: { rodzaj: 'liczba', co: Zdanie.z('długość wyboczeniowa'), wlasciwa: l0 }, krok: skadDlugosc(slad, l0),
  });

  const podstawa = konce(u, pret(u, id)).find((w) => jestUtwierdzony(u, w.id)) ?? null;
  const naPrzegubie = podstawa ? Slad.slupa(naPrzegubach(u), id) : null;
  const l0Po = doObliczen(naPrzegubie);

  wynik.push(podstawa && naPrzegubie && l0 && l0Po && {
    ...wspolne, id: 'slup-przegub', rozumienie: true, zmiana: { powod: Zdanie.z('W węźle ', Nazwa.wezla(u, podstawa.id), ' słup może się teraz obracać, więc wygina się na większej długości.'), skladniki: [[skadDlugosc(slad, l0), skadDlugosc(naPrzegubie, l0Po)]], widok: 'rama', przed: u, warianty: [{ nazwa: Zdanie.z('na przegubach'), u: naPrzegubach(u) }] }, tresc: Zdanie.z('Stopy przestają trzymać obrót, więc słupy stoją na przegubach. Co się stanie z długością wyboczeniową słupa ', nazwa, '?'),
    odpowiedz: { rodzaj: 'zmiana', co: Zdanie.z('długość wyboczeniowa'), przed: l0, po: l0Po }, krok: skadDlugosc(naPrzegubie, l0Po),
  });

  const wyzszy = wyzszySlup(u, id);
  const lambdaPo = wyzszy && smuklosc(Slad.slupa(wyzszy.u, id));

  wynik.push(wyzszy && lambda && lambdaPo && {
    ...wspolne, id: 'slup-wysokosc', zmiana: { powod: Zdanie.z('Smukłość to długość wyboczeniowa podzielona przez promień bezwładności, a grubszy słup ma ten promień większy.'), skladniki: [[lambda, lambdaPo]], widok: 'przekrojSlupa', przed: u, warianty: [{ nazwa: Zdanie.z('bok ', wyzszy.nowa), u: wyzszy.u }] }, tresc: Zdanie.z('Bok słupa ', nazwa, ' w płaszczyźnie ramy rośnie do ', wyzszy.nowa, '. Co się stanie ze smukłością?'),
    odpowiedz: { rodzaj: 'zmiana', co: Zdanie.z('smukłość'), przed: lambda, po: lambdaPo }, krok: lambdaPo,
  });

  const M2 = LiczbaZMiejscem.zRozdzialu(slad, 'slup-momenty', 'M_{2,y}');

  wynik.push(M2 && {
    ...wspolne, id: 'slup-m2', tresc: Zdanie.z('O ile drugi rząd powiększa moment w słupie ', nazwa, '?'),
    odpowiedz: { rodzaj: 'liczba', co: Zdanie.z('moment drugiego rzędu'), wlasciwa: M2 }, krok: M2,
  });

  const AsMin = LiczbaZMiejscem.zRozdzialu(slad, 'slup-konstrukcja', 'A_{s,min}');

  wynik.push(AsMin && {
    ...wspolne, id: 'slup-minimum', tresc: Zdanie.z('Jakie najmniejsze pole prętów podłużnych musi mieć słup ', nazwa, '?'),
    odpowiedz: { rodzaj: 'liczba', co: Zdanie.z('najmniejsze pole prętów'), wlasciwa: AsMin }, krok: AsMin,
  });

  const ciensze = cienszePretySlupa(u, id);
  const [sMax, sMaxPo] = [rozstaw(slad), ciensze && rozstaw(Slad.slupa(ciensze.u, id))];

  wynik.push(ciensze && sMax && sMaxPo && {
    ...wspolne, id: 'slup-strzemiona', cwiczenie: 'cienszePrety', zmiana: { powod: Zdanie.z('Cieńszy pręt łatwiej wybacza się między strzemionami, dlatego norma wiąże ich rozstaw z jego średnicą.'), skladniki: [[sMax, sMaxPo]], widok: 'przekrojSlupa', przed: u, warianty: [{ nazwa: Zdanie.z('pręty ', ciensze.nowa), u: ciensze.u }] }, tresc: Zdanie.z('Pręty podłużne słupa ', nazwa, ' mają teraz średnicę ', ciensze.nowa, '. Co się stanie z największym dozwolonym rozstawem strzemion?'),
    odpowiedz: { rodzaj: 'zmiana', co: Zdanie.z('największy rozstaw strzemion'), przed: sMax, po: sMaxPo }, krok: sMaxPo,
  });

  return wynik.filter((p) => p !== null);
}
