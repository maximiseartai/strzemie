/** Nagłówek: strony, nazwa projektu, stan obciążenia, historia i projekty. */
import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { Menu } from '@base-ui/react/menu';
import { Select } from '@base-ui/react/select';
import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { Check, ChevronsUpDown, Ellipsis, FolderOpen, Library, Printer, Redo2, Undo2 } from 'lucide-react';
import type { IdStanu } from '@strzemie/silnik';
import { jestZapisany, otworzOkno, otworzPrzyklady, useZapis, zapisz } from '../api/zapis.ts';
import { cofnij, ponow, useProjekt, zakonczGest, zmienProjekt } from '../stan/projekt.ts';
import { useWidok, type Strona, type WidokBelki } from '../stan/widok.ts';
import { Dymek, Przycisk } from '../ui/index.tsx';
import { useZapytanie } from '../ui/kursor.tsx';
import { SKROT } from './skroty.ts';
import { useUklad } from './uklad.ts';
import css from './naglowek.module.css';

const STRONY: readonly { wartosc: Strona; etykieta: string }[] = [
  { wartosc: 'belka', etykieta: 'Belka' },
  { wartosc: 'algorytm', etykieta: 'Szybki algorytm' },
  { wartosc: 'sprawdzenie', etykieta: 'Sprawdzenie' },
];

const STANY: readonly { wartosc: IdStanu; etykieta: string; opis: string }[] = [
  { wartosc: 'teraz', etykieta: 'Jak położone', opis: 'Obciążenia dokładnie tak, jak leżą na belce, bez współczynników.' },
  { wartosc: 'sgn', etykieta: 'Obliczeniowe', opis: 'Obciążenia powiększone współczynnikami bezpieczeństwa. Z nimi porównujemy nośność.' },
  { wartosc: 'charakterystyczna', etykieta: 'Charakterystyczne', opis: 'Największe obciążenia w normalnym użytkowaniu, zdarzają się rzadko.' },
  { wartosc: 'quasiStala', etykieta: 'Quasi-stałe', opis: 'Obciążenia obecne przez większość czasu. Od nich zależą rysy i ugięcie po latach.' },
];

const zmienStan = (stan: IdStanu): void => useWidok.setState({ stan });

export default function Naglowek({ onNotka }: { onNotka: () => void }) {
  const waski = useZapytanie('(max-width: 899px)');
  const telefon = useUklad() === 'telefon';
  const strona = useWidok((s) => s.strona);
  if (waski) {
    return (
      <header className={css.naglowek}>
        {telefon ? <NazwaProjektu /> : <div className={css.projekt}><NazwaProjektu /><StanZapisu /></div>}
        {strona === 'belka' ? <ListaStanow /> : null}
        <Cofanie bezPonow={telefon} />
        <Wiecej onNotka={onNotka} />
      </header>
    );
  }
  return (
    <header className={css.naglowek}>
      <div className={css.marka}><img src="/znak.svg" alt="" width={24} height={24} />Strzemię</div>
      <nav className={css.strony} aria-label="Strony">
        {STRONY.map((s) => (
          <button key={s.wartosc} type="button" aria-current={s.wartosc === strona ? 'page' : undefined} onClick={() => useWidok.setState({ strona: s.wartosc })}>
            {s.etykieta}
          </button>
        ))}
      </nav>
      <div className={css.projekt}>
        <NazwaProjektu />
        <StanZapisu />
      </div>
      {strona === 'belka' ? <><SegmentyStanow /><ListaStanow /></> : null}
      <div className={css.akcje}>
        <Cofanie />
        <AkcjaZNazwa nazwa="Przykłady" opis="Przykładowe belki" ikona={<Library size={16} aria-hidden />} onClick={otworzPrzyklady} />
        <AkcjaZNazwa nazwa="Projekty" ikona={<FolderOpen size={16} aria-hidden />} onClick={otworzOkno} />
        <AkcjaZNazwa nazwa="Notka" opis="Notka do druku" ikona={<Printer size={16} aria-hidden />} onClick={onNotka} />
      </div>
    </header>
  );
}

/** Nazwa zmienia się w miejscu. Pusta nazwa nie trafia do projektu, po wyjściu z pola wraca ostatnia poprawna. */
function NazwaProjektu() {
  const nazwa = useProjekt((s) => s.projekt.nazwa);
  const [pisana, ustaw] = useState<string | null>(null);
  const tekst = pisana ?? nazwa;
  const klawisz = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' && useProjekt.getState().gest === 'nazwa') cofnij();
    if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
  };
  return (
    <span className={css.nazwa} data-tekst={tekst}>
      <input
        aria-label="Nazwa projektu"
        title={nazwa}
        value={tekst}
        size={1}
        maxLength={120}
        autoComplete="off"
        spellCheck={false}
        onKeyDown={klawisz}
        onChange={(e) => {
          const nowa = e.target.value;
          ustaw(nowa);
          if (nowa.trim() !== '') zmienProjekt((p) => ({ ...p, nazwa: nowa }), 'nazwa');
        }}
        onBlur={() => {
          ustaw(null);
          zakonczGest();
        }}
      />
    </span>
  );
}

/** Jedyne miejsce, które mówi o zapisie i o braku serwera. */
function StanZapisu() {
  const zapisany = useProjekt(jestZapisany);
  const zapisuje = useZapis((s) => s.zapisuje);
  const brakSerwera = useZapis((s) => s.brakSerwera);
  if (brakSerwera) {
    return (
      <Dymek tresc="Serwer nie odpowiada. Pracuj dalej: zmiany zostają w tej przeglądarce, a kopię możesz zapisać do pliku w oknie Projekty.">
        <button type="button" className={css.zapis} data-stan="brak" onClick={otworzOkno}>Zapis tylko lokalny</button>
      </Dymek>
    );
  }
  if (zapisuje || zapisany) return <span className={css.zapis}>{zapisuje ? 'Zapisuję' : 'Zapisano'}</span>;
  return (
    <Dymek tresc={`Zapisz projekt (${SKROT.zapisz})`}>
      <button type="button" className={css.zapis} onClick={() => void zapisz()}>Zapisz</button>
    </Dymek>
  );
}

