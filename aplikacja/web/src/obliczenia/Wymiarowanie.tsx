/** Wymiarowanie na zginanie w każdym przęśle i nad każdą podporą, w jednej tabeli. Wiersz pokazuje swoje miejsce na belce, a pod tabelą swój rachunek. */
import { useMemo, useState, type ReactNode } from 'react';
import { bezWymiarowania, miejscaWymiarowania, pretyGorneWPrzesle, wymiarujPlyte, wymiarujZginanie, type Krok, type MiejsceWymiarowania, type RozstawPretow, type Sklad, type WierszPlyty, type Wymiarowanie } from '@strzemie/silnik';
import { liczba, zapis, zJednostka } from '../format.ts';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { stronaPodpory, znakPodpory } from '../schemat/symbole.ts';
import { jestSilaPodluzna, miejscaZbrojeniaRygla, OPIS_SILY_PODLUZNEJ, pominieteZSilami, type MiejsceZSilami } from '@strzemie/edycja/wymiarowanie-rygla';
import { jestPlyta } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useUklad } from '../stan/uklad.ts';
import { useWidok, wskazX } from '../stan/widok.ts';
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { ZnakPretow } from '../ui/znaki.tsx';
import { Odnosnik } from '../ui/przejscia.tsx';
import { pole } from '../wykresy/sciezki.ts';
import { useZapis, wZapisie } from './oznaczenia.ts';
import { Pojecie } from './Pojecie.tsx';
import { Tok } from './Slad.tsx';
import { Dana, KrokPoKroku, type Policzona, type Props } from './Studia.tsx';
import studia from './studia.module.css';
import css from './wymiarowanie.module.css';

interface Wiersz {
  m: MiejsceWymiarowania;
  liczby: Pick<Wymiarowanie, 'MEd' | 'x' | 'muEff' | 'xiEff' | 'As1' | 'AsMin' | 'AsWBelce'>;
  w: Wymiarowanie | null;
  p: WierszPlyty | undefined;
  kroki: readonly Krok[];
}

const wiersz = (m: MiejsceWymiarowania, w: Wymiarowanie, p?: WierszPlyty): Wiersz => ({ m, liczby: w, w, p, kroki: (p ?? w).kroki });

/** Za mało to mniej niż potrzeba na moment albo mniej niż zbrojenie minimalne. */
const zaMalo = ({ As1, AsMin, AsWBelce }: Wiersz['liczby']): boolean => AsWBelce < Math.max(As1, AsMin) * (1 - 1e-9);
const opisSkladu = (sklad: Sklad): string => sklad.map((s) => `${s.liczba}⌀${zapis(s.srednica, 0)}`).join(' + ') || 'brak';
const opisRozstawu = (r: Pick<RozstawPretow, 'srednica' | 'rozstaw'>): string => `⌀${zapis(r.srednica, 0)} co ${zapis(r.rozstaw, 0)}`;
const prety = (p: { liczba: number; srednica: number; As: number }): string => `${p.liczba}⌀${zapis(p.srednica, 0)} (${zJednostka(p.As / 100, 'pole')})`;

function useMiejscaZRamy(): readonly MiejsceZSilami[] | null {
  const idPreta = useUklad((s) => s.pret?.element.id);
  const uklad = useUklad((s) => s.uklad);
  const parametry = useProjekt((s) => s.projekt.parametry);

  return useMemo(() => (uklad && idPreta !== undefined ? miejscaZbrojeniaRygla(uklad, idPreta, parametry) : null), [uklad, idPreta, parametry]);
}

