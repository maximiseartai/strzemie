/** Liczby przekroju: charakterystyki obok rysunku, a pod nim wkład każdego klocka i cała droga, tak jak oddaje się je w projekcie. */
import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Calculator, GraduationCap } from 'lucide-react';
import { osieGlowne, skrecanieKlockow, sladKlockow, type PrzekrojKlockow, type SkrecanieKlockow, type Wklad } from '@strzemie/silnik';
import { Tok } from '../obliczenia/Slad.tsx';
import { Pojecie, type UchwytDymkow } from '../przekroj/Dymki.tsx';
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { cm, cyfry } from './liczby.ts';
import { useKlocki, zaznacz } from './stan.ts';
import { nazwaKlocka } from './uklad.ts';
import tabele from '../przekroj/przekroj.module.css';
import rdzen from '../przekroj/rdzen.module.css';
import { MomentZDefinicji } from './Wyprowadzenie.tsx';
import css from './klocki.module.css';

interface Wiersz {
  nazwa: string;
  symbol: readonly [string, string];
  opis: string;
  wartosc: string;
  jednostka: string;
}

/** Środek ścinania wymaga rozwiązania układu równań, więc liczy się dopiero, gdy ręka się zatrzyma. */
export function useSkrecanie(p: PrzekrojKlockow | null): SkrecanieKlockow | null {
  const ciagniety = useKlocki((s) => s.gest !== null);
  const [wynik, ustaw] = useState<{ p: PrzekrojKlockow; s: SkrecanieKlockow | null } | null>(null);
  useEffect(() => {
    if (!p || ciagniety) return undefined;
    const czeka = setTimeout(() => ustaw({ p, s: skrecanieKlockow(p) }), 200);
    return () => clearTimeout(czeka);
  }, [p, ciagniety]);
  return wynik?.p === p ? wynik.s : null;
}

export function wierszeWynikow(p: PrzekrojKlockow, skrecanie: SkrecanieKlockow | null): Wiersz[] {
  const { I1, I2, kat } = osieGlowne(p);
  const ys = p.sprezysty.otoczka.map((q) => q.y);
  return [
    { nazwa: 'Pole', symbol: ['A', ''], opis: 'Suma pól klocków. Wycięcie ma minus.', wartosc: cm(p.A, 2), jednostka: 'cm²' },
    { nazwa: 'Środek od lewej', symbol: ['y', 'c'], opis: 'Odległość środka ciężkości od lewego brzegu przekroju.', wartosc: cm(p.x), jednostka: 'cm' },
    { nazwa: 'Środek od dołu', symbol: ['z', 'c'], opis: 'Wysokość środka ciężkości nad spodem przekroju.', wartosc: cm(p.y), jednostka: 'cm' },
    { nazwa: 'Moment w pionie', symbol: ['I', 'y'], opis: 'Mówi, jak trudno wygiąć przekrój w pionie. Liczony względem poziomej osi przez środek ciężkości.', wartosc: cm(p.Ix, 4), jednostka: 'cm⁴' },
    { nazwa: 'Moment w bok', symbol: ['I', 'z'], opis: 'Mówi, jak trudno wygiąć przekrój w bok. Liczony względem pionowej osi przez środek ciężkości.', wartosc: cm(p.Iy, 4), jednostka: 'cm⁴' },
    { nazwa: 'Moment dewiacji', symbol: ['I', 'yz'], opis: 'Osie główne to takie dwie osie przez środek ciężkości, dla których ten moment jest zerem, a momenty bezwładności są największy i najmniejszy z możliwych. Zero oznacza, że y i z już nimi są. Inaczej osie główne są obrócone.', wartosc: cm(p.Ixy, 4), jednostka: 'cm⁴' },
    ...(p.Ixy === 0 ? [] : [
      { nazwa: 'Kąt osi głównych', symbol: ['φ', ''] as const, opis: 'O tyle oś 1 odchyla się od poziomu. Plus to obrót przeciwny do wskazówek zegara.', wartosc: cyfry(kat), jednostka: '°' },
      { nazwa: 'Największy główny', symbol: ['I', '1'] as const, opis: 'Względem osi 1 przekrój najtrudniej wygiąć.', wartosc: cm(I1, 4), jednostka: 'cm⁴' },
      { nazwa: 'Najmniejszy główny', symbol: ['I', '2'] as const, opis: 'Względem osi 2 przekrój najłatwiej wygiąć.', wartosc: cm(I2, 4), jednostka: 'cm⁴' },
    ]),
    { nazwa: 'Największy promień', symbol: ['i', '1'], opis: 'Pierwiastek z momentu głównego podzielonego przez pole. Półoś elipsy bezwładności.', wartosc: cm(Math.sqrt(I1 / p.A)), jednostka: 'cm' },
    { nazwa: 'Najmniejszy promień', symbol: ['i', '2'], opis: 'Druga półoś elipsy. Od niej zależy smukłość słupa.', wartosc: cm(Math.sqrt(I2 / p.A)), jednostka: 'cm' },
    { nazwa: 'Wskaźnik górny', symbol: ['W', 'g'], opis: 'Moment w pionie podzielony przez niego daje naprężenie na górnej krawędzi.', wartosc: cm(p.Ix / (Math.max(...ys) - p.y), 3), jednostka: 'cm³' },
    { nazwa: 'Wskaźnik dolny', symbol: ['W', 'd'], opis: 'Moment w pionie podzielony przez niego daje naprężenie na dolnej krawędzi.', wartosc: cm(p.Ix / (p.y - Math.min(...ys)), 3), jednostka: 'cm³' },
    ...(skrecanie ? [
      { nazwa: 'Skręcanie', symbol: ['I', 's'] as const, opis: 'Moment bezwładności na skręcanie, gdy końce mogą się spaczyć. Im mniejszy, tym łatwiej skręcić pręt.', wartosc: cm(skrecanie.J, 4), jednostka: 'cm⁴' },
      { nazwa: 'Środek ścinania', symbol: ['S', ''] as const, opis: 'Siła, która przechodzi przez ten punkt, zgina pręt, ale go nie skręca. Odległości od lewej i od dołu, minus to punkt poza przekrojem.', wartosc: `${cm(skrecanie.srodek.x)}; ${cm(skrecanie.srodek.y)}`, jednostka: 'cm' },
    ] : []),
  ];
}

