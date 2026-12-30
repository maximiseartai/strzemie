/** Cegiełki panelu danych: grupa, wiersz elementu, pola i uwagi. */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import { Field } from '@base-ui/react/field';
import { NumberField } from '@base-ui/react/number-field';
import { ChevronRight, CircleAlert, Ellipsis, Info, RotateCcw, Trash2, TriangleAlert } from 'lucide-react';
import type { Uwaga } from '@strzemie/silnik';
import { Tekst } from '../obliczenia/Tekst.tsx';
import { useAnaliza } from '../stan/analiza.ts';
import { zakonczGest } from '../stan/projekt.ts';
import { useWidok, zaznacz, type GrupaDanych, type Zaznaczenie } from '../stan/widok.ts';
import { Dymek, KRESKA, type OpcjaWyboru, POLE, PoleLiczbowe, Przycisk, Przyciski, Wybor } from '../ui/index.tsx';
import { useCel } from './cel.ts';
import { usun, zmienRaz } from './edycja.ts';
import { ZNAK_GRUPY } from './ikony.tsx';
import { KLAWISZE_GRUPY } from './klawiatura.ts';
import { doSkrocenia, Skrot } from './skrot.tsx';
import { grupaPola, rozdzielUwagi } from './uwagi.ts';
import css from './dane.module.css';
import type { Znak } from '../ui/znaki.tsx';
import { zaznaczPoKliku } from '../ui/zaznacz.ts';

const UwagiKontekst = createContext<ReadonlyMap<string, Uwaga[]>>(new Map());
/** Czy belka zgina się w dwóch płaszczyznach albo ma siłę podłużną. */
const PrzestrzenKontekst = createContext(false);
export const usePrzestrzenna = (): boolean => useContext(PrzestrzenKontekst);

/** Podczas przeciągania wyniki zmieniają się co klatkę, a uwagi rzadko. Panel odświeża się tylko z powodu uwag. */
export function DostawcaUwag({ children }: { children: ReactNode }) {
  const wynik = useAnaliza();
  const tresc = JSON.stringify(wynik.ok ? wynik.analiza.uwagi : wynik.uwagi);
  const mapa = useMemo(() => rozdzielUwagi(JSON.parse(tresc) as Uwaga[]), [tresc]);
  return <PrzestrzenKontekst value={wynik.ok && wynik.model.przestrzen !== null}><UwagiKontekst value={mapa}>{children}</UwagiKontekst></PrzestrzenKontekst>;
}

const IKONA_UWAGI = { blad: CircleAlert, ostrzezenie: TriangleAlert, informacja: Info } as const;

/** `tylko` rozdziela uwagi, które wymagają działania, od informacji, które mogą poczekać pod „Więcej”. */
export function Uwagi({ miejsce, tylko }: { miejsce: string; tylko?: 'pilne' | 'informacja' }) {
  const uwagi = useContext(UwagiKontekst).get(miejsce)?.filter((u) => !tylko || (u.poziom === 'informacja') === (tylko === 'informacja'));
  return uwagi?.length ? <ul className={css.uwagi}>{uwagi.map((u) => <TrescUwagi key={u.pole + u.tresc} u={u} />)}</ul> : null;
}

export function TrescUwagi({ u }: { u: Pick<Uwaga, 'poziom' | 'tresc'> & Partial<Pick<Uwaga, 'pole'>> }) {
  const Ikona = IKONA_UWAGI[u.poziom];
  const wynik = useAnaliza();
  // Rady z dalszych zdań belki, która nie stoi, są już na przyciskach pod uwagą.
  const zPoprawkami = u.poziom === 'blad' && !wynik.ok && (wynik.mechanizm?.poprawki.length ?? 0) > 0;
  return <li data-poziom={u.poziom}><Ikona size={14} aria-hidden /><span>{zPoprawkami || doSkrocenia({ pole: '', ...u }) ? <Skrot tresc={u.tresc} /> : <Tekst>{u.tresc}</Tekst>}</span></li>;
}

interface PropsGrupy {
  id: GrupaDanych;
  nazwa: string;
  streszczenie: string;
  otwarta: boolean;
  onZmiana: (otwarta: boolean) => void;
  children: ReactNode;
}

