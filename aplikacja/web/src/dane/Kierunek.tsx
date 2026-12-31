/** Kierunek obciążenia. Dopóki działa ono w dół, widać jeden wiersz, a reszta pojawia się dopiero z innym wyborem. */
import { useState } from 'react';
import { geometriaPrzekroju, type Obciazenie, zGranic } from '@strzemie/silnik';
import { zJednostka } from '../format.ts';
import { katObciazenia, kierunekObciazenia, pochylenieObciazenia, zKierunkiem, type Kierunek as TKierunek } from '@strzemie/edycja/kierunki';
import { useProjekt } from '../stan/projekt.ts';
import { Dymek } from '../ui/index.tsx';
import { edytuj, zmienObciazenie, zmienRaz } from './edycja.ts';
import { Pole, PoleWyboru, Zaznacznik, ZPowrotem } from './pola.tsx';

type Kierunkowe = Extract<Obciazenie, { rodzaj: 'sila' | 'liniowe' | 'moment' }>;

const OPCJE = [
  { wartosc: 'dol', etykieta: 'W dół' }, { wartosc: 'bok', etykieta: 'W bok' },
  { wartosc: 'wzdluz', etykieta: 'Wzdłuż' }, { wartosc: 'kat', etykieta: 'Pod kątem' },
] as const satisfies readonly { wartosc: TKierunek; etykieta: string }[];
const OPCJE_MOMENTU = [
  { wartosc: 'dol', etykieta: 'W pionie' }, { wartosc: 'bok', etykieta: 'W bok' }, { wartosc: 'kat', etykieta: 'Pod kątem' },
] as const satisfies readonly { wartosc: TKierunek; etykieta: string }[];

export function Kierunek({ o }: { o: Kierunkowe }) {
  // Kto wpisuje kąt, przechodzi przez 0 i 90. Pole nie może wtedy zniknąć spod palców, więc „pod kątem” trwa do wyboru z listy.
  const [podKatem, ustawPodKatem] = useState(kierunekObciazenia(o) === 'kat');
  const kierunek = podKatem ? 'kat' : kierunekObciazenia(o);
  const gest = (pole: string) => `obciazenie:${o.id}:${pole}`;
  const podmien = (nowe: Kierunkowe) => zmienRaz((p) => ({ ...p, obciazenia: p.obciazenia.map((e) => (e.id === o.id ? nowe : e)) }));
  return (
    <>
      <PoleWyboru<TKierunek>
        nazwa={o.rodzaj === 'moment' ? 'Zgina' : 'Kierunek'} wartosc={kierunek} opcje={o.rodzaj === 'moment' ? OPCJE_MOMENTU : OPCJE}
        onZmiana={(k) => {
          if (k === kierunek) return;
          ustawPodKatem(k === 'kat');
          podmien(zKierunkiem(o, k));
        }}
      />
      {kierunek === 'kat' ? (
        <Pole
          nazwa={<Dymek tresc="0° w dół, 90° w bok, ku patrzącemu, 180° w górę."><span>Kąt od pionu</span></Dymek>} jednostka="°" wartosc={katObciazenia(o)} miejsca={1} krok={1} krokDuzy={15} {...zGranic('katObciazenia')}
          onZmiana={(kat) => edytuj(gest('kat'), zmienObciazenie(o, { kat }))}
        />
      ) : null}
      {o.rodzaj !== 'moment' && kierunek !== 'dol' ? <ZKierunkiem o={o} kierunek={kierunek} gest={gest} /> : null}
    </>
  );
}

function ZKierunkiem({ o, kierunek, gest }: { o: Exclude<Kierunkowe, { rodzaj: 'moment' }>; kierunek: TKierunek; gest: (pole: string) => string }) {
  const srodek = useProjekt(({ projekt: { przekroj } }) => {
    const g = geometriaPrzekroju(przekroj);
    return Math.round(kierunek === 'wzdluz' ? g.yc : g.yScinania);
  });
  const skutek = kierunek === 'wzdluz' ? 'Poza środkiem przekroju siła podłużna też zgina belkę.' : 'Siła boczna przyłożona wyżej albo niżej skręca belkę.';
  return (
    <>
      {kierunek === 'kat' ? (
        <Pole
          nazwa={<Dymek tresc="90° to siła prosto w stronę prawego końca."><span>Kąt wzdłuż belki</span></Dymek>} jednostka="°" wartosc={pochylenieObciazenia(o)} miejsca={1} krok={1} krokDuzy={15} {...zGranic('pochylenie')}
          onZmiana={(pochylenie) => edytuj(gest('pochylenie'), zmienObciazenie(o, { pochylenie }))}
        />
      ) : null}
      <ZPowrotem
        zmienione={o.wysokosc !== undefined} domyslna={`${zJednostka(srodek, 'wymiar')}, ${kierunek === 'wzdluz' ? 'nie zgina' : 'nie skręca'} belki`}
        onPowrot={() => { const { wysokosc: _, ...bezWysokosci } = o; zmienRaz((p) => ({ ...p, obciazenia: p.obciazenia.map((e) => (e.id === o.id ? bezWysokosci : e)) })); }}
      >
        <Pole
          nazwa={<Dymek tresc={skutek}><span>Wysokość od spodu</span></Dymek>} jednostka="mm" wartosc={o.wysokosc ?? srodek} miejsca={0} krok={10} krokDuzy={100} {...zGranic('mimosrod')}
          onZmiana={(wysokosc) => edytuj(gest('wysokosc'), zmienObciazenie(o, { wysokosc }))}
        />
      </ZPowrotem>
      <Zaznacznik nazwa="Działa w obie strony" wartosc={o.obustronne ?? false} onZmiana={(obustronne) => zmienRaz(zmienObciazenie(o, { obustronne }))} />
    </>
  );
}
