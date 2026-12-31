/** Belka z obciążeniem, o które pyta użytkownik, w chwili, gdy dochodzi do granicy. Siłę można na niej przesuwać. */
import type { KoniecRuchu } from '../scena/most.ts';
import { useMemo } from 'react';
import type { Obciazenie, OdpowiedzObciazenia, Projekt, Pytanie, Uniesie } from '@strzemie/silnik';
import { Schemat } from '../przyklady/Schemat.tsx';
import { useZasloniete } from '../powloka/uklad.ts';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { Bryla } from '../scena/Bryla.tsx';
import { przesunElement } from '../scena/przesuwanie.ts';
import { analizaProjektu } from '../stan/analiza.ts';
import { odwolajGestBelki, zakonczGest, zmienProjekt } from '../stan/projekt.ts';
import type { IdMapy, Zaznaczenie } from '../stan/widok.ts';
import { useUniesie } from './stan.ts';
import css from './uniesie.module.css';
import { doProjektu } from './wstaw.ts';

interface Props {
  projekt: Projekt;
  pytanie: Omit<Pytanie, 'warunki'> | null;
  odpowiedz: OdpowiedzObciazenia | null;
}

export default function Belka({ projekt, pytanie, odpowiedz }: Props) {
  const { zaslonieteLewo: lewo, zaslonietePrawo: prawo, zaslonietyDol: dol, krawedzWReku: wReku } = useZasloniete();
  const zaslonieta = useMemo(() => ({ lewo, prawo, dol, wReku }), [lewo, prawo, dol, wReku]);
  const dokladane = odpowiedz?.rodzaj === 'uniesie' && pytanie ? naMiejscu(doProjektu(odpowiedz, pytanie), pytanie) : null;
  const klucz = JSON.stringify(dokladane);
  const pokazany = useMemo(() => (dokladane ? { ...projekt, obciazenia: [...projekt.obciazenia, dokladane] } : projekt), [projekt, klucz]);
  const wynik = analizaProjektu(pokazany);
  if (!wynik.ok) return <Plaska projekt={projekt} />;

  const { model, analiza } = wynik;
  const decyduje = odpowiedz && 'decyduje' in odpowiedz ? odpowiedz.decyduje : null;
  const przesun = (z: Zaznaczenie, x: number, koniec: KoniecRuchu) => {
    if (z.id === dokladane?.id) {
      if (dokladane.rodzaj === 'sila') useUniesie.setState({ x: Math.min(Math.max(Math.round(x * 100) / 100, 0), projekt.belka.dlugosc) });
      return;
    }
    const krok = `przesun:${z.id}`;

    if (koniec === 'odwolaj') return odwolajGestBelki(krok);
    zmienProjekt((p) => przesunElement(p, z, x), krok);

    if (koniec === 'tak') zakonczGest();
  };
  return (
    <Bryla
      model={model} pola={analiza.stany.teraz} mapa={decyduje ? mapaWarunku(decyduje.sprawdzenie.id) : 'wytezenie'} wytezenie={analiza.wytezenia.miarodajne}
      skalaUgiecia={1} x={decyduje?.sprawdzenie.x ?? projekt.belka.dlugosc / 2} przeciety={false} przekroj={null}
      zaznaczenie={decyduje && zaznaczenie(decyduje.element)} onPrzesun={przesun} zaslonieta={zaslonieta}
    />
  );
}

/** Podczas przeciągania strzałka idzie od razu za palcem, a wartość dogania ją, gdy tylko się policzy. */
const naMiejscu = (o: Obciazenie, pytanie: Omit<Pytanie, 'warunki'>): Obciazenie =>
  (o.rodzaj === 'sila' && pytanie.obciazenie.rodzaj === 'sila' ? { ...o, x: pytanie.obciazenie.x } : o);

/** Kolory pokazują tę wielkość, która doszła do granicy. */
const mapaWarunku = (id: string): IdMapy =>
  (/^sgu-(ugiecie|przyrost|smuklosc)/.test(id) ? 'ugiecie' : id === 'sgu-rysa' ? 'rysy' : id.startsWith('sgu-beton') ? 'betonNaprezenia' : id === 'sgu-stal' ? 'stalNaprezenia' : 'wytezenie');

function zaznaczenie({ rodzaj, id }: Uniesie['decyduje']['element']): Zaznaczenie | null {
  const [pierwszy] = id;
  return pierwszy !== undefined && (rodzaj === 'prety' || rodzaj === 'strzemiona' || rodzaj === 'podpora') ? { rodzaj, id: pierwszy } : null;
}

/** Belki, która nie trzyma się na podporach, nie da się wygiąć ani pokolorować. */
function Plaska({ projekt }: { projekt: Projekt }) {
  const [ref, szerokosc] = useSzerokosc(600);
  return <div ref={ref} className={css.plaska}><Schemat projekt={projekt} szerokosc={Math.min(szerokosc, 800)} /></div>;
}
