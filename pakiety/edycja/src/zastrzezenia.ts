import { czegoNieSprawdza, ZAKRES_ELEMENTU, zakresSlupa, type WynikStopy } from '@strzemie/silnik';
import type { Powierzchnia } from '@strzemie/powierzchnie';
import { gruntyStop, type Element } from '@strzemie/strop';
import { maBeton, type Uklad } from '@strzemie/uklady';

export const liczonaSprezyscie = (u: Uklad): string => (maBeton(u) ? 'Liczona sprężyście, bez rys w betonie.' : 'Liczona sprężyście.');

export const SILY_RYGLA_Z_RAMY = 'Siły są z ramy liczonej sprężyście, bez rys w betonie. Ugięcie rygla jest już z rysami i pełzaniem.';

export const PRETY_PRZYKLADOWE = 'Pręty są przykładowe.';

export const SLUP_POZA_PROGRAMEM = 'Program sprawdza słupy z betonu, prostokątne i okrągłe. Czy ten wytrzyma, nie wie.';

export const BEZ_WYTRZYMALOSCI = 'Pręt ma samą sztywność, bez wytrzymałości. Daj mu profil stalowy albo przekrój z betonu, a program policzy, czy wytrzyma.';

export const PRET_POZA_PROGRAMEM = 'Czy taki pręt wytrzyma, program jeszcze nie sprawdza.';

export const ZASTRZEZENIE_BELKI = czegoNieSprawdza(ZAKRES_ELEMENTU.belka);

export const ZASTRZEZENIE_BELKI_STALOWEJ = czegoNieSprawdza(ZAKRES_ELEMENTU.belkaStalowa);

export const ZASTRZEZENIE_POWIERZCHNI = {
  tarcza: 'Liczona bez rys. Zakotwienia ściągów program nie sprawdza.', plyta: 'Liczona bez rys.',
} as const satisfies Record<Powierzchnia['praca'], string>;

export const UZYTKOWALNOSC_POWIERZCHNI = {
  tarcza: 'Rys i ugięcia ściany program nie sprawdza. Rysy ogranicza siatka przy powierzchniach, 9.7.',
  plyta: 'Ugięcie w statyce jest sprężyste i bez rys. Prawdziwe, po latach, jest kilka razy większe, a tego program dla płyty dowolnego kształtu nie liczy.',
} as const satisfies Record<Powierzchnia['praca'], string>;

export const zastrzezenieSlupa = (zPozarem: boolean): string => czegoNieSprawdza(zakresSlupa(zPozarem));

export const zastrzezenieStopy = ({ nieObejmuje, uwagi }: Pick<WynikStopy, 'nieObejmuje' | 'uwagi'>): string =>
  [...uwagi.filter(({ pole }) => pole === 'grunt.M0').map(({ tresc }) => tresc), czegoNieSprawdza(nieObejmuje.filter(({ id }) => id !== 'osiadanie'))].filter((zdanie) => zdanie !== '').join(' ');

const OSIADANIE_STOP_Z_TABLIC = 'Nie podano warstw gruntu, więc osiadanie stóp jest dla najbardziej ściśliwego gruntu z tablic, który pasuje do podanych danych.';

export function zastrzezenieStop(elementy: readonly Element[]): string | null {
  const grunty = gruntyStop(elementy);

  if (grunty.length === 0) return null;

  return [...(grunty.some(({ rodzaj }) => rodzaj !== 'profil') ? [OSIADANIE_STOP_Z_TABLIC] : []), czegoNieSprawdza(ZAKRES_ELEMENTU.stopa)].join(' ');
}

export function zastrzezenieElementu(e: Element, zPozarem: boolean): string {
  switch (e.rodzaj) {
    case 'plyta': return czegoNieSprawdza(ZAKRES_ELEMENTU.plyta);
    case 'belka': return ZASTRZEZENIE_BELKI;
    case 'slup': return zastrzezenieSlupa(zPozarem);
    case 'stopa': return zastrzezenieStop([e]) ?? czegoNieSprawdza(ZAKRES_ELEMENTU.stopa);
    default: return e satisfies never;
  }
}