export function WymiarowanieZginania({ wynik, nauka, onNauka }: Props) {
  const { model, analiza } = wynik;
  const zRamy = useMiejscaZRamy();
  const powod = bezWymiarowania(model, zRamy ? pominieteZSilami(wynik) : {});
  const plyta = jestPlyta(wynik) ? wynik.plyta : null;
  const wiersze = useMemo((): Wiersz[] => {
    if (powod) return [];

    if (zRamy) {
      return zRamy.flatMap((m) => {
        const w = wymiarujZginanie(model, analiza, m.strona, m, m.sily);

        return w ? [wiersz(m, w)] : [];
      });
    }

    const plyty = jestPlyta(wynik) ? wymiarujPlyte(wynik) : [];
    const miejsca = miejscaWymiarowania(model);
    const gora = jestPlyta(wynik) ? pretyGorneWPrzesle(wynik) : [];

    const zwykle = miejsca.flatMap((m) => {
      const w = wymiarujZginanie(model, analiza, m.strona, m);

      return w ? [wiersz(m, w, plyty.find((q) => q.nazwa === m.nazwa))] : [];
    });

    return [...zwykle, ...gora.map((p): Wiersz => ({ m: { ...miejsca.find((m) => p.nazwa.startsWith(`${m.nazwa},`))!, nazwa: p.nazwa, strona: p.strona }, liczby: p, w: null, p, kroki: p.kroki }))];
  }, [wynik, model, analiza, powod, zRamy]);
  const zSila = jestSilaPodluzna(wiersze.map(({ w }) => w));
  /** Pręty, które płyta ma po tej stronie w tym miejscu. */
  const wPlycie = ({ m: { strona }, liczby: { x } }: Wiersz): string => plyta!.zbrojenie.prety.filter((g) => g.polozenie === strona && g.odX <= x && x <= g.doX).map(opisRozstawu).join(' + ') || 'brak';
  const zapisLiter = useZapis((s) => s.zapis);
  const [wybrany, wybierz] = useState<string | null>(null);
  const [wskazany, wskaz] = useState<string | null>(null);
  if (powod) return <p className={studia.czesc}>{powod}</p>;
  // Na początku otwarte jest miejsce, które potrzebuje najwięcej stali.
  const otwarty = wiersze.find((q) => q.m.nazwa === wybrany) ?? wiersze.reduce<Wiersz | null>((a, q) => (!a || q.liczby.As1 > a.liczby.As1 ? q : a), null);
  if (!otwarty) return <p className={studia.czesc}>Nic tej belki nie zgina albo jest za niska, żeby zmieścić pręty z otuliną.</p>;
  const { m, w, p } = otwarty;
  const kroki = wZapisie(otwarty.kroki, zapisLiter);
  const najedz = (q: Wiersz | null) => { wskaz(q?.m.nazwa ?? null); wskazX(q?.liczby.x ?? null); };
  return (
    <div className={studia.czesc}>
      <Miejsca wynik={wynik} wiersze={wiersze.filter((q) => q.w !== null)} zaznaczony={wskazany ?? m.nazwa} onWybierz={wybierz} />
      <table className={css.tabela} aria-label="Wymiarowanie w przęsłach i nad podporami">
        <thead>
          <tr>
            <th scope="col">Miejsce</th>
            <th scope="col"><Pojecie tytul="Moment obliczeniowy" tresc="Największy ze wszystkich układów obciążeń, ze współczynnikami. Nad podporą w licu albo ze ściętym wierzchołkiem.">M<sub>Ed</sub></Pojecie> <span>kNm</span></th>
            {zSila ? <th scope="col"><Pojecie tytul="Siła podłużna" tresc={OPIS_SILY_PODLUZNEJ}>N<sub>Ed</sub></Pojecie> <span>kN</span></th> : null}
            <th scope="col"><Pojecie tytul="Względny moment" tresc="Moment podzielony przez to, co mógłby unieść beton. Na różnych uczelniach ta sama wielkość to μ, A albo A₀.">{zapisLiter === 'a0' ? <>A<sub>0</sub></> : <>μ<sub>eff</sub></>}</Pojecie></th>
            <th scope="col"><Pojecie tytul="Względna wysokość strefy ściskanej" tresc="Nie może być większa od granicznej.">ξ<sub>eff</sub></Pojecie></th>
            <th scope="col"><Pojecie tytul="Potrzebne pręty rozciągane" tresc="Tyle stali równoważy moment. Gdy zbrojenie minimalne jest większe, stoi tu ono.">A<sub>s1</sub></Pojecie> <span>{plyta ? 'cm²/m' : 'cm²'}</span></th>
            <th scope="col">{plyta ? 'W płycie' : 'W belce'}</th>
          </tr>
        </thead>
        <tbody>
          {wiersze.map((q) => {
            const zle = zaMalo(q.liczby);
            return (
              <tr key={q.m.nazwa} data-wybrany={q === otwarty || undefined} onPointerEnter={() => najedz(q)} onPointerLeave={() => najedz(null)} onClick={() => wybierz(q.m.nazwa)}>
                <th scope="row"><Odnosnik aria-pressed={q === otwarty} onFocus={() => najedz(q)} onBlur={() => najedz(null)}>{q.m.nazwa}</Odnosnik></th>
                <td>{liczba(q.liczby.MEd, 'moment')}</td>
                {zSila ? <td>{liczba(q.w?.NEd ?? 0, 'sila')}</td> : null}
                {/* W nauce krok po kroku te trzy wychodzą dopiero z rachunku pod tabelą. */}
                <td>{nauka ? '?' : zapis(q.liczby.muEff, 3)}</td>
                <td>{nauka ? '?' : q.liczby.xiEff === null ? '–' : zapis(q.liczby.xiEff, 3)}</td>
                <td>{nauka ? '?' : liczba(Math.max(q.liczby.As1, q.liczby.AsMin) / 100, 'pole')}</td>
                <td data-zle={zle || undefined}>{plyta ? wPlycie(q) : opisSkladu(q.w?.skladWBelce ?? [])}{zle ? <span className="tylko-czytnik">, za mało</span> : null}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className={studia.gora}>
        <h4>{m.nazwa}, {m.strona === 'dol' ? 'pręty dolne' : 'pręty górne'}</h4>
        <Przyciski>
          {plyta ? null : <Przycisk znak={ZnakPretow} onClick={() => useWidok.setState({ strona: 'prety' })}>Rozrysuj pręty</Przycisk>}
          <KrokPoKroku nauka={nauka} onNauka={onNauka} />
        </Przyciski>
      </div>
      {p ? <OdpowiedzPlyty p={p} /> : w ? <Odpowiedz w={w} /> : null}
      {w ? <dl className={studia.dane}>
        {w.dane.map((d) => <Dana key={d.symbol} symbol={d.symbol} nazwa={d.nazwa} tekst={`${zapis(d.wartosc, d.miejsca)}${d.jednostka === '' ? '' : `\u202f${d.jednostka}`}`} />)}
      </dl> : null}
      {w && !p && !nauka && w.podejscia.length > 1 ? <Podejscia w={w} /> : null}
      <Tok key={m.nazwa} kroki={kroki} nauka={nauka} />
    </div>
  );
}

/** Założone d, dobór, sprawdzenie szerokości i nowe d. Na kartce każde podejście liczy się osobno, więc widać też te, które się nie udały. */
function Podejscia({ w: { podejscia, prety: dobrane } }: { w: Wymiarowanie }) {
  const srednica = dobrane ? `⌀${zapis(dobrane.srednica, 0)}` : '';
  return (
    <>
      <h4 className={studia.podtytul}>Podejścia</h4>
      <table className={css.tabela} data-krotka="" aria-label="Kolejne podejścia do doboru prętów">
        <thead>
          <tr>
            <th scope="col"><Pojecie tytul="Założone pręty" tresc="Od tego zależy ich odległość od krawędzi. Pierwsze podejście zakłada jeden rząd, a każde następne pręty z poprzedniego.">Założone</Pojecie></th>
            <th scope="col">a<sub>1</sub> <span>mm</span></th>
            <th scope="col">d <span>mm</span></th>
            <th scope="col">A<sub>s1</sub> <span>cm²</span></th>
            <th scope="col">Wyszło</th>
            <th scope="col"><Pojecie tytul="Potrzebna szerokość" tresc="Tyle zajmuje najpełniejszy z założonych rzędów. Gdy jest większa od szerokości belki, pręty muszą zająć następny rząd, a d maleje.">b<sub>potrz</sub></Pojecie> <span>mm</span></th>
          </tr>
        </thead>
        <tbody>
          {podejscia.map((q, i) => (
            <tr key={q.d} data-wybrany={i === podejscia.length - 1 || undefined}>
              <th scope="row">{q.zalozone.liczba === null ? '1 rząd' : `${q.zalozone.liczba} w ${q.zalozone.rzedy}\u00a0rzędach`}</th>
              <td>{zapis(q.a1, 1)}</td>
              <td>{zapis(q.d, 1)}</td>
              <td>{liczba(q.As1 / 100, 'pole')}</td>
              <td>{q.liczba}{srednica}</td>
              <td>{zapis(q.szerokosc, 0)} {q.szerokosc > q.bw + 1e-9 ? '>' : '≤'} {zapis(q.bw, 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function Odpowiedz({ w }: { w: Wymiarowanie }): ReactNode {
  const potrzeba = w.prety ? <>Wystarczy <strong>{prety(w.prety)}</strong>{w.pretySciskane ? <> i ściskane <strong>{prety(w.pretySciskane)}</strong></> : null}.</> : 'Tyle prętów nie zmieści się w trzech warstwach.';
  return <p>x = {zJednostka(w.x, 'polozenie')}. {potrzeba} W belce jest {zJednostka(w.AsWBelce / 100, 'pole')}.</p>;
}

function OdpowiedzPlyty({ p }: { p: WierszPlyty }): ReactNode {
  const [r] = p.propozycje;
  const naMetr = (As: number) => `${zJednostka(As / 100, 'pole')}/m`;
  return <p>x = {zJednostka(p.x, 'polozenie')}. {r ? <>Wystarczy <strong>{opisRozstawu(r)} ({naMetr(r.As)})</strong>.</> : 'Płyta jest za cienka na ten moment.'} W płycie jest {naMetr(p.AsWBelce)}.</p>;
}

const WYS = 104;
const BELKA = { yGora: 8, yDol: 18 } as const;
const OBWIEDNIA = { gora: 44, dol: WYS - 6 } as const;
const BRZEG = 12;

/** Belka z obwiednią. Zaznaczone jest miejsce wskazanego wiersza: dół przęsła albo góra nad podporą. */
function Miejsca({ wynik: { model, analiza: { x: xs, sgn } }, wiersze, zaznaczony, onWybierz }: { wynik: Policzona; wiersze: readonly Wiersz[]; zaznaczony: string; onWybierz: (nazwa: string) => void }) {
  const [ref, szerokosc] = useSzerokosc(640);
  const { belka: { dlugosc: L, podpory } } = model.projekt;
  const x = (v: number) => BRZEG + (v / L) * (szerokosc - 2 * BRZEG);
  const [min, max] = [Math.min(0, ...sgn.Mmin), Math.max(0, ...sgn.Mmax)];
  const y = (M: number) => OBWIEDNIA.gora + ((M - min) / Math.max(max - min, 1e-9)) * (OBWIEDNIA.dol - OBWIEDNIA.gora);
  /** Podpora ma ułamek szerokości belki, więc zaznaczenie dostaje tyle, żeby było je widać. */
  const odcinek = ({ m }: Wiersz): [number, number] => {
    if (m.rodzaj === 'przeslo') return [x(m.od) + 4, x(m.do) - 4];
    const srodek = x((m.od + m.do) / 2);
    return [Math.max(srodek - 20, x(0)), Math.min(srodek + 20, x(L))];
  };
  return (
    <div ref={ref}>
      <svg className={css.belka} width={szerokosc} height={WYS} aria-hidden>
        <path className={css.obwiednia} d={pole(xs, sgn.Mmax, sgn.Mmin, x, y)} />
        <path className={css.zero} d={`M${x(0)} ${y(0)}H${x(L)}`} />
        <rect className={css.beton} x={x(0)} y={BELKA.yGora} width={x(L) - x(0)} height={BELKA.yDol - BELKA.yGora} />
        {podpory.map((p) => {
          const z = znakPodpory(p, { x: x(p.x), ...BELKA, strona: stronaPodpory(p.x, L), skala: 0.9 });
          return <g key={p.id} className={css.podpora}><path d={z.podloze} /><path d={z.kreski + z.naBelce} /><path className={css.bryly} d={z.bryly} /></g>;
        })}
        {wiersze.map((q) => {
          const [a, b] = odcinek(q);
          const { m, liczby: w } = q;
          return (
            <g key={m.nazwa} className={css.miejsce} data-zaznaczone={m.nazwa === zaznaczony || undefined} onClick={() => onWybierz(m.nazwa)}>
              <rect className={css.pole} x={a} y={0} width={b - a} height={WYS} />
              <path d={`M${a} ${m.strona === 'dol' ? BELKA.yDol : BELKA.yGora}H${b}`} />
              <circle cx={x(w.x)} cy={y(m.strona === 'dol' ? w.MEd : -w.MEd)} r={4} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