export function Charakterystyki({ p, uchwyt }: { p: PrzekrojKlockow; uchwyt: UchwytDymkow }) {
  const skrecanie = useSkrecanie(p);
  return (
    <table className={`${tabele.tabela} ${rdzen.tabela}`}>
      <caption className="tylko-czytnik">Charakterystyki przekroju</caption>
      <tbody>
        {wierszeWynikow(p, skrecanie).map((w) => (
          <tr key={w.nazwa}>
            <th scope="row">{w.nazwa} <Litera uchwyt={uchwyt} w={w} />, <span className={tabele.cichy}>{w.jednostka}</span></th>
            <td>{w.wartosc}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const Litera = ({ uchwyt, w: { nazwa, opis, symbol: [litera, indeks] } }: { uchwyt: UchwytDymkow; w: Wiersz }) => (
  <Pojecie wTekscie uchwyt={uchwyt} tytul={nazwa} tresc={opis}>{litera}{indeks ? <sub>{indeks}</sub> : null}</Pojecie>
);

interface Kolumna {
  naglowek: ReactNode;
  /** Pusta suma tam, gdzie dodawanie nie ma sensu. */
  suma: string;
  wartosc: (w: Wklad) => string;
}

const S = ({ l, i }: { l: string; i: string }) => <>{l}<sub>{i}</sub></>;

/** Dwie tabele z projektu: najpierw środek ciężkości, potem momenty ze Steinera. Wiersz i klocek na planszy zaznaczają się nawzajem. */
export function Wklady({ p }: { p: PrzekrojKlockow }) {
  const razem = (f: (w: Wklad) => number) => p.wklady.reduce((s, w) => s + f(w), 0);
  const pola = { A: cm(p.A, 2), Ay: cm(razem((w) => w.Sx), 3), Az: cm(razem((w) => w.Sy), 3) };
  const momenty = {
    y: cm(razem((w) => w.wlasnyIx), 4), Az2: cm(razem((w) => w.steinerIx), 4), z: cm(razem((w) => w.wlasnyIy), 4), Ay2: cm(razem((w) => w.steinerIy), 4),
    yz: cm(razem((w) => w.wlasnyIxy), 4), Ayz: cm(razem((w) => w.steinerIxy), 4),
  };

  const pierwsza: Kolumna[] = [
    { naglowek: <><S l="A" i="i" />, cm²</>, suma: pola.A, wartosc: (w) => cm(w.A, 2) },
    { naglowek: <><S l="y" i="i" />, cm</>, suma: '', wartosc: (w) => cm(w.x) },
    { naglowek: <><S l="z" i="i" />, cm</>, suma: '', wartosc: (w) => cm(w.y) },
    { naglowek: <><S l="A" i="i" />·<S l="y" i="i" />, cm³</>, suma: pola.Ay, wartosc: (w) => cm(w.Sx, 3) },
    { naglowek: <><S l="A" i="i" />·<S l="z" i="i" />, cm³</>, suma: pola.Az, wartosc: (w) => cm(w.Sy, 3) },
  ];

  const druga: Kolumna[] = [
    { naglowek: <><S l="I" i="y,i" />, cm⁴</>, suma: momenty.y, wartosc: (w) => cm(w.wlasnyIx, 4) },
    { naglowek: <>Δ<S l="z" i="i" />, cm</>, suma: '', wartosc: (w) => cm(w.dy) },
    { naglowek: <><S l="A" i="i" />·Δz², cm⁴</>, suma: momenty.Az2, wartosc: (w) => cm(w.steinerIx, 4) },
    { naglowek: <><S l="I" i="z,i" />, cm⁴</>, suma: momenty.z, wartosc: (w) => cm(w.wlasnyIy, 4) },
    { naglowek: <>Δ<S l="y" i="i" />, cm</>, suma: '', wartosc: (w) => cm(w.dx) },
    { naglowek: <><S l="A" i="i" />·Δy², cm⁴</>, suma: momenty.Ay2, wartosc: (w) => cm(w.steinerIy, 4) },
    { naglowek: <><S l="I" i="yz,i" />, cm⁴</>, suma: momenty.yz, wartosc: (w) => cm(w.wlasnyIxy, 4) },
    { naglowek: <><S l="A" i="i" />·Δy·Δz, cm⁴</>, suma: momenty.Ayz, wartosc: (w) => cm(w.steinerIxy, 4) },
  ];
  return (
    <>
      <Tabela tytul="Środek ciężkości" p={p} kolumny={pierwsza} wynik={<><S l="y" i="c" /> = {pola.Ay} / {pola.A} = <b>{cm(p.x)} cm</b>, <S l="z" i="c" /> = {pola.Az} / {pola.A} = <b>{cm(p.y)} cm</b></>} />
      <Tabela
        tytul="Momenty bezwładności, twierdzenie Steinera" p={p} kolumny={druga}
        wynik={<><S l="I" i="y" /> = {momenty.y} + {momenty.Az2} = <b>{cm(p.Ix, 4)} cm⁴</b>, <S l="I" i="z" /> = {momenty.z} + {momenty.Ay2} = <b>{cm(p.Iy, 4)} cm⁴</b>, <S l="I" i="yz" /> = {momenty.yz} + {wNawiasie(momenty.Ayz)} = <b>{cm(p.Ixy, 4)} cm⁴</b></>}
      />
    </>
  );
}

const wNawiasie = (t: string): string => (t.startsWith('\u2212') ? `(${t})` : t);

function Tabela({ tytul, p, kolumny, wynik }: { tytul: string; p: PrzekrojKlockow; kolumny: readonly Kolumna[]; wynik: ReactNode }) {
  const zaznaczony = useKlocki((s) => s.zaznaczony);
  return (
    <section className={css.wklad}>
      <h2>{tytul}</h2>
      <div className={css.przewijana} tabIndex={0} role="region" aria-label={tytul}>
        <table className={tabele.tabela}>
          <thead><tr><th scope="col" className={css.lewa}>Klocek</th>{kolumny.map((k, i) => <th key={i} scope="col">{k.naglowek}</th>)}</tr></thead>
          <tbody>
            {p.wklady.map((w, i) => (
              <tr key={w.klocek.id} className={tabele.wiersz} data-zaznaczony={w.klocek.id === zaznaczony || undefined} onClick={() => zaznacz(w.klocek.id)}>
                <th scope="row">{i + 1}. {nazwaKlocka(w.klocek.ksztalt)}</th>
                {kolumny.map((k, j) => <td key={j}>{k.wartosc(w)}</td>)}
              </tr>
            ))}
            <tr className={css.razem}><th scope="row">Razem</th>{kolumny.map((k, i) => <td key={i}>{k.suma}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <p className={css.wynik}>{wynik}</p>
    </section>
  );
}

/** Wzory, podstawienia i wyniki po kolei. Otwarte podążają za planszą, ale nie muszą zdążyć w tej samej klatce. */
export function Droga({ p }: { p: PrzekrojKlockow }) {
  const [otwarta, otworz] = useState(false);
  const [nauka, uczSie] = useState(false);
  const pozniej = useDeferredValue(p);
  const kroki = useMemo(() => (otwarta ? sladKlockow(pozniej) : []), [otwarta, pozniej]);
  return (
    <section className={css.wklad}>
      <Przyciski>
        <Przycisk znak={Calculator} aria-expanded={otwarta} onClick={() => otworz(!otwarta)}>Wzory i podstawienia</Przycisk>
        {otwarta ? <Przycisk znak={GraduationCap} aria-pressed={nauka} onClick={() => uczSie(!nauka)}>Krok po kroku</Przycisk> : null}
      </Przyciski>
      {otwarta ? <><Tok kroki={kroki} nauka={nauka} /><MomentZDefinicji p={p} /></> : null}
    </section>
  );
}

