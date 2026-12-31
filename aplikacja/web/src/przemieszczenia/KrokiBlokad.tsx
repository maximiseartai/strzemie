/** Metoda przemieszczeń w kolejności z zajęć: niewiadome, wzory, łańcuch, stany, współczynniki, równania, siły i dwie kontrole. */
import { bezResztek, najwiekszyModul } from '@strzemie/uklady';
import { memo, useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  indeksPrzyczyny, iloczyn2, kontrolaStatyczna, kontroleRozwiazania, odPrzypadku, pracaObciazen, PROG_KONTROLI, rownaniaPrzemieszczen, silyKoncowe, silyWezla, stanPrzy, symbole, symbolStopnia, tex4, texNazwy, wolneRazem, wykresJednostkowy, wykresPrzyczyny, znaczenieMetodyPrzemieszczen,
  type MetodaPrzemieszczen, type Niewiadoma, type Oznaczenia, type Symbole, type Plaski, type PretMetody, type Przyczyna, type RownaniaPrzemieszczen, type StanMetody, type TypPreta,
} from '@strzemie/metody';
import { Pojecie } from '../obliczenia/Pojecie.tsx';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { luk } from '../schemat/ksztalty.ts';
import { dana, W4 } from './liczby.ts';
import { Kroki, type KrokMetody } from './Krok.tsx';
import { doProcentu, krokKontroli } from './KrokKontroli.tsx';
import { krokRamyNaLiterach } from './KrokNaLiterach.tsx';
import { krokZnaczenia, type RownanieZeZnaczeniem } from './KrokZnaczenia.tsx';
import { krokNaprezen, krokProfili } from './KrokiProfili.tsx';
import { wKolorze, znakStanu } from './kolory-stanow.ts';
import { razem, zPlusem } from './KrokiSil.tsx';
import type { Podstawa } from './obliczenia.ts';
import { jestBelka, Plotno } from './Plotno.tsx';
import { lamana, Nazwy, Podpory, pretNaEkranie, Schemat, type Punkt, type Rzut } from './rysunek/index.ts';
import { BlokadyNaRysunku } from './RysunekBlokad.tsx';
import { ustaw, usePrzemieszczenia, useSymbole } from './stan.ts';
import { wykresKoncowy, Wykresy } from './Wykresy.tsx';
import css from './przemieszczenia.module.css';
import { doCyfr } from '@strzemie/silnik/zapis';
import { wPare, wymagane } from '@strzemie/silnik/krotki';

const naw = (v: number): string => (v < 0 ? `(${tex4(v)})` : tex4(v));
/** Liczba razy sztywność: 1,333 EI, a zamiast 1 EI samo EI. */
const razySztywnosc = (v: number, EI: number, litery: string): string => { const k = bezResztek(v, EI) / EI; return k === 0 ? '0' : Math.abs(Math.abs(k) - 1) < 1e-9 ? `${k < 0 ? '-' : ''}${litery}` : `${tex4(k)}\\,${litery}`; };

export const symbolNiewiadomej = (z: Niewiadoma): string => (z.co === 'obrot' ? `\\varphi_{${texNazwy(z.wezel)}}` : `${z.ruch === 'x' ? 'u' : 'v'}_{${texNazwy(z.wezel)}}`);
/** Dwie litery końców pręta: pierwsza mówi, przy którym węźle jest siła. */
const konce = (p: PretMetody, koniec: 'od' | 'do'): string => { const [a, b] = koniec === 'od' ? p.konce : [p.konce[1], p.konce[0]]; return a.length + b.length > 2 ? `\\text{${a}–${b}}` : `${a}${b}`; };
const naKoncu = (co: string, p: PretMetody, koniec: 'od' | 'do'): string => `${co}_{${konce(p, koniec)}}`;
const psi = (p: PretMetody): string => naKoncu('\\psi', p, 'od');
/** Obroty stoją w rad, a przemieszczenia w m, więc w równaniach są pomnożone przez EI. */
export const rownanieBlokady = (m: MetodaPrzemieszczen, r: RownaniaPrzemieszczen, i: number, jak: 'litery' | 'liczby', indeks: string, { wBlokadzie, sztywnosc }: Symbole): string => {
  const z = m.niewiadome.map((_, k) => `z_{${k + 1}}`);
  const lewa = jak === 'litery' ? [...z.map((q, k) => `r_{${i + 1}${k + 1}}${q}`), `${wBlokadzie}_{${i + 1}${indeks}}`] : [...z.map((q, k) => `${tex4(wymagane(r.r[i]?.[k], 'współczynnik r') / m.EI)}\\,${sztywnosc}${q}`), tex4(wymagane(r.wolne[i], 'wyraz wolny'))];
  return `${zPlusem(lewa)} = 0`;
};

const STRONY = { gora: 'góra', dol: 'dół', lewa: 'lewa', prawa: 'prawa' } as const;
/** Która strona pręta jest rozciągana przy końcu. Moment zgodny z zegarem rozciąga na początku pręta stronę po prawej ręce, a na końcu po lewej. */
export function stronaRozciagana(p: PretMetody, koniec: 'od' | 'do', M: number): string {
  const s = Math.sign(M) * (koniec === 'od' ? 1 : -1);
  const [x, y] = [p.poprzek[0] * s, p.poprzek[1] * s];
  return Math.abs(y) >= Math.abs(x) ? STRONY[y > 0 ? 'dol' : 'gora'] : STRONY[x > 0 ? 'prawa' : 'lewa'];
}

const procent = (v: number, naj: number): number => (naj > 1e-9 ? (100 * Math.abs(v)) / naj : 0);

/** Wzory transformacyjne na literach. */
const wzory = (p: PretMetody, zTablic: boolean, sztywnosc: string): { koniec: 'od' | 'do'; tex: string }[] => {
  const [a, b] = wPare(p.konce, (w) => `\\varphi_{${texNazwy(w)}}`);
  const [EI, l] = [`${sztywnosc}_{${konce(p, 'od')}}`, `l_{${konce(p, 'od')}}`];
  const plus = (k: 'od' | 'do') => (zTablic ? ` + ${naKoncu('M^{\\circ}', p, k)}` : '');
  switch (p.typ) {
    case 'utwierdzony': return [
      { koniec: 'od', tex: `${naKoncu('M', p, 'od')} = \\frac{2${EI}}{${l}}\\,(2${a} + ${b} - 3${psi(p)})${plus('od')}` },
      { koniec: 'do', tex: `${naKoncu('M', p, 'do')} = \\frac{2${EI}}{${l}}\\,(2${b} + ${a} - 3${psi(p)})${plus('do')}` },
    ];
    case 'przegubDo': return [{ koniec: 'od', tex: `${naKoncu('M', p, 'od')} = \\frac{3${EI}}{${l}}\\,(${a} - ${psi(p)})${plus('od')}` }];
    case 'przegubOd': return [{ koniec: 'do', tex: `${naKoncu('M', p, 'do')} = \\frac{3${EI}}{${l}}\\,(${b} - ${psi(p)})${plus('do')}` }];
    case 'przegubowy': case 'wspornik': return [];
    default: return p.typ satisfies never;
  }
};

