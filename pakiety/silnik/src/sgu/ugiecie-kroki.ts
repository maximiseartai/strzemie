import { coZmienia, Liczba, liczbyW, podstaw, takze, wpisz, type ZrodloLiczby } from '../wspolne.ts';
import type { Model } from '../model.ts';
import { DOMYSLNE } from '../domyslne.ts';
import { przebuduj, przypadkiPoZmianie } from '../sgn/miejsce.ts';
import { przypadkiPodstawowe, type Przypadek } from '../statyka/belka.ts';
import { ramaPrzypadkow } from '../statyka/zrodla-ramy.ts';
import type { Krok } from '../wyniki.ts';
import { pl } from '../zapis.ts';
import type { UgieciePrzesla } from './ugiecia.ts';

const NIC_MM = 1e-9;

export type ZCalejBelki = (model: Model, przypadki: readonly Przypadek[]) => number;

export interface CalaBelka {
  readonly model: Model;
  readonly przypadki: readonly Przypadek[];
}

export function liczbaZCalejBelki({ model, przypadki }: CalaBelka, opis: { readonly nazwa: string; readonly jednostka: string; readonly wartosc: number }, policz: ZCalejBelki): Liczba {
  const rama = ramaPrzypadkow(przypadki);
  const { projekt } = model;

  return Liczba.prostoZDanych(opis.nazwa, opis.wartosc, opis.jednostka, (): readonly ZrodloLiczby[] => {
    const zProjektu = coZmienia(projekt, liczbyW(Liczba.dane(projekt)), (p) => {
      const m = przebuduj(model, p);
      const nowe = przypadkiPoZmianie(model, m, przypadki);

      return [nowe ? policz(m, nowe) : rama ? opis.wartosc : Number.NaN];
    }).flat();

    return [...zProjektu, ...(rama?.coZmieniaPoRysach((p, nowe) => policz(przebuduj(model, p), nowe)) ?? [])];
  });
}

export interface OpisywaneUgiecie extends CalaBelka {
  readonly przeslo: UgieciePrzesla;
  readonly alfaE: Liczba;
  readonly epsCs: Liczba;
  readonly krzywizny: readonly Liczba[];
  readonly ponownie: (model: Model, przypadki: readonly Przypadek[]) => UgieciePrzesla | undefined;
}

export function krokiUgiecia(r: OpisywaneUgiecie, slad: Krok[]): void {
  const { model, przeslo: p, alfaE, epsCs, krzywizny, ponownie } = r;
  const { belka, parametry } = Liczba.dane(model.projekt);
  const n = model.projekt.parametry.ugiecieGraniczne;
  const strzalka = model.projekt.belka.strzalkaOdwrotna ?? DOMYSLNE.strzalkaOdwrotna;

  const ugiecie = (nazwa: string, wartosc: number, z: (u: UgieciePrzesla) => number | undefined): Liczba => liczbaZCalejBelki(r, { nazwa, jednostka: 'mm', wartosc }, (m, przypadki) => {
    const u = ponownie(m, przypadki);

    return (u && z(u)) ?? Number.NaN;
  });

  const f: Krok = p.skladowe ? {
    symbol: 'f', punkt: '7.4.3(7), przyjęcie własne', jednostka: 'mm', wynik: Math.abs(p.w),
    opis: `Ugięcie wypadkowe: ${pl(p.skladowe.pion, 1)} mm w pionie i ${pl(p.skladowe.bok, 1)} mm w bok. Każde to podwójna całka z krzywizny w swoim kierunku. Norma nie odróżnia kierunków, więc z granicą porównujemy całość.`,
    wzor: String.raw`f = \sqrt{f_{pion}^2 + f_{bok}^2}`,
    ...podstaw`\sqrt{(${wpisz(ugiecie('Ugięcie w pionie z krzywizny całej belki', p.skladowe.pion, (u) => u.skladowe?.pion), 2)})^2 + (${wpisz(Math.abs(p.skladowe.bok) < NIC_MM ? Liczba.przyjeta('Nic nie wygina belki w bok', 0, 'mm') : ugiecie('Ugięcie w bok z krzywizny całej belki', p.skladowe.bok, (u) => u.skladowe?.bok), 2)})^2}${takze(krzywizny)}`,
  } : {
    symbol: 'f', punkt: '7.4.3(7)', jednostka: 'mm', wynik: Math.abs(p.w),
    opis: `Ugięcie to podwójna całka z krzywizny po długości belki. Program liczy ją w ${model.x.length} miejscach i mierzy od linii łączącej podpory.${strzalka > 0 ? ` Strzałka odwrotna szalunku ${pl(strzalka)} mm jest już odjęta.` : ''}`,
    wzor: String.raw`f = \iint \kappa(x)\,dx^2`,
    ...podstaw`\alpha_e = ${wpisz(alfaE, 2)},\ \varepsilon_{cs} = ${wpisz(epsCs, 3)}\ ‰${takze([...krzywizny, ugiecie('Ugięcie z krzywizny całej belki', Math.abs(p.w), (u) => Math.abs(u.w))])}`,
  };

  const L = Liczba.zRachunku('Rozpiętość do porównania', p.L, 'm', () => coZmienia(model.projekt, liczbyW(belka), (projekt) => {
    const m = przebuduj(model, projekt);
    const nowe = przypadkiPodstawowe(m);

    return [(nowe.ok ? ponownie(m, nowe.wartosc)?.L : undefined) ?? projekt.belka.dlugosc];
  }).flat());

  slad.push(f, {
    symbol: 'f_{lim}', punkt: '7.4.1(4)', jednostka: 'mm', wynik: p.granica,
    opis: p.odcinek.rodzaj === 'przeslo' ? 'Ugięcie dopuszczalne.' : p.odcinek.prowadzony ? 'Ugięcie dopuszczalne. Belkę do łyżwy porównujemy z podwójną długością, bo to połowa symetrycznego przęsła.' : 'Ugięcie dopuszczalne. Wspornik porównujemy z podwójną długością, bo wygina się jak połowa przęsła.',
    wzor: String.raw`f_{lim} = \frac{L}{${pl(n)}}`, ...podstaw`\frac{${wpisz(L, 0, 1000)}}{${wpisz(parametry.ugiecieGraniczne, 0)}}`,
  });
}

