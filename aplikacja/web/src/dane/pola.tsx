/** Cegiełki panelu danych: grupa, wiersz elementu, pola i uwagi. */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import { Field } from '@base-ui/react/field';
import { NumberField } from '@base-ui/react/number-field';
import { ChevronDown, CircleAlert, Info, TriangleAlert } from 'lucide-react';
import type { Uwaga } from '@strzemie/silnik';
import { useAnaliza } from '../stan/analiza.ts';
import { zakonczGest } from '../stan/projekt.ts';
import { useWidok, zaznacz, type IdGrupy, type Zaznaczenie } from '../stan/widok.ts';
import { PoleLiczbowe, Przycisk, Wybor } from '../ui/index.tsx';
import { usun, zmienRaz } from './edycja.ts';
import { grupaPola, rozdzielUwagi } from './uwagi.ts';
import css from './dane.module.css';

const UwagiKontekst = createContext<ReadonlyMap<string, Uwaga[]>>(new Map());

/** Podczas przeciągania wyniki zmieniają się co klatkę, a uwagi rzadko. Panel odświeża się tylko z powodu uwag. */
export function DostawcaUwag({ children }: { children: ReactNode }) {
  const wynik = useAnaliza();
  const tresc = JSON.stringify(wynik.ok ? wynik.analiza.uwagi : wynik.uwagi);
  const mapa = useMemo(() => rozdzielUwagi(JSON.parse(tresc) as Uwaga[]), [tresc]);
  return <UwagiKontekst value={mapa}>{children}</UwagiKontekst>;
}

const IKONA_UWAGI = { blad: CircleAlert, ostrzezenie: TriangleAlert, informacja: Info } as const;

export function Uwagi({ miejsce }: { miejsce: string }) {
  const uwagi = useContext(UwagiKontekst).get(miejsce);
  if (!uwagi) return null;
  return (
    <ul className={css.uwagi}>
      {uwagi.map((u) => {
        const Ikona = IKONA_UWAGI[u.poziom];
        return (
          <li key={u.pole + u.tresc} data-poziom={u.poziom}>
            <Ikona size={14} aria-hidden />
            <span>{u.tresc}</span>
          </li>
        );
      })}
    </ul>
  );
}

interface PropsGrupy {
  id: IdGrupy;
  nazwa: string;
  streszczenie: string;
  otwarta: boolean;
  onZmiana: (otwarta: boolean) => void;
  children: ReactNode;
}

export function Grupa({ id, nazwa, streszczenie, otwarta, onZmiana, children }: PropsGrupy) {
  const uwagi = useContext(UwagiKontekst);
  const ukryte = otwarta ? 0 : [...uwagi.values()].flat()
    .filter((u) => u.poziom !== 'informacja' && grupaPola(u.pole) === id).length;
  return (
    <Collapsible.Root render={<section />} open={otwarta} onOpenChange={onZmiana}>
      <h2 className={css.naglowekGrupy}>
        <Collapsible.Trigger className={css.przelacznikGrupy}>
          <span className={css.nazwaGrupy}>{nazwa}</span>
          {ukryte > 0 ? <TriangleAlert size={14} aria-label={`uwagi: ${ukryte}`} className={css.znakUwagi} /> : null}
          <span className={css.streszczenie}>{streszczenie}</span>
          <ChevronDown size={16} aria-hidden className={css.strzalka} />
        </Collapsible.Trigger>
      </h2>
      <Collapsible.Panel className={css.panelGrupy}>
        <div className={css.trescGrupy}>
          <Uwagi miejsce={`grupa:${id}`} />
          {children}
        </div>
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}

/** Rzadziej zmieniane pola grupy. Otwiera się samo, gdy któreś z nich ma uwagę, bo ta nie może zniknąć pod przyciskiem. */
export function Wiecej({ pola, children }: { pola: readonly string[]; children: ReactNode }) {
  const uwagi = useContext(UwagiKontekst);
  const [chce, ustaw] = useState(false);
  const otwarte = chce || pola.some((p) => uwagi.has(p));
  return (
    <Collapsible.Root open={otwarte} onOpenChange={ustaw}>
      <Collapsible.Trigger className={css.wiecej}>{otwarte ? 'Mniej' : 'Więcej'}</Collapsible.Trigger>
      <Collapsible.Panel className={css.panelGrupy}>{children}</Collapsible.Panel>
    </Collapsible.Root>
  );
}

interface PropsElementu {
  zaznaczenie: Zaznaczenie;
  zaznaczony: boolean;
  /** Miejsce uwag, na przykład `obciazenia.0`. */
  miejsce: string;
  nazwa: ReactNode;
  /** Pełna nazwa dla czytnika ekranu i dymku przeglądarki. */
  opis: string;
  /** Pola edytowane od razu, bez rozwijania. */
  pola: ReactNode;
  /** null = elementu nie można usunąć. */
  usunNazwa: string | null;
  children: ReactNode;
}

/** Jedna linia na element. Zaznaczenie i rozwinięcie to ten sam stan, wspólny ze schematem. */
export function Element({ zaznaczenie, zaznaczony, miejsce, nazwa, opis, pola, usunNazwa, children }: PropsElementu) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (zaznaczony) ref.current!.scrollIntoView({ block: 'nearest' });
  }, [zaznaczony]);
  return (
    <li ref={ref} className={css.element} data-zaznaczony={zaznaczony || undefined}>
      <div className={css.wiersz}>
        <button
          type="button"
          className={css.nazwaElementu}
          aria-expanded={zaznaczony}
          aria-label={opis}
          title={opis}
          onClick={() => zaznacz(zaznaczony ? null : zaznaczenie)}
        >
          <span className={css.napis}>{nazwa}</span>
        </button>
        {pola}
      </div>
      <Uwagi miejsce={miejsce} />
      {zaznaczony ? (
        <div className={css.szczegoly}>
          {children}
          {usunNazwa === null ? null : (
            <div className={css.usuwanie}>
              <Przycisk
                wariant="cichy"
                aria-label={usunNazwa}
                onClick={() => {
                  zmienRaz((p) => usun(p, zaznaczenie));
                  zaznacz(null);
                }}
              >
                Usuń
              </Przycisk>
            </div>
          )}
        </div>
      ) : null}
    </li>
  );
}

