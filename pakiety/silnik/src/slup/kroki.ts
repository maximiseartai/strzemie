/** Ślad obliczeń słupa. Kroki dopisują te same funkcje, które liczą, a tu są tylko ułożone w kolejności z zajęć. */
import type { Plaszczyzna } from '../przekroj/kierunek.ts';
import type { MaterialyGraniczne } from '../przekroj/ukosnie.ts';
import { ogienSlupa } from '../pozar/plyty-i-slupy.ts';
import type { KlasaTablicy } from '../pozar/tablice.ts';
import { pl, tex } from '../sgn/wspolne.ts';
import type { Krok } from '../wyniki.ts';
import { wgNormy } from '../normy.ts';
import type { DaneSlupa, RozdzialSlupa, ZestawSil } from './dane.ts';

interface CzescRachunku {
  nazwa: string;
  kroki: Krok[];
}

import { warunkiKonstrukcyjne } from './konstrukcja.ts';
import { opiszMimosrody, opiszMoment, opiszSmuklosc } from './momenty.ts';
import { nosnoscPrzySile, opiszNosnosc } from './nosnosc.ts';
import { KIERUNKI, kierunekSily, przygotuj, slupWOgniu, wektor, type UkosneSlupa, type WynikKierunku, type WynikSlupa } from './ocena.ts';
import type { GeometriaSlupa } from './przekroj.ts';
import { krokSamejSily } from './sama-sila.ts';
import { scinanieSlupa } from './scinanie.ts';
import { opiszSkrecanie } from './skrecanie-kroki.ts';
import { krokiUzytkowania } from './uzytkowanie-kroki.ts';
import { opiszWymiarowanie, wymiarujSlup } from './wymiarowanie.ts';

/**
 * Przebieg obliczeń w kolejności z zajęć: dane, siły, smukłość, imperfekcje, momenty, zbrojenie, nośność, zginanie ukośne, warunki 9.5.
 * @param nr zestaw sił, brak = ten, który decyduje
 */
