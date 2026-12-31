/** Trzy wykresy tej samej konstrukcji, każdy na własnym rysunku, tak jak oddaje się je na papierze. */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Uklad } from '@strzemie/uklady';
import { useUklad } from '../stan/uklad.ts';
import { Pusto } from '../ui/index.tsx';
import { useKamera } from './kamera.ts';
import { jestKratownica } from '@strzemie/edycja/uklad';
import { kadruj, rozmiesc } from './rozmieszczenie.ts';
import { wykresPretow } from './wykres.ts';
import { jestObliczona, wynikRamy, type Obliczona, type Wielkosc } from './wynik.ts';
import css from './wykresy.module.css';
import cssRysunku from './rysunek.module.css';

const WYKRESY: readonly { id: Wielkosc; nazwa: string; jednostka: string }[] = [
  { id: 'M', nazwa: 'Moment zginający', jednostka: 'kNm' }, { id: 'V', nazwa: 'Siła poprzeczna', jednostka: 'kN' }, { id: 'N', nazwa: 'Siła podłużna', jednostka: 'kN' },
];
const POWODY = { pusto: 'Najpierw narysuj pręt.', bezPodpor: 'Najpierw dodaj podpory.', nieStoi: 'Konstrukcja się nie trzyma, więc nie ma w niej sił.', bezObciazen: 'Bez obciążenia nie ma czego rysować.' } as const;

const wys0 = (id: Wielkosc, telefon: boolean): number => (id === 'M' && !telefon ? RZEDNA.duza : RZEDNA.mala);

export function WykresyKonstrukcji({ telefon }: { telefon: boolean }) {
  const u = useUklad((s) => s.uklad)!;
  const w = wynikRamy(u);
  if (!jestObliczona(w) || w.stan === 'bezObciazen') return <Pusto>{w.stan === 'blad' ? w.tresc : POWODY[w.stan as keyof typeof POWODY]}</Pusto>;
  const widoczne = WYKRESY.filter(({ id }) => id === 'N' || !jestKratownica(u));
  return (
    <div className={css.wykresy} data-ile={widoczne.length}>
      {widoczne.map((q) => <Wykres key={q.id} u={u} w={w} telefon={telefon} {...q} />)}
    </div>
  );
}

/** Największa rzędna, px. Moment ma większy rysunek, bo to o niego najczęściej chodzi. */
const RZEDNA = { duza: 60, mala: 40 } as const;
function Wykres({ u, w, telefon, id, nazwa, jednostka }: { u: Uklad; w: Obliczona; telefon: boolean; id: Wielkosc; nazwa: string; jednostka: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const rzedna = wys0(id, telefon);
  const [{ szer, wys }, ustaw] = useState({ szer: 0, wys: 0 });
  useLayoutEffect(() => {
    const el = ref.current!;
    const zmierz = () => ustaw((r) => (r.szer === el.clientWidth && r.wys === el.clientHeight ? r : { szer: el.clientWidth, wys: el.clientHeight }));
    zmierz();
    const obserwator = new ResizeObserver(zmierz);
    obserwator.observe(el);
    return () => obserwator.disconnect();
  }, []);
  // Obciążenia i wymiary stoją na rysunku obok, tutaj zostaje konstrukcja i jeden wykres.
  const bez = useMemo((): Uklad => ({ ...u, obciazenia: [] }), [u]);
  const [az, el] = [useKamera((s) => s.az), useKamera((s) => s.el)];
  const k = useMemo(() => (szer > 0 ? kadruj(bez, { lewo: 0, prawo: szer, gora: 0, dol: wys }, { az, el }, true, rzedna + 24, false) : null), [bez, szer, wys, az, el, rzedna]);
  const r = k && rozmiesc(bez, k, telefon);
  const linie = k ? wykresPretow(u, w, k, id, rzedna, 'wszystkie') : [];
  return (
    <figure className={css.wykres}>
      <figcaption>{nazwa}, {jednostka}</figcaption>
      <div ref={ref} className={css.pole}>
        {r ? (
          <svg width={szer} height={wys} role="img" aria-label={`${nazwa}, największa wartość ${Math.abs(w.naj[id].wartosc).toFixed(1).replace('.', ',')} ${jednostka} w pręcie ${w.naj[id].pret}`} className={cssRysunku.nakladka}>
            {linie.map((q) => <path key={q.pret} className={cssRysunku.wykres} d={q.d} />)}
            {u.prety.map((p) => { const [a, b] = [r.wezly.get(p.od)!, r.wezly.get(p.do)!]; return <line key={p.id} className={css.pret} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />; })}
            {r.podpory.map((p) => <g key={p.wezel} className={css.podpora} transform={p.transform}><path className={css.podloze} d={p.znak.podloze} /><path d={p.znak.kreski + p.znak.naBelce} /><path className={css.bryly} d={p.znak.bryly} /></g>)}
            {linie.flatMap((q) => q.podpisy.map((p) => <text key={`${q.pret}${p.x}${p.y}`} className={cssRysunku.rzedna} x={p.x} y={p.y} textAnchor={p.kotwica}>{p.tekst}</text>))}
          </svg>
        ) : null}
      </div>
    </figure>
  );
}
