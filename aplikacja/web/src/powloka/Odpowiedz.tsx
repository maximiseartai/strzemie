/** Jedno zdanie: czy belka wytrzyma. Po kliknięciu lista warunków, a przy przekroczeniu od razu powód i rzecz do zmiany. */
import { useRef, useState } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import { ChevronDown } from 'lucide-react';
import type { Analiza, Projekt, Sprawdzenie, Uwaga } from '@strzemie/silnik';
import { pokazPole } from '../dane/cel.ts';
import { odmiana, zmienioneParametry } from '../dane/opisy.ts';
import { grupaPola, zaznaczeniePola } from '../dane/uwagi.ts';
import { NAZWA_STANU, stanWykorzystania, wykorzystanie } from '../format.ts';
import { Tekst } from '../obliczenia/Tekst.tsx';
import { zapasBelki, zapasWRuchu } from '../obliczenia/zapas.ts';
import { useAnaliza } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { PrzyciskPropozycji } from '../prety/Propozycje.tsx';
import { otworz, otworzElement, otworzGrupe, otworzSpecjaliste, pokazObliczenia, useWidok, wskazX } from '../stan/widok.ts';
import { odpowiedzNaPytanie, useZniszczenie } from '../stan/zniszczenie.ts';
import { Przycisk } from '../ui/index.tsx';
import { NAZWA_SKUTKU } from '../wykresy/serie.ts';
import { coZmienic, przyczyna } from './dzialania.ts';
import { przyjeteZdecydowalo } from './przyjete.ts';
import { jestPytaniem, odpowiedz, opisZapasu, warunkiBelki, zWarunkiem } from './werdykt.ts';
import css from './odpowiedz.module.css';

export default function Odpowiedz() {
  const wynik = useAnaliza();
  return (
    <section className={css.odpowiedz} aria-label="Odpowiedź">
      {wynik.ok ? <Wynik analiza={wynik.analiza} przestrzenna={wynik.model.przestrzen !== null} /> : <Blad uwagi={wynik.uwagi} />}
    </section>
  );
}

