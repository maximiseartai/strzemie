/** Wykresy M, V, T i ugięcia jeden pod drugim, na tej samej osi x co schemat. */
import { useEffect, useMemo, useRef, type ComponentProps } from 'react';
import type { Analiza, IdStanu, Model, Projekt } from '@strzemie/silnik';
import { Table2 } from 'lucide-react';
import { liczba, zJednostka } from '../format.ts';
import { useOsX } from '../os-x.ts';
import { useAnaliza, useRzut } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import type { Rzut } from '@strzemie/edycja/kierunki';
import { useJestPlyta } from '../stan/uklad.ts';
import { przelaczNaWykresach, useWidok, type NaWykresach, type WielkoscWykresu } from '../stan/widok.ts';
import { Rysunki } from '../druk/Rysunki.tsx';
import { Dymek, Przycisk, Przyciski, Pusto, Segmenty } from '../ui/index.tsx';
import { Kursor, useWskazywanie } from '../ui/kursor.tsx';
import { miejscaCharakterystyczne } from './miejsca.ts';
import { Os } from './Os.tsx';
import { reakcjePodpor, stanReakcji } from './reakcje.ts';
import { daneWykresu, najwiekszyBezwzglednie, NAZWA_SKUTKU, wartosciW, WIELKOSCI, wielkosciWykresow, type DaneWykresu } from './serie.ts';
import { Tabela } from './Tabela.tsx';
import { Wykres } from './Wykres.tsx';
import { WykresyNaPapierze } from './WykresyNaPapierze.tsx';
import { jestCiasno, rozdzielWysokosc, WYS_OSI } from './wysokosci.ts';
import css from './wykresy.module.css';
import { REM } from '../ui/rem.ts';
import { ZnakPretow, ZnakWplywu, type Znak } from '../ui/znaki.tsx';
import { gestWBok } from '../ui/gest.ts';
import { useMaLinieWplywu, useWidacWplyw } from './wplyw.ts';
import { Wplyw } from './Wplyw.tsx';
import { element, wymagane } from '@strzemie/silnik/krotki';

/** Poniżej tej szerokości przełącznik ma jeden wiersz, a przyciski drugi, px. */
const DWA_WIERSZE = 740;

const wysPrzyciskow = (szerokosc: number): number => (szerokosc < DWA_WIERSZE ? 5.5 : 3.75) * REM;

const OBOK_TYTULU_OD_PX = 860;

const ZE_ZNAKAMI_OD_PX = 560;

const WYS_PRZYCISKOW_PRZY_TYTULE = 1.25 * REM;

/** `miejsce` to wysokość okna pod schematem, px. */
export default function Wykresy({ miejsce }: { miejsce: number }) {
  const wynik = useAnaliza();
  const projekt = useProjekt((s) => s.projekt);

  if (!wynik.ok) return <Pusto>Najpierw popraw belkę.</Pusto>;

  return <Zestaw projekt={projekt} model={wynik.model} analiza={wynik.analiza} miejsce={miejsce} />;
}

/** Na liście i w oknie litera należy do nich. */
const ZAJMUJE_LITERY = 'input, textarea, [contenteditable="true"], [role="dialog"], [role="menu"], [role="listbox"], [role="combobox"]';

/** L przełącza między wykresami a linią wpływu. */
function useKlawiszWplywu(dziala: boolean, przelacz: () => void): void {
  useEffect(() => {
    if (!dziala) return undefined;

    const klawisz = (e: globalThis.KeyboardEvent) => {
      if (e.code !== 'KeyL' || e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof Element && e.target.closest(ZAJMUJE_LITERY))) return;
      e.preventDefault();
      przelacz();
    };

    window.addEventListener('keydown', klawisz);

    return () => window.removeEventListener('keydown', klawisz);
  });
}

interface PropsZamiast extends Omit<ComponentProps<typeof Przycisk>, 'onClick' | 'onPointerDown'> {
  co: Exclude<NaWykresach, 'wykresy'>;
  wcisniety: boolean;
  znak: Znak;
}

function ZamiastWykresow({ co, wcisniety, ...reszta }: PropsZamiast) {
  return <Przycisk {...reszta} aria-pressed={wcisniety} onPointerDown={(e) => e.stopPropagation()} onClick={() => przelaczNaWykresach(co)} />;
}

