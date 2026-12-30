/** Wszystkie sprawdzenia belki, każde z pełnym tokiem obliczeń. */
import { useEffect, useRef, useState } from 'react';
import { Accordion } from '@base-ui/react/accordion';
import { Switch } from '@base-ui/react/switch';
import { ChevronDown, CircleAlert, CircleCheck, CircleX, Crosshair, Minus, type LucideIcon } from 'lucide-react';
import type { Sprawdzenie, StatusSprawdzenia } from '@strzemie/silnik';
import { wykorzystanie, zJednostka } from '../format.ts';
import { analizaProjektu, useAnaliza } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { przypnijX, useWidok } from '../stan/widok.ts';
import { Przycisk, Segmenty } from '../ui/index.tsx';
import { NIE_SPRAWDZANE } from './nieSprawdzane.ts';
import { Slad } from './Slad.tsx';
import { relacja, zapiszPare } from './zapis.ts';
import css from './obliczenia.module.css';

const GRUPY: readonly { id: Sprawdzenie['grupa']; nazwa: string }[] = [
  { id: 'nosnosc', nazwa: 'Nośność' },
  { id: 'uzytkowalnosc', nazwa: 'Użytkowalność' },
  { id: 'konstrukcja', nazwa: 'Konstrukcja' },
];

const STATUSY: Record<StatusSprawdzenia, { ikona: LucideIcon; slowo: string }> = {
  spelnione: { ikona: CircleCheck, slowo: 'Spełnione' },
  blisko: { ikona: CircleAlert, slowo: 'Na granicy' },
  przekroczone: { ikona: CircleX, slowo: 'Przekroczone' },
  nieDotyczy: { ikona: Minus, slowo: 'Nie dotyczy' },
};

type Filtr = 'wszystkie' | 'uwaga';
const wymagaUwagi = (s: Sprawdzenie): boolean => s.status === 'przekroczone' || s.status === 'blisko';

export default function Obliczenia() {
  const wynik = useAnaliza();
  const [filtr, ustawFiltr] = useState<Filtr>('wszystkie');
  const [nauka, ustawNauke] = useState(false);
  const { otwarte, zmienOtwarte, lista } = useOtwarte();

  if (!wynik.ok) {
    return (
      <div className={css.arkusz}>
        <div className={css.komunikat} role="status">
          {wynik.uwagi.map((u) => <p key={u.pole + u.tresc}>{u.tresc}</p>)}
        </div>
      </div>
    );
  }
  const { sprawdzenia } = wynik.analiza;
  const widoczne = filtr === 'uwaga' ? sprawdzenia.filter(wymagaUwagi) : sprawdzenia;
  return (
    <div className={css.arkusz} ref={lista}>
      <h2 className="tylko-czytnik">Obliczenia</h2>
      <div className={css.pasek}>
        <Segmenty
          nazwa="Które sprawdzenia pokazać"
          wartosc={filtr}
          opcje={[{ wartosc: 'wszystkie', etykieta: 'Wszystkie' }, { wartosc: 'uwaga', etykieta: 'Przekroczone i na granicy' }]}
          onZmiana={ustawFiltr}
        />
        <label className={css.przelacznik}>
          <Switch.Root checked={nauka} onCheckedChange={ustawNauke} className={css.tor}><Switch.Thumb className={css.galka} /></Switch.Root>
          Krok po kroku
        </label>
      </div>
      <Accordion.Root multiple value={otwarte} onValueChange={zmienOtwarte}>
        {GRUPY.map((g) => {
          const wGrupie = widoczne.filter((s) => s.grupa === g.id);
          if (wGrupie.length === 0) return null;
          return (
            <section key={g.id} className={css.grupa}>
              <h3 className={css.tytulGrupy}>{g.nazwa}</h3>
              {wGrupie.map((s) => <Pozycja key={s.id} s={s} nauka={nauka} />)}
            </section>
          );
        })}
      </Accordion.Root>
      {widoczne.length === 0 ? <p className={css.pustyFiltr}><CircleCheck size={16} aria-hidden /> Żaden warunek nie jest przekroczony ani na granicy.</p> : null}
      <details className={css.nieSprawdzane}>
        <summary>Czego program nie sprawdza</summary>
        <dl>
          {NIE_SPRAWDZANE.map((n) => <div key={n.nazwa}><dt>{n.nazwa}</dt><dd>{n.opis}</dd></div>)}
        </dl>
      </details>
    </div>
  );
}

