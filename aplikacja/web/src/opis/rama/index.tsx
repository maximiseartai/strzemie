import { useCallback, useMemo } from 'react';
import type { Uklad } from '@strzemie/uklady';
import notka from '../../notka/notka.module.css';
import { SZER_TRESCI } from '../../notka/skala.ts';
import { Kawalki, type Sekcja } from '../../notka/Strony.tsx';
import { useUklad } from '../../stan/uklad.ts';
import { tytulPozycji } from '../kartka.ts';
import { sekcjaDoDopisania } from '../koniec.tsx';
import { OknoOpisu, type Wybor } from '../Okno.tsx';
import { sekcjePozycji } from '../pozycja.tsx';
import { doDopisaniaRamy } from './brakuje.ts';
import { kartkaRamy } from './pozycje.tsx';
import { sekcjeRamy } from './Rama.tsx';
import { NR_RAMY, opisRamy, type OpisRamy } from './tresc.ts';
import { ZalozeniaRamy } from './Zalozenia.tsx';

const ZALOZENIA = 'zalozenia';

const RAMA = 'rama';

const BEZ_NORMY = 'Obliczenia statyczne, bez sprawdzenia nośności';

export default function OpisUkladu({ onZamknij }: { onZamknij: () => void }) {
  const u = useUklad((s) => s.uklad);

  return u ? <Opis u={u} onZamknij={onZamknij} /> : null;
}

function Opis({ u, onZamknij }: { u: Uklad; onZamknij: () => void }) {
  const o = opisRamy(u);
  const zloz = useCallback((wybor: Wybor) => zlozSekcje(o, wybor), [o]);

  const czesci = useMemo(() => [
    { id: ZALOZENIA, nazwa: 'Założenia' }, { id: RAMA, nazwa: tytulPozycji({ nr: NR_RAMY, nazwa: o.nazwa }) }, ...o.pozycje.map((p) => ({ id: p.element.id, nazwa: tytulPozycji(p) })),
  ], [o]);

  return <OknoOpisu norma={o.pozycje.length > 0 ? undefined : BEZ_NORMY} projekt={u.nazwa} czesci={czesci} zloz={zloz} onZamknij={onZamknij} />;
}

function zlozSekcje(o: OpisRamy, { wybrane, pelne, zapisLiter }: Wybor): Sekcja[] {
  const zalozenia: Sekcja[] = [
    { klucz: 'tytul', tytul: null, tresc: <Kawalki><div className={notka.tytulowa}><h1>{o.u.nazwa}</h1></div></Kawalki> },
    { klucz: ZALOZENIA, tytul: '0. Założenia', tresc: <ZalozeniaRamy o={o} szerokosc={SZER_TRESCI} /> },
  ];

  return [
    ...(wybrane.has(ZALOZENIA) ? zalozenia : []),
    ...(wybrane.has(RAMA) ? sekcjeRamy(o, pelne, SZER_TRESCI) : []),
    ...o.pozycje.filter((p) => wybrane.has(p.element.id)).flatMap((p) => sekcjePozycji({ p: kartkaRamy(o, p, pelne), pelne, zapisLiter, szerokosc: SZER_TRESCI })),
    sekcjaDoDopisania(doDopisaniaRamy(o, wybrane)),
  ];
}