function SegmentyStanow() {
  const stan = useWidok((s) => s.stan);
  return (
    <ToggleGroup
      aria-label="Które obciążenia pokazać" className={css.segmenty} value={[stan]}
      onValueChange={([nowy]) => { if (nowy) zmienStan(nowy as IdStanu); }}
    >
      {STANY.map((s) => (
        <Dymek key={s.wartosc} tresc={s.opis}>
          <Toggle value={s.wartosc} className={css.segment}>{s.etykieta}</Toggle>
        </Dymek>
      ))}
    </ToggleGroup>
  );
}

/** Ten sam wybór w wąskim oknie. Wyjaśnienia stoją od razu na liście, bo na dotyku nie ma dymków. */
function ListaStanow() {
  const stan = useWidok((s) => s.stan);
  return (
    <Select.Root items={STANY.map((s) => ({ value: s.wartosc, label: s.etykieta }))} value={stan} onValueChange={(s) => { if (s) zmienStan(s); }}>
      <Select.Trigger className={css.lista} aria-label="Które obciążenia pokazać">
        <Select.Value />
        <ChevronsUpDown size={14} aria-hidden />
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner className={css.warstwa} sideOffset={4} alignItemWithTrigger={false} align="end">
          <Select.Popup className={css.rozwijane}>
            {STANY.map((s) => (
              <Select.Item key={s.wartosc} value={s.wartosc} className={css.stan}>
                <Select.ItemIndicator className={css.wybrany}><Check size={14} strokeWidth={2.5} aria-hidden /></Select.ItemIndicator>
                <Select.ItemText className={css.stanNazwa}>{s.etykieta}</Select.ItemText>
                <span className={css.stanOpis}>{s.opis}</span>
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}

function Cofanie({ bezPonow = false }: { bezPonow?: boolean }) {
  const moznaCofnac = useProjekt((s) => s.przeszlosc.length > 0);
  const moznaPonowic = useProjekt((s) => s.przyszlosc.length > 0);
  return (
    <>
      <Przycisk wariant="cichy" ikona={`Cofnij (${SKROT.cofnij})`} disabled={!moznaCofnac} focusableWhenDisabled onClick={cofnij}><Undo2 size={16} aria-hidden /></Przycisk>
      {bezPonow ? null : (
        <Przycisk wariant="cichy" ikona={`Ponów (${SKROT.ponow})`} disabled={!moznaPonowic} focusableWhenDisabled onClick={ponow}><Redo2 size={16} aria-hidden /></Przycisk>
      )}
    </>
  );
}

function AkcjaZNazwa({ nazwa, opis = nazwa, ikona, onClick }: { nazwa: string; opis?: string; ikona: ReactNode; onClick: () => void }) {
  return (
    <Dymek tresc={opis}>
      <button type="button" className={css.akcja} aria-label={opis} onClick={onClick}>{ikona}<span>{nazwa}</span></button>
    </Dymek>
  );
}

const WIDOKI_W_MENU: readonly { wartosc: WidokBelki; etykieta: string }[] = [
  { wartosc: 'proba', etykieta: 'Próba do zniszczenia' },
  { wartosc: 'obliczenia', etykieta: 'Obliczenia' },
];

function Wiecej({ onNotka }: { onNotka: () => void }) {
  const strona = useWidok((s) => s.strona);
  const widok = useWidok((s) => s.widok);
  const zapisany = useProjekt(jestZapisany);
  const moznaPonowic = useProjekt((s) => s.przyszlosc.length > 0);
  const pozycja = (tekst: ReactNode, onClick: () => void, wybrana = false, disabled = false) => (
    <Menu.Item className={css.pozycja} onClick={onClick} disabled={disabled} {...(wybrana ? { 'aria-current': 'page' } : {})}>
      {tekst}{wybrana ? <Check size={14} strokeWidth={2.5} aria-hidden /> : null}
    </Menu.Item>
  );
  return (
    <Menu.Root>
      <Menu.Trigger render={<Przycisk wariant="cichy" aria-label="Więcej"><Ellipsis size={18} aria-hidden /></Przycisk>} />
      <Menu.Portal>
        <Menu.Positioner className={css.warstwa} sideOffset={4} align="end">
          <Menu.Popup className={css.rozwijane}>
            {pozycja('Belka', () => useWidok.setState({ strona: 'belka' }), strona === 'belka' && widok !== 'proba' && widok !== 'obliczenia')}
            {WIDOKI_W_MENU.map((w) => (
              <span key={w.wartosc}>{pozycja(w.etykieta, () => useWidok.setState({ strona: 'belka', widok: w.wartosc }), strona === 'belka' && widok === w.wartosc)}</span>
            ))}
            {STRONY.slice(1).map((s) => (
              <span key={s.wartosc}>{pozycja(s.etykieta, () => useWidok.setState({ strona: s.wartosc }), strona === s.wartosc)}</span>
            ))}
            <Menu.Separator className={css.kreska} />
            {pozycja('Ponów', ponow, false, !moznaPonowic)}
            {pozycja('Zapisz projekt', () => void zapisz(), false, zapisany)}
            {pozycja('Projekty', otworzOkno)}
            {pozycja('Przykładowe belki', otworzPrzyklady)}
            {pozycja('Notka do druku', onNotka)}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
