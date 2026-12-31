import { czlon, Liczba, plKrotko, podstaw, Wybor, wpisz, type Czlon, type Dane } from '@strzemie/silnik/wspolne';
import type { BelkaStalowa, WynikBelki } from './belka.ts';
import { wysokoscSrodnika } from './nosnosc.ts';
import { ALFA_KRZYWEJ_C, KC_CALEJ_BELKI, MODYFIKACJA, SMUKLOSC_GRANICZNA, zwichrzenieUproszczone, type PasZastepczy } from './pas-zastepczy.ts';
import { modulE, najmniejsza, zEC3, znaczaco, type Slad } from './pret-slad.ts';
import { CM, CM2, CM4 } from './skala.ts';

const S = String.raw;

const BEZ = '';

const TA_SAMA = 1e-9;

interface OpisywanyPas {
  belka: BelkaStalowa;
  dane: Dane<BelkaStalowa>;
  w: WynikBelki;
}

interface ZInnychDzialow {
  M: Liczba;
  McRd: Liczba;
  q: Liczba;
  fy: Liczba;
}

function konceOdcinka({ rozpietoscM, ktoTrzyma }: Dane<BelkaStalowa>, [a, b]: readonly [number, number]): readonly Liczba[] {
  return [...(ktoTrzyma.rodzaj === 'belki' ? ktoTrzyma.gdzieM.filter((x) => x.wartosc === a || x.wartosc === b) : []), ...(b === rozpietoscM.wartosc ? [rozpietoscM] : [])];
}

function promienPasa({ belka, dane: { przekroj: p } }: OpisywanyPas, { przekroj: pas }: PasZastepczy, { krok }: Slad): Liczba {
  const pozaPasami = czlon`\tfrac{2}{3} \cdot ${wpisz(Liczba.zRachunku('Wysokość środnika', wysokoscSrodnika(belka.przekroj), 'mm', [p.h, p.tf]))}`;
  const I = krok({ symbol: 'I_{f,z}', nazwa: 'Moment bezwładności pasa z kawałkiem środnika', punkt: '6.3.2.4(1)B', jednostka: 'cm⁴', wynik: pas.I / CM4, opis: 'Górny pas razem z 1/3 ściskanej części środnika pracuje jak osobny słup, który chce się wyboczyć w bok.', wzor: S`I_{f,z} = \tfrac{1}{2} \left(I_z - \tfrac{2}{3} h_w \tfrac{t_w^3}{12}\right)`, ...podstaw`\tfrac{1}{2} \left(${wpisz(p.Iz, 1, 1 / CM4)} \cdot 10^4 - ${pozaPasami} \cdot \tfrac{${wpisz(p.tw)}^3}{12}\right) \cdot 10^{-4}` });
  const A = krok({ symbol: 'A_{f,z}', nazwa: 'Pole pasa z kawałkiem środnika', punkt: '6.3.2.4(1)B', jednostka: 'cm²', wynik: pas.A / CM2, opis: 'Ten sam kawałek przekroju.', wzor: S`A_{f,z} = \tfrac{1}{2} \left(A - \tfrac{2}{3} h_w t_w\right)`, ...podstaw`\tfrac{1}{2} \left(${wpisz(p.A, 0)} - ${pozaPasami} \cdot ${wpisz(p.tw)}\right) \cdot 10^{-2}` });

  return krok({ symbol: 'i_{f,z}', nazwa: 'Promień bezwładności pasa', punkt: '6.3.2.4(1)B', jednostka: 'cm', wynik: pas.i / CM, opis: 'Im szerszy pas, tym trudniej go wyboczyć.', wzor: S`i_{f,z} = \sqrt{\frac{I_{f,z}}{A_{f,z}}}`, ...podstaw`\sqrt{\frac{${znaczaco(I, 1)}}{${znaczaco(A, 2)}}}` });
}

function poprawkaMomentu({ belka, dane }: OpisywanyPas, { kc, Cm, odcinekM }: PasZastepczy): Czlon {
  if (belka.ktoTrzyma.rodzaj !== 'belki') return zEC3(KC_CALEJ_BELKI, 'tabl. 6.6');

  return znaczaco(Liczba.zRachunku('Poprawka na kształt wykresu momentów', kc, BEZ, Cm >= 1 ? [Wybor.zPola(dane.ktoTrzyma, 'rodzaj')] : [dane.rozpietoscM, ...konceOdcinka(dane, odcinekM)]), 3);
}

