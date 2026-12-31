/** Przeguby w belce: lista z położeniem, rodzaj po znaku, rysunek ruchu, który połączenie puszcza, i siły, które przenosi. */
import { memo } from 'react';
import { rodzajPrzegubu, RODZAJE_PRZEGUBOW, zaokraglijX, type IdRodzajuPrzegubu, type PrzegubBelki, type RodzajPrzegubu } from '@strzemie/silnik';
import { zJednostka } from '../format.ts';
import { znakPrzegubu } from '../schemat/symbole.ts';
import { useAnaliza } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { edytuj, ustawPrzegub, zakresPrzegubu, zmienPrzegub, zmienRaz } from './edycja.ts';
import { Element, Liczba, useZaznaczony } from './pola.tsx';
import { BELKA, Figura, PLOTNO, Wolne, type Ruch } from './ruchy.tsx';
import { WyborZRysunku } from './WyborZRysunku.tsx';
import css from './podpora.module.css';
import wspolne from './dane.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const RODZAJE = Object.keys(RODZAJE_PRZEGUBOW) as IdRodzajuPrzegubu[];
const PODPIS: Partial<Record<IdRodzajuPrzegubu, string>> = { przegubPrzesuwny: 'Przegub przesuwny' };
const RUCHY = ['pion', 'wzdluz', 'obrot'] as const satisfies readonly Ruch[];
/** Siła, która znika razem z zabranym połączeniem. */
const ZERO: Record<Ruch, string> = { pion: 'V = 0', wzdluz: 'N = 0', obrot: 'M = 0' };

export const nazwaPrzegubu = (g: Pick<PrzegubBelki, 'zwalnia'>): string => {
  const k = rodzajPrzegubu(g);
  return k ? RODZAJE_PRZEGUBOW[k].nazwa.toLowerCase() : 'przecięcie';
};

function Znak({ zwalnia }: Pick<PrzegubBelki, 'zwalnia'>) {
  const [yGora, yDol] = [12, 28];
  const z = znakPrzegubu({ zwalnia }, { x: 28, yGora, yDol, skala: 1.1 });
  return (
    <svg className={css.znak} viewBox="0 0 56 40" aria-hidden>
      <rect className={css.belka} x={2} y={yGora} width={52} height={yDol - yGora} />
      <path className={css.przerwa} d={z.przerwa} />
      <path className={css.podloze} d={z.krawedzie} />
      <path d={z.kreski} />
      <path className={css.bryly} d={z.bryly} />
    </svg>
  );
}

export function Przeguby() {
  const przeguby = useProjekt((s) => s.projekt.belka.przeguby);
  const zaznaczony = useZaznaczony('przegub');
  if (!przeguby?.length) return null;
  return (
    <ul className={wspolne.lista} aria-label="Przeguby">
      {przeguby.map((g, i) => <WierszPrzegubu key={g.id} g={g} nr={i} zaznaczony={g.id === zaznaczony} />)}
    </ul>
  );
}

const WierszPrzegubu = memo(function WierszPrzegubu({ g, nr, zaznaczony }: { g: PrzegubBelki; nr: number; zaznaczony: boolean }) {
  const min = useProjekt((s) => zakresPrzegubu(s.projekt, g.id).min);
  const max = useProjekt((s) => zakresPrzegubu(s.projekt, g.id).max);
  return (
    <Element
      zaznaczenie={{ rodzaj: 'przegub', id: g.id }} zaznaczony={zaznaczony} miejsce={`belka.przeguby.${nr}`} nazwa={`Przegub ${g.id}`}
      opis={`Przegub ${g.id}, ${nazwaPrzegubu(g)}`} usunNazwa="Usuń przegub"
      pola={<Liczba nazwa={`Położenie przegubu ${g.id}`} jednostka="m" wartosc={g.x} miejsca={2} krok={0.05} krokDuzy={0.5} min={min} max={max} onZmiana={(x) => edytuj(`przegub:${g.id}:x`, (p) => ustawPrzegub(p, g.id, x))} />}
    >
      <WyborZRysunku
        nazwa="Rodzaj przegubu" wartosc={rodzajPrzegubu(g)} odRazu={RODZAJE.length}
        opcje={RODZAJE.map((k) => ({ wartosc: k, nazwa: RODZAJE_PRZEGUBOW[k].nazwa, podpis: PODPIS[k] ?? RODZAJE_PRZEGUBOW[k].nazwa, rysunek: <Znak zwalnia={RODZAJE_PRZEGUBOW[k].zwalnia} /> }))}
        onZmiana={(k) => zmienRaz((p) => ustawPrzegub(zmienPrzegub(g.id, { zwalnia: RODZAJE_PRZEGUBOW[k].zwalnia })(p), g.id, g.x))}
      />
      <RuchyPrzegubu g={g} />
      <SilyWPrzegubie g={g} />
    </Element>
  );
});