function Pozycja({ s, nauka }: { s: Sprawdzenie; nauka: boolean }) {
  const { ikona: Ikona, slowo } = STATUSY[s.status];
  const para = zapiszPare(s.wartosc, s.granica, s.jednostka);
  const dotyczy = s.status !== 'nieDotyczy';
  // Opis przekroczonego warunku mówi, co zmienić, więc widać go bez otwierania.
  const naWierzchu = s.status === 'przekroczone';
  return (
    <Accordion.Item value={s.id} className={css.pozycja} data-status={s.status} data-sprawdzenie={s.id}>
      <Accordion.Header render={<h4 />}>
        <Accordion.Trigger className={css.naglowek}>
          <Ikona size={18} className={css.ikona} aria-hidden />
          <span className={css.nazwa}>{s.nazwa}</span>
          {naWierzchu ? <span className={css.opis}>{s.opis} <span className={css.punkt}>{s.punkt}</span></span> : null}
          <span className={css.porownanie}>{dotyczy ? <>{para.wartosc} <i>{relacja(s.wartosc, s.granica, s.warunek)}</i> {para.granica}</> : null}</span>
          <span className={css.wykorzystanie}>
            <span className="tylko-czytnik">{slowo}, </span>
            {dotyczy ? wykorzystanie(s.wytezenie) : slowo}
            {dotyczy ? <span className={css.miernik}><span style={{ transform: `scaleX(${Number.isFinite(s.wytezenie) ? Math.min(Math.max(s.wytezenie, 0), 1) : 0})` }} /></span> : null}
          </span>
          <ChevronDown size={16} className={css.strzalka} aria-hidden />
        </Accordion.Trigger>
      </Accordion.Header>
      <Accordion.Panel className={css.rozwiniecie}>
        <div className={css.tresc}>
          {naWierzchu ? null : <p className={css.podstawa}>{s.opis} <span className={css.punkt}>{s.punkt}</span></p>}
          {s.x === null ? null : (
            <div className={css.miejsce}>
              <Przycisk wariant="cichy" onClick={() => przypnijX(s.x)}>
                <Crosshair size={14} aria-hidden /> Pokaż na belce, x = {zJednostka(s.x, 'polozenie')}
              </Przycisk>
            </div>
          )}
          <Slad id={s.id} nauka={nauka} />
        </div>
      </Accordion.Panel>
    </Accordion.Item>
  );
}

function miarodajne(): string | null {
  const wynik = analizaProjektu(useProjekt.getState().projekt);
  if (!wynik.ok) return null;
  return wynik.analiza.sprawdzenia.reduce<Sprawdzenie | null>(
    (m, s) => (s.status !== 'nieDotyczy' && s.wytezenie > (m?.wytezenie ?? 0) ? s : m), null)?.id ?? null;
}

/**
 * Sprawdzenie miarodajne wybieramy raz, przy wejściu. Gdyby lista szła za nim na bieżąco,
 * przeciąganie obciążenia zamykałoby ślad, na który użytkownik patrzy.
 */
function useOtwarte() {
  const [otwarte, ustaw] = useState<string[]>(() => {
    const id = useWidok.getState().sprawdzenie ?? miarodajne();
    return id === null ? [] : [id];
  });
  const lista = useRef<HTMLDivElement>(null);
  const wskazane = useWidok((s) => s.sprawdzenie);
  // Identyfikator, który ten widok sam wpisał do stanu. Tylko wskazanie z zewnątrz ma przewijać listę.
  const wlasne = useRef<string | null>(null);

  useEffect(() => {
    if (wskazane === null || wskazane === wlasne.current) return;
    ustaw((o) => (o.includes(wskazane) ? o : [...o, wskazane]));
    lista.current?.querySelector(`[data-sprawdzenie="${CSS.escape(wskazane)}"]`)?.scrollIntoView({ block: 'start' });
  }, [wskazane]);

  const zmienOtwarte = (nowe: string[]) => {
    const dodane = nowe.find((id) => !otwarte.includes(id)) ?? nowe.at(-1) ?? null;
    wlasne.current = dodane;
    ustaw(nowe);
    useWidok.setState({ sprawdzenie: dodane });
  };
  return { otwarte, zmienOtwarte, lista };
}
