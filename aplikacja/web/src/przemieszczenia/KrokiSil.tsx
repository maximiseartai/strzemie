/** Metoda sił w kolejności z zajęć: stopień, układ podstawowy, stany, współczynniki, równania, nałożenie i kontrola. */
import { bezResztek, najwiekszyModul } from '@strzemie/uklady';
import { memo, useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { Policzony, WiezUkladu } from '@strzemie/uklady';
import {
  doCyfr, doKontroli, indeksPrzyczyny, kluczWiezi, kontrola, nalozenie, odPrzyczyn, odPrzypadku, rownania, stopienNiewyznaczalnosci, symbolStopnia, symbolWiezi, teSame, tex4,
  ukladyPodstawowe, wspolczynnik, znaczenieMetodySil, wykresJednostkowy, wykresPrzyczyny, wyrazWolny, type MetodaSil, type MetodaZapisu, type Oznaczenia, type Przyczyna, type Rownania,
} from '@strzemie/metody';
import { Pojecie } from '../obliczenia/Pojecie.tsx';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { Kroki, type KrokMetody } from './Krok.tsx';
import { jednostkaWykresu, krokKontroli, wezelWiezi } from './KrokKontroli.tsx';
import { krokZnaczenia, type RownanieZeZnaczeniem } from './KrokZnaczenia.tsx';
import { krokNaprezen, krokProfili } from './KrokiProfili.tsx';
import { wKolorze, znakStanu, type ZnakStanu } from './kolory-stanow.ts';
import { W4 } from './liczby.ts';
import { Mnozenie } from './Mnozenie.tsx';
import type { Podstawa } from './obliczenia.ts';
import { Plotno } from './Plotno.tsx';
import { Podpory, Przeguby, rzedne, Schemat, type WielkoscWykresu } from './rysunek/index.ts';
import { Reakcje, ReakcjeStanow } from './Reakcje.tsx';
import { maPozostale, PozostaleSkladniki } from './Skladniki.tsx';
import { ustaw, usePrzemieszczenia, wybierzPodstawowy } from './stan.ts';
import { krokNiezmiennosci } from './Tarcze.tsx';
import { wykresKoncowy, Wykresy } from './Wykresy.tsx';
import css from './przemieszczenia.module.css';
import { wPare, wymagane } from '@strzemie/silnik/krotki';

export const razem = (o: Oznaczenia, przyczyny: readonly Przyczyna[], metoda: MetodaZapisu = 'sily'): string => indeksPrzyczyny(o, przyczyny.length === 1 ? wymagane(przyczyny[0], 'przyczyna') : 'sily', metoda);
export const zPlusem = (czlony: readonly string[]): string => czlony.map((c, i) => (i > 0 && !c.startsWith('-') ? `+ ${c}` : c)).join(' ');

/** Równanie z literami albo z liczbami. */
export function rownanieTex(m: MetodaSil, r: Rownania, i: number, jak: 'litery' | 'liczby', indeks: string, prawa?: string): string {
  const X = m.zdjete.map((_, k) => `X_{${k + 1}}`);
  const lewa = jak === 'litery' ? [...X.map((x, k) => `\\delta_{${i + 1}${k + 1}}${x}`), `\\delta_{${i + 1}${indeks}}`]
    : [...X.map((x, k) => `${tex4(wymagane(r.delta[i]?.[k], 'współczynnik δ') * m.EI)}\\,${x}`), tex4(wymagane(r.wolne[i], 'wyraz wolny') * m.EI)];
  const zero = r.prawa[i] === 0 ? '0' : jak === 'litery' ? `\\Delta_{${i + 1}}` : tex4(wymagane(r.prawa[i], 'prawa strona równania') * m.EI);
  return `${zPlusem(lewa)} = ${prawa ?? zero}`;
}

/** Kroki nie zależą od X w ręku, więc ciągnięcie go ich nie odświeża. */
export const KrokiSil = memo(function KrokiSil({ podstawa, wynik, metoda, gotowa }: { podstawa: Podstawa; wynik: Policzony; metoda: MetodaSil | null; gotowa: boolean }) {
  const { przyczyny, EI, litery, kratownica } = podstawa;
  const { o, para, wybranaKontrola } = usePrzemieszczenia(useShallow((s) => ({ o: s.oznaczenia, para: s.para, wybranaKontrola: s.kontrola })));
  const m = gotowa ? metoda : null;
  const r = useMemo(() => (m ? rownania(m, przyczyny) : null), [m, przyczyny]);
  const naKartce = useMemo(() => (m ? rownania(m, przyczyny, 4) : null), [m, przyczyny]);
  const po = useMemo(() => (m && r ? nalozenie(m, przyczyny, r.X) : null), [m, r, przyczyny]);
  // Liczymy z X zapisanych czterema cyframi, bo takie student przepisuje do dalszego rachunku.
  const kontrole = useMemo(() => (m && r ? doKontroli(m, wynik).flatMap((w) => kontrola(m, przyczyny, r.X.map((v) => doCyfr(v, 4)), w) ?? []).filter((k) => k.najwiekszy > 1e-12) : []), [m, r, wynik, przyczyny]);
  const czeka = m ? undefined : 'najpierw układ podstawowy';
  const indeks = razem(o, przyczyny);
  const M = kratownica ? 'N' : 'M';
  const jednostkaX = (w: WiezUkladu) => (w.ruch === 'wokolZ' || w.ruch === 'obrot' ? 'kNm' : 'kN');

  const kroki: KrokMetody[] = [
    krokStopnia(wynik, o),
    ...krokNiezmiennosci(wynik, o),
    {
      id: 'podstawowy', tytul: 'Układ podstawowy', wynik: m ? m.zdjete.map((w, i) => `X_{${i + 1}} = ${symbolWiezi(w, wezelWiezi(m))}`).join(',\\; ') : undefined,
      tresc: <WyborPodstawowego wynik={wynik} metoda={m} />,
    },
    ...krokProfili(podstawa),
    {
      id: 'stany', tytul: `${kratownica ? 'Siły w prętach' : 'Wykresy'} ${najpierwObciazenie(o) ? 'od obciążenia i od X = 1' : 'od X = 1 i od obciążenia'}`, czeka,
      tresc: m ? <Stany metoda={m} przyczyny={przyczyny} oznaczenia={o} wielkosc={M} /> : null,
    },
    {
      id: 'wspolczynniki', tytul: 'Współczynniki', czeka, wynik: undefined,
      pytanie: m ? { co: `\\delta_{11}\\cdot ${litery}`, wartosc: wspolczynnik(m, 0, 0) * EI, jednostka: '' } : undefined,
      tresc: m && r ? <Wspolczynniki metoda={m} r={r} para={para} podstawa={podstawa} indeks={indeks} oznaczenia={o} /> : null,
    },
    {
      id: 'rownania', tytul: 'Układ równań', czeka, wynik: r && m ? r.X.map((x, i) => `X_{${i + 1}} = ${tex4(x)}`).join(',\\; ') : undefined,
      pytanie: r && m ? { co: 'X_1', wartosc: wymagane(r.X[0], 'siła nadliczbowa'), jednostka: jednostkaX(wymagane(m.zdjete[0], 'zdjęta więź')) } : undefined,
      tresc: m && r && naKartce ? (
        <>
          <div className={css.uklad}>{m.zdjete.map((_, i) => <Wzor key={i} tex={rownanieTex(m, r, i, 'litery', indeks)} />)}</div>
          <div className={css.uklad}>{m.zdjete.map((_, i) => <Wzor key={i} tex={rownanieTex(m, r, i, 'liczby', indeks)} />)}</div>
          {litery === 'EA' ? null : <p>Oba boki pomnożone przez {litery}.</p>}
          <table className={css.skladniki}>
            <thead><tr><th scope="col">Niewiadoma</th><th scope="col">Dokładnie</th><th scope="col"><Pojecie tytul="Rachunek na kartce" tresc="Tyle wychodzi, gdy każdy współczynnik zaokrągli się do czterech cyfr. Taka różnica to nie błąd.">Z δ do 4 cyfr</Pojecie></th></tr></thead>
            <tbody>{m.zdjete.map((w, i) => <tr key={kluczWiezi(w)}><th scope="row"><Wzor tex={`X_{${i + 1}} = ${symbolWiezi(w, wezelWiezi(m))}`} /></th><td><b>{W4(wymagane(r.X[i], 'siła nadliczbowa'))}</b>{'\u202f'}{jednostkaX(w)}</td><td>{W4(wymagane(naKartce.X[i], 'siła nadliczbowa'))}</td></tr>)}</tbody>
          </table>
          {r.X.some((x) => x < 0) ? <p>Minus znaczy, że siła działa odwrotnie, niż przyjęto na rysunku.</p> : null}
        </>
      ) : null,
    },
    krokZnaczenia('sily', m && r ? znaczenieSil(m, r, przyczyny, indeks, litery) : [], czeka),
    {
      id: 'nalozenie', tytul: kratownica ? 'Nałożenie: siły w prętach' : 'Nałożenie: wykresy końcowe', czeka,
      tresc: m && r && po ? <Nalozenie metoda={m} r={r} po={po} przyczyny={przyczyny} oznaczenia={o} kratownica={kratownica} /> : null,
    },
    { id: 'reakcjeUkladu', tytul: 'Reakcje całego układu', czeka, tresc: m ? <Reakcje rachunek={odPrzyczyn(wynik, przyczyny)} /> : null },
    m && r ? krokKontroli(podstawa, kontrole, wybranaKontrola, 'To przemieszczenie jest znane, a w równaniach jeszcze go nie użyto. Siła 1 stoi na innym układzie podstawowym.')
      : { id: 'kontrola', tytul: 'Kontrola kinematyczna', czeka, tresc: null },
    ...(po ? krokNaprezen(podstawa, po) : []),
  ];
  return <Kroki kroki={kroki} />;
});

const znaczenieSil = (m: MetodaSil, r: Rownania, przyczyny: readonly Przyczyna[], indeks: string, litery: string): RownanieZeZnaczeniem[] => znaczenieMetodySil(m, przyczyny).map((q, i) => ({
  ...q, symbole: q.wyrazy.map(({ stan }) => `\\delta_{${i + 1}${stan === null ? indeks : stan + 1}}`), niewiadome: m.zdjete.map((_, k) => `X_{${k + 1}}`),
  prawa: r.prawa[i] === 0 ? '0' : `\\Delta_{${i + 1}}`, wartosci: q.wyrazy.map(({ wartosc }) => (wartosc === 0 ? '0' : `\\frac{${tex4(wartosc * m.EI)}}{${litery}}`)),
}));

/** Pierwszy krok każdego zadania z układem: ile sił nie wynika z samej równowagi. */
export function krokStopnia(wynik: Policzony, o: Oznaczenia): KrokMetody {
  const n = wynik.wyznaczalnosc.stopien;
  const stopien = stopienNiewyznaczalnosci(wynik, o.uczelnia);
  const symbol = stopien ? symbolStopnia(stopien.symbol) : 'n';
  return {
    id: 'stopien', tytul: 'Stopień statycznej niewyznaczalności', wynik: `${symbol} = ${n}`, pytanie: { co: symbol, wartosc: n, jednostka: '' },
    tresc: stopien ? (
      <>
        <Wzor tex={`${symbol} = ${stopien.wzor} = ${stopien.podstawienie} = ${stopien.wynik}`} />
        <ul className={css.litery}>{stopien.litery.map((l) => <li key={l.litera}><Wzor tex={`${l.litera} = ${l.ile}`} /> <span>{l.znaczenie}</span></li>)}</ul>
      </>
    ) : <p>{n === 0 ? 'Wszystkie siły wynikają z samej równowagi.' : `Niewiadomych sił jest o ${n} więcej niż równań równowagi.`}</p>,
  };
}

// ---------------------------------------------------------------- układ podstawowy

const MALE = { gora: 16, prawo: 26, dol: 30, lewo: 26 };

/** Kilka sprawdzonych wyborów do kliknięcia. Własny robi się na dużym rysunku, zdejmując więzi. */
function WyborPodstawowego({ wynik, metoda }: { wynik: Policzony; metoda: MetodaSil | null }) {
  const wybory = useMemo(() => ukladyPodstawowe(wynik), [wynik]);
  const { uklad } = wynik.model;
  return (
    <div className={css.wybory} role="group" aria-label="Układy podstawowe">
      {wybory.map((z) => {
        const jest = metoda !== null && teSame(metoda.zdjete, z);
        const nazwa = z.map((w) => symbolWiezi(w, wezelWiezi({ uklad }))).map((s) => s.replace(/_\{(?:\\text\{)?([^{}]*)\}*/, ' $1')).join(' i ');
        return (
          <button key={z.map(kluczWiezi).join()} type="button" aria-pressed={jest} onClick={() => wybierzPodstawowy(z)}>
            <Miniatura uklad={uklad} zdjete={z} />
            <span className="tylko-czytnik">Bez więzi: {nazwa}</span>
            <span aria-hidden className={css.niewiadome}>{z.map((w, i) => <Wzor key={i} tex={`X_{${i + 1}} = ${symbolWiezi(w, wezelWiezi({ uklad }))}`} />)}</span>
          </button>
        );
      })}
    </div>
  );
}

function Miniatura({ uklad, zdjete }: { uklad: MetodaSil['uklad']; zdjete: readonly WiezUkladu[] }) {
  const bez = useMemo(() => bezWiezi(uklad, zdjete), [uklad, zdjete]);
  return (
    <Plotno uklad={uklad} margines={MALE} najwyzej={110} opis="" poczatkowa={200} svg={{ 'aria-hidden': true }}>
      {(rzut) => (
        <>
          <Schemat uklad={bez} rzut={rzut} /><Podpory uklad={bez} rzut={rzut} />
          <Przeguby uklad={bez} rzut={rzut} />
          {zdjete.filter((w) => w.co === 'koniec' && w.ruch === 'wzdluz').map((w) => {
            const p = wymagane(uklad.prety.find((q) => w.co === 'koniec' && q.id === w.pret), 'pręt');
            const [a, b] = wPare([p.od, p.do], (id) => wymagane(uklad.wezly.find((q) => q.id === id), 'węzeł'));
            const [x, y] = rzut.px((a.x + b.x) / 2, (a.y + b.y) / 2);
            return <circle key={p.id} className={css.przeciety} cx={x} cy={y} r={6} />;
          })}
        </>
      )}
    </Plotno>
  );
}

/** Ten sam dokument bez zdjętych więzi, do narysowania. */
function bezWiezi(uklad: MetodaSil['uklad'], zdjete: readonly WiezUkladu[]): MetodaSil['uklad'] {
  return zdjete.reduce((u, w) => (w.co === 'podpora'
    ? { ...u, wezly: u.wezly.map((q) => (q.id === w.wezel && q.podpora ? { ...q, podpora: { ...q.podpora, wiezy: { ...q.podpora.wiezy, [w.ruch]: 'wolny' as const } } } : q)) }
    : w.co === 'koniec' && w.ruch === 'obrot' ? { ...u, prety: u.prety.map((p) => (p.id === w.pret ? { ...p, [w.koniec === 'od' ? 'koniecOd' : 'koniecDo']: { obrot: 'wolny' as const } } : p)) } : u), uklad);
}

// ---------------------------------------------------------------- stany

const najpierwObciazenie = ({ uczelnia }: Oznaczenia): boolean => uczelnia === 'poznan' || uczelnia === 'poznanTarcze';

const kolejnoscStanow = <S,>(o: Oznaczenia, stany: readonly S[], ileJedynek: number): S[] => (najpierwObciazenie(o) ? [...stany.slice(ileJedynek), ...stany.slice(0, ileJedynek)] : [...stany]);

export const symbolZdjetej = (m: MetodaSil, i: number): string => symbolWiezi(wymagane(m.zdjete[i], `więź ${i + 1}`), wezelWiezi(m));

const kolor = (wielkosc: 'M' | 'N', nr: number | null): ZnakStanu | undefined => {
  if (wielkosc === 'N') return undefined;

  return nr === null ? 'P' : znakStanu(nr);
};

const jedynka = (o: Oznaczenia, wielkosc: 'M' | 'N', nr: number): string => wKolorze(wykresJednostkowy(o, wielkosc, nr + 1), kolor(wielkosc, nr));

const odObciazenia = (o: Oznaczenia, wielkosc: 'M' | 'N', p: Przyczyna): string => wKolorze(wykresPrzyczyny(o, wielkosc, p), kolor(wielkosc, null));

export function Stany({ metoda: m, przyczyny, oznaczenia: o, wielkosc }: { metoda: MetodaSil; przyczyny: readonly Przyczyna[]; oznaczenia: Oznaczenia; wielkosc: 'M' | 'N' }) {
  const stany = useMemo(() => kolejnoscStanow(o, [
    ...m.zdjete.map((_, i) => ({ klucz: `X${i + 1}`, nazwa: jedynka(o, wielkosc, i), opis: `Wykres od X${i + 1} = 1`, rachunek: odPrzypadku(m.podstawowy, `X${i + 1}`), wielkosc, stan: kolor(wielkosc, i) })),
    ...przyczyny.map((p) => ({ klucz: p, nazwa: odObciazenia(o, wielkosc, p), opis: 'Wykres od obciążenia', rachunek: odPrzyczyn(m.podstawowy, [p]), wielkosc, stan: kolor(wielkosc, null) })),
  ], m.zdjete.length), [m, przyczyny, o, wielkosc]);
  const uklad = useMemo(() => bezWiezi(m.uklad, m.zdjete), [m]);
  return (
    <>
      <Wykresy uklad={uklad} stany={stany} puste />
      <ReakcjeStanow stany={stany.map((s) => ({ ...s, slownie: s.opis.replace('Wykres', 'Reakcje'), odJedynki: s.klucz.startsWith('X') }))} />
    </>
  );
}

// ---------------------------------------------------------------- współczynniki

function Wspolczynniki({ metoda: m, r, para, podstawa: { przyczyny, EI, litery, kratownica }, indeks, oznaczenia: o }: {
  metoda: MetodaSil; r: Rownania; para: string; podstawa: Podstawa; indeks: string; oznaczenia: Oznaczenia;
}) {
  const M = kratownica ? 'N' as const : 'M' as const;
  const pary = m.zdjete.flatMap((_, i) => [
    ...m.zdjete.slice(i).map((_w, j) => ({ id: `${i + 1},${i + j + 1}`, tex: `\\delta_{${i + 1}${i + j + 1}}`, i, k: i + j, wartosc: wymagane(r.delta[i]?.[i + j], 'współczynnik δ') })),
    { id: `${i + 1},P`, tex: `\\delta_{${i + 1}${indeks}}`, i, k: null, wartosc: wyrazWolny(m, i, przyczyny) },
  ]);
  const wybrana = pary.find((p) => p.id === para) ?? wymagane(pary[0], 'para');
  const { i, k } = wybrana;
  const jednostkowy = useMemo(() => odPrzypadku(m.podstawowy, `X${i + 1}`), [m, i]);
  // Przyczyny liczą się osobno, a na rysunku i w tabeli stoi ta, która ma co mnożyć.
  const rzeczywisty = useMemo(() => (k === null ? odPrzyczyn(m.podstawowy, przyczyny) : odPrzypadku(m.podstawowy, `X${k + 1}`)), [m, k, przyczyny]);
  const praca = useMemo(() => (k === null ? zlozPrace(przyczyny.map((p) => wymagane(m.wolne[p][i], 'wyraz wolny'))) : wymagane(m.delta[i]?.[k], 'współczynnik δ')), [m, i, k, przyczyny]);
  const zdjetaSprezyna = k === i ? wymagane(m.podatnosci[i], 'podatność') : 0;
  const samaPrzyczyna = przyczyny.length === 1 ? wymagane(przyczyny[0], 'przyczyna') : 'sily';
  return (
    <>
      <div className={css.pary} role="group" aria-label="Współczynnik do rozpisania">
        {pary.map((p) => (
          <button key={p.id} type="button" aria-pressed={p === wybrana} onClick={() => ustaw({ para: p.id })}>
            <span className="tylko-czytnik">{`δ${p.i + 1}${p.k === null ? indeks.replace('\\Delta', 'Δ') : p.k + 1} = ${W4(p.wartosc * EI)} przez ${litery}`}</span>
            <span aria-hidden><Wzor tex={`${p.tex} = \\frac{${tex4(p.wartosc * EI)}}{${litery}}`} /></span>
          </button>
        ))}
      </div>
      <Mnozenie
        key={wybrana.id} rzeczywisty={rzeczywisty} jednostkowy={jednostkowy} praca={praca} EI={EI} litery={litery}
        nazwy={{ rzeczywisty: k === null ? wykresPrzyczyny(o, M, samaPrzyczyna) : wykresJednostkowy(o, M, k + 1), jednostkowy: wykresJednostkowy(o, M, i + 1), wynik: wybrana.tex }}
        stany={kratownica ? undefined : { rzeczywisty: k === null ? 'P' : znakStanu(k), jednostkowy: znakStanu(i) }}
        jednostki={kratownica ? { rzeczywisty: k === null ? 'kN' : '–', jednostkowy: '–' } : { rzeczywisty: k === null ? 'kNm' : jednostkaWykresu(wymagane(m.zdjete[k], 'zdjęta więź')), jednostkowy: jednostkaWykresu(wymagane(m.zdjete[i], 'zdjęta więź')) }}
      />
      {maPozostale(praca) ? <PozostaleSkladniki praca={praca} uklad={m.podstawowy.model.uklad} EI={EI} litery={litery} jednostka="10⁻³" /> : null}
      {zdjetaSprezyna > 0 ? <Wzor tex={`${wybrana.tex} = \\frac{${tex4(praca.razem * EI)}}{${litery}} + \\frac{1}{k} = \\frac{${tex4(praca.razem * EI)}}{${litery}} + \\frac{${tex4(zdjetaSprezyna * EI)}}{${litery}} = \\frac{${tex4(wybrana.wartosc * EI)}}{${litery}}`} /> : null}
    </>
  );
}

function zlozPrace(p: readonly MetodaSil['delta'][number][number][]): MetodaSil['delta'][number][number] {
  return {
    mnozenia: p.flatMap((q) => q.mnozenia), sprezyny: p.flatMap((q) => q.sprezyny), ogrzania: p.flatMap((q) => q.ogrzania), osiadania: p.flatMap((q) => q.osiadania), razem: p.reduce((s, q) => s + q.razem, 0),
  };
}

// ---------------------------------------------------------------- nałożenie

export function Nalozenie({ metoda: m, r, po, przyczyny, oznaczenia: o, kratownica }: { metoda: MetodaSil; r: Rownania; po: ReturnType<typeof nalozenie>; przyczyny: readonly Przyczyna[]; oznaczenia: Oznaczenia; kratownica: boolean }) {
  const wielkosci: readonly WielkoscWykresu[] = kratownica ? ['N'] : ['M', 'V', 'N'];
  const M = kratownica ? 'N' : 'M';
  const wzor = `${M} = ${przyczyny.map((p) => odObciazenia(o, M, p)).join(' + ')} + ${m.zdjete.map((_, i) => `${jedynka(o, M, i)}\\,X_{${i + 1}}`).join(' + ')}`;
  return (
    <>
      <Wzor tex={wzor} />
      <TabelaNalozenia metoda={m} r={r} po={po} przyczyny={przyczyny} oznaczenia={o} wielkosc={M} />
      <Wykresy uklad={m.uklad} stany={wielkosci.map((q) => wykresKoncowy(q, o, po))} />
    </>
  );
}

/** Wartości w punktach charakterystycznych: z układu podstawowego, razy X i razem. */
function TabelaNalozenia({ metoda: m, r, po, przyczyny, oznaczenia: o, wielkosc }: { metoda: MetodaSil; r: Rownania; po: ReturnType<typeof nalozenie>; przyczyny: readonly Przyczyna[]; oznaczenia: Oznaczenia; wielkosc: 'M' | 'N' }) {
  const stany = useMemo(() => ({ p: odPrzyczyn(m.podstawowy, przyczyny), x: m.zdjete.map((_, i) => odPrzypadku(m.podstawowy, `X${i + 1}`)) }), [m, przyczyny]);
  const wiersze = useMemo(() => m.uklad.prety.flatMap((p, nr) => {
    const w = (q: { wynik: Policzony; stan: ReturnType<typeof nalozenie>['stan'] }) => { const t = rzedne(q.wynik, q.stan, nr, wielkosc); return [wymagane(t[0], 'wartość').wartosc, wymagane(t.at(-1), 'wartość').wartosc] as const; };
    const [od, dokad] = wPare([0, 1] as const, (k) => ({ p: w(stany.p)[k], x: stany.x.map((q) => w(q)[k]), razem: w(po)[k] }));
    // Siła w pręcie kratownicy jest na całej długości ta sama.
    return wielkosc === 'N' ? [{ gdzie: p.id, ...od }] : [{ gdzie: `${p.od}, pręt ${p.id}`, ...od }, { gdzie: `${p.do}, pręt ${p.id}`, ...dokad }];
  }), [m, stany, po, wielkosc]);
  const skala = najwiekszyModul(wiersze.flatMap((w) => [w.razem, w.p, ...r.X.map((X, i) => X * wymagane(w.x[i], 'rzędna od X'))]));
  const zero = (v: number) => bezResztek(v, skala);
  return (
    <div className={css.przewijana} tabIndex={0} role="region" aria-label="Wartości w punktach">
      <table className={css.tabela}>
        <thead><tr><th scope="col">{wielkosc === 'N' ? 'Pręt' : 'Punkt'}</th><th scope="col"><Wzor tex={przyczyny.map((p) => odObciazenia(o, wielkosc, p)).join('+')} /></th>{m.zdjete.map((_, i) => <th key={i} scope="col"><Wzor tex={`${jedynka(o, wielkosc, i)}\\cdot ${tex4(wymagane(r.X[i], 'siła nadliczbowa'))}`} /></th>)}<th scope="col"><Wzor tex={wielkosc} /></th></tr></thead>
        <tbody>
          {wiersze.filter((w) => zero(w.p) !== 0 || zero(w.razem) !== 0 || w.x.some((v) => zero(v) !== 0)).map((w) => (
            <tr key={w.gdzie}><th scope="row">{w.gdzie}</th><td>{W4(zero(w.p))}</td>{w.x.map((v, i) => <td key={i}>{W4(zero(v * wymagane(r.X[i], 'siła nadliczbowa')))}</td>)}<td><b>{W4(zero(w.razem))}</b></td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
