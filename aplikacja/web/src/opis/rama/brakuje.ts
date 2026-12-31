import { czyPozar, TABELA_ODDZIALYWAN } from '@strzemie/silnik';
import { jestKlimatyczne, maBeton, type ElementUkladu, type Uklad } from '@strzemie/uklady';
import { slupNaWezle } from '../../stopa/slup-nad-stopa.ts';
import { pret } from '@strzemie/edycja/uklad';
import { stropyRamy } from '@strzemie/edycja/stropy-ramy';
import { PRZEKROCZONY, pytaniaOPozar, RYSUNEK_ELEMENTU, RYSUNKI_CALOSCI } from '../brakuje.ts';
import { tytulPozycji } from '../kartka.ts';
import { autor, czytelnik, type Luka, type LukiPozycji } from '../koniec.tsx';
import { lukiZakresu } from '../tresc.ts';
import { wstepneRygle } from './wstepne-rygle.ts';
import { NR_RAMY, type BezPretow, type OpisRamy, type PozycjaRamy } from './tresc.ts';

const maObciazenie = (u: Uklad, id: string): boolean => u.obciazenia.some((o) => o.przypadek === id);

const wymien = (co: readonly string[]): string => (co.length < 2 ? co.join('') : `${co.slice(0, -1).join(', ')} i ${co.at(-1)}`);

const LICZBA_MNOGA = { rygle: ['rygiel', 'rygle'], slupy: ['słup', 'słupy'], stopy: ['stopa', 'stopy pod słupami'] } as const satisfies Record<keyof BezPretow, readonly [string, string]>;

const RODZAJE = ['rygle', 'slupy', 'stopy'] as const satisfies readonly (keyof BezPretow)[];

function oZbrojeniu(bez: BezPretow): Luka[] {
  const czesci = RODZAJE.flatMap((r) => (bez[r].length > 0 ? [`${LICZBA_MNOGA[r][bez[r].length === 1 ? 0 : 1]} ${wymien(bez[r])}`] : []));

  return czesci.length > 0 ? [{ dlaAutora: `Zbrojenie. Bez dobranych prętów są: ${czesci.join(', ')}. Otwórz element i zmień pręty, a trafi do opisu jako następna pozycja.`, dlaCzytelnika: `Nośności nie sprawdzono w elementach: ${czesci.join(', ')}.` }] : [];
}

function oKlimacie(u: Uklad): Luka[] {
  if (u.klimat) return [autor('Potwierdź strefę śniegu i wiatru w obowiązującym załączniku krajowym. Program liczy z załączników z wydań PN-EN 1991-1-3:2005 i PN-EN 1991-1-4:2008.')];
  const reczne = u.przypadki.some((p) => jestKlimatyczne(p.dzialanie) && maObciazenie(u, p.id));

  return reczne ? [{ dlaAutora: 'Skąd jest śnieg i wiatr. Wartości wpisano ręcznie, więc pokaż strefę, współczynniki i pola na ścianach i dachu.', dlaCzytelnika: 'Obciążenia śniegiem i wiatrem podano wprost, bez obliczenia stref, współczynników i pól.' }] : [];
}

function oStalych(u: Uklad): Luka[] {
  const stale = new Set(u.przypadki.flatMap((p) => (TABELA_ODDZIALYWAN[p.dzialanie].grupa === 'stale' ? [p.id] : [])));
  const zWarstw = new Set(stropyRamy(u).flatMap((s) => s.obciazenia.map((o) => o.id)));
  const bezWarstw = u.obciazenia.filter((o) => stale.has(o.przypadek) && !zWarstw.has(o.id));

  if (bezWarstw.length === 0) return [];

  return [autor(bezWarstw.length === u.obciazenia.filter((o) => stale.has(o.przypadek)).length ? 'Skąd są obciążenia stałe w kN/m: warstwy, ich ciężar i rozstaw ram.' : `Skąd są te obciążenia stałe: ${wymien([...new Set(bezWarstw.flatMap((o) => (o.nazwa ? [o.nazwa] : [])))])}. Pozostałe mają warstwy w opisie.`)];
}

const jestPlaska = ({ wezly: [pierwszy, ...reszta] }: Uklad): boolean => pierwszy === undefined || reszta.every((w) => Math.abs(w.z - pierwszy.z) < 1e-6);