export const useZaznaczony = (rodzaj: Zaznaczenie['rodzaj']): string | null =>
  useWidok((s) => (s.zaznaczenie?.rodzaj === rodzaj ? s.zaznaczenie.id : null));

export interface PropsLiczby {
  nazwa: string;
  jednostka: string;
  wartosc: number;
  miejsca: number;
  krok: number;
  krokDuzy?: number;
  min?: number;
  max?: number;
  onZmiana: (v: number) => void;
}

/** Pole liczbowe z podpisem i uwagami, które go dotyczą. */
export function Pole({ nazwa, uwagi, ...reszta }: Omit<PropsLiczby, 'nazwa'> & { nazwa: ReactNode; uwagi?: string }) {
  const bledy = useContext(UwagiKontekst).get(uwagi ?? '\0')?.filter((u) => u.poziom === 'blad');
  // Podpis z symbolem i indeksem nie jest zwykłym napisem, więc z polem wiąże go Field.Label.
  const podpis = (
    <Field.Label className={css.podpis}>
      {nazwa}{reszta.jednostka ? <span className="tylko-czytnik">, {reszta.jednostka}</span> : null}
    </Field.Label>
  );
  return (
    <Field.Root>
      <PoleLiczbowe etykieta={podpis} {...reszta} stale={reszta.jednostka === 'm'} onKoniec={zakonczGest} blad={bledy?.map((u) => u.tresc).join(' ') || undefined} />
      {uwagi ? <Uwagi miejsce={uwagi} /> : null}
    </Field.Root>
  );
}

/** Pole bez podpisu, do wiersza elementu. `bezJednostki`, gdy tę samą jednostkę podaje już kolumna. */
export function Liczba({ nazwa, jednostka, bezJednostki = false, wartosc, miejsca, krok, krokDuzy = krok * 10, onZmiana, ...zakres }: PropsLiczby & { bezJednostki?: boolean }) {
  return (
    <NumberField.Root
      className={css.liczba}
      value={wartosc}
      onValueChange={(v) => v !== null && onZmiana(v)}
      onValueCommitted={zakonczGest}
      step={krok}
      smallStep={miejsca === 0 ? 1 : krok / 10}
      largeStep={krokDuzy}
      {...zakres}
      locale="pl-PL"
      format={{ minimumFractionDigits: jednostka === 'm' ? miejsca : 0, maximumFractionDigits: miejsca }}
    >
      <NumberField.Group className={css.ramka}>
        <NumberField.Input
          className={css.wejscie}
          aria-label={jednostka ? `${nazwa}, ${jednostka}` : nazwa}
          onFocus={(e) => e.currentTarget.select()}
        />
        {jednostka && !bezJednostki ? <span className={css.jednostka} aria-hidden>{jednostka}</span> : null}
      </NumberField.Group>
    </NumberField.Root>
  );
}

interface PropsPolaWyboru<T extends string> {
  nazwa: string;
  wartosc: T;
  opcje: readonly { wartosc: T; etykieta: string; opis?: string }[];
  onZmiana: (v: T) => void;
  uwagi?: string;
}

export function PoleWyboru<T extends string>({ nazwa, uwagi, ...reszta }: PropsPolaWyboru<T>) {
  return (
    <div>
      <div className={css.poleWyboru}>
        <span className={css.etykieta}>{nazwa}</span>
        <Wybor nazwa={nazwa} {...reszta} />
      </div>
      {uwagi ? <Uwagi miejsce={uwagi} /> : null}
    </div>
  );
}

/** Pole wyboru tak lub nie. Cały wiersz jest klikalny. */
export function Zaznacznik({ nazwa, wartosc, onZmiana }: { nazwa: ReactNode; wartosc: boolean; onZmiana: (v: boolean) => void }) {
  return (
    <label className={css.zaznacznik}>
      <input type="checkbox" checked={wartosc} onChange={(e) => onZmiana(e.target.checked)} />
      <span>{nazwa}</span>
    </label>
  );
}
