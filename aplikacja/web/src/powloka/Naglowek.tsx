/** Góra ekranu w trzech grupach: która to belka, na co patrzę i co mogę z tym zrobić. Na telefonie widoki stoją na dole, pod kciukiem. */
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { Menu } from '@base-ui/react/menu';
import {
  BookmarkPlus, CircleAlert, CircleCheck, CloudOff, Eye, FileText, FolderOpen, GitCompare, LayoutGrid, Link, Pencil, Plus, Printer, Redo2, Undo2, X,
} from 'lucide-react';
import { ZnakKonstrukcji } from '../ui/znaki.tsx';
import {
  cofnijNaEkranie, jestBelka, jestUkladem, useDokument, useNaEkraniePowierzchnia, useNaEkranieStrop, useNaEkranieUklad, zakoncz, zmienNazwe,
} from '../stan/dokument.ts';
import { MA_AGENTA } from '../agent/wlacz.ts';
import {
  BRAK, czekaZLinku, jestZapisany, nowaBelka, otworzOkno, otworzPrzyklady, skopiujLinkDoBelki, useZapis, zapisz,
} from '../api/zapis.ts';
import type { PowodBraku } from '../api/klient.ts';
import { otworzPorownanie } from '../porownanie/index.tsx';
import { useKrotka } from '../stan/krotka.ts';
import { jestSamaBelkaStalowa, jestSamymSlupem, useSlupNaEkranie, useUklad as useKonstrukcja } from '../stan/uklad.ts';
import { otworzZakladke, pokazPanel, useWidok, zamknijPanel } from '../stan/widok.ts';
import { useJestKomplet, useJestRysunek } from '../stan/rysunek.ts';
import { useWydruk } from '../stan/wydruk.ts';
import { maCoBronic } from '../obrona/wejscie.ts';
import { slowa } from '@strzemie/edycja/slowa';
import { Dymek, KRESKA, NAKLADKA, Przycisk } from '../ui/index.tsx';
import { LewyPasekOtwarty, LewyPasekSchowany, PrawyPasekOtwarty, PrawyPasekSchowany, ZnakPretow, type Znak } from '../ui/znaki.tsx';
import { historia, useHistoria } from './historia.ts';
import { KrotkaOdpowiedz } from './Odpowiedz.tsx';
import { LEWY, PRAWY, PRZYCISK_LEWEGO, PRZYCISK_PRAWEGO } from './Paski.tsx';
import { przelaczLewy, SKROT } from './skroty.ts';
import { useUklad } from './uklad.ts';
import { STRONY, zakladkiNaEkranie } from './widoki.ts';
import css from './naglowek.module.css';

/** Na ekranie jest rysunek całości, a nie jedna belka: konstrukcja z prętów, strop, ściana albo płyta. */
function useCalosc(): boolean {
  const [konstrukcja, strop, powierzchnia] = [useNaEkranieUklad(), useNaEkranieStrop(), useNaEkraniePowierzchnia()];
  return konstrukcja || strop || powierzchnia;
}

interface Wydruki {
  onNotka: () => void;
  onRysunek: () => void;
  onKomplet: () => void;
}

