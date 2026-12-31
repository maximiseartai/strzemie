/** Wykładowca: ile różnych belek z tego wyjdzie, trzy części zadania i to, co się rozdaje. */
import { useMemo, useState, type ReactNode } from 'react';
import { Check, ChevronRight, FileDown, Link, ListChecks, Plus, Printer, RefreshCw, RotateCcw, Save, TriangleAlert, Undo2 } from 'lucide-react';
import type { Zadanie } from '@strzemie/zadania';
import { powiadom } from '../api/powiadomienia.tsx';
import { skopiujLink } from '../api/link.ts';
import { ZPaskami } from '../powloka/Paski.tsx';
import { useProjekt } from '../stan/projekt.ts';
import { Dymek, KRESKA, POLE, Przycisk, Przyciski } from '../ui/index.tsx';
import { ZnakObciazenia, ZnakZadania, type Znak } from '../ui/znaki.tsx';
import { Dane } from './Dane.tsx';
import { noweZadanie, zmienWzor } from '@strzemie/edycja/zadanie';
import { InnaWersja } from './InnaWersja.tsx';
import { Kartki } from './Kartki.tsx';
import { Klucz } from './Klucz.tsx';
import { KlopotZPamiecia, KLOPOT_PROWADZACEGO } from './KlopotZPamiecia.tsx';
import type { Postep } from './licz.ts';
import { ileBelek, ileZmiennych, odpadajace } from './opis.ts';
import { Pytania } from './Pytania.tsx';
import { dlaStudenta, pokazStart, rozdaneInaczej, rozdano, useZadania, wrocDoRozdanego, wszyscyMajaTeDane, zapiszPlikDlaStudentow, zapiszPlikProwadzacego, zmienZadanie, type Krok, type RozdaneInaczej, type Ukladane } from './stan.ts';
import { usePonawiane } from './usePonawiane.ts';
import css from './zadania.module.css';

/** Od tytułu i zapisu wyniki nie zależą, więc ich zmiana niczego nie liczy od nowa. */
function useDoLiczenia(z: Zadanie): Zadanie {
  const { element, wzor, parametry, dane, dopuszczalne, pytania, typoweBledy, ziarno } = z;
  // Reszta pól nie zmienia wyników.
  return useMemo(() => z, [element, wzor, parametry, dane, dopuszczalne, pytania, typoweBledy, ziarno]);
}

