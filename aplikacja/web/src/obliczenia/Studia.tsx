/** To, co oddaje się w projekcie na studiach: reakcje z równowagi i wzory na siły w przedziałach. Wymiarowanie jest w `Wymiarowanie.tsx`. */
import { useMemo } from 'react';
import { GraduationCap } from 'lucide-react';
import { silyWPrzedzialach, trzyma, ukladKrokami, wzorPrzedzialu, type Przedzial, type WynikAnalizy } from '@strzemie/silnik';
import { liczba, zJednostka } from '../format.ts';
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { Pojecie } from './Pojecie.tsx';
import { Kroki, Tok } from './Slad.tsx';
import { Symbol } from './Tekst.tsx';
import { Wzor } from './Wzor.tsx';
import css from './studia.module.css';

export type Policzona = Extract<WynikAnalizy, { ok: true }>;
export interface Props {
  wynik: Policzona;
  /** Wyniki zakryte do odgadnięcia, wspólne dla całej strony. */
  nauka: boolean;
  onNauka: (tak: boolean) => void;
}

export const KrokPoKroku = ({ nauka, onNauka }: Pick<Props, 'nauka' | 'onNauka'>) => (
  <Przyciski><Przycisk znak={GraduationCap} aria-pressed={nauka} onClick={() => onNauka(!nauka)}>Krok po kroku</Przycisk></Przyciski>
);

/** Bez tego nie wiadomo, dlaczego liczby są mniejsze niż w warunkach obok. */
const JAK_POLOZONE = 'Obciążenia jak położone, bez współczynników.';

export function Uklad({ wynik: { model, analiza }, nauka, onNauka }: Props) {
  const { teraz } = analiza.reakcje;
  const u = useMemo(() => ukladKrokami(model, teraz), [model, teraz]);
  const { podpory } = model.projekt.belka;
  return (
    <div className={css.czesc}>
      <p className={css.stan}>{JAK_POLOZONE}</p>
      {u.kroki.length > 0 ? (
        <>
          <KrokPoKroku nauka={nauka} onNauka={onNauka} />
          <Tok kroki={[u.wyznaczalnosc, ...u.kroki]} nauka={nauka} />
          {u.metoda ? <p>{u.metoda}</p> : null}
        </>
      ) : (
        <>
          <Kroki kroki={[u.wyznaczalnosc]} odsloniete={1} />
          <p>{u.metoda}</p>
          <dl className={css.dane}>
            {podpory.flatMap((p, i) => [
              ...(trzyma(p.wiezy.pion) ? [{ symbol: `R_${p.id}`, nazwa: `Reakcja ${p.id}`, opis: 'Siła, którą podpora podpiera belkę. Dodatnia w górę.', tekst: zJednostka(teraz[i]!.R, 'sila') }] : []),
              ...(trzyma(p.wiezy.obrot) ? [{ symbol: `M_${p.id}`, nazwa: `Moment podpory ${p.id}`, opis: 'Moment, którym podpora nie daje się belce obrócić. Dodatni zgodnie z ruchem wskazówek zegara.', tekst: zJednostka(teraz[i]!.M, 'moment') }] : []),
            ]).map((d) => <Dana key={d.symbol} {...d} />)}
          </dl>
        </>
      )}
      <h4 className={css.podtytul}>Sprawdzenie równowagi</h4>
      <Kroki kroki={u.sprawdzenie} odsloniete={u.sprawdzenie.length} />
    </div>
  );
}

export const Dana = ({ symbol, nazwa, opis, tekst }: { symbol: string; nazwa: string; opis?: string; tekst: string }) => (
  <div><dt><Pojecie tytul={nazwa} tresc={opis}><Symbol>{symbol}</Symbol></Pojecie></dt><dd>{tekst}</dd></div>
);