export default function Naglowek(wydruki: Wydruki) {
  const { onNotka } = wydruki;
  const maRysunki = [useJestRysunek(), useJestKomplet()].includes(true);
  const telefon = useUklad() === 'telefon';
  const { ponow: moznaPonowic, cofnij: moznaCofnac } = useHistoria();
  const wydruk = useWydruk();
  // Zanim ktoś wybierze, co policzy, nie ma czego oglądać, cofać ani drukować.
  if (useWidok((s) => s.strona === 'nowa')) return <header className={css.naglowek}><div className={css.grupa}><Belka nowa /></div><span /></header>;
  if (telefon) {
    return (
      <header className={css.naglowek}>
        <div className={css.grupa}><Belka {...(wydruk === null ? {} : { wydruki })} /><StanZapisu /></div>
        {/* Ponów dochodzi z lewej, więc cofanie zostaje pod palcem. */}
        <div className={css.grupa}>{moznaPonowic ? <Ponow /> : null}{moznaCofnac || moznaPonowic ? <Cofnij /> : null}<PrzelacznikPrawego telefon /></div>
      </header>
    );
  }
  return (
    <header className={css.naglowek}>
      <div className={css.grupa}><PrzelacznikLewego /><Belka /><ObokNazwy /></div>
      <Zakladki />
      <div className={css.grupa}>
        <Cofnij /><Ponow />
        {wydruk === null ? null : wydruk !== 'notka' && !maRysunki ? <Przycisk wariant="cichy" znak={Printer} aria-label="Drukuj" onClick={onNotka}><span className={css.slowo}>Drukuj</span></Przycisk> : <Menu.Root>
          <Menu.Trigger render={<Przycisk wariant="cichy" znak={Printer} rozwija aria-label="Drukuj"><span className={css.slowo}>Drukuj</span></Przycisk>} />
          <Rozwiniete align="end"><DoDruku {...wydruki} /></Rozwiniete>
        </Menu.Root>}
        <PrzelacznikPrawego />
      </div>
    </header>
  );
}

// ---------------------------------------------------------------- widoki

/** Cztery widoki belki, zawsze w tym samym miejscu. Strona z menu nie jest żadnym z nich, a jej nazwa i powrót stoją w lewym pasku. */
export function Zakladki() {
  const widok = useWidok((s) => (s.strona === 'belka' ? s.widok : null));
  const [konstrukcja, strop, powierzchnia] = [useNaEkranieUklad(), useNaEkranieStrop(), useNaEkraniePowierzchnia()];
  const co = powierzchnia ? 'powierzchnia' : strop ? 'strop' : konstrukcja ? 'konstrukcja' : 'belka';
  useKonstrukcja(() => zakladkiNaEkranie(co).map((z) => z.id).join());
  return (
    <nav className={css.zakladki} aria-label="Widok">
      {zakladkiNaEkranie(co).map(({ id, nazwa, znak: Znak }, i) => (
        <Dymek key={id} tresc={`Klawisze ${SKROT.widok}${i + 1}`}>
          <button type="button" aria-current={id === widok ? 'page' : undefined} onClick={() => otworzZakladke(id)}>
            <Znak strokeWidth={KRESKA} />{nazwa}
          </button>
        </Dymek>
      ))}
    </nav>
  );
}

// ---------------------------------------------------------------- która to belka