export function Ukladanie({ u }: { u: Ukladane }) {
  const { zadanie, od, ile } = u;
  const krok = useZadania((s) => s.krok);
  const [druk, ustawDruk] = useState(false);
  const doLiczenia = useDoLiczenia(zadanie);
  const zlecenie = useMemo(() => ({ zadanie: doLiczenia, od, ile, podglad: true }), [doLiczenia, od, ile]);
  const { liczone, aktualne, nieudane, ponow } = usePonawiane(zlecenie);
  const postep = liczone?.postep ?? null;
  // Klucz i kartki nie mogą pokazać belek sprzed zmiany, a przykłady i liczba mogą poczekać na nowe.
  const klucz = aktualne ? postep?.klucz ?? null : null;
  const wszystkie = Object.keys(zadanie.parametry).length;
  const rozdawanie = (
    <>
      <KlopotZPamiecia slowa={KLOPOT_PROWADZACEGO} />
      <Rozdane u={u} />
      <Przyciski>
        <Przycisk znak={Printer} wariant="glowny" disabled={wszystkie === 0 || nieudane || postep?.roznych.ile === 0} onClick={() => { rozdano(); ustawDruk(true); }}>Drukuj kartki i klucz</Przycisk>
        <Dymek tresc="Jeden dla całej grupy. Każdy wpisuje w nim swój numer z listy.">
          <Przycisk znak={Link} disabled={wszystkie === 0} onClick={() => { void skopiujLink('zadanie', dlaStudenta(zadanie)); rozdano(); }}>Skopiuj link</Przycisk>
        </Dymek>
        <Dymek tresc="To samo co link, w pliku dla studentów.">
          <Przycisk znak={FileDown} disabled={wszystkie === 0} onClick={() => { zapiszPlikDlaStudentow(u); rozdano(); }}>Pobierz plik</Przycisk>
        </Dymek>
      </Przyciski>
      <p>Kto ma program, ten ma też wynik. Ocenę rozstrzyga rozmowa.</p>
      <Przyciski>
        <BelkaZEkranu zadanie={zadanie} />
        <Dymek tresc="Plik dla Ciebie, z całym układem zadania. Za rok otworzysz go i rozdasz dalsze numery."><Przycisk znak={Save} onClick={() => zapiszPlikProwadzacego(u)}>Zapisz zadanie</Przycisk></Dymek>
        <Przycisk znak={ZnakZadania} onClick={pokazStart}>Inne zadania</Przycisk>
      </Przyciski>
    </>
  );
  return (
    <ZPaskami strona srodek="dokument" kolumna={(
      <div className={css.kolumna}>
        {nieudane && wszystkie > 0 ? <NieUdaloSie onPonow={ponow} /> : <Odpowiedz zmiennych={wszystkie} postep={postep} />}
        <Tytul tytul={zadanie.tytul} />
        <Czesci krok={krok} u={u} />
        {rozdawanie}
      </div>
    )}
    >
      {/* Każda część zaczyna się od góry, a nie tam, gdzie przewinięto poprzednią. */}
      <div key={krok} className={css.arkusz}>
        {krok === 'dane' ? <Dane zadanie={zadanie} policzone={liczone && postep && { zadanie: liczone.zlecenie.zadanie, probka: postep.probka }} /> : null}
        {krok === 'pytania' ? <Pytania zadanie={zadanie} postep={postep} /> : null}
        {krok === 'klucz' ? <Klucz u={u} klucz={klucz} postep={postep} nieudane={nieudane} /> : null}
      </div>
      {druk && klucz?.length ? <Kartki zadanie={zadanie} warianty={klucz} onZamknij={() => ustawDruk(false)} /> : null}
      <InnaWersja u={u} />
    </ZPaskami>
  );
}

const OSTRZEZENIE: Record<RozdaneInaczej, { readonly zdanie: string; readonly przycisk: ReactNode }> = {
  'nikt nie ma tych danych': { zdanie: 'Rozdane numery mają teraz inne dane.', przycisk: <Przycisk znak={Undo2} onClick={wrocDoRozdanego}>Wróć do rozdanych</Przycisk> },
  'część ma inne dane': { zdanie: 'Część osób może mieć pod tymi numerami inne dane.', przycisk: <Przycisk znak={Check} onClick={wszyscyMajaTeDane}>Wszyscy mają te dane</Przycisk> },
};

export function Rozdane({ u }: { readonly u: Ukladane }) {
  const ktore = useMemo(() => rozdaneInaczej(u), [u]);

  if (ktore === null) return null;
  const { zdanie, przycisk } = OSTRZEZENIE[ktore];

  return (
    <div className={css.uwaga}>
      <p><TriangleAlert size={16} aria-hidden />{zdanie}</p>
      <Przyciski>{przycisk}</Przyciski>
    </div>
  );
}

/** Pusty tytuł nie trafia do zadania, po wyjściu z pola wraca ostatni poprawny. */
function Tytul({ tytul }: { tytul: string }) {
  const [tekst, ustaw] = useState(tytul);
  const [ostatni, zapamietaj] = useState(tytul);

  if (tytul !== ostatni) {
    zapamietaj(tytul);
    ustaw(tytul);
  }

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

const NieUdaloSie = ({ onPonow }: { readonly onPonow: () => void }) => (
  <div className={css.odpowiedz} role="alert">
    <h1 className={css.zdanie}>Nie udało się policzyć belek</h1>
    <Przyciski><Przycisk znak={RotateCcw} onClick={onPonow}>Spróbuj jeszcze raz</Przycisk></Przyciski>
  </div>
);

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
