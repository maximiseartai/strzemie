import { useUklad, zamknijElement, type Powrot } from '../stan/uklad.ts';
import { useWidok, type SkadPrzyszedl } from '../stan/widok.ts';

type MiejsceZeStanem = SkadPrzyszedl & Partial<Pick<ReturnType<typeof useWidok.getState>, 'stan'>>;

const BEZ_ZAZNACZEN = { panel: null, otwarte: null, zaznaczenie: null, x: null, xPrzypiety: null } as const;

const naDokumencie = (): boolean => useWidok.getState().strona === 'belka';

export const powrotDo = ({ strona, ...miejsce }: MiejsceZeStanem): Powrot => () => useWidok.setState({ ...BEZ_ZAZNACZEN, ...miejsce, ...(naDokumencie() && { strona }) });

const patrzyNaElement = (): boolean => naDokumencie() && useUklad.getState().powrot !== null;

function zamknijUkryty(): void {
  if (!naDokumencie()) zamknijElement();
}

export function powrotTutaj(): Powrot | undefined {
  if (patrzyNaElement()) return undefined;
  zamknijUkryty();
  const { strona, widok } = useWidok.getState();

  return powrotDo({ strona, widok });
}

export const powrotZeStopy = (): Powrot | undefined => (patrzyNaElement() && useUklad.getState().slup !== null ? powrotDo({ strona: 'belka', widok: 'obliczenia' }) : powrotTutaj());
