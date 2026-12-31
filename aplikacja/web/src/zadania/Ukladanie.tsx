/** Wykładowca: ile różnych belek z tego wyjdzie, trzy części zadania i to, co się rozdaje. */
import { useMemo, useState } from 'react';
import { ChevronRight, FileDown, Link, ListChecks, Plus, Printer, RefreshCw, Save, TriangleAlert, Undo2 } from 'lucide-react';
import type { Zadanie } from '@strzemie/zadania';
import { powiadom } from '../api/powiadomienia.tsx';
import { skopiujLink } from '../api/link.ts';
import { ZPaskami } from '../powloka/Paski.tsx';
import { useUklad } from '../powloka/uklad.ts';
import { useProjekt } from '../stan/projekt.ts';
import { Dymek, KRESKA, POLE, Przycisk, Przyciski } from '../ui/index.tsx';
import { ZnakObciazenia, ZnakZadania, type Znak } from '../ui/znaki.tsx';
import { Dane } from './Dane.tsx';
import { noweZadanie, zmienWzor } from '@strzemie/edycja/zadanie';
import { Kartki } from './Kartki.tsx';
import { Klucz } from './Klucz.tsx';
import type { Postep } from './licz.ts';
import { ileBelek, ileZmiennych, odpadajace } from './opis.ts';
import { Pytania } from './Pytania.tsx';
import { dlaStudenta, pokazStart, rozdano, useZadania, wrocDoRozdanego, zapiszPlik, zmienionePoRozdaniu, zmienZadanie, type Krok, type Ukladane } from './stan.ts';
import { useWarianty } from './useWarianty.ts';
import css from './zadania.module.css';

/** Od tytułu i zapisu wyniki nie zależą, więc ich zmiana niczego nie liczy od nowa. */
function useDoLiczenia(z: Zadanie): Zadanie {
  const { element, wzor, parametry, dane, dopuszczalne, pytania, typoweBledy, ziarno } = z;
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- reszta pól nie zmienia wyników
  return useMemo(() => z, [element, wzor, parametry, dane, dopuszczalne, pytania, typoweBledy, ziarno]);
}

export function Ukladanie({ u }: { u: Ukladane }) {
  const { zadanie, od, ile } = u;
  const krok = useZadania((s) => s.krok);
  const [druk, ustawDruk] = useState(false);
  const doLiczenia = useDoLiczenia(zadanie);
  const zlecenie = useMemo(() => ({ zadanie: doLiczenia, od, ile, podglad: true }), [doLiczenia, od, ile]);
  const liczone = useWarianty(zlecenie);
  const postep = liczone?.postep ?? null;
  // Klucz i kartki nie mogą pokazać belek sprzed zmiany, a przykłady i liczba mogą poczekać na nowe.
  const klucz = liczone?.zlecenie === zlecenie ? postep?.klucz ?? null : null;
  const wszystkie = Object.keys(zadanie.parametry).length;
  // Na telefonie części zadania stoją nad belką, a to, co się rozdaje, pod nią.
  const telefon = useUklad() === 'telefon';
  const rozdawanie = (
    <>
      {zmienionePoRozdaniu(u) ? (
        <div className={css.uwaga}>
          <p><TriangleAlert size={16} aria-hidden />Rozdane numery mają teraz inne dane.</p>
          <Przyciski><Przycisk znak={Undo2} onClick={wrocDoRozdanego}>Wróć do rozdanych</Przycisk></Przyciski>
        </div>
      ) : null}
      <Przyciski>
        <Przycisk znak={Printer} wariant="glowny" disabled={wszystkie === 0 || postep?.roznych.ile === 0} onClick={() => { rozdano(); ustawDruk(true); }}>Drukuj kartki i klucz</Przycisk>
        <Dymek tresc="Jeden dla całej grupy. Każdy wpisuje w nim swój numer z listy.">
          <Przycisk znak={Link} disabled={wszystkie === 0} onClick={() => { void skopiujLink('zadanie', dlaStudenta(zadanie)); rozdano(); }}>Skopiuj link</Przycisk>
        </Dymek>
        <Dymek tresc="To samo co link, w pliku dla studentów.">
          <Przycisk znak={FileDown} disabled={wszystkie === 0} onClick={() => { zapiszPlik(dlaStudenta(zadanie), ', dla studentów'); rozdano(); }}>Pobierz plik</Przycisk>
        </Dymek>
      </Przyciski>
      <p>Kto ma program, ten ma też wynik. Ocenę rozstrzyga rozmowa.</p>
      <Przyciski>
        <BelkaZEkranu zadanie={zadanie} />
        <Dymek tresc="Plik dla Ciebie, z całym układem zadania. Za rok otworzysz go i rozdasz dalsze numery."><Przycisk znak={Save} onClick={() => zapiszPlik(zadanie)}>Zapisz zadanie</Przycisk></Dymek>
        <Przycisk znak={ZnakZadania} onClick={pokazStart}>Inne zadania</Przycisk>
      </Przyciski>
    </>
  );
  return (
    <ZPaskami strona srodek="dokument" kolumna={(
      <div className={css.kolumna}>
        <Odpowiedz zmiennych={wszystkie} postep={postep} />
        <Tytul tytul={zadanie.tytul} />
        <Czesci krok={krok} u={u} />
        {telefon ? null : rozdawanie}
      </div>
    )}
    >
      {/* Każda część zaczyna się od góry, a nie tam, gdzie przewinięto poprzednią. */}
      <div key={krok} className={css.arkusz}>
        {krok === 'dane' ? <Dane zadanie={zadanie} policzone={liczone && postep && { zadanie: liczone.zlecenie.zadanie, probka: postep.probka }} /> : null}
        {krok === 'pytania' ? <Pytania zadanie={zadanie} postep={postep} /> : null}
        {krok === 'klucz' ? <Klucz u={u} klucz={klucz} postep={postep} /> : null}
        {telefon ? <section aria-label="Dla studentów">{rozdawanie}</section> : null}
      </div>
      {druk && klucz?.length ? <Kartki zadanie={zadanie} warianty={klucz} onZamknij={() => ustawDruk(false)} /> : null}
    </ZPaskami>
  );
}

