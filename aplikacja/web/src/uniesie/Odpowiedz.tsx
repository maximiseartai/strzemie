/** Jedna liczba, a pod nią to, co ją ogranicza. Reszta otwiera się po kliknięciu w liczbę. */
import { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown, Pencil, Plus, Weight } from 'lucide-react';
import type { OdpowiedzObciazenia, Projekt, Uniesie } from '@strzemie/silnik';
import { LIMITY } from '../dane/edycja.ts';
import { Tekst } from '../obliczenia/Tekst.tsx';
import { przyczyna } from '../powloka/dzialania.ts';
import { PrzyciskPropozycji } from '../prety/Propozycje.tsx';
import { zastosuj } from '../prety/zastosuj.ts';
import { useWidok, zaznacz } from '../stan/widok.ts';
import { Przycisk } from '../ui/index.tsx';
import { Zwijane } from '../ui/Zwijane.tsx';
import { poPorazce } from '../stan/porazka.ts';
import type { WynikUniesie, ZadanieUniesie } from './licz.ts';
import { doProjektu, NAZWA_OBCIAZENIA } from './wstaw.ts';
import { useUniesie } from './stan.ts';
import { Szczegoly } from './Szczegoly.tsx';
import css from './uniesie.module.css';
import type { Gotowe } from './usePraca.ts';
import { coDecyduje, doSprawdzenia, masa, przeszkadzaDzis, tylkoZagiete, wDol, zapisIlosci, zdanieSkoku, zdanieUzytkowania } from './zdania.ts';

interface Props {
  projekt: Projekt;
  zadanie: ZadanieUniesie | null;
  gotowe: Gotowe<'uniesie'> | null;
}

export default function Odpowiedz({ projekt, zadanie, gotowe }: Props) {
  return (
    <section className={css.odpowiedz} aria-label="Odpowiedź">
      <Ogloszenie tekst={gotowe?.wynik && gotowe.zadanie === zadanie ? tytul(gotowe.wynik, zadanie) : null} />
      {!zadanie ? <h1 className={css.zdanie}>Jak szeroki pas stropu niesie ta belka?</h1>
        : !gotowe ? null
          : gotowe.wynik ? <Wynik projekt={projekt} zadanie={gotowe.zadanie} wynik={gotowe.wynik} aktualny={gotowe.zadanie === zadanie} />
            : <><h1 className={css.zdanie} data-zle>Nie udało się tego policzyć</h1>{gotowe.nieudane ? <p>{poPorazce(gotowe.nieudane, 'Każda zmiana belki albo pytania liczy to od nowa.')}</p> : null}</>}
    </section>
  );
}

function Wynik({ projekt, zadanie, wynik, aktualny }: { projekt: Projekt; zadanie: ZadanieUniesie; wynik: WynikUniesie; aktualny: boolean }) {
  const { glowna: o, prawdopodobnie } = wynik;
  const naglowek = tytul(wynik, zadanie);
  // Zmiana w projekcie zdążyła już odświeżyć ekran, a zdania opisują belkę, dla której powstał wynik.
  const p = zadanie.projekt;
  const szczegoly = <Szczegoly projekt={p} zadanie={zadanie} wynik={wynik} />;
  switch (o.rodzaj) {
    case 'uniesie': {
      const nic = wDol(o) === 0;
      return (
        <Zdanie tresc={nic ? naglowek : <>{naglowek.slice(0, -zapisIlosci(o).length)}<span className={css.liczba}>{zapisIlosci(o)}</span></>} szczegoly={szczegoly}>
          {nic ? null : <p className={css.masa}>{masa(o, zadanie.pytanie.pochodzenie.rodzaj === 'uzytkowe')}</p>}
          {prawdopodobnie ? <p>{zdaniePrawdopodobne(prawdopodobnie)}</p> : null}
          <p>Decyduje <Tekst>{coDecyduje(o.decyduje, p)}</Tekst>.{tylkoZagiete(o) ? ' Pod warunkiem, że pręty są zagięte w podporze.' : ''}</p>
          <Dopisek tekst={o.skok ? zdanieSkoku(o) : null} />
          <Dopisek tekst={zdanieUzytkowania(wynik.uzytkowanie, o)} />
          {nic ? null : (
            <Przycisk
              znak={Plus} wariant="glowny" disabled={projekt.obciazenia.length >= LIMITY.obciazenia}
              onClick={() => { if (aktualny) wstaw(o, zadanie); }}
            >
              Wstaw do belki
            </Przycisk>
          )}
        </Zdanie>
      );
    }
    case 'nieUniesieObecnego': {
      const s = o.decyduje.sprawdzenie;
      const tylkoPrzeszkadza = s.grupa === 'uzytkowalnosc';
      const niepewne = prawdopodobnie !== null && prawdopodobnie.rodzaj !== 'nieUniesieObecnego';
      return (
        <Zdanie zle={!niepewne} tresc={naglowek} szczegoly={szczegoly}>
          {niepewne ? <p>{zdaniePrawdopodobne(prawdopodobnie)}</p> : null}
          <p>{niepewne ? 'W najgorszym razie nie wytrzyma już dziś: ' : null}<Tekst>{niepewne ? coDecyduje(o.decyduje, p) : przyczyna(s, p)}</Tekst>.</p>
          {tylkoPrzeszkadza ? <Przycisk znak={Weight} wariant="glowny" onClick={() => useUniesie.setState({ zUgieciem: false })}>Policz samą nośność</Przycisk>
            : niepewne ? null : <PrzyciskPropozycji wariant="glowny" />}
        </Zdanie>
      );
    }
    case 'bezGranicy':
      return (
        <Zdanie tresc={naglowek} szczegoly={szczegoly}>
          <p>Obciążenie idzie w tym miejscu prosto w podporę. Sprawdź, ile uniesie to, na czym belka leży.</p>
        </Zdanie>
      );
    case 'nieDaSiePoliczyc':
      return (
        <Zdanie zle tresc={naglowek} szczegoly={null}>
          <p><Tekst>{o.zdanie}</Tekst></p>
          <Przycisk znak={Pencil} wariant="glowny" onClick={() => useWidok.setState({ strona: 'belka', widok: '3d' })}>Popraw belkę</Przycisk>
        </Zdanie>
      );
    default:
      return o satisfies never;
  }
}