/** Nazwa otwiera menu, a zmienia się w miejscu po wyborze „Zmień nazwę”. Z `wydruki` menu ma też wydruki, bo na telefonie nie mają osobnego miejsca. */
function Belka({ wydruki, nowa = false }: { wydruki?: Wydruki; nowa?: boolean }) {
  const nazwaDokumentu = useDokument((d) => d.tresc.nazwa);
  const nazwa = nowa ? 'Nowa konstrukcja' : nazwaDokumentu;
  const konstrukcja = useDokument((d) => !jestBelka(d.tresc));
  const zPretow = useDokument((d) => jestUkladem(d.tresc));
  const zelbetowa = useDokument((d) => jestUkladem(d.tresc) && maCoBronic(d.tresc));
  const dopelniacz = useDokument((d) => (jestUkladem(d.tresc) && jestSamymSlupem(d.tresc) ? 'słupa' : jestUkladem(d.tresc) && jestSamaBelkaStalowa(d.tresc) ? 'belki' : slowa(d.tresc).dopelniacz));
  // „Znajdź belkę” i porównanie z innym wynikiem liczą belkę, która stoi sama, a porównanie wersji stawia obok siebie dwie takie belki. Konstrukcja z prętów jeszcze go nie ma.
  const zmieniona = useDokument((d) => d.zmieniony) && !konstrukcja;
  const [zmiana, ustawZmiane] = useState(false);
  const pole = useRef<HTMLInputElement>(null);
  return (
    <span className={css.belka}>
      <Menu.Root>
        <Menu.Trigger render={<Przycisk wariant="cichy" znak={null} rozwija title={nazwa}><span className={css.nazwa}>{nazwa}</span></Przycisk>} />
        <Rozwiniete align="start" pole={pole}>
          <Pozycja znak={Plus} onClick={() => void nowaBelka()}>Nowa belka</Pozycja>
          {nowa ? null : <Pozycja znak={ZnakKonstrukcji} onClick={() => useWidok.setState({ strona: 'nowa' })}>Nowa konstrukcja</Pozycja>}
          {konstrukcja ? null : <PozycjaStrony id="znajdz" />}
          <PozycjaStrony id="klocki" />
          <Pozycja znak={FolderOpen} onClick={otworzOkno}>Projekty</Pozycja>
          <Pozycja znak={LayoutGrid} onClick={otworzPrzyklady}>Przykładowe belki</Pozycja>
          <PozycjaStrony id="robot" />
          {zPretow && !nowa ? <PozycjaStrony id="wymiana" /> : null}
          {zelbetowa && !nowa ? <PozycjaStrony id="obrona" /> : null}
          {konstrukcja || nowa ? null : <PozycjaStrony id="roznica" />}
          {zmieniona && !nowa ? <Pozycja znak={GitCompare} onClick={() => otworzPorownanie('zmiana')}>Porównaj ze stanem sprzed zmian</Pozycja> : null}
          {nowa ? null : <><Pozycja znak={Pencil} onClick={() => ustawZmiane(true)}>Zmień nazwę</Pozycja><Pozycja znak={Link} onClick={() => void skopiujLinkDoBelki()}>Skopiuj link do {dopelniacz}</Pozycja></>}
          {wydruki ? <><Menu.Separator className={NAKLADKA.przerwa} /><DoDruku {...wydruki} /></> : null}
          <Menu.Separator className={NAKLADKA.przerwa} />
          <Menu.Group>
            <Menu.GroupLabel className={NAKLADKA.tytul}>Na studiach</Menu.GroupLabel>
            <PozycjaStrony id="przemieszczenia" /><PozycjaStrony id="tensor" /><PozycjaStrony id="nacisk" /><PozycjaStrony id="zadania" />
          </Menu.Group>
          <Menu.Separator className={NAKLADKA.przerwa} />
          <Menu.Group>
            <Menu.GroupLabel className={NAKLADKA.tytul}>O programie</Menu.GroupLabel>
            {MA_AGENTA ? <PozycjaStrony id="agent" /> : null}<PozycjaStrony id="sprawdzenie" /><PozycjaStrony id="algorytm" />
          </Menu.Group>
        </Rozwiniete>
      </Menu.Root>
      {zmiana ? <PoleNazwy ref={pole} onKoniec={() => ustawZmiane(false)} /> : null}
    </span>
  );
}

/** Pusta nazwa nie trafia do projektu, po wyjściu z pola wraca ostatnia poprawna. */
function PoleNazwy({ ref, onKoniec }: { ref: RefObject<HTMLInputElement | null>; onKoniec: () => void }) {
  const poczatkowa = useDokument((d) => d.tresc.nazwa);
  const [tekst, ustaw] = useState(poczatkowa);
  const [zmieniana, ustawZmieniana] = useState(false);
  useLayoutEffect(() => { ref.current!.select(); }, [ref]);
  const klawisz = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' && zmieniana) cofnijNaEkranie();
    if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
  };
  return (
    <input
      ref={ref} className={css.pole} aria-label="Nazwa belki" value={tekst} maxLength={120} autoComplete="off" spellCheck={false} onKeyDown={klawisz}
      onChange={(e) => {
        const nowa = e.target.value;
        ustaw(nowa);
        if (nowa.trim() === '') return;
        ustawZmieniana(true);
        zmienNazwe(nowa);
      }}
      onBlur={() => {
        zakoncz();
        onKoniec();
      }}
    />
  );
}

