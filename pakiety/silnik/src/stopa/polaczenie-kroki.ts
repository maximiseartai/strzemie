import { czlon, Liczba, podstaw, takze, wpisz, type Dane, type ZrodloLiczby } from '../liczba.ts';
import { pl } from '../sgn/wspolne.ts';
import { zakotwienieStartowe } from '../wykaz/startowe.ts';
import type { Krok } from '../wyniki.ts';

import type { DaneStopy, KierunekStopy, SilyStopy } from './dane.ts';
import type { CzescRachunku } from './kroki-danych.ts';
import type { KombinacjaStopy } from './obciazenia.ts';
import { ileStrzemion, type WynikPolaczenia } from './polaczenie.ts';
import { materialyStopy, naProstoWStopie } from './przekroje.ts';
import { NACISK_GRUNTU_BEZ_STRZEMION_MPA, type DociskSlupa, type Rozszczepienie, type StykSlupa } from './slup-na-stopie.ts';

const MM = 1e3;

const DOCISK = { norma: 'EC2-1-1:2008', punkt: '6.7(2) (6.63)' } as const;

const ROZPYCHANIE = { norma: 'EC2-1-1:2008', punkt: '6.5.3(3) (6.59)' } as const;

interface Kontekst {
  readonly dane: DaneStopy;
  readonly w: WynikPolaczenia;
  readonly k: KombinacjaStopy;
}

function zeSlupa({ dane, k }: Kontekst, ktore: (sily: Dane<SilyStopy>) => readonly Liczba[]): readonly ZrodloLiczby[] {
  const sily = Liczba.dane(dane).zestawy[k.zestaw]?.sily;

  if (!sily) return [];

  return sily.rodzaj === 'charakterystyczne' ? [...ktore(sily.stale), ...ktore(sily.zmienne)] : ktore(sily.razem);
}

const silaPionowa = (kontekst: Kontekst, N: number): Liczba => Liczba.zRachunku('Siła w spodzie słupa', N, 'kN', zeSlupa(kontekst, (s) => [s.V]));

const momenty = (kontekst: Kontekst): readonly ZrodloLiczby[] => zeSlupa(kontekst, (s) => [s.M.L, s.M.B, s.H.L, s.H.B]);

function wytrzymaloscBetonu({ dane, k }: Kontekst): Liczba {
  const { beton, parametry } = Liczba.dane(dane);

  return Liczba.zRachunku('Wytrzymałość obliczeniowa betonu stopy', materialyStopy(dane, k.sytuacja).fcd, 'MPa', [beton.fck, parametry.alfaCC, parametry.gammaC]);
}

function bokSlupa({ dane }: Kontekst, kierunek: KierunekStopy): Liczba {
  const { slup } = Liczba.dane(dane).stopa;

  return slup.ksztalt === 'kolo' ? slup.srednica : slup[kierunek];
}

function poleDocisku(kontekst: Kontekst, d: DociskSlupa, F: Liczba): Krok {
  const mimosrod = (e: number): Liczba => Liczba.zRachunku('Mimośród siły', Math.abs(e) * MM, 'mm', [F, ...momenty(kontekst)]);

  const wspolne = { symbol: 'A_{c0}', nazwa: 'Pole docisku', opis: 'Część przekroju słupa, w której środku stoi siła. Na niej nacisk przyjmuje się równy.', wynik: d.Ac0 * MM ** 2, jednostka: 'mm²', punkt: '6.7(2)' } as const;

  if (kontekst.dane.stopa.slup.ksztalt === 'kolo') {
    return {
      ...wspolne, wzor: String.raw`A_{c0} = 2 \cdot \left(R^2 \cdot \arccos\frac{e}{R} - e \cdot \sqrt{R^2 - e^2}\right)`,
      ...podstaw`R = \frac{${wpisz(bokSlupa(kontekst, 'L'), 0)}}{2},\ e = ${wpisz(mimosrod(Math.hypot(d.mimosrod.L, d.mimosrod.B)))}`,
    };
  }

  const [L, B] = (['L', 'B'] as const).map((q) => czlon`(${wpisz(bokSlupa(kontekst, q), 0)} - 2 \cdot ${wpisz(mimosrod(d.mimosrod[q]))})`);

  return { ...wspolne, wzor: String.raw`A_{c0} = (c_L - 2 \cdot e_L) \cdot (c_B - 2 \cdot e_B)`, ...podstaw`${L ?? takze([F])} \cdot ${B ?? takze([F])}` };
}

