import { elementStaliPreta, skrotPretaStalowego } from '@strzemie/edycja/belka-stalowa';
import { pokazStal, useUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { powrotTutaj } from '../uklad/powrot.ts';

function coDecyduje(id: string): string | null {
  const { uklad } = useUklad.getState();
  const element = uklad && elementStaliPreta(uklad, id);
  const [pierwsze, ...reszta] = (element && skrotPretaStalowego(uklad, element.id)?.sprawdzenia.filter((s) => s.grupa !== 'konstrukcja')) ?? [];

  return pierwsze ? reszta.reduce((a, b) => (b.wytezenie > a.wytezenie ? b : a), pierwsze).id : null;
}

export function otworzStalRamy(id: string): void {
  pokazStal(id, powrotTutaj());
  useWidok.setState({ strona: 'belka', widok: 'obliczenia', sprawdzenie: coDecyduje(id), panel: null, otwarte: null, zaznaczenie: null, x: null, xPrzypiety: null });
}
