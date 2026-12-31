/**
 * Obwiednia momentów na osi arkusza: poziomy nośności opisane prętami, miejsca, w których pręt przestaje być potrzebny, i to, ile gdzie brakuje.
 * Kolory i kreski są takie same jak na Wykresach.
 */
import { useMemo } from 'react';
import type { Analiza, KoniecGrupy, PoziomNosnosci, Rozrysowanie } from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { linia, pole, przekroczenia, sciezkaPrzekroczenia, type Skala } from '../wykresy/sciezki.ts';
import { sciezkaWOsi } from '../wykresy/podporowe.ts';
import css from './obwiednia.module.css';
import { element, wymagane } from '@strzemie/silnik/krotki';

interface Props {
  analiza: Analiza;
  r: Rozrysowanie;
  /** Miejsce na belce, m, na px. */
  x: (m: number) => number;
  szerokosc: number;
  pas: { gora: number; dol: number };
  /** Grupa prętów, którą ktoś wskazuje albo ciągnie. */
  wskazana: number | null;
  /** Koniec w ręku. */
  ciagniety: 'odX' | 'doX' | null;
}

export const opisSkladu = (sklad: PoziomNosnosci['sklad']): string => sklad.map((s) => `${s.liczba}⌀${s.srednica}`).join(' + ');

/** Nośność dużo większa od momentu spłaszczyłaby obwiednię, więc wykres sięga najwyżej tyle razy dalej niż ona. */
const NAJDALEJ = 1.6;

export function Obwiednia({ analiza, r, x, szerokosc, pas, wskazana, ciagniety }: Props) {
  const { x: xs, sgn, sgnPrzesunieta: { Mmin, Mmax }, nosnosci: { MRdDol, MRdGora } } = analiza;
  const naj = (t: Float64Array) => t.reduce((a, v) => Math.max(a, v), 0);
  const zakres = useMemo(() => {
    const [dol, gora] = [naj(Mmax), Math.max(naj(Mmin.map((v) => -v)), ...(sgn.nadPodporami?.podpory.map((p) => p.wOsi) ?? []))];
    const wieksza = Math.max(dol, gora, 1e-6);
    const zNosnoscia = (M: number, R: Float64Array) => Math.max(M, Math.min(naj(R), NAJDALEJ * Math.max(M, 0.25 * wieksza)));
    return { gora: zNosnoscia(gora, MRdGora), dol: zNosnoscia(dol, MRdDol) };
  }, [Mmin, Mmax, MRdDol, MRdGora, sgn]);
  const skala = (pas.dol - pas.gora) / (zakres.gora + zakres.dol);
  // Moment dodatni leży pod osią, po stronie rozciąganych prętów.
  const y: Skala = (M) => pas.gora + (Math.min(Math.max(M, -zakres.gora), zakres.dol) + zakres.gora) * skala;
  const strony = [
    { strona: 'dol', znak: 1, M: Mmax, R: MRdDol },
    { strona: 'gora', znak: -1, M: Mmin, R: MRdGora },
  ] as const;
  const brak = strony.flatMap(({ znak, M, R, strona }) => przekroczenia(xs, M, R, znak).map((p) => ({ ...p, znak, strona })));
  const najgorsze = brak.flatMap((p) => p.skutek.map(([gdzie, e], i) => ({ x: gdzie, ile: Math.abs(e) - Math.abs(wymagane(p.granica[i], 'granica')[1]), M: e, znak: p.znak }))).reduce<{ x: number; ile: number; M: number; znak: number } | null>((a, b) => (!a || b.ile > a.ile ? b : a), null);
  const [od, doo] = [x(element(xs, 0)), x(wymagane(xs.at(-1), 'położenie'))];
  return (
    <g className={css.obwiednia}>
      <path className={css.wypelnienie} d={pole(xs, sgn.Mmax, sgn.Mmin, x, y)} />
      {brak.map((p) => <path key={`${p.strona}${p.od}`} className={css.brak} d={sciezkaPrzekroczenia(p, x, y)} />)}
      <path className={css.zero} d={`M${od} ${y(0)}H${doo}`} />
      <path className={css.przesunieta} d={linia(xs, Mmax, x, y) + linia(xs, Mmin, x, y)} />
      <path className={css.moment} d={linia(xs, sgn.Mmax, x, y) + linia(xs, sgn.Mmin, x, y)} />
      <path className={css.nosnosc} d={linia(xs, MRdDol, x, y) + linia(xs, MRdGora, x, (v) => y(-v))} />
      <path className={css.wOsi} d={sciezkaWOsi({ x: xs, nadPodporami: sgn.nadPodporami }, x, y)} />
      <Momenty analiza={analiza} x={x} y={y} />
      <Poziomy r={r} x={x} y={y} szerokosc={szerokosc} />
      {r.konce.map((k) => <Punkt key={`${k.indeksGrupy}/${k.koniec}`} k={k} x={x} y={y} L={wymagane(xs.at(-1), 'położenie')} szerokosc={szerokosc} wskazany={wskazana === k.indeksGrupy} ciagniety={ciagniety} />)}
      {najgorsze ? <Brakuje n={najgorsze} x={x} y={y} szerokosc={szerokosc} /> : null}
    </g>
  );
}

/**
 * Skład i nośność przy najdłuższym odcinku każdego poziomu, po zewnętrznej stronie linii, gdzie nic innego nie stoi. Tej samej pary nie powtarzamy,
 * a krótki poziom nad podporą ma podpis szerszy niż on sam.
 */