function rozdzialNacisku(kontekst: Kontekst, d: DociskSlupa, pole: Krok): Krok {
  const { stopa } = kontekst.dane;

  const lawa = stopa.rodzaj === 'lawa';

  const nrStopnia = stopa.stopnie.length - 1;

  const h = stopa.stopnie.reduce((_, stopien) => stopien.h, 0);

  const najwyzej = (q: KierunekStopy): number => Math.min(1 + h / d.boki[q], (2 * d.krawedz[q]) / d.boki[q]);

  const kierunek = lawa || najwyzej('B') < najwyzej('L') ? 'B' : 'L';

  const bok = Liczba.zRachunku('Bok pola docisku', d.boki[kierunek] * MM, 'mm', [Liczba.zKroku(pole)]);

  const stopien = Liczba.dane(stopa).stopnie[nrStopnia];

  const wymiary = stopien ? [stopien[kierunek]] : [];

  const pasmo = Liczba.zRachunku('Szerokość stopy, w której środku stoi siła', 2 * d.krawedz[kierunek] * MM, 'mm', [...wymiary, Liczba.zKroku(pole)]);

  const wysokoscStopnia = stopien ? stopien.h : Liczba.zRachunku('Wysokość stopnia', h, 'm', [Liczba.zKroku(pole)]);

  const najmniejsze = czlon`\min(${wpisz(Liczba.zNormy(3, DOCISK), 0)}; 1 + \frac{${wpisz(wysokoscStopnia, 0, MM)}}{${wpisz(bok, 0)}}; \frac{${wpisz(pasmo, 0)}}{${wpisz(bok, 0)}})`;

  return {
    symbol: String.raw`\sqrt{\frac{A_{c1}}{A_{c0}}}`, nazwa: 'O ile stopa pomaga', wynik: d.rozdzial, jednostka: '', punkt: '6.7(3), rys. 6.29',
    opis: `Pod słupem nacisk rozchodzi się na większe pole, a beton dokoła nie daje się rozepchnąć. ${lawa ? 'Pod ścianą rozchodzi się tylko w poprzek ławy.' : 'Boki większego pola mogą być najwyżej 3 razy dłuższe, muszą się zmieścić w stopie i w jej wysokości.'}`,
    wzor: lawa ? String.raw`\sqrt{\min\left(3; 1 + \frac{h}{b_1}; \frac{b_{stopy}}{b_1}\right)}` : String.raw`\min\left(3; 1 + \frac{h}{b_1}; \frac{b_{stopy}}{b_1}\right)`,
    ...(lawa ? podstaw`\sqrt{${najmniejsze}}` : podstaw`${najmniejsze}`),
  };
}

interface KrokiDocisku {
  readonly pole: Krok;
  readonly kroki: readonly Krok[];
}

