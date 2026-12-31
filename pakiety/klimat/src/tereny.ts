import type { TerenSniegu, TerenWiatru } from '@strzemie/uklady';

export const OPIS_TERENU_SNIEGU: Readonly<Record<TerenSniegu, { nazwa: string; opis: string }>> = {
  wystawiony: { nazwa: 'Wystawiony na wiatr', opis: 'Teren płaski i otwarty, wiatr zwiewa śnieg z dachu.' },
  normalny: { nazwa: 'Zwykły', opis: 'Teren zwykły, wiatr nie przenosi wyraźnie śniegu.' },
  osloniety: { nazwa: 'Osłonięty', opis: 'Budynek dużo niższy od otoczenia albo osłonięty drzewami, więc śnieg na nim zostaje.' },
};

export const OPIS_TERENU_WIATRU: Readonly<Record<TerenWiatru, string>> = {
  0: 'Morze i brzeg otwarty na morze.',
  I: 'Jezioro albo płaski teren bez przeszkód.',
  II: 'Niska roślinność, pojedyncze drzewa i budynki.',
  III: 'Wieś, przedmieście albo las.',
  IV: 'Miasto: co najmniej 15% terenu pod budynkami o średniej wysokości ponad 15 m.',
};
