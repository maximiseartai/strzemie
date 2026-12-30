/** Nagłówek: nazwa projektu, zakładki, cofanie i jedno menu. */
import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { Menu } from '@base-ui/react/menu';
import { ChevronDown, Redo2, Undo2 } from 'lucide-react';
import { jestZapisany, nowaBelka, otworzOkno, otworzPrzyklady, useZapis } from '../api/zapis.ts';
import { otworzPorownanie } from '../porownanie/index.tsx';
import { cofnij, ponow, useProjekt, zakonczGest, zmienProjekt } from '../stan/projekt.ts';
import { otworzSpecjaliste, useWidok, type WidokBelki } from '../stan/widok.ts';
import { Dymek, NAKLADKA, Przycisk } from '../ui/index.tsx';
import { SKROT } from './skroty.ts';
import { useUklad } from './uklad.ts';
import { STRONY, WIDOKI } from './widoki.ts';
import css from './naglowek.module.css';

export default function Naglowek({ onNotka }: { onNotka: () => void }) {
  const telefon = useUklad() === 'telefon';
  return (
    <header className={css.naglowek}>
      <div className={css.projekt}><NazwaProjektu /><StanZapisu /></div>
      {telefon ? null : <Zakladki />}
      <div className={css.akcje}><Cofanie /><MenuGlowne onNotka={onNotka} /></div>
    </header>
  );
}

const ZAKLADKI: readonly { id: WidokBelki; nazwa: string }[] = [{ id: '3d', nazwa: '3D' }, ...WIDOKI.filter((w) => !w.pusty)];

/** Zawsze te same i w tym samym miejscu, także na stronach z menu, więc do belki wraca się wszędzie tak samo. Na telefonie stoją na dole ekranu, pod kciukiem. */
export function Zakladki() {
  const widok = useWidok((s) => (s.strona === 'belka' ? s.widok : null));
  const strona = useWidok((s) => STRONY.find((q) => q.id === s.strona)?.nazwa);
  return (
    <nav className={css.zakladki} aria-label="Widok">
      {ZAKLADKI.map((w) => (
        <button key={w.id} type="button" aria-current={w.id === widok ? 'page' : undefined} onClick={() => useWidok.setState({ strona: 'belka', widok: w.id })}>
          {w.nazwa}
        </button>
      ))}
      {strona ? <span className={css.strona} aria-current="page">{strona}</span> : null}
    </nav>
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

/** Zapis dzieje się sam, więc widać tylko jego stan, i to dopiero wtedy, gdy jest co zapisywać. */
function StanZapisu() {
  const nietkniety = useProjekt((s) => s.zrodlo === null && s.przeszlosc.length === 0);
  const zapisany = useProjekt(jestZapisany);
  const { brakSerwera, odrzucony } = useZapis();
  if (brakSerwera) {
    return (
      <Dymek tresc="Serwer nie odpowiada. Pracuj dalej: zmiany zostają w tej przeglądarce, a kopię możesz zapisać do pliku w oknie Projekty.">
        <button type="button" className={css.zapis} data-stan="brak" onClick={otworzOkno}>Zapis tylko lokalny</button>
      </Dymek>
    );
  }
  return nietkniety ? null : <span className={css.zapis}>{zapisany ? 'Zapisano' : odrzucony ? 'Nie zapisano' : 'Zapisuję'}</span>;
}

/** Przyciski mają stałe miejsce, ale widać je dopiero wtedy, gdy jest co cofnąć. */
function Cofanie() {
  const moznaCofnac = useProjekt((s) => s.przeszlosc.length > 0);
  const moznaPonowic = useProjekt((s) => s.przyszlosc.length > 0);
  return (
    <>
      <span className={css.zmiana} data-widoczna={moznaPonowic || undefined}>
        <Przycisk ikona={`Ponów (${SKROT.ponow})`} onClick={ponow}><Redo2 size={16} aria-hidden /></Przycisk>
      </span>
      <span className={css.zmiana} data-widoczna={moznaCofnac || undefined}>
        <Przycisk ikona={`Cofnij (${SKROT.cofnij})`} onClick={cofnij}><Undo2 size={16} aria-hidden /></Przycisk>
      </span>
    </>
  );
}

/** Najpierw belki, potem to, co można zrobić z tą jedną, na końcu rzeczy o programie. */
function MenuGlowne({ onNotka }: { onNotka: () => void }) {
  const zmieniona = useProjekt((s) => s.przeszlosc.length > 0);
  const pozycja = (tekst: ReactNode, onClick: () => void) => <Menu.Item className={NAKLADKA.pozycja} onClick={onClick}>{tekst}</Menu.Item>;
  const strony = (oProgramie: boolean) => STRONY.filter((s) => !s.pusty && Boolean(s.oProgramie) === oProgramie).map((s) => (
    <Menu.Item key={s.id} className={NAKLADKA.pozycja} onClick={() => useWidok.setState({ strona: s.id })}>{s.nazwa}</Menu.Item>
  ));
  return (
    <Menu.Root>
      <Menu.Trigger render={<Przycisk wariant="rozwija">Menu<ChevronDown size={16} aria-hidden /></Przycisk>} />
      <Menu.Portal>
        <Menu.Positioner className={NAKLADKA.warstwa} positionMethod="fixed" sideOffset={4} align="end">
          <Menu.Popup className={NAKLADKA.menu}>
            {pozycja('Nowa belka', () => void nowaBelka())}
            {pozycja('Projekty', otworzOkno)}
            {pozycja('Przykładowe belki', otworzPrzyklady)}
            <Menu.Separator className={NAKLADKA.przerwa} />
            {strony(false)}
            {pozycja('Notka do druku', onNotka)}
            {pozycja('Dla specjalisty', otworzSpecjaliste)}
            {zmieniona ? pozycja('Porównaj z belką sprzed zmian', () => otworzPorownanie('zmiana')) : null}
            <Menu.Separator className={NAKLADKA.przerwa} />
            {strony(true)}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