function silaBetonu(kontekst: Kontekst, d: DociskSlupa): KrokiDocisku {
  const N = silaPionowa(kontekst, kontekst.k.obliczeniowe.slup.V);

  if (d.zPretami) {
    const { beton, stal } = Liczba.dane(kontekst.w.slup.dane);

    const nacisk: Krok = {
      symbol: String.raw`\sigma_c`, nazwa: 'Nacisk słupa', opis: 'Najmniejszy nacisk betonu, przy którym beton i pręty słupa niosą razem siłę i moment. Program znajduje go z równowagi przekroju.', wynik: d.sigma, jednostka: 'MPa', punkt: '6.7(2), 6.1',
      wzor: String.raw`\sigma_c \le f_{cd,slup}`, ...podstaw`${wpisz(Liczba.zRachunku('Nacisk z równowagi przekroju', d.sigma, 'MPa', [N, ...momenty(kontekst), beton.fck, stal.fyk]), 2)}`,
    };

    const pole = poleDocisku(kontekst, d, Liczba.zKroku(nacisk));

    const sila: Krok = {
      symbol: 'F', nazwa: 'Siła, którą niesie beton', opis: 'Resztę niosą pręty.', wynik: d.F, jednostka: 'kN', punkt: '6.7(2)', wzor: String.raw`F = \sigma_c \cdot A_{c0}`,
      ...podstaw`${wpisz(Liczba.zKroku(nacisk), 2)} \cdot ${wpisz(Liczba.zKroku(pole), 0)} \cdot 10^{-3}`,
    };

    return { pole, kroki: [nacisk, pole, sila] };
  }

  const sila: Krok = { symbol: 'F', nazwa: 'Siła, którą niesie beton', opis: 'Pręty też niosą część siły, ale bezpieczniej ich tu nie liczyć.', wynik: d.F, jednostka: 'kN', punkt: '6.7(2)', wzor: 'F = N_{Ed}', ...podstaw`${wpisz(N)}` };

  const F = Liczba.zKroku(sila);

  const pole = poleDocisku(kontekst, d, F);

  const nacisk: Krok = { symbol: String.raw`\sigma_c`, nazwa: 'Nacisk słupa', opis: 'Siła przez pole docisku.', wynik: d.sigma, jednostka: 'MPa', punkt: '6.7(2)', wzor: String.raw`\sigma_c = \frac{F}{A_{c0}}`, ...podstaw`\frac{${wpisz(F)} \cdot 10^3}{${wpisz(Liczba.zKroku(pole), 0)}}` };

  return { pole, kroki: [sila, pole, nacisk] };
}

function krokiDocisku(kontekst: Kontekst, d: DociskSlupa): Krok[] {
  const { pole, kroki } = silaBetonu(kontekst, d);

  const rozdzial = rozdzialNacisku(kontekst, d, pole);

  const wytrzymalosc: Krok = {
    symbol: String.raw`\sigma_{Rd,u}`, nazwa: 'Wytrzymałość na docisk', opis: 'Tyle zniesie beton stopy pod słupem.', wynik: d.granica, jednostka: 'MPa', punkt: DOCISK.punkt,
    wzor: String.raw`\sigma_{Rd,u} = f_{cd} \cdot \sqrt{\frac{A_{c1}}{A_{c0}}} \le 3 \cdot f_{cd}`, ...podstaw`${wpisz(wytrzymaloscBetonu(kontekst), 2)} \cdot ${wpisz(Liczba.zKroku(rozdzial), 3)}`,
  };

  return [...kroki, rozdzial, wytrzymalosc];
}

const GRUNT = { norma: 'EC2-1-1:2008', punkt: '9.8.4(1)', jednostka: 'MPa' } as const;

function bezStrzemion(kontekst: Kontekst, r: Rozszczepienie, F: Liczba): Krok[] {
  const wymiary = Liczba.dane(kontekst.dane).stopa.stopnie.flatMap((s) => [s.L, s.B]);

  return [{
    symbol: String.raw`\frac{\sigma_c}{f_{cd}}`, nazwa: 'Czy słup może rozepchnąć stopę', opis: 'Do 1 beton stopy wytrzymuje nacisk sam, bez pomocy betonu dokoła, więc nie trzeba dodatkowych strzemion.', wynik: r.sigma / r.fcd, jednostka: '', punkt: '6.7(4)',
    wzor: String.raw`\frac{\sigma_c}{f_{cd}} \le 1`, ...podstaw`\frac{${wpisz(Liczba.zRachunku('Nacisk słupa', r.sigma, 'MPa', [F, bokSlupa(kontekst, 'L'), bokSlupa(kontekst, 'B')]), 2)}}{${wpisz(wytrzymaloscBetonu(kontekst), 2)}}`,
  }, {
    symbol: String.raw`\frac{q_{max}}{q_2}`, nazwa: 'Nacisk gruntu', opis: 'Stopę na skale rozszczepia też odpór od spodu. Do 5 MPa norma nie wymaga na to zbrojenia.', wynik: r.grunt / NACISK_GRUNTU_BEZ_STRZEMION_MPA, jednostka: '', punkt: '9.8.4(1)',
    wzor: String.raw`\frac{q_{max}}{q_2} \le 1`, ...podstaw`\frac{${wpisz(Liczba.zRachunku('Największy nacisk na grunt', r.grunt, 'MPa', [F, ...wymiary]), 3)}}{${wpisz(Liczba.zNormy(NACISK_GRUNTU_BEZ_STRZEMION_MPA, GRUNT), 0)}}`,
  }];
}

