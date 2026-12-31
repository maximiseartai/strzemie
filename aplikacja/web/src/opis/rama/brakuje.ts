import { czyPozar, TABELA_ODDZIALYWAN } from '@strzemie/silnik';
import { jestKlimatyczne, maBeton, type ElementUkladu, type Uklad } from '@strzemie/uklady';
import { RYSUNEK_BELKI, RYSUNEK_ELEMENTU } from '../brakuje.ts';
import { tytulPozycji } from '../kartka.ts';
import type { DoDopisania } from '../koniec.tsx';
import { zakresSlowami } from '../tresc.ts';
import { NR_RAMY, type BezPretow, type OpisRamy, type PozycjaRamy } from './tresc.ts';

const maObciazenie = (u: Uklad, id: string): boolean => u.obciazenia.some((o) => o.przypadek === id);

const wymien = (co: readonly string[]): string => (co.length < 2 ? co.join('') : `${co.slice(0, -1).join(', ')} i ${co.at(-1)}`);

const LICZBA_MNOGA = { rygle: ['rygiel', 'rygle'], slupy: ['słup', 'słupy'], stopy: ['stopa', 'stopy pod słupami'] } as const satisfies Record<keyof BezPretow, readonly [string, string]>;

const RODZAJE = ['rygle', 'slupy', 'stopy'] as const satisfies readonly (keyof BezPretow)[];

function oZbrojeniu(bez: BezPretow): string[] {
  const czesci = RODZAJE.flatMap((r) => (bez[r].length > 0 ? [`${LICZBA_MNOGA[r][bez[r].length === 1 ? 0 : 1]} ${wymien(bez[r])}`] : []));

  return czesci.length > 0 ? [`Zbrojenie. Bez dobranych prętów są: ${czesci.join(', ')}. Otwórz element i zmień pręty, a trafi do opisu jako następna pozycja.`] : [];
}

function oKlimacie(u: Uklad): string[] {
  if (u.klimat) return ['Potwierdzenie strefy śniegu i wiatru w obowiązującym załączniku krajowym. Program liczy z załączników z wydań PN-EN 1991-1-3:2005 i PN-EN 1991-1-4:2008.'];
  const reczne = u.przypadki.some((p) => jestKlimatyczne(p.dzialanie) && maObciazenie(u, p.id));

  return reczne ? ['Skąd jest śnieg i wiatr. Wartości wpisano ręcznie, więc pokaż strefę, współczynniki i pola na ścianach i dachu.'] : [];
}

function oRamie({ u, bezPretow, zestawienia, powod }: OpisRamy): string[] {
  const stale = u.przypadki.some((p) => TABELA_ODDZIALYWAN[p.dzialanie].grupa === 'stale' && maObciazenie(u, p.id));

  return [
    'Opis obiektu: do czego służy, gdzie ma dylatacje i co trzyma ramy w kierunku prostopadłym do nich.',
    'Skąd wzięły się wymiary prętów, zanim policzono nośność.',
    ...(stale ? ['Skąd są obciążenia stałe w kN/m: warstwy, ich ciężar i rozstaw ram.'] : []),
    ...oKlimacie(u),
    ...(powod === null && !zestawienia ? ['Kombinacje i obwiednia. Rama jest policzona bez współczynników, dopóki nie wybierzesz „Obwiednia kombinacji”.'] : []),
    ...(powod === null ? [`Drugi rząd całej ramy i jej ugięcie w bok. ${maBeton(u) ? 'Rama jest liczona sprężyście i bez rys, a drugi rząd ma każdy słup osobno.' : 'Rama jest liczona sprężyście, w pierwszym rzędzie.'}`] : []),
    ...oZbrojeniu(bezPretow),
  ];
}

function oElemencie(e: ElementUkladu): readonly string[] {
  switch (e.rodzaj) {
    case 'belka': return ['Połączenie ze słupem: zakotwienie prętów górnych w węźle i strzemiona w węźle.', 'Smukłość rygla i jego ugięcie razem z ruchem węzłów.', RYSUNEK_BELKI];
    case 'slup': return [RYSUNEK_ELEMENTU];
    case 'stopa': return [...(e.grunt.rodzaj === 'opor' ? ['Skąd jest opór gruntu. Podaj wynik badań podłoża.'] : []), RYSUNEK_ELEMENTU];
    default: return e satisfies never;
  }
}

function oPozycji({ element, przyklad, zle, sprawdzenia, rachunek }: PozycjaRamy): string[] {
  const bezPozaru = element.rodzaj === 'belka' && !sprawdzenia.some((s) => czyPozar(s.id));

  return [
    ...(przyklad ? ['Zbrojenie jest przykładowe. Nikt go jeszcze nie dobrał.'] : []),
    ...(zle ? ['Najpierw popraw ten element: co najmniej jeden warunek jest przekroczony.'] : []),
    ...(bezPozaru ? ['Odporność ogniowa. Nie wybrano klasy, więc element nie jest sprawdzony w pożarze.'] : []),
    ...zakresSlowami(rachunek), ...oElemencie(element),
  ];
}

const O_SAMODZIELNYM: DoDopisania = { tytul: 'Założenia', punkty: ['Opis obiektu i miejsca tego elementu.', 'Skąd są siły. Pokaż rachunek albo opis konstrukcji, z której przychodzą.', 'Skąd wzięły się wymiary, zanim policzono nośność.'] };

export function doDopisaniaRamy(o: OpisRamy, wybrane: ReadonlySet<string>): DoDopisania[] {
  return [
    o.samodzielny ? O_SAMODZIELNYM : { tytul: tytulPozycji({ nr: NR_RAMY, nazwa: o.nazwa }), punkty: oRamie(o) },
    ...o.pozycje.flatMap((p) => (wybrane.has(p.element.id) ? [{ tytul: tytulPozycji(p), punkty: oPozycji(p) }] : [])),
  ];
}
