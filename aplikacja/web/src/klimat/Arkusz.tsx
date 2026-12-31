import { useMemo } from 'react';
import { Calculator, RotateCcw } from 'lucide-react';
import { klimatRamy, ZRODLA_MIAST, type Czesc, type KlimatNaRamie } from '@strzemie/klimat';
import type { Uklad } from '@strzemie/uklady';
import { Kroki } from '../obliczenia/Slad.tsx';
import { Zwiniete } from '../obliczenia/Zwiniete.tsx';
import cssObliczen from '../obliczenia/obliczenia.module.css';
import { useUklad, zmienUklad } from '../stan/uklad.ts';
import { Dymek, Przycisk, Pusto, Segmenty } from '../ui/index.tsx';
import { jestPoprawiony, wrocDoPoliczonego } from '@strzemie/edycja/schematy';
import { PolaKlimatu } from './Kolumna.tsx';
import { NazwaUkladu } from './NazwaUkladu.tsx';
import { PrzekrojHali } from './Rysunek.tsx';
import { miastoUstawien, useKlimat, useUstawienia } from './stan.ts';
import css from './klimat.module.css';

type Co = 'snieg' | 'wiatr';

const CZESCI = [{ wartosc: 'snieg', etykieta: 'Śnieg' }, { wartosc: 'wiatr', etykieta: 'Wiatr' }] as const satisfies readonly { wartosc: Co; etykieta: string }[];

const PIERWSZY: Record<Co, string> = { snieg: 'SN1', wiatr: 'WIATR1' };

const wybierz = (wybrany: string): void => useKlimat.setState({ wybrany });

export function ArkuszKlimatu({ telefon }: { telefon: boolean }) {
  const u = useUklad((s) => s.uklad)!;
  const ustawienia = useUstawienia(u);
  const wybrany = useKlimat((s) => s.wybrany) ?? PIERWSZY.snieg;
  const co: Co = wybrany.startsWith('WIATR') ? 'wiatr' : 'snieg';
  const k = klimatRamy(u, ustawienia);

  if (!k.ok) return <Pusto>{k.powod}</Pusto>;
  const miasto = miastoUstawien(ustawienia);

  return (
    <div className={css.arkusz} {...(telefon && { tabIndex: 0, role: 'region', 'aria-label': 'Śnieg i wiatr' })}>
      <div className={css.gora}>
        <Segmenty nazwa="Śnieg albo wiatr" wartosc={co} opcje={CZESCI} onZmiana={(v) => wybierz(PIERWSZY[v])} />
        <Uklady czesc={k[co]} wybrany={wybrany} />
      </div>
      <Obciazenie u={u} k={k} czesc={k[co]} wybrany={wybrany} telefon={telefon} />
      {telefon ? <div className={css.pola}><PolaKlimatu u={u} ustawienia={ustawienia} /></div> : null}
      <Rachunek czesc={k[co]} wybrany={wybrany} />
      <p className={css.norma}>
        Liczone z PN-EN 1991-1-3:2005 i PN-EN 1991-1-4:2008 z polskimi załącznikami z tych wydań. Osobnych załączników z 2010 r. nie sprawdziliśmy u źródła. Jeżeli masz je pod ręką, porównaj strefę, śnieg na gruncie i ciśnienie wiatru, a inne wartości wpisz pod „Attyka, dach i własne wartości”.
        {miasto ? ` Strefy dla miasta ${miasto.nazwa} odczytaliśmy z map: ${ZRODLA_MIAST.snieg}, i ${ZRODLA_MIAST.wiatr}. Wysokość to stacja meteorologiczna w tym mieście (${ZRODLA_MIAST.wysokosc}), więc wpisz wysokość swojej działki.` : ''}
      </p>
    </div>
  );
}

const schematCzesci = (czesc: Czesc, wybrany: string) => (czesc.ok ? (czesc.schematy.find((s) => s.id === wybrany) ?? czesc.schematy[0]) : undefined);

function Uklady({ czesc, wybrany }: { czesc: Czesc; wybrany: string }) {
  const s = schematCzesci(czesc, wybrany);

  if (!czesc.ok || czesc.schematy.length < 2) return null;

  return (
    <div className={css.wybor} role="group" aria-label="Układ obciążenia">
      {czesc.schematy.map((q, i) => <Dymek key={q.id} tresc={<NazwaUkladu>{q.nazwa}</NazwaUkladu>}><button type="button" aria-pressed={q === s} onClick={() => wybierz(q.id)}><span className="tylko-czytnik">{q.id.replace(/\d+$/, '')} </span>{i + 1}<span className="tylko-czytnik">, {q.nazwa}</span></button></Dymek>)}
    </div>
  );
}

function Obciazenie({ u, k, czesc, wybrany, telefon }: { u: Uklad; k: KlimatNaRamie; czesc: Czesc; wybrany: string; telefon: boolean }) {
  const s = schematCzesci(czesc, wybrany);
  const obciazenia = useMemo(() => k.obciazenia.filter((o) => o.przypadek === s?.id), [k, s?.id]);

  if (!czesc.ok || !s) return <div className={css.bezRysunku}><Pusto>{czesc.ok ? czesc.uwagi[0] : czesc.powod}</Pusto></div>;
  const naRamie = u.przypadki.find((p) => p.id === s.id);

  return (
    <figure className={css.uklad}>
      <figcaption>
        <b>{s.id}, kN/m</b><span><NazwaUkladu>{s.nazwa}</NazwaUkladu></span>
        {naRamie && jestPoprawiony(u, naRamie) ? <Przycisk znak={RotateCcw} onClick={() => zmienUklad((q) => wrocDoPoliczonego(q, s.id))}>Na ramie masz własny. Wróć do policzonego</Przycisk> : null}
      </figcaption>
      <PrzekrojHali u={u} przypadki={k.przypadki} obciazenia={obciazenia} telefon={telefon} opis={`${s.id}, ${s.nazwa}`} />
    </figure>
  );
}

function Rachunek({ czesc, wybrany }: { czesc: Czesc; wybrany: string }) {
  const s = schematCzesci(czesc, wybrany);

  if (!czesc.ok) return null;

  return (
    <section className={cssObliczen.grupa} aria-label="Skąd te liczby">
      <h3 className={cssObliczen.tytulGrupy}>Skąd te liczby</h3>
      {czesc.rozdzialy.map((r) => <Zwiniete key={r.tytul} nazwa={r.tytul} znak={Calculator}><Kroki kroki={r.kroki} odsloniete={r.kroki.length} /></Zwiniete>)}
      {s ? <Zwiniete key={s.id} nazwa={`${s.id}, obciążenie ramy`} znak={Calculator}><Kroki kroki={s.kroki} odsloniete={s.kroki.length} /></Zwiniete> : null}
      {czesc.uwagi.map((t) => <p key={t} className={css.uwaga}>{t}</p>)}
    </section>
  );
}
