/** Trzy wykresy tej samej konstrukcji, każdy na własnym rysunku, tak jak oddaje się je na papierze. */
import { useMemo, type PointerEvent } from 'react';
import type { Uklad } from '@strzemie/uklady';
import { poPorazce } from '../stan/porazka.ts';
import { useUklad } from '../stan/uklad.ts';
import { Rysunki } from '../druk/Rysunki.tsx';
import { Pusto } from '../ui/index.tsx';
import { useKamera } from '../kamera/ekran.ts';
import { DymekKombinacji } from './DymekKombinacji.tsx';
import { zarysowujeSie } from '@strzemie/edycja/momenty-po-rysach';
import { jestKratownica } from '@strzemie/edycja/uklad';
import { Liczby } from './Nakladka.tsx';
import { NosnoscGranicznaRamy } from './Nosnosc.tsx';
import { MomentyPoZarysowaniu } from './MomentyPoZarysowaniu.tsx';
import { PasekWykresow } from './PasekWykresow.tsx';
import { ustaw as ustawRysowanie, useRysowanie } from './stan.ts';
import { TabeleKonstrukcji } from './Tabele.tsx';
import { useKombinacja, useWidziany } from './useWidziany.ts';
import { WykresyNaPapierze } from './WykresyNaPapierze.tsx';
import { wskaz } from './wskazywanie.ts';
import { WyboczenieRamy } from './Wyboczenie.tsx';
import { ulozWykres } from './uloz-wykres.ts';
import { type Obliczona, type Wielkosc } from './wynik.ts';
import { useRozmiar } from '../ui/rozmiar.ts';
import { najechanie } from '../gest/najechanie.ts';
import css from './wykresy.module.css';
import cssRysunku from './rysunek.module.css';
import { pl } from '@strzemie/silnik/zapis';

const WYKRESY: readonly { id: Wielkosc; nazwa: string; jednostka: string }[] = [
  { id: 'M', nazwa: 'Moment zginający', jednostka: 'kNm' }, { id: 'V', nazwa: 'Siła poprzeczna', jednostka: 'kN' }, { id: 'N', nazwa: 'Siła podłużna', jednostka: 'kN' },
];

const POWODY = { pusto: 'Najpierw narysuj pręt.', bezPodpor: 'Najpierw dodaj podpory.', nieStoi: 'Konstrukcja się nie trzyma, więc nie ma w niej sił.', bezObciazen: 'Bez obciążenia nie ma czego rysować.', liczyObwiednie: 'Liczę obwiednię.' } as const;

export function WykresyKonstrukcji() {
  const u = useUklad((s) => s.uklad)!;
  const { co, wynik: w } = useWidziany(u);
  const zamiast = useRysowanie((s) => s.zamiastWykresow);

  if (w.stan !== 'gotowe') return <Pusto>{w.stan === 'blad' ? w.tresc : w.stan === 'obwiedniaNieudana' ? `Nie udało się policzyć obwiedni. ${poPorazce(w.powod, 'Każda zmiana ramy liczy ją od nowa.', 'Zmniejsz liczbę prętów albo obciążeń.')}` : POWODY[w.stan]}</Pusto>;
  const widoczne = WYKRESY.filter(({ id }) => id === 'N' || !jestKratownica(u));

  if (zamiast === 'tabela') return <TabeleKonstrukcji u={u} w={w} />;

  if (zamiast === 'poRysach' && zarysowujeSie(u)) return <MomentyPoZarysowaniu u={u} />;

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

function Wykres({ u, w, id, nazwa, jednostka }: { u: Uklad; w: Obliczona; id: Wielkosc; nazwa: string; jednostka: string }) {
  const [podlacz, { szer, wys }] = useRozmiar();
  const [az, el] = [useKamera((s) => s.az), useKamera((s) => s.el)];
  const ulozony = useMemo(() => (szer > 0 ? ulozWykres({ u, w, id, pole: { szer, wys }, strona: { az, el } }) : null), [u, w, id, szer, wys, az, el]);
  const miejsce = useKombinacja(u, w);
  const swoje = miejsce?.gdzie.co === id ? miejsce : null;

  const wskazTu = (e: PointerEvent<SVGSVGElement>) => {
    if (!ulozony || !w.obwiednia) return;
    const pole = e.currentTarget.getBoundingClientRect();
    ustawRysowanie({ wskazane: wskaz(u, w.obwiednia, ulozony.k, [e.clientX - pole.left, e.clientY - pole.top], id, ulozony.rzedna) });
  };

  const tytul = w.obwiednia ? `Obwiednia: ${nazwa.charAt(0).toLowerCase()}${nazwa.slice(1)}` : nazwa;

  return (
    <figure className={css.wykres}>
      <figcaption>{tytul}, {jednostka}</figcaption>
      <div ref={podlacz} className={css.pole}>
        {ulozony ? (
          <svg width={szer} height={wys} role="img" aria-label={`${nazwa}, największa wartość ${pl(Math.abs(w.naj[id].wartosc), 1)} ${jednostka} w pręcie ${w.naj[id].pret}`} className={`${cssRysunku.nakladka} ${css.rysunek}`} {...najechanie(wskazTu, () => ustawRysowanie({ wskazane: null }))} onPointerDown={wskazTu}>
            {ulozony.linie.map((q) => <path key={q.pret} className={cssRysunku.wykres} d={q.d} />)}
            {u.prety.map((p) => {
              const [a, b] = [ulozony.r.wezly.get(p.od)!, ulozony.r.wezly.get(p.do)!];

              return <line key={p.id} className={css.pret} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />;
            })}
            {ulozony.r.podpory.map((p) => <g key={p.wezel} className={css.podpora} transform={p.transform}><path className={css.podloze} d={p.znak.podloze} /><path d={p.znak.kreski + p.znak.naBelce} /><path className={css.bryly} d={p.znak.bryly} /></g>)}
            {ulozony.nazwy.map(({ wezel, x, y }) => <text key={wezel} className={cssRysunku.litera} data-nazwa={wezel} x={x} y={y}>{wezel}</text>)}
            <Liczby u={u} k={ulozony.k} w={w} wykresy={ulozony.linie} m={swoje} wysokosc={ulozony.rzedna} />
          </svg>
        ) : null}
        {ulozony && swoje ? <DymekKombinacji u={u} k={ulozony.k} w={w} m={swoje} wysokosc={ulozony.rzedna} lewo={0} prawo={szer} /> : null}
      </div>
    </figure>
  );
}
