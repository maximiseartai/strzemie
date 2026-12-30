/** Pasek pod nagłówkiem: werdykt całej belki i kafelek na każde sprawdzenie. */
import { useRef, useState } from 'react';
import { Check, Minus, TriangleAlert, X } from 'lucide-react';
import type { Analiza, Sprawdzenie, Uwaga } from '@strzemie/silnik';
import { zaznaczeniePola } from '../dane/uwagi.ts';
import { NAZWA_STANU, liczba, wykorzystanie, zJednostka } from '../format.ts';
import { useAnaliza } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { przypnijX, useWidok, wskazX, zaznacz, type WielkoscWykresu } from '../stan/widok.ts';
import { Dymek } from '../ui/index.tsx';
import { sprawdzeniaKafelkow, stanKafelka, werdykt, wykresSprawdzenia, type StanKafelka } from './werdykt.ts';
import css from './wykorzystanie.module.css';

const IKONA = { ok: Check, blisko: TriangleAlert, zle: X, brak: Minus } as const;

function Ikona({ stan, rozmiar }: { stan: StanKafelka; rozmiar: number }) {
  const I = IKONA[stan];
  return <I size={rozmiar} strokeWidth={2.5} aria-hidden className={css.ikona} />;
}

/** Pierwsze zatrzymanie wskaźnika, a nie samo przejechanie nad paskiem. */
const NAMYSL_MS = 90;

function usePodglad() {
  const zegar = useRef<ReturnType<typeof setTimeout>>(undefined);
  const poprzedni = useRef<WielkoscWykresu | null>(null);
  return {
    pokaz(s: Sprawdzenie) {
      clearTimeout(zegar.current);
      zegar.current = setTimeout(() => {
        poprzedni.current ??= useWidok.getState().pasek;
        useWidok.setState({ pasek: wykresSprawdzenia(s.id), wyrozniony: wykresSprawdzenia(s.id) });
        wskazX(s.x);
      }, NAMYSL_MS);
    },
    schowaj() {
      clearTimeout(zegar.current);
      useWidok.setState({ wyrozniony: null });
      if (poprzedni.current === null) return;
      useWidok.setState({ pasek: poprzedni.current });
      poprzedni.current = null;
      wskazX(null);
    },
    wybierz(id: string | null, x: number | null) {
      clearTimeout(zegar.current);
      poprzedni.current = null;
      if (id !== null) useWidok.setState({ pasek: wykresSprawdzenia(id), sprawdzenie: id });
      if (x !== null) przypnijX(x);
      wskazX(null);
    },
  };
}

export default function Wykorzystanie() {
  const wynik = useAnaliza();
  return (
    <section className={css.pasek} aria-label="Wykorzystanie belki">
      {wynik.ok ? <Kafelki analiza={wynik.analiza} /> : <Blad uwagi={wynik.uwagi} />}
    </section>
  );
}

function Kafelki({ analiza }: { analiza: Analiza }) {
  const podglad = usePodglad();
  const w = werdykt(analiza);
  const jestSkrecanie = analiza.sgn.Tmin.some((t) => Math.abs(t) > 1e-6) || analiza.sgn.Tmax.some((t) => Math.abs(t) > 1e-6);
  const sprawdzenia = sprawdzeniaKafelkow(analiza.sprawdzenia);
  return (
    <>
      <Dymek tresc={w.zdanie}>
        <button type="button" className={css.werdykt} data-stan={w.stan} onClick={() => podglad.wybierz(w.id, w.x)}>
          <span className={css.znak}><Ikona stan={w.stan} rozmiar={16} /></span>
          <span className={css.teksty}>
            <strong><span className={css.pelny}>{w.tytul}</span><span className={css.krotki}>{NAZWA_STANU[w.stan]}</span></strong>
            <span className={css.opis}><span className={css.pelny}>{w.opis}</span><span className={css.krotki}>{w.zapas}</span></span>
          </span>
        </button>
      </Dymek>
      <Ogloszenie tekst={w.zdanie} />
      <div className={css.kafelki}>
        {sprawdzenia.map((s) => (
          <Kafelek key={s.id} s={s} {...stanKafelka(s, jestSkrecanie)} podglad={podglad} />
        ))}
      </div>
    </>
  );
}

function Kafelek({ s, stan, slowo, podglad }: { s: Sprawdzenie; stan: StanKafelka; slowo: string; podglad: ReturnType<typeof usePodglad> }) {
  const procent = stan === 'brak' ? '–' : wykorzystanie(s.wytezenie);
  const gdzie = s.x === null || stan === 'brak' ? '' : ` w x = ${zJednostka(s.x, 'polozenie')}`;
  return (
    <Dymek tresc={stan === 'brak' ? `${s.nazwa}: ${slowo.toLowerCase()}. Punkt ${s.punkt} normy.` : <Opis s={s} gdzie={gdzie} />}>
      <button
        type="button"
        className={css.kafelek}
        data-stan={stan}
        data-dluga={s.nazwa.length > 14 || undefined}
        aria-label={`${s.nazwa}: ${stan === 'brak' ? '' : `${procent}, `}${slowo.toLowerCase()}${gdzie}`}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') podglad.pokaz(s); }}
        onPointerLeave={podglad.schowaj}
        onClick={() => podglad.wybierz(s.id, stan === 'brak' ? null : s.x)}
      >
        <span className={css.nazwa}>{s.nazwa}</span>
        <span className={css.slowo}><Ikona stan={stan} rozmiar={12} /><span>{slowo}</span></span>
        <span className={css.procent}>{procent}</span>
        <span className={css.miara}>
          <span style={{ transform: `scaleX(${stan === 'brak' ? 0 : Math.min(Math.max(s.wytezenie, 0), 1)})` }} />
        </span>
      </button>
    </Dymek>
  );
}

function Opis({ s, gdzie }: { s: Sprawdzenie; gdzie: string }) {
  const zapis = s.jednostka === 'mm' || s.jednostka === '' ? 'bezwymiarowa' : 'sila';
  const spojnik = s.warunek === 'max' ? 'z' : 'przy wymaganym';
  return `${liczba(s.wartosc, zapis)} ${spojnik} ${liczba(s.granica, zapis)} ${s.jednostka}${gdzie}. Punkt ${s.punkt} normy. ${s.opis}`;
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
      <div className={css.werdykt} data-stan="zle">
        <span className={css.znak}><Ikona stan="zle" rozmiar={16} /></span>
        <span className={css.teksty}>
          <strong>Nie da się policzyć</strong>
          <span className={css.opis}>Popraw dane belki</span>
        </span>
      </div>
      <ul className={css.bledy} role="alert">
        {bledy.length === 0 ? <li>Sprawdź podpory i wymiary belki.</li> : bledy.map((u) => <TrescBledu key={u.pole + u.tresc} u={u} />)}
      </ul>
    </>
  );
}

function TrescBledu({ u }: { u: Uwaga }) {
  const pokaz = () => {
    const cel = zaznaczeniePola(useProjekt.getState().projekt, u.pole);
    if (cel) zaznacz(cel);
  };
  const maCel = useProjekt((s) => zaznaczeniePola(s.projekt, u.pole) !== null);
  return <li>{u.tresc}{maCel ? <button type="button" onClick={pokaz}>Pokaż w danych</button> : null}</li>;
}
