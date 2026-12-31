import { useMemo } from 'react';
import { SZER_TRESCI } from '../notka/skala.ts';
import { stopkaKartki } from '../obliczenia/norma.ts';
import { useTeczka } from '../stan/teczka.ts';
import { doDopisania } from './brakuje.ts';
import { OpisDokumentu, type DokumentOpisu } from './Dokument.tsx';
import { tytulPozycji } from './kartka.ts';
import { sekcjePozycji } from './pozycja.tsx';
import { kartkaStropu } from './strop.tsx';
import { opisStropu, type OpisStropu } from './tresc.ts';
import { Zalozenia } from './Zalozenia.tsx';

const dokumentStropu = (o: OpisStropu): DokumentOpisu => ({
  nazwa: o.t.nazwa,
  norma: stopkaKartki(['zelbet']),
  zalozenia: <Zalozenia o={o} szerokosc={SZER_TRESCI} />,
  czesci: o.pozycje.map((p) => ({ id: p.element.id, nazwa: tytulPozycji(p), sekcje: ({ pelne, zapisLiter }) => sekcjePozycji({ p: kartkaStropu(o, p), pelne, zapisLiter, szerokosc: SZER_TRESCI }) })),
  brakuje: (wybrane) => doDopisania(o, wybrane),
});

export default function Opis({ onZamknij }: { onZamknij: () => void }) {
  const o = opisStropu(useTeczka((s) => s.teczka)!);
  const dokument = useMemo(() => dokumentStropu(o), [o]);

  return <OpisDokumentu dokument={dokument} onZamknij={onZamknij} />;
}
