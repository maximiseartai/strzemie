/** Ujęcie macierzowe w kolejności z wykładu: numeracja, tablica powiązań, elementy, agregacja, podpory, rozwiązanie, siły i kontrole. */
import { memo, useMemo, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  kontroleRozwiazania, silyElementu, silyMacierzowe, stanPrzyQ, tex4, texNazwy, wszystkiePrzemieszczenia, zredukowany, type Element, type MetodaMacierzowa, type Oznaczenia, type Przemieszczenie, type Przyczyna, type TypElementu, type Wyraz,
} from '@strzemie/metody';
import { bezResztek, najwiekszyModul } from '@strzemie/uklady';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { Kroki, type KrokMetody } from './Krok.tsx';
import { krokPrawejStrony } from './KrokNaLiterach.tsx';
import { krokKontroli } from './KrokKontroli.tsx';
import { krokNaprezen, krokProfili } from './KrokiProfili.tsx';
import { W4 } from './liczby.ts';
import type { Podstawa } from './obliczenia.ts';
import { wPolu, wybierzElement } from './RysunekMacierzy.tsx';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import { zapisMacierzy, type ZapisMacierzy } from './zapis-macierzy.ts';
import { wykresKoncowy, Wykresy } from './Wykresy.tsx';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const KIERUNEK: Record<Przemieszczenie['co'], string> = { u: 'w prawo', v: 'w dół', fi: 'obrót zgodnie z zegarem' };
const LITERY = { u: 'u', v: 'v', fi: '\\varphi' } as const;
export const symbolPrzemieszczenia = ({ co, wezel, wPrzegubie }: Przemieszczenie): string => `${LITERY[co]}_{${texNazwy(wezel)}}${wPrzegubie ? `^{${texNazwy(wPrzegubie.pret)}}` : ''}`;

const NAZWA: Record<TypElementu, string> = { sztywny: 'sztywny z obu stron', przegubOd: 'z przegubem na początku', przegubDo: 'z przegubem na końcu', przegubowy: 'z przegubem z obu stron' };

export const macierzTex = (A: readonly (readonly number[])[], przez: number, skala = przez): string => `\\begin{bmatrix}${A.map((w) => w.map((v) => tex4(bezResztek(v, skala) / przez)).join(' & ')).join(' \\\\ ')}\\end{bmatrix}`;

export const podatnosciTex = (delta: readonly (readonly number[])[], EI: number): string => {
  const razyEI = delta.map((w) => w.map((v) => v * EI));

  return macierzTex(razyEI, 1, najwiekszyModul(razyEI.flat()));
};

export const wektorTex = (v: readonly (number | string)[]): string => {
  const skala = najwiekszyModul(v.flatMap((q) => (Number.isFinite(Number(q)) ? [Number(q)] : [])));

  return `\\begin{bmatrix}${v.map((q) => (typeof q === 'number' ? tex4(bezResztek(q, skala)) : q)).join(' \\\\ ')}\\end{bmatrix}`;
};

const wyrazTex = (w: Wyraz | null): string => { if (!w) return '0'; const k = Math.abs(w.k); return `${w.k < 0 ? '-' : ''}\\frac{${k === 1 ? '' : k}${w.czego}}{l${w.potega > 1 ? `^${w.potega}` : ''}}`; };

/** Wzór szerszy od ekranu przewija się sam, a nie z całą stroną. */
export const Szeroki = ({ tex, opis }: { tex: string; opis: string }) => <div className={css.szeroki} tabIndex={0} role="region" aria-label={opis}><Wzor tex={tex} /></div>;

interface Wspolne { m: MetodaMacierzowa; przyczyny: readonly Przyczyna[]; litery: string; zapis: ZapisMacierzy }

const macierzWZapisie = (A: readonly (readonly number[])[], m: MetodaMacierzowa, { przedMacierza, przez }: ZapisMacierzy): string => `${przedMacierza}${macierzTex(A, przez, m.porownawcza)}`;

function oPrzegubach({ elementy, przemieszczenia, rodzaj }: MetodaMacierzowa): string {
  if (przemieszczenia.some((p) => p.wPrzegubie)) return 'W przegubie każdy pręt obraca się osobno, więc jego obrót ma własny numer.';

  return rodzaj !== 'kratownica' && elementy.some((k) => k.typ !== 'sztywny') ? 'W przegubie nie ma wspólnego obrotu, więc nie ma go też na liście.' : '';
}

