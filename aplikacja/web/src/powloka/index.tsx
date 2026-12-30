/** Układ całej aplikacji: nagłówek, strona i przełączanie widoków. */
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Box, ChartSpline, PanelLeft, RectangleVertical, SlidersHorizontal } from 'lucide-react';
import { Konflikt } from '../api/Konflikt.tsx';
import { Powiadomienia } from '../api/powiadomienia.tsx';
import { Projekty } from '../api/Projekty.tsx';
import { uruchomKopieRobocza } from '../api/zapis.ts';
import Dane from '../dane/index.tsx';
import { CZESCI_BELKI } from '../dane/opisy.ts';
import { OsXKontekst, utworzOsX } from '../os-x.ts';
import Przekroj from '../przekroj/index.tsx';
import Schemat from '../schemat/index.tsx';
import { useProjekt } from '../stan/projekt.ts';
import { useWidok, type WidokBelki } from '../stan/widok.ts';
import { DostawcaDymkow, Przycisk, Segmenty } from '../ui/index.tsx';
import Pasek from '../wykresy/Pasek.tsx';
import Wykresy from '../wykresy/index.tsx';
import Naglowek from './Naglowek.tsx';
import Wykorzystanie from './Wykorzystanie.tsx';
import { useSkroty } from './skroty.ts';
import { useUklad } from './uklad.ts';
import css from './uklad.module.css';

const Scena = lazy(() => import('../scena/index.tsx'));
const Proba = lazy(() => import('../proba/index.tsx'));
const Obliczenia = lazy(() => import('../obliczenia/index.tsx'));
const Algorytm = lazy(() => import('../algorytm/index.tsx'));
const Sprawdzenie = lazy(() => import('../sprawdzenie/index.tsx'));

// Notka powstaje w osobnym module. Dopóki go nie ma, przycisk drukuje bieżący widok.
const [wczytajNotke] = Object.values(import.meta.glob<{ default: ComponentType<{ onZamknij: () => void }> }>('../notka/index.tsx'));
const Notka = wczytajNotke ? lazy(wczytajNotke) : null;

const WIDOKI: readonly { wartosc: WidokBelki; etykieta: string }[] = [
  { wartosc: '3d', etykieta: '3D' },
  { wartosc: 'wykresy', etykieta: 'Wykresy' },
  { wartosc: 'proba', etykieta: 'Próba' },
  { wartosc: 'obliczenia', etykieta: 'Obliczenia' },
];

uruchomKopieRobocza();

export default function Powloka() {
  const strona = useWidok((s) => s.strona);
  const nazwa = useProjekt((s) => s.projekt.nazwa);
  const [notka, ustawNotke] = useState(false);
  useSkroty();
  useEffect(() => { document.title = `${nazwa}, Strzemię`; }, [nazwa]);
  return (
    <DostawcaDymkow delay={500}>
      <div className={css.aplikacja}>
        <Naglowek onNotka={() => (Notka ? ustawNotke(true) : window.print())} />
        {strona === 'belka' ? <StronaBelki /> : (
          <main className={css.strona}>
            <Suspense fallback={<Wczytywanie />}>{strona === 'algorytm' ? <Algorytm /> : <Sprawdzenie />}</Suspense>
          </main>
        )}
      </div>
      {notka && Notka ? <Suspense fallback={null}><Notka onZamknij={() => ustawNotke(false)} /></Suspense> : null}
      <Projekty />
      <Konflikt cechy={CZESCI_BELKI} />
      <Powiadomienia />
    </DostawcaDymkow>
  );
}

function StronaBelki() {
  const uklad = useUklad();
  if (uklad === 'szeroki') return <UkladSzeroki />;
  return uklad === 'sredni' ? <UkladSredni /> : <UkladTelefonu />;
}

function UkladSzeroki() {
  return (
    <main className={css.belka}>
      <Wykorzystanie />
      <aside className={css.dane} aria-label="Dane belki"><Dane /></aside>
      <Srodek>
        <div className={css.zakladki}><PrzelacznikWidoku /></div>
        <div className={css.widok}><Widok /></div>
      </Srodek>
      <aside className={css.przekroj} aria-label="Przekrój"><Przekroj /></aside>
    </main>
  );
}