export function Grupa({ id, nazwa, streszczenie, otwarta, onZmiana, children }: PropsGrupy) {
  const uwagi = useContext(UwagiKontekst);
  const przestrzenna = usePrzestrzenna();
  const ukryte = otwarta ? 0 : [...uwagi.values()].flat()
    .filter((u) => u.poziom !== 'informacja' && grupaPola(u.pole) === id).length;
  return (
    <Collapsible.Root render={<section data-grupa={id} />} open={otwarta} onOpenChange={onZmiana}>
      <h2 className={css.naglowekGrupy}>
        <Dymek tresc={`Klawisz ${KLAWISZE_GRUPY[id][0]}`}>
          <Collapsible.Trigger className={css.przelacznikGrupy} aria-keyshortcuts={KLAWISZE_GRUPY[id].join(' ')}>
            <NaglowekGrupy znak={ZNAK_GRUPY[id]} nazwa={nazwa} streszczenie={streszczenie} uwag={ukryte} />
          </Collapsible.Trigger>
        </Dymek>
      </h2>
      <Collapsible.Panel className={css.panelGrupy}>
        <div className={css.trescGrupy} data-tresc="">
          <Uwagi miejsce={`grupa:${id}`} {...(id === 'przekroj' || (id === 'obciazenia' && przestrzenna) ? { tylko: 'pilne' } : {})} />
          {children}
        </div>
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}

/** Wiersz danych: znak, nazwa i bieżąca wartość, a przy otwartej grupie sama nazwa. Tak samo wygląda pożar, który dochodzi dopiero po włączeniu. */
export function NaglowekGrupy({ znak: Znak, nazwa, streszczenie, uwag }: { znak: Znak; nazwa: string; streszczenie: string; uwag: number }) {
  return (
    <>
      <Znak className={css.znakGrupy} strokeWidth={KRESKA} />
      <span className={css.nazwaGrupy}>{nazwa}</span>
      {uwag > 0 ? <TriangleAlert size={16} aria-label={`uwagi: ${uwag}`} className={css.znakUwagi} /> : null}
      <span className={css.streszczenie}>{streszczenie}</span>
      <ChevronRight size={16} className={css.strzalka} />
    </>
  );
}

/** Informacje o tym, jak program liczy. Nic nie trzeba z nimi robić, więc czekają, aż ktoś o nie zapyta. */
export function JakLiczymy({ miejsce }: { miejsce: string }) {
  const sa = useContext(UwagiKontekst).get(miejsce)?.some((u) => u.poziom === 'informacja');
  const [otwarte, ustaw] = useState(false);
  if (!sa) return null;
  return (
    <>
      <Przycisk znak={Info} aria-expanded={otwarte} onClick={() => ustaw(!otwarte)}>Jak to liczymy</Przycisk>
      {otwarte ? <Uwagi miejsce={miejsce} tylko="informacja" /> : null}
    </>
  );
}

/** Rzadziej zmieniane pola. `nazwa` mówi, czego dotyczą, gdy na ekranie mogą stać dwa takie przyciski. `obok` to przyciski, które stoją z „Więcej” w jednym rzędzie. `zmienione` = któreś ma inną wartość niż zwykle, więc widać je od razu. Otwiera się samo, gdy któreś z nich ma uwagę albo gdy prowadzi do niego wynik, bo nie mogą zniknąć pod przyciskiem. */
export function Wiecej({ nazwa = 'Więcej', pola, obok, zmienione = false, children }: { nazwa?: string; pola: readonly string[]; obok?: ReactNode; zmienione?: boolean; children: ReactNode }) {
  const uwagi = useContext(UwagiKontekst);
  const [chce, ustaw] = useState(zmienione);
  const cel = useCel((s) => s.pole !== null && pola.includes(s.pole));
  useEffect(() => { if (cel) ustaw(true); }, [cel]);
  const otwarte = chce || pola.some((p) => uwagi.has(p));
  return (
    <Collapsible.Root open={otwarte} onOpenChange={ustaw}>
      <Przyciski>{obok}<Collapsible.Trigger render={<Przycisk znak={Ellipsis}>{nazwa}</Przycisk>} /></Przyciski>
      <Collapsible.Panel className={css.panelGrupy}><div className={css.wiecejPol}>{children}</div></Collapsible.Panel>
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
  /** Uwagi, które nie pochodzą z silnika. Widać je także przy zwiniętym elemencie. */
  dopiski?: ReactNode;
  children: ReactNode;
}

/** Jedna linia na element. Zaznaczenie i rozwinięcie to ten sam stan, wspólny ze schematem. */
export function Element({ zaznaczenie, zaznaczony, miejsce, nazwa, opis, pola, usunNazwa, dopiski, children }: PropsElementu) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (zaznaczony) ref.current!.scrollIntoView({ block: 'nearest' });
  }, [zaznaczony]);
  const usunElement = () => {
    zmienRaz((p) => usun(p, zaznaczenie));
    zaznacz(null);
  };
  return (
    <li ref={ref} className={css.element} data-zaznaczony={zaznaczony || undefined}>
      <div className={css.wiersz}>
        {/* Strzałka stoi w kolumnie znaków, więc nazwa zaczyna się równo z nazwą grupy. */}
        <button
          type="button"
          className={css.nazwaElementu}
          aria-expanded={zaznaczony}
          aria-label={opis}
          title={opis}
          onClick={() => zaznacz(zaznaczony ? null : zaznaczenie)}
          onKeyDown={(e) => {
            if (usunNazwa === null || (e.key !== 'Delete' && e.key !== 'Backspace')) return;
            e.stopPropagation();
            const sasiad = ref.current!.nextElementSibling ?? ref.current!.previousElementSibling;
            usunElement();
            sasiad?.querySelector('button')?.focus();
          }}
        >
          <ChevronRight size={16} className={css.strzalka} /><span className={css.napis}>{nazwa}</span>
        </button>
        {pola}
      </div>
      <Uwagi miejsce={miejsce} />
      {dopiski}
      {zaznaczony ? (
        <div className={css.szczegoly}>
          {children}
          {usunNazwa === null ? null : (
            <Przycisk znak={Trash2} onClick={usunElement}>{usunNazwa}</Przycisk>
          )}
        </div>
      ) : null}
    </li>
  );
}