export const KrokiMacierzy = memo(function KrokiMacierzy({ podstawa, metoda: m }: { podstawa: Podstawa; metoda: MetodaMacierzowa }) {
  const { przyczyny, litery } = podstawa;
  const { o, element, wybranaKontrola, liczby, redukcja } = usePrzemieszczenia(useShallow((s) => ({ o: s.oznaczenia, element: s.element, wybranaKontrola: s.kontrola, liczby: s.liczbyMacierzy, redukcja: s.redukcjaStatyczna })));
  const u = useMemo(() => zredukowany(m, przyczyny), [m, przyczyny]);
  const q = useMemo(() => wszystkiePrzemieszczenia(m, przyczyny, u.q), [m, przyczyny, u]);
  const po = useMemo(() => stanPrzyQ(m, przyczyny, q), [m, przyczyny, q]);
  const kontrole = useMemo(() => kontroleRozwiazania(m.wprost, stanPrzyQ(m, przyczyny, wszystkiePrzemieszczenia(m, przyczyny, zredukowany(m, przyczyny, 4).q)), przyczyny), [m, przyczyny]);
  const e = m.elementy.find((k) => k.nr === element) ?? wymagane(m.elementy[0], 'element');
  const zapis = zapisMacierzy(m, liczby, litery);
  const w: Wspolne = { m, przyczyny, litery, zapis };
  const n = m.przemieszczenia.length;
  const naWezel = m.rodzaj === 'belka' ? 'ugięcie i obrót' : m.rodzaj === 'rama' ? 'przesuw w prawo, w dół i obrót' : 'przesuw w prawo i w dół';
  const kroki: KrokMetody[] = [
    {
      id: 'numeracja', tytul: 'Numeracja przemieszczeń', wynik: `n = ${n}`, pytanie: { co: 'n', wartosc: n, jednostka: '' },
      tresc: (
        <>
          <p>Każdy węzeł ma {naWezel}. {oPrzegubach(m)}</p>
          <div className={css.przewijana} tabIndex={0} role="region" aria-label="Lista przemieszczeń">
            <table className={css.tabela}>
              <thead><tr><th scope="col">Numer</th><th scope="col">Węzeł</th><th scope="col">Kierunek</th><th scope="col">Podpora</th></tr></thead>
              <tbody>{m.przemieszczenia.map((p, i) => <tr key={i}><th scope="row"><Wzor tex={`q_{${i + 1}} = ${symbolPrzemieszczenia(p)}`} /></th><td>{p.wezel}</td><td>{KIERUNEK[p.co]}{p.wPrzegubie ? `, pręt ${p.wPrzegubie.pret}` : ''}</td><td>{p.podpora === 'zablokowane' ? 'trzyma' : p.podpora === null ? '–' : 'sprężyna'}</td></tr>)}</tbody>
            </table>
          </div>
        </>
      ),
    },
    ...krokProfili(podstawa),
    { id: 'powiazania', tytul: 'Tablica powiązań', tresc: <Powiazania {...w} e={e} /> },
    { id: 'elementy', tytul: 'Macierze elementów', tresc: <MacierzElementu {...w} e={e} />, pytanie: { co: `k_{11}^{(${e.nr + 1})}${zapis.wprost ? '' : ` : ${litery}`}`, wartosc: wymagane(e.K[0]?.[0], 'wyraz macierzy sztywności') / zapis.przez, jednostka: '' } },
    { id: 'agregacja', tytul: 'Agregacja', wynik: `\\mathbf K_{${n}\\times ${n}}`, tresc: <Agregacja {...w} /> },
    {
      id: 'podpory', tytul: 'Skreślenie podpór', wynik: `\\text{zostaje } ${m.wolne.map((i) => `q_{${i + 1}}`).slice(0, 6).join(',\\,')}${m.wolne.length > 6 ? '\\ldots' : ''}`,
      tresc: (
        <>
          <p>Podpora trzyma {m.przemieszczenia.flatMap((p, i) => (p.podpora === 'zablokowane' ? [`q${i + 1}`] : [])).join(', ')}, więc ich wiersze i kolumny znikają. Reakcje, które tam zostają, policzymy na końcu.</p>
          {m.przemieszczenia.some((p) => typeof p.podpora === 'number') ? <p>Sprężyna nie skreśla równania. Dokłada swoją sztywność na przekątnej.</p> : null}
          <Szeroki opis="Układ równań po skreśleniu podpór" tex={`${macierzWZapisie(u.K, m, zapis)}${wektorTex(m.wolne.map((i) => `q_{${i + 1}}`))} + ${wektorTex(u.R0)} = ${wektorTex(u.P)}`} />
        </>
      ),
    },
    {
      id: 'rozwiazanie', tytul: 'Przemieszczenia węzłów', pytanie: m.wolne.length > 0 ? { co: `q_{${wymagane(m.wolne[0], 'wyraz wolny') + 1}} \\cdot ${litery}`, wartosc: wymagane(u.q[0], 'wartość') * m.porownawcza, jednostka: '' } : undefined,
      tresc: (
        <div className={css.przewijana} tabIndex={0} role="region" aria-label="Przemieszczenia węzłów">
          <table className={css.tabela}>
            <thead><tr><th scope="col">Przemieszczenie</th><th scope="col">Razy {litery}</th><th scope="col">Naprawdę</th></tr></thead>
            <tbody>{m.wolne.map((i, k) => { const p = wymagane(m.przemieszczenia[i], 'przemieszczenie'); return <tr key={i}><th scope="row"><Wzor tex={`q_{${i + 1}} = ${symbolPrzemieszczenia(p)}`} /></th><td><b>{W4(wymagane(u.q[k], 'wartość') * m.porownawcza)}</b></td><td>{W4(1000 * wymagane(u.q[k], 'wartość'))}{'\u202f'}{p.co === 'fi' ? 'mrad' : 'mm'}</td></tr>; })}</tbody>
          </table>
        </div>
      ),
    },
    ...(m.rodzaj !== 'kratownica' && przyczyny.every((p) => p === 'sily') ? [krokPrawejStrony(m, podstawa.uklad, { redukcja }, litery)] : []),
    { id: 'silyElementow', tytul: 'Siły na końcach elementów', tresc: <SilyElementow {...w} e={e} q={q} o={o} po={po} /> },
    { id: 'reakcje', tytul: 'Reakcje i kontrola statyczna', tresc: <ReakcjePodpor {...w} q={q} /> },
    krokKontroli(podstawa, kontrole, wybranaKontrola, 'Znane przemieszczenie podpory policzone z sił, na układzie statycznie wyznaczalnym.'),
    ...krokNaprezen(podstawa, po),
  ];
  return <Kroki kroki={kroki} />;
});