function Poziomy({ r, x, y, szerokosc }: { r: Rozrysowanie; x: (m: number) => number; y: Skala; szerokosc: number }) {
  const opisane = new Set<string>();
  const zajete: { od: number; do: number; y: number }[] = [];
  return r.poziomy.toSorted((a, b) => (b.do - b.od) - (a.do - a.od)).map((p) => {
    const sklad = opisSkladu(p.sklad);
    const klucz = `${p.strona}/${sklad}`;
    if (opisane.has(klucz)) return null;
    const pol = szerokoscTekstu(`${sklad}  ${liczba(p.MRd, 'moment')}`, PISMO) / 2 + 4;
    const srodek = Math.min(Math.max((x(p.od) + x(p.do)) / 2, pol), szerokosc - pol);
    const wiersz = y(p.strona === 'dol' ? p.MRd : -p.MRd) + (p.strona === 'dol' ? 15 : -6);
    if (zajete.some((z) => srodek - pol < z.do && srodek + pol > z.od && Math.abs(z.y - wiersz) < PISMO + 2)) return null;
    opisane.add(klucz);
    zajete.push({ od: srodek - pol, do: srodek + pol, y: wiersz });
    return <text key={klucz} className={css.poziom} x={srodek} y={wiersz}>{sklad} <tspan>{liczba(p.MRd, 'moment')}</tspan></text>;
  });
}

/** Największy moment w każdym przęśle i nad każdą podporą pośrednią, wewnątrz obwiedni. Te same liczby stoją w tabeli wymiarowania. */
function Momenty({ analiza: { x: xs, sgn, reakcje }, x, y }: { analiza: Analiza; x: (m: number) => number; y: Skala }) {
  const podpory = [...reakcje.sgn].map((r) => r.x).sort((a, b) => a - b);
  const miejsca = [
    ...podpory.slice(1).map((b, i) => ({ od: wymagane(podpory[i], 'podpora'), do: b, t: sgn.Mmax, znak: 1 as const })),
    ...podpory.map((p) => ({ od: p, do: p, t: sgn.Mmin, znak: -1 as const })),
  ];
  const najwiekszy = Math.max(...sgn.Mmax, ...sgn.Mmin.map((v) => -v));
  return miejsca.map(({ od, do: doo, t, znak }) => {
    let i = -1;
    xs.forEach((v, k) => { if (v >= od - 1e-9 && v <= doo + 1e-9 && (i < 0 || znak * wymagane(t[k], 'wartość') > znak * wymagane(t[i], 'wartość') * (1 + 1e-9))) i = k; });
    const M = wymagane(t[i], 'wartość') * znak;
    // Moment dużo mniejszy od największego nie ma w obwiedni miejsca na liczbę.
    if (M < 0.15 * najwiekszy) return null;
    return <text key={`${od}/${znak}`} className={css.szczyt} x={x(element(xs, i))} y={y(wymagane(t[i], 'wartość')) + (znak > 0 ? -7 : 16)}>{liczba(M, 'moment')}</text>;
  });
}

function Punkt({ k, x, y, L, szerokosc, wskazany, ciagniety }: { k: KoniecGrupy; x: (m: number) => number; y: Skala; L: number; szerokosc: number; wskazany: boolean; ciagniety: 'odX' | 'doX' | null }) {
  // Pręt doprowadzony do końca belki nikogo nie pyta, gdzie mógłby się skończyć, dopóki ktoś go nie wskaże.
  const doKonca = k.koniec === 'odX' ? k.x <= 0 : k.x >= L;
  if (doKonca && !wskazany) return null;
  const [px, py] = [x(k.zbedny.x), y(k.strona === 'dol' ? k.zbedny.M : -k.zbedny.M)];
  const miejsce = zJednostka(k.zbedny.x, 'polozenie');
  const tekst = `${k.koniec === 'odX' ? 'do' : 'od'} ${miejsce} niepotrzebny`;
  const szer = szerokoscTekstu(tekst, PISMO);
  const poLewej = k.koniec === 'odX' ? px - szer - 12 > 0 : px + szer + 12 > szerokosc;
  return (
    <g data-wskazany={wskazany || undefined} className={css.punkt}>
      <title>{`Tu pręt przestaje być potrzebny, ${miejsce}`}</title>
      <circle cx={px} cy={py} r={4} />
      {/* Po stronie belki, bo na zewnątrz linii stoją nośności i to, czego brakuje. */}
      {wskazany && (ciagniety ? ciagniety === k.koniec : !doKonca) ? <text x={poLewej ? px - 10 : px + 10} y={py + (k.strona === 'dol' ? -7 : 16)} textAnchor={poLewej ? 'end' : 'start'}>{tekst}</text> : null}
    </g>
  );
}

function Brakuje({ n, x, y, szerokosc }: { n: { x: number; ile: number; M: number; znak: number }; x: (m: number) => number; y: Skala; szerokosc: number }) {
  const tekst = `brakuje ${zJednostka(n.ile, 'moment')}`;
  const pol = szerokoscTekstu(tekst, PISMO) / 2 + 4;
  return <text className={css.brakuje} x={Math.min(Math.max(x(n.x), pol), szerokosc - pol)} y={y(n.M) + (n.znak > 0 ? 16 : -6)}>{tekst}</text>;
}