const NAZWA_TYPU: Record<TypPreta, string> = { utwierdzony: 'sztywny z obu stron', przegubDo: 'z przegubem na końcu', przegubOd: 'z przegubem na początku', przegubowy: 'z przegubem z obu stron', wspornik: 'wspornik' };
const czynneKonce = (p: PretMetody): ('od' | 'do')[] => ({ utwierdzony: ['od', 'do'], przegubDo: ['od'], przegubOd: ['do'], przegubowy: [], wspornik: [] } as const)[p.typ].slice();

interface Wspolne { m: MetodaPrzemieszczen; przyczyny: readonly Przyczyna[]; o: Oznaczenia; s: Symbole; indeks: string }

/** Kroki nie zależą od blokad w ręku, więc ciągnięcie ich nie odświeża. */
export const KrokiBlokad = memo(function KrokiBlokad({ podstawa, metoda: m }: { podstawa: Podstawa; metoda: MetodaPrzemieszczen }) {
  const { przyczyny } = podstawa;
  const { o, para, wybranyStan, wybranaKontrola } = usePrzemieszczenia(useShallow((s) => ({ o: s.oznaczenia, para: s.para, wybranyStan: s.wybranyStan, wybranaKontrola: s.kontrola })));
  const r = useMemo(() => rownaniaPrzemieszczen(m, przyczyny), [m, przyczyny]);
  const naKartce = useMemo(() => rownaniaPrzemieszczen(m, przyczyny, 4), [m, przyczyny]);
  const po = useMemo(() => stanPrzy(m, przyczyny, r.z), [m, przyczyny, r]);
  const sily = useMemo(() => silyKoncowe(m, przyczyny, r.z), [m, przyczyny, r]);
  // Obie kontrole liczą z przemieszczeń zapisanych czterema cyframi, bo takie student przepisuje dalej.
  const statyczna = useMemo(() => kontrolaStatyczna(m, przyczyny, naKartce.z), [m, przyczyny, naKartce]);
  const kontrole = useMemo(() => kontroleRozwiazania(m.wprost, stanPrzy(m, przyczyny, naKartce.z), przyczyny), [m, przyczyny, naKartce]);
  const indeks = razem(o, przyczyny, 'przemieszczenia');
  const s = symbole(o);
  const skn = symbolStopnia(s.stopienKinematyczny);
  const w: Wspolne = { m, przyczyny, o, s, indeks };
  const { niewiadome, EI } = m;
  const [obroty, przesuwy] = [niewiadome.filter((z) => z.co === 'obrot'), niewiadome.filter((z) => z.co === 'przesuw')];
  const wsporniki = m.prety.filter((p) => p.typ === 'wspornik');
  const pierwszy = m.prety.find((p) => czynneKonce(p).length > 0);

  const bladStatyczny = Math.max(
    procent(statyczna.X, statyczna.najwiekszaSila), procent(statyczna.Y, statyczna.najwiekszaSila), procent(statyczna.M, statyczna.najwiekszyMoment), ...statyczna.wezly.map((q) => procent(q.M, q.najwiekszy)),
  );

  const kroki: KrokMetody[] = [
    {
      id: 'skn', tytul: 'Stopień kinematycznej niewyznaczalności', wynik: `${skn} = ${niewiadome.length}`, pytanie: { co: skn, wartosc: niewiadome.length, jednostka: '' },
      tresc: (
        <>
          <Wzor tex={`${skn} = \\Sigma\\varphi + \\Sigma\\Delta = ${obroty.length} + ${przesuwy.length} = ${niewiadome.length}`} />
          <ul className={css.litery}>{niewiadome.map((z, i) => <li key={i}><Wzor tex={`z_{${i + 1}} = ${symbolNiewiadomej(z)}`} /> <span>{z.co === 'obrot' ? `obrót węzła ${z.wezel}` : `przesuw węzła ${z.wezel} ${z.ruch === 'x' ? 'w prawo' : 'w dół'}`}</span></li>)}</ul>
          {wsporniki.length > 0 ? <p>{wsporniki.length > 1 ? 'Wsporniki' : 'Wspornik'} {wsporniki.map((p) => p.id).join(' i ')} nie {wsporniki.length > 1 ? 'mają' : 'ma'} niewiadomych. {wsporniki.length > 1 ? 'Ich siły wynikają' : 'Jego siły wynikają'} z równowagi, więc węzeł dostaje je jak zwykłe obciążenie.</p> : null}
        </>
      ),
    },
    ...krokProfili(podstawa),
    {
      id: 'wzory', tytul: 'Wzory transformacyjne',
      tresc: (
        <>
          <UmowaZnakow />
          <table className={css.skladniki}>
            <thead><tr><th scope="col">Pręt</th><th scope="col">Połączenie</th><th scope="col">l, m</th><th scope="col">{s.sztywnosc}</th></tr></thead>
            <tbody>{m.prety.map((p) => <tr key={p.id}><th scope="row">{p.id}</th><td>{NAZWA_TYPU[p.typ]}</td><td>{dana(p.L)}</td><td>{W4(p.EI / EI)}</td></tr>)}</tbody>
          </table>
          <div className={css.uklad}>{m.prety.flatMap((p) => wzory(p, true, s.sztywnosc).map((q) => <Wzor key={`${p.id}-${q.koniec}`} tex={q.tex} />))}</div>
          <p><Wzor tex="M^{\circ}" /> to moment od obciążenia na pręcie, gdy oba węzły stoją w miejscu.</p>
        </>
      ),
    },
    ...(przesuwy.length > 0 ? [{
      id: 'lancuch', tytul: 'Łańcuch kinematyczny',
      wynik: przesuwy.length === 1 ? m.prety.filter((p) => p.wLancuchu && wymagane(m.jednostkowe[obroty.length], 'stan jednostkowy').ruch.psi[p.nr] !== 0).slice(0, 3).map((p) => `${psi(p)} = ${tex4(wymagane(m.jednostkowe[obroty.length]?.ruch.psi[p.nr], 'obrót cięciwy'))}`).join(',\\; ') || undefined : undefined,
      tresc: <Lancuch {...w} />,
    } satisfies KrokMetody] : []),
    {
      id: 'stany', tytul: niewiadome.length > 0 ? 'Stany z = 1 i stan od obciążenia' : 'Stan od obciążenia',
      pytanie: pierwszy && niewiadome.length > 0 ? { co: `${naKoncu('M', pierwszy, wymagane(czynneKonce(pierwszy)[0], 'czynny koniec'))}^{(1)} : ${s.sztywnosc}`, wartosc: wymagane(m.jednostkowe[0]?.momenty[pierwszy.nr], 'momenty pręta')[wymagane(czynneKonce(pierwszy)[0], 'czynny koniec')] / EI, jednostka: '' } : undefined,
      tresc: <Stany {...w} wybrany={wybranyStan} />,
    },
    {
      id: 'wspolczynniki', tytul: 'Reakcje w blokadach', pytanie: niewiadome.length > 0 ? { co: `r_{11} : ${s.sztywnosc}`, wartosc: wymagane(m.r[0]?.[0], 'współczynnik r') / EI, jednostka: '' } : undefined,
      tresc: <Reakcje {...w} para={para} />,
    },
    {
      id: 'rownania', tytul: 'Układ równań', wynik: niewiadome.length > 0 && niewiadome.length < 5 ? r.z.map((v, i) => `z_{${i + 1}} = \\frac{${tex4(v * EI)}}{${s.sztywnosc}}`).join(',\\; ') : undefined,
      pytanie: niewiadome.length > 0 ? { co: `${s.sztywnosc}z_1`, wartosc: wymagane(r.z[0], 'niewiadoma') * EI, jednostka: '' } : undefined,
      tresc: (
        <>
          <div className={css.uklad}>{niewiadome.map((_, i) => <Wzor key={i} tex={rownanieBlokady(m, r, i, 'litery', indeks, s)} />)}</div>
          <div className={css.uklad}>{niewiadome.map((_, i) => <Wzor key={i} tex={rownanieBlokady(m, r, i, 'liczby', indeks, s)} />)}</div>
          <table className={css.skladniki}>
            <thead><tr><th scope="col">Niewiadoma</th><th scope="col">Razy {s.sztywnosc}</th><th scope="col"><Pojecie tytul="Rachunek na kartce" tresc="Tyle wychodzi, gdy każdy współczynnik zaokrągli się do czterech cyfr. Taka różnica to nie błąd.">Z r do 4 cyfr</Pojecie></th><th scope="col">Naprawdę</th></tr></thead>
            <tbody>{niewiadome.map((z, i) => <tr key={i}><th scope="row"><Wzor tex={`z_{${i + 1}} = ${symbolNiewiadomej(z)}`} /></th><td><b>{W4(wymagane(r.z[i], 'niewiadoma') * EI)}</b></td><td>{W4(wymagane(naKartce.z[i], 'niewiadoma') * EI)}</td><td>{W4(1000 * wymagane(r.z[i], 'niewiadoma'))}{'\u202f'}{z.co === 'obrot' ? 'mrad' : 'mm'}</td></tr>)}</tbody>
          </table>
          {r.z.some((v) => v < 0) ? <p>Minus znaczy, że węzeł obraca się przeciwnie do zegara albo przesuwa w lewo lub w górę.</p> : null}
        </>
      ),
    },
    krokZnaczenia('przemieszczenia', znaczenieBlokad(w)),
    ...(przyczyny.every((p) => p === 'sily') ? [krokRamyNaLiterach({ m, uklad: podstawa.uklad, symbole: s, poprzeczna: o.poprzeczna, indeks })] : []),
    {
      id: 'momenty', tytul: 'Momenty na końcach prętów',
      pytanie: pierwszy ? { co: naKoncu('M', pierwszy, wymagane(czynneKonce(pierwszy)[0], 'czynny koniec')), wartosc: wymagane(sily.prety[pierwszy.nr], 'pręt').M[wymagane(czynneKonce(pierwszy)[0], 'czynny koniec')], jednostka: 'kNm' } : undefined,
      tresc: <Momenty {...w} r={r} sily={sily} />,
    },
    {
      id: 'sily', tytul: `Siły ${o.poprzeczna} i N, wykresy`,
      tresc: <SilyPoprzeczneIPodluzne {...w} sily={sily} po={po} />,
    },
    {
      id: 'statyczna', tytul: 'Kontrola statyczna', wynik: `\\text{błąd } ${tex4(doProcentu(bladStatyczny))}\\%`,
      tresc: (
        <>
          <p>Cała konstrukcja z reakcjami i każdy węzeł osobno, z przemieszczeń zapisanych czterema cyframi.</p>
          <div className={css.uklad}>
            <Wzor tex={`\\Sigma X = ${tex4(doDwoch(statyczna.X, statyczna.najwiekszaSila))}\\;\\text{kN} \\approx 0`} /><Wzor tex={`\\Sigma Y = ${tex4(doDwoch(statyczna.Y, statyczna.najwiekszaSila))}\\;\\text{kN} \\approx 0`} />
            <Wzor tex={`\\Sigma M_{${texNazwy(wymagane(m.uklad.wezly[0], 'węzeł').id)}} = ${tex4(doDwoch(statyczna.M, statyczna.najwiekszyMoment))}\\;\\text{kNm} \\approx 0`} />
            {statyczna.wezly.map((q) => <Wzor key={q.wezel} tex={`\\text{węzeł ${q.wezel.replaceAll(/[\\{}$&#^_%~]/g, ' ')}:}\\; \\Sigma M = ${tex4(doDwoch(q.M, q.najwiekszy))}\\;\\text{kNm} \\approx 0`} />)}
          </div>
          <p>{bladStatyczny <= PROG_KONTROLI ? 'Reszta jest mniejsza od 1% największego składnika, więc siły są w równowadze.' : 'Reszta przekracza 1% największego składnika. Weź więcej cyfr albo szukaj błędu.'}</p>
        </>
      ),
    },
    krokKontroli(podstawa, kontrole, wybranaKontrola, 'To przemieszczenie znamy, bo trzyma je podpora. Metoda przemieszczeń zakłada zgodność z góry, więc ta kontrola łapie błąd we wzorach i w momentach, a błąd w równaniach pokazuje kontrola statyczna.'),
    ...krokNaprezen(podstawa, po),
  ];
  // Bez niewiadomych nie ma blokad ani równań, a momenty są od razu gotowe.
  return <Kroki kroki={niewiadome.length > 0 ? kroki : kroki.filter((k) => !['wspolczynniki', 'rownania', 'znaczenie', 'literyRamy'].includes(k.id))} />;
});

