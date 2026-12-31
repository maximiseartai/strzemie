/** Student: jego belka, dane do policzenia i miejsce na wyniki. Program odpowiada przy każdej liczbie, ale sam żadnej nie podaje. */
import { useCallback, useMemo, useState } from 'react';
import { ArrowLeft, Box, Check, CircleAlert, Printer, RotateCcw, X } from 'lucide-react';
import { NAJWYZSZY_NUMER, odciskBelki, sprawdzarka, wielkosciZadania, type Ocena, type Pole, type Wariant, type Zadanie } from '@strzemie/zadania';
import { otworzPrzyklad } from '../api/zapis.ts';
import { Symbol, Tekst } from '../obliczenia/Tekst.tsx';
import { ZPaskami } from '../powloka/Paski.tsx';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { Przycisk, Przyciski, Pusto } from '../ui/index.tsx';
import { zmienne } from '@strzemie/edycja/zadanie';
import { faktyBelki } from './karta.ts';
import { Kartki } from './Kartki.tsx';
import { symbolWielkosci, wielkoscZ, zdanieOceny } from './opis.ts';
import { KlopotZPamiecia, KLOPOT_STUDENTA } from './KlopotZPamiecia.tsx';
import { jakoLiczby, jestDoInnejBelki, wpisaneDla } from './odpowiedzi.ts';
import { Podpis, PustaLiczba, szerokoscNapisu } from './pola.tsx';
import { Rysunek } from './Rysunek.tsx';
import { odpowiedz, pokazStart, wrocDoUkladania, zmienNumer, type Rozwiazywane } from './stan.ts';
import { usePonawiane } from './usePonawiane.ts';
import css from './zadania.module.css';

export function Rozwiazywanie({ r }: { r: Rozwiazywane }) {
  const { zadanie, numer } = r;
  const zlecenie = useMemo(() => (numer === null ? null : { zadanie, od: numer, ile: 1, podglad: false }), [zadanie, numer]);
  const { liczone, aktualne, nieudane, ponow } = usePonawiane(zlecenie);
  const klucz = aktualne ? liczone?.postep?.klucz : undefined;
  const wariant = klucz?.[0] ?? null;
  const nieMa = numer !== null && klucz !== undefined && klucz !== null && wariant === null;
  const ocen = useMemo(() => wariant && sprawdzarka(zadanie, wariant), [zadanie, wariant]);
  const belka = useMemo(() => wariant && odciskBelki(wariant.dane), [wariant]);
  const wpisane = useMemo(() => wpisaneDla(r.odpowiedzi, numer), [r.odpowiedzi, numer]);
  const doPoprzednich = useMemo(() => new Set(wpisane.filter((o) => jestDoInnejBelki(o, belka)).map((o) => o.wielkosc)), [wpisane, belka]);
  const oceny = useMemo(() => ocen?.(jakoLiczby(wpisane.filter((o) => !doPoprzednich.has(o.wielkosc)))) ?? {}, [ocen, wpisane, doPoprzednich]);
  const znakZadania = r.podglad ? {} : { zadanieOdProwadzacego: true as const };
  const [druk, ustawDruk] = useState(false);
  const wyniki = wariant ? (
    <>
      <Odpowiedzi zadanie={zadanie} odpowiedzi={jakoLiczby(wpisane)} oceny={oceny} doPoprzednich={doPoprzednich} onWpisz={(wielkosc, wartosc) => odpowiedz({ wielkosc, wartosc, belka })} />
      <Przyciski>
        <Przycisk znak={Printer} onClick={() => ustawDruk(true)}>Drukuj kartkę</Przycisk>
        <Przycisk znak={Box} onClick={() => void otworzPrzyklad({ ...wariant.dane, nazwa: `${zadanie.tytul.slice(0, 100)}, numer ${numer}`, ...znakZadania })}>Pokaż w programie, z wynikami</Przycisk>
      </Przyciski>
    </>
  ) : null;
  return (
    <ZPaskami strona srodek="dokument" kolumna={(
      <div className={css.kolumna}>
        <div className={css.odpowiedz} role="status"><h1 className={css.zdanie}><Symbol>{doPoprzednich.size > 0 ? 'Twoja belka ma teraz inne dane' : naglowek(zadanie, numer, oceny)}</Symbol></h1></div>
        <div className={css.wierszZapisu}><span>Numer na liście</span><PustaLiczba nazwa="Numer na liście" calkowita wartosc={numer} min={1} max={NAJWYZSZY_NUMER} onZmiana={zmienNumer} /></div>
        <KlopotZPamiecia slowa={KLOPOT_STUDENTA} />
        {wyniki}
        <Przyciski>{r.podglad ? <Przycisk znak={ArrowLeft} onClick={wrocDoUkladania}>Wróć do układania</Przycisk> : <Przycisk znak={X} onClick={pokazStart}>Zamknij zadanie</Przycisk>}</Przyciski>
      </div>
    )}
    >
      <div className={css.arkusz}>
        {wariant ? <BelkaStudenta zadanie={zadanie} w={wariant} /> : nieudane ? <Pusto przyciski={<Przycisk znak={RotateCcw} onClick={ponow}>Spróbuj jeszcze raz</Przycisk>}>Nie udało się policzyć tej belki.</Pusto> : <Pusto>{nieMa ? 'Tego numeru nie ma w zadaniu. Sprawdź go na liście.' : numer === null ? 'Tu pojawi się belka z danymi dla tego numeru.' : 'Szukam belki.'}</Pusto>}
      </div>
      {druk && wariant ? <Kartki zadanie={zadanie} warianty={[wariant]} dlaStudenta onZamknij={() => ustawDruk(false)} /> : null}
    </ZPaskami>
  );
}

