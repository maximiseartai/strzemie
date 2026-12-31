import { useMemo } from 'react';
import { MATERIAL_ELEMENTU, type Uklad } from '@strzemie/uklady';
import { SZER_TRESCI } from '../../notka/skala.ts';
import { stopkaKartki } from '../../obliczenia/norma.ts';
import { zSlupem } from '@strzemie/edycja/slup';
import { slupNaEkranie, stopaNaEkranie, useUklad } from '../../stan/uklad.ts';
import { BEZ_NORMY, OpisDokumentu, type CzescDokumentu, type DokumentOpisu } from '../Dokument.tsx';
import { tytulPozycji } from '../kartka.ts';
import { sekcjePozycji } from '../pozycja.tsx';
import { czescZestawienia } from '../zestawienie.tsx';
import { doDopisaniaRamy } from './brakuje.ts';
import { kartkaRamy } from './pozycje.tsx';
import { sekcjeRamy } from './Rama.tsx';
import { NR_RAMY, opisRamy, type OpisRamy } from './tresc.ts';
import { ZalozeniaRamy } from './Zalozenia.tsx';

const RAMA = 'rama';

export function dokumentRamy(o: OpisRamy): DokumentOpisu {
  const calosc: CzescDokumentu = { id: RAMA, nazwa: tytulPozycji({ nr: NR_RAMY, nazwa: o.nazwa }), sekcje: (wybor) => sekcjeRamy(o, wybor, SZER_TRESCI) };

  const [pierwszy, ...reszta] = o.pozycje.map((p) => MATERIAL_ELEMENTU[p.element.rodzaj]);

  return {
    nazwa: o.u.nazwa,
    norma: pierwszy ? stopkaKartki([pierwszy, ...reszta]) : BEZ_NORMY,
    zalozenia: <ZalozeniaRamy o={o} szerokosc={SZER_TRESCI} />,
    czesci: [
      ...(o.samodzielny ? [] : [calosc]),
      ...o.pozycje.map((p) => ({ id: p.element.id, nazwa: tytulPozycji(p), sekcje: ({ pelne, zapisLiter }) => sekcjePozycji({ p: kartkaRamy(o, p, pelne), pelne, zapisLiter, szerokosc: SZER_TRESCI }, !o.samodzielny) } satisfies CzescDokumentu)),
      ...czescZestawienia(o.pozycje.map((p) => ({ ...p, id: p.element.id, sztuk: 1 }))),
    ],
    brakuje: (wybrane) => doDopisaniaRamy(o, wybrane),
  };
}

function Dokument({ u, tylko, onZamknij }: { u: Uklad; tylko: string | undefined; onZamknij: () => void }) {
  const o = opisRamy(u);
  const dokument = useMemo(() => dokumentRamy(o), [o]);

  return <OpisDokumentu dokument={dokument} tylko={o.samodzielny ? undefined : tylko} onZamknij={onZamknij} />;
}

export default function OpisUkladu({ onZamknij }: { onZamknij: () => void }) {
  const u = useUklad((s) => s.uklad);
  const slup = useUklad(slupNaEkranie);
  const stopa = useUklad(stopaNaEkranie);

  if (!u) return null;
  const otwarty = slup === null ? null : zSlupem(u, slup);

  return <Dokument u={otwarty?.u ?? u} tylko={otwarty?.e.id ?? stopa ?? undefined} onZamknij={onZamknij} />;
}
