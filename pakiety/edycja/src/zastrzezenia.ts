import { czegoNieSprawdza, ZAKRES_ELEMENTU, zakresSlupa, type WynikStopy } from '@strzemie/silnik';
import type { Powierzchnia } from '@strzemie/powierzchnie';
import { najdluzszyZakresStop, type Element } from '@strzemie/strop';
import { maBeton, type Uklad } from '@strzemie/uklady';

export const liczonaSprezyscie = (u: Uklad): string => (maBeton(u) ? 'Liczona sprężyście, bez rys w betonie.' : 'Liczona sprężyście.');

export const SILY_RYGLA_Z_RAMY = 'Siły są z ramy liczonej sprężyście. Jej ugięcia z rysami i smukłości rygla program jeszcze nie sprawdza.';

export const PRETY_PRZYKLADOWE = 'Pręty są przykładowe.';

export const SLUP_POZA_PROGRAMEM = 'Program sprawdza słupy z betonu, prostokątne i okrągłe. Czy ten wytrzyma, nie wie.';

export const BEZ_WYTRZYMALOSCI = 'Pręt ma samą sztywność, bez wytrzymałości. Daj mu profil stalowy albo przekrój z betonu, a program policzy, czy wytrzyma.';

export const PRET_POZA_PROGRAMEM = 'Czy taki pręt wytrzyma, program jeszcze nie sprawdza.';

export const ZASTRZEZENIE_BELKI = czegoNieSprawdza(ZAKRES_ELEMENTU.belka);

export const ZASTRZEZENIE_BELKI_STALOWEJ = czegoNieSprawdza(ZAKRES_ELEMENTU.belkaStalowa);

export const ZASTRZEZENIE_POWIERZCHNI = {
  tarcza: 'Liczona bez rys. Zakotwienia ściągów program nie sprawdza.', plyta: 'Liczona bez rys. Przebicia i ścinania program nie sprawdza.',
} as const satisfies Record<Powierzchnia['praca'], string>;

export const UZYTKOWALNOSC_POWIERZCHNI = {
  tarcza: 'Rys i ugięcia ściany program nie sprawdza. Rysy ogranicza siatka przy powierzchniach, 9.7.',
  plyta: 'Ugięcie w statyce jest sprężyste i bez rys. Prawdziwe, po latach, jest kilka razy większe, a tego program dla płyty dowolnego kształtu nie liczy. Rys też nie sprawdza.',
} as const satisfies Record<Powierzchnia['praca'], string>;

export const zastrzezenieSlupa = (zPozarem: boolean): string => czegoNieSprawdza(zakresSlupa(zPozarem));

export const zastrzezenieStopy = ({ nieObejmuje }: Pick<WynikStopy, 'nieObejmuje'>): string => czegoNieSprawdza(nieObejmuje);

export function zastrzezenieStop(elementy: readonly Element[]): string | null {
  const zakres = najdluzszyZakresStop(elementy);

  return zakres && czegoNieSprawdza(zakres);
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