function tytul({ glowna: o, prawdopodobnie }: WynikUniesie, { niewiadome }: ZadanieUniesie): string {
  switch (o.rodzaj) {
    case 'uniesie': return wDol(o) === 0 ? 'Nic więcej już nie uniesie' : `${prawdopodobnie ? 'Ostrożnie licząc, uniesie' : 'Uniesie jeszcze'} ${zapisIlosci(o)}`;
    case 'nieUniesieObecnego':
      if (prawdopodobnie && prawdopodobnie.rodzaj !== 'nieUniesieObecnego') return `Najpierw sprawdź ${doSprawdzenia(niewiadome)}`;
      return o.decyduje.sprawdzenie.grupa === 'uzytkowalnosc' ? `Już dziś ${przeszkadzaDzis(o.decyduje.sprawdzenie)}` : 'Nie uniesie nawet tego, co już na niej jest';
    case 'bezGranicy': return 'Belka tego nie poczuje';
    case 'nieDaSiePoliczyc': return 'Nie da się policzyć';
    default: return o satisfies never;
  }
}

/** Podczas przeciągania liczba zmienia się kilkanaście razy na sekundę. Czytnik ekranu dostaje dopiero tę, na której użytkownik się zatrzymał. */
const ZATRZYMANIE_MS = 600;

function Ogloszenie({ tekst }: { tekst: string | null }) {
  const [ogloszony, oglos] = useState('');
  useEffect(() => {
    if (tekst === null) return;
    const zegar = setTimeout(() => oglos(tekst), ZATRZYMANIE_MS);
    return () => clearTimeout(zegar);
  }, [tekst]);
  return <p role="status" className="tylko-czytnik">{ogloszony}</p>;
}

const Dopisek = ({ tekst }: { tekst: string | null }) => (tekst ? <p>{tekst}</p> : null);

/** Zdanie w największym rozmiarze otwiera szczegóły, tak samo jak odpowiedź przy belce. */
function Zdanie({ tresc, zle = false, szczegoly, children }: { tresc: ReactNode; zle?: boolean; szczegoly: ReactNode; children: ReactNode }) {
  return (
    <Zwijane.Calosc>
      <h1 className={css.zdanie} data-zle={zle || undefined}>
        {szczegoly ? <Zwijane.Naglowek>{tresc}<ChevronDown size={20} aria-label="Pokaż szczegóły" /></Zwijane.Naglowek> : tresc}
      </h1>
      <div className={css.powod}>{children}</div>
      <Zwijane.Tresc>{szczegoly}</Zwijane.Tresc>
    </Zwijane.Calosc>
  );
}

function zdaniePrawdopodobne(o: OdpowiedzObciazenia): string {
  switch (o.rodzaj) {
    case 'uniesie': return `Prawdopodobnie uniesie ${zapisIlosci(o)}, jeśli jest taka jak w\u00a0danych.`;
    case 'nieUniesieObecnego': return 'Prawdopodobnie też nie, nawet jeśli jest taka jak w danych.';
    case 'bezGranicy':
    case 'nieDaSiePoliczyc': return o.zdanie;
    default: return o satisfies never;
  }
}

/** Wynik trafia do belki i od razu widać tam skutek. */
function wstaw(o: Uniesie, { pytanie }: ZadanieUniesie): void {
  const nowe = doProjektu(o, pytanie);
  zastosuj((p) => ({ ...p, obciazenia: [...p.obciazenia, nowe] }), `Dodano: ${NAZWA_OBCIAZENIA[pytanie.pochodzenie.rodzaj].toLocaleLowerCase('pl')}, ${zapisIlosci(o)}`);
  useWidok.setState({ strona: 'belka', widok: '3d' });
  zaznacz({ rodzaj: 'obciazenie', id: nowe.id });
}