export function krokiPrzyrostu(r: CalaBelka, przyrost: { readonly koncowe: number; readonly poczatkowe: number; readonly wBok?: number; readonly razem: number }, ponownie: (model: Model, przypadki: readonly Przypadek[]) => { readonly koncowe: number; readonly poczatkowe: number; readonly wBok?: number } | undefined, slad: Krok[]): void {
  const { koncowe, poczatkowe, wBok } = przyrost;
  const zBelki = (nazwa: string, wartosc: number, co: 'koncowe' | 'poczatkowe' | 'wBok'): Liczba => liczbaZCalejBelki(r, { nazwa, jednostka: 'mm', wartosc }, (m, przypadki) => ponownie(m, przypadki)?.[co] ?? Number.NaN);

  const poLatach: Krok = {
    symbol: String.raw`f_\infty`, punkt: '7.4.3', jednostka: 'mm', wynik: koncowe,
    opis: 'Ugięcie po latach od obciążenia prawie stałego, z pełzaniem i skurczem, w tym układzie i miejscu, w którym belka najbardziej się jeszcze wygnie.',
    wzor: String.raw`f_\infty = \iint \kappa_{\infty}(x)\,dx^2`, ...podstaw`${wpisz(zBelki('Ugięcie po latach z krzywizny całej belki', koncowe, 'koncowe'), 3)}`,
  };

  const odRazu: Krok = {
    symbol: 'f_0', punkt: '7.4.3', jednostka: 'mm', wynik: poczatkowe,
    opis: 'Ugięcie od samych obciążeń stałych zaraz po obciążeniu. Ma je belka, na której dopiero stawia się ścianki. Pełzanie sprzed ich wykonania pomijamy, co jest po bezpiecznej stronie.',
    wzor: String.raw`f_0 = \iint \kappa_{0}(x)\,dx^2`, ...podstaw`${wpisz(zBelki('Ugięcie od obciążeń stałych z krzywizny całej belki', poczatkowe, 'poczatkowe'), 3)}`,
  };

  const [a, b] = [Liczba.zKroku(poLatach), Liczba.zKroku(odRazu)];
  const [wieksze, mniejsze] = koncowe >= poczatkowe ? [a, b] : [b, a];

  slad.push(poLatach, odRazu, {
    symbol: String.raw`\Delta f`, punkt: '7.4.1(5)', jednostka: 'mm', wynik: przyrost.razem, opis: 'O tyle belka wygnie się już po wykonaniu ścianek. Strzałka odwrotna tego nie zmniejsza.',
    ...(wBok === undefined ? { wzor: String.raw`\Delta f = |f_\infty - f_0|`, ...podstaw`${wpisz(wieksze, 3)} - (${wpisz(mniejsze, 3)})` }
      : { wzor: String.raw`\Delta f = \sqrt{(f_\infty - f_0)^2 + \Delta f_{bok}^2}`, ...podstaw`\sqrt{(${wpisz(a, 3)} - (${wpisz(b, 3)}))^2 + (${wpisz(zBelki('Przyrost ugięcia w bok', wBok, 'wBok'), 3)})^2}` }),
  });
}