/** Dane wysuwają się obok belki, nie nad nią, więc skutek zmiany cały czas widać. */
function UkladSredni() {
  const [daneOtwarte, otworzDane] = useState(false);
  return (
    <main className={css.belka} data-dane={daneOtwarte || undefined}>
      <Wykorzystanie />
      {daneOtwarte ? <aside className={css.dane} aria-label="Dane belki"><Dane /></aside> : null}
      <Srodek>
        <div className={css.zakladki}>
          <Przycisk aria-expanded={daneOtwarte} onClick={() => otworzDane(!daneOtwarte)}><PanelLeft size={16} aria-hidden />Dane</Przycisk>
          <PrzelacznikWidoku />
        </div>
        <div className={css.widok}>
          <div className={css.widokNadPrzekrojem}><Widok /></div>
          <section className={css.przekrojPodWidokiem} aria-label="Przekrój"><Przekroj /></section>
        </div>
      </Srodek>
    </main>
  );
}

type Karta = '3d' | 'wykresy' | 'przekroj' | 'dane';

const KARTY: readonly { id: Karta; nazwa: string; ikona: ReactNode }[] = [
  { id: '3d', nazwa: '3D', ikona: <Box size={18} aria-hidden /> },
  { id: 'wykresy', nazwa: 'Wykresy', ikona: <ChartSpline size={18} aria-hidden /> },
  { id: 'przekroj', nazwa: 'Przekrój', ikona: <RectangleVertical size={18} aria-hidden /> },
  { id: 'dane', nazwa: 'Dane', ikona: <SlidersHorizontal size={18} aria-hidden /> },
];

function UkladTelefonu() {
  const widok = useWidok((s) => s.widok);
  const [panel, ustawPanel] = useState<'przekroj' | 'dane' | null>(null);
  // Widok wybrany z menu w nagłówku zasłania panel, inaczej wybór wyglądałby na zignorowany.
  const [ostatniWidok, zapamietaj] = useState(widok);
  if (widok !== ostatniWidok) {
    zapamietaj(widok);
    ustawPanel(null);
  }
  const wybierz = (id: Karta) => {
    if (id === 'przekroj' || id === 'dane') ustawPanel(id);
    else {
      ustawPanel(null);
      useWidok.setState({ widok: id });
    }
  };
  return (
    <main className={css.belka}>
      <Wykorzystanie />
      <Srodek>
        <div className={css.widok}>
          {panel === 'dane' ? <Dane /> : panel === 'przekroj' ? <Przekroj /> : <Widok />}
        </div>
      </Srodek>
      <nav className={css.karty} aria-label="Widok">
        {KARTY.map((k) => (
          <button key={k.id} type="button" aria-current={k.id === (panel ?? widok) || undefined} onClick={() => wybierz(k.id)}>
            {k.ikona}{k.nazwa}
          </button>
        ))}
      </nav>
    </main>
  );
}

function PrzelacznikWidoku() {
  const widok = useWidok((s) => s.widok);
  return <Segmenty nazwa="Widok" wartosc={widok} opcje={WIDOKI} onZmiana={(w) => useWidok.setState({ widok: w })} />;
}

const Wczytywanie = () => <p className={css.wczytywanie}>Wczytuję widok</p>;

function Widok() {
  const widok = useWidok((s) => s.widok);
  return (
    <Suspense fallback={<Wczytywanie />}>
      {widok === '3d' ? (
        <div className={css.trojwymiar}>
          <div className={css.scena}><Scena /></div>
          <Pasek />
        </div>
      ) : null}
      {widok === 'wykresy' ? <Wykresy /> : null}
      {widok === 'proba' ? <Proba /> : null}
      {widok === 'obliczenia' ? <Obliczenia /> : null}
    </Suspense>
  );
}

/** Schemat i widok pod nim. Szerokość tej kolumny wyznacza wspólną oś x. */
function Srodek({ children }: { children: ReactNode }) {
  const L = useProjekt((s) => s.projekt.belka.dlugosc);
  const kolumna = useRef<HTMLElement>(null);
  const [szerokosc, ustawSzerokosc] = useState(820);
  useLayoutEffect(() => {
    const el = kolumna.current!;
    const obserwator = new ResizeObserver(() => ustawSzerokosc(el.clientWidth));
    ustawSzerokosc(el.clientWidth);
    obserwator.observe(el);
    return () => obserwator.disconnect();
  }, []);
  const os = useMemo(() => utworzOsX(L, szerokosc), [L, szerokosc]);
  return (
    <section ref={kolumna} className={css.srodek} aria-label="Belka">
      <OsXKontekst value={os}>
        <div className={css.schemat}><Schemat /></div>
        {children}
      </OsXKontekst>
    </section>
  );
}
