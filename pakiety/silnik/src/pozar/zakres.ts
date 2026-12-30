/** Co program przyjął i czego w pożarze nie sprawdza. Notka drukuje te zdania, więc każde stoi tylko tutaj. */
import { nazwaBetonu } from '../materialy.ts';
import type { Model } from '../model.ts';
import { pl } from '../sgn/wspolne.ts';
import type { Uwaga } from '../wyniki.ts';
import type { UstawieniaPozaru } from './ustawienia.ts';

/**
 * Wybory, które norma zostawia krajowi. Załącznik krajowy w PN-EN 1992-1-2:2008 zaleca klasę WA i wartości z Eurokodu w 4.5.1(2),
 * a o przewodności w 3.3.3(1) nic nie postanawia. Osobnego NA:2010 nie widzieliśmy, więc gdy ktoś go otworzy, niech porówna tę listę.
 * Miejsca w kodzie podaje `gdzie`.
 */
export const ZALOZENIA_NA = [
  {
    gdzie: 'materialy.ts, przewodnosc', punkt: '3.3.3(1)',
    tresc: 'Przewodność cieplną betonu przyjęto według dolnej krzywej normy. Załącznik krajowy z 2008 r. nie wybiera żadnej. Krzywa z normy z 2023 r. zmienia temperaturę prętów najwyżej o 3°C.',
  },
  {
    gdzie: 'obciazenie.ts, obwiedniaPozaru', punkt: 'PN-EN 1991-1-2, 4.3.1(2)',
    tresc: 'Największe obciążenie zmienne liczone jest w pożarze z ψ1. Tak podaje polski załącznik według źródła wtórnego. Sama norma zaleca mniejsze ψ2, więc ψ1 jest ostrożniejsze.',
  },
  {
    gdzie: 'tablice.ts, SRODNIK_WA', punkt: '5.6.1(1)',
    tresc: 'Najmniejszą grubość środnika w tablicach wzięto z klasy WA, najostrzejszej. Tak zaleca załącznik krajowy z 2008 r.',
  },
  {
    gdzie: 'zakres.ts, odpryskiwanie', punkt: '4.5.1(2)',
    tresc: 'Granicę wilgotności, od której beton może odpryskiwać, przyjęto jak w zaleceniu normy, które potwierdza załącznik krajowy z 2008 r.: 3% masy.',
  },
] as const;

export interface Odpryskiwanie {
  /** Czy sprawdzić belkę po utracie otuliny jednego pręta, 4.5.1(5). */
  bezPreta: boolean;
  /** Czy beton potrzebuje włókien, siatki albo osłony. */
  wlokna: boolean;
}

/** Suchy beton nie odpryskuje, a w szerokiej belce z wieloma prętami utrata jednego niewiele zmienia, 4.5.1. */
export function odpryskiwanie({ projekt, beton, geometria }: Model, pretowRozciaganych: number): Odpryskiwanie {
  const suchy = projekt.srodowisko.ekspozycja === 'X0' || projekt.srodowisko.ekspozycja === 'XC1';
  return { bezPreta: !suchy && !(geometria.bw > 400 && pretowRozciaganych > 8), wlokna: beton.fck >= 70 };
}

const ogolna = (tresc: string): Uwaga => ({ poziom: 'informacja', pole: 'pozar', tresc });

export function uwagiZakresu(model: Model, { strony, oslona }: UstawieniaPozaru, { redystrybucja, a }: { redystrybucja: boolean; a: number | null }): Uwaga[] {
  const { geometria: { srodniki, otwor }, beton, stal } = model;
  const uwagi: Uwaga[] = [
    ogolna('Czas dotyczy nośności w pożarze standardowym ISO 834, a nie wyniku próby w piecu. W siedmiu porównanych próbach obliczenie dwa razy wyszło dłuższe, najwyżej o jedną trzecią.'),
    ogolna('Program nie liczy ugięcia w pożarze, sił od wydłużenia belki między sztywnymi ścianami ani pożarów innych niż standardowy.'),
    ogolna('Metody ścinania i skręcania w pożarze (załącznik D) norma sama uważa za nie w pełni sprawdzone.'),
    ...ZALOZENIA_NA.map((z) => ogolna(`${z.tresc} (${z.punkt})`)),
  ];
  if (strony === 'trzy') uwagi.push(ogolna('Górę belki przyjęto jako osłoniętą stropem o tej samej odporności ogniowej.'));
  if (oslona > 0) {
    uwagi.push({ poziom: 'ostrzezenie', pole: 'pozar.oslona', tresc: `Osłona liczy się jak ${pl(oslona)} mm betonu tylko wtedy, gdy nie odpadnie. Tynk bez siatki odpadał w próbach po 8 do 33 minut.` });
  }
  if (srodniki[0]!.b < 80) uwagi.push({ poziom: 'ostrzezenie', pole: 'przekroj', tresc: `${otwor ? 'Ścianka jest cieńsza' : 'Środnik jest cieńszy'} niż 80 mm. Żadna metoda normy nie obejmuje tak cienkich belek w pożarze.` });
  if (redystrybucja && stal.epsUk < 0.05) {
    uwagi.push({
      poziom: 'ostrzezenie', pole: 'materialy.stalPodluzna',
      tresc: `W pożarze moment przechodzi z przęsła na podpory, a pręty muszą się przy tym mocno wydłużyć. Stal ${stal.gatunek} ma małą ciągliwość, więc policzony czas może być za długi.`,
    });
  }
  if (a !== null && a >= 70) {
    uwagi.push({ poziom: 'ostrzezenie', pole: 'zbrojenie.otulina', tresc: `Osie prętów leżą ${pl(a)} mm od powierzchni. Od 70 mm otulina może odpaść w pożarze, więc norma wymaga przy powierzchni siatki fi 4 co 100 mm (4.5.2).` });
  }
  if (beton.fck >= 70) {
    uwagi.push({ poziom: 'ostrzezenie', pole: 'materialy.beton', tresc: `Beton ${nazwaBetonu(beton)} jest tak szczelny, że w pożarze może gwałtownie odpryskiwać. Dodaj do mieszanki co najmniej 2 kg/m³ włókien polipropylenowych.` });
  }
  return uwagi;
}