const znaczenieBlokad = ({ m, przyczyny, indeks, s: { sztywnosc, wBlokadzie } }: Wspolne): RownanieZeZnaczeniem[] => znaczenieMetodyPrzemieszczen(m, przyczyny).map((q, i) => ({
  ...q, symbole: q.wyrazy.map(({ stan }) => (stan === null ? `${wBlokadzie}_{${i + 1}${indeks}}` : `r_{${i + 1}${stan + 1}}`)), niewiadome: m.niewiadome.map((_, k) => `z_{${k + 1}}`),
  prawa: '0', wartosci: q.wyrazy.map(({ stan, wartosc }) => (stan === null ? tex4(wartosc) : razySztywnosc(wartosc, m.EI, sztywnosc))),
}));

const doDwoch = (v: number, skala: number): number => doCyfr(bezResztek(v, skala), 2);

/** Pręt z dodatnimi momentami i kątami: jedno spojrzenie zamiast zdania o znakach. */
function UmowaZnakow() {
  const [x1, x2, y] = [70, 250, 46];
  const kat = 0.12;
  const [a, b] = [luk(x1, y, 24, 24, 150, 250, 9), luk(x2, y, 24, 24, -70, 30, 9)];
  return (
    <figure className={css.umowa}>
      <svg width={330} height={96} role="img" aria-label="Dodatnie momenty na obu końcach pręta, obroty węzłów i obrót pręta są zgodne z zegarem. Na początku pręta taki moment rozciąga dół, a na końcu górę.">
        <path className={css.mechanizm} d={lamana([[x1, y], [x2, y]])} />
        <path className={css.linijka} strokeDasharray="4 3" d={lamana([[x1, y], [x2, y + (x2 - x1) * kat]])} />
        {[a, b].map((l, i) => <g key={i} className={css.trzyma}><path d={l.linia} strokeWidth={2} /><path d={l.grot} /></g>)}
        <text x={x1 - 30} y={y - 14} textAnchor="end">M</text><text x={x2 + 30} y={y - 14}>M</text><text x={(x1 + x2) / 2 + 40} y={y + 27}>ψ</text>
        <text x={x1} y={y + 40} textAnchor="middle">rozciąga dół</text><text x={x2} y={y - 32} textAnchor="middle">rozciąga górę</text>
      </svg>
      <figcaption>Na końcach pręta plus znaczy zgodnie z zegarem. O stronie rozciąganej mówi dopiero wykres.</figcaption>
    </figure>
  );
}