function krokiRozszczepienia(kontekst: Kontekst, r: Rozszczepienie, F: Liczba): Krok[] {
  const { dane, w: { strzemiona } } = kontekst;

  if (!r.zeStrzemionami) return bezStrzemion(kontekst, r, F);

  const { stopnie } = Liczba.dane(dane).stopa;

  const a = Liczba.zRachunku('Bok pola docisku', r.a, 'm', [bokSlupa(kontekst, r.kierunek), F, ...momenty(kontekst)]);

  const h = Liczba.zRachunku('Wysokość stopy', r.h, 'm', stopnie.map((s) => s.h));

  const b = Liczba.zRachunku('Szerokość stopy, w której środku stoi siła', r.b, 'm', stopnie.map((s) => s[r.kierunek]));

  const sila: Krok = {
    symbol: 'T', nazwa: 'Siła rozpychająca', opis: `Nacisk rozchodzi się w stopie na boki, więc rozciąga ją w poprzek, tu najmocniej w kierunku ${r.kierunek}.`, wynik: r.T, jednostka: 'kN', punkt: r.czesciowe ? '6.5.3(3) (6.58)' : ROZPYCHANIE.punkt,
    wzor: r.czesciowe ? String.raw`T = \frac{1}{4} \cdot \frac{b - a}{b} \cdot F` : String.raw`T = \frac{1}{4} \cdot \left(1 - 0{,}7 \cdot \frac{a}{h}\right) \cdot F`,
    ...(r.czesciowe ? podstaw`\frac{1}{4} \cdot \frac{${wpisz(b, 3)} - ${wpisz(a, 3)}}{${wpisz(b, 3)}} \cdot ${wpisz(F)}` : podstaw`\frac{1}{4} \cdot (1 - ${wpisz(Liczba.zNormy(0.7, ROZPYCHANIE), 1)} \cdot \frac{${wpisz(a, 3)}}{${wpisz(h, 3)}}) \cdot ${wpisz(F)}`),
  };

  const { parametry, stal } = Liczba.dane(dane);

  const fyd = Liczba.zRachunku('Granica plastyczności strzemion', materialyStopy(dane, kontekst.k.sytuacja).fyd, 'MPa', [stal.fyk, parametry.gammaS]);

  const pole: Krok = {
    symbol: 'A_{s,T}', nazwa: 'Potrzebne strzemiona', opis: 'Strzemiona obejmujące pręty startowe. Każde trzyma dwoma ramionami w obu kierunkach.', wynik: r.As, jednostka: 'mm²', punkt: '6.7(4)',
    wzor: String.raw`A_{s,T} = \frac{T}{f_{yd}}`, ...podstaw`\frac{${wpisz(Liczba.zKroku(sila))} \cdot 10^3}{${wpisz(fyd)}}`,
  };

  const srednica = Liczba.przyjeta('Najcieńsze strzemiona, które mieszczą się w stopie', strzemiona.srednica, 'mm');

  return [sila, pole, {
    symbol: 'n', nazwa: 'Strzemiona w stopie', opis: `Program daje ${ileStrzemion(strzemiona)} co ${pl(strzemiona.rozstaw)} mm. Mniej niż dwóch nie daje, bo trzymają też pręty przy betonowaniu.`, wynik: strzemiona.liczba, jednostka: '', punkt: '6.7(4)',
    wzor: String.raw`n = \left\lceil \frac{A_{s,T}}{2 \cdot \pi \cdot \phi^2 / 4} \right\rceil \ge 2`, ...podstaw`\frac{${wpisz(Liczba.zKroku(pole), 0)}}{2 \cdot \pi \cdot ${wpisz(srednica, 0)}^2 / 4}`,
  }];
}

