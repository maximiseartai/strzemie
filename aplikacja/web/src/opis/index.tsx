import { useMemo } from 'react';
import { ileSztuk } from '@strzemie/strop';
import { SZER_TRESCI } from '../notka/skala.ts';
import { stopkaKartki } from '../obliczenia/norma.ts';
import { useTeczka } from '../stan/teczka.ts';
import { doDopisania } from './brakuje.ts';
import { OpisDokumentu, type CzescDokumentu, type DokumentOpisu } from './Dokument.tsx';
import { tytulPozycji } from './kartka.ts';
import { sekcjePozycji } from './pozycja.tsx';
import { kartkaStropu } from './strop.tsx';
import { opisStropu, type OpisStropu, type PozycjaOpisu } from './tresc.ts';
import { wymiaryElementu, Zalozenia } from './Zalozenia.tsx';
import { czescZestawienia, type PozycjaZestawienia } from './zestawienie.tsx';

const czescPozycji = (o: OpisStropu, p: PozycjaOpisu): CzescDokumentu => ({
  id: p.element.id, nazwa: tytulPozycji(p), sekcje: ({ pelne, zapisLiter }) => sekcjePozycji({ p: kartkaStropu(o, p), pelne, zapisLiter, szerokosc: SZER_TRESCI }),
});

const doZestawienia = ({ nr, nazwa, element, rachunek }: PozycjaOpisu): PozycjaZestawienia => ({ id: element.id, nr, nazwa, wymiary: wymiaryElementu(element), sztuk: ileSztuk(element), rachunek });

export const dokumentStropu = (o: OpisStropu): DokumentOpisu => ({
  nazwa: o.t.nazwa,
  norma: stopkaKartki(['zelbet']),
  zalozenia: <Zalozenia o={o} szerokosc={SZER_TRESCI} />,
  czesci: [...o.pozycje.map((p) => czescPozycji(o, p)), ...czescZestawienia(o.pozycje.map(doZestawienia))],
  brakuje: (wybrane) => doDopisania(o, wybrane),
});

export default function Opis({ onZamknij }: { onZamknij: () => void }) {
  const o = opisStropu(useTeczka((s) => s.teczka)!);
  const dokument = useMemo(() => dokumentStropu(o), [o]);

  return <OpisDokumentu dokument={dokument} onZamknij={onZamknij} />;
}