function RuchyPrzegubu({ g }: { g: PrzegubBelki }) {
  const x = 78;
  const { yGora, yDol } = BELKA;
  const z = znakPrzegubu(g, { x, yGora, yDol, skala: 1.7 });
  const wolne = RUCHY.filter((r) => g.zwalnia[r]);
  const rodzaj = rodzajPrzegubu(g);
  const opis: RodzajPrzegubu['opis'] = rodzaj ? RODZAJE_PRZEGUBOW[rodzaj].opis : `W tym miejscu ${wolne.map((r) => ZERO[r]).join(', ')}.`;
  // Nad belką jest miejsce na obrót, a pod nią na przesunięcia.
  const od = g.zwalnia.obrot ? 0 : 22;
  const doo = g.zwalnia.pion || g.zwalnia.wzdluz ? PLOTNO.wys : 68;
  return (
    <Figura
      klucz={rodzaj ?? JSON.stringify(g.zwalnia)} x={x} k={-1} ruchy={wolne} opis={opis} od={od} wys={doo - od}
      belka={<rect className={css.belka} x={x + 5} y={yGora} width={PLOTNO.szer - 8 - x - 5} height={yDol - yGora} />}
    >
      <rect className={css.belka} x={8} y={yGora} width={x - 5 - 8} height={yDol - yGora} />
      <path className={css.kreski} d={z.kreski} />
      <path className={css.bryly} d={z.bryly} />
      <Wolne x={x} k={-1} ruchy={wolne} dopisek={ZERO} />
    </Figura>
  );
}

/** Co przechodzi przez połączenie z jednej części na drugą. Tego, co jest zerem, nie powtarzamy, bo mówi o tym rysunek. */
function SilyWPrzegubie({ g }: { g: PrzegubBelki }) {
  const wynik = useAnaliza();
  if (!wynik.ok) return null;
  const { x, sgn } = wynik.analiza;
  const i = x.indexOf(zaokraglijX(g.x));
  const naj = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.max(Math.abs(wymagane(a[i], 'wartość')), Math.abs(wymagane(b[i], 'wartość')));
  const sily = [
    ...(g.zwalnia.pion ? [] : [{ litera: 'V', nazwa: 'Siła poprzeczna', wartosc: zJednostka(naj(sgn.Vmin, sgn.Vmax), 'sila') }]),
    ...(g.zwalnia.obrot ? [] : [{ litera: 'M', nazwa: 'Moment', wartosc: zJednostka(naj(sgn.Mmin, sgn.Mmax), 'moment') }]),
    ...(g.zwalnia.wzdluz || !sgn.N ? [] : [{ litera: 'N', nazwa: 'Siła wzdłuż', wartosc: zJednostka(naj(sgn.N.min, sgn.N.max), 'sila') }]),
  ];
  if (i < 0) return null;
  return <dl className={css.wartosci}>{sily.map((s) => <div key={s.litera}><dt>{s.nazwa} <b>{s.litera}</b></dt><dd>do {s.wartosc}</dd></div>)}</dl>;
}
