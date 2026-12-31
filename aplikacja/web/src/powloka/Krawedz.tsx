/**
 * Krawędź paska: ciągnie się ją myszą, palcem albo strzałkami. Pasek trzyma się swojego minimum, a poniżej jego połowy znika i wraca w tym samym ruchu.
 */
import type { KeyboardEvent, PointerEvent } from 'react';
import { useWidok, zamknijPanel, type Panel } from '../stan/widok.ts';
import { Dymek } from '../ui/index.tsx';
import { REM } from '../ui/rem.ts';
import { gest } from '../ui/gest.ts';
import { najwiecej, ustawWymiar, useOknoPaskow, usePaski, useWymiaryPaskow, ZAKRES, znika, type IdPaska } from './uklad.ts';
import css from './paski.module.css';

const NAZWA: Record<IdPaska, string> = { lewy: 'Szerokość danych', prawy: 'Szerokość szczegółów', dol: 'Wysokość szczegółów' };
/** W którą stronę ruszyć krawędź, żeby pasek urósł. */
const ROSNIE: Record<IdPaska, 1 | -1> = { lewy: 1, prawy: -1, dol: -1 };
const KROK = 16;
const DUZY_KROK = 64;

/** Zakładka, która była w pasku, zanim krawędź go schowała. Powrót w tym samym ruchu ją przywraca. */
let ostatnia: Panel = 'widok';

function schowaj(id: IdPaska, tak: boolean): void {
  const { lewySchowany, panel } = useWidok.getState();
  if (id === 'lewy') {
    if (lewySchowany !== tak) useWidok.setState({ lewySchowany: tak });
  } else if (tak && panel !== null) {
    ostatnia = panel;
    zamknijPanel();
  } else if (!tak && panel === null) useWidok.setState({ panel: ostatnia });
}

/** `przycisk` to przycisk na górze, który ten pasek przywraca. Dostaje fokus, gdy krawędź znika razem z paskiem. */
export function Krawedz({ id, sterowany, przycisk }: { id: IdPaska; sterowany: string; przycisk: string }) {
  const wybrane = usePaski((s) => s.wybrane);
  const wReku = usePaski((s) => s.wReku === id);
  const okno = useOknoPaskow();
  const teraz = useWymiaryPaskow()[id];
  const pozioma = id === 'dol';
  const [min, max] = [ZAKRES[id].najmniej * REM, najwiecej(id, wybrane, okno) * REM];
  const ustaw = (px: number) => ustawWymiar(id, Math.min(px, max) / REM);

  const chwyc = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !e.isPrimary) return;
    const krawedz = e.currentTarget;
    const palec = e.pointerId;
    const miejsce = (q: { clientX: number; clientY: number }) => (pozioma ? q.clientY : q.clientX);
    const poczatek = miejsce(e);
    let ruszona = false;
    const ruch = (q: globalThis.PointerEvent) => {
      if (q.pointerId !== palec || (!ruszona && miejsce(q) === poczatek)) return;
      ruszona = true;
      const chciana = teraz + (miejsce(q) - poczatek) * ROSNIE[id];
      const zniknie = znika(id, chciana / REM);
      usePaski.setState({ idzie: chciana >= min });
      schowaj(id, zniknie);
      // Schowany pasek wraca później do szerokości sprzed ciągnięcia, a nie do minimum, przez które przeszedł.
      ustaw(zniknie ? teraz : chciana);
    };
    const koniec = (q: globalThis.PointerEvent) => {
      if (q.pointerId !== palec) return;
      window.removeEventListener('pointermove', ruch);
      window.removeEventListener('pointerup', koniec);
      window.removeEventListener('pointercancel', koniec);
      usePaski.setState({ wReku: null, idzie: false });
    };
    // Schowany pasek przestaje dostawać zdarzenia, a ten sam ruch ma go przywrócić. Dlatego słucha okno.
    window.addEventListener('pointermove', ruch);
    window.addEventListener('pointerup', koniec);
    window.addEventListener('pointercancel', koniec);
    krawedz.setPointerCapture(palec);
    usePaski.setState({ wReku: id });
  };

  const klawisz = (e: KeyboardEvent<HTMLDivElement>) => {
    const krok = (e.shiftKey ? DUZY_KROK : KROK) * ROSNIE[id];
    const [wstecz, naprzod] = pozioma ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
    if (e.key === naprzod) ustaw(teraz + krok);
    else if (e.key === wstecz) ustaw(teraz - krok);
    else if (e.key === 'Home') ustaw(min);
    else if (e.key === 'End') ustaw(max);
    else if (e.key === 'Enter') {
      schowaj(id, true);
      document.getElementById(przycisk)?.focus();
    } else return;
    e.preventDefault();
  };

  return (
    <Dymek tresc={`Przeciągnij, żeby zmienić ${pozioma ? 'wysokość' : 'szerokość'}`} strona={pozioma ? 'top' : id === 'lewy' ? 'right' : 'left'}>
      <div
        ref={gest} className={css.krawedz} data-pasek={id} data-w-reku={wReku || undefined} role="separator" tabIndex={0} aria-label={NAZWA[id]} aria-controls={sterowany}
        aria-orientation={pozioma ? 'horizontal' : 'vertical'} aria-valuemin={min} aria-valuemax={Math.round(max)} aria-valuenow={teraz} aria-valuetext={`${teraz} pikseli`}
        onPointerDown={chwyc} onKeyDown={klawisz} onDoubleClick={() => ustawWymiar(id, ZAKRES[id].domyslnie)}
        // Bez tego dwuklik zaznacza tekst obok, a następne ciągnięcie przeglądarka bierze za przenoszenie zaznaczenia i przerywa.
        onMouseDown={(e) => e.preventDefault()}
      />
    </Dymek>
  );
}

/** Sama belka: chowa oba paski naraz, a drugi raz przywraca to, co stało. */
let przedSchowaniem: { lewySchowany: boolean; panel: Panel | null } | null = null;
export function przelaczOba(): void {
  const { lewySchowany, panel } = useWidok.getState();
  if (!lewySchowany || panel !== null) {
    przedSchowaniem = { lewySchowany, panel };
    zamknijPanel();
    useWidok.setState({ lewySchowany: true });
  } else useWidok.setState(przedSchowaniem ?? { lewySchowany: false });
}