export const useZaznaczony = (rodzaj: Zaznaczenie['rodzaj']): string | null =>
  useWidok((s) => (s.zaznaczenie?.rodzaj === rodzaj ? s.zaznaczenie.id : null));

/** Tyle rozwijają się grupa i „Więcej”. Dopiero potem pole ma swoje miejsce i można do niego przewinąć. */
const ROZWIJANIE_MS = 240;

/** Ustawia fokus w polu, do którego poprowadził wynik. */
function usePoleCelu<T extends HTMLElement>(sciezka: string | undefined): RefObject<T | null> {
  const ref = useRef<T>(null);
  const cel = useCel((s) => sciezka !== undefined && s.pole === sciezka);
  useEffect(() => {
    if (!cel) return;
    ref.current!.querySelector<HTMLElement>('input, button')?.focus({ preventScroll: true });
    useCel.setState({ pole: null });
    setTimeout(() => ref.current?.scrollIntoView({ block: 'center' }), ROZWIJANIE_MS);
  }, [cel]);
  return ref;
}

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

/**
 * Pole liczbowe z podpisem i uwagami, które go dotyczą. `uwagi` to ścieżka pola: po niej trafiają tu uwagi i przyciski przy wyniku.
 * `blad` to komunikat o wartości, której nie da się przyjąć, zanim jeszcze powstanie wynik.
 */
export function Pole({ nazwa, uwagi, blad, ...reszta }: Omit<PropsLiczby, 'nazwa'> & { nazwa: ReactNode; uwagi?: string; blad?: string | undefined }) {
  const bledy = useContext(UwagiKontekst).get(uwagi ?? '\0')?.filter((u) => u.poziom === 'blad');
  const ref = usePoleCelu<HTMLDivElement>(uwagi);
  // Podpis z symbolem i indeksem nie jest zwykłym napisem, więc z polem wiąże go Field.Label.
  const podpis = (
    <Field.Label className={css.podpis}>
      {nazwa}{reszta.jednostka ? <span className="tylko-czytnik">, {reszta.jednostka}</span> : null}
    </Field.Label>
  );
  return (
    <Field.Root ref={ref}>
      <PoleLiczbowe etykieta={podpis} {...reszta} stale={reszta.jednostka === 'm'} onKoniec={zakonczGest} blad={[...(blad ? [blad] : []), ...(bledy ?? []).map((u) => u.tresc)].join(' ') || undefined} />
      {blad ? <ul className={css.uwagi}><TrescUwagi u={{ poziom: 'blad', tresc: blad }} /></ul> : null}
      {uwagi ? <Uwagi miejsce={uwagi} /> : null}
    </Field.Root>
  );
}

