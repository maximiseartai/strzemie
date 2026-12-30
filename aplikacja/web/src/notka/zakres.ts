/** Czego nie obejmują obliczenia. Stoi tylko w druku, przy założeniach, żeby „spełnione” nie znaczyło więcej, niż znaczy. */
export const POZA_ZAKRESEM: readonly { nazwa: string; opis: string }[] = [
  { nazwa: 'Pełzanie nieliniowe', opis: 'Pojawia się, gdy beton jest długo ściskany powyżej 45% swojej wytrzymałości. Ugięcie może być wtedy większe.' },
  { nazwa: 'Zmęczenie', opis: 'Ważne przy belkach podsuwnicowych, mostach i pod maszynami.' },
  { nazwa: 'Pożar', opis: 'Wymaga osobnych obliczeń według PN-EN 1992-1-2.' },
  { nazwa: 'Stateczność boczna', opis: 'Wysoka i wąska belka bez stężenia może się wychylić w bok.' },
  { nazwa: 'Węzły i strefy zakłócone poza podporą', opis: 'Otwory, podcięcia i miejsca oparcia innych belek wymagają osobnego modelu.' },
  { nazwa: 'Zginanie ukośne', opis: 'Obciążenia działają tylko w płaszczyźnie pionowej belki.' },
  { nazwa: 'Siła podłużna', opis: 'Belka nie jest ściskana, rozciągana ani sprężona wzdłuż osi.' },
];
