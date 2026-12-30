/** Czego nie obejmują obliczenia. Stoi tylko w druku, przy założeniach, żeby „spełnione” nie znaczyło więcej, niż znaczy. */
import type { Projekt, Sprawdzenie } from '@strzemie/silnik';

interface Pozycja {
  nazwa: string;
  opis: string;
}

const ZAWSZE: readonly Pozycja[] = [
  { nazwa: 'Zmęczenie i drgania', opis: 'Ważne przy belkach podsuwnicowych, mostach i pod maszynami.' },
  { nazwa: 'Otwory, podcięcia i oparcie innych belek', opis: 'Takie miejsca wymagają osobnego modelu, na przykład kratownicowego.' },
  { nazwa: 'Podpory', opis: 'Sprawdzony jest tylko beton belki. Mur, słup i fundament pod nią trzeba policzyć osobno.' },
  { nazwa: 'Zginanie ukośne', opis: 'Obciążenia działają tylko w płaszczyźnie pionowej belki.' },
  { nazwa: 'Siła podłużna', opis: 'Belka nie jest ściskana, rozciągana ani sprężona wzdłuż osi.' },
];

/** Lista zależy od belki: pożar i przechylanie na bok znikają z niej, gdy obliczenia je obejmują. */
export function pozaZakresem(projekt: Projekt, sprawdzenia: readonly Sprawdzenie[]): Pozycja[] {
  const przechyla = sprawdzenia.some((s) => s.id === 'smukloscBoczna' && s.status === 'przekroczone');
  return [
    ...ZAWSZE,
    ...(projekt.pozar ? [] : [{ nazwa: 'Pożar', opis: 'Tej belki nie sprawdzono w warunkach pożaru według PN-EN 1992-1-2.' }]),
    ...(przechyla ? [{ nazwa: 'Przechylenie na bok', opis: 'Belka jest smuklejsza, niż pozwala 5.9(3), więc trzeba to policzyć osobno.' }] : []),
  ];
}
