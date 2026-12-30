/**
 * Przemieszczenia i metoda sił, tak jak liczy się je na mechanice budowli. Z lewej pytanie i odpowiedź, w środku konstrukcja, która naprawdę
 * się przemieszcza, a pod nią droga do wyniku krok po kroku.
 */
import { useEffect, useMemo } from 'react';
import { Link2 } from 'lucide-react';
import { indeksPrzyczyny, metodaSil, ocenPodstawowy, OZNACZENIA, przygotujPrzemieszczenie, type Uczelnia } from '@strzemie/metody';
import { ZPaskami } from '../powloka/Paski.tsx';
import { Przycisk, Pusto, Segmenty, Wybor } from '../ui/index.tsx';
import { useOkno } from '../ui/kursor.tsx';
import { Dane } from './Dane.tsx';
import { KrokiPunktu } from './KrokiPunktu.tsx';
import { KrokiSil } from './KrokiSil.tsx';
import { usePodstawa, useStartowyPunkt, wybranyPunkt, type Podstawa } from './obliczenia.ts';
import { OdpowiedzPunktu, OdpowiedzSil, WyborPrzyczyny } from './Odpowiedz.tsx';
import { RysunekPunktu } from './RysunekPunktu.tsx';
import { RysunekSil } from './RysunekSil.tsx';
import { cofnijZadanie, otworzZadanie, ponowZadanie, ustaw, usePrzemieszczenia, wybierzMetode, type Metoda, type Zrodlo } from './stan.ts';
import { ID_PRZYKLADOW, PRZYKLADY, zginaSieUkosnie } from './zadania.ts';
import css from './przemieszczenia.module.css';

/** Metoda przemieszczeń, drgania i stateczność dojdą tu jako kolejne pozycje. */
const METODY: readonly { wartosc: Metoda; etykieta: string }[] = [{ wartosc: 'punkt', etykieta: 'Przemieszczenie' }, { wartosc: 'sily', etykieta: 'Metoda sił' }];
const UKLADY: readonly { wartosc: Zrodlo; etykieta: string }[] = [{ wartosc: 'moja', etykieta: 'Moja belka' }, ...ID_PRZYKLADOW.map((id) => ({ wartosc: id, etykieta: PRZYKLADY[id].nazwa }))];
const UCZELNIE = Object.entries(OZNACZENIA).map(([id, o]) => ({ wartosc: id as Uczelnia, etykieta: o.nazwa }));

export default function Przemieszczenia() {
  const podstawa = usePodstawa();
  const { metoda, zrodlo } = usePrzemieszczenia();
  useCofanie();
  const gora = (
    <section className={css.pytanie} aria-label="Zadanie">
      <Segmenty nazwa="Metoda" wartosc={metoda} opcje={METODY} onZmiana={wybierzMetode} />
      <Wybor nazwa="Układ" wartosc={zrodlo} opcje={UKLADY} onZmiana={otworzZadanie} />
      <WyborPrzyczyny podstawa={podstawa} />
    </section>
  );
  const powod = !podstawa.wynik.ok ? podstawa.wynik.uwagi[0]?.tresc ?? 'Tego układu nie da się policzyć.'
    : zginaSieUkosnie(podstawa.uklad) ? 'Ta belka jest obrócona i zgina się w dwóch płaszczyznach naraz, a zadania na tym ekranie są płaskie.' : null;
  if (!podstawa.wynik.ok || powod !== null) {
    return (
      <ZPaskami strona srodek="dokument" kolumna={<div className={css.gora}>{gora}</div>}>
        <Pusto przyciski={<Przycisk znak={Link2} onClick={() => otworzZadanie('belka')}>Otwórz belkę na trzech podporach</Przycisk>}>{powod}</Pusto>
      </ZPaskami>
    );
  }
  return metoda === 'punkt' ? <Punkt podstawa={podstawa} wynik={podstawa.wynik} gora={gora} /> : <Sily podstawa={podstawa} wynik={podstawa.wynik} gora={gora} />;
}

interface Props { podstawa: Podstawa; wynik: Extract<Podstawa['wynik'], { ok: true }>; gora: React.ReactNode }

/** Rysunek zostawia miejsce, żeby było widać, że pod nim coś jest. */
const useWysokosc = (czesc: number) => Math.min(Math.max(useOkno().wysokosc * czesc, 260), 520);