export function Przedzialy({ wynik: { model, analiza } }: { wynik: Policzona }) {
  const { teraz } = analiza.reakcje;
  const przedzialy = useMemo(() => silyWPrzedzialach(model, teraz), [model, teraz]);
  return (
    <div className={css.czesc}>
      <p className={css.stan}>{JAK_POLOZONE}</p>
      <ol className={css.przedzialy}>{przedzialy.map((p, i) => <PrzedzialBelki key={p.od} p={p} granice={[naGranicy(przedzialy[i - 1], p), naGranicy(p, przedzialy[i + 1])]} />)}</ol>
    </div>
  );
}

const wartosc = (p: Przedzial, a: readonly number[], x: number) => a.reduceRight((s, v) => s * (x - p.od) + v, 0);

/** Czy moment ma ekstremum tam, gdzie stykają się dwa przedziały: siła poprzeczna zmienia tam znak, na przykład skokiem pod siłą. */
function naGranicy(a: Przedzial | undefined, b: Przedzial | undefined): boolean {
  if (!a || !b) return false;
  const [Va, Vb, skokM] = [wartosc(a, a.V, a.do), b.V[0]!, b.M[0]! - wartosc(a, a.M, a.do)];
  const zero = (v: number) => Math.abs(v) < 1e-6;
  return zero(skokM) && ((Va * Vb < 0 && !zero(Va) && !zero(Vb)) || zero(Va) !== zero(Vb) || (zero(Va) && a.V[1]! * b.V[1]! > 0));
}

/** Wartości na brzegach i w środku tam, gdzie siła poprzeczna albo nachylenie momentu jest zerem. */
function wierszePrzedzialu(p: Przedzial, [lewa, prawa]: readonly [boolean, boolean]): { x: number; V: number; M: number; ekstremum: boolean }[] {
  const srodek = [...new Set([...p.zeraV, ...p.ekstrema.map((e) => e.x)])].sort((a, b) => a - b);
  return [p.od, ...srodek, p.do].map((x) => ({
    x, V: wartosc(p, p.V, x), M: wartosc(p, p.M, x), ekstremum: x === p.od ? lewa : x === p.do ? prawa : p.ekstrema.some((e) => e.x === x),
  }));
}

function PrzedzialBelki({ p, granice }: { p: Przedzial; granice: readonly [boolean, boolean] }) {
  return (
    <li className={css.przedzial}>
      <h4>{liczba(p.od, 'polozenie')} ≤ x ≤ {zJednostka(p.do, 'polozenie')}</h4>
      <div className={css.wzory}>
        <Wzor tex={`V(x) = ${wzorPrzedzialu(p, 'V')}`} />
        <Wzor tex={`M(x) = ${wzorPrzedzialu(p, 'M')}`} />
      </div>
      <table className={css.wartosci}>
        <thead>
          <tr>
            <th scope="col"><Pojecie tytul="Położenie x" tresc="Odległość od lewego końca belki.">x</Pojecie> <span>m</span></th>
            <th scope="col"><Pojecie tytul="Siła poprzeczna V" tresc="Suma sił na lewo od tego miejsca. Dodatnia, gdy pcha lewą część belki w górę.">V</Pojecie> <span>kN</span></th>
            <th scope="col"><Pojecie tytul="Moment zginający M" tresc="Suma momentów sił na lewo od tego miejsca. Dodatni, gdy rozciąga dół belki. Największy albo najmniejszy jest tam, gdzie V przechodzi przez zero.">M</Pojecie> <span>kNm</span></th>
          </tr>
        </thead>
        <tbody>
          {wierszePrzedzialu(p, granice).map((w) => (
            <tr key={w.x} data-ekstremum={w.ekstremum || undefined}>
              <th scope="row">{liczba(w.x, 'polozenie')}{w.ekstremum ? <span className="tylko-czytnik">, ekstremum momentu</span> : null}</th>
              <td>{liczba(w.V, 'sila')}</td><td>{liczba(w.M, 'moment')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </li>
  );
}
