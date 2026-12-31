import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { NumberField } from '@base-ui/react/number-field';
import { ArrowRight, Calculator, Check, CircleQuestionMark } from 'lucide-react';
import { ocen, opcje, wlasciwyNr, type LiczbaZMiejscem, type Ocena, type OdpowiedzStudenta, type Pytanie, type Skladnik, type Zmiana } from '@strzemie/obrona';
import type { Uklad } from '@strzemie/uklady';
import { Tekst } from '../obliczenia/Tekst.tsx';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { zapiszWynik } from '../obliczenia/zapis.ts';
import { POLE, Przycisk, Przyciski } from '../ui/index.tsx';
import { pokazWObliczeniach } from './otworz.ts';
import { zWielkiej } from './slowa.ts';
import { Rysunki } from './Rysunki.tsx';
import css from './obrona.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const WYNIK = { dobrze: 'Dobrze', blisko: 'Blisko', zle: 'Źle' } as const satisfies Record<Exclude<Ocena['wynik'], 'nieWiem'>, string>;

const nazwyWierszy = ({ warianty }: Zmiana): string[] => ['Teraz', ...warianty.map((q) => zWielkiej(q.nazwa.tekst))];

function JedenWzor({ zmiana, skladnik }: { zmiana: Zmiana; skladnik: Skladnik }) {
  const { wzor, symbol } = skladnik[0].krok;

  return (
    <div className={css.krok}>
      <Wzor tex={wzor.includes('=') ? wzor : `${symbol} = ${wzor}`} className={css.wzor} />
      <dl className={css.porownanie}>
        {nazwyWierszy(zmiana).map((nazwa, i) => {
          const { krok } = wymagane(skladnik[i], 'składnik');

          return <div key={nazwa}><dt>{nazwa}</dt><dd><Wzor tex={`${krok.podstawienie} =`} /> <strong>{zapiszWynik(krok.wynik, krok.jednostka)}</strong></dd></div>;
        })}
      </dl>
    </div>
  );
}

