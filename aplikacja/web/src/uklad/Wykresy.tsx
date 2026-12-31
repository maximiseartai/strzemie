/** Trzy wykresy tej samej konstrukcji, każdy na własnym rysunku, tak jak oddaje się je na papierze. */
import { useMemo, type PointerEvent } from 'react';
import type { Uklad } from '@strzemie/uklady';
import { poPorazce } from '../stan/porazka.ts';
import { useUklad } from '../stan/uklad.ts';
import { Rysunki } from '../druk/Rysunki.tsx';
import { Pusto } from '../ui/index.tsx';
import { useKamera } from '../kamera/ekran.ts';
import { DymekKombinacji } from './DymekKombinacji.tsx';
import { jestKratownica } from '@strzemie/edycja/uklad';
import { Liczby } from './Nakladka.tsx';
import { NosnoscGranicznaRamy } from './Nosnosc.tsx';
import { nazwyWezlow } from './nazwy.ts';
import { PasekWykresow } from './PasekWykresow.tsx';
import { poleTekstu } from '../ui/etykiety.ts';
import { kadruj, rozmiesc } from './rozmieszczenie.ts';
import { ustaw as ustawRysowanie, useRysowanie } from './stan.ts';
import { TabeleKonstrukcji } from './Tabele.tsx';
import { useKombinacja, useWidziany } from './useWidziany.ts';
import { WykresyNaPapierze } from './WykresyNaPapierze.tsx';
import { wskaz } from './wskazywanie.ts';
import { WyboczenieRamy } from './Wyboczenie.tsx';
import { obwiedniaPretow, wykresPretow, type WykresNaPrecie } from './wykres.ts';
import { type Obliczona, type Wielkosc } from './wynik.ts';
import { useRozmiar } from '../ui/rozmiar.ts';
import css from './wykresy.module.css';
import cssRysunku from './rysunek.module.css';
import { pl } from '@strzemie/silnik/zapis';

const WYKRESY: readonly { id: Wielkosc; nazwa: string; jednostka: string }[] = [
  { id: 'M', nazwa: 'Moment zginający', jednostka: 'kNm' }, { id: 'V', nazwa: 'Siła poprzeczna', jednostka: 'kN' }, { id: 'N', nazwa: 'Siła podłużna', jednostka: 'kN' },
];

const POWODY = { pusto: 'Najpierw narysuj pręt.', bezPodpor: 'Najpierw dodaj podpory.', nieStoi: 'Konstrukcja się nie trzyma, więc nie ma w niej sił.', bezObciazen: 'Bez obciążenia nie ma czego rysować.', liczyObwiednie: 'Liczę obwiednię.' } as const;

const najwiekszaRzedna = (u: Uklad, id: Wielkosc): number => (jestKratownica(u) ? RZEDNA.kratownicy : id === 'M' ? RZEDNA.duza : RZEDNA.mala);

export function WykresyKonstrukcji() {
  const u = useUklad((s) => s.uklad)!;
  const { co, wynik: w } = useWidziany(u);
  const zamiast = useRysowanie((s) => s.zamiastWykresow);

  if (w.stan !== 'gotowe') return <Pusto>{w.stan === 'blad' ? w.tresc : w.stan === 'obwiedniaNieudana' ? `Nie udało się policzyć obwiedni. ${poPorazce(w.powod, 'Każda zmiana ramy liczy ją od nowa.', 'Zmniejsz liczbę prętów albo obciążeń.')}` : POWODY[w.stan]}</Pusto>;
  const widoczne = WYKRESY.filter(({ id }) => id === 'N' || !jestKratownica(u));

  if (zamiast === 'tabela') return <TabeleKonstrukcji u={u} w={w} />;

  if (zamiast === 'nosnosc') return <NosnoscGranicznaRamy u={u} w={w} />;

  if (zamiast === 'wyboczenie') return <WyboczenieRamy u={u} w={w} />;

  return (
    <div className={css.zTabela}>
      <PasekWykresow teraz={null}><Rysunki tresc={() => <WykresyNaPapierze u={u} w={w} co={co} />} nazwa={u.nazwa} /></PasekWykresow>
      <div className={css.wykresy} data-ile={widoczne.length} tabIndex={0} role="region" aria-label="Wykresy">
        {widoczne.map((q) => <Wykres key={q.id} u={u} w={w} {...q} />)}
      </div>
    </div>
  );
}

const konceNajwiekszego = (u: Uklad, id: string): ReadonlySet<string> => new Set(u.prety.flatMap((p) => (p.id === id ? [p.od, p.do] : [])));

