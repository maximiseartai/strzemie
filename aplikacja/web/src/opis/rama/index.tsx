import { useMemo } from 'react';
import { MATERIAL_ELEMENTU, type Uklad } from '@strzemie/uklady';
import { SZER_TRESCI } from '../../notka/skala.ts';
import { stopkaKartki } from '../../obliczenia/norma.ts';
import { elementStaliPreta, zeStala } from '@strzemie/edycja/belka-stalowa';
import { zSlupem } from '@strzemie/edycja/slup';
import { useStalWTle } from '../../uklad/stal-w-tle.ts';
import { pretStalowyNaEkranie, slupNaEkranie, stopaNaEkranie, useUklad } from '../../stan/uklad.ts';
import { BEZ_NORMY, OpisDokumentu, type CzescDokumentu, type DokumentOpisu } from '../Dokument.tsx';
import { tytulPozycji } from '../kartka.ts';
import { sekcjePozycji } from '../pozycja.tsx';
import { czescZestawienia } from '../zestawienie.tsx';
import { lukiRamy } from './brakuje.ts';
import { kartkaRamy } from './pozycje.tsx';
import { sekcjeRamy } from './Rama.tsx';
import { NR_RAMY, opisRamy, type OpisRamy } from './tresc.ts';
import { ZalozeniaRamy } from './Zalozenia.tsx';

const RAMA = 'rama';

export function dokumentRamy(o: OpisRamy, liczyStal = false): DokumentOpisu {
  const calosc: CzescDokumentu = { id: RAMA, nazwa: tytulPozycji({ nr: NR_RAMY, nazwa: o.nazwa }), sekcje: (wybor) => sekcjeRamy(o, { ...wybor, liczyStal }, SZER_TRESCI) };

  const [pierwszy, ...reszta] = o.pozycje.map((p) => MATERIAL_ELEMENTU[p.element.rodzaj]);

  return {
    nazwa: o.u.nazwa,
    liczy: liczyStal,
    norma: pierwszy ? stopkaKartki([pierwszy, ...reszta]) : BEZ_NORMY,
    zalozenia: <ZalozeniaRamy o={o} szerokosc={SZER_TRESCI} />,
    czesci: [
      ...(o.samodzielny ? [] : [calosc]),
      ...o.pozycje.map((p) => ({ id: p.element.id, nazwa: tytulPozycji(p), sekcje: ({ pelne, zapisLiter }) => sekcjePozycji({ p: kartkaRamy(o, p, pelne), pelne, zapisLiter, szerokosc: SZER_TRESCI }, !o.samodzielny) } satisfies CzescDokumentu)),
      ...czescZestawienia(o.pozycje.map((p) => ({ ...p, id: p.element.id, sztuk: 1 }))),
    ],
    luki: (wybrane) => lukiRamy(o, wybrane),
  };
}

function Dokument({ u, tylko, onZamknij }: { u: Uklad; tylko: string | undefined; onZamknij: () => void }) {
  const o = opisRamy(u);
  const liczyStal = useStalWTle(u, tylko === undefined) !== null;
  const dokument = useMemo(() => dokumentRamy(o, liczyStal), [o, liczyStal]);

  return <OpisDokumentu dokument={dokument} tylko={o.samodzielny ? undefined : tylko} onZamknij={onZamknij} />;
}

export default function OpisUkladu({ onZamknij }: { onZamknij: () => void }) {
  const u = useUklad((s) => s.uklad);
  const slup = useUklad(slupNaEkranie);
  const stopa = useUklad(stopaNaEkranie);
  const stal = useUklad(pretStalowyNaEkranie);

  if (!u) return null;
  const element = stal === null ? null : elementStaliPreta(u, stal);
  const otwarty = element ? zeStala(u, element) : slup === null ? null : zSlupem(u, slup);

  return <Dokument u={otwarty?.u ?? u} tylko={otwarty?.e.id ?? stopa ?? undefined} onZamknij={onZamknij} />;
}