function Skladniki({ zmiana }: { zmiana: Zmiana }) {
  return (
    <table className={css.skladniki}>
      <thead><tr><td />{zmiana.skladniki.map(([{ krok }]) => <th key={krok.symbol} scope="col"><Wzor tex={krok.symbol} /></th>)}</tr></thead>
      <tbody>
        {nazwyWierszy(zmiana).map((nazwa, i) => (
          <tr key={nazwa}>
            <th scope="row">{nazwa}</th>
            {zmiana.skladniki.map((s) => <td key={s[0].krok.symbol}>{wymagane(s[i], 'wartość').tekst}{i === 0 ? null : <span className={css.zrodlo}> {wymagane(s[i], 'wartość').wzgledem(s[0])}</span>}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Krok({ liczba: { krok } }: { liczba: LiczbaZMiejscem }) {
  if (!krok || krok.wzor === '') return null;

  return (
    <div className={css.krok}>
      <Wzor tex={krok.wzor} className={css.wzor} />
      <Wzor tex={krok.podstawienie} />
      <div className={css.wynikKroku}><Wzor tex={`${krok.symbol} =`} /> <strong>{zapiszWynik(krok.wynik, krok.jednostka)}</strong></div>
    </div>
  );
}

function Wyjasnienie({ p, ocena }: { p: Pytanie; ocena: Ocena }) {
  return (
    <>
      {ocena.wynik === 'nieWiem' ? null : <p className={css.ocena}>{WYNIK[ocena.wynik]}</p>}
      <p className={css.odpowiedz}>{ocena.odpowiedz}{ocena.naStyku === null ? null : ` ${ocena.naStyku}`}</p>
      <p><Tekst>{ocena.dlaczego}</Tekst> <span className={css.zrodlo}>{ocena.zrodlo}</span></p>
      {p.zmiana === null ? <Krok liczba={p.krok} /> : p.zmiana.skladniki.length === 1 ? <JedenWzor zmiana={p.zmiana} skladnik={p.zmiana.skladniki[0]} /> : <Skladniki zmiana={p.zmiana} />}
    </>
  );
}

interface PropsOdpowiedzi {
  readonly p: Pytanie;
  readonly udzielona: OdpowiedzStudenta | null;
  readonly onOdpowiedz: (o: OdpowiedzStudenta) => void;
}

function Opcje({ p: { odpowiedz }, udzielona, onOdpowiedz }: PropsOdpowiedzi) {
  if (odpowiedz.rodzaj === 'liczba') return null;
  const wlasciwa = udzielona ? wlasciwyNr(odpowiedz) : -1;
  const wybrana = udzielona?.rodzaj === 'wybor' ? udzielona.nr : -1;

  return (
    <div className={css.opcje} role="group" aria-label="Odpowiedzi">
      {opcje(odpowiedz).map((tekst, nr) => (
        <button key={tekst} type="button" className={css.opcja} disabled={udzielona !== null} aria-pressed={nr === wybrana} onClick={() => onOdpowiedz({ rodzaj: 'wybor', nr })}>
          {tekst}{nr === wlasciwa ? <><Check size={16} aria-hidden /><span className="tylko-czytnik">, właściwa odpowiedź</span></> : null}
        </button>
      ))}
    </div>
  );
}

function PoleLiczby({ p, udzielona, pole, onZmiana }: { p: Pytanie; udzielona: OdpowiedzStudenta | null; pole: RefObject<HTMLInputElement | null>; onZmiana: (v: number | null) => void }) {
  if (p.odpowiedz.rodzaj !== 'liczba') return null;
  const { jednostka } = p.odpowiedz.wlasciwa;

  return (
    <NumberField.Root
      className={css.liczba} disabled={udzielona !== null} {...(udzielona?.rodzaj === 'liczba' ? { value: udzielona.wartosc } : { onValueChange: (v: number | null) => onZmiana(v) })}
      locale="pl-PL" step="any" format={{ maximumFractionDigits: 6, useGrouping: false }}
    >
      <NumberField.Group className={POLE.ramka}>
        <NumberField.Input ref={pole} className={POLE.wejscie} aria-label={`Twoja odpowiedź, ${jednostka}`} />
        <span className={POLE.jednostka} aria-hidden>{jednostka}</span>
      </NumberField.Group>
    </NumberField.Root>
  );
}

interface Props extends PropsOdpowiedzi {
  readonly u: Uklad;
  readonly miejsce: string;
  readonly ostatnie: boolean;
  readonly onDalej: () => void;
}

export function Zadane({ u, p, miejsce, ostatnie, udzielona, onOdpowiedz, onDalej }: Props) {
  const [wpisana, wpisz] = useState<number | null>(null);
  const [tresc, pole, przyciskDalej] = [useRef<HTMLHeadingElement>(null), useRef<HTMLInputElement>(null), useRef<HTMLButtonElement>(null)];
  const ocena = udzielona && ocen(p, udzielona);
  const odkryte = ocena !== null;
  const zLiczba = p.odpowiedz.rodzaj === 'liczba';
  const dzial = ocena?.miejsce.wObliczeniach ?? null;

  useEffect(() => { (odkryte ? przyciskDalej : zLiczba ? pole : tresc).current?.focus({ preventScroll: true }); }, [odkryte, zLiczba, przyciskDalej, pole, tresc]);

  const sprawdz = (e: FormEvent): void => {
    e.preventDefault();

    if (!odkryte && wpisana !== null) onOdpowiedz({ rodzaj: 'liczba', wartosc: wpisana });
  };

  return (
    <div className={css.rozmowa}>
      <form className={css.pytanie} aria-label="Pytanie" onSubmit={sprawdz}>
        <p className={css.miejsce}>{p.krok.miejsce.nazwaElementu}, {miejsce}</p>
        <h1 ref={tresc} tabIndex={-1} className={css.tresc}>{p.tresc.tekst}</h1>
        <Opcje p={p} udzielona={udzielona} onOdpowiedz={onOdpowiedz} />
        <PoleLiczby p={p} udzielona={udzielona} pole={pole} onZmiana={wpisz} />
        <Przyciski>
          {ocena ? (
            <>
              <Przycisk ref={przyciskDalej} type="button" znak={ArrowRight} wariant="glowny" onClick={onDalej}>{ostatnie ? 'Zakończ' : 'Dalej'}</Przycisk>
              {dzial === null ? null : <Przycisk type="button" znak={Calculator} onClick={() => pokazWObliczeniach(u, ocena.miejsce, dzial)}>Pokaż w obliczeniach</Przycisk>}
            </>
          ) : (
            <>
              {zLiczba ? <Przycisk type="submit" znak={Check} wariant="glowny" disabled={wpisana === null}>Sprawdź</Przycisk> : null}
              <Przycisk type="button" znak={CircleQuestionMark} onClick={() => onOdpowiedz({ rodzaj: 'nieWiem' })}>Nie wiem</Przycisk>
            </>
          )}
        </Przyciski>
        <div className={css.wyjasnienie} aria-live="polite">{ocena ? <Wyjasnienie p={p} ocena={ocena} /> : null}</div>
      </form>
      <Rysunki u={u} p={p} odkryte={odkryte} />
    </div>
  );
}