/** Przyciski z numerami prętów. Wybór jest wspólny z rysunkiem. */
export function WyborElementu({ m, e }: { m: MetodaMacierzowa; e: Element }) {
  return (
    <div className={css.pary} role="group" aria-label="Element">
      {m.elementy.map((k) => <button key={k.id} type="button" aria-pressed={k === e} onClick={() => (k === e ? undefined : ustaw({ element: k.nr, pole: null }))}>{k.nr + 1} <small>{k.id === String(k.nr + 1) ? '' : k.id}</small></button>)}
    </div>
  );
}

function Powiazania({ m }: Wspolne & { e: Element }) {
  const wybrany = usePrzemieszczenia((s) => s.element);
  const ile = Math.max(...m.elementy.map((k) => k.numery.length));
  return (
    <>
      <p>W wierszu stoją numery z całego układu, które odpowiadają kolejnym numerom elementu.</p>
      <div className={css.przewijana} tabIndex={0} role="region" aria-label="Tablica powiązań">
        <table className={css.tabela}>
          <thead><tr><th scope="col">Element</th>{Array.from({ length: ile }, (_, i) => <th key={i} scope="col">{i + 1}</th>)}</tr></thead>
          <tbody>{m.elementy.map((k) => <tr key={k.id} data-czynny={k.nr === wybrany || undefined}><th scope="row"><button type="button" aria-pressed={k.nr === wybrany} onClick={() => wybierzElement(k.nr)}>{k.nr + 1}{k.id === String(k.nr + 1) ? '' : `, ${k.id}`}</button></th>{Array.from({ length: ile }, (_, i) => <td key={i}>{k.numery[i] === undefined ? '–' : k.numery[i] + 1}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </>
  );
}

function opisElementu({ rodzaj, przemieszczenia }: MetodaMacierzowa, { id, typ }: Element): string {
  if (rodzaj === 'kratownica') return '';

  return przemieszczenia.some((p) => p.wPrzegubie?.pret === id) ? ' ma przegub, ale jego macierz jest pełna, bo obrót w przegubie jest niewiadomą' : ` jest ${NAZWA[typ]}`;
}

function sztywnosciElementu({ rodzaj, porownawcza }: MetodaMacierzowa, { EI, EA }: Element, { wprost }: ZapisMacierzy, litery: string): string {
  const osiowa = wprost ? `EA = ${W4(EA)} kN` : `EA = ${W4(EA / porownawcza)} ${rodzaj === 'kratownica' ? litery : `${litery} : m²`}`;

  if (rodzaj === 'kratownica') return osiowa;

  const zginanie = wprost ? `${litery} = ${W4(EI)} kNm²` : `${litery} = ${W4(EI / porownawcza)} ${litery}`;

  return rodzaj === 'rama' ? `${zginanie}, ${osiowa}` : zginanie;
}

function MacierzElementu({ m, e, przyczyny, litery, zapis }: Wspolne & { e: Element }) {
  const [c, s] = [Math.cos((e.kat * Math.PI) / 180), Math.sin((e.kat * Math.PI) / 180)];
  const obrocony = e.T.some((w, i) => w.some((v, j) => Math.abs(v - Number(i === j)) > 1e-9));
  const R0 = e.numery.map((_, a) => przyczyny.reduce((q, p) => q + wymagane(e.R0[p][a], 'siły wyjściowe'), 0));
  const nr = e.nr + 1;
  return (
    <>
      <WyborElementu m={m} e={e} />
      <p>Pręt {e.id}{opisElementu(m, e)}, l = {W4(e.L)} m, {sztywnosciElementu(m, e, zapis, litery)}.</p>
      {m.przyjeteEA !== null ? <p>Zadanie nie podaje EA, a w macierzy ramy musi być. Przyjęte EA = {m.przyjeteEA} {litery} : m² ma dwuteownik 240. Prawdziwe wstawi „Dobierz profil” w sztywnościach.</p> : null}
      <Szeroki opis={`Macierz elementu ${nr} na literach`} tex={`${obrocony ? '\\mathbf k' : '\\mathbf K'}_{${nr}} = \\begin{bmatrix}${e.wzory.map((w) => w.map(wyrazTex).join(' & ')).join(' \\\\[4pt] ')}\\end{bmatrix}`} />
      <Szeroki opis={`Macierz elementu ${nr} w liczbach`} tex={`${obrocony ? '\\mathbf k' : '\\mathbf K'}_{${nr}} = ${macierzWZapisie(e.lokalna, m, zapis)}`} />
      {obrocony ? (
        <>
          <p>Element jest obrócony o {W4(e.kat)}°, a węzły ruszają się w prawo i w dół. Macierz trzeba obrócić: c = {W4(c)}, s = {W4(s)}.</p>
          <Szeroki opis={`Macierz obrotu elementu ${nr}`} tex={`\\mathbf T_{${nr}} = ${macierzTex(e.T, 1)}, \\qquad \\mathbf K_{${nr}} = \\mathbf T^T \\mathbf k\\, \\mathbf T`} />
          <Szeroki opis={`Macierz elementu ${nr} po obrocie`} tex={`\\mathbf K_{${nr}} = ${macierzWZapisie(e.K, m, zapis)}`} />
        </>
      ) : null}
      {R0.some((v) => v !== 0) ? <Szeroki opis={`Siły węzłowe od obciążenia elementu ${nr}`} tex={`\\mathbf R_{0${nr}} = ${wektorTex(R0)}`} /> : <p>Na tym elemencie nic nie leży, więc <Wzor tex={`\\mathbf R_{0${nr}} = \\mathbf 0`} />.</p>}
    </>
  );
}

/** Cała macierz w liczbach. Pole, do którego dokładają dwa pręty, ma pod spodem oba składniki. */
function Agregacja({ m, przyczyny, zapis }: Wspolne) {
  const { element, pole, etap } = usePrzemieszczenia(useShallow((s) => ({ element: s.element, pole: s.pole, etap: s.etap })));
  const czynny = m.elementy.find((k) => k.nr === element);
  const R0 = m.P.map((_, i) => przyczyny.reduce((s, p) => s + wymagane(m.R0[p][i], 'siły wyjściowe'), 0));
  const P = przyczyny.includes('sily') ? m.P : m.P.map(() => 0);
  const zero = zapis.wyraz;
  const wolne = new Set(m.wolne);
  const skreslony = (i: number) => (etap !== 'calosc' && !wolne.has(i)) || undefined;
  return (
    <>
      <p>Każdy element wpisuje się w pola o numerach ze swojego wiersza tablicy. Gdy pole jest już zajęte, liczby się dodają. {zapis.opis}</p>
      <div className={css.przewijana} tabIndex={0} role="region" aria-label="Macierz sztywności układu">
        <table className={css.macierz}>
          <thead><tr><td />{m.przemieszczenia.map((_, j) => <th key={j} scope="col" data-skreslone={skreslony(j)}>{j + 1}</th>)}<th scope="col"><Wzor tex="\mathbf R_0" /></th><th scope="col"><Wzor tex="\mathbf P" /></th></tr></thead>
          <tbody>
            {m.K.map((wiersz, i) => (
              <tr key={i} data-skreslone={skreslony(i)}>
                <th scope="row">{i + 1}</th>
                {wiersz.map((v, j) => {
                  const skladniki = wPolu(m, i, j).map((q) => zero(q.ile)).filter((k) => k !== 0);
                  return <td key={j} data-zapalone={(czynny?.numery.includes(i) && czynny.numery.includes(j)) || undefined} data-wskazane={(pole?.[0] === i && pole[1] === j) || undefined} data-skreslone={skreslony(j)}>{W4(zero(v))}{skladniki.length > 1 ? <small>{skladniki.map((k) => W4(k)).join(' + ').replaceAll('+ \u2212', '\u2212 ')}</small> : null}</td>;
                })}
                <td>{W4(bezResztek(wymagane(R0[i], 'siły wyjściowe'), najwiekszyModul(R0)))}</td><td>{W4(wymagane(P[i], 'siła'))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function SilyElementow({ m, e, q, przyczyny, litery, zapis, o, po }: Wspolne & { e: Element; q: readonly number[]; o: Oznaczenia; po: ReturnType<typeof stanPrzyQ> }): ReactNode {
  const s = silyMacierzowe(m, przyczyny, q);
  const nr = e.nr + 1;
  const R0 = e.numery.map((_, a) => przyczyny.reduce((k, p) => k + wymagane(e.R0[p][a], 'siły wyjściowe'), 0));
  const naj = najwiekszyModul(s.prety.flatMap((k) => [k.M.od, k.M.do, k.T.od, k.T.do, k.N.od, k.N.do]));
  const zero = (v: number) => bezResztek(v, naj);
  const kratownica = m.rodzaj === 'kratownica';
  return (
    <>
      <WyborElementu m={m} e={e} />
      <Szeroki opis={`Siły węzłowe elementu ${nr}`} tex={`\\mathbf R_{${nr}} = \\mathbf K_{${nr}}\\mathbf q_{${nr}} + \\mathbf R_{0${nr}} = ${macierzWZapisie(e.K, m, zapis)}${zapis.wprost ? '' : `\\frac{1}{${litery}}`}${wektorTex(e.numery.map((i) => wymagane(q[i], 'wartość') * (zapis.wprost ? 1 : m.porownawcza)))} + ${wektorTex(R0)} = ${wektorTex(silyElementu(e, przyczyny, q).map(zero))}`} />
      <p>To siły, którymi węzły działają na element. {m.rodzaj === 'belka' ? `${o.poprzeczna} na początku ma przeciwny znak niż na wykresie, a na końcu ten sam.` : `Są w prawo i w dół, więc ${kratownica ? 'N' : `${o.poprzeczna} i N`} dostaje się po obrocie do osi pręta.`}</p>
      <div className={css.przewijana} tabIndex={0} role="region" aria-label="Siły na końcach elementów">
        <table className={css.tabela}>
          <thead><tr><th scope="col">Element</th>{kratownica ? <th scope="col">N, kN</th> : <>{(['początek', 'koniec'] as const).flatMap((k) => ['M', o.poprzeczna, ...(m.rodzaj === 'rama' ? ['N'] : [])].map((l) => <th key={`${k}-${l}`} scope="col">{l}, {k}</th>))}</>}</tr></thead>
          <tbody>
            {m.elementy.map((k) => {
              const f = wymagane(s.prety[k.nr], 'pręt');
              return <tr key={k.id} data-czynny={k === e || undefined}><th scope="row">{k.nr + 1}, {k.id}</th>{(kratownica ? [f.N.do] : (['od', 'do'] as const).flatMap((c) => [f.M[c], f.T[c], ...(m.rodzaj === 'rama' ? [f.N[c]] : [])])).map((v, i) => <td key={i}>{W4(zero(v))}</td>)}</tr>;
            })}
          </tbody>
        </table>
      </div>
      <Wykresy uklad={m.uklad} stany={(kratownica ? ['N'] as const : m.rodzaj === 'belka' ? ['M', 'V'] as const : ['M', 'V', 'N'] as const).map((k) => wykresKoncowy(k, o, po))} />
    </>
  );
}

function ReakcjePodpor({ m, przyczyny, q }: Wspolne & { q: readonly number[] }) {
  const s = silyMacierzowe(m, przyczyny, q);
  const podparte = m.przemieszczenia.flatMap((p, i) => (p.podpora === null ? [] : [{ p, i, R: wymagane(s.R[i], 'reakcja') }]));
  const naj = najwiekszyModul(podparte.map((k) => k.R));
  const zero = (v: number) => bezResztek(v, naj);
  const sily = przyczyny.includes('sily');
  // Suma sił, które oddają podpory, i tych, które przyłożono w węzłach i na prętach.
  const suma = (os: 0 | 1) => {
    const reakcje = s.reakcje.reduce((k, R) => k + (R ? R[os] : 0), 0);
    const obciazenia = sily ? m.przemieszczenia.reduce((k, p, i) => (p.kierunek ? k + (wymagane(m.P[i], 'siła') - wymagane(m.R0.sily[i], 'siły pręta')) * p.kierunek[os] : k), 0) : 0;
    return { reakcje, obciazenia };
  };
  return (
    <>
      <p>Skreślone wiersze czekały na ten moment: <Wzor tex="\mathbf R = \mathbf K\mathbf q + \mathbf R_0 - \mathbf P" />.</p>
      <div className={css.przewijana} tabIndex={0} role="region" aria-label="Reakcje podpór">
        <table className={css.tabela}>
          <thead><tr><th scope="col">Reakcja</th><th scope="col">Węzeł</th><th scope="col">Dodatnia</th><th scope="col">Wartość</th></tr></thead>
          <tbody>{podparte.map(({ p, i, R }) => <tr key={i}><th scope="row"><Wzor tex={`R_{${i + 1}}`} /></th><td>{p.wezel}</td><td>{p.co === 'fi' ? 'zgodnie z zegarem' : KIERUNEK[p.co]}</td><td><b>{W4(zero(R))}</b>{'\u202f'}{p.co === 'fi' ? 'kNm' : 'kN'}</td></tr>)}</tbody>
        </table>
      </div>
      <div className={css.uklad}>{([{ os: 1, nazwa: 'Y' }, { os: 0, nazwa: 'X' }] as const).slice(0, m.rodzaj === 'belka' ? 1 : 2).map(({ os, nazwa }) => { const { reakcje, obciazenia } = suma(os); return <Wzor key={nazwa} tex={`\\Sigma ${nazwa}:\\; ${tex4(zero(obciazenia))} ${reakcje < 0 ? '-' : '+'} ${tex4(Math.abs(zero(reakcje)))} = ${tex4(zero(obciazenia + reakcje))}`} />; })}</div>
    </>
  );
}
