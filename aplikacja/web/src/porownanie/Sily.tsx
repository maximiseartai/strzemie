/** Momenty i siły poprzeczne. Gdy obie belki mają je te same, rysujemy je raz i mówimy, skąd to się bierze. */
import type { WynikAnalizy } from '@strzemie/silnik';
import { liczba } from '../format.ts';
import { najwieksza, SILY, STAN, teSameSily, type Sila } from './wykresy.ts';
import css from './porownanie.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

type Ok = Extract<WynikAnalizy, { ok: true }>;

const WYSOKOSC = 72;
const NAZWA: Record<Sila, string> = { M: 'Moment zginający', V: 'Siła poprzeczna', T: 'Moment skręcający' };

export default function Sily({ a, b, szerokosc, waski }: { a: Ok; b: Ok; szerokosc: number; waski: boolean }) {
  const widoczne = SILY.filter((s) => s === 'M' || [a, b].some((q) => najwieksza(q.analiza.stany[STAN].sily[s]) > 0.05));
  const wspolne = widoczne.every((s) => teSameSily(a, b, s));
  const kolumna = waski ? szerokosc : (szerokosc - 24 * (widoczne.length - 1)) / widoczne.length;
  return (
    <section className={css.sily}>
      <h3>{wspolne ? 'Siły w belce są te same, bo zależą od obciążenia, a nie od przekroju' : 'Siły w belce'}</h3>
      <div>
        {widoczne.map((s) => <Wykres key={s} sila={s} a={a} b={teSameSily(a, b, s) ? null : b} szerokosc={kolumna} />)}
      </div>
    </section>
  );
}

/** @param b null = belki mają tę samą siłę. */
function Wykres({ sila, a, b, szerokosc }: { sila: Sila; a: Ok; b: Ok | null; szerokosc: number }) {
  const belki = b ? [a, b] : [a];
  const tablice = belki.map((q) => q.analiza.stany[STAN].sily[sila]);
  const L = Math.max(...belki.map((q) => wymagane(q.analiza.x.at(-1), 'położenie')));
  // Moment rysujemy po stronie rozciąganej, czyli dodatni w dół.
  const wDol = sila === 'M' ? 1 : -1;
  const [gora, dol] = [Math.max(...tablice.flatMap((t) => [...t].map((v) => -v * wDol)), 0), Math.max(...tablice.flatMap((t) => [...t].map((v) => v * wDol)), 0)];
  const px = WYSOKOSC / Math.max(gora + dol, 1e-9);
  const zero = gora * px + 1;
  const linia = (q: Ok, t: ArrayLike<number>) => Array.from(q.analiza.x, (x, i) => `${n((x / L) * szerokosc)} ${n(zero + wymagane(t[i], 'wartość') * wDol * px)}`).join('L');
  const naj = tablice.map((t) => liczba(t.reduce((m, v) => (Math.abs(v) > Math.abs(m) ? v : m), 0), sila === 'V' ? 'sila' : 'moment'));
  const ostatnia = belki.length - 1;
  return (
    <figure>
      <figcaption>{NAZWA[sila]} {b ? <><span>{naj[0]}</span> </> : null}<b>{naj[ostatnia]}</b> {sila === 'V' ? 'kN' : 'kNm'}</figcaption>
      <svg width={szerokosc} height={WYSOKOSC + 2} aria-hidden>
        <path d={`M0 ${n(zero)}L${linia(wymagane(belki[ostatnia], 'belka'), wymagane(tablice[ostatnia], 'tablica'))}L${n((wymagane(belki[ostatnia]?.analiza.x.at(-1), 'położenie') / L) * szerokosc)} ${n(zero)}Z`} className={css.styczne} />
        {b ? <path d={`M${linia(a, wymagane(tablice[0], 'tablica'))}`} className={css.wzor} /> : null}
        <line x1="0" x2={szerokosc} y1={zero} y2={zero} className={css.zero} />
      </svg>
    </figure>
  );
}

const n = (v: number): number => Math.round(v * 10) / 10;
