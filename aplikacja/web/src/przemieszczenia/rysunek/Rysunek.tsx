/** Części rysunku płaskiego układu. Same niczego nie chwytają: gesty i pola trafienia dokłada ekran, który z nich korzysta. */
import { useMemo } from 'react';
import { bezResztek, najwiekszyModul, wartosc, type ObciazenieUkladu, type Policzony, type Stan, type Uklad } from '@strzemie/uklady';
import {
  lamana, podporaNaEkranie, pretNaEkranie, przedzialyNaRysunku, przegubyUkladu, sciezkaOdksztalcona, sciezkaWykresu, type Punkt, type Rzut, type WielkoscWykresu,
} from './geometria.ts';
import { ilePasmPodSila, nakladyPojazdu, pietroPasma, rysunekObciazenia } from './obciazenia.ts';
import { podpisyWykresu, rozstaw, type PodpisRysunku } from './podpisy.ts';
import css from './rysunek.module.css';
import { zKropka } from '@strzemie/silnik/zapis';
import { wymagane } from '@strzemie/silnik/krotki';

export const Podpis = ({ x, y, tekst, kotwica, mocny = false }: PodpisRysunku & { mocny?: boolean }) => (
  <text className={css.podpis} data-mocny={mocny || undefined} x={x} y={y} textAnchor={kotwica}>{tekst}</text>
);

/** Osie prętów i przeguby. Pręt sztywniejszy od najsłabszego jest grubszy. @param cien układ sprzed odkształcenia, w tle */
export function Schemat({ uklad, rzut, sztywnosci, cien = false }: { uklad: Uklad; rzut: Rzut; sztywnosci?: readonly number[]; cien?: boolean }) {
  const najmniejsza = Math.min(...(sztywnosci ?? [1]));
  return (
    <g pointerEvents="none">
      {uklad.prety.map((p, nr) => {
        const { a, b } = pretNaEkranie(uklad, nr, rzut);
        const grubosc = Math.min(3 * ((sztywnosci?.[nr] ?? 1) / (najmniejsza || 1)) ** (1 / 2), 8);
        return <path key={p.id} className={css.pret} data-cien={cien || undefined} strokeWidth={cien ? 2 : grubosc} d={lamana([a, b])} />;
      })}
    </g>
  );
}

export const Przeguby = ({ uklad, rzut }: { uklad: Uklad; rzut: Rzut }) => (
  <g pointerEvents="none">
    {przegubyUkladu(uklad, rzut).map((p, i) => <circle key={i} className={css.przegub} cx={p.x} cy={p.y} r={p.pret === null ? 4.5 : 3.5} />)}
  </g>
);

/** @param puszczone węzły, w których podpora już nie trzyma, ale jeszcze stoi obok: rysuje się cieniem */
export function Podpory({ uklad, rzut, puszczone }: { uklad: Uklad; rzut: Rzut; puszczone?: ReadonlySet<string> }) {
  return (
    <g pointerEvents="none">
      {uklad.wezly.map(({ id }) => {
        const p = podporaNaEkranie(uklad, id, rzut);
        if (!p) return null;
        return (
          <g key={id} transform={`translate(${zKropka(p.x)} ${zKropka(p.y)}) rotate(${p.obrot})`} data-puszczona={puszczone?.has(id) || undefined} className={css.podporaGrupa}>
            <path className={css.podloze} d={p.znak.podloze} />
            <path className={css.podpora} d={p.znak.kreski + p.znak.naBelce} />
            <path className={css.podpora} d={p.znak.bryly} />
          </g>
        );
      })}
    </g>
  );
}

