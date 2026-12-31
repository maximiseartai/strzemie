import { useCallback, type ReactNode } from 'react';
import notka from '../notka/notka.module.css';
import { sekcjaAgenta } from '../notka/agent.tsx';
import { Kawalki, type Sekcja } from '../notka/Strony.tsx';
import { dokument } from '../stan/dokument.ts';
import { doDopisania, sekcjePozaObliczeniami, type LukiPozycji } from './koniec.tsx';
import { OknoOpisu, type CzescOpisu, type Wybor } from './Okno.tsx';

export interface CzescDokumentu extends CzescOpisu {
  readonly sekcje: (wybor: Wybor) => readonly Sekcja[];
}

export interface DokumentOpisu {
  readonly nazwa: string;
  readonly norma: string;
  readonly liczy?: boolean;
  readonly zalozenia: ReactNode;
  readonly czesci: readonly CzescDokumentu[];
  readonly luki: (wybrane: ReadonlySet<string>) => readonly LukiPozycji[];
}

const ZALOZENIA: CzescOpisu = { id: 'zalozenia', nazwa: 'Założenia' };

export const BEZ_NORMY = 'Obliczenia statyczne, bez sprawdzenia nośności';

export function OpisDokumentu({ dokument: d, tylko, onZamknij }: { dokument: DokumentOpisu; tylko?: string | undefined; onZamknij: () => void }) {
  const zloz = useCallback((wybor: Wybor) => zlozSekcje(d, wybor), [d]);

  return <OknoOpisu projekt={d.nazwa} norma={d.norma} czesci={[ZALOZENIA, ...d.czesci]} naStart={tylko} liczy={d.liczy ?? false} zloz={zloz} doDopisania={(wybrane) => doDopisania(d.luki(wybrane))} onZamknij={onZamknij} />;
}

export function zlozSekcje({ nazwa, zalozenia, czesci, luki }: DokumentOpisu, wybor: Wybor): Sekcja[] {
  const { wybrane } = wybor;

  return [
    ...(wybrane.has(ZALOZENIA.id) ? [
      { klucz: 'tytul', tytul: null, tresc: <Kawalki><div className={notka.tytulowa}><h1>{nazwa}</h1></div></Kawalki> },
      { klucz: ZALOZENIA.id, tytul: '0. Założenia', tresc: zalozenia },
    ] : []),
    ...czesci.flatMap((c) => (wybrane.has(c.id) ? c.sekcje(wybor) : [])),
    ...sekcjaAgenta(dokument().tresc.agent),
    ...sekcjePozaObliczeniami(luki(wybrane)),
  ];
}