// ---------------------------------------------------------------- łańcuch

const RUCH_LANCUCHA = 40;

function Lancuch({ m }: Wspolne) {
  const numery = m.niewiadome.flatMap((z, i) => (z.co === 'przesuw' ? [i] : []));
  const belka = jestBelka(m.uklad);
  return (
    <>
      <p>W każdym węźle stoi przegub, a węzeł przesuwa się o 1. Pręty zostają proste i obracają się o ψ.</p>
      <div className={css.stany} data-belka={belka || undefined}>
        {numery.map((i) => (
          <figure key={i}>
            <figcaption><Wzor tex={`\\bar z_{${i + 1}} = ${symbolNiewiadomej(wymagane(m.niewiadome[i], 'niewiadoma'))} = 1`} /></figcaption>
            <Plotno uklad={m.uklad} margines={belka ? { gora: 30, prawo: 50, dol: 60, lewo: 40 } : { gora: 40, prawo: 80, dol: 62, lewo: 60 }} najwyzej={belka ? 110 : 250} opis={`Łańcuch kinematyczny po przesunięciu węzła ${wymagane(m.niewiadome[i], 'niewiadoma').wezel} o 1`} poczatkowa={340}>
              {(rzut) => <RuchLancucha m={m} i={i} rzut={rzut} />}
            </Plotno>
          </figure>
        ))}
      </div>
      <table className={css.skladniki}>
        <thead><tr><th scope="col">Pręt</th>{numery.map((i) => <th key={i} scope="col"><Wzor tex={`\\psi \\text{ od } z_{${i + 1}}`} /></th>)}</tr></thead>
        <tbody>{m.prety.filter((p) => p.wLancuchu).map((p) => <tr key={p.id}><th scope="row">{p.id}</th>{numery.map((i) => <td key={i}><b>{W4(wymagane(m.jednostkowe[i]?.ruch.psi[p.nr], 'obrót cięciwy'))}</b></td>)}</tr>)}</tbody>
      </table>
    </>
  );
}

function RuchLancucha({ m, i, rzut }: { m: MetodaPrzemieszczen; i: number; rzut: Rzut }) {
  const { wezly, psi: katy } = wymagane(m.jednostkowe[i], 'stan jednostkowy').ruch;
  const naj = Math.max(...wezly.map((u) => Math.hypot(...u)), 1e-9);
  const k = RUCH_LANCUCHA / naj;
  const po = (p: Punkt, w: number): Punkt => [p[0] + k * wymagane(wezly[w], 'węzeł')[0], p[1] + k * wymagane(wezly[w], 'węzeł')[1]];
  const czynne = m.prety.filter((p) => p.wLancuchu);
  return (
    <>
      <Schemat uklad={m.uklad} rzut={rzut} cien /><Podpory uklad={m.uklad} rzut={rzut} /><Nazwy uklad={m.uklad} rzut={rzut} />
      <g pointerEvents="none">
        <path className={css.mechanizm} d={czynne.map((p) => { const q = pretNaEkranie(m.uklad, p.nr, rzut); return lamana([po(q.a, p.od), po(q.b, p.do)]); }).join('')} />
        {[...new Set(czynne.flatMap((p) => [p.od, p.do]))].map((w) => { const v = wymagane(m.uklad.wezly[w], 'węzeł'); const [x, y] = po(rzut.px(v.x, v.y), w); return <circle key={w} className={css.przegub} cx={x} cy={y} r={4} />; })}
        {czynne.filter((p) => katy[p.nr] !== 0).map((p) => {
          const q = pretNaEkranie(m.uklad, p.nr, rzut);
          const [a, b] = [po(q.a, p.od), po(q.b, p.do)];
          const s = Math.abs(p.poprzek[0]) > 0.7 ? 1 : -1;
          return <text key={p.id} className={css.kat} x={(a[0] + b[0]) / 2 + Math.abs(p.poprzek[0]) * 12} y={(a[1] + b[1]) / 2 + (s < 0 ? 18 : 4)} textAnchor={s > 0 ? 'start' : 'middle'}>ψ = {W4(wymagane(katy[p.nr], 'kąt'))}</text>;
        })}
      </g>
    </>
  );
}