export function Obciazenia({ uklad, rzut, zapis, pokaz }: { uklad: Uklad; rzut: Rzut; zapis: (v: number, jednostka: string) => string; pokaz?: (o: ObciazenieUkladu) => boolean }) {
  const widoczne = uklad.obciazenia.filter((o) => !pokaz || pokaz(o)).flatMap(nakladyPojazdu);
  const rysunki = widoczne.flatMap((o, i) => rysunekObciazenia(uklad, o, rzut, zapis, pietroPasma(o, widoczne.slice(0, i)) || ilePasmPodSila(uklad, o, widoczne)) ?? []);
  const podpisy = rozstaw(rysunki.flatMap((r) => r.podpis ?? []), rysunki.flatMap((r) => (r.trzon ? [r.trzon] : [])));
  return (
    <g pointerEvents="none">
      {rysunki.map((r) => <g key={r.id}><path className={css.pasmo} d={r.pole} /><path className={css.strzalka} d={r.linie} /><path className={css.grot} d={r.groty} /></g>)}
      {podpisy.map((p) => <Podpis key={`${p.tekst}-${p.x}-${p.y}`} {...p} mocny />)}
    </g>
  );
}

export function Wykres({ wynik, stan, wielkosc, rzut, skala, zapis, znaki = wielkosc !== 'M', kolka }: {
  wynik: Policzony; stan: Stan; wielkosc: WielkoscWykresu; rzut: Rzut;
  /** px na kNm albo kN. */
  skala: number;
  /** Brak = bez liczb. */
  zapis?: (v: number) => string;
  /** Plus i minus w kółku na polu wykresu. */
  znaki?: boolean;
  /** Miejsca zajęte przez coś innego, na przykład numery figur. */
  kolka?: readonly Punkt[];
}) {
  const sciezki = useMemo(() => wynik.model.prety.map((_, nr) => sciezkaWykresu(wynik, stan, nr, wielkosc, rzut, skala)), [wynik, stan, wielkosc, rzut, skala]);
  const podpisy = useMemo(() => (zapis ? podpisyWykresu(wynik, stan, wielkosc, rzut, skala, zapis, kolka) : []), [wynik, stan, wielkosc, rzut, skala, zapis, kolka]);
  return (
    <g pointerEvents="none">
      {sciezki.map((s, nr) => <path key={nr} className={css.pole} d={s.pole} />)}
      {sciezki.map((s, nr) => <path key={nr} className={css.kontur} d={s.kontur} />)}
      {znaki ? <Znaki wynik={wynik} stan={stan} wielkosc={wielkosc} rzut={rzut} skala={skala} /> : null}
      {podpisy.map((p) => <Podpis key={`${p.tekst}-${p.x}-${p.y}`} {...p} />)}
    </g>
  );
}

/** Znak stoi w polu wykresu, w środku każdego pręta, na którym wykres go nie zmienia. */
function Znaki({ wynik, stan, wielkosc, rzut, skala }: { wynik: Policzony; stan: Stan; wielkosc: WielkoscWykresu; rzut: Rzut; skala: number }) {
  return wynik.model.prety.map((_, nr) => {
    const z = znakPreta(wynik, stan, nr, wielkosc, rzut, skala);
    return z ? <g key={nr} transform={`translate(${zKropka(z.x)} ${zKropka(z.y)})`}><circle className={css.kolko} r={7} /><path className={css.znak} d={z.dodatni ? 'M-3.5 0h7M0 -3.5v7' : 'M-3.5 0h7'} /></g> : null;
  });
}

function znakPreta(wynik: Policzony, stan: Stan, nr: number, wielkosc: WielkoscWykresu, rzut: Rzut, skala: number): { x: number; y: number; dodatni: boolean } | null {
  const p = pretNaEkranie(wynik.model.uklad, nr, rzut);
  const srodek = p.L / 2;
  const v = wartoscW(wynik, stan, nr, wielkosc, srodek);
  if (Math.abs(v * skala) < 1 || p.L * rzut.skala < 30) return null;
  const odsun = Math.max(Math.abs(v * skala) / 2, 10) * Math.sign(v) * (wielkosc === 'M' ? 1 : -1);
  return { x: (p.a[0] + p.b[0]) / 2 + p.dol[0] * odsun, y: (p.a[1] + p.b[1]) / 2 + p.dol[1] * odsun, dodatni: v > 0 };
}