function krokiStyku(kontekst: Kontekst, { sily, fcd, sciskanie, NRd, MEd, MRd }: StykSlupa): Krok[] {
  const { dane, w: { slup } } = kontekst;

  const wSlupie = Liczba.dane(slup.dane);

  const N = silaPionowa(kontekst, sily.N);

  const sila: Krok = { symbol: 'N_{Ed}', nazwa: 'Siła w spodzie słupa', opis: 'Dodatnia ściska.', wynik: sily.N, jednostka: 'kN', punkt: '6.1', wzor: 'N_{Ed}', ...podstaw`${wpisz(N)}` };

  const beton: Krok = {
    symbol: 'f_{cd}', nazwa: 'Beton w styku', opis: 'Mniejsza z dwóch: wytrzymałość betonu słupa i wytrzymałość stopy na docisk całym słupem.', wynik: fcd, jednostka: 'MPa', punkt: '6.7(2)', wzor: String.raw`f_{cd} = \min(f_{cd,slup}; \sigma_{Rd,u})`,
    ...podstaw`${wpisz(Liczba.zRachunku('Słabszy z dwóch betonów', fcd, 'MPa', [wSlupie.beton.fck, wytrzymaloscBetonu(kontekst)]), 2)}`,
  };

  const wPrecie: Krok = {
    symbol: String.raw`\sigma_{sc}`, nazwa: 'Ile ściskania odda pręt', opis: 'Zagięcie nie pomaga przy ściskaniu, więc liczy się tylko prosty odcinek pręta w stopie.', wynik: sciskanie, jednostka: 'MPa', punkt: '8.4.1(3), 8.4.3(2)', wzor: String.raw`\sigma_{sc} = f_{yd} \cdot \min(1; \frac{l_{prosty}}{l_{b,rqd}})`,
    ...podstaw`${wpisz(Liczba.zRachunku('Naprężenie na prostym odcinku', sciskanie, 'MPa', [wSlupie.stal.fyk, ...Liczba.dane(dane).stopa.stopnie.map((s) => s.h), Liczba.dane(dane).beton.fctk005]))}`,
  };

  const zCzego = [sila, beton, wPrecie].map(Liczba.zKroku);

  const nosnosc: Krok = MEd > 0
    ? { symbol: 'M_{Rd}', nazwa: 'Moment, który przenosi styk', opis: 'Przy tej sile, z takim betonem i takimi prętami. Liczy go ta sama metoda co nośność słupa.', wynik: MRd, jednostka: 'kNm', punkt: '6.1', wzor: 'M_{Rd}(N_{Ed})', ...podstaw`${wpisz(Liczba.zRachunku('Równowaga sił w styku', MRd, 'kNm', zCzego))}` }
    : { symbol: 'N_{Rd}', nazwa: 'Siła, którą przenosi styk', opis: 'Z takim betonem i takimi prętami.', wynik: NRd, jednostka: 'kN', punkt: '6.1', wzor: 'N_{Rd}', ...podstaw`${wpisz(Liczba.zRachunku('Beton i pręty w styku', NRd, 'kN', zCzego))}` };

  return [sila, beton, wPrecie, nosnosc];
}

export function czesciPolaczenia(dane: DaneStopy, w: WynikPolaczenia, kombinacje: readonly KombinacjaStopy[], nazwij: (tytul: string, kombinacja: number) => string): CzescRachunku[] {
  const { docisk, rozszczepienie: r, styk, zakotwienie: z, slup: { dane: slup } } = w;

  const wKombinacji = (tytul: string, nr: number, kroki: (kontekst: Kontekst) => Krok[]): CzescRachunku[] => {
    const k = kombinacje[nr];

    return k ? [{ nazwa: nazwij(tytul, nr), kroki: kroki({ dane, w, k }) }] : [];
  };

  const startowe = zakotwienieStartowe({ betonStopy: dane.beton, betonSlupa: slup.beton, stal: slup.stal, parametry: slup.parametry, srednica: z.srednica, naProsto: naProstoWStopie(dane) });

  return [
    ...(docisk ? wKombinacji('Docisk', docisk.kombinacja, (kontekst) => krokiDocisku(kontekst, docisk)) : []),
    ...(r ? wKombinacji('Rozszczepienie', r.kombinacja, (kontekst) => krokiRozszczepienia(kontekst, r, Liczba.zRachunku('Siła, którą niesie beton', r.F, 'kN', [silaPionowa(kontekst, kontekst.k.obliczeniowe.slup.V)]))) : []),
    ...wKombinacji('Styk słupa ze stopą', styk.kombinacja, (kontekst) => krokiStyku(kontekst, styk)),
    { nazwa: `Pręty startowe ⌀${pl(z.srednica)}`, kroki: [...startowe.kroki] },
  ];
}