function Wynik({ analiza, przestrzenna }: { analiza: Analiza; przestrzenna: boolean }) {
  const zgrubnie = useProjekt((s) => s.gest !== null) && przestrzenna;
  const otwarte = useWidok((s) => s.otwarte === 'warunki');
  const pekniecie = useWidok((s) => s.pekniecie);
  const projekt = useProjekt((s) => s.projekt);
  const niePeka = useZniszczenie((s) => (s.mnoznik ?? 0) > 1);
  const { zdanie, przekroczony } = odpowiedz({ sprawdzenia: analiza.sprawdzenia, zapas: zgrubnie ? zapasWRuchu(analiza) : zapasBelki(projekt, analiza), niePeka });
  const pytanie = useWidok((s) => s.pytanie !== null);
  const naBryle = useWidok((s) => s.widok === '3d');
  const tresc = pekniecie?.zdanie ?? zdanie;
  if (pytanie) {
    return (
      <>
        <h1 className={css.zdanie} data-zle>Belka pęknie. Gdzie?</h1>
        <Ogloszenie tekst="Belka pęknie. Wskaż miejsce na belce." />
        <div className={css.powod} data-pytanie=""><Przycisk onClick={() => odpowiedzNaPytanie(null)}>Pokaż od razu</Przycisk></div>
      </>
    );
  }
  return (
    <Collapsible.Root open={otwarte} onOpenChange={(o) => otworz(o ? 'warunki' : null)}>
      <h1 className={css.zdanie} data-zle={pekniecie !== null || przekroczony !== null || undefined}>
        <Collapsible.Trigger>{tresc}<ChevronDown size={20} aria-label="Pokaż warunki" /></Collapsible.Trigger>
      </h1>
      <Ogloszenie tekst={przekroczony ? `${tresc}. ${przyczyna(przekroczony, projekt)}.` : `${tresc}.`} />
      {przekroczony || pekniecie ? (
        <div className={css.powod} data-powod="">
          {przekroczony ? <Powod s={przekroczony} projekt={projekt} /> : null}
          <div className={css.przyciski}>
            {przekroczony ? <Popraw s={przekroczony} projekt={projekt} analiza={analiza} wariant="glowny" /> : null}
            {przekroczony ? <PrzyciskPropozycji /> : null}
            {pekniecie && !naBryle ? <Przycisk onClick={pekniecie.odtworz}>Obejrzyj od początku</Przycisk> : null}
          </div>
        </div>
      ) : null}
      <Zastrzezenie uwagi={analiza.uwagi} />
      <Collapsible.Panel className={css.warunki}>
        <Warunki analiza={analiza} projekt={projekt} zgrubnie={zgrubnie} pominPowod={przekroczony?.id ?? null} />
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}

/** Przyczyna i miejsce, a gdy zdecydowała wartość przyjęta przez program, także ona. */
function Powod({ s, projekt, naLiscie = false }: { s: Sprawdzenie; projekt: Projekt; naLiscie?: boolean }) {
  const zalozenie = przyjeteZdecydowalo(s, projekt);
  return (
    <div>
      <p><Tekst>{przyczyna(s, projekt, naLiscie)}</Tekst></p>
      {zalozenie ? <p className={css.zalozenie}>{zalozenie.tekst}</p> : null}
    </div>
  );
}

/** Prowadzi do pola, które trzeba zmienić. */
function Popraw({ s, projekt, analiza, wariant }: { s: Sprawdzenie; projekt: Projekt; analiza: Analiza; wariant: 'glowny' | 'zwykly' }) {
  const zmiana = coZmienic(s, projekt, analiza);
  return <Przycisk wariant={wariant} onClick={() => pokazPole(zmiana)}>{zmiana.etykieta}</Przycisk>;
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
  return teksty.map((t) => <Przycisk key={t} onClick={otworzSpecjaliste}>{t}</Przycisk>);
}

/** Pierwsze zatrzymanie wskaźnika, a nie samo przejechanie nad listą. */
const NAMYSL_MS = 90;

/** `pominPowod` to warunek, którego powód stoi już pod zdaniem. */
function Warunki({ analiza, projekt, zgrubnie, pominPowod }: { analiza: Analiza; projekt: Projekt; zgrubnie: boolean; pominPowod: string | null }) {
  const zegar = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pokaz = (x: number | null) => {
    clearTimeout(zegar.current);
    if (x !== null) zegar.current = setTimeout(() => wskazX(x), NAMYSL_MS);
  };
  const schowaj = () => {
    clearTimeout(zegar.current);
    wskazX(null);
  };
  const zapas = opisZapasu(zgrubnie ? zapasWRuchu(analiza) : zapasBelki(projekt, analiza), projekt, analiza.sprawdzenia);
  return (
    <>
    {zapas ? <p className={css.zapas}>{zapas}</p> : null}
    <ul className={css.lista}>
      {warunkiBelki(analiza.sprawdzenia).map((s) => {
        const stan = s.status === 'przekroczone' ? 'zle' : s.status === 'blisko' || jestPytaniem(s) ? 'blisko' : stanWykorzystania(s.wytezenie);
        const doZrobienia = s.id !== pominPowod && (s.status === 'przekroczone' || zWarunkiem(s) || jestPytaniem(s));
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
            {doZrobienia ? (
              <div className={css.szczegoly}>
                {s.status === 'przekroczone' ? <Powod s={s} projekt={projekt} naLiscie /> : <p><Tekst>{s.opis}</Tekst></p>}
                <Popraw s={s} projekt={projekt} analiza={analiza} wariant="zwykly" />
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
    </>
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
      <div role="alert">
        <ul className={css.bledy}>
          {bledy.length === 0 ? <li>Sprawdź podpory i wymiary belki.</li> : bledy.map((u) => <TrescBledu key={u.pole + u.tresc} u={u} />)}
        </ul>
      </div>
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
  return <li><p><Tekst>{u.tresc}</Tekst></p>{grupa ? <Przycisk wariant="glowny" onClick={popraw}>Popraw</Przycisk> : null}</li>;
}
