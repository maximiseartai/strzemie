/** Jedno zdanie: czy belka wytrzyma. Po kliknięciu lista warunków, a przy przekroczeniu od razu powód i rzecz do zmiany. */
import { useRef, useState } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import { ChevronDown } from 'lucide-react';
import type { Analiza, Sprawdzenie, Uwaga } from '@strzemie/silnik';
import { odmiana, zmienioneParametry } from '../dane/opisy.ts';
import { grupaPola, zaznaczeniePola } from '../dane/uwagi.ts';
import { NAZWA_STANU, stanWykorzystania, wykorzystanie } from '../format.ts';
import { useAnaliza } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { otworz, otworzElement, otworzGrupe, otworzSpecjaliste, pokazObliczenia, useWidok, wskazX } from '../stan/widok.ts';
import { Przycisk } from '../ui/index.tsx';
import { NAZWA_SKUTKU } from '../wykresy/serie.ts';
import { coZmienic, odpowiedz, opisPrzekroczenia, warunkiBelki } from './werdykt.ts';
import css from './odpowiedz.module.css';

export default function Odpowiedz() {
  const wynik = useAnaliza();
  return (
    <section className={css.odpowiedz} aria-label="Odpowiedź">
      {wynik.ok ? <Wynik analiza={wynik.analiza} /> : <Blad uwagi={wynik.uwagi} />}
    </section>
  );
}

function Wynik({ analiza }: { analiza: Analiza }) {
  const otwarte = useWidok((s) => s.otwarte === 'warunki');
  const pekniecie = useWidok((s) => s.pekniecie);
  const { zdanie, przekroczony } = odpowiedz(analiza);
  const tresc = pekniecie?.zdanie ?? zdanie;
  return (
    <Collapsible.Root open={otwarte} onOpenChange={(o) => otworz(o ? 'warunki' : null)}>
      <h1 className={css.zdanie} data-zle={pekniecie !== null || przekroczony !== null || undefined}>
        <Collapsible.Trigger>{tresc}<ChevronDown size={18} aria-label="Pokaż warunki" /></Collapsible.Trigger>
      </h1>
      <Ogloszenie tekst={przekroczony ? `${tresc}. ${opisPrzekroczenia(przekroczony)}.` : `${tresc}.`} />
      {przekroczony || pekniecie ? (
        <div className={css.powod}>
          {przekroczony ? <p>{opisPrzekroczenia(przekroczony)}</p> : null}
          <div className={css.przyciski}>
            {przekroczony ? <Popraw s={przekroczony} analiza={analiza} /> : null}
            {pekniecie ? <Przycisk onClick={pekniecie.odtworz}>Obejrzyj od początku</Przycisk> : null}
          </div>
        </div>
      ) : null}
      <Zastrzezenie uwagi={analiza.uwagi} />
      <Collapsible.Panel className={css.warunki}>
        <Warunki analiza={analiza} />
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}

/** Prowadzi do rzeczy, którą trzeba zmienić. */
function Popraw({ s, analiza }: { s: Sprawdzenie; analiza: Analiza }) {
  const { etykieta, grupa, element } = coZmienic(s, useProjekt((p) => p.projekt), analiza);
  return <Przycisk onClick={() => (element ? otworzElement(element) : otworzGrupe(grupa))}>{etykieta}</Przycisk>;
}

/** Zmiany zrobione w panelu dla specjalisty widać przy odpowiedzi, bo zmieniają jej sens albo to, co pokazują rysunki. */
function Zastrzezenie({ uwagi }: { uwagi: readonly Uwaga[] }) {
  const zmienione = useProjekt((s) => zmienioneParametry(s.projekt.parametry).length);
  const stan = useWidok((s) => s.stan);
  const doSprawdzenia = uwagi.some((u) => u.poziom !== 'informacja' && grupaPola(u.pole) === 'zalozenia');
  const teksty = [
    doSprawdzenia ? 'Sprawdź założenia' : zmienione > 0 ? `Przy ${zmienione} ${odmiana(zmienione, 'zmienionym założeniu', 'zmienionych założeniach', 'zmienionych założeniach')}` : '',
    stan === 'teraz' ? '' : `Rysunki pokazują obciążenia ${NAZWA_SKUTKU[stan]}`,
  ].filter(Boolean);
  return teksty.map((t) => <button key={t} type="button" className={css.zastrzezenie} onClick={otworzSpecjaliste}>{t}</button>);
}

/** Pierwsze zatrzymanie wskaźnika, a nie samo przejechanie nad listą. */
const NAMYSL_MS = 90;

function Warunki({ analiza }: { analiza: Analiza }) {
  const zegar = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pokaz = (x: number | null) => {
    clearTimeout(zegar.current);
    if (x !== null) zegar.current = setTimeout(() => wskazX(x), NAMYSL_MS);
  };
  const schowaj = () => {
    clearTimeout(zegar.current);
    wskazX(null);
  };
  return (
    <ul className={css.lista}>
      {warunkiBelki(analiza.sprawdzenia).map((s) => {
        const stan = s.status === 'przekroczone' ? 'zle' : s.status === 'blisko' ? 'blisko' : stanWykorzystania(s.wytezenie);
        return (
          <li key={s.id}>
            <button
              type="button" data-stan={stan}
              onPointerEnter={(e) => { if (e.pointerType === 'mouse') pokaz(s.x); }} onPointerLeave={schowaj}
              onClick={() => { clearTimeout(zegar.current); pokazObliczenia(s.id); }}
            >
              <span>{s.nazwa}</span>
              <span className={css.procent}>{wykorzystanie(s.wytezenie)}<span className="tylko-czytnik">, {NAZWA_STANU[stan]}</span></span>
              <span className={css.miara}><span style={{ transform: `scaleX(${Math.min(Math.max(s.wytezenie, 0), 1)})` }} /></span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Czytnik ekranu słyszy wynik dopiero po zakończeniu ruchu, nie w każdej klatce. */
function Ogloszenie({ tekst }: { tekst: string }) {
  const wRuchu = useProjekt((s) => s.gest !== null);
  const [ogloszony, oglos] = useState(tekst);
  if (!wRuchu && ogloszony !== tekst) oglos(tekst);
  return <p role="status" className="tylko-czytnik">{ogloszony}</p>;
}

function Blad({ uwagi }: { uwagi: readonly Uwaga[] }) {
  const bledy = uwagi.filter((u) => u.poziom === 'blad');
  return (
    <>
      <h1 className={css.zdanie} data-zle>Nie da się policzyć</h1>
      <ul className={css.bledy} role="alert">
        {bledy.length === 0 ? <li>Sprawdź podpory i wymiary belki.</li> : bledy.map((u) => <TrescBledu key={u.pole + u.tresc} u={u} />)}
      </ul>
    </>
  );
}

function TrescBledu({ u }: { u: Uwaga }) {
  const grupa = grupaPola(u.pole);
  const popraw = () => {
    const element = zaznaczeniePola(useProjekt.getState().projekt, u.pole);
    if (element) otworzElement(element);
    else if (grupa) otworzGrupe(grupa);
  };
  return <li><p>{u.tresc}</p>{grupa ? <Przycisk onClick={popraw}>Popraw</Przycisk> : null}</li>;
}