/** Przy schowanym lewym pasku stoi tu krótka odpowiedź, a poza tym stan zapisu. */
function ObokNazwy() {
  const schowany = useWidok((s) => s.lewySchowany);
  const konstrukcja = useCalosc();
  const krotka = useKrotka();
  if (!schowany || (konstrukcja && krotka.tekst === null)) return <StanZapisu />;
  const odpowiedz = (tekst: string, zle: boolean) => (
    <span className={css.odpowiedz} data-zle={zle || undefined}><Przycisk znak={zle ? CircleAlert : CircleCheck} title={tekst} onClick={przelaczLewy}><span>{tekst}</span></Przycisk></span>
  );
  return krotka.tekst === null ? <KrotkaOdpowiedz>{odpowiedz}</KrotkaOdpowiedz> : odpowiedz(krotka.tekst, krotka.zle);
}

const CO_DALEJ: Record<PowodBraku, string> = {
  serwer: 'Pracuj dalej: zmiany zostają w tej przeglądarce, a kopię możesz zapisać do pliku w oknie Projekty.',
  pamiec: 'Zanim zamkniesz kartę, zapisz belkę do pliku w oknie Projekty.',
  miejsce: 'W oknie Projekty zapisz tę belkę do pliku albo usuń niepotrzebne.',
};

/** Zapis dzieje się sam, więc widać tylko jego stan, i to dopiero wtedy, gdy jest co zapisywać. Tylko belka z linku czeka, aż ktoś ją weźmie. */
function StanZapisu() {
  const nietkniety = useDokument((d) => d.zrodlo === null && !d.zmieniony);
  const zapisany = useDokument(jestZapisany);
  const { brak, odrzucony } = useZapis();
  const obca = useDokument(czekaZLinku);
  if (brak) {
    const nazwa = brak === 'serwer' ? 'Zapis tylko lokalny' : 'Bez zapisu';
    return (
      <Dymek tresc={`${BRAK[brak]} ${CO_DALEJ[brak]}`}>
        <Przycisk wariant="cichy" znak={CloudOff} aria-label={nazwa} onClick={otworzOkno}><span className={css.slowo}>{nazwa}</span></Przycisk>
      </Dymek>
    );
  }
  if (obca) return <Przycisk znak={BookmarkPlus} aria-label="Zapisz u siebie" onClick={() => void zapisz(true)}><span>Zapisz<span className={css.slowo}> u siebie</span></span></Przycisk>;
  return nietkniety ? null : <span className={css.zapis} data-stan={!zapisany && odrzucony ? 'odrzucony' : undefined}>{zapisany ? 'Zapisano' : odrzucony ? 'Nie zapisano' : 'Zapisuję'}</span>;
}

// ---------------------------------------------------------------- co mogę zrobić

const Cofnij = () => <Przycisk znak={Undo2} ikona={`Cofnij (${SKROT.cofnij})`} disabled={!useHistoria().cofnij} onClick={() => historia().cofnij()} />;
const Ponow = () => <Przycisk znak={Redo2} ikona={`Ponów (${SKROT.ponow})`} disabled={!useHistoria().ponow} onClick={() => historia().ponow()} />;

function PrzelacznikLewego() {
  const schowany = useWidok((s) => s.lewySchowany);
  return (
    <Przycisk
      id={PRZYCISK_LEWEGO} wariant="cichy" znak={schowany ? LewyPasekSchowany : LewyPasekOtwarty} ikona={schowany ? 'Pokaż dane ([)' : 'Schowaj dane ([)'}
      aria-expanded={!schowany} aria-controls={LEWY} onClick={przelaczLewy}
    />
  );
}

