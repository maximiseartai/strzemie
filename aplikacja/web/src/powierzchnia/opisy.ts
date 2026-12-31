/** Części ściany i płyty do porównania dwóch wersji zapisanych w różnych oknach. */
import type { Powierzchnia } from '@strzemie/powierzchnie';
import type { Cecha } from '../api/Konflikt.tsx';
import { odmiana } from '../dane/opisy.ts';
import { liczba, zJednostka } from '../format.ts';

export const CZESCI_POWIERZCHNI: readonly Cecha<Powierzchnia>[] = [
  { nazwa: 'Nazwa', wartosc: (p) => p.nazwa, opis: (p) => p.nazwa },
  { nazwa: 'Kształt', wartosc: (p) => [p.praca, p.obrys, p.otwory], opis: (p) => `${p.obrys.length} ${odmiana(p.obrys.length, 'naroże', 'naroża', 'naroży')}, ${p.otwory.length} ${odmiana(p.otwory.length, 'otwór', 'otwory', 'otworów')}` },
  { nazwa: 'Grubość', wartosc: (p) => p.grubosc, opis: (p) => zJednostka(p.grubosc, 'wymiar') },
  { nazwa: 'Materiały', wartosc: (p) => [p.materialy, p.zbrojenie, p.srodowisko], opis: (p) => `${p.materialy.beton}, ${p.materialy.stal}, ⌀${liczba(p.zbrojenie.srednica, 'wymiar')}` },
  { nazwa: 'Podpory', wartosc: (p) => p.podpory, opis: (p) => String(p.podpory.length) },
  { nazwa: 'Obciążenia', wartosc: (p) => [p.obciazenia, p.przypadki, p.parametry], opis: (p) => String(p.obciazenia.length) },
  { nazwa: 'Kratownica', wartosc: (p) => (p.praca === 'tarcza' ? p.kratownica : undefined), opis: (p) => (p.praca === 'tarcza' && p.kratownica ? `${p.kratownica.prety.length} ${odmiana(p.kratownica.prety.length, 'pręt', 'pręty', 'prętów')}` : 'podpowiedź') },
];
