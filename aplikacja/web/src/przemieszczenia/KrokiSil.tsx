/** Metoda sił w kolejności z zajęć: stopień, układ podstawowy, stany, współczynniki, równania, nałożenie i kontrola. */
import { memo, useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { Policzony, WiezUkladu } from '@strzemie/uklady';
import {
  czteryCyfry, doCyfr, doKontroli, indeksPrzyczyny, kluczWiezi, kontrola, nalozenie, odPrzyczyn, odPrzypadku, PROG_KONTROLI, rownania, stopienNiewyznaczalnosci, symbolWiezi, teSame, tex4, texNazwy,
  ukladyPodstawowe, wspolczynnik, wykresJednostkowy, wykresPrzyczyny, wyrazWolny, type MetodaSil, type Oznaczenia, type Przyczyna, type Rownania,
} from '@strzemie/metody';
import { Pojecie } from '../obliczenia/Pojecie.tsx';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { Segmenty, Wybor } from '../ui/index.tsx';
import { Kroki, type KrokMetody } from './Krok.tsx';
import { W4 } from './liczby.ts';
import { Mnozenie } from './Mnozenie.tsx';
import type { Podstawa } from './obliczenia.ts';
import { jestBelka, Plotno } from './Plotno.tsx';
import { Podpory, Przeguby, rzedne, Schemat, SilyWPretach, skalaWykresu, Wykres, type WielkoscWykresu } from './rysunek/index.ts';
import { maPozostale, PozostaleSkladniki } from './Skladniki.tsx';
import { ustaw, usePrzemieszczenia, wybierzPodstawowy } from './stan.ts';
import css from './przemieszczenia.module.css';

/** Węzeł, przy którym więź jest. Dla przegubu to węzeł na końcu pręta. */
export const wezelWiezi = (m: { uklad: MetodaSil['uklad'] }) => (w: WiezUkladu): string => {
  if (w.co === 'podpora') return w.wezel;
  if (w.co === 'lacznik') return w.lacznik;
  const p = m.uklad.prety.find((q) => q.id === w.pret)!;
  return w.koniec === 'od' ? p.od : p.do;
};

const razem = (o: Oznaczenia, przyczyny: readonly Przyczyna[]): string => (przyczyny.length === 1 ? indeksPrzyczyny(o, przyczyny[0]!) : indeksPrzyczyny(o, 'sily'));
const zPlusem = (czlony: readonly string[]): string => czlony.map((c, i) => (i > 0 && !c.startsWith('-') ? `+ ${c}` : c)).join(' ');

/** Równanie z literami albo z liczbami. */
export function rownanieTex(m: MetodaSil, r: Rownania, i: number, jak: 'litery' | 'liczby', indeks: string, prawa?: string): string {
  const X = m.zdjete.map((_, k) => `X_{${k + 1}}`);
  const lewa = jak === 'litery' ? [...X.map((x, k) => `\\delta_{${i + 1}${k + 1}}${x}`), `\\delta_{${i + 1}${indeks}}`]
    : [...X.map((x, k) => `${tex4(r.delta[i]![k]! * m.EI)}\\,${x}`), tex4(r.wolne[i]! * m.EI)];
  const zero = Math.abs(r.prawa[i]!) < 1e-12 ? '0' : jak === 'litery' ? `\\Delta_{${i + 1}}` : tex4(r.prawa[i]! * m.EI);
  return `${zPlusem(lewa)} = ${prawa ?? zero}`;
}

/** Kroki nie zależą od X w ręku, więc ciągnięcie go ich nie odświeża. */
export const KrokiSil = memo(function KrokiSil({ podstawa, wynik, metoda, gotowa }: { podstawa: Podstawa; wynik: Policzony; metoda: MetodaSil | null; gotowa: boolean }) {
  const { przyczyny, EI, litery, kratownica } = podstawa;
  const { o, para, wybranaKontrola } = usePrzemieszczenia(useShallow((s) => ({ o: s.oznaczenia, para: s.para, wybranaKontrola: s.kontrola })));
  const stopien = useMemo(() => stopienNiewyznaczalnosci(wynik, o.uczelnia), [wynik, o.uczelnia]);
  const symbolStopnia = !stopien ? 'n' : stopien.symbol === 'SSN' ? '\\text{SSN}' : stopien.symbol;
  const n = wynik.wyznaczalnosc.stopien;
  const m = gotowa ? metoda : null;
  const r = useMemo(() => (m ? rownania(m, przyczyny) : null), [m, przyczyny]);
  const naKartce = useMemo(() => (m ? rownania(m, przyczyny, 4) : null), [m, przyczyny]);
  const po = useMemo(() => (m && r ? nalozenie(m, przyczyny, r.X) : null), [m, r, przyczyny]);
  const czeka = m ? undefined : 'najpierw układ podstawowy';
  const indeks = razem(o, przyczyny);
  const M = kratownica ? 'N' : 'M';
  const jednostkaX = (w: WiezUkladu) => (w.ruch === 'wokolZ' || w.ruch === 'obrot' ? 'kNm' : 'kN');

  const kroki: KrokMetody[] = [
    {
      id: 'stopien', tytul: 'Stopień statycznej niewyznaczalności', wynik: `${symbolStopnia} = ${n}`, pytanie: { co: symbolStopnia, wartosc: n, jednostka: '' },
      tresc: stopien ? (
        <>
          <Wzor tex={`${symbolStopnia} = ${stopien.wzor} = ${stopien.podstawienie} = ${stopien.wynik}`} />
          <ul className={css.litery}>{stopien.litery.map((l) => <li key={l.litera}><Wzor tex={`${l.litera} = ${l.ile}`} /> <span>{l.znaczenie}</span></li>)}</ul>
        </>
      ) : <p>Niewiadomych sił jest o {n} więcej niż równań równowagi.</p>,
    },
    {
      id: 'podstawowy', tytul: 'Układ podstawowy', wynik: m ? m.zdjete.map((w, i) => `X_{${i + 1}} = ${symbolWiezi(w, wezelWiezi(m))}`).join(',\\; ') : undefined,
      tresc: <WyborPodstawowego wynik={wynik} metoda={m} />,
    },
    {
      id: 'stany', tytul: kratownica ? 'Siły w prętach od X = 1 i od obciążenia' : 'Wykresy od X = 1 i od obciążenia', czeka,
      tresc: m ? <Stany metoda={m} przyczyny={przyczyny} oznaczenia={o} wielkosc={M} /> : null,
    },
    {
      id: 'wspolczynniki', tytul: 'Współczynniki', czeka, wynik: undefined,
      pytanie: m ? { co: `\\delta_{11}\\cdot ${litery}`, wartosc: wspolczynnik(m, 0, 0) * EI, jednostka: '' } : undefined,
      tresc: m && r ? <Wspolczynniki metoda={m} r={r} para={para} podstawa={podstawa} indeks={indeks} oznaczenia={o} /> : null,
    },
    {
      id: 'rownania', tytul: 'Układ równań', czeka, wynik: r && m ? r.X.map((x, i) => `X_{${i + 1}} = ${tex4(x)}`).join(',\\; ') : undefined,
      pytanie: r && m ? { co: 'X_1', wartosc: r.X[0]!, jednostka: jednostkaX(m.zdjete[0]!) } : undefined,
      tresc: m && r && naKartce ? (
        <>
          <div className={css.uklad}>{m.zdjete.map((_, i) => <Wzor key={i} tex={rownanieTex(m, r, i, 'litery', indeks)} />)}</div>
          <div className={css.uklad}>{m.zdjete.map((_, i) => <Wzor key={i} tex={rownanieTex(m, r, i, 'liczby', indeks)} />)}</div>
          {litery === 'EI' ? <p>Oba boki pomnożone przez EI.</p> : null}
          <table className={css.skladniki}>
            <thead><tr><th scope="col">Niewiadoma</th><th scope="col">Dokładnie</th><th scope="col"><Pojecie tytul="Rachunek na kartce" tresc="Tyle wychodzi, gdy każdy współczynnik zaokrągli się do czterech cyfr. Taka różnica to nie błąd.">Z δ do 4 cyfr</Pojecie></th></tr></thead>
            <tbody>{m.zdjete.map((w, i) => <tr key={kluczWiezi(w)}><th scope="row"><Wzor tex={`X_{${i + 1}} = ${symbolWiezi(w, wezelWiezi(m))}`} /></th><td><b>{W4(r.X[i]!)}</b>{'\u202f'}{jednostkaX(w)}</td><td>{W4(naKartce.X[i]!)}</td></tr>)}</tbody>
          </table>
          {r.X.some((x) => x < 0) ? <p>Minus znaczy, że siła działa odwrotnie, niż przyjęto na rysunku.</p> : null}
        </>
      ) : null,
    },
    {
      id: 'nalozenie', tytul: kratownica ? 'Nałożenie: siły w prętach' : 'Nałożenie: wykresy końcowe', czeka,
      tresc: m && r && po ? <Nalozenie metoda={m} r={r} po={po} przyczyny={przyczyny} oznaczenia={o} kratownica={kratownica} /> : null,
    },
    kontrolaKinematyczna(podstawa, wynik, m, r, wybranaKontrola, czeka),
  ];
  return <Kroki kroki={kroki} />;
});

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
            const p = uklad.prety.find((q) => w.co === 'koniec' && q.id === w.pret)!;
            const [a, b] = [p.od, p.do].map((id) => uklad.wezly.find((q) => q.id === id)!) as [typeof uklad.wezly[number], typeof uklad.wezly[number]];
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

function Stany({ metoda: m, przyczyny, oznaczenia: o, wielkosc }: { metoda: MetodaSil; przyczyny: readonly Przyczyna[]; oznaczenia: Oznaczenia; wielkosc: 'M' | 'N' }) {
  const belka = jestBelka(m.uklad);
  const stany = useMemo(() => [
    ...m.zdjete.map((_, i) => ({ id: `X${i + 1}`, nazwa: wykresJednostkowy(o, wielkosc, i + 1), rachunek: odPrzypadku(m.podstawowy, `X${i + 1}`) })),
    ...przyczyny.map((p) => ({ id: p, nazwa: wykresPrzyczyny(o, wielkosc, p), rachunek: odPrzyczyn(m.podstawowy, [p]) })),
  ], [m, przyczyny, o, wielkosc]);
  const uklad = useMemo(() => bezWiezi(m.uklad, m.zdjete), [m]);
  return (
    <div className={css.stany} data-belka={belka || undefined} data-szeroko={wielkosc === 'N' || undefined}>
      {stany.map(({ id, nazwa, rachunek }) => {
        const skala = skalaWykresu(rachunek.wynik, rachunek.stan, wielkosc, 38);
        return (
          <figure key={id}>
            <figcaption><Wzor tex={nazwa} />{skala === 0 ? <span>same zera</span> : null}</figcaption>
            <Plotno uklad={uklad} margines={belka ? { gora: 60, prawo: 40, dol: 62, lewo: 40 } : { gora: 54, prawo: 92, dol: 46, lewo: 88 }} najwyzej={belka ? 130 : 250} opis={id.startsWith('X') ? `Wykres od ${id} = 1` : 'Wykres od obciążenia'} poczatkowa={340}>
              {(rzut) => (
                <>
                  {wielkosc === 'N' ? <SilyWPretach wynik={rachunek.wynik} stan={rachunek.stan} rzut={rzut} zapis={W4} /> : <Schemat uklad={uklad} rzut={rzut} cien />}
                  <Podpory uklad={uklad} rzut={rzut} /><Przeguby uklad={uklad} rzut={rzut} />
                  {wielkosc === 'N' ? null : <Wykres wynik={rachunek.wynik} stan={rachunek.stan} wielkosc={wielkosc} rzut={rzut} skala={skala} zapis={W4} />}
                </>
              )}
            </Plotno>
          </figure>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- współczynniki

function Wspolczynniki({ metoda: m, r, para, podstawa: { przyczyny, EI, litery, kratownica }, indeks, oznaczenia: o }: {
  metoda: MetodaSil; r: Rownania; para: string; podstawa: Podstawa; indeks: string; oznaczenia: Oznaczenia;
}) {
  const M = kratownica ? 'N' as const : 'M' as const;
  const pary = m.zdjete.flatMap((_, i) => [
    ...m.zdjete.slice(i).map((_w, j) => ({ id: `${i + 1},${i + j + 1}`, tex: `\\delta_{${i + 1}${i + j + 1}}`, i, k: i + j, wartosc: r.delta[i]![i + j]! })),
    { id: `${i + 1},P`, tex: `\\delta_{${i + 1}${indeks}}`, i, k: null, wartosc: wyrazWolny(m, i, przyczyny) },
  ]);
  const wybrana = pary.find((p) => p.id === para) ?? pary[0]!;
  const { i, k } = wybrana;
  const jednostkowy = useMemo(() => odPrzypadku(m.podstawowy, `X${i + 1}`), [m, i]);
  // Przyczyny liczą się osobno, a na rysunku i w tabeli stoi ta, która ma co mnożyć.
  const rzeczywisty = useMemo(() => (k === null ? odPrzyczyn(m.podstawowy, przyczyny) : odPrzypadku(m.podstawowy, `X${k + 1}`)), [m, k, przyczyny]);
  const praca = useMemo(() => (k === null ? zlozPrace(przyczyny.map((p) => m.wolne[p][i]!)) : m.delta[i]![k]!), [m, i, k, przyczyny]);
  const zdjetaSprezyna = k === i ? m.podatnosci[i]! : 0;
  const samaPrzyczyna = przyczyny.length === 1 ? przyczyny[0]! : 'sily';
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
        jednostki={kratownica ? { rzeczywisty: k === null ? 'kN' : '–', jednostkowy: '–' } : { rzeczywisty: k === null ? 'kNm' : jednostkaWykresu(m.zdjete[k]!), jednostkowy: jednostkaWykresu(m.zdjete[i]!) }}
      />
      {maPozostale(praca) ? <PozostaleSkladniki praca={praca} uklad={m.podstawowy.model.uklad} EI={EI} litery={litery} jednostka="10⁻³" /> : null}
      {zdjetaSprezyna > 0 ? <Wzor tex={`${wybrana.tex} = \\frac{${tex4(praca.razem * EI)}}{${litery}} + \\frac{1}{k} = \\frac{${tex4(praca.razem * EI)}}{${litery}} + \\frac{${tex4(zdjetaSprezyna * EI)}}{${litery}} = \\frac{${tex4(wybrana.wartosc * EI)}}{${litery}}`} /> : null}
    </>
  );
}

/** Od siły rzędna wykresu ma metry, a od momentu nie ma jednostki. */
const jednostkaWykresu = (w: WiezUkladu): string => (w.ruch === 'wokolZ' || w.ruch === 'obrot' ? '–' : 'm');

function zlozPrace(p: readonly MetodaSil['delta'][number][number][]): MetodaSil['delta'][number][number] {
  return {
    mnozenia: p.flatMap((q) => q.mnozenia), sprezyny: p.flatMap((q) => q.sprezyny), ogrzania: p.flatMap((q) => q.ogrzania), osiadania: p.flatMap((q) => q.osiadania), razem: p.reduce((s, q) => s + q.razem, 0),
  };
}

// ---------------------------------------------------------------- nałożenie

function Nalozenie({ metoda: m, r, po, przyczyny, oznaczenia: o, kratownica }: { metoda: MetodaSil; r: Rownania; po: ReturnType<typeof nalozenie>; przyczyny: readonly Przyczyna[]; oznaczenia: Oznaczenia; kratownica: boolean }) {
  const wielkosci: readonly WielkoscWykresu[] = kratownica ? ['N'] : ['M', 'V', 'N'];
  const { uklad } = m;
  const belka = jestBelka(uklad);
  const M = kratownica ? 'N' : 'M';
  const litera = (q: WielkoscWykresu) => (q === 'V' ? o.poprzeczna : q);
  const wzor = `${M} = ${przyczyny.map((p) => wykresPrzyczyny(o, M, p)).join(' + ')} + ${m.zdjete.map((_, i) => `${wykresJednostkowy(o, M, i + 1)}\\,X_{${i + 1}}`).join(' + ')}`;
  return (
    <>
      <Wzor tex={wzor} />
      <TabelaNalozenia metoda={m} r={r} po={po} przyczyny={przyczyny} oznaczenia={o} wielkosc={M} />
      <div className={css.stany} data-belka={belka || undefined} data-szeroko={kratownica || undefined}>
        {wielkosci.map((q) => {
          const skala = skalaWykresu(po.wynik, po.stan, q, 40);
          if (skala === 0) return null;
          return (
            <figure key={q}>
              <figcaption><Wzor tex={`${litera(q)}\\;[\\text{${q === 'M' ? 'kNm' : 'kN'}}]`} /></figcaption>
              <Plotno uklad={uklad} margines={belka ? { gora: 60, prawo: 40, dol: 62, lewo: 40 } : { gora: 54, prawo: 92, dol: 46, lewo: 88 }} najwyzej={belka ? 140 : 280} opis={`Wykres ${litera(q)} po nałożeniu`} poczatkowa={340}>
                {(rzut) => (
                  <>
                    {kratownica ? <SilyWPretach wynik={po.wynik} stan={po.stan} rzut={rzut} zapis={W4} /> : <Schemat uklad={uklad} rzut={rzut} cien />}
                    <Podpory uklad={uklad} rzut={rzut} /><Przeguby uklad={uklad} rzut={rzut} />
                    {kratownica ? null : <Wykres wynik={po.wynik} stan={po.stan} wielkosc={q} rzut={rzut} skala={skala} zapis={W4} />}
                  </>
                )}
              </Plotno>
            </figure>
          );
        })}
      </div>
    </>
  );
}

/** Wartości w punktach charakterystycznych: z układu podstawowego, razy X i razem. */
function TabelaNalozenia({ metoda: m, r, po, przyczyny, oznaczenia: o, wielkosc }: { metoda: MetodaSil; r: Rownania; po: ReturnType<typeof nalozenie>; przyczyny: readonly Przyczyna[]; oznaczenia: Oznaczenia; wielkosc: 'M' | 'N' }) {
  const stany = useMemo(() => ({ p: odPrzyczyn(m.podstawowy, przyczyny), x: m.zdjete.map((_, i) => odPrzypadku(m.podstawowy, `X${i + 1}`)) }), [m, przyczyny]);
  const wiersze = useMemo(() => m.uklad.prety.flatMap((p, nr) => {
    const w = (q: { wynik: Policzony; stan: ReturnType<typeof nalozenie>['stan'] }) => { const t = rzedne(q.wynik, q.stan, nr, wielkosc); return [t[0]!.wartosc, t.at(-1)!.wartosc] as const; };
    const [od, dokad] = [0, 1].map((k) => ({ p: w(stany.p)[k as 0 | 1], x: stany.x.map((q) => w(q)[k as 0 | 1]), razem: w(po)[k as 0 | 1] }));
    // Siła w pręcie kratownicy jest na całej długości ta sama.
    return wielkosc === 'N' ? [{ gdzie: p.id, ...od! }] : [{ gdzie: `${p.od}, pręt ${p.id}`, ...od! }, { gdzie: `${p.do}, pręt ${p.id}`, ...dokad! }];
  }), [m, stany, po, wielkosc]);
  const skala = Math.max(...wiersze.map((w) => Math.abs(w.razem)), ...wiersze.map((w) => Math.abs(w.p)), 1e-9);
  const zero = (v: number) => (Math.abs(v) < 1e-6 * skala ? 0 : v);
  return (
    <div className={css.przewijana} tabIndex={0} role="region" aria-label="Wartości w punktach">
      <table className={css.tabela}>
        <thead><tr><th scope="col">{wielkosc === 'N' ? 'Pręt' : 'Punkt'}</th><th scope="col"><Wzor tex={przyczyny.map((p) => wykresPrzyczyny(o, wielkosc, p)).join('+')} /></th>{m.zdjete.map((_, i) => <th key={i} scope="col"><Wzor tex={`${wykresJednostkowy(o, wielkosc, i + 1)}\\cdot ${tex4(r.X[i]!)}`} /></th>)}<th scope="col"><Wzor tex={wielkosc} /></th></tr></thead>
        <tbody>
          {wiersze.filter((w) => zero(w.p) !== 0 || zero(w.razem) !== 0 || w.x.some((v) => zero(v) !== 0)).map((w) => (
            <tr key={w.gdzie}><th scope="row">{w.gdzie}</th><td>{W4(zero(w.p))}</td>{w.x.map((v, i) => <td key={i}>{W4(zero(v * r.X[i]!))}</td>)}<td><b>{W4(zero(w.razem))}</b></td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------- kontrola

function kontrolaKinematyczna(podstawa: Podstawa, wynik: Policzony, m: MetodaSil | null, r: Rownania | null, wybrana: string | null, czeka: string | undefined): KrokMetody {
  const krok = { id: 'kontrola', tytul: 'Kontrola kinematyczna', czeka };
  if (!m || !r) return { ...krok, tresc: null };
  // Liczymy z X zapisanych czterema cyframi, bo takie student przepisuje do dalszego rachunku.
  const X = r.X.map((v) => doCyfr(v, 4));
  const mozliwe = doKontroli(m, wynik).flatMap((w) => {
    const k = kontrola(m, podstawa.przyczyny, X, w);
    return k && k.najwiekszy > 1e-12 ? [k] : [];
  });
  const k = mozliwe.find((q) => kluczWiezi(q.wiez) === wybrana) ?? mozliwe[0];
  if (!k) return { ...krok, tresc: <p>W tym układzie nie zostało przemieszczenie, które byłoby znane i niezerowe w rachunku.</p> };
  const { EI, litery, kratownica } = podstawa;
  const nazwaWezla = wezelWiezi(m);
  const symbol = (w: WiezUkladu) => (w.co === 'koniec' ? (w.ruch === 'wzdluz' ? `\\Delta_{${texNazwy(w.pret)}}` : `\\Delta\\varphi_{${texNazwy(nazwaWezla(w))}}`) : `${{ x: 'u', y: 'v', wokolZ: '\\varphi' }[w.ruch as 'x' | 'y' | 'wokolZ']}_{${texNazwy(nazwaWezla(w))}}`);
  const M = kratownica ? 'N' : 'M';
  const dobrze = k.blad <= PROG_KONTROLI;
  return {
    ...krok, wynik: `\\text{błąd } ${czteryCyfry(doCyfr(k.blad, 2)).replace(',', '{,}')}\\%`,
    tresc: (
      <>
        {mozliwe.length > 4 ? (
          <div className={css.waskie}><Wybor nazwa="Znane przemieszczenie" wartosc={kluczWiezi(k.wiez)} opcje={mozliwe.map((q) => ({ wartosc: kluczWiezi(q.wiez), etykieta: slowami(q.wiez, nazwaWezla) }))} onZmiana={(id) => ustaw({ kontrola: id })} /></div>
        ) : mozliwe.length > 1 ? (
          <div className={css.waskie}><Segmenty nazwa="Znane przemieszczenie" wartosc={kluczWiezi(k.wiez)} opcje={mozliwe.map((q) => ({ wartosc: kluczWiezi(q.wiez), etykieta: slowami(q.wiez, nazwaWezla) }))} onZmiana={(id) => ustaw({ kontrola: id })} /></div>
        ) : null}
        <p>To przemieszczenie jest znane, a w równaniach jeszcze go nie użyto. Siła 1 stoi na innym układzie podstawowym.</p>
        <Mnozenie
          key={kluczWiezi(k.wiez)} rzeczywisty={k.rzeczywisty} jednostkowy={k.jednostkowy} praca={k.praca} EI={EI} litery={litery}
          nazwy={{ rzeczywisty: `${M}^{(n)}`, jednostkowy: `\\bar{${M}}^{(0)}`, wynik: symbol(k.wiez) }} jednostki={kratownica ? { rzeczywisty: 'kN', jednostkowy: '–' } : { rzeczywisty: 'kNm', jednostkowy: jednostkaWykresu(k.wiez) }}
        />
        {maPozostale(k.praca) ? <PozostaleSkladniki praca={k.praca} uklad={k.jednostkowy.wynik.model.uklad} EI={EI} litery={litery} jednostka="10⁻³" /> : null}
        <Wzor tex={`${symbol(k.wiez)} = \\frac{${tex4(doCyfr(k.praca.razem * EI, 2))}}{${litery}} \\approx ${tex4(k.znane)}, \\qquad \\text{błąd} = \\frac{${tex4(doCyfr(Math.abs(k.reszta) * EI, 2))}}{${tex4(k.najwiekszy * EI)}} \\cdot 100\\% = ${tex4(doCyfr(k.blad, 2))}\\%`} />
        <p data-dobrze={dobrze || undefined}>{dobrze ? 'Do 1% największego składnika to zaokrąglenie, więc rozwiązanie jest dobre.' : 'Ponad 1% największego składnika to już nie zaokrąglenie. Gdzieś jest błąd.'}</p>
      </>
    ),
  };
}

const slowami = (w: WiezUkladu, wezel: (w: WiezUkladu) => string): string => (w.co === 'koniec' ? (w.ruch === 'wzdluz' ? `pręt ${w.pret}` : `kąt w ${wezel(w)}`) : `${{ x: 'poziomo', y: 'pionowo', wokolZ: 'obrót' }[w.ruch as 'x' | 'y' | 'wokolZ']} w ${wezel(w)}`);
