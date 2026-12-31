/** O co pyta zadanie, z jaką tolerancją, i które pomyłki wyjdą przy tych pytaniach na jaw. */
import { useMemo, useState } from 'react';
import { Popover } from '@base-ui/react/popover';
import { Eraser, Plus, TriangleAlert, X } from 'lucide-react';
import { gotoweBledy, pola, wielkosciZadania, type Pytanie, type Wielkosc, type Zadanie } from '@strzemie/zadania';
import { Liczba } from '../dane/pola.tsx';
import { Symbol } from '../obliczenia/Tekst.tsx';
import { Dodaj, NAKLADKA, POLE, Przycisk, Przyciski, Segmenty, Wybor } from '../ui/index.tsx';
import { nowePytanie } from '@strzemie/edycja/zadanie';
import type { Postep } from './licz.ts';
import { symbolWielkosci, wartosc, wynik } from './opis.ts';
import { PustaLiczba } from './pola.tsx';
import { zmienZadanie } from './stan.ts';
import css from './zadania.module.css';
import { doCyfr, doMiejsc } from '@strzemie/silnik/zapis';
import { wymagane } from '@strzemie/silnik/krotki';

export function Pytania({ zadanie, postep }: { zadanie: Zadanie; postep: Postep | null }) {
  const wielkosci = useMemo(() => wielkosciZadania(zadanie), [zadanie]);
  const grupy = Map.groupBy(wielkosci, (w) => w.grupa);
  return (
    <>
      <section aria-label="Pytania">
        {[...grupy].map(([nazwa, lista]) => (
          <fieldset key={nazwa} className={css.grupaPytan}>
            <legend>{nazwa}</legend>
            {lista.some((w) => zadanie.pytania.some((p) => p.wielkosc === w.id)) ? <div className={css.naglowekPytan} aria-hidden><span>Tolerancja</span><span>Punkty</span><span>Wyniki</span></div> : null}
            {lista.map((w) => <WierszPytania key={w.id} w={w} zadanie={zadanie} wszystkie={wielkosci} postep={postep} />)}
          </fieldset>
        ))}
      </section>
      <Bledy zadanie={zadanie} wielkosci={wielkosci} postep={postep} />
      <section aria-label="Zapis" className={css.zapis}>
        <h2>Zapis</h2>
        <div className={css.wierszZapisu}><span>Litera siły poprzecznej</span><Segmenty nazwa="Litera siły poprzecznej" wartosc={zadanie.zapis.poprzeczna} opcje={[{ wartosc: 'V', etykieta: 'V' }, { wartosc: 'T', etykieta: 'T' }]} onZmiana={(poprzeczna) => zmienZadanie((z) => ({ ...z, zapis: { ...z.zapis, poprzeczna } }))} /></div>
        <div className={css.wierszZapisu}><span>Cyfr znaczących w kluczu</span><Segmenty nazwa="Cyfr znaczących w kluczu" wartosc={String(zadanie.zapis.cyfry)} opcje={['3', '4', '5'].map((c) => ({ wartosc: c, etykieta: c }))} onZmiana={(c) => zmienZadanie((z) => ({ ...z, zapis: { ...z.zapis, cyfry: Number(c) } }))} /></div>
      </section>
    </>
  );
}

const zmienPytanie = (wielkosc: string, zmiana: Partial<Pytanie>) => zmienZadanie((z) => ({ ...z, pytania: z.pytania.map((p) => (p.wielkosc === wielkosc ? { ...p, ...zmiana } : p)) }));

/** Pytania stoją zawsze w kolejności liczenia, bo w tej kolejności student je sprawdza. */
const dodajPytanie = (w: Wielkosc, wszystkie: readonly Wielkosc[]) => zmienZadanie((z) => {
  const nowe = new Map([...z.pytania, nowePytanie(w)].map((p) => [p.wielkosc, p]));
  return { ...z, pytania: wszystkie.flatMap((q) => nowe.get(q.id) ?? []) };
});

function WierszPytania({ w, zadanie, wszystkie, postep }: { w: Wielkosc; zadanie: Zadanie; wszystkie: readonly Wielkosc[]; postep: Postep | null }) {
  const pytanie = zadanie.pytania.find((p) => p.wielkosc === w.id);
  return (
    <div className={css.pytanie} data-wybrane={pytanie ? '' : undefined}>
      <label className={css.wielkosc}>
        <input type="checkbox" checked={pytanie !== undefined} onChange={() => (pytanie ? zmienZadanie((z) => ({ ...z, pytania: z.pytania.filter((p) => p !== pytanie) })) : dodajPytanie(w, wszystkie))} />
        <b><Symbol>{symbolWielkosci(w, zadanie)}</Symbol></b><span>{w.nazwa}</span>
      </label>
      {pytanie ? (
        <div className={css.ustawieniaPytania}>
          <span aria-hidden>Tolerancja</span>
          <Liczba nazwa={`${w.symbol}, tolerancja`} jednostka="%" wartosc={doMiejsc(pytanie.tolerancja * 100, 2)} miejsca={1} krok={1} min={0.1} max={50} onZmiana={(v) => zmienPytanie(w.id, { tolerancja: v / 100 })} />
          <span aria-hidden>Punkty</span>
          <Liczba nazwa={`${w.symbol}, punkty`} jednostka="pkt" wartosc={pytanie.punkty} miejsca={1} krok={1} min={0} max={1000} onZmiana={(punkty) => zmienPytanie(w.id, { punkty })} />
          <span aria-hidden>Wyniki</span>
          <Rozrzut w={w} zadanie={zadanie} postep={postep} />
        </div>
      ) : null}
    </div>
  );
}