/** Mówi, co zrobi. Miejsce na dłuższe słowo jest zarezerwowane, więc nic obok nie skacze. */
function PrzelacznikPrawego({ telefon = false }: { telefon?: boolean }) {
  // Na telefonie strona z menu zajmuje cały ekran, więc paska wtedy nie widać.
  const otwarty = useWidok((s) => s.panel !== null && !(telefon && s.strona !== 'belka'));
  const konstrukcja = useCalosc();
  const slup = useSlupNaEkranie() !== null;
  const strop = useNaEkranieStrop();
  const znak = telefon ? (otwarty ? X : Eye) : otwarty ? PrawyPasekOtwarty : PrawyPasekSchowany;
  return (
    <Dymek tresc={otwarty ? 'Schowaj (])' : strop ? 'Siatka (])' : slup ? 'Kolory, siatka i norma (])' : konstrukcja ? 'Kolory, wykresy i siatka (])' : 'Kolory, kamera, przekrój i norma (])'}>
      <Przycisk id={PRZYCISK_PRAWEGO} wariant="cichy" znak={znak} aria-label={otwarty ? 'Schowaj' : 'Widok'} aria-expanded={otwarty} aria-controls={PRAWY} onClick={otwarty ? zamknijPanel : () => pokazPanel('widok')}>
        <span className={css.przelacznik}>{otwarty ? 'Schowaj' : 'Widok'}</span>
      </Przycisk>
    </Dymek>
  );
}

// ---------------------------------------------------------------- menu

function DoDruku({ onNotka, onRysunek, onKomplet }: Wydruki) {
  const komplet = useJestKomplet() ? <Pozycja znak={ZnakPretow} onClick={onKomplet}>Rysunki zbrojenia</Pozycja> : null;
  const rysunek = useJestRysunek() ? <Pozycja znak={ZnakPretow} onClick={onRysunek}>Rysunek zbrojenia</Pozycja> : null;

  if (useWydruk() !== 'notka') return <><Pozycja znak={FileText} onClick={onNotka}>Opis obliczeń</Pozycja>{rysunek}{komplet}</>;

  return <><Pozycja znak={FileText} onClick={onNotka}>Notka z obliczeniami</Pozycja>{rysunek ?? <PozycjaStrony id="prety" />}</>;
}

function PozycjaStrony({ id }: { id: (typeof STRONY)[number]['id'] }) {
  const { nazwa, znak } = STRONY.find((s) => s.id === id)!;
  return <Pozycja znak={znak} onClick={() => useWidok.setState({ strona: id })}>{nazwa}</Pozycja>;
}

const Pozycja = ({ znak: Znak, onClick, children }: { znak: Znak; onClick: () => void; children: ReactNode }) => (
  <Menu.Item className={NAKLADKA.pozycja} onClick={onClick}><Znak strokeWidth={KRESKA} />{children}</Menu.Item>
);

/**
 * Zamknięte menu oddaje fokus przyciskowi, chyba że właśnie otworzyło `pole` albo okno. Inaczej Esc trafiałby pod okno, a nie w nie.
 * Menu znika przez chwilę, więc kto w tym czasie zaczął pisać gdzie indziej, zostaje tam, gdzie jest.
 */
function Rozwiniete({ align, pole, children }: { align: 'start' | 'end'; pole?: RefObject<HTMLInputElement | null>; children: ReactNode }) {
  const poZamknieciu = () => {
    if (pole?.current) return pole.current;
    const teraz = document.activeElement;
    const poszedlDalej = teraz !== null && teraz !== document.body && teraz.closest('[role="menu"]') === null;
    return !poszedlDalej && document.querySelector('[role="dialog"]') === null;
  };
  return (
    <Menu.Portal>
      <Menu.Positioner className={NAKLADKA.warstwa} positionMethod="fixed" sideOffset={4} align={align}>
        <Menu.Popup className={NAKLADKA.menu} finalFocus={poZamknieciu}>{children}</Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  );
}