const zla = (o: Ocena | undefined): boolean => o !== undefined && o.rodzaj !== 'dobrze' && o.rodzaj !== 'dalej';

function naglowek(zadanie: Zadanie, numer: number | null, oceny: Readonly<Record<string, Ocena>>): string {
  if (numer === null) return 'Wpisz swój numer z listy';
  const pierwsza = zadanie.pytania.find((p) => zla(oceny[p.wielkosc]));
  const wielkosc = pierwsza && wielkosciZadania(zadanie).find((w) => w.id === pierwsza.wielkosc);
  if (wielkosc) return `Pierwsza pomyłka jest w ${symbolWielkosci(wielkosc, zadanie)}`;
  const ile = Object.keys(oceny).length;
  if (ile === 0) return `Belka numer ${numer}`;
  if (ile === zadanie.pytania.length) return 'Wszystko się zgadza';
  return `Na razie dobrze: ${ile} z ${zadanie.pytania.length}`;
}

interface PropsOdpowiedzi {
  readonly zadanie: Zadanie;
  readonly odpowiedzi: Readonly<Record<string, number>>;
  readonly oceny: Readonly<Record<string, Ocena>>;
  readonly doPoprzednich: ReadonlySet<string>;
  readonly onWpisz: (wielkosc: string, wartosc: number | null) => void;
}

function Odpowiedzi({ zadanie, odpowiedzi, oceny, doPoprzednich, onWpisz }: PropsOdpowiedzi) {
  const wielkosci = useMemo(() => wielkoscZ(zadanie), [zadanie]);
  const symbol = (id: string) => symbolWielkosci(wielkosci(id), zadanie);
  return (
    <ol className={css.odpowiedzi} aria-label="Twoje liczby" data-pola="">
      {zadanie.pytania.map(({ wielkosc }) => {
        const w = wielkosci(wielkosc);
        const ocena = oceny[wielkosc];
        const id = `ocena-${wielkosc}`;
        return (
          <li key={wielkosc}>
            <div className={css.wierszZapisu}>
              <b><Symbol>{symbol(wielkosc)}</Symbol></b>
              <PustaLiczba nazwa={w.nazwa} jednostka={w.jednostka} wartosc={odpowiedzi[wielkosc] ?? null} opisujeJe={id} onZmiana={(v) => onWpisz(wielkosc, v)} />
            </div>
            <p className={css.opisWielkosci}>{w.nazwa}</p>
            <p id={id} className={css.ocena} role="status" data-zla={doPoprzednich.has(wielkosc) || zla(ocena) || undefined}>
              {doPoprzednich.has(wielkosc) ? <><CircleAlert size={16} aria-hidden /><span>Ta liczba jest do poprzednich danych.</span></> : null}
              {ocena ? <>{zla(ocena) ? <CircleAlert size={16} aria-hidden /> : <Check size={16} aria-hidden />}<span><Tekst>{zdanieOceny(ocena, symbol)}</Tekst></span></> : null}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

function BelkaStudenta({ zadanie, w }: { zadanie: Zadanie; w: Wariant }) {
  const [ref, szerokosc] = useSzerokosc(700);
  return (
    <>
      <h2>{zadanie.tytul}</h2>
      <section ref={ref} aria-label="Belka"><BelkaZDanymi zadanie={zadanie} w={w} szerokosc={szerokosc} /></section>
    </>
  );
}

/** Rysunek i dane, tak samo na ekranie i na kartce. */
export function BelkaZDanymi({ zadanie, w, szerokosc }: { zadanie: Zadanie; w: Wariant; szerokosc: number }) {
  const z = useMemo(() => zmienne(zadanie), [zadanie]);
  const { wybor } = z;
  const szerokoscPodpisu = useCallback((pole: Pole | null, nazwa: string) => szerokoscNapisu(pole, nazwa, pole ? wybor[pole.id] : undefined), [wybor]);
  const fakty = useMemo(() => faktyBelki(zadanie, w, z), [zadanie, w, z]);
  return (
    <>
      <Rysunek projekt={w.dane} szerokosc={szerokosc} rozmiar="zwykly" opis={`Belka numer ${w.numer}`} szerokoscPodpisu={szerokoscPodpisu} podpis={(pole, nazwa) => <Podpis pole={pole} nazwa={nazwa} symbol={pole ? wybor[pole.id] : undefined} />} />
      <dl className={css.fakty}>
        {fakty.map((f) => <div key={f.nazwa} data-wlasne={f.wlasny ? '' : undefined}><dt>{f.nazwa}</dt><dd><Tekst>{f.tresc}</Tekst></dd></div>)}
      </dl>
    </>
  );
}