// ---------------------------------------------------------------- stany

function Stany({ m, przyczyny, o, s: { sztywnosc }, wybrany }: Wspolne & { wybrany: string }) {
  const stany = [
    ...m.niewiadome.map((_, i) => ({ id: String(i + 1), tex: `z_{${i + 1}} = 1`, stan: wymagane(m.jednostkowe[i], 'stan jednostkowy'), rachunek: odPrzypadku(m.podstawowy, `z${i + 1}`), nazwa: wKolorze(wykresJednostkowy(o, 'M', i + 1), znakStanu(i)), kolor: znakStanu(i), prz: null })),
    ...przyczyny.map((p) => ({ id: p, tex: `\\text{stan } ${indeksPrzyczyny(o, p, 'przemieszczenia')}`, stan: m.od[p], rachunek: odPrzypadku(m.podstawowy, p), nazwa: wKolorze(wykresPrzyczyny(o, 'M', p, 'przemieszczenia'), 'P'), kolor: 'P' as const, prz: p })),
  ];
  const s = stany.find((q) => q.id === wybrany) ?? stany[0];
  if (!s) return null;
  return (
    <>
      <div className={css.pary} role="group" aria-label="Stan do rozpisania">
        {stany.map((q) => <button key={q.id} type="button" aria-pressed={q === s} onClick={() => ustaw({ wybranyStan: q.id })}><span className="tylko-czytnik">{q.prz ? `Stan od przyczyny: ${q.prz}` : `Stan z${q.id} = 1`}</span><span aria-hidden><Wzor tex={q.tex} /></span></button>)}
      </div>
      <Wykresy
        uklad={m.uklad} puste nad={(rzut) => <BlokadyNaRysunku m={m} rzut={rzut} />}
        stany={[{ klucz: s.id, nazwa: s.prz ? `${s.nazwa}\\;[\\text{kNm}]` : `${s.nazwa} : ${sztywnosc}`, opis: `Momenty w stanie ${s.prz ?? `z${s.id} = 1`}`, rachunek: s.rachunek, wielkosc: 'M', stan: s.kolor, ...(!s.prz && { przez: m.EI }) }]}
      />
      <div className={css.uklad}>{m.prety.filter((p) => p.wLancuchu).flatMap((p) => rozpisane(m, p, s.stan, s.prz, sztywnosc).map((tex, i) => <Wzor key={`${p.id}-${i}`} tex={tex} />))}</div>
      {s.prz === 'sily' && m.prety.some((p) => p.typ === 'wspornik') ? <p>Moment ze wspornika działa na węzeł jak obciążenie, więc wchodzi do reakcji w blokadzie.</p> : null}
    </>
  );
}

/** Wzór transformacyjny z podstawionymi liczbami albo moment z tablic. */
function rozpisane(m: MetodaPrzemieszczen, p: PretMetody, s: StanMetody, prz: Przyczyna | null, sztywnosc: string): string[] {
  const wynik = wymagane(s.momenty[p.nr], 'momenty pręta');
  const [a, b, kat] = [wymagane(s.fi[p.od], 'obrót węzła'), wymagane(s.fi[p.do], 'obrót węzła'), wymagane(s.ruch.psi[p.nr], 'obrót cięciwy')];
  const k = p.EI / m.EI;
  const EI = Math.abs(k - 1) < 1e-9 ? sztywnosc : `\\cdot ${tex4(k)}${sztywnosc}`;
  const ruszaSie = a !== 0 || b !== 0 || kat !== 0;
  return czynneKonce(p).map((koniec) => {
    const M0 = prz === 'sily' || prz === 'temperatura' ? wynik[koniec] - (ruszaSie ? transformowany(p, koniec, { a, b, kat }) : 0) : 0;
    const zTablic = M0 !== 0 ? tablice(m, p, koniec, prz) : null;
    if (!ruszaSie) return `${naKoncu('M', p, koniec)} = ${zTablic ? `${zTablic} = ` : ''}${tex4(wynik[koniec])}${prz === null ? '' : '\\;\\text{kNm}'}`;
    const [swoj, drugi] = koniec === 'od' ? [a, b] : [b, a];
    const nawias = p.typ === 'utwierdzony' ? `2 \\cdot ${naw(swoj)} + ${naw(drugi)} - 3 \\cdot ${naw(kat)}` : `${tex4(swoj)} - ${naw(kat)}`;
    const wzor = `\\frac{${p.typ === 'utwierdzony' ? 2 : 3}${EI}}{${tex4(p.L)}}\\,(${nawias})`;
    return `${naKoncu('M', p, koniec)} = ${wzor}${M0 !== 0 ? ` + ${naw(M0)}` : ''} = ${prz === 'temperatura' ? `${tex4(wynik[koniec])}\\;\\text{kNm}` : razySztywnosc(wynik[koniec], m.EI, sztywnosc)}`;
  });
}
const transformowany = (p: PretMetody, koniec: 'od' | 'do', { a, b, kat }: { a: number; b: number; kat: number }): number => {
  const [swoj, drugi] = koniec === 'od' ? [a, b] : [b, a];
  return p.typ === 'utwierdzony' ? ((2 * p.EI) / p.L) * (2 * swoj + drugi - 3 * kat) : ((3 * p.EI) / p.L) * (swoj - kat);
};