export function krokiSlupa(dane: DaneSlupa, wynik: WynikSlupa, nr = wynik.miarodajny): RozdzialSlupa[] {
  const { zestaw, kierunki, ukosne: u, scinanie, skrecanie } = wynik.zestawy[nr]!;
  const { geometria: g } = wynik;
  const oPelzaniu: Krok[] = [];
  const k = przygotuj(dane, zestaw.sytuacja, g, oPelzaniu);
  for (const q of oPelzaniu) q.nazwa = 'Współczynnik pełzania';
  const { m } = k;
  const N = Math.max(0, zestaw.N);
  const wObu = (f: (r: WynikKierunku, slad: Krok[]) => void): CzescRachunku[] => KIERUNKI.map((q) => {
    const kroki: Krok[] = [];
    f(kierunki[q], kroki);
    return { nazwa: `Zginanie ${dane.kierunki[q].nazwa}`, kroki };
  });
  const rozdzial = (id: RozdzialSlupa['id'], tytul: string, czesci: CzescRachunku[], uwaga: string | null = null): RozdzialSlupa => ({
    // Słup, który się wybacza, ma nieskończony moment.
    id, tytul, uwaga, czesci: czesci.map((c) => ({ ...c, kroki: wgNormy('EC2-1-1:2008', c.kroki.map((q) => ({ ...q, podstawienie: q.podstawienie.replaceAll('Infinity', String.raw`\infty`) }))) })),
  });
  const wymiarowania = KIERUNKI.map((q) => ({ q, w: wymiarujSlup(dane, zestaw.sytuacja, q, zestaw.N, Math.abs(kierunki[q].MEd), g.symetria[q] ? 'symetryczne' : 'niesymetryczne') }));
  const materialy = krokiMaterialow(dane, m);
  const samaSila = (skutek?: string): Krok => krokSamejSily({ dane, g, m, materialy }, zestaw.N < 0 ? 'rozciaganie' : 'sciskanie', skutek);
  const krokiSkrecania: Krok[] = [];

  if (skrecanie) opiszSkrecanie({ dane, nr, skrecanie, scinanie: [scinanie.pion, scinanie.bok] }, krokiSkrecania);
  const warunki: Krok[] = [];
  warunkiKonstrukcyjne(dane, g, Math.max(...dane.zestawy.map((z) => z.N)), warunki);
  return [
    rozdzial('dane', 'Dane i materiały', [
      { nazwa: 'Materiały', kroki: materialy },
      { nazwa: 'Przekrój', kroki: krokiPrzekroju(g, m) },
      ...(oPelzaniu.length > 0 ? [{ nazwa: 'Pełzanie', kroki: oPelzaniu }] : []),
    ]),
    rozdzial('sily', 'Siły w słupie', [{ nazwa: zestaw.nazwa, kroki: krokiSil(dane, zestaw) }]),
    rozdzial('smuklosc', 'Smukłość', wObu((r, slad) => opiszSmuklosc(r, dane.kierunki[r.kierunek], k, N, slad)), zestaw.N > 0 ? null : 'Słup nie jest ściskany, więc drugiego rzędu nie ma.'),
    rozdzial('imperfekcje', 'Imperfekcje i najmniejszy mimośród', zestaw.N > 0 ? wObu((r, slad) => opiszMimosrody(r, k, slad)) : [], zestaw.N > 0 ? null : 'Imperfekcje dotyczą słupa ściskanego.'),
    rozdzial('momenty', 'Moment obliczeniowy', wObu((r, slad) => opiszMoment(k, r, dane.kierunki[r.kierunek], N, r.zImperfekcja[r.strona === 1 ? 0 : 1], slad))),
    rozdzial('zbrojenie', 'Potrzebne zbrojenie', wymiarowania.flatMap(({ q, w }) => (w ? [{ nazwa: `Zginanie ${dane.kierunki[q].nazwa}`, kroki: opiszWymiarowanie(w) }] : [])),
      dane.przekroj.ksztalt === 'kolo' ? 'Wzory z dwoma rzędami prętów są dla prostokąta. Okrągły słup liczy tylko metoda ogólna, niżej.' : null),
    rozdzial('nosnosc', 'Nośność przy tej sile', [
      ...wObu((r, slad) => {
        const nosnosc = nosnoscPrzySile(g, m, zestaw.N, ...wektor(r.kierunek, r.strona));

        if (nosnosc.opis) opiszNosnosc(g, m, r.kierunek, zestaw.N, nosnosc, slad);
        else slad.push(samaSila('Siła w słupie jest większa, więc na moment nie zostaje nic.'));
      }),
      { nazwa: 'Sama siła', kroki: zestaw.N === 0 ? [] : [samaSila()] },
    ]),
    rozdzial('ukosne', 'Zginanie w obu kierunkach', [{ nazwa: 'Czy trzeba je sprawdzać', kroki: krokiUkosneKryteria(g, zestaw, kierunki, u) }, { nazwa: 'Nośność', kroki: krokiUkosne(g, m, N, u) }],
      u.wolnoPominac ? 'Oba warunki (5.38) są spełnione, więc norma pozwala na tym skończyć. Program i tak liczy dalej.' : null),
    rozdzial('scinanie', 'Ścinanie', KIERUNKI.map((q) => {
      const kroki: Krok[] = [];
      scinanieSlupa(dane, g, zestaw, q, kierunki[q].strona, kroki);
      return { nazwa: `Ścinanie ${kierunekSily(dane.kierunki[q].nazwa)}`, kroki };
    })),
    ...(skrecanie ? [rozdzial('skrecanie', 'Skręcanie', [{ nazwa: 'Skręcanie z pozostałymi siłami', kroki: krokiSkrecania }])] : []),
    rozdzial('rysy', 'Rysy i skrócenie', krokiUzytkowania(dane, g, wynik.zestawy[nr]?.rysa ?? null, wynik.skrocenie)),
    rozdzial('konstrukcja', 'Pręty i strzemiona', [{ nazwa: 'Warunki', kroki: warunki }]),
    ...(dane.odpornosc === undefined ? [] : [krokiOgnia(dane, wynik, dane.odpornosc)]),
  ];
}

function krokiOgnia(dane: DaneSlupa, { geometria, zestawy }: WynikSlupa, wymagana: KlasaTablicy): RozdzialSlupa {
  const kroki: Krok[] = [];
  const { opis } = ogienSlupa(slupWOgniu(dane, geometria, zestawy, wymagana), kroki);
  return { id: 'pozar', tytul: 'Pożar', uwaga: kroki.length === 0 ? opis : null, czesci: [{ nazwa: 'Tablica 5.2a', kroki: wgNormy('EC2-1-2:2008', kroki) }] };
}

