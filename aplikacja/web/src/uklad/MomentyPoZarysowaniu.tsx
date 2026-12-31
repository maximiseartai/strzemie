import { useMemo, useState } from 'react';
import type { Uklad } from '@strzemie/uklady';
import { momentyPrzedIPo, skadZmianaMomentow, zalozeniaMomentowPoRysach, zdanieZmianyMomentow, type MomentyPrzedIPo } from '@strzemie/edycja/momenty-po-rysach';
import { liczba } from '../format.ts';
import { useKamera } from '../kamera/ekran.ts';
import { useUklad } from '../stan/uklad.ts';
import { poleTekstu } from '../ui/etykiety.ts';
import { Pusto } from '../ui/index.tsx';
import { useRozmiar } from '../ui/rozmiar.ts';
import { nazwyWezlow } from './nazwy.ts';
import { PasekWykresow } from './PasekWykresow.tsx';
import { coPoPorazce, useCzekaNaPoprawki } from './poprawki.ts';
import { kadruj, rozmiesc } from './rozmieszczenie.ts';
import css from './ruch.module.css';
import cssRysunku from './rysunek.module.css';
import { SZEROKI_WYKRES_OD_PX, wykresPretow, zLiczbamiNaRysunku } from './wykres.ts';
import cssWykresow from './wykresy.module.css';
import { zeStanem } from './wynik.ts';

const RZEDNA_PX = { szeroki: 60, waski: 30 } as const;

const MIEJSCE_NA_LICZBY_PX = 24;

interface NaEkranie {
  readonly sesja: number;
  readonly u: Uklad;
  readonly m: MomentyPrzedIPo;
}

function useMomentyPrzedIPo(u: Uklad, liczySie: boolean): NaEkranie | null {
  const sesja = useUklad((s) => s.sesja);
  const [poprzednie, zapamietaj] = useState<NaEkranie | null>(null);

  const nowe = useMemo(() => {
    const m = liczySie ? null : momentyPrzedIPo(u);

    return m && { sesja, u, m };
  }, [sesja, u, liczySie]);

  if (nowe && poprzednie !== nowe) zapamietaj(nowe);

  return liczySie && poprzednie?.sesja === sesja ? poprzednie : nowe;
}

function RysunekMomentow({ u, m }: { u: Uklad; m: MomentyPrzedIPo }) {
  const [podlacz, { szer, wys }] = useRozmiar();
  const jak = szer < SZEROKI_WYKRES_OD_PX ? 'waski' : 'szeroki';
  const rzedna = RZEDNA_PX[jak];
  const bez = useMemo((): Uklad => ({ ...u, obciazenia: [] }), [u]);
  const [az, el] = [useKamera((s) => s.az), useKamera((s) => s.el)];
  const k = useMemo(() => (szer > 0 ? kadruj(bez, { szer, wys }, { az, el }, { waski: true, nalozone: rzedna + MIEJSCE_NA_LICZBY_PX, zWymiarami: false }) : null), [bez, szer, wys, az, el, rzedna]);

  const stany = useMemo(() => {
    const [przed, po] = [zeStanem(u, m.wynik, m.przed, 'gotowe'), zeStanem(u, m.wynik, m.po, 'gotowe')];
    const wspolna = Math.abs(przed.naj.M.wartosc) > Math.abs(po.naj.M.wartosc) ? przed.naj : po.naj;

    return { przed: { ...przed, naj: wspolna }, po: { ...po, naj: wspolna } };
  }, [u, m]);

  const r = k && rozmiesc(bez, k, false);
  const [przed, po] = k ? [wykresPretow(u, stany.przed, k, 'M', rzedna, 'najwieksza'), wykresPretow(u, stany.po, k, 'M', rzedna, jak === 'waski' ? 'najwieksza' : 'wszystkie').map((q) => zLiczbamiNaRysunku(q, szer))] : [[], []];
  const nazwy = k && r ? nazwyWezlow(bez, k, { ...r, podpisy: [] }, new Set(), po.flatMap((q) => q.podpisy.map(poleTekstu))) : [];

  return (
    <div ref={podlacz} className={css.rysunek}>
      {r ? (
        <svg width={szer} height={wys} role="img" aria-label="Moment zginający przed zarysowaniem i po nim" className={cssRysunku.nakladka}>
          {po.map((q) => <path key={q.pret} className={cssRysunku.wykres} d={q.d} />)}
          <path className={css.przedRysami} d={przed.map((q) => q.d).join('')} />
          {u.prety.map((p) => {
            const [a, b] = [r.wezly.get(p.od), r.wezly.get(p.do)];

            return a && b ? <line key={p.id} className={cssWykresow.pret} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} /> : null;
          })}
          {r.podpory.map((p) => <g key={p.wezel} className={cssWykresow.podpora} transform={p.transform}><path className={cssWykresow.podloze} d={p.znak.podloze} /><path d={p.znak.kreski + p.znak.naBelce} /></g>)}
          {nazwy.map(({ wezel, x, y }) => <text key={wezel} className={cssRysunku.litera} data-nazwa={wezel} x={x} y={y}>{wezel}</text>)}
          {po.flatMap((q) => q.podpisy.map((p) => <text key={`${q.pret}${p.x}${p.y}`} className={cssRysunku.rzedna} x={p.x} y={p.y} textAnchor={p.kotwica}>{p.tekst}</text>))}
        </svg>
      ) : null}
    </div>
  );
}