/** Jakie wyniki wychodzą i jakie wykładowca dopuszcza, na przykład ξ od 0,08 do 0,40. */
function Rozrzut({ w, zadanie, postep }: { w: Wielkosc; zadanie: Zadanie; postep: Postep | null }) {
  const granice = zadanie.dopuszczalne[w.id];
  const wyniki = postep?.probka.flatMap((v) => v.wyniki[w.id] ?? []) ?? [];
  const [min, max] = granice ?? (wyniki.length > 0 ? [Math.min(...wyniki), Math.max(...wyniki)] : [0, 0]);
  const [a, b] = [wynik(min, 3), wynik(max, 3)];
  const napis = wyniki.length === 0 && !granice ? '–' : `${a === b ? a : `${a} do ${b}`}${w.jednostka && `\u202f${w.jednostka}`}`;
  const ustaw = (nowe: [number, number]) => zmienZadanie((z) => ({ ...z, dopuszczalne: { ...z.dopuszczalne, [w.id]: nowe } }));
  return (
    <Popover.Root>
      <Popover.Trigger render={<Przycisk znak={null} rozwija aria-pressed={granice !== undefined} aria-label={`${w.symbol}, wyniki ${napis}`}><span className={css.liczbowy}>{napis}</span></Przycisk>} />
      <Popover.Portal>
        <Popover.Positioner positionMethod="fixed" className={NAKLADKA.warstwa} sideOffset={6} collisionPadding={8} align="end">
          <Popover.Popup className={`${NAKLADKA.menu} ${css.okienko}`}>
            <Popover.Title className={css.tytulOkienka}>Rozdaj tylko belki z wynikiem</Popover.Title>
            <div className={css.zakres} data-pola="">
              <label className={css.wierszZapisu}><span>Od</span><PustaLiczba nazwa="Od" jednostka={w.jednostka} wartosc={zaokraglona(min)} onZmiana={(v) => v !== null && v <= max && ustaw([v, max])} /></label>
              <label className={css.wierszZapisu}><span>Do</span><PustaLiczba nazwa="Do" jednostka={w.jednostka} wartosc={zaokraglona(max)} onZmiana={(v) => v !== null && v >= min && ustaw([min, v])} /></label>
            </div>
            {granice ? <Przyciski><Przycisk znak={Eraser} onClick={() => zmienZadanie((z) => { const { [w.id]: _, ...reszta } = z.dopuszczalne; return { ...z, dopuszczalne: reszta }; })}>Bez granic</Przycisk></Przyciski> : null}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
const zaokraglona = (v: number): number => doCyfr(v, 3);

// ---------------------------------------------------------------- typowe błędy

/** Taka część belek musi zdradzić błąd, żeby pytanie uznać za dobre do jego wykrycia. */
const PEWNIE = 0.9;

function Bledy({ zadanie, wielkosci, postep }: { zadanie: Zadanie; wielkosci: readonly Wielkosc[]; postep: Postep | null }) {
  const [nowy, ustawNowy] = useState(false);
  const gotowe = useMemo(() => gotoweBledy(zadanie.wzor, zadanie.dane), [zadanie.wzor, zadanie.dane]);
  const wlasne = zadanie.typoweBledy.filter((b) => !gotowe.some((g) => g.nazwa === b.nazwa));
  return (
    <section aria-label="Typowe błędy">
      <h2>Typowe błędy</h2>
      <ul className={css.lista}>
        {[...gotowe, ...wlasne].map((b) => {
          const wybrany = zadanie.typoweBledy.some((q) => q.nazwa === b.nazwa);
          return (
            <li key={b.nazwa} className={css.blad}>
              <label className={css.wielkosc}>
                <input type="checkbox" checked={wybrany} onChange={() => zmienZadanie((z) => ({ ...z, typoweBledy: wybrany ? z.typoweBledy.filter((q) => q.nazwa !== b.nazwa) : [...z.typoweBledy, b] }))} />
                <span><Symbol>{b.nazwa}</Symbol></span>
              </label>
              {wybrany && postep?.bledy ? <Wykrywanie nazwa={b.nazwa} zadanie={zadanie} wielkosci={wielkosci} bledy={postep.bledy} /> : null}
            </li>
          );
        })}
      </ul>
      {nowy ? <NowyBlad zadanie={zadanie} onKoniec={() => ustawNowy(false)} /> : <Przyciski><Przycisk znak={Plus} onClick={() => ustawNowy(true)}><Dodaj />Błąd</Przycisk></Przyciski>}
    </section>
  );
}

function Wykrywanie({ nazwa, zadanie, wielkosci, bledy }: { nazwa: string; zadanie: Zadanie; wielkosci: readonly Wielkosc[]; bledy: NonNullable<Postep['bledy']> }) {
  const udzial = bledy.find((b) => b.nazwa === nazwa)?.udzial;
  if (!udzial) return null;
  const pytane = new Set(zadanie.pytania.map((p) => p.wielkosc));
  const wykrywa = (w: Wielkosc): number => udzial[w.id] ?? 0;
  const [pewne, czasem] = [wielkosci.filter((w) => pytane.has(w.id) && wykrywa(w) >= PEWNIE), wielkosci.filter((w) => pytane.has(w.id) && wykrywa(w) > 0)];
  const lista = (w: readonly Wielkosc[]) => w.map((q, i) => <span key={q.id}>{i > 0 ? ', ' : ''}<Symbol>{symbolWielkosci(q, zadanie)}</Symbol></span>);
  if (pewne.length > 0) return <p className={css.dopisek}>Widać go w {lista(pewne)}</p>;
  const pomoze = wielkosci.find((w) => !pytane.has(w.id) && wykrywa(w) >= PEWNIE);
  return (
    <div className={css.uwaga}>
      <p><TriangleAlert size={16} aria-hidden />{czasem.length > 0 ? 'Te pytania wykryją go tylko u części osób.' : 'Żadne pytanie go nie wykryje.'}</p>
      {pomoze ? <Przyciski><Przycisk znak={Plus} onClick={() => dodajPytanie(pomoze, wielkosci)}><span>Zapytaj o <Symbol>{symbolWielkosci(pomoze, zadanie)}</Symbol></span></Przycisk></Przyciski> : null}
    </div>
  );
}

const WSPOLCZYNNIKI = [['parametry.gammaC', 'γ_C'], ['parametry.gammaS', 'γ_S'], ['parametry.alfaCC', 'α_cc'], ['parametry.gammaGsup', 'γ_G'], ['parametry.gammaQ', 'γ_Q'], ['parametry.ksi', 'ξ w kombinacji']] as const;

/** Własny błąd to liczba, którą student bierze zamiast właściwej. */
function NowyBlad({ zadanie, onKoniec }: { zadanie: Zadanie; onKoniec: () => void }) {
  const opcje = useMemo(() => [
    ...WSPOLCZYNNIKI.map(([sciezka, nazwa]) => ({ id: sciezka, nazwa: nazwa.replace('_', ''), sciezki: [sciezka], jednostka: '' })),
    ...pola(zadanie.wzor).filter((p) => p.sciezki.length > 0 && typeof p.wartosc === 'number').map((p) => ({ id: p.id, nazwa: p.nazwa, sciezki: p.sciezki, jednostka: p.jednostka })),
  ], [zadanie.wzor]);
  const [id, ustawId] = useState<string>(WSPOLCZYNNIKI[0][0]);
  const [zla, ustawZla] = useState<number | null>(null);
  const [nazwa, ustawNazwe] = useState('');
  const wybrana = wymagane(opcje.find((o) => o.id === id), 'wybrana liczba');
  const pelna = nazwa.trim() || (zla === null ? '' : `${wybrana.nazwa} = ${wartosc(zla)}`);
  const gotowy = zla !== null && !zadanie.typoweBledy.some((b) => b.nazwa === pelna);
  const zapisz = (liczba: number) => {
    zmienZadanie((z) => ({ ...z, typoweBledy: [...z.typoweBledy, { nazwa: pelna, zmiana: Object.fromEntries(wybrana.sciezki.map((s) => [s, liczba])) }] }));
    onKoniec();
  };
  return (
    <form className={css.nowyBlad} onSubmit={(e) => { e.preventDefault(); if (gotowy) zapisz(zla); }}>
      <div className={css.wierszZapisu}><span>Student bierze złe</span><Wybor nazwa="Co student bierze źle" wartosc={id} opcje={opcje.map((o) => ({ wartosc: o.id, etykieta: o.nazwa }))} onZmiana={ustawId} /></div>
      <div className={css.wierszZapisu}><span>Na przykład</span><PustaLiczba nazwa="Zła wartość" jednostka={wybrana.jednostka} wartosc={zla} onZmiana={ustawZla} /></div>
      <label className={css.wierszZapisu}><span>Nazwa błędu</span><span className={POLE.ramka}><input className={css.tekstowe} value={nazwa} maxLength={120} placeholder={pelna} onChange={(e) => ustawNazwe(e.target.value)} /></span></label>
      <Przyciski><Przycisk znak={Plus} type="submit" disabled={!gotowy}>Dodaj błąd</Przycisk><Przycisk znak={X} onClick={onKoniec}>Anuluj</Przycisk></Przyciski>
    </form>
  );
}