export function krokiPasa(b: OpisywanyPas, { M, McRd, q, fy }: ZInnychDzialow, slad: Slad): void {
  const { belka, dane, w } = b;
  const z = zwichrzenieUproszczone(belka, w);

  if (!z) return;
  const { krok } = slad;
  const [poczatek, koniec] = z.odcinekM;
  const i = promienPasa(b, z, slad);
  const dlugosc = Liczba.zRachunku('Długość pasa bez podparcia z boku', koniec - poczatek, 'm', konceOdcinka(dane, z.odcinekM));
  const naCalej = poczatek === 0 && koniec === belka.rozpietoscM;
  const najwiekszy = Math.abs(z.najwiekszyKNm / w.MEdKNm - 1) < TA_SAMA ? M : Liczba.zRachunku('Największy moment na tym odcinku', z.najwiekszyKNm, 'kNm', [q, dane.rozpietoscM, ...konceOdcinka(dane, z.odcinekM)]);

  const lambda = krok({
    symbol: S`\bar\lambda_f`, nazwa: 'Smukłość pasa', punkt: '6.3.2.4(1)B (6.59)', jednostka: BEZ, wynik: z.lambdaF,
    opis: naCalej ? 'Pas jest wolny na całej belce. k_c = 0,94 jest z tablicy 6.6 dla równomiernego obciążenia.' : `Pas jest wolny od ${plKrotko(poczatek)} do ${plKrotko(koniec)} m, a k_c = ${plKrotko(z.kc, 3)} wynika z wykresu momentów na tym odcinku.`,
    wzor: S`\bar\lambda_f = \frac{k_c L_c}{i_{f,z} \cdot \pi \sqrt{E / f_y}}`, ...podstaw`\frac{${poprawkaMomentu(b, z)} \cdot ${znaczaco(dlugosc, 3)} \cdot 10^2}{${znaczaco(i, 3)} \cdot \pi \cdot \sqrt{${modulE()} / ${wpisz(fy, 0)}}}`,
  });

  const granica = krok({
    symbol: S`\bar\lambda_{c0} \tfrac{M_{c,Rd}}{M_{Ed}}`, nazwa: 'Smukłość, przy której nic nie trzeba sprawdzać', punkt: '6.3.2.4(1)B (6.59), NA.18', jednostka: BEZ, wynik: z.granica, opis: z.lambdaF <= z.granica ? 'Przy takim obciążeniu pas nie ucieknie, więc liczy się cała nośność przekroju.' : 'Pas jest smuklejszy, więc nośność trzeba zmniejszyć.',
    wzor: S`0{,}4 \cdot \frac{M_{c,Rd}}{M_{Ed}}`, ...podstaw`${zEC3(SMUKLOSC_GRANICZNA, 'NA.18')} \cdot \frac{${znaczaco(McRd, 3)}}{${znaczaco(najwiekszy, 3)}}`,
  });

  if (lambda.wartosc <= granica.wartosc) return;
  const fi = krok({ symbol: S`\Phi`, nazwa: 'Wielkość pomocnicza', punkt: '6.3.1.2 (6.49)', jednostka: BEZ, wynik: z.fi, opis: `Krzywa wyboczenia c, więc α = ${plKrotko(ALFA_KRZYWEJ_C)}.`, wzor: S`\Phi = 0{,}5\left[1 + \alpha(\bar\lambda_f - 0{,}2) + \bar\lambda_f^2\right]`, ...podstaw`${zEC3(0.5, '6.3.1.2(1)')} \cdot \left[1 + ${zEC3(ALFA_KRZYWEJ_C, 'tabl. 6.1')} \cdot (${znaczaco(lambda, 4)} - ${zEC3(0.2, '6.3.1.2(1)')}) + ${znaczaco(lambda, 4)}^2\right]` });
  const zWzoru = { wartosc: 1 / (z.fi + Math.sqrt(z.fi ** 2 - z.lambdaF ** 2)), zapis: czlon`\frac{1}{${znaczaco(fi, 4)} + \sqrt{${znaczaco(fi, 4)}^2 - ${znaczaco(lambda, 4)}^2}}` };
  const chi = krok({ symbol: S`\chi`, nazwa: 'Współczynnik wyboczenia pasa', punkt: '6.3.1.2 (6.49)', jednostka: BEZ, wynik: z.chi, opis: 'Tyle zostaje z nośności pasa, który może uciec w bok.', wzor: S`\chi = \frac{1}{\Phi + \sqrt{\Phi^2 - \bar\lambda_f^2}} \le 1`, ...podstaw`${najmniejsza(zWzoru, { wartosc: 1, zapis: zEC3(1, '6.3.1.2(1)') })}` });

  krok({
    symbol: 'M_{b,Rd}', nazwa: 'Nośność na zwichrzenie', punkt: '6.3.2.4(2)B (6.60), NA.19', jednostka: 'kNm', wynik: z.MbRdKNm, opis: 'Ta metoda nie liczy momentu krytycznego, więc zwykle daje mniej niż dokładna.', wzor: S`M_{b,Rd} = k_{fl} \cdot \chi \cdot M_{c,Rd} \le M_{c,Rd}`,
    ...podstaw`${najmniejsza({ wartosc: MODYFIKACJA * z.chi, zapis: czlon`${zEC3(MODYFIKACJA, 'NA.19')} \cdot ${znaczaco(chi, 4)}` }, { wartosc: 1, zapis: zEC3(1, '6.3.2.4(2)B') })} \cdot ${znaczaco(McRd, 3)}`,
  });
}
