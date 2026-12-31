/** Rozpiętość i obciążenie na wejściu, najlepsze belki na wyjściu. Szybki algorytm przegląda wszystkie, a silnik potwierdza te, które widać na liście. */
import { useCallback, useMemo } from 'react';
import { zapis } from '../format.ts';
import { ZPaskami } from '../powloka/Paski.tsx';
import { analizaProjektu } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { poPorazce } from '../stan/porazka.ts';
import { useWidok } from '../stan/widok.ts';
import { Pusto, Segmenty } from '../ui/index.tsx';
import { Odnosnik } from '../ui/przejscia.tsx';
import Najlepsze from './Najlepsze.tsx';
import Odpowiedz from './Odpowiedz.tsx';
import { ocenaWariantu, odrzucona, usePrzeglad, useUstalone, type Przeglad } from './praca.ts';
import { Narzucone, Pytanie } from './Pytanie.tsx';
import { CENY_PRZYKLADOWE, useZnajdz, type Kryterium, type Ograniczenia } from './stan.ts';
import { miesciSie, najlepsze, punkty, type Punkt } from '@strzemie/edycja/znajdz/wybor';
import Wykres from './Wykres.tsx';
import { zBelki } from '@strzemie/edycja/znajdz/z-belki';
import { betonyDla, szukane, zloz } from '@strzemie/edycja/znajdz/zlecenie';
import css from './znajdz.module.css';

const KRYTERIA: readonly { wartosc: Kryterium; etykieta: string }[] = [
  { wartosc: 'koszt', etykieta: 'Najtańsza' }, { wartosc: 'stal', etykieta: 'Najmniej stali' }, { wartosc: 'wysokosc', etykieta: 'Najniższa' },
];

export default function Znajdz() {
  const projekt = useProjekt((s) => s.projekt);
  const { L, g, q, kategoria, otulina, ograniczenia, kryterium, ceny, wskazany } = useZnajdz();
  const biezaca = useMemo(() => zBelki(projekt, analizaProjektu(projekt)), [projekt]);
  const czego = useMemo(() => szukane({ L, g, q, kategoria, otulina }, biezaca), [L, g, q, kategoria, otulina, biezaca]);
  const zlecenie = useMemo(() => zloz(czego, biezaca, projekt, ceny), [czego, biezaca, projekt, ceny]);
  const { przeglad, porazka } = usePrzeglad(zlecenie);

  const wszystkie = useMemo(() => (przeglad ? punkty(przeglad.przekroje, kryterium) : []), [przeglad, kryterium]);
  const widoczne = useMemo(() => wszystkie.filter((p) => miesciSie(p, ograniczenia)), [wszystkie, ograniczenia]);
  const { ustalone, porazka: nieSprawdzono } = useUstalone(useMemo(() => (przeglad ? { przeglad, widoczne, kryterium, wskazany } : null), [przeglad, widoczne, kryterium, wskazany]));
  // Brzeg idzie za ograniczeniem w tej samej klatce. Belka odrzucona przez silnik znika z niego, gdy tylko silnik ją sprawdzi.
  const brzeg = useMemo(() => najlepsze(widoczne, kryterium, ocenaWariantu).brzeg, [widoczne, kryterium, ustalone]);
  // Oceny przybywają razem z ustalonym wyborem, więc po nim trzeba spojrzeć na punkty jeszcze raz.
  const dostepna = useCallback((p: Punkt) => miesciSie(p, ograniczenia) && !odrzucona(p), [ograniczenia, ustalone]);

  const odpowiedz = <Odpowiedz key="odpowiedz" ustalone={ustalone} nieudane={porazka ? { co: 'przeglad', powod: porazka } : nieSprawdzono ? { co: 'silnik', powod: nieSprawdzono } : null} aktualna={przeglad?.zlecenie === zlecenie && ustalone?.widoczne === widoczne && ustalone.wskazany === wskazany} najnizsza={wszystkie.length > 0 ? Math.min(...wszystkie.map((p) => p.h)) : null} />;
  const pytanie = <Pytanie key="pytanie" szukane={czego} zBelki={biezaca} />;
  const narzucone = <Narzucone key="narzucone" szukane={czego} betony={betonyDla(biezaca)} ograniczenia={ograniczenia} />;
  return (
    <ZPaskami strona srodek="dokument" kolumna={[pytanie, narzucone, odpowiedz]}>
      <div className={css.srodek}>
        <div className={css.gora}>
          <Segmenty nazwa="Która najlepsza" wartosc={kryterium} opcje={KRYTERIA} onZmiana={(k) => useZnajdz.setState({ kryterium: k, wskazany: null })} />
          {przeglad ? <Licznik przeglad={przeglad} ograniczenia={ograniczenia} /> : null}
        </div>
        {porazka ? <Pusto>Przegląd się nie udał. {poPorazce(porazka, 'Zmień którąś wartość, żeby spróbować jeszcze raz.')}</Pusto>
          : !przeglad ? <p className={css.szukam}>Przeglądam belki</p>
          : <Wykres punkty={wszystkie} dostepna={dostepna} kryterium={kryterium} ograniczenia={ograniczenia} przykladowe={ceny === CENY_PRZYKLADOWE} brzeg={brzeg} wybrany={ustalone?.wybrana ?? null} />}
        <div className={css.podChmura}>{ustalone && ustalone.lista.length > 0 ? <Najlepsze ustalone={ustalone} /> : null}</div>
      </div>
    </ZPaskami>
  );
}

/** Ile belek naprawdę policzono, w jakim czasie i ile z nich zostało. Trzecia liczba zmienia się razem z ograniczeniem. */
function Licznik({ przeglad: { przekroje, ms }, ograniczenia }: { przeglad: Przeglad; ograniczenia: Ograniczenia }) {
  const [przejrzane, policzone] = useMemo(() => przekroje.reduce(([a, b], p) => [a + p.przejrzane, b + p.policzone], [0, 0]), [przekroje]);
  const dobre = useMemo(() => przekroje.reduce((s, p) => s + (miesciSie(p, ograniczenia) ? p.dobre : 0), 0), [przekroje, ograniczenia]);
  return (
    <p className={css.licznik}>
      <span><Odnosnik onClick={() => useWidok.setState({ strona: 'algorytm' })}>Szybki algorytm</Odnosnik> {policzone > 0 ? 'policzył' : 'odrzucił'} <b>{zapis(policzone > 0 ? policzone : przejrzane, 0)}</b> belek w <b>{zapis(ms / 1000, ms < 10 ? 3 : 2)}{'\u202f'}s</b></span>
      <span>Wystarcza <b>{zapis(dobre, 0)}</b></span>
    </p>
  );
}
