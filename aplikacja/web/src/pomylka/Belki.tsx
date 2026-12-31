import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { domyslnaPodloga, zbudujModel, type Model, type Projekt } from '@strzemie/silnik';
import { Tekst } from '../obliczenia/Tekst.tsx';
import { useZasloniete } from '../powloka/uklad.ts';
import { Bryla } from '../scena/Bryla.tsx';
import type { Zaslonieta } from '../scena/kadr.ts';
import { wysokoscPodpor } from '../scena/obciazenia.ts';
import type { ZmianaNaOczach } from '../scena/ZbrojenieWZmianie.tsx';
import { analizaProjektu } from '../stan/analiza.ts';
import { mniejRuchu } from '../stan/zniszczenie.ts';
import type { MozliwaPomylka } from './licz.ts';
import css from './pomylka.module.css';
import { odCiezaruWlasnego } from './przy-zerze.ts';
import { opisPekniecia } from './slowa.ts';
import { useZPokazu } from './useWspolnyPokaz.ts';
import type { BelkaWPokazie, WspolnyPokaz } from './wspolny-pokaz.ts';
import { wymagane } from '@strzemie/silnik/krotki';

type Etap = 'pod' | 'zjezdza' | 'zmienia' | 'stoi';

const CZAS_ZJAZDU_S = 0.6;

const CZAS_NA_SPOJRZENIE_S = 0.6;

interface Props {
  projekt: Projekt;
  czynna: MozliwaPomylka | null;
  pokaz: WspolnyPokaz | null;
  children: ReactNode;
}

export default function Belki({ projekt, czynna, pokaz, children }: Props) {
  const { zaslonieteLewo: lewo, zaslonietePrawo: prawo, zaslonietyDol: dol, krawedzWReku: wReku } = useZasloniete();
  const zaslonieta = useMemo<Zaslonieta>(() => ({ lewo, prawo, dol: 0, wReku, ciasno: true }), [lewo, prawo, wReku]);
  const wynik = analizaProjektu(projekt);
  const [pierwszaGotowa, ustawPierwszaGotowa] = useState(false);
  const naGotowa = useCallback(() => ustawPierwszaGotowa(true), []);
  const podloga = useMemo(() => pokaz && wspolnaPodloga(pokaz, projekt), [pokaz, projekt]);

  if (!wynik.ok) return null;

  const wspolne = { zaslonieta, podloga: podloga ?? wysokoscPodpor(wynik.model) };

  return (
    <div className={css.belki} style={{ paddingBottom: dol }}>
      <figure className={css.belka}>
        <JednaBelka {...wspolne} projekt={projekt} pokaz={pokaz} belka={pokaz?.belki[0] ?? null} nazwa="Belka jak w projekcie" onGotowa={naGotowa} zmianaZbrojenia={null} />
        <Podpis lewo={lewo} pokaz={pokaz} belka={pokaz?.belki[0] ?? null}>Jak w projekcie</Podpis>
      </figure>
      {czynna ? <Druga {...wspolne} przed={wynik.model} czynna={czynna} pokaz={pokaz} moznaRuszac={pierwszaGotowa} /> : null}
      <div className={css.podBelkami} style={{ marginLeft: lewo, marginRight: prawo }}>{children}</div>
    </div>
  );
}

function wspolnaPodloga({ belki }: WspolnyPokaz, projekt: Projekt): number {
  const model = zbudujModel(projekt);

  return belki.flatMap((b) => b.odcinki).reduce((naj, { pokaz: { proba } }) => Math.max(naj, domyslnaPodloga(model, proba)), wysokoscPodpor(model));
}

interface Wspolne {
  zaslonieta: Zaslonieta;
  podloga: number;
  pokaz: WspolnyPokaz | null;
}

interface PropsDrugiej extends Wspolne {
  przed: Model;
  czynna: MozliwaPomylka;
  moznaRuszac: boolean;
}

function Druga({ przed, czynna, moznaRuszac, ...wspolne }: PropsDrugiej) {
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
  const poZjezdzie = etap === 'pod' || etap === 'zjezdza';

  const zmianaZbrojenia = useMemo<ZmianaNaOczach>(() => ({
    klucz: czynna.id, przed, trwa: etap !== 'pod', odRazu: etap === 'stoi', opoznienieS: poZjezdzie ? CZAS_ZJAZDU_S + CZAS_NA_SPOJRZENIE_S : CZAS_NA_SPOJRZENIE_S, onKoniec: naKoniec,
  }), [przed, czynna.id, etap, poZjezdzie, naKoniec]);

  return (
    <figure className={css.belka} data-druga="" data-etap={etap}>
      <JednaBelka {...wspolne} projekt={czynna.projekt} belka={wspolne.pokaz?.belki[1] ?? null} nazwa="Belka z pomyłką" onGotowa={naGotowa} zmianaZbrojenia={zmianaZbrojenia} />
      <Podpis lewo={wspolne.zaslonieta.lewo ?? 0} pokaz={wspolne.pokaz} belka={wspolne.pokaz?.belki[1] ?? null}>{czynna.zmiana}</Podpis>
    </figure>
  );
}

interface PropsJednej extends Wspolne {
  projekt: Projekt;
  belka: BelkaWPokazie | null;
  nazwa: string;
  onGotowa: () => void;
  zmianaZbrojenia: ZmianaNaOczach | null;
}

function JednaBelka({ projekt, belka, pokaz, zaslonieta, podloga, nazwa, onGotowa, zmianaZbrojenia }: PropsJednej) {
  const wynik = analizaProjektu(projekt);
  const ruszyl = useZPokazu(pokaz, (p) => p.stan !== 'poczatek', false);
  const nrOdcinka = useZPokazu(pokaz, (p) => (belka ? p.nrOdcinka(belka) : 0), 0);
  const film = (ruszyl && belka?.odcinki[nrOdcinka]?.pokaz) || null;
  const model = useMemo(() => (belka && nrOdcinka > 0 ? zbudujModel(wymagane(belka.odcinki[nrOdcinka], 'odcinek').projekt) : null), [belka, nrOdcinka]) ?? (wynik.ok ? wynik.model : null);

  const proba = belka?.odcinki[nrOdcinka]?.pokaz.proba ?? null;
  const obraz = useMemo(() => model && odCiezaruWlasnego(model, proba), [model, proba]);

  if (!model || !obraz) return null;

  return (
    <Bryla
      {...obraz} model={model} mapa="brak" skalaUgiecia={1} x={projekt.belka.dlugosc / 2} przeciety={false} przekroj={null} zaslonieta={zaslonieta} podloga={podloga} nazwa={nazwa} bezNapisow
      spokojna={film === null} bezObciazen={film === null} pelny={film !== null} pokaz={film} rosnace={film !== null} koniecObciazenia={pokaz?.koniec} onGotowa={onGotowa} zmianaZbrojenia={zmianaZbrojenia}
    />
  );
}

interface PropsPodpisu {
  lewo: number;
  pokaz: WspolnyPokaz | null;
  belka: BelkaWPokazie | null;
  children: string;
}

function Podpis({ lewo, pokaz, belka, children }: PropsPodpisu) {
  const pekla = useZPokazu(pokaz, (p) => belka !== null && p.pekla(belka), false);

  return (
    <figcaption style={{ left: lewo }} aria-live="polite">
      <span><Tekst>{children}</Tekst></span>
      {pekla && belka ? <strong>{opisPekniecia(belka.peka)}</strong> : null}
    </figcaption>
  );
}
