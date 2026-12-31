/** Trzy wykresy tej samej konstrukcji, każdy na własnym rysunku, tak jak oddaje się je na papierze. */
import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Table2 } from 'lucide-react';
import type { Uklad } from '@strzemie/uklady';
import { useUklad } from '../stan/uklad.ts';
import { Pusto, Przycisk } from '../ui/index.tsx';
import { useKamera } from '../kamera/ekran.ts';
import { DymekKombinacji } from './DymekKombinacji.tsx';
import { jestKratownica } from './model.ts';
import { Liczby } from './Nakladka.tsx';
import { nazwyWezlow } from './nazwy.ts';
import { poleTekstu } from '../ui/etykiety.ts';
import { kadruj, rozmiesc } from './rozmieszczenie.ts';
import { ustaw as ustawRysowanie, useRysowanie } from './stan.ts';
import { TabeleKonstrukcji } from './Tabele.tsx';
import { useKombinacja, useWidziany } from './useWidziany.ts';
import { wskaz } from './wskazywanie.ts';
import { obwiedniaPretow, wykresPretow } from './wykres.ts';
import { jestObliczona, type Obliczona, type Wielkosc } from './wynik.ts';
import css from './wykresy.module.css';
import cssWykresow from '../wykresy/wykresy.module.css';
import cssRysunku from './rysunek.module.css';
import { pl } from '@strzemie/silnik/zapis';

const WYKRESY: readonly { id: Wielkosc; nazwa: string; jednostka: string }[] = [
  { id: 'M', nazwa: 'Moment zginający', jednostka: 'kNm' }, { id: 'V', nazwa: 'Siła poprzeczna', jednostka: 'kN' }, { id: 'N', nazwa: 'Siła podłużna', jednostka: 'kN' },
];

const POWODY = { pusto: 'Najpierw narysuj pręt.', bezPodpor: 'Najpierw dodaj podpory.', nieStoi: 'Konstrukcja się nie trzyma, więc nie ma w niej sił.', bezObciazen: 'Bez obciążenia nie ma czego rysować.' } as const;

const najwiekszaRzedna = (u: Uklad, id: Wielkosc, telefon: boolean): number => (jestKratownica(u) ? RZEDNA.kratownicy : id === 'M' && !telefon ? RZEDNA.duza : RZEDNA.mala);

const Przelacznik = ({ tabela }: { tabela: boolean }) => <Przycisk znak={Table2} aria-pressed={tabela} onClick={() => ustawRysowanie({ tabela: !tabela })}>Tabela</Przycisk>;

export function WykresyKonstrukcji({ telefon }: { telefon: boolean }) {
  const u = useUklad((s) => s.uklad)!;
  const { wynik: w } = useWidziany(u);
  const tabela = useRysowanie((s) => s.tabela);

  if (!jestObliczona(w) || w.stan === 'bezObciazen') return <Pusto>{w.stan === 'blad' ? w.tresc : POWODY[w.stan as keyof typeof POWODY]}</Pusto>;
  const widoczne = WYKRESY.filter(({ id }) => id === 'N' || !jestKratownica(u));

  if (tabela) return <TabeleKonstrukcji u={u} w={w} powrot={<Przelacznik tabela />} />;

  return (
    <div className={css.zTabela}>
      <header className={cssWykresow.nadTabela}><Przelacznik tabela={false} /></header>
      <div className={css.wykresy} data-ile={widoczne.length} tabIndex={0} role="region" aria-label="Wykresy">
        {widoczne.map((q) => <Wykres key={q.id} u={u} w={w} telefon={telefon} {...q} />)}
      </div>
    </div>
  );
}

const konceNajwiekszego = (u: Uklad, id: string): ReadonlySet<string> => new Set(u.prety.flatMap((p) => (p.id === id ? [p.od, p.do] : [])));

/** Największa rzędna, px. Moment ma większy rysunek, bo to o niego najczęściej chodzi. */
const RZEDNA = { duza: 60, mala: 40, kratownicy: 14 } as const;

function Wykres({ u, w, telefon, id, nazwa, jednostka }: { u: Uklad; w: Obliczona; telefon: boolean; id: Wielkosc; nazwa: string; jednostka: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const rzedna = najwiekszaRzedna(u, id, telefon);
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
  const k = useMemo(() => (szer > 0 ? kadruj(bez, { szer, wys }, { az, el }, { telefon: true, nalozone: rzedna + 24, zWymiarami: false }) : null), [bez, szer, wys, az, el, rzedna]);
  const r = k && rozmiesc(bez, k, telefon);
  const miejsce = useKombinacja(u, w);
  const swoje = miejsce?.gdzie.co === id ? miejsce : null;

  const wskazTu = (e: PointerEvent<SVGSVGElement>) => {
    if (!k || !w.obwiednia) return;
    const pole = e.currentTarget.getBoundingClientRect();
    ustawRysowanie({ wskazane: wskaz(u, w.obwiednia, k, [e.clientX - pole.left, e.clientY - pole.top], id, rzedna) });
  };

  const linie = !k ? [] : w.obwiednia ? obwiedniaPretow(u, w, w.obwiednia, k, id, rzedna) : wykresPretow(u, w, k, id, rzedna, 'wszystkie');
  const nazwy = k && r ? nazwyWezlow(bez, k, { ...r, podpisy: [] }, konceNajwiekszego(u, w.naj[id].pret), linie.flatMap((q) => q.podpisy.map(poleTekstu))) : [];

  return (
    <figure className={css.wykres}>
      <figcaption>{w.obwiednia ? `Obwiednia: ${nazwa.charAt(0).toLowerCase()}${nazwa.slice(1)}` : nazwa}, {jednostka}</figcaption>
      <div ref={ref} className={css.pole}>
        {r ? (
          <svg width={szer} height={wys} role="img" aria-label={`${nazwa}, największa wartość ${pl(Math.abs(w.naj[id].wartosc), 1)} ${jednostka} w pręcie ${w.naj[id].pret}`} className={`${cssRysunku.nakladka} ${css.rysunek}`} onPointerMove={wskazTu} onPointerDown={wskazTu} onPointerLeave={(e) => { if (e.pointerType === 'mouse') ustawRysowanie({ wskazane: null }); }}>
            {linie.map((q) => <path key={q.pret} className={cssRysunku.wykres} d={q.d} />)}
            {u.prety.map((p) => { const [a, b] = [r.wezly.get(p.od)!, r.wezly.get(p.do)!];

 return <line key={p.id} className={css.pret} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />; })}
            {r.podpory.map((p) => <g key={p.wezel} className={css.podpora} transform={p.transform}><path className={css.podloze} d={p.znak.podloze} /><path d={p.znak.kreski + p.znak.naBelce} /><path className={css.bryly} d={p.znak.bryly} /></g>)}
            {nazwy.map(({ wezel, x, y }) => <text key={wezel} className={cssRysunku.litera} data-nazwa={wezel} x={x} y={y}>{wezel}</text>)}
            {k ? <Liczby u={u} k={k} w={w} wykresy={linie} m={swoje} wysokosc={rzedna} /> : null}
          </svg>
        ) : null}
        {k && swoje ? <DymekKombinacji u={u} k={k} w={w} m={swoje} wysokosc={rzedna} lewo={0} prawo={szer} /> : null}
      </div>
    </figure>
  );
}