function wartoscW(wynik: Policzony, stan: Stan, nr: number, wielkosc: WielkoscWykresu, x: number): number {
  const q = wymagane(przedzialyNaRysunku(wynik, stan, nr, wielkosc).findLast((r) => r.od <= x + 1e-9), 'przedział');
  return wartosc(q.a, x - q.od);
}

/** Siły w kratownicy: rozciąganie i ściskanie kolorem, wielkość grubością, a liczba przy pręcie. Zerowe pręty są cienkie. @param czynny wskazany pręt */
export function SilyWPretach({ wynik, stan, rzut, zapis, czynny = null, onWskaz }: {
  wynik: Policzony; stan: Stan; rzut: Rzut; zapis: (v: number) => string; czynny?: number | null; onWskaz?: (nr: number | null) => void;
}) {
  const sily = wynik.model.prety.map((p) => wartoscW(wynik, stan, p.nr, 'N', p.L / 2));
  const najwieksza = najwiekszyModul(sily);
  const zero = (v: number) => bezResztek(v, najwieksza) === 0;
  const podpisy = rozstaw(wynik.model.prety.flatMap((p, nr) => {
    if (zero(wymagane(sily[nr], 'siły pręta'))) return [];
    const q = pretNaEkranie(wynik.model.uklad, nr, rzut);
    return [{ podpis: { x: (q.a[0] + q.b[0]) / 2, y: (q.a[1] + q.b[1]) / 2 + 4.5, tekst: zapis(wymagane(sily[nr], 'siły pręta')), kotwica: 'middle' as const }, kierunek: q.wzdluz }];
  }));
  return (
    <g>
      {wynik.model.prety.map((p, nr) => {
        const q = pretNaEkranie(wynik.model.uklad, nr, rzut);
        const v = wymagane(sily[nr], 'siły pręta');
        return (
          <path
            key={p.dane.id} className={css.silaPreta} data-znak={zero(v) ? undefined : v > 0 ? 'rozciaganie' : 'sciskanie'} data-czynny={nr === czynny || undefined} strokeWidth={zero(v) ? 1.5 : 2.5 + (5 * Math.abs(v)) / najwieksza} d={lamana([q.a, q.b])}
            {...(onWskaz ? { onPointerEnter: () => onWskaz(nr), onPointerLeave: () => onWskaz(null) } : { pointerEvents: 'none' })}
          />
        );
      })}
      {podpisy.map((p) => <Podpis key={`${p.tekst}-${p.x}-${p.y}`} {...p} mocny />)}
    </g>
  );
}

/** Krotności sztywności przy prętach, które mają inną niż porównawcza. */
export function Sztywnosci({ uklad, rzut, krotnosci, zapis }: { uklad: Uklad; rzut: Rzut; krotnosci: readonly number[]; zapis: (k: number, nr: number) => string }) {
  if (krotnosci.every((k) => Math.abs(k - 1) < 1e-6)) return null;
  return (
    <g pointerEvents="none">
      {uklad.prety.map((p, nr) => {
        const q = pretNaEkranie(uklad, nr, rzut);
        // Obciążenie leży zwykle na górze, więc sztywność stoi pod prętem, w jednej trzeciej długości.
        const [x, y] = [q.a[0] + (q.b[0] - q.a[0]) / 3 + q.dol[0] * 14, q.a[1] + (q.b[1] - q.a[1]) / 3 + q.dol[1] * 14];
        const pionowy = Math.abs(q.wzdluz[1]) > 0.5;
        return <text key={p.id} className={css.nazwa} x={x} y={y + 4} textAnchor={pionowy ? (q.dol[0] > 0 ? 'start' : 'end') : 'middle'}>{zapis(wymagane(krotnosci[nr], 'krotność'), nr)}</text>;
      })}
    </g>
  );
}

/** Układ po odkształceniu, tyle razy większym, ile mówi `powiekszenie`. */
export const Odksztalcona = ({ wynik, stan, rzut, powiekszenie, cienka = false }: { wynik: Policzony; stan: Stan; rzut: Rzut; powiekszenie: number; cienka?: boolean }) => (
  <path pointerEvents="none" className={css.odksztalcona} data-cienka={cienka || undefined} d={wynik.model.prety.map((_, nr) => sciezkaOdksztalcona(wynik, stan, nr, rzut, powiekszenie)).join('')} />
);