function oRamie({ u, bezPretow, zestawienia, powod, pozycje }: OpisRamy): Luka[] {
  return [
    autor('Opis obiektu: do czego służy, gdzie ma dylatacje i co trzyma ramy w kierunku prostopadłym do nich.'),
    ...(jestPlaska(u) ? [czytelnik('Stateczności w kierunku prostopadłym do ramy nie sprawdzono.')] : []),
    ...(wstepneRygle(u).length > 0 ? [] : [autor('Skąd wzięły się wymiary prętów, zanim policzono nośność.')]),
    ...oStalych(u),
    ...oKlimacie(u),
    ...(powod === null && !zestawienia ? [{ dlaAutora: 'Kombinacje i obwiednia. Rama jest policzona bez współczynników, dopóki nie wybierzesz „Obwiednia kombinacji”.', dlaCzytelnika: 'Siły są od wszystkich obciążeń naraz, bez współczynników i kombinacji.' }] : []),
    ...(powod === null ? [czytelnik(`Efektów drugiego rzędu w całej ramie i jej przechyłu nie policzono. ${maBeton(u) ? 'Rama jest liczona sprężyście i bez rys, a drugi rząd ma każdy słup osobno.' : 'Rama jest liczona sprężyście, w pierwszym rzędzie.'}`)] : []),
    ...oZbrojeniu(bezPretow),
    ...(pozycje.length > 0 ? [RYSUNKI_CALOSCI] : []),
  ];
}

const POLACZENIE_RYGLA = czytelnik('Nie sprawdzono połączenia ze słupem, czyli zakotwienia prętów górnych i strzemion w węźle. Ugięcie rygla liczy się od prostej między jego końcami, bez ruchu węzłów po zarysowaniu.');

const BEZ_BADAN = { dlaAutora: 'Skąd jest opór gruntu. Podaj wynik badań podłoża.', dlaCzytelnika: 'Opór gruntu podano wprost, bez obliczenia z badań podłoża.' } as const satisfies Luka;

const RYSUNEK_STALI = autor('Rysunek belki stalowej ze stężeniami, połączeniami i wykazem stali. Program go nie rysuje.');

function oElemencie(e: ElementUkladu, samodzielny: boolean): readonly Luka[] {
  switch (e.rodzaj) {
    case 'belka': return [POLACZENIE_RYGLA];
    case 'slup': return samodzielny ? [RYSUNEK_ELEMENTU] : [];
    case 'stopa': return [...(e.grunt.rodzaj === 'opor' ? [BEZ_BADAN] : []), ...(samodzielny ? [RYSUNEK_ELEMENTU] : [])];
    case 'belkaStalowa': return [RYSUNEK_STALI];
    default: return e satisfies never;
  }
}

function zPretamiWStopie({ u, samodzielny, pozycje }: OpisRamy, e: ElementUkladu): boolean {
  const wezly = e.rodzaj === 'stopa' ? [e.wezel] : e.prety.flatMap((id) => [pret(u, id).od, pret(u, id).do]);

  return !samodzielny && e.rodzaj !== 'belka' && pozycje.some((q) => q.element.rodzaj === 'stopa' && wezly.includes(q.element.wezel) && slupNaWezle(u, q.element.wezel) !== null);
}

const PRZYKLADOWE: Luka = { dlaAutora: 'Zbrojenie jest przykładowe. Nikt go jeszcze nie dobrał.', dlaCzytelnika: 'Zbrojenie jest przykładowe.' };

const BEZ_POZARU: Luka = { dlaAutora: 'Odporność ogniowa. Wybierz klasę, jeśli projekt jej wymaga.', dlaCzytelnika: 'Nośności w pożarze nie sprawdzono.' };

function oPozycji(o: OpisRamy, { element, przyklad, zle, sprawdzenia, rachunek }: PozycjaRamy): Luka[] {
  const bezPozaru = element.rodzaj === 'belka' && !sprawdzenia.some((s) => czyPozar(s.id));

  return [
    ...(przyklad ? [PRZYKLADOWE] : []), ...(zle ? [PRZEKROCZONY] : []), ...(bezPozaru ? [BEZ_POZARU] : []), ...pytaniaOPozar(sprawdzenia),
    ...lukiZakresu(rachunek, zPretamiWStopie(o, element)), ...oElemencie(element, o.samodzielny),
  ];
}

const O_SAMODZIELNYM: LukiPozycji = { tytul: 'Założenia', luki: ['Opis obiektu i miejsca tego elementu.', 'Skąd są siły. Pokaż rachunek albo opis konstrukcji, z której przychodzą.', 'Skąd wzięły się wymiary, zanim policzono nośność.'].map(autor) };

export function lukiRamy(o: OpisRamy, wybrane: ReadonlySet<string>): LukiPozycji[] {
  return [
    o.samodzielny ? O_SAMODZIELNYM : { tytul: tytulPozycji({ nr: NR_RAMY, nazwa: o.nazwa }), luki: oRamie(o) },
    ...o.pozycje.flatMap((p) => (wybrane.has(p.element.id) ? [{ tytul: tytulPozycji(p), luki: oPozycji(o, p) }] : [])),
  ];
}