/** Pole bez podpisu, do wiersza elementu. `bezJednostki`, gdy tę samą jednostkę podaje już kolumna. */
export function Liczba({ nazwa, jednostka, bezJednostki = false, wartosc, miejsca, krok, krokDuzy = krok * 10, onZmiana, onKoniec = zakonczGest, ...zakres }: PropsLiczby & { bezJednostki?: boolean; /** Zamyka krok cofania. Brak = krok belki. */ onKoniec?: () => void }) {
  return (
    <NumberField.Root
      className={css.liczba}
      value={wartosc}
      onValueChange={(v) => v !== null && onZmiana(v)}
      onValueCommitted={() => onKoniec()}
      step={krok}
      smallStep={miejsca === 0 ? 1 : krok / 10}
      largeStep={krokDuzy}
      {...zakres}
      locale="pl-PL"
      format={{ minimumFractionDigits: jednostka === 'm' ? miejsca : 0, maximumFractionDigits: miejsca }}
    >
      <NumberField.Group className={POLE.ramka}>
        <NumberField.Input
          className={POLE.wejscie}
          aria-label={jednostka ? `${nazwa}, ${jednostka}` : nazwa}
          {...zaznaczPoKliku}
        />
        {jednostka && !bezJednostki ? <span className={POLE.jednostka} aria-hidden>{jednostka}</span> : null}
      </NumberField.Group>
    </NumberField.Root>
  );
}

interface PropsPolaWyboru<T extends string> {
  nazwa: string;
  wartosc: T;
  opcje: readonly OpcjaWyboru<T>[];
  onZmiana: (v: T) => void;
  uwagi?: string;
}

export function PoleWyboru<T extends string>({ nazwa, uwagi, ...reszta }: PropsPolaWyboru<T>) {
  const ref = usePoleCelu<HTMLDivElement>(uwagi);
  return (
    <div ref={ref} data-litery={reszta.opcje.map((o) => o.etykieta).join('').toUpperCase()}>
      <div className={css.poleWyboru}>
        <span className={css.etykieta}>{nazwa}</span>
        <Wybor nazwa={nazwa} {...reszta} />
      </div>
      {uwagi ? <Uwagi miejsce={uwagi} /> : null}
    </div>
  );
}

/** Pole wyboru tak lub nie. Cały wiersz jest klikalny. */
export function Zaznacznik({ nazwa, wartosc, uwagi, onZmiana }: { nazwa: ReactNode; wartosc: boolean; uwagi?: string; onZmiana: (v: boolean) => void }) {
  const ref = usePoleCelu<HTMLDivElement>(uwagi);
  return (
    <div ref={ref}>
      <label className={css.zaznacznik}>
        <input type="checkbox" checked={wartosc} onChange={(e) => onZmiana(e.target.checked)} />
        <span>{nazwa}</span>
      </label>
      {uwagi ? <Uwagi miejsce={uwagi} /> : null}
    </div>
  );
}

interface PropsPowrotu {
  /** Czym jest zawartość. Od tego zależy miejsce przycisku. */
  pole?: 'liczba' | 'wybor' | 'zaznacznik';
  zmienione: boolean;
  /** Wartość, do której wraca przycisk, słowami. */
  domyslna: string;
  onPowrot: () => void;
  children: ReactNode;
}

/** Pole z wartością, którą program przyjmuje sam, dopóki nikt jej nie zmieni. Zmienione wyróżnia się i pozwala wrócić. */
export function ZPowrotem({ pole = 'liczba', zmienione, domyslna, onPowrot, children }: PropsPowrotu) {
  return (
    <div className={css.zPowrotem} data-pole={pole} data-zmienione={zmienione || undefined}>
      {children}
      {zmienione ? <Przycisk znak={RotateCcw} ikona={`Wróć do wartości domyślnej: ${domyslna}`} onClick={onPowrot} /> : null}
    </div>
  );
}
