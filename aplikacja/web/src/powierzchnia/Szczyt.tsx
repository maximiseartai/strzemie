/** Siła w punkcie płyty: ta sama liczba na trzech siatkach. Rośnie razem z siatką, więc nie mówi nic o płycie, dopóki siła nie stoi na polu. */
import { useMemo } from 'react';
import { Square } from 'lucide-react';
import type { Powierzchnia, Punkt, Siatka } from '@strzemie/powierzchnie';
import { zapis } from '../format.ts';
import { zmienPowierzchnie } from '../stan/powierzchnia.ts';
import { Przycisk } from '../ui/index.tsx';
import { zmienObciazenie } from '@strzemie/edycja/powierzchnia';
import type { PowodPorazki } from '../stan/wykonawcy.ts';
import { zaznacz, useEkran } from './stan.ts';
import { SIATKI, useSzczyt } from './wynik.ts';
import css from './powierzchnia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const SLAD = 200;
const NAZWY = ['Rzadka', 'Zwykła', 'Gęsta'] as const;

const DLACZEGO_BEZ_MOMENTU = { nieStoi: 'Policzy się, gdy płyta będzie się trzymać.', pozaBetonem: 'Ta siła stoi poza płytą, więc jej nie zgina.' } as const;

const NIE_WYSZLO = { awaria: 'nie udało się policzyć', zaDlugo: 'liczyło się za długo' } as const satisfies Record<PowodPorazki, string>;

export function Szczyt({ p }: { p: Powierzchnia }) {
  const wReku = useEkran((s) => s.ciagnie !== null);
  const zaznaczone = useEkran((s) => s.zaznaczone);
  const sily = p.praca === 'plyta' ? p.obciazenia.filter((o) => o.rodzaj === 'sila') : [];
  // Ta, o której mówi zaznaczenie, a bez niego pierwsza bez pola.
  const sila = sily.find((o) => zaznaczone?.co === 'obciazenie' && o.id === zaznaczone.id) ?? sily.find((o) => !o.slad);
  const miejsce = useMemo((): Punkt | null => (sila && !wReku ? { x: sila.x, y: sila.y } : null), [sila?.x, sila?.y, wReku]);
  const { wartosci, nieudane } = useSzczyt(p, miejsce);
  if (!sila) return null;
  const { slad } = sila;
  const wszystkie = wartosci.length === SIATKI.length;

  for (const { stan } of wartosci) {
    if (stan !== 'policzona') return <section className={css.blok} aria-label="Szczyt pod siłą"><h2>Moment pod siłą</h2><p className={css.podSiatkami}>{DLACZEGO_BEZ_MOMENTU[stan]}</p></section>;
  }

  return (
    <section className={css.blok} aria-label="Szczyt pod siłą">
      <h2>{slad ? 'Moment pod siłą ma teraz wartość' : 'Szczyt pod siłą nic nie znaczy'}</h2>
      <dl className={css.siatki}>
        {NAZWY.map((nazwa, i) => {
          const w = wartosci[i];
          const v = w?.stan === 'policzona' ? w.wartosc : null;
          return (
            <div key={nazwa}>
              <Wycinek siatka={v?.siatka ?? null} srodek={{ x: sila.x, y: sila.y }} />
              <dt>{nazwa} siatka</dt>
              <dd>{v ? <><strong>{zapis(Math.abs(v.wartosc), 1)}</strong>{'\u202f'}kNm/m</> : nieudane ? NIE_WYSZLO[nieudane] : 'liczę'}</dd>
            </div>
          );
        })}
      </dl>
      <p className={css.podSiatkami}>{slad ? 'Gęstsza siatka już prawie nic nie zmienia.' : wszystkie ? 'Płyta jest ta sama, zmieniły się tylko trójkąty. Im mniejsze, tym większa liczba, i tak bez końca.' : 'Ta sama płyta na coraz mniejszych trójkątach.'}</p>
      {slad ? null : <Przycisk znak={Square} onClick={() => { zmienPowierzchnie((q) => zmienObciazenie(q, sila.id, (o) => (o.rodzaj === 'sila' && 'x' in o ? { ...o, slad: { a: SLAD, b: SLAD } } : o))); zaznacz({ co: 'obciazenie', id: sila.id }); }}>Postaw siłę na polu {SLAD} × {SLAD}{'\u202f'}mm</Przycisk>}
    </section>
  );
}

/** Prawdziwe trójkąty z obliczeń wokół siły, m od niej. */
const ZASIEG = 0.6;
function Wycinek({ siatka, srodek }: { siatka: Siatka | null; srodek: Punkt }) {
  const d = useMemo(() => {
    if (!siatka) return '';
    const { x, y, trojkaty } = siatka;
    const X = (i: number) => Math.round((wymagane(x[i], 'położenie') - srodek.x + ZASIEG) * 1000) / 10;
    const Y = (i: number) => Math.round((srodek.y + ZASIEG - wymagane(y[i], 'rzędna')) * 1000) / 10;
    let s = '';
    for (let t = 0; t < trojkaty.length; t += 3) {
      const n = [wymagane(trojkaty[t], 'trójkąt'), wymagane(trojkaty[t + 1], 'trójkąt'), wymagane(trojkaty[t + 2], 'trójkąt')] as const;
      if (n.every((i) => Math.abs(wymagane(x[i], 'położenie') - srodek.x) > ZASIEG || Math.abs(wymagane(y[i], 'rzędna') - srodek.y) > ZASIEG)) continue;
      s += `M${X(n[0])} ${Y(n[0])}L${X(n[1])} ${Y(n[1])}L${X(n[2])} ${Y(n[2])}Z`;
    }
    return s;
  }, [siatka, srodek.x, srodek.y]);
  return <svg viewBox={`0 0 ${ZASIEG * 200} ${ZASIEG * 200}`} aria-hidden><path d={d} />{siatka ? <circle cx={ZASIEG * 100} cy={ZASIEG * 100} r={3} /> : null}</svg>;
}