function Punkt({ podstawa, wynik, gora }: Props) {
  const stan = usePrzemieszczenia();
  const najwyzej = useWysokosc(0.5);
  const startowy = useStartowyPunkt();
  const { punkt, kierunek } = useMemo(() => wybranyPunkt(wynik, stan.punkt, stan.kierunek, startowy), [wynik, stan.punkt, stan.kierunek, startowy]);
  const zadanie = useMemo(() => przygotujPrzemieszczenie(podstawa.uklad, punkt), [podstawa.uklad, punkt]);
  const nazwa = 'wezel' in punkt ? punkt.wezel : podstawa.kratownica ? punkt.pret : zadanie.ok ? zadanie.wezel : '';
  return (
    <ZPaskami strona srodek="dokument" kolumna={<><div className={css.gora}>{gora}{zadanie.ok ? <OdpowiedzPunktu podstawa={podstawa} zadanie={zadanie} kierunek={kierunek} nazwa={nazwa} /> : null}</div><Dane key={stan.zrodlo} podstawa={podstawa} /><Zapis /></>}>
      <div className={css.arkusz}>
        <RysunekPunktu podstawa={podstawa} wynik={wynik} punkt={punkt} kierunek={kierunek} najwyzej={najwyzej} />
        <KrokiPunktu podstawa={podstawa} wynik={wynik} punkt={punkt} kierunek={kierunek} />
      </div>
    </ZPaskami>
  );
}

function Sily({ podstawa, wynik, gora }: Props) {
  const { zdjete, X, oznaczenia, zrodlo } = usePrzemieszczenia();
  // X potrzebuje pod konstrukcją miejsca na szczelinę i strzałkę.
  const najwyzej = useWysokosc(0.57);
  const { uklad, przyczyny } = podstawa;
  const ocena = useMemo(() => (zdjete.length > 0 ? ocenPodstawowy(uklad, zdjete) : null), [uklad, zdjete]);
  const metoda = useMemo(() => (ocena && ocena.stan !== 'mechanizm' ? metodaSil(uklad, zdjete) : null), [ocena, uklad, zdjete]);
  const mechanizm = ocena?.stan === 'mechanizm' ? ocena.wynik.mechanizm : null;
  const gotowa = ocena?.stan === 'gotowy';
  const indeks = indeksPrzyczyny(oznaczenia, przyczyny.length === 1 ? przyczyny[0]! : 'sily');
  return (
    <ZPaskami strona srodek="dokument" kolumna={<><div className={css.gora}>{gora}<OdpowiedzSil podstawa={podstawa} wynik={wynik} metoda={metoda} mechanizm={mechanizm} X={X} indeks={indeks} /></div><Dane key={zrodlo} podstawa={podstawa} /><Zapis /></>}>
      <div className={css.arkusz}>
        <RysunekSil podstawa={podstawa} wynik={wynik} metoda={metoda} mechanizm={mechanizm} X={X} najwyzej={najwyzej} />
        {wynik.wyznaczalnosc.stopien > 0 ? <KrokiSil podstawa={podstawa} wynik={wynik} metoda={metoda} gotowa={gotowa} /> : null}
      </div>
    </ZPaskami>
  );
}

/** Litery z zajęć. Każda uczelnia pisze to samo inaczej, a prowadzący czyta swoje. */
function Zapis() {
  const o = usePrzemieszczenia((s) => s.oznaczenia);
  return (
    <section className={css.zapis} aria-label="Oznaczenia">
      <h2>Oznaczenia</h2>
      <Wybor nazwa="Oznaczenia z uczelni" wartosc={o.uczelnia} opcje={UCZELNIE} onZmiana={(uczelnia) => ustaw({ oznaczenia: { uczelnia, poprzeczna: OZNACZENIA[uczelnia].poprzeczna } })} />
      <Segmenty nazwa="Litera siły poprzecznej" wartosc={o.poprzeczna} opcje={[{ wartosc: 'T', etykieta: 'T' }, { wartosc: 'V', etykieta: 'V' }]} onZmiana={(poprzeczna) => ustaw({ oznaczenia: { ...o, poprzeczna } })} />
    </section>
  );
}

/** Cofanie najpierw oddaje zmiany zrobione na tym ekranie, a dopiero potem w belce. */
function useCofanie(): void {
  useEffect(() => {
    const klawisz = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || !['z', 'y'].includes(e.key.toLowerCase())) return;
      if (e.target instanceof HTMLInputElement && e.target.ariaRoleDescription !== 'Number field') return;
      if (!(e.shiftKey || e.key.toLowerCase() === 'y' ? ponowZadanie() : cofnijZadanie())) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', klawisz, true);
    return () => window.removeEventListener('keydown', klawisz, true);
  }, []);
}
