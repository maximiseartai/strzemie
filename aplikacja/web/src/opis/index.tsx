import { useCallback, useMemo } from 'react';
import notka from '../notka/notka.module.css';
import { SZER_TRESCI } from '../notka/skala.ts';
import { Kawalki, type Sekcja } from '../notka/Strony.tsx';
import { useTeczka } from '../stan/teczka.ts';
import { doDopisania } from './brakuje.ts';
import { tytulPozycji } from './kartka.ts';
import { sekcjaDoDopisania } from './koniec.tsx';
import { OknoOpisu, type Wybor } from './Okno.tsx';
import { sekcjePozycji } from './pozycja.tsx';
import { kartkaStropu } from './strop.tsx';
import { opisStropu, type OpisStropu } from './tresc.ts';
import { Zalozenia } from './Zalozenia.tsx';

const ZALOZENIA = 'zalozenia';

export default function Opis({ onZamknij }: { onZamknij: () => void }) {
  const teczka = useTeczka((s) => s.teczka)!;
  const o = opisStropu(teczka);
  const zloz = useCallback((wybor: Wybor) => zlozSekcje(o, wybor), [o]);
  const czesci = useMemo(() => [{ id: ZALOZENIA, nazwa: 'Założenia' }, ...o.pozycje.map((p) => ({ id: p.element.id, nazwa: tytulPozycji(p) }))], [o]);

  return <OknoOpisu projekt={teczka.nazwa} czesci={czesci} zloz={zloz} onZamknij={onZamknij} />;
}

function zlozSekcje(o: OpisStropu, { wybrane, pelne, zapisLiter }: Wybor): Sekcja[] {
  const zalozenia: Sekcja[] = [
    { klucz: 'tytul', tytul: null, tresc: <Kawalki><div className={notka.tytulowa}><h1>{o.t.nazwa}</h1></div></Kawalki> },
    { klucz: ZALOZENIA, tytul: '0. Założenia', tresc: <Zalozenia o={o} szerokosc={SZER_TRESCI} /> },
  ];

  return [
    ...(wybrane.has(ZALOZENIA) ? zalozenia : []),
    ...o.pozycje.filter((p) => wybrane.has(p.element.id)).flatMap((p) => sekcjePozycji({ p: kartkaStropu(o, p), pelne, zapisLiter, szerokosc: SZER_TRESCI })),
    sekcjaDoDopisania(doDopisania(o, wybrane)),
  ];
}
