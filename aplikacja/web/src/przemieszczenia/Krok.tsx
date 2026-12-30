/**
 * Jeden krok rozwiązania: numer, nazwa, wynik i to, co stoi na kartce. Metoda to lista takich kroków, więc następna metoda z zajęć jest
 * nową listą, a nie nowym ekranem.
 */
import { useState, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Collapsible } from '@base-ui/react/collapsible';
import { NumberField } from '@base-ui/react/number-field';
import { ChevronDown, Eye, GraduationCap, RotateCcw } from 'lucide-react';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { POLE, Przycisk } from '../ui/index.tsx';
import { zJednostka } from './liczby.ts';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';

export interface KrokMetody {
  id: string;
  tytul: string;
  /** LaTeX, wynik widoczny bez otwierania. */
  wynik?: string | undefined;
  /** O co zapytać, zanim się odsłoni: LaTeX i liczba, która ma wyjść. */
  pytanie?: { co: string; wartosc: number; jednostka: string } | undefined;
  /** Powód, dla którego na ten krok jest za wcześnie. */
  czeka?: string | undefined;
  tresc: ReactNode;
}

/** Otwiera krok i przewija do niego. W trybie zgadywania odsłania wszystkie wcześniejsze. */
export function otworzKrok(id: string): void {
  ustaw((s) => ({ nauka: false, otwarte: s.otwarte.includes(id) ? s.otwarte : [...s.otwarte.filter((k) => k !== 'podstawowy'), id] }));
  const spokojnie = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Panel rozwija się od następnej klatki, więc wcześniej nie byłoby dokąd przewinąć.
  requestAnimationFrame(() => setTimeout(() => document.querySelector(`[data-krok-metody="${id}"]`)?.scrollIntoView({ block: 'start', behavior: spokojnie ? 'auto' : 'smooth' }), 220));
}

export function Kroki({ kroki }: { kroki: readonly KrokMetody[] }) {
  const { nauka, odsloniete, otwarte } = usePrzemieszczenia(useShallow((s) => ({ nauka: s.nauka, odsloniete: s.odsloniete, otwarte: s.otwarte })));
  const gotowe = kroki.filter((k) => !k.czeka).length;
  return (
    <section className={css.kroki} aria-label="Rozwiązanie">
      <header className={css.nadKrokami}>
        <h2>Rozwiązanie</h2>
        <Przycisk znak={GraduationCap} aria-pressed={nauka} onClick={() => ustaw({ nauka: !nauka, odsloniete: 0 })}>Krok po kroku</Przycisk>
        {nauka && odsloniete > 0 ? <Przycisk znak={RotateCcw} onClick={() => ustaw({ odsloniete: 0 })}>Od początku</Przycisk> : null}
        {nauka ? <p aria-live="polite">{odsloniete < gotowe ? `Krok ${odsloniete + 1} z ${kroki.length}` : odsloniete < kroki.length ? '' : 'Koniec'}</p> : null}
      </header>
      <ol>
        {kroki.map((k, i) => {
          const zakryty = nauka && i >= odsloniete;
          return (
            <Krok
              key={k.id} nr={i + 1} krok={k} zakryty={zakryty} teraz={nauka && i === odsloniete}
              otwarty={!k.czeka && (zakryty ? i === odsloniete : nauka ? i === odsloniete - 1 || otwarte.includes(k.id) : otwarte.includes(k.id))}
              onOtworz={(tak) => ustaw({ otwarte: tak ? [...otwarte, k.id] : otwarte.filter((id) => id !== k.id) })}
            />
          );
        })}
      </ol>
    </section>
  );
}

function Krok({ nr, krok: { id, tytul, wynik, pytanie, czeka, tresc }, zakryty, teraz, otwarty, onOtworz }: {
  nr: number; krok: KrokMetody; zakryty: boolean; teraz: boolean; otwarty: boolean; onOtworz: (tak: boolean) => void;
}) {
  return (
    <Collapsible.Root render={<li />} className={css.krok} open={otwarty} onOpenChange={onOtworz} disabled={zakryty || czeka !== undefined} data-krok-metody={id}>
      <h3>
        <Collapsible.Trigger className={css.naglowekKroku}>
          <span className={css.nr}>{nr}</span><span className={css.tytulKroku}>{tytul}</span>
          {czeka ? <span className={css.czeka}>{czeka}</span> : zakryty ? <span className={css.czeka}>{teraz ? '' : 'zakryty'}</span> : wynik ? <span className={css.wynikKroku}><Wzor tex={wynik} /></span> : null}
          {zakryty || czeka ? null : <ChevronDown size={16} className={css.strzalka} aria-hidden />}
        </Collapsible.Trigger>
      </h3>
      <Collapsible.Panel className={css.rozwiniecie}>
        <div className={css.trescKroku}>{teraz ? <Zgadnij key={id} pytanie={pytanie} /> : tresc}</div>
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}

/** Do 1% to zaokrąglenia po drodze, tak samo jak w kontroli kinematycznej. */
const PROG = 0.01;

/** Najpierw własna liczba, potem odsłonięcie. Pustego pola nikt nie ocenia. */
function Zgadnij({ pytanie }: { pytanie: KrokMetody['pytanie'] }) {
  const [moja, ustawMoja] = useState<number | null>(null);
  const [ocena, ustawOcene] = useState<'dobrze' | 'znak' | 'zle' | null>(null);
  const dalej = () => ustaw((s) => ({ odsloniete: s.odsloniete + 1 }));
  const sprawdz = () => {
    if (!pytanie || moja === null) return;
    const blisko = (v: number) => Math.abs(moja - v) <= PROG * Math.max(Math.abs(v), 1e-9);
    ustawOcene(blisko(pytanie.wartosc) ? 'dobrze' : blisko(-pytanie.wartosc) ? 'znak' : 'zle');
  };
  return (
    <div className={css.zgadnij}>
      {pytanie ? (
        <>
          <NumberField.Root value={moja} onValueChange={(v) => { ustawMoja(v); ustawOcene(null); }} locale="pl-PL" format={{ maximumFractionDigits: 6 }}>
            <span className={css.pytanie}><Wzor tex={`${pytanie.co} =`} /></span>
            <NumberField.Group className={POLE.ramka}>
              <NumberField.Input className={POLE.wejscie} aria-label="Twój wynik" onKeyDown={(e) => { if (e.key === 'Enter') { e.currentTarget.blur(); setTimeout(sprawdz); } }} />
              {pytanie.jednostka ? <span className={POLE.jednostka}>{pytanie.jednostka}</span> : null}
            </NumberField.Group>
          </NumberField.Root>
          <Przycisk znak={GraduationCap} disabled={moja === null} onClick={sprawdz}>Sprawdź</Przycisk>
        </>
      ) : null}
      <Przycisk znak={Eye} wariant="glowny" onClick={dalej}>Odsłoń</Przycisk>
      <p role="status">{ocena === 'dobrze' ? `Zgadza się. Dokładnie wychodzi ${zJednostka(pytanie!.wartosc, pytanie!.jednostka)}.` : ocena === 'znak' ? 'Liczba dobra, a znak przeciwny. Sprawdź, po której stronie leżą oba wykresy.' : ocena === 'zle' ? 'Wychodzi co innego. Spróbuj jeszcze raz albo odsłoń.' : ''}</p>
    </div>
  );
}