/** Wzór z tablic, gdy na pręcie leży jedno zwykłe obciążenie: ciągłe na całej długości albo siła, prostopadłe do pręta. */
function tablice(m: MetodaPrzemieszczen, p: PretMetody, koniec: 'od' | 'do', prz: Przyczyna | null): string | null {
  const na = m.uklad.obciazenia.filter((o) => 'prety' in o && o.prety.includes(p.id) && o.rodzaj !== 'temperatura');
  const [o] = na;
  if (prz !== 'sily' || na.length !== 1 || !o || !('prety' in o) || o.prety.length !== 1) return null;
  // Moment z węzła bez blokady dokłada do drugiego końca swoją połowę, a tego w tablicach nie ma.
  if (p.typ !== 'utwierdzony' && wymagane(m.wezlowe[koniec === 'od' ? p.do : p.od], 'siła w węźle')[2] !== 0) return null;
  const f = wymagane(m.wyjsciowe.sily[p.nr], 'siły pręta');
  const poprzeczna = iloczyn2([f.od[0] + f.do[0], f.od[1] + f.do[1]], p.poprzek);
  const calosc = Math.hypot(f.od[0] + f.do[0], f.od[1] + f.do[1]);
  if (Math.abs(Math.abs(poprzeczna) - calosc) > 1e-6 * calosc) return null;
  const znak = (Math.sign(-poprzeczna) * (koniec === 'od' ? -1 : 1)) < 0 ? '-' : '';
  if (o.rodzaj === 'liniowe' && o.q1 === o.q2 && o.x1 < 1e-6 && o.x2 > p.L - 1e-6) return `${znak}\\frac{q l^2}{${p.typ === 'utwierdzony' ? 12 : 8}} = ${znak}\\frac{${tex4(Math.abs(poprzeczna) / p.L)} \\cdot ${tex4(p.L)}^2}{${p.typ === 'utwierdzony' ? 12 : 8}}`;
  if (o.rodzaj !== 'sila') return null;
  const [a, b] = [o.x, p.L - o.x];
  const P = tex4(Math.abs(poprzeczna));
  if (Math.abs(a - b) < 1e-6) return p.typ === 'utwierdzony' ? `${znak}\\frac{P l}{8} = ${znak}\\frac{${P} \\cdot ${tex4(p.L)}}{8}` : `${znak}\\frac{3 P l}{16} = ${znak}\\frac{3 \\cdot ${P} \\cdot ${tex4(p.L)}}{16}`;
  const [blizej, dalej] = koniec === 'od' ? [a, b] : [b, a];
  return p.typ === 'utwierdzony' ? `${znak}\\frac{P a b^2}{l^2} = ${znak}\\frac{${P} \\cdot ${tex4(blizej)} \\cdot ${tex4(dalej)}^2}{${tex4(p.L)}^2}`
    : `${znak}\\frac{P a b\\,(l + b)}{2l^2} = ${znak}\\frac{${P} \\cdot ${tex4(blizej)} \\cdot ${tex4(dalej)}\\,(${tex4(p.L)} + ${tex4(dalej)})}{2 \\cdot ${tex4(p.L)}^2}`;
}

// ---------------------------------------------------------------- reakcje w blokadach

interface Para {
  readonly id: string;
  readonly i: number;
  readonly k: number | null;
  readonly tex: string;
  readonly wartosc: number;
  readonly wynik: string;
}

function Reakcje({ m, przyczyny, indeks, s: { sztywnosc, wBlokadzie }, para }: Wspolne & { para: string }) {
  const wolne = wolneRazem(m, przyczyny);
  const pary = m.niewiadome.flatMap((_, i): Para[] => [
    ...m.niewiadome.slice(i).map((_z, j) => ({ id: `${i + 1},${i + j + 1}`, i, k: i + j, tex: `r_{${i + 1}${i + j + 1}}`, wartosc: wymagane(m.r[i]?.[i + j], 'współczynnik r'), wynik: razySztywnosc(wymagane(m.r[i]?.[i + j], 'współczynnik r'), m.EI, sztywnosc) })),
    { id: `${i + 1},P`, i, k: null, tex: `${wBlokadzie}_{${i + 1}${indeks}}`, wartosc: wymagane(wolne[i], 'wyraz wolny'), wynik: tex4(wymagane(wolne[i], 'wyraz wolny')) },
  ]);
  const q = pary.find((p) => p.id === para) ?? pary[0];
  if (!q) return null;
  const niewiadoma = wymagane(m.niewiadome[q.i], 'niewiadoma');
  return (
    <>
      <div className={css.pary} role="group" aria-label="Reakcja do rozpisania">
        {pary.map((p) => (
          <button key={p.id} type="button" aria-pressed={p === q} onClick={() => ustaw({ para: p.id })}>
            <span className="tylko-czytnik">{p.k === null ? `${wBlokadzie}${p.i + 1} od obciążenia = ${W4(p.wartosc)}` : `r${p.i + 1}${p.k + 1} = ${W4(p.wartosc / m.EI)} ${sztywnosc}`}</span>
            <span aria-hidden><Wzor tex={`${p.tex} = ${p.wynik}`} /></span>
          </button>
        ))}
      </div>
      {niewiadoma.co === 'obrot' ? <ZWezla m={m} przyczyny={przyczyny} {...q} /> : <ZPracy m={m} przyczyny={przyczyny} {...q} />}
      {q.k !== null && q.k !== q.i ? <p>Z równania {q.k + 1} wychodzi to samo: <Wzor tex={`r_{${q.k + 1}${q.i + 1}} = r_{${q.i + 1}${q.k + 1}}`} />. Gdyby nie wyszło, któryś stan ma błąd.</p> : null}
    </>
  );
}

interface PropsReakcji { m: MetodaPrzemieszczen; przyczyny: readonly Przyczyna[]; i: number; k: number | null; tex: string; wartosc: number; wynik: string }

const stanPary = (m: MetodaPrzemieszczen, przyczyny: readonly Przyczyna[], k: number | null): { momenty: { od: number; do: number }[] } => (k !== null ? wymagane(m.jednostkowe[k], 'stan jednostkowy')
  : { momenty: m.prety.map((p) => przyczyny.reduce((s, q) => ({ od: s.od + wymagane(m.od[q].momenty[p.nr], 'momenty pręta').od, do: s.do + wymagane(m.od[q].momenty[p.nr], 'momenty pręta').do }), { od: 0, do: 0 })) });

