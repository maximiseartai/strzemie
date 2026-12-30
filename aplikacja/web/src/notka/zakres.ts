/** Czego nie obejmują obliczenia. Stoi tylko w druku, przy założeniach, żeby „spełnione” nie znaczyło więcej, niż znaczy. */
import { przestrzenBelki, type Projekt, type Sprawdzenie } from '@strzemie/silnik';

interface Pozycja {
  nazwa: string;
  opis: string;
}

const ZAWSZE: readonly Pozycja[] = [
  { nazwa: 'Zmęczenie i drgania', opis: 'Ważne przy belkach podsuwnicowych, mostach i pod maszynami.' },
  { nazwa: 'Otwory, podcięcia i oparcie innych belek', opis: 'Takie miejsca wymagają osobnego modelu, na przykład kratownicowego.' },
  { nazwa: 'Podpory', opis: 'Sprawdzony jest tylko beton belki. Mur, słup i fundament pod nią trzeba policzyć osobno.' },
];
const UKOSNE: Pozycja = { nazwa: 'Zginanie ukośne', opis: 'Obciążenia działają tylko w płaszczyźnie pionowej belki.' };
const PODLUZNA: Pozycja = { nazwa: 'Siła podłużna', opis: 'Belka nie jest ściskana, rozciągana ani sprężona wzdłuż osi.' };

/** Lista zależy od belki: pożar, drugi kierunek i siła podłużna znikają z niej, gdy obliczenia je obejmują. */
export function pozaZakresem(projekt: Projekt, sprawdzenia: readonly Sprawdzenie[]): Pozycja[] {
  const przestrzen = przestrzenBelki(projekt);
  const przechyla = sprawdzenia.some((s) => s.id === 'smukloscBoczna' && s.status === 'przekroczone');
  return [
    ...ZAWSZE,
    ...(przestrzen?.bok || przestrzen?.trzymana ? [] : [UKOSNE]),
    ...(przestrzen?.N ? [] : [PODLUZNA]),
    ...(projekt.pozar ? [] : [{ nazwa: 'Pożar', opis: 'Tej belki nie sprawdzono w warunkach pożaru według PN-EN 1992-1-2.' }]),
    ...(przechyla ? [{ nazwa: 'Przechylenie na bok', opis: 'Belka jest smuklejsza, niż pozwala 5.9(3), więc trzeba to policzyć osobno.' }] : []),
  ];
}
