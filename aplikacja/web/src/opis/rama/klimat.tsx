import type { ReactNode } from 'react';
import { klimatRamy, OPIS_TERENU_SNIEGU, OPIS_TERENU_WIATRU, type Czesc, type KlimatNaRamie } from '@strzemie/klimat';
import type { Uklad } from '@strzemie/uklady';
import { zapis } from '../../format.ts';
import { NazwaUkladu } from '../../klimat/NazwaUkladu.tsx';
import notka from '../../notka/notka.module.css';
import { TekstNaKartce } from '../../notka/TekstNaKartce.tsx';
import { Wzor } from '../../obliczenia/Wzor.tsx';
import { zapiszWynik } from '../../obliczenia/zapis.ts';
import { bezZer } from '../../uklad/rozmieszczenie.ts';
import { jestPoprawiony } from '@strzemie/edycja/schematy';
import type { WierszListy } from '../kartka.ts';
import { krokiZNaglowkiem } from '../kroki.tsx';
import { Lista } from '../pozycja.tsx';
import css from './rama.module.css';

const RODZINY = ['snieg', 'wiatr'] as const;

const dachSlowami = ({ rodzaj, ...reszta }: KlimatNaRamie['dane']['hala']['dach']): string =>
  (rodzaj === 'plaski' ? 'dach płaski' : `dach ${rodzaj} ${'spadek' in reszta ? bezZer(reszta.spadek, 1) : ''}°`);

function daneHali({ dane: { miejscowosc, wysokoscNpm, snieg, wiatr, hala } }: KlimatNaRamie): WierszListy[] {
  const { rozpietosc, dlugosc, okap, dach, rozstaw, attyka, odSzczytu } = hala;

  return [
    ['Miejsce', `${miejscowosc ? `${miejscowosc}, ` : ''}${zapis(wysokoscNpm, 0)}\u202fm nad poziomem morza`],
    ['Śnieg', `strefa ${snieg.strefa}. ${OPIS_TERENU_SNIEGU[snieg.teren].opis}`],
    ['Wiatr', `strefa ${wiatr.strefa}, kategoria terenu ${wiatr.teren}. ${OPIS_TERENU_WIATRU[wiatr.teren]}`],
    ['Hala', `${bezZer(rozpietosc)} × ${bezZer(dlugosc)}\u202fm, okap ${bezZer(okap)}\u202fm, ${dachSlowami(dach)}${attyka ? `, attyka ${bezZer(attyka)}\u202fm` : ''}`],
    ['Rama', `co ${bezZer(rozstaw)}\u202fm, ${odSzczytu === undefined ? 'w środku hali' : `${bezZer(odSzczytu)}\u202fm od szczytu`}`],
  ];
}

type RozdzialKlimatu = Extract<Czesc, { ok: true }>['rozdzialy'][number];

function Wielkosci({ tytul, kroki }: RozdzialKlimatu) {
  return (
    <div>
      <h3>{tytul}</h3>
      <table className={`${notka.tabela} ${css.wielkosci}`}>
        <thead><tr><th scope="col">Wielkość</th><th scope="col">Symbol</th><th scope="col">Wartość</th><th scope="col" className={notka.doLewej}>Skąd</th></tr></thead>
        <tbody>{kroki.map((k, i) => <tr key={`${k.symbol} ${i}`}><th scope="row">{k.nazwa}</th><td><Wzor tex={k.symbol} /></td><td><b>{zapiszWynik(k.wynik, k.jednostka)}</b></td><td className={`${notka.doLewej} ${notka.lamany}`}>{k.punkt || k.opis}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

const NAZWA_RODZINY = { snieg: 'Śnieg na dachu', wiatr: 'Wiatr na ścianach i dachu' } as const;

function wlasneUklady(u: Uklad): string {
  const symbole = u.przypadki.filter((p) => jestPoprawiony(u, p)).map((p) => p.id);

  return symbole.length > 0 ? `Na ramie poprawiono ręcznie: ${symbole.join(', ')}. Ich wartości nie wynikają z tego rachunku.` : '';
}

export function rozdzialKlimatu(u: Uklad, pelne: boolean): ReactNode[] {
  const k = u.klimat && klimatRamy(u, u.klimat);

  if (!k) return [];

  if (!k.ok) return [<p key="powod">Śnieg i wiatr są sprzed zmiany ramy. {k.powod}</p>];
  const wlasne = wlasneUklady(u);

  const rodzina = (co: (typeof RODZINY)[number]): ReactNode[] => {
    const czesc = k[co];

    if (!czesc.ok) return [<div key={co}><h3>{NAZWA_RODZINY[co]}</h3><p>{czesc.powod}</p></div>];
    const uwagi = czesc.uwagi.map((t) => <p key={t}>{t}</p>);

    if (!pelne) return [...czesc.rozdzialy.map((r) => <Wielkosci key={r.tytul} {...r} />), ...uwagi];

    return [
      ...czesc.rozdzialy.flatMap((r) => krokiZNaglowkiem(`${co} ${r.tytul}`, <h3>{r.tytul}</h3>, r.kroki)),
      ...czesc.schematy.flatMap((s) => krokiZNaglowkiem(s.id, <h3>{s.id}. <NazwaUkladu>{s.nazwa}</NazwaUkladu></h3>, s.kroki)),
      ...uwagi,
    ];
  };

  return [
    <Lista key="dane" wiersze={daneHali(k)} />,
    ...RODZINY.flatMap(rodzina),
    ...(wlasne ? [<p key="wlasne"><TekstNaKartce>{wlasne}</TekstNaKartce></p>] : []),
  ];
}