const Legenda = () => (
  <p className={css.legenda}>
    <span><svg width="28" height="10" aria-hidden="true"><path className={css.przedRysami} d="M0 5H28" /></svg>bez rys i skurczu</span>
    <span><svg width="28" height="10" aria-hidden="true"><path className={cssRysunku.wykres} d="M0 5H28" /></svg>po latach, z rysami i skurczem</span>
  </p>
);

function Wynik({ u, m, liczySie }: { u: Uklad; m: MomentyPrzedIPo; liczySie: boolean }) {
  return (
    <div className={css.tresc}>
      <RysunekMomentow u={u} m={m} />
      <section className={css.opis} aria-label="Momenty po zarysowaniu ramy" tabIndex={0}>
        {liczySie ? <p role="status">Liczą się nowe momenty. Te są jeszcze sprzed zmiany.</p> : null}
        <h2>{zdanieZmianyMomentow(u, m)}.</h2>
        <p>{skadZmianaMomentow(m)}</p>
        <Legenda />
        <table>
          <thead><tr><th scope="col">Moment, kNm</th><th scope="col">Bez rys</th><th scope="col">Po latach</th></tr></thead>
          <tbody>{m.wiersze.map((q) => <tr key={q.klucz}><th scope="row">{q.nazwa}, {q.miejsce}</th><td>{liczba(q.przedKNm, 'moment')}</td><td>{liczba(q.poKNm, 'moment')}</td></tr>)}</tbody>
        </table>
        {zalozeniaMomentowPoRysach(u).map((z) => <p key={z} className={css.dopisek}>{z}</p>)}
      </section>
    </div>
  );
}

export function MomentyPoZarysowaniu({ u }: { u: Uklad }) {
  const liczySie = useCzekaNaPoprawki(u);
  const naEkranie = useMomentyPrzedIPo(u, liczySie);

  return (
    <div className={css.strona}>
      <PasekWykresow teraz="poRysach" />
      {naEkranie ? <Wynik u={naEkranie.u} m={naEkranie.m} liczySie={liczySie} /> : <Pusto>{liczySie ? 'Liczy się rama po zarysowaniu.' : ['Nie udało się policzyć ramy po zarysowaniu.', coPoPorazce(u)].filter(Boolean).join(' ')}</Pusto>}
    </div>
  );
}
