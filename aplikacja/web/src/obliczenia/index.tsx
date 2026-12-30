/** Wszystkie sprawdzenia, które dotyczą tej belki, każde z pełnym tokiem obliczeń. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Accordion } from '@base-ui/react/accordion';
import { ChevronDown } from 'lucide-react';
import type { Sprawdzenie } from '@strzemie/silnik';
import { NAZWA_STANU, wykorzystanie, zJednostka } from '../format.ts';
import { useAnaliza } from '../stan/analiza.ts';
import { otworzPrzekroj, useWidok } from '../stan/widok.ts';
import { Przycisk } from '../ui/index.tsx';
import { Slad } from './Slad.tsx';
import { relacja, zapiszPare } from './zapis.ts';
import css from './obliczenia.module.css';

/** Kolejność grup. Nowa grupa w silniku wymaga tu nazwy, a pokazuje się dopiero wtedy, gdy dotyczy belki. */
const NAZWA_GRUPY: Record<Sprawdzenie['grupa'], string> = { nosnosc: 'Nośność', uzytkowalnosc: 'Użytkowanie', konstrukcja: 'Warunki konstrukcyjne' };
const GRUPY = Object.keys(NAZWA_GRUPY) as Sprawdzenie['grupa'][];

export default function Obliczenia() {
  const wynik = useAnaliza();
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
  const dotycza = wynik.analiza.sprawdzenia.filter((s) => s.status !== 'nieDotyczy');
  return (
    <div className={css.arkusz} ref={lista}>
      <h2 className="tylko-czytnik">Obliczenia</h2>
      <Accordion.Root multiple value={otwarte} onValueChange={zmienOtwarte}>
        {GRUPY.map((g) => {
          const wGrupie = dotycza.filter((s) => s.grupa === g);
          if (wGrupie.length === 0) return null;
          const pozycje = wGrupie.map((s) => <Pozycja key={s.id} s={s} nauka={nauka} onNauka={ustawNauke} />);
          if (g === 'konstrukcja') {
            const pokaz = wGrupie.some((s) => s.status === 'przekroczone' || otwarte.includes(s.id));
            return <Zwiniete key={g} nazwa={NAZWA_GRUPY[g]} pokaz={pokaz}>{pozycje}</Zwiniete>;
          }
          return <section key={g} className={css.grupa}><h3 className={css.tytulGrupy}>{NAZWA_GRUPY[g]}</h3>{pozycje}</section>;
        })}
      </Accordion.Root>
    </div>
  );
}

/** Przepisy dla specjalisty. Same otwierają się tylko wtedy, gdy jest w nich coś do poprawienia albo gdy ktoś o nie zapytał. */
function Zwiniete({ nazwa, pokaz, children }: { nazwa: string; pokaz: boolean; children: ReactNode }) {
  const [chce, ustaw] = useState<boolean | null>(null);
  const otwarte = chce ?? pokaz;
  return (
    <section className={css.grupa}>
      <h3 className={css.tytulGrupy}>
        <button type="button" aria-expanded={otwarte} onClick={() => ustaw(!otwarte)}>{nazwa}<ChevronDown size={16} className={css.strzalka} aria-hidden /></button>
      </h3>
      {otwarte ? children : null}
    </section>
  );
}

const SLOWO = { spelnione: NAZWA_STANU.ok, blisko: NAZWA_STANU.blisko, przekroczone: NAZWA_STANU.zle, nieDotyczy: '' } as const;

function Pozycja({ s, nauka, onNauka }: { s: Sprawdzenie; nauka: boolean; onNauka: (tak: boolean) => void }) {
  const para = zapiszPare(s.wartosc, s.granica, s.jednostka);
  // Opis przekroczonego warunku mówi, co zmienić, więc widać go bez otwierania.
  const naWierzchu = s.status === 'przekroczone';
  return (
    <Accordion.Item value={s.id} className={css.pozycja} data-status={s.status} data-sprawdzenie={s.id}>
      <Accordion.Header render={<h4 />}>
        <Accordion.Trigger className={css.naglowek}>
          <span className={css.nazwa}>{s.nazwa}</span>
          {naWierzchu ? <span className={css.opis}>{s.opis} <span className={css.punkt}>{s.punkt}</span></span> : null}
          <span className={css.porownanie}>{para.wartosc} <i>{relacja(s.wartosc, s.granica, s.warunek)}</i> {para.granica}</span>
          <span className={css.wykorzystanie}>
            <span className="tylko-czytnik">{SLOWO[s.status]}, </span>
            {wykorzystanie(s.wytezenie)}
            <span className={css.miernik}><span style={{ transform: `scaleX(${Number.isFinite(s.wytezenie) ? Math.min(Math.max(s.wytezenie, 0), 1) : 0})` }} /></span>
          </span>
          <ChevronDown size={16} className={css.strzalka} aria-hidden />
        </Accordion.Trigger>
      </Accordion.Header>
      <Accordion.Panel className={css.rozwiniecie}>
        <div className={css.tresc}>
          {naWierzchu ? null : <p className={css.podstawa}>{s.opis} <span className={css.punkt}>{s.punkt}</span></p>}
          <div className={css.przyciski}>
            {s.x === null ? null : <Przycisk onClick={() => pokazNaBelce(s.x!)}>Pokaż na belce, x = {zJednostka(s.x, 'polozenie')}</Przycisk>}
            <Przycisk aria-pressed={nauka} onClick={() => onNauka(!nauka)}>{nauka ? 'Wszystkie kroki' : 'Krok po kroku'}</Przycisk>
          </div>
          <Slad id={s.id} nauka={nauka} />
        </div>
      </Accordion.Panel>
    </Accordion.Item>
  );
}

function pokazNaBelce(x: number): void {
  useWidok.setState({ widok: '3d' });
  otworzPrzekroj(x);
}

/** Na początku lista jest zwinięta. Otwarte jest tylko to sprawdzenie, o które ktoś zapytał. */
function useOtwarte() {
  const [otwarte, ustaw] = useState<string[]>(() => {
    const id = useWidok.getState().sprawdzenie;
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
