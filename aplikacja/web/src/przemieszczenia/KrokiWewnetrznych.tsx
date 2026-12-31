/** Droga z kartki: stopień, reakcje z równowagi, wzory w przedziałach każdego pręta, wykresy i równowaga wyciętych węzłów. W kratownicy zamiast wzorów metoda węzłów. */
import { useMemo, useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { krokiUkladu, type Rachunek, type Rozdzial } from '@strzemie/uklady';
import { reakcjePodpor, rownaniaReakcji, silyWPrzekroju, SILY_PRETA, sprawdzenieReakcji, tex4, wzorSily, type Oznaczenia, type Reakcja, type SilaPreta, type WzoryPreta } from '@strzemie/metody';
import { PrzedzialSil, type KolumnaSil } from '../obliczenia/PrzedzialSil.tsx';
import { Kroki as KrokiRownan } from '../obliczenia/Slad.tsx';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { Przycisk } from '../ui/index.tsx';
import { Kroki, type KrokMetody } from './Krok.tsx';
import { krokStopnia } from './KrokiSil.tsx';
import { krokNaprezen, krokProfili } from './KrokiProfili.tsx';
import { dana, W4 } from './liczby.ts';
import type { Podstawa } from './obliczenia.ts';
import { odPoczatku, type Ciecie } from './SilyWewnetrzne.tsx';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import { wykresKoncowy, Wykresy } from './Wykresy.tsx';
import css from './przemieszczenia.module.css';

export function KrokiWewnetrznych({ podstawa, rachunek: r, prety, ciecie }: { podstawa: Podstawa; rachunek: Rachunek; prety: readonly WzoryPreta[]; ciecie: Ciecie }) {
  const { kratownica, uklad } = podstawa;
  const o = usePrzemieszczenia((s) => s.oznaczenia);
  const reakcje = useMemo(() => reakcjePodpor(r), [r]);
  const rozdzialy = useMemo(() => krokiUkladu(r.wynik, r.mnozniki), [r]);
  const rozdzial = (id: Rozdzial['id']) => rozdzialy.find((q) => q.id === id);
  const naj = reakcje.reduce<Reakcja | null>((a, b) => (!a || Math.abs(b.wartosc) > Math.abs(a.wartosc) ? b : a), null);
  const metodaWezlow = rozdzial('metodaWezlow');
  const wykresy = (kratownica ? ['N'] as const : ['M', 'V', 'N'] as const).map((q) => wykresKoncowy(q, o, r));

  const kroki: KrokMetody[] = [
    krokStopnia(r.wynik, o),
    { id: 'reakcje', tytul: 'Reakcje', pytanie: naj ? { co: naj.symbol, wartosc: naj.wartosc, jednostka: naj.jednostka } : undefined, tresc: <Reakcje rachunek={r} reakcje={reakcje} /> },
    ...(metodaWezlow ? [{ id: 'metodaWezlow', tytul: metodaWezlow.tytul, tresc: metodaWezlow.uwaga ? <p>{metodaWezlow.uwaga}</p> : <Wycinki rozdzial={metodaWezlow} /> }] : [{ id: 'przedzialy', tytul: 'Siły w przedziałach', tresc: <Przedzialy prety={prety} ciecie={ciecie} oznaczenia={o} /> }]),
    { id: 'wykresy', tytul: kratownica ? 'Siły w prętach' : `Wykresy M, ${o.poprzeczna} i N`, tresc: <Wykresy uklad={uklad} stany={wykresy} /> },
    ...(kratownica ? [] : [{ id: 'wezly', tytul: 'Sprawdzenie: równowaga węzłów', tresc: <Wycinki rozdzial={rozdzial('wezly')!} /> }]),
    ...krokProfili(podstawa), ...krokNaprezen(podstawa, r),
  ];
  return <Kroki kroki={kroki} />;
}

// ---------------------------------------------------------------- reakcje

const wynikReakcji = (q: Reakcja): string => `${q.symbol} = ${tex4(Math.abs(q.wartosc) < 1e-6 ? 0 : q.wartosc)}\\;\\text{${q.jednostka}}`;

function Reakcje({ rachunek: r, reakcje }: { rachunek: Rachunek; reakcje: readonly Reakcja[] }) {
  const rownania = useMemo(() => rownaniaReakcji(r), [r]);
  const sprawdzenie = useMemo(() => sprawdzenieReakcji(r), [r]);
  return (
    <>
      {rownania ? (
        <ol className={css.rownaniaReakcji}>
          {rownania.map((q) => (
            <li key={`${q.suma}-${q.czesc?.join() ?? ''}`}>
              <Wzor tex={`${q.suma} = 0`} />
              <div>
                {q.czesc ? <p>Tylko część z podporą {q.czesc.join(' i ')}. W przegubie moment jest zerem.</p> : null}
                <Wzor tex={`${q.rozpisane} = 0`} />
              </div>
              <div>{q.daje.map((d) => <Wzor key={d.symbol} tex={wynikReakcji(d)} />)}</div>
            </li>
          ))}
        </ol>
      ) : (
        <>
          <p>{r.wynik.wyznaczalnosc.stopien > 0 ? 'Sama równowaga nie wystarcza. Te reakcje wychodzą z metody sił albo przemieszczeń, a równowaga je sprawdza.' : 'Reakcje z równowagi wszystkich części układu.'}</p>
          <div className={css.wynikiReakcji}>{reakcje.map((q) => <Wzor key={q.symbol} tex={wynikReakcji(q)} />)}</div>
        </>
      )}
      <div className={css.uklad}>{sprawdzenie.map((q) => <Wzor key={q.suma} tex={`${q.suma} = ${q.rozpisane} = ${tex4(q.wynik)}`} />)}</div>
      {reakcje.some((q) => q.wartosc < -1e-6) ? <p>H dodatnia działa w prawo, V w górę, a moment zgodnie z zegarem. Minus znaczy, że jest odwrotnie.</p> : null}
    </>
  );
}

// ---------------------------------------------------------------- przedziały

const OPIS: Record<SilaPreta, Omit<KolumnaSil, 'litera'>> = {
  N: { jednostka: 'kN', tytul: 'Siła podłużna', opis: 'Dodatnia rozciąga pręt, ujemna go ściska.' },
  T: { jednostka: 'kN', tytul: 'Siła poprzeczna', opis: 'Dodatnia, gdy obraca kawałek pręta zgodnie z zegarem.' },
  M: { jednostka: 'kNm', tytul: 'Moment zginający', opis: 'Dodatni, gdy rozciąga spód pręta. W pręcie pionowym spód jest z prawej. Największy albo najmniejszy jest tam, gdzie siła poprzeczna przechodzi przez zero.' },
};

function Przedzialy({ prety, ciecie, oznaczenia }: { prety: readonly WzoryPreta[]; ciecie: Ciecie; oznaczenia: Oznaczenia }) {
  const litera = (q: SilaPreta) => (q === 'T' ? oznaczenia.poprzeczna : q);
  const teraz = silyWPrzekroju(ciecie.wzory, ciecie.x).przedzial;
  return (
    <div className={css.pretyZWzorami}>
      {prety.map((q) => {
        const wybrany = q.pret === ciecie.wzory.pret;
        const kolumny: KolumnaSil[] = [{ litera: 'x', jednostka: 'm', tytul: 'Położenie x', opis: `Odległość od ${q.poczatek}, mierzona wzdłuż pręta.` }, ...SILY_PRETA.map((k) => ({ litera: litera(k), ...OPIS[k] }))];
        return (
          <section key={q.pret} aria-label={`Pręt ${q.pret}`}>
            <header><h4>Pręt {q.pret}, <i>x</i> od {q.poczatek}</h4>{wybrany ? <Przycisk znak={ArrowLeftRight} onClick={() => odwroc(ciecie)}>Licz od {q.koniec}</Przycisk> : null}</header>
            <ol>
              {q.przedzialy.map((p, i) => {
                const czynny = wybrany && i === teraz;
                return (
                  <PrzedzialSil
                    key={p.od} kolumny={kolumny} wzory={SILY_PRETA.map((k) => `${litera(k)}(x) = ${wzorSily(p, k)}`)}
                    zakres={<button type="button" aria-pressed={czynny} onClick={() => ustaw({ przekroj: { pret: q.pret, x: odPoczatku(q, (p.od + p.do) / 2) } })}>{dana(p.od)} ≤ x ≤ {dana(Math.round(p.do * 1000) / 1000, 'm')}</button>}
                    wiersze={p.punkty.map((w) => ({ x: w.x, tekst: dana(Math.round(w.x * 1000) / 1000), wartosci: SILY_PRETA.map((k) => W4(Math.abs(w[k]) < 1e-6 ? 0 : w[k])), ekstremum: w.ekstremum }))}
                  />
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

const odwroc = ({ wzory: { pret }, x }: Ciecie): void => ustaw((s) => ({ przekroj: { pret, x }, odwrocone: s.odwrocone.includes(pret) ? s.odwrocone.filter((q) => q !== pret) : [...s.odwrocone, pret] }));

// ---------------------------------------------------------------- węzły

/** Jeden wycięty węzeł naraz: wszystkie razem byłyby dłuższe niż reszta zadania. */
function Wycinki({ rozdzial }: { rozdzial: Rozdzial }) {
  const [nr, wybierz] = useState(0);
  const czesc = rozdzial.czesci[nr] ?? rozdzial.czesci[0];
  if (!czesc) return null;
  return (
    <>
      <div className={css.pary} role="group" aria-label="Wycięty węzeł">
        {rozdzial.czesci.map((c, i) => <button key={c.nazwa} type="button" aria-pressed={c === czesc} onClick={() => wybierz(i)}>{c.nazwa}</button>)}
      </div>
      <KrokiRownan kroki={czesc.kroki} odsloniete={czesc.kroki.length} />
    </>
  );
}