function krokiMaterialow({ beton, stal, parametry: { alfaCC } }: DaneSlupa, m: MaterialyGraniczne): Krok[] {
  return [{
    symbol: 'f_{cd}', nazwa: 'Wytrzymałość betonu', punkt: '3.1.6 (3.15)', jednostka: 'MPa', wynik: m.fcd, opis: 'Wytrzymałość charakterystyczna z zapasem bezpieczeństwa.',
    wzor: String.raw`f_{cd} = \frac{\alpha_{cc} \cdot f_{ck}}{\gamma_C}`, podstawienie: String.raw`\frac{${tex(alfaCC, 2)} \cdot ${tex(beton.fck)}}{${tex((alfaCC * beton.fck) / m.fcd, 2)}}`,
  }, {
    symbol: 'f_{yd}', nazwa: 'Granica plastyczności stali', punkt: '3.2.7', jednostka: 'MPa', wynik: m.fyd, opis: 'Przy tym naprężeniu pręty zaczynają płynąć.',
    wzor: String.raw`f_{yd} = \frac{f_{yk}}{\gamma_S}`, podstawienie: String.raw`\frac{${tex(stal.fyk)}}{${tex(stal.fyk / m.fyd, 2)}}`,
  }];
}

function krokiPrzekroju(g: GeometriaSlupa, m: MaterialyGraniczne): Krok[] {
  const omega = (g.As * m.fyd) / (g.A * m.fcd);
  return [{
    symbol: String.raw`\rho`, nazwa: 'Stopień zbrojenia', punkt: '9.5.2', jednostka: '%', wynik: (100 * g.As) / g.A, opis: `Pręty mają razem ${pl(g.As / 100, 2)} cm², a jest ich ${g.prety.length}.`,
    wzor: String.raw`\rho = \frac{A_s}{A_c}`, podstawienie: String.raw`\frac{${tex(g.As, 0)}}{${tex(g.A, 0)}}`,
  }, {
    symbol: String.raw`\omega`, nazwa: 'Mechaniczny stopień zbrojenia', punkt: '5.8.3.1(1)', jednostka: '', wynik: omega, opis: 'Ile razy siła w płynących prętach jest większa od siły w samym betonie.',
    wzor: String.raw`\omega = \frac{A_s \cdot f_{yd}}{A_c \cdot f_{cd}}`, podstawienie: String.raw`\frac{${tex(g.As, 0)} \cdot ${tex(m.fyd)}}{${tex(g.A, 0)} \cdot ${tex(m.fcd, 2)}}`,
  }];
}

function krokiSil({ kierunki }: DaneSlupa, z: ZestawSil): Krok[] {
  const krok = (symbol: string, nazwa: string, wynik: number, jednostka: string, opis: string): Krok => ({ symbol, nazwa, opis, wynik, jednostka, punkt: '', wzor: symbol, podstawienie: tex(wynik, 2) });
  return [
    krok('N_{Ed}', z.N < 0 ? 'Siła rozciągająca' : 'Siła ściskająca', z.N, 'kN', 'Największa na wysokości słupa. Dodatnia ściska.'),
    ...(z.T === 0 ? [] : [krok('T_{Ed}', 'Moment skręcający', z.T, 'kNm', 'Największy na wysokości słupa. Obraca słup wokół jego osi.')]),
    ...KIERUNKI.flatMap((q) => {
      const os = q === 'pion' ? 'y' : 'z';
      const m = z[q];
      if (m.poczatek === 0 && m.koniec === 0 && !m.miedzy) return [];
      return [
        krok(`M_{${os},1}`, `Moment na początku słupa, ${kierunki[q].nazwa}`, m.poczatek, 'kNm', 'Pierwszy rząd, bez imperfekcji. Różne znaki na końcach znaczą, że słup wygina się w literę S.'),
        krok(`M_{${os},2}`, `Moment na końcu słupa, ${kierunki[q].nazwa}`, m.koniec, 'kNm', 'Pierwszy rząd, bez imperfekcji.'),
        ...(m.miedzy ? [krok(`M_{${os},max}`, 'Największy moment na długości', Math.abs(m.miedzy.max) > Math.abs(m.miedzy.min) ? m.miedzy.max : m.miedzy.min, 'kNm', 'Coś obciąża słup między końcami.')] : []),
      ];
    }),
  ];
}

