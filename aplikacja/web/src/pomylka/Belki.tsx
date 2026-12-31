import { useCallback, useMemo, useState } from 'react';
import type { Model, Projekt } from '@strzemie/silnik';
import { useZasloniete } from '../powloka/uklad.ts';
import { Bryla } from '../scena/Bryla.tsx';
import type { Zaslonieta } from '../scena/kadr.ts';
import type { ZmianaNaOczach } from '../scena/ZbrojenieWZmianie.tsx';
import { analizaProjektu } from '../stan/analiza.ts';
import { mniejRuchu } from '../stan/zniszczenie.ts';
import type { MozliwaPomylka } from './licz.ts';
import css from './pomylka.module.css';

type Etap = 'pod' | 'zjezdza' | 'zmienia' | 'stoi';

const CZAS_ZJAZDU_S = 0.6;

const CZAS_NA_SPOJRZENIE_S = 0.2;

interface Props {
  projekt: Projekt;
  czynna: MozliwaPomylka | null;
}

export default function Belki({ projekt, czynna }: Props) {
  const { zaslonieteLewo: lewo, zaslonietePrawo: prawo, zaslonietyDol: dol, krawedzWReku: wReku } = useZasloniete();
  const zaslonieta = useMemo<Zaslonieta>(() => ({ lewo, prawo, dol, wReku }), [lewo, prawo, dol, wReku]);
  const wynik = analizaProjektu(projekt);
  const [pierwszaGotowa, ustawPierwszaGotowa] = useState(false);
  const naGotowa = useCallback(() => ustawPierwszaGotowa(true), []);

  if (!wynik.ok) return null;

  return (
    <div className={css.belki}>
      <figure className={css.belka}>
        <Stojaca projekt={projekt} zaslonieta={zaslonieta} nazwa="Belka jak w projekcie" onGotowa={naGotowa} zmianaZbrojenia={null} />
        <figcaption style={{ left: lewo }}>Jak w projekcie</figcaption>
      </figure>
      {czynna ? <Druga przed={wynik.model} czynna={czynna} zaslonieta={zaslonieta} moznaRuszac={pierwszaGotowa} /> : null}
    </div>
  );
}

interface PropsDrugiej {
  przed: Model;
  czynna: MozliwaPomylka;
  zaslonieta: Zaslonieta;
  moznaRuszac: boolean;
}

function Druga({ przed, czynna, zaslonieta, moznaRuszac }: PropsDrugiej) {
  const [etap, ustawEtap] = useState<Etap>(() => (mniejRuchu() ? 'stoi' : 'pod'));
  const [gotowa, ustawGotowa] = useState(false);
  const [pokazana, ustawPokazana] = useState(czynna);

  if (pokazana !== czynna) {
    ustawPokazana(czynna);

    if (etap !== 'pod') ustawEtap(mniejRuchu() ? 'stoi' : 'zmienia');
  }

  if (etap === 'pod' && gotowa && moznaRuszac) ustawEtap('zjezdza');

  const naGotowa = useCallback(() => ustawGotowa(true), []);
  const naKoniec = useCallback(() => ustawEtap('stoi'), []);

  const zmianaZbrojenia = useMemo<ZmianaNaOczach | null>(() => (etap === 'stoi' ? null : {
    klucz: czynna.id, przed, trwa: etap !== 'pod', opoznienieS: etap === 'zmienia' ? CZAS_NA_SPOJRZENIE_S : CZAS_ZJAZDU_S + CZAS_NA_SPOJRZENIE_S, onKoniec: naKoniec,
  }), [przed, czynna.id, etap, naKoniec]);

  return (
    <figure className={css.belka} data-druga="" data-pod={etap === 'pod' || undefined}>
      <Stojaca projekt={czynna.projekt} zaslonieta={zaslonieta} nazwa="Belka z pomyłką" onGotowa={naGotowa} zmianaZbrojenia={zmianaZbrojenia} />
      <figcaption style={{ left: zaslonieta.lewo }} aria-live="polite">{czynna.zmiana}</figcaption>
    </figure>
  );
}

interface PropsStojacej {
  projekt: Projekt;
  zaslonieta: Zaslonieta;
  nazwa: string;
  onGotowa: () => void;
  zmianaZbrojenia: ZmianaNaOczach | null;
}

function Stojaca({ projekt, zaslonieta, nazwa, onGotowa, zmianaZbrojenia }: PropsStojacej) {
  const wynik = analizaProjektu(projekt);

  if (!wynik.ok) return null;

  return (
    <Bryla
      model={wynik.model} pola={wynik.analiza.stany.teraz} mapa="brak" skalaUgiecia={1} x={projekt.belka.dlugosc / 2} przeciety={false} przekroj={null}
      zaslonieta={zaslonieta} nazwa={nazwa} bezNapisow onGotowa={onGotowa} zmianaZbrojenia={zmianaZbrojenia}
    />
  );
}
