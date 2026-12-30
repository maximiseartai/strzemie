/** Droga od wyniku do pola, które trzeba zmienić: otwiera grupę, rozwija „Więcej” i ustawia fokus w polu. */
import { create } from 'zustand';
import { otworzElement, otworzGrupe, type IdGrupy, type Zaznaczenie } from '../stan/widok.ts';

export interface CelPola {
  grupa: IdGrupy;
  /** Element listy, który trzeba rozwinąć. */
  element: Zaznaczenie | null;
  /** Ścieżka pola w projekcie, na przykład `zbrojenie.otulina`, a w elemencie listy `podpora.kotwa`. null = wystarczy otworzyć grupę. */
  pole: string | null;
}

export const useCel = create<{ pole: string | null }>(() => ({ pole: null }));

/** Grupa rozwija się krócej. Pole, którego przy tej belce nie ma, nie może czekać na fokus do następnego otwarcia. */
const CZEKAJ_MS = 1000;
let zegar: ReturnType<typeof setTimeout> | undefined;

export function pokazPole({ grupa, element, pole }: CelPola): void {
  if (element) otworzElement(element);
  else otworzGrupe(grupa);
  clearTimeout(zegar);
  useCel.setState({ pole });
  zegar = setTimeout(() => useCel.setState({ pole: null }), CZEKAJ_MS);
}