/** Reakcja w blokadzie obrotu to suma momentów na końcach prętów, które schodzą się w węźle. */
function ZWezla({ m, przyczyny, i, k, tex, wynik }: PropsReakcji) {
  const w = wymagane(m.wprost.model.numerWezla.get(wymagane(m.niewiadome[i], 'niewiadoma').wezel), 'numer węzła');
  const { momenty } = stanPary(m, przyczyny, k);
  const przy = m.prety.flatMap((p) => czynneKonce(p).filter((q) => p[q] === w).map((q) => ({ p, q, M: wymagane(momenty[p.nr], 'momenty pręta')[q] })));
  const zewnetrzny = k === null && przyczyny.includes('sily') ? wymagane(m.wezlowe[w], 'siła w węźle')[2] : 0;
  const sprezyna = m.sprezyny.find((s) => s.wezel === w && !s.kierunek);
  const { sztywnosc } = useSymbole();
  const liczba = (v: number) => (k === null ? tex4(v) : razySztywnosc(v, m.EI, sztywnosc));
  const obrot = k === i && sprezyna ? sprezyna.k : k === null && sprezyna && przyczyny.includes('osiadanie') ? -sprezyna.k * sprezyna.oIle : 0;
  return (
    <>
      <p>Równowaga momentów w węźle {wymagane(m.niewiadome[i], 'niewiadoma').wezel}. Blokada oddaje tyle, ile zabierają pręty{zewnetrzny !== 0 ? ', bez momentu, który na węźle już leży' : ''}.</p>
      <Wzor tex={`${tex} ${przy.map(({ p, q }) => `- ${naKoncu('M', p, q)}`).join(' ')}${zewnetrzny !== 0 ? ` + M_{${texNazwy(wymagane(m.niewiadome[i], 'niewiadoma').wezel)}}` : ''}${obrot !== 0 ? ' - k_{\\varphi}\\varphi' : ''} = 0`} />
      <Wzor tex={`${tex} = ${zPlusem([...przy.map(({ M }) => liczba(M)), ...(zewnetrzny !== 0 ? [tex4(-zewnetrzny)] : []), ...(obrot !== 0 ? [liczba(obrot)] : [])]) || '0'} = ${wynik}`} />
    </>
  );
}

/** Reakcja w dodanej podporze wychodzi z pracy na ruchu łańcucha o 1. */
function ZPracy({ m, przyczyny, i, k, tex, wynik }: PropsReakcji) {
  const { momenty } = stanPary(m, przyczyny, k);
  const katy = wymagane(m.jednostkowe[i], 'stan jednostkowy').ruch.psi;
  const prety = m.prety.filter((p) => p.wLancuchu && Math.abs(wymagane(katy[p.nr], 'kąt')) > 1e-12 && p.typ !== 'przegubowy');
  const sumaKoncow = (p: PretMetody) => (p.typ === 'utwierdzony' ? `(${naKoncu('M', p, 'od')} + ${naKoncu('M', p, 'do')})` : naKoncu('M', p, wymagane(czynneKonce(p)[0], 'czynny koniec')));
  const praca = k === null && przyczyny.includes('sily') ? pracaObciazen(m, i) : [];
  const { sztywnosc } = useSymbole();
  const liczba = (v: number) => (k === null ? tex4(v) : razySztywnosc(v, m.EI, sztywnosc));
  const sprezyny = m.sprezyny.reduce((s, q) => {
    if (!q.kierunek) return s;
    const u = k === null ? (przyczyny.includes('osiadanie') ? -q.oIle : 0) : iloczyn2(wymagane(m.jednostkowe[k]?.ruch.wezly[q.wezel], 'węzeł'), q.kierunek);
    return s + q.k * u * iloczyn2(wymagane(m.jednostkowe[i]?.ruch.wezly[q.wezel], 'węzeł'), q.kierunek);
  }, 0);
  const razemPraca = praca.reduce((s, p) => s + p.praca, 0);
  return (
    <>
      <p>Łańcuch przesuwa się o 1, a w układzie wyznaczalnym siły wewnętrzne nie wykonują pracy, więc suma prac sił zewnętrznych jest zerem.</p>
      <Wzor tex={`${tex}\\cdot \\bar 1 ${prety.map((p) => `+ ${sumaKoncow(p)}\\,\\bar\\psi_{${konce(p, 'od')}}`).join(' ')}${praca.length > 0 ? ' + \\Sigma P\\bar u' : ''}${sprezyny !== 0 ? ' - k\\,u\\,\\bar u' : ''} = 0`} />
      {praca.length > 0 ? (
        <table className={css.skladniki}>
          <thead><tr><th scope="col">Obciążenie</th><th scope="col">Siła, kN</th><th scope="col">Przesunięcie</th><th scope="col">Praca</th></tr></thead>
          <tbody>
            {praca.map((p, j) => {
              const naj = Math.abs(p.sila[0]) >= Math.abs(p.sila[1]) ? 0 : 1;
              return <tr key={j}><th scope="row">{p.rozlozone ? `wypadkowa na ${p.gdzie}` : p.gdzie}</th><td>{W4(Math.hypot(...p.sila) || p.moment)}</td><td>{W4(Math.hypot(...p.sila) > 0 ? iloczyn2(p.sila, p.przesuniecie) / Math.hypot(...p.sila) : p.psi)} {Math.hypot(...p.sila) > 0 ? <small>{kierunekSlowem(p.sila, naj)}</small> : <small>obrót</small>}</td><td><b>{W4(p.praca)}</b></td></tr>;
            })}
          </tbody>
        </table>
      ) : null}
      <Wzor tex={`${tex} = -\\left[${zPlusem([
        ...prety.map((p) => `${p.typ === 'utwierdzony' ? `(${zPlusem([liczba(wymagane(momenty[p.nr], 'momenty pręta').od), liczba(wymagane(momenty[p.nr], 'momenty pręta').do)])})` : liczba(wymagane(momenty[p.nr], 'momenty pręta')[wymagane(czynneKonce(p)[0], 'czynny koniec')])} \\cdot ${naw(wymagane(katy[p.nr], 'kąt'))}`), ...(praca.length > 0 ? [tex4(razemPraca)] : []), ...(sprezyny !== 0 ? [liczba(-sprezyny)] : []),
      ]) || '0'}\\right] = ${wynik}`} />
    </>
  );
}
const kierunekSlowem = (sila: Plaski, naj: number): string => (Math.abs(wymagane(sila[1 - naj], 'siła')) > 1e-6 * Math.abs(wymagane(sila[naj], 'siła')) ? 'wzdłuż siły' : naj === 0 ? (sila[0] > 0 ? 'w prawo' : 'w lewo') : sila[1] > 0 ? 'w dół' : 'w górę');

// ---------------------------------------------------------------- momenty

