import { useEffect, useMemo } from 'react';
import type { Powierzchnia } from '@strzemie/powierzchnie';
import { Kawalki } from '../../notka/Strony.tsx';
import { SZER_TRESCI } from '../../notka/skala.ts';
import { ustaw } from '../../powierzchnia/stan.ts';
import { useWynik } from '../../powierzchnia/wynik.ts';
import { stopkaKartki } from '../../obliczenia/norma.ts';
import { usePowierzchnia } from '../../stan/powierzchnia.ts';
import { OpisDokumentu, type DokumentOpisu } from '../Dokument.tsx';
import { tytulPozycji } from '../kartka.ts';
import { RYSUNEK_ELEMENTU } from '../brakuje.ts';
import type { DoDopisania } from '../koniec.tsx';
import { sekcjeKartki, type NaglowekKartki } from '../pozycja.tsx';
import { MaterialyPowierzchni } from './dane.tsx';
import { rozdzialyPowierzchni } from './rozdzialy.tsx';
import { opisPowierzchni, type OpisPowierzchni } from './tresc.ts';

const NIE_SPRAWDZA = {
  tarcza: ['Zakotwienie ściągów za węzłami, 8.4.', 'Rysy i ugięcie ściany.', 'Rysunek zbrojenia ściany i wykaz stali.'],
  plyta: ['Przebicie nad słupami i ścinanie, 6.4 i 6.2.', 'Rysy oraz ugięcie z rysami i pełzaniem, 7.3 i 7.4.', 'Pręty w narożach i przy swobodnych krawędziach, 9.3.1.3 i 9.3.1.4.', RYSUNEK_ELEMENTU],
} as const satisfies Record<Powierzchnia['praca'], readonly string[]>;

const ZALOZENIA: DoDopisania = { tytul: 'Założenia', punkty: ['Opis obiektu i miejsca tego elementu.', 'Skąd są obciążenia. Pokaż warstwy, ich ciężary i to, co przychodzi z wyższych pięter.', 'Skąd wzięła się grubość, zanim policzono nośność.'] };

export function dokumentPowierzchni(o: OpisPowierzchni): DokumentOpisu {
  const naglowek: NaglowekKartki = { id: 'powierzchnia', nr: 1, nazwa: o.nazwa, zdanie: o.zdanie, zle: o.zle, dopisek: '', uwagi: o.uwagi };

  return {
    nazwa: o.p.nazwa,
    norma: stopkaKartki(['zelbet']),
    liczy: o.s.stan === 'bezWyniku' ? o.s.liczy : o.s.stan === 'sciana' && o.s.kratownica === 'szuka',
    zalozenia: <Kawalki><MaterialyPowierzchni p={o.p} /></Kawalki>,
    czesci: [{ id: naglowek.id, nazwa: tytulPozycji(naglowek), sekcje: ({ pelne }) => sekcjeKartki(naglowek, rozdzialyPowierzchni(o, pelne, SZER_TRESCI), false) }],
    brakuje: (wybrane) => [ZALOZENIA, ...(wybrane.has(naglowek.id) ? [{ tytul: tytulPozycji(naglowek), punkty: [...NIE_SPRAWDZA[o.p.praca]] }] : [])],
  };
}

function Dokument({ p, onZamknij }: { p: Powierzchnia; onZamknij: () => void }) {
  const { wynik, podpowiedz } = useWynik();
  const dokument = useMemo(() => dokumentPowierzchni(opisPowierzchni(p, wynik)), [p, wynik, podpowiedz]);

  useEffect(() => {
    ustaw({ wOpisie: true });

    return () => ustaw({ wOpisie: false });
  }, []);

  return <OpisDokumentu dokument={dokument} onZamknij={onZamknij} />;
}

export default function OpisSciany({ onZamknij }: { onZamknij: () => void }) {
  const p = usePowierzchnia((s) => s.powierzchnia);

  return p ? <Dokument p={p} onZamknij={onZamknij} /> : null;
}
