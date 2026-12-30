/** Układ całej aplikacji: nagłówek, strona i przełączanie widoków. */
import { lazy, Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Dane from '../dane/index.tsx';
import { OsXKontekst, utworzOsX } from '../os-x.ts';
import Przekroj from '../przekroj/index.tsx';
import Schemat from '../schemat/index.tsx';
import { useProjekt } from '../stan/projekt.ts';
import { useWidok, type WidokBelki } from '../stan/widok.ts';
import { DostawcaDymkow, Segmenty } from '../ui/index.tsx';
import Pasek from '../wykresy/Pasek.tsx';
import Wykresy from '../wykresy/index.tsx';
import css from './uklad.module.css';

const Scena = lazy(() => import('../scena/index.tsx'));
const Proba = lazy(() => import('../proba/index.tsx'));
const Obliczenia = lazy(() => import('../obliczenia/index.tsx'));

const WIDOKI: readonly { wartosc: WidokBelki; etykieta: string }[] = [
  { wartosc: '3d', etykieta: '3D' },
  { wartosc: 'wykresy', etykieta: 'Wykresy' },
  { wartosc: 'proba', etykieta: 'Próba' },
  { wartosc: 'obliczenia', etykieta: 'Obliczenia' },
];

export default function Powloka() {
  return (
    <DostawcaDymkow delay={500}>
      <div className={css.aplikacja}>
        <header />
        <StronaBelki />
      </div>
    </DostawcaDymkow>
  );
}

function StronaBelki() {
  const widok = useWidok((s) => s.widok);
  const L = useProjekt((s) => s.projekt.belka.dlugosc);
  const srodek = useRef<HTMLElement>(null);
  const [szerokosc, ustawSzerokosc] = useState(820);
  useLayoutEffect(() => {
    const el = srodek.current!;
    const obserwator = new ResizeObserver(() => ustawSzerokosc(el.clientWidth));
    ustawSzerokosc(el.clientWidth);
    obserwator.observe(el);
    return () => obserwator.disconnect();
  }, []);
  const os = useMemo(() => utworzOsX(L, szerokosc), [L, szerokosc]);
  return (
    <main className={css.belka}>
      <aside style={{ gridArea: 'dane', overflow: 'auto' }}><Dane /></aside>
      <section ref={srodek} className={css.srodek}>
        <OsXKontekst value={os}>
          <Schemat />
          <Segmenty nazwa="Widok" wartosc={widok} opcje={WIDOKI} onZmiana={(w) => useWidok.setState({ widok: w })} />
          <div className={css.widok}>
            <Suspense fallback={null}>
              {widok === '3d' ? <><Scena /><Pasek /></> : null}
              {widok === 'wykresy' ? <Wykresy /> : null}
              {widok === 'proba' ? <Proba /> : null}
              {widok === 'obliczenia' ? <Obliczenia /> : null}
            </Suspense>
          </div>
        </OsXKontekst>
      </section>
      <aside style={{ gridArea: 'przekroj', overflow: 'auto' }}><Przekroj /></aside>
    </main>
  );
}