/** Łańcuch wymiarów pod konstrukcją i z prawej strony, jak na kartce. @param odstep od skrajnych węzłów, px */
export function Wymiary({ uklad, rzut, odstep, zapis, bezWysokosci = false }: { uklad: Uklad; rzut: Rzut; odstep: { dol: number; prawo: number }; zapis: (v: number) => string; bezWysokosci?: boolean }) {
  const rozne = (t: number[]) => t.sort((a, b) => a - b).filter((v, i) => i === 0 || v - wymagane(t[i - 1], 'wartość') > 1e-3);
  const xs = rozne(uklad.wezly.map((w) => w.x));
  const ys = rozne(uklad.wezly.map((w) => w.y));
  const pionowe = bezWysokosci ? [] : ys;
  const [prawo, dol] = [rzut.px(wymagane(xs.at(-1), 'położenie'), 0)[0] + odstep.prawo, rzut.px(0, wymagane(ys[0], 'rzędna'))[1] + odstep.dol];
  const kreska = (x: number, y: number) => `M${x - 4} ${y + 4}L${x + 4} ${y - 4}`;
  return (
    <g pointerEvents="none" className={css.wymiary}>
      {xs.length > 1 ? <path d={`M${rzut.px(wymagane(xs[0], 'położenie'), 0)[0] - 6} ${dol}H${rzut.px(wymagane(xs.at(-1), 'położenie'), 0)[0] + 6}${xs.map((x) => kreska(rzut.px(x, 0)[0], dol)).join('')}`} /> : null}
      {xs.slice(1).map((x, i) => <text key={x} x={(rzut.px(x, 0)[0] + rzut.px(wymagane(xs[i], 'położenie'), 0)[0]) / 2} y={dol - 5} textAnchor="middle">{zapis(x - wymagane(xs[i], 'położenie'))}</text>)}
      {pionowe.length > 1 ? <path d={`M${prawo} ${rzut.px(0, wymagane(ys[0], 'rzędna'))[1] + 6}V${rzut.px(0, wymagane(ys.at(-1), 'rzędna'))[1] - 6}${ys.map((y) => kreska(prawo, rzut.px(0, y)[1])).join('')}`} /> : null}
      {pionowe.slice(1).map((y, i) => {
        const srodek = (rzut.px(0, y)[1] + rzut.px(0, wymagane(ys[i], 'rzędna'))[1]) / 2;
        return <text key={y} x={prawo + 7} y={srodek + 4} textAnchor="start">{zapis(y - wymagane(ys[i], 'rzędna'))}</text>;
      })}
    </g>
  );
}

/** Nazwy węzłów. Stoją po stronie, po której nie ma pręta. */
export function Nazwy({ uklad, rzut, pomin }: { uklad: Uklad; rzut: Rzut; pomin?: ReadonlySet<string> }) {
  return (
    <g pointerEvents="none">
      {uklad.wezly.filter((w) => !pomin?.has(w.id)).map((w) => {
        const [x, y] = rzut.px(w.x, w.y);
        const kierunki = uklad.prety.flatMap((p, nr) => {
          const q = pretNaEkranie(uklad, nr, rzut);
          return p.od === w.id ? [q.wzdluz] : p.do === w.id ? [[-q.wzdluz[0], -q.wzdluz[1]] as const] : [];
        });
        const wolny = ([[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]] as const).map((d) => ({ d, blisko: Math.max(-1, ...kierunki.map((k) => k[0] * d[0] + k[1] * d[1])) })).reduce((a, b) => (b.blisko < a.blisko - 1e-6 ? b : a));
        return <text key={w.id} className={css.nazwa} x={x + wolny.d[0] * 17} y={y + wolny.d[1] * 17 + 4} textAnchor="middle">{w.id}</text>;
      })}
    </g>
  );
}
