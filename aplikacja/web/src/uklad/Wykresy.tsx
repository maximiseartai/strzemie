/** Trzy wykresy tej samej konstrukcji, każdy na własnym rysunku, tak jak oddaje się je na papierze. */
import { useMemo, type PointerEvent } from 'react';
import { Table2 } from 'lucide-react';
import type { Uklad } from '@strzemie/uklady';
import { useUklad } from '../stan/uklad.ts';
import { Pusto, Przycisk } from '../ui/index.tsx';
import { useKamera } from '../kamera/ekran.ts';
import { DymekKombinacji } from './DymekKombinacji.tsx';
import { jestKratownica } from '@strzemie/edycja/uklad';
import { Liczby } from './Nakladka.tsx';
import { NosnoscGranicznaRamy } from './Nosnosc.tsx';
import { nazwyWezlow } from './nazwy.ts';
import { poleTekstu } from '../ui/etykiety.ts';
import { ZnakPrzegubu, ZnakSlupa, type Znak } from '../ui/znaki.tsx';
import { kadruj, rozmiesc } from './rozmieszczenie.ts';
import { ustaw as ustawRysowanie, useRysowanie, type ZamiastWykresow } from './stan.ts';
import { TabeleKonstrukcji } from './Tabele.tsx';
import { useKombinacja, useWidziany } from './useWidziany.ts';
import { wskaz } from './wskazywanie.ts';
import { WyboczenieRamy } from './Wyboczenie.tsx';
import { obwiedniaPretow, wykresPretow, type WykresNaPrecie } from './wykres.ts';
import { jestObliczona, type Obliczona, type Wielkosc } from './wynik.ts';
import { useRozmiar } from '../ui/rozmiar.ts';
import css from './wykresy.module.css';
import cssWykresow from '../wykresy/wykresy.module.css';
import cssRysunku from './rysunek.module.css';
import { pl } from '@strzemie/silnik/zapis';

const WYKRESY: readonly { id: Wielkosc; nazwa: string; jednostka: string }[] = [
  { id: 'M', nazwa: 'Moment zginający', jednostka: 'kNm' }, { id: 'V', nazwa: 'Siła poprzeczna', jednostka: 'kN' }, { id: 'N', nazwa: 'Siła podłużna', jednostka: 'kN' },
];

const POWODY = { pusto: 'Najpierw narysuj pręt.', bezPodpor: 'Najpierw dodaj podpory.', nieStoi: 'Konstrukcja się nie trzyma, więc nie ma w niej sił.', bezObciazen: 'Bez obciążenia nie ma czego rysować.' } as const;

const najwiekszaRzedna = (u: Uklad, id: Wielkosc, telefon: boolean): number => (jestKratownica(u) ? RZEDNA.kratownicy : id === 'M' && !telefon ? RZEDNA.duza : RZEDNA.mala);

const ZAMIAST = [{ id: 'tabela', nazwa: 'Tabela', znak: Table2 }, { id: 'wyboczenie', nazwa: 'Wyboczenie', znak: ZnakSlupa }, { id: 'nosnosc', nazwa: 'Nośność graniczna', znak: ZnakPrzegubu }] as const satisfies readonly { id: ZamiastWykresow; nazwa: string; znak: Znak }[];

function Przelaczniki({ teraz }: { teraz: ZamiastWykresow | null }) {
  return ZAMIAST.map(({ id, nazwa, znak }) => <Przycisk key={id} znak={znak} aria-pressed={teraz === id} onClick={() => ustawRysowanie({ zamiastWykresow: teraz === id ? null : id })}>{nazwa}</Przycisk>);
}

export function WykresyKonstrukcji({ telefon }: { telefon: boolean }) {
  const u = useUklad((s) => s.uklad)!;
  const { wynik: w } = useWidziany(u);
  const zamiast = useRysowanie((s) => s.zamiastWykresow);

  if (!jestObliczona(w) || w.stan === 'bezObciazen') return <Pusto>{w.stan === 'blad' ? w.tresc : POWODY[w.stan as keyof typeof POWODY]}</Pusto>;
  const widoczne = WYKRESY.filter(({ id }) => id === 'N' || !jestKratownica(u));

  if (zamiast === 'tabela') return <TabeleKonstrukcji u={u} w={w} powrot={<Przelaczniki teraz={zamiast} />} />;

  if (zamiast === 'nosnosc') return <NosnoscGranicznaRamy u={u} w={w} powrot={<Przelaczniki teraz={zamiast} />} />;

  if (zamiast === 'wyboczenie') return <WyboczenieRamy u={u} w={w} powrot={<Przelaczniki teraz={zamiast} />} />;

  return (
    <div className={css.zTabela}>
      <header className={cssWykresow.nadTabela}><Przelaczniki teraz={null} /></header>
      <div className={css.wykresy} data-ile={widoczne.length} tabIndex={0} role="region" aria-label="Wykresy">
        {widoczne.map((q) => <Wykres key={q.id} u={u} w={w} telefon={telefon} {...q} />)}
      </div>
    </div>
  );
}

const konceNajwiekszego = (u: Uklad, id: string): ReadonlySet<string> => new Set(u.prety.flatMap((p) => (p.id === id ? [p.od, p.do] : [])));

/** Największa rzędna, px. Moment ma większy rysunek, bo to o niego najczęściej chodzi. */
const RZEDNA = { duza: 60, mala: 40, kratownicy: 14 } as const;

function zLiczbamiNaRysunku(wykres: WykresNaPrecie, szer: number): WykresNaPrecie {
  return {
    ...wykres, podpisy: wykres.podpisy.map((p) => {
      const { x0, x1 } = poleTekstu(p);

      return { ...p, x: p.x + Math.max(-x0, 0) - Math.max(x1 - szer, 0) };
    }),
  };
}

function Wykres({ u, w, telefon, id, nazwa, jednostka }: { u: Uklad; w: Obliczona; telefon: boolean; id: Wielkosc; nazwa: string; jednostka: string }) {
  const [podlacz, { szer, wys }] = useRozmiar();
  const rzedna = najwiekszaRzedna(u, id, telefon);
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

  const linie = !k ? [] : (w.obwiednia ? obwiedniaPretow(u, w, w.obwiednia, k, id, rzedna) : wykresPretow(u, w, k, id, rzedna, 'wszystkie')).map((q) => zLiczbamiNaRysunku(q, szer));
  const nazwy = k && r ? nazwyWezlow(bez, k, { ...r, podpisy: [] }, konceNajwiekszego(u, w.naj[id].pret), linie.flatMap((q) => q.podpisy.map(poleTekstu))) : [];

  return (
    <figure className={css.wykres}>
      <figcaption>{w.obwiednia ? `Obwiednia: ${nazwa.charAt(0).toLowerCase()}${nazwa.slice(1)}` : nazwa}, {jednostka}</figcaption>
      <div ref={podlacz} className={css.pole}>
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