/** Największa rzędna, px. Moment ma większy rysunek, bo to o niego najczęściej chodzi. */
const RZEDNA = { duza: 60, mala: 40, naWaskim: 30, kratownicy: 14 } as const;

const SZEROKI_WYKRES_OD_PX = 544;

function zLiczbamiNaRysunku(wykres: WykresNaPrecie, szer: number): WykresNaPrecie {
  return {
    ...wykres, podpisy: wykres.podpisy.map((p) => {
      const { x0, x1 } = poleTekstu(p);

      return { ...p, x: p.x + Math.max(-x0, 0) - Math.max(x1 - szer, 0) };
    }),
  };
}

function Wykres({ u, w, id, nazwa, jednostka }: { u: Uklad; w: Obliczona; id: Wielkosc; nazwa: string; jednostka: string }) {
  const [podlacz, { szer, wys }] = useRozmiar();
  const rzedna = Math.min(najwiekszaRzedna(u, id), szer < SZEROKI_WYKRES_OD_PX ? RZEDNA.naWaskim : RZEDNA.duza);
  // Obciążenia i wymiary stoją na rysunku obok, tutaj zostaje konstrukcja i jeden wykres.
  const bez = useMemo((): Uklad => ({ ...u, obciazenia: [] }), [u]);
  const [az, el] = [useKamera((s) => s.az), useKamera((s) => s.el)];
  const k = useMemo(() => (szer > 0 ? kadruj(bez, { szer, wys }, { az, el }, { waski: true, nalozone: rzedna + 24, zWymiarami: false }) : null), [bez, szer, wys, az, el, rzedna]);
  const r = k && rozmiesc(bez, k, false);
  const miejsce = useKombinacja(u, w);
  const swoje = miejsce?.gdzie.co === id ? miejsce : null;

  const wskazTu = (e: PointerEvent<SVGSVGElement>) => {
    if (!k || !w.obwiednia) return;
    const pole = e.currentTarget.getBoundingClientRect();
    ustawRysowanie({ wskazane: wskaz(u, w.obwiednia, k, [e.clientX - pole.left, e.clientY - pole.top], id, rzedna) });
  };

  const linie = !k ? [] : (w.obwiednia ? obwiedniaPretow(u, w, w.obwiednia, k, id, rzedna) : wykresPretow(u, w, k, id, rzedna, 'wszystkie')).map((q) => zLiczbamiNaRysunku(q, szer));
  const tytul = w.obwiednia ? `Obwiednia: ${nazwa.charAt(0).toLowerCase()}${nazwa.slice(1)}` : nazwa;
  const nazwy = k && r ? nazwyWezlow(bez, k, { ...r, podpisy: [] }, konceNajwiekszego(u, w.naj[id].pret), linie.flatMap((q) => q.podpisy.map(poleTekstu))) : [];

  return (
    <figure className={css.wykres}>
      <figcaption>{tytul}, {jednostka}</figcaption>
      <div ref={podlacz} className={css.pole}>
        {r ? (
          <svg width={szer} height={wys} role="img" aria-label={`${nazwa}, największa wartość ${pl(Math.abs(w.naj[id].wartosc), 1)} ${jednostka} w pręcie ${w.naj[id].pret}`} className={`${cssRysunku.nakladka} ${css.rysunek}`} onPointerMove={wskazTu} onPointerDown={wskazTu} onPointerLeave={(e) => { if (e.pointerType === 'mouse') ustawRysowanie({ wskazane: null }); }}>
            {linie.map((q) => <path key={q.pret} className={cssRysunku.wykres} d={q.d} />)}
            {u.prety.map((p) => { const [a, b] = [r.wezly.get(p.od)!, r.wezly.get(p.do)!];

 return <line key={p.id} className={css.pret} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />; })}
            {r.podpory.map((p) => <g key={p.wezel} className={css.podpora} transform={p.transform}><path className={css.podloze} d={p.znak.podloze} /><path d={p.znak.kreski + p.znak.naBelce} /><path className={css.bryly} d={p.znak.bryly} /></g>)}
            {nazwy.map(({ wezel, x, y }) => <text key={wezel} className={cssRysunku.litera} data-nazwa={wezel} x={x} y={y}>{wezel}</text>)}
            <Liczby u={u} k={k} w={w} wykresy={linie} m={swoje} wysokosc={rzedna} />
          </svg>
        ) : null}
        {k && swoje ? <DymekKombinacji u={u} k={k} w={w} m={swoje} wysokosc={rzedna} lewo={0} prawo={szer} /> : null}
      </div>
    </figure>
  );
}