function Momenty({ m, przyczyny, r, sily, indeks }: Wspolne & { r: RownaniaPrzemieszczen; sily: ReturnType<typeof silyKoncowe> }) {
  const wiersze = m.prety.flatMap((p) => (['od', 'do'] as const).map((k) => ({ p, k, M: wymagane(sily.prety[p.nr], 'pręt').M[k] })));
  const naj = najwiekszyModul(wiersze.map((q) => q.M));
  const zero = (v: number) => bezResztek(v, naj);
  return (
    <>
      <Wzor tex={`M_{ik} = ${zPlusem([...m.niewiadome.map((_, i) => `M_{ik}^{(${i + 1})} z_{${i + 1}}`), `M_{ik}^{(${indeks})}`])}`} />
      <div className={css.przewijana} tabIndex={0} role="region" aria-label="Momenty na końcach prętów">
        <table className={css.tabela}>
          <thead><tr><th scope="col">Koniec</th>{m.niewiadome.map((_, i) => <th key={i} scope="col"><Wzor tex={`M^{(${i + 1})} z_{${i + 1}}`} /></th>)}<th scope="col"><Wzor tex={`M^{(${indeks})}`} /></th><th scope="col">M, kNm</th><th scope="col">Rozciąga</th></tr></thead>
          <tbody>
            {wiersze.map(({ p, k, M }) => (
              <tr key={`${p.id}-${k}`}>
                <th scope="row"><Wzor tex={naKoncu('M', p, k)} /></th>
                {m.niewiadome.map((_, i) => <td key={i}>{W4(zero(wymagane(m.jednostkowe[i]?.momenty[p.nr], 'momenty pręta')[k] * wymagane(r.z[i], 'niewiadoma')))}</td>)}
                <td>{W4(zero(przyczyny.reduce((s, q) => s + wymagane(m.od[q].momenty[p.nr], 'momenty pręta')[k], 0)))}</td><td><b>{W4(zero(M))}</b></td><td>{zero(M) === 0 ? '–' : stronaRozciagana(p, k, M)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>Znak mówi, czy moment działa na koniec pręta zgodnie z zegarem. Ten sam moment węzła daje na dwóch prętach przeciwne znaki, choć na wykresie leży po jednej stronie.</p>
    </>
  );
}

// ---------------------------------------------------------------- T i N

function SilyPoprzeczneIPodluzne({ m, przyczyny, o, sily, po }: Wspolne & { sily: ReturnType<typeof silyKoncowe>; po: ReturnType<typeof stanPrzy> }) {
  const T = o.poprzeczna;
  const najT = najwiekszyModul(sily.prety.flatMap((q) => [q.T.od, q.T.do, q.N.od, q.N.do]));
  const zero = (v: number) => bezResztek(v, najT);
  const pret = m.prety.find((p) => p.typ === 'utwierdzony') ?? wymagane(m.prety[0], 'pręt');
  const w = m.niewiadome[0] ? wymagane(m.wprost.model.numerWezla.get(m.niewiadome[0].wezel), 'numer węzła') : null;
  return (
    <>
      <p>{T} wynika z równowagi pręta: momenty na końcach i to, co na nim leży.</p>
      <Wzor tex={`${naKoncu(T, pret, 'od')} = ${naKoncu(`${T}^{\\circ}`, pret, 'od')} - \\frac{${naKoncu('M', pret, 'od')} + ${naKoncu('M', pret, 'do')}}{l} = ${zPlusem([tex4(zero(wymagane(sily.prety[pret.nr], 'pręt').T.od + (wymagane(sily.prety[pret.nr], 'pręt').M.od + wymagane(sily.prety[pret.nr], 'pręt').M.do) / pret.L)), (tex4(zero(-(wymagane(sily.prety[pret.nr], 'pręt').M.od + wymagane(sily.prety[pret.nr], 'pręt').M.do) / pret.L)))])} = ${tex4(zero(wymagane(sily.prety[pret.nr], 'pręt').T.od))}\\;\\text{kN}`} />
      {w !== null ? <><p>N wynika z równowagi węzłów. Węzeł {wymagane(m.niewiadome[0], 'niewiadoma').wezel}:</p><div className={css.uklad}>{rownowagaWezla(m, sily, przyczyny, w, T).map((t) => <Wzor key={t} tex={t} />)}</div></> : null}
      <div className={css.przewijana} tabIndex={0} role="region" aria-label="Siły na końcach prętów">
        <table className={css.tabela}>
          <thead><tr><th scope="col">Pręt</th><th scope="col">{T} na początku</th><th scope="col">{T} na końcu</th><th scope="col">N na początku</th><th scope="col">N na końcu</th></tr></thead>
          <tbody>{m.prety.map((p) => { const q = wymagane(sily.prety[p.nr], 'pręt'); return <tr key={p.id}><th scope="row">{p.id}</th>{[q.T.od, q.T.do, q.N.od, q.N.do].map((v, i) => <td key={i}>{W4(zero(v))}</td>)}</tr>; })}</tbody>
        </table>
      </div>
      <Wykresy uklad={m.uklad} stany={(['M', 'V', 'N'] as const).map((q) => wykresKoncowy(q, o, po))} />
    </>
  );
}

/** Suma rzutów sił w węźle na oba kierunki. T są już znane, a N to niewiadome tych równań. */
function rownowagaWezla(m: MetodaPrzemieszczen, sily: ReturnType<typeof silyKoncowe>, przyczyny: readonly Przyczyna[], w: number, T: string): string[] {
  const F = przyczyny.includes('sily') ? silyWezla(m.wprost, 0, w) : [0, 0, 0] as const;
  return ([[0, 'X'], [1, 'Y']] as const).map(([os, nazwa]) => {
    const czlony: string[] = F[os] !== 0 ? [tex4(F[os])] : [];
    let suma = F[os];
    for (const p of m.prety) for (const k of ['od', 'do'] as const) {
      if (p[k] !== w) continue;
      const s = k === 'od' ? 1 : -1;
      const q = wymagane(sily.prety[p.nr], 'pręt');
      for (const [co, wartosc, kierunek] of [[T, q.T[k], p.poprzek[os]], ['N', q.N[k], p.wzdluz[os]]] as const) {
        const c = s * kierunek;
        if (Math.abs(c) < 1e-9) continue;
        suma += c * wartosc;
        const symbol = naKoncu(co, p, k);
        czlony.push(`${c < 0 ? '-' : ''}${Math.abs(Math.abs(c) - 1) < 1e-9 ? '' : `${tex4(Math.abs(c))}\\,`}${symbol}`);
      }
    }
    const R = -suma;
    const podpora = Math.abs(R) > 1e-6 ? [`${nazwa === 'X' ? 'H' : 'V'}_{${texNazwy(wymagane(m.uklad.wezly[w], 'węzeł').id)}}`] : [];
    return `\\Sigma ${nazwa}:\\; ${zPlusem([...czlony, ...podpora]) || '0'} = 0`;
  });
}