/** Pusty tytuł nie trafia do zadania, po wyjściu z pola wraca ostatni poprawny. */
function Tytul({ tytul }: { tytul: string }) {
  const [tekst, ustaw] = useState(tytul);
  return (
    <span className={POLE.ramka}>
      <input
        className={css.tekstowe} aria-label="Tytuł zadania" value={tekst} maxLength={120} autoComplete="off" onBlur={() => ustaw(tytul)}
        onChange={(e) => {
          const nowy = e.target.value;
          ustaw(nowy);
          if (nowy.trim() !== '') zmienZadanie((z) => ({ ...z, tytul: nowy }));
        }}
      />
    </span>
  );
}

function Odpowiedz({ zmiennych, postep }: { zmiennych: number; postep: Postep | null }) {
  if (zmiennych === 0) return <div className={css.odpowiedz}><h1 className={css.zdanie}>Kliknij liczbę, która ma być inna u każdego</h1></div>;
  if (!postep) return <div className={css.odpowiedz}><h1 className={css.zdanie} aria-busy="true">Liczę belki</h1></div>;
  const { roznych: { ile, dokladnie }, odrzucone, sprawdzonych } = postep;
  const powod = odpadajace(odrzucone, sprawdzonych);
  return (
    <div className={css.odpowiedz} role="status">
      <h1 className={css.zdanie}>{ile === 0 ? 'Żadna belka nie pasuje' : `${dokladnie ? '' : 'Około '}${ileBelek(ile)}`}</h1>
      {powod ? <p>{powod}</p> : null}
    </div>
  );
}

function Czesci({ krok, u: { zadanie, od, ile } }: { krok: Krok; u: Ukladane }) {
  const pytan = zadanie.pytania.length;
  const czesci: { id: Krok; nazwa: string; znak: Znak; stan: string }[] = [
    { id: 'dane', nazwa: 'Dane', znak: ZnakObciazenia, stan: ileZmiennych(Object.keys(zadanie.parametry).length) },
    { id: 'pytania', nazwa: 'Pytania', znak: ListChecks, stan: String(pytan) },
    { id: 'klucz', nazwa: 'Klucz', znak: ZnakZadania, stan: ile === 1 ? `numer ${od}` : `numery ${od} do ${od + ile - 1}` },
  ];
  return (
    <nav className={css.czesci} aria-label="Części zadania">
      {czesci.map(({ id, nazwa, znak: Rysunek, stan }) => (
        <button key={id} type="button" aria-current={id === krok ? 'step' : undefined} onClick={() => useZadania.setState({ krok: id })}>
          <Rysunek strokeWidth={KRESKA} aria-hidden /><span>{nazwa}</span><span className={css.stanCzesci}>{stan}</span><ChevronRight size={16} aria-hidden />
        </button>
      ))}
    </nav>
  );
}

/** Wzór to kopia belki. Gdy ktoś wróci na ekran i ją poprawi, zadanie bierze ją dopiero na jego życzenie. */
function BelkaZEkranu({ zadanie }: { zadanie: Zadanie }) {
  const projekt = useProjekt((s) => s.projekt);
  const inna = useMemo(() => JSON.stringify(noweZadanie(projekt, 0).wzor) !== JSON.stringify(zadanie.wzor), [projekt, zadanie.wzor]);
  if (!inna) return null;
  const wez = () => {
    const przed = zadanie;
    zmienZadanie((z) => zmienWzor(z, projekt));
    powiadom({ tytul: `Zadanie ma teraz belkę „${projekt.nazwa}”`, przycisk: 'Cofnij', onPrzycisk: () => zmienZadanie(() => przed) });
  };
  return <Przycisk znak={Object.keys(zadanie.parametry).length === 0 ? Plus : RefreshCw} onClick={wez}>Weź belkę z ekranu</Przycisk>;
}