function Zestaw({ projekt, model, analiza, miejsce }: { projekt: Projekt; model: Model; analiza: Analiza; miejsce: number }) {
  const os = useOsX();
  const stan = useWidok((s) => s.stan);
  const plyta = useJestPlyta();
  const rzut = useRzut();
  const dane = useMemo(() => wielkosciWykresow(analiza, stan, rzut).map((w) => daneWykresu(w, analiza, stan, rzut)), [analiza, stan, rzut]);
  const miejsca = useMemo(() => miejscaCharakterystyczne(projekt, dane), [projekt, dane]);
  const podpory = useMemo(() => projekt.belka.podpory.map((p) => p.x), [projekt.belka.podpory]);
  // W węższym oknie przełącznik i przyciski nie mieszczą się obok tytułu, więc mają własny wiersz.
  const osobno = os.szerokosc < OBOK_TYTULU_OD_PX;
  const wielkosciNaEkranie = useMemo(() => dane.map((d) => d.wielkosc), [dane]);
  const naWykresy = miejsce - (osobno ? wysPrzyciskow(os.szerokosc) : WYS_PRZYCISKOW_PRZY_TYTULE);
  const wysokosci = useMemo(() => rozdzielWysokosc(naWykresy, wielkosciNaEkranie), [naWykresy, wielkosciNaEkranie]);
  const ciasno = jestCiasno(naWykresy, wielkosciNaEkranie);

  const [maWplyw, wplyw, tabela] = [useMaLinieWplywu(), useWidacWplyw(), useWidok((s) => s.naWykresach === 'tabela')];

  useKlawiszWplywu(maWplyw, () => przelaczNaWykresach('wplyw'));

  const zamiast = (
    <Przyciski>
      {maWplyw ? <Dymek tresc="Klawisz L"><ZamiastWykresow co="wplyw" wcisniety={wplyw} znak={ZnakWplywu}>Linie wpływu</ZamiastWykresow></Dymek> : null}
      <ZamiastWykresow co="tabela" wcisniety={tabela} znak={Table2}>Tabela</ZamiastWykresow>
    </Przyciski>
  );

  if (wplyw) return <Wplyw projekt={projekt} model={model} miejsce={miejsce} zamiast={zamiast} />;

  if (tabela) {
    return (
      <div className={css.zestaw}>
        <Tabela
          L={os.L} dane={dane} miejsca={miejsca} zamiast={zamiast}
          reakcje={reakcjePodpor(projekt, analiza, stanReakcji(stan))} odCzego={NAZWA_SKUTKU[stanReakcji(stan)]}
        />
      </div>
    );
  }

  const doPretow = plyta ? null : <Dymek tresc="Rozrysowanie prętów pod obwiednią momentów"><Przycisk znak={ZnakPretow} onPointerDown={(e) => e.stopPropagation()} onClick={() => useWidok.setState({ strona: 'prety' })}>Pręty</Przycisk></Dymek>;
  const przyciski = <Przyciski>{doPretow}{zamiast}<div onPointerDown={(e) => e.stopPropagation()} onPointerMove={(e) => e.stopPropagation()}><Rysunki tresc={() => <WykresyNaPapierze projekt={projekt} dane={dane} stan={stan} />} nazwa={projekt.nazwa} samZnak /></div></Przyciski>;
  const wybor = <CoPokazujemy analiza={analiza} stan={stan} rzut={rzut} wielkosc={wymagane(dane[0], 'dane').wielkosc} />;

  return (
    <div className={css.zestaw} data-ciasno={ciasno || undefined}>
      {osobno ? <div className={css.przyciski} data-dwa={os.szerokosc < DWA_WIERSZE || undefined} data-bez-znakow={os.szerokosc < ZE_ZNAKAMI_OD_PX || undefined}>{wybor}{przyciski}</div> : null}
      <PoleKursora dane={dane} miejsca={miejsca.map((m) => m.x)} maksimum={() => najwiekszyBezwzglednie(wymagane(dane[0], 'dane'))}>
        {dane.map((d, i) => (
          <Wykres
            key={`${rzut}:${d.wielkosc}`} dane={d} os={os} wysokosc={wysokosci[d.wielkosc]} podpory={podpory}
            wybor={i === 0 && !osobno ? wybor : null} dodatek={i === 0 && !osobno ? przyciski : null}
          />
        ))}
        <Os os={os} wysokosc={WYS_OSI} />
      </PoleKursora>
    </div>
  );
}

/**
 * To obciążenie albo obwiednia, każde ze swoją największą liczbą. Pierwsza jest bez współczynników, a druga trafia do Obliczeń, więc obok
 * siebie od razu widać, która jest która. Pozostałe stany wybiera się w zakładce Norma i wtedy żaden z dwóch nie jest wciśnięty.
 */
function CoPokazujemy({ analiza, stan, rzut, wielkosc }: { analiza: Analiza; stan: IdStanu; rzut: Rzut; wielkosc: WielkoscWykresu }) {
  const [teraz, obwiednia] = useMemo(() => (['teraz', 'sgn'] as const).map((s) => {
    const { min, max } = daneWykresu(wielkosc, analiza, s, rzut);

    return liczba(max.reduce((m, v, i) => Math.max(m, v, -element(min, i)), 0), WIELKOSCI[wielkosc].format);
  }), [analiza, rzut, wielkosc]);

  return (
    <div className={css.wybor} onPointerDown={(e) => e.stopPropagation()}>
      <Segmenty
        nazwa="Co pokazują wykresy" wartosc={stan} onZmiana={(s) => useWidok.setState({ stan: s })}
        opcje={[
          { wartosc: 'teraz', etykieta: <>To obciążenie <b>{teraz}</b></>, dymek: 'Tak, jak stoi na rysunku, bez współczynników.' },
          { wartosc: 'sgn', etykieta: <>Obwiednia <b>{obwiednia}</b></>, dymek: 'Największe wartości ze wszystkich układów obciążeń, ze współczynnikami. Te liczby są w Obliczeniach i z nimi porównuje się nośność.' },
        ]}
      />
    </div>
  );
}

interface PropsPola {
  dane: readonly DaneWykresu[];
  miejsca: readonly number[];
  maksimum: () => number | null;
  children: React.ReactNode;
}

/** Obszar, w którym mysz, palec i klawisze przesuwają wspólny kursor. */
function PoleKursora({ dane, miejsca, maksimum, children }: PropsPola) {
  const os = useOsX();
  const obszar = useRef<HTMLDivElement>(null);
  useEffect(() => gestWBok(obszar.current), []);
  const znacznik = useRef<HTMLDivElement>(null);
  const wskazywanie = useWskazywanie(os, obszar, miejsca, znacznik);

  const opis = (x: number) => [
    zJednostka(x, 'polozenie'),
    ...dane.map((d) => `${d.opis.nazwa} ${zJednostka(wartosciW(d.x, d.max, x).prawa, d.opis.format)}`),
  ].join(', ');

  return (
    <div ref={obszar} className={css.pole} {...wskazywanie}>
      {children}
      <Kursor os={os} znacznik={znacznik} opis={opis} maksimum={maksimum} zawszePodpis />
    </div>
  );
}