function krokiUkosneKryteria(g: GeometriaSlupa, z: ZestawSil, { pion, bok }: Record<Plaszczyzna, WynikKierunku>, u: UkosneSlupa): Krok[] {
  const N = Math.max(Math.abs(z.N), 1e-9);
  return [{
    symbol: String.raw`\frac{\lambda_y}{\lambda_z}`, nazwa: 'Stosunek smukłości', punkt: '5.8.9(3) (5.38a)', jednostka: '', wynik: u.smuklosci, opis: `Ma być nie większy niż 2. ${u.smuklosci <= 2 ? 'Jest dobrze.' : 'Nie jest.'}`,
    wzor: String.raw`\max\left(\frac{\lambda_y}{\lambda_z}; \frac{\lambda_z}{\lambda_y}\right) \le 2`, podstawienie: String.raw`\frac{${tex(Math.max(pion.smuklosc.lambda, bok.smuklosc.lambda))}}{${tex(Math.min(pion.smuklosc.lambda, bok.smuklosc.lambda))}}`,
  }, {
    symbol: String.raw`\frac{e_y/b}{e_z/h}`, nazwa: 'Stosunek mimośrodów', punkt: '5.8.9(3) (5.38b)', jednostka: '', wynik: u.mimosrody,
    opis: `Mniejszy względny mimośród do większego. Do 0,2 słup pracuje prawie tylko w jednym kierunku. Imperfekcja stoi w tym, w którym szkodzi bardziej.`,
    wzor: String.raw`\frac{\min(e_y/b; e_z/h)}{\max(e_y/b; e_z/h)} \le 0{,}2`,
    podstawienie: ((w: [number, number]) => String.raw`\frac{${tex(Math.min(...w), 4)}}{${tex(Math.max(...w), 4)}}`)([(Math.abs(u.MEd.bok) * 1e3) / N / g.b, (Math.abs(u.MEd.pion) * 1e3) / N / g.h]),
  }];
}

function krokiUkosne(g: GeometriaSlupa, m: MaterialyGraniczne, N: number, u: UkosneSlupa): Krok[] {
  const [My, Mz] = [Math.abs(u.MEd.pion), Math.abs(u.MEd.bok)];
  return [{
    symbol: 'N_{Rd}', nazwa: 'Nośność na samą siłę we wzorze', punkt: '5.8.9(4)', jednostka: 'kN', wynik: u.NRd, opis: 'Tak definiuje ją norma do wzoru (5.39), z pełną granicą plastyczności prętów.',
    wzor: String.raw`N_{Rd} = A_c \cdot f_{cd} + A_s \cdot f_{yd}`, podstawienie: String.raw`${tex(g.A, 0)} \cdot ${tex(m.fcd, 2)} + ${tex(g.As, 0)} \cdot ${tex(m.fyd)}`,
  }, {
    symbol: 'a', nazwa: 'Wykładnik', punkt: '5.8.9(4)', jednostka: '', wynik: u.a, opis: 'W prostokącie rośnie z siłą od 1 do 2, w kole jest zawsze 2.', wzor: String.raw`a = f\left(\frac{N_{Ed}}{N_{Rd}}\right)`, podstawienie: String.raw`f(${tex(N / u.NRd, 3)})`,
  }, {
    symbol: String.raw`\sum`, nazwa: 'Wzór przybliżony', punkt: '5.8.9(4) (5.39)', jednostka: '', wynik: u.suma, opis: u.suma <= 1 ? 'Nie przekracza 1, więc naroże wytrzymuje.' : 'Przekracza 1. O wyniku decyduje dokładny rachunek, niżej.',
    wzor: String.raw`\left(\frac{M_{Edz}}{M_{Rdz}}\right)^a + \left(\frac{M_{Edy}}{M_{Rdy}}\right)^a \le 1`,
    podstawienie: String.raw`\left(\frac{${tex(Mz, 2)}}{${tex(u.MRd.bok, 2)}}\right)^{${tex(u.a, 2)}} + \left(\frac{${tex(My, 2)}}{${tex(u.MRd.pion, 2)}}\right)^{${tex(u.a, 2)}}`,
  }, {
    symbol: String.raw`\frac{M_{Ed}}{M_{Rd}}`, nazwa: 'Dokładnie', punkt: '6.1', jednostka: '', wynik: u.wytezenie, opis: 'Oś obojętna leży ukośnie. Program obraca ją tak długo, aż moment wypadkowy ma ten sam kierunek co działający.',
    wzor: String.raw`\frac{\sqrt{M_{Edy}^2 + M_{Edz}^2}}{M_{Rd}(N_{Ed}, \text{kierunek})}`, podstawienie: String.raw`\frac{${tex(Math.hypot(My, Mz), 2)}}{${tex(u.MRdUkosny, 2)}}`,
  }];
}
