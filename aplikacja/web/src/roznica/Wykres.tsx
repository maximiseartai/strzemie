/** Dwa rachunki na jednej belce: Strzemię i cudzy wynik. Włączony powód przesuwa linię Strzemienia na przerywaną. */
import { useMemo } from 'react';
import type { CudzaLiczba, CudzeSily, Krzywa, Rachunek, WielkoscWyniku } from '@strzemie/silnik';
import { zapis } from '../format.ts';
import { utworzOsX } from '../os-x.ts';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { stronaPodpory, znakPodpory, znakPrzegubu } from '../schemat/symbole.ts';
import { PISMO, rozsun, szerokoscTekstu } from '../ui/etykiety.ts';
import { linia, pole } from '../wykresy/sciezki.ts';
import { jednostkaWyniku, zapisWyniku } from './slowa.ts';
import { useMorf } from './useMorf.ts';
import css from './roznica.module.css';
import { element, wymagane } from '@strzemie/silnik/krotki';

const TYTUL: Record<WielkoscWyniku, string> = {
  M: 'Moment zginający', V: 'Siła poprzeczna', R: 'Siła poprzeczna', As: 'Potrzebne pręty', MRd: 'Nośność na zginanie', ugiecie: 'Ugięcie', rysa: 'Szerokość rys',
};
/** Moment rysuje się po stronie, którą rozciąga, a siłę poprzeczną w górę. */
const W_DOL: Record<WielkoscWyniku, 1 | -1> = { M: 1, V: -1, R: -1, As: 1, MRd: 1, ugiecie: 1, rysa: 1 };
const [MARGINES_GORA, MARGINES_DOL] = [44, 60];
const BELKA = 10;

export interface Punkt {
  liczba: CudzaLiczba;
  /** Wartość ze znakiem Strzemienia, w jego jednostce. */
  cudza: number;
  wlasna: number;
  /** Przez ile trzeba podzielić cudzą liczbę, gdy włączony powód to inna jednostka albo przecinek. */
  razy: number;
}

interface Props {
  rachunek: Rachunek;
  wielkosc: WielkoscWyniku;
  strzemie: Krzywa;
  /** Dokąd włączone powody przesunęły linię Strzemienia. null = nic nie jest włączone. */
  przesunieta?: Krzywa | null;
  /** Rachunek z wybranym powodem. null = nie ma powodu, który by pasował. */
  cudza: Krzywa | null;
  /** Prawdziwy cudzy wykres, gdy ktoś wkleił całą tabelę. */
  tabela: CudzeSily | null;
  punkty: readonly Punkt[];
  /** Działają wszystkie powody, więc linia Strzemienia leży na cudzej. */
  wlaczony: boolean;
  nazwaPowodu: string;
  nazwaStrzemienia?: string;
  /** Wykres idzie za suwakiem, więc zmienia się w tej samej klatce. */
  bezRuchu?: boolean;
  /** Liczby przy linii Strzemienia, gdy nie ma cudzych. `wzor` to wartość przerywanej w tym samym miejscu. */
  podpisy?: readonly { x: number; wartosc: number; wzor: number | null }[];
}

export default function Wykres({ rachunek, wielkosc, strzemie: swoja, przesunieta = null, cudza: obca, tabela, punkty, wlaczony, nazwaPowodu, nazwaStrzemienia = 'Strzemię', bezRuchu = false, podpisy = [] }: Props) {
  const [ramka, szerokosc] = useSzerokosc(900);
  const waski = szerokosc < 560;
  const wysokosc = waski ? 260 : Math.min(420, Math.max(300, szerokosc * 0.42));
  const { projekt: { belka }, x } = rachunek;
  const os = utworzOsX(belka.dlugosc, szerokosc);
  const znak = W_DOL[wielkosc];
  const [strzemie, cudza] = useMemo(() => [poStronach(swoja), obca && poStronach(obca)], [swoja, obca]);
  const cel = useMemo(() => (przesunieta ? poStronach(przesunieta) : strzemie), [przesunieta, strzemie]);
  const dol = useMorf(useMemo(() => [...cel.dol], [cel]), wielkosc, bezRuchu);
  const gora = useMorf(useMemo(() => [...(cel.gora ?? [])], [cel]), wielkosc, bezRuchu);

  const zTabeli = tabela && wielkosc === 'M' ? tabela : null;
  const zakres = useMemo(() => {
    const krzywe = [strzemie, cel, ...(cudza ? [cudza] : [])].flatMap((k) => [...k.dol, ...(k.gora ?? [])]).concat(zTabeli ? [...zTabeli.Mmin, ...zTabeli.Mmax] : []).filter(Number.isFinite);
    const najdalej = Math.max(...krzywe.map(Math.abs));
    const wszystkie = [...krzywe, ...podpisy.flatMap((p) => [p.wartosc, p.wzor ?? 0]), ...punkty.filter((p) => p.liczba.wielkosc !== 'R' && Math.abs(p.cudza) < 1.8 * najdalej).map((p) => p.cudza)];
    const [a, b] = [Math.min(0, ...wszystkie), Math.max(0, ...wszystkie)];
    return { min: a, max: b > a ? b : a + 1 };
  }, [strzemie, cel, cudza, zTabeli, punkty, podpisy]);
  const [gorna, dolna] = znak === 1 ? [zakres.min, zakres.max] : [zakres.max, zakres.min];
  const skala = (wysokosc - MARGINES_GORA - MARGINES_DOL) / (dolna - gorna);
  const y = (v: number) => MARGINES_GORA + (v - gorna) * skala;
  /** Liczba w złej jednostce leży daleko poza rysunkiem. Kropka staje wtedy na brzegu, a liczba obok mówi resztę. */
  const przytnij = (v: number) => Math.min(Math.max(v, zakres.min - 0.04 * (zakres.max - zakres.min)), zakres.max + 0.04 * (zakres.max - zakres.min));
  const y0 = y(0);
  const px = (v: number) => os.doPx(v);
  /** Tam, gdzie po tej stronie nic się nie dzieje, linia leżałaby na belce, więc jej nie ma. */
  const bezZera = (t: readonly number[]) => Float64Array.from(t, (v, i) => ([t[i - 1] ?? 0, v, t[i + 1] ?? 0].every((w) => Math.abs(w) < 1e-6) ? NaN : v));
  const sciezka = (t: ArrayLike<number>) => linia(x, bezZera(Array.from(t)), px, y);
  const obszar = (t: readonly number[]) => pole(x, Float64Array.from(t), null, px, y);
  const widoczna = (t: readonly number[]) => t.some((v) => Math.abs(v) > 1e-9);
  const cudzaSciezka = zTabeli
    ? [zTabeli.Mmax, ...(zTabeli.Mmin.some((v, i) => v !== zTabeli.Mmax[i]) ? [zTabeli.Mmin] : [])].map((t) => linia(Float64Array.from(zTabeli.x), Float64Array.from(t), px, y))
    : cudza ? [cudza.dol, ...(cudza.gora ? [cudza.gora] : [])].filter((t) => widoczna([...t])).map(sciezka) : [];

  return (
    <figure className={css.wykres}>
      <figcaption>
        <b>{TYTUL[wielkosc]}</b> <span>{jednostkaWyniku(wielkosc)}</span>
        <span className={css.legenda}>
          <span><Probka styl={css.linia} />{nazwaStrzemienia}</span>
          {zTabeli ? <span><Probka styl={css.cudza} />Twoja tabela</span> : cudza ? <span><Probka styl={css.cudza} />{nazwaPowodu}</span> : null}
          {punkty.length > 0 && !zTabeli ? <span><svg width="12" height="12" aria-hidden><circle className={css.punkt} cx="6" cy="6" r="4.5" /></svg>Twój wynik</span> : null}
        </span>
      </figcaption>
      <div ref={ramka}>
        <svg width={szerokosc} height={wysokosc} role="img" aria-label={`${TYTUL[wielkosc]}: ${opisPunktow(punkty)}`} data-wlaczony={wlaczony || undefined}>
          {[dol, gora].filter(widoczna).map((t, i) => <path key={i} className={css.obszar} d={obszar(t)} />)}
          {przesunieta ? [strzemie.dol, ...(strzemie.gora ? [strzemie.gora] : [])].map((t, i) => <path key={i} className={css.slad} d={sciezka(t)} />) : null}
          <rect className={css.belka} x={px(0)} y={y0 - BELKA / 2} width={px(belka.dlugosc) - px(0)} height={BELKA} />
          {belka.podpory.map((p) => {
            const z = znakPodpory(p, { x: px(p.x), yGora: y0 - BELKA / 2, yDol: y0 + BELKA / 2, strona: stronaPodpory(p.x, belka.dlugosc) });
            return <g key={p.id}><path className={css.podloze} d={z.podloze} /><path className={css.kreski} d={z.kreski + z.naBelce} /><path className={css.bryly} d={z.bryly} /></g>;
          })}
          {(belka.przeguby ?? []).map((g) => {
            const z = znakPrzegubu(g, { x: px(g.x), yGora: y0 - BELKA / 2, yDol: y0 + BELKA / 2, skala: 0.8 });
            return <path key={g.id} className={css.bryly} d={z.bryly} />;
          })}
          {[dol, gora].filter(widoczna).map((t, i) => <path key={i} className={css.linia} d={sciezka(t)} />)}
          {cudzaSciezka.map((d, i) => <path key={i} className={css.cudza} d={d} />)}
          {punkty.map((p) => <Porownanie key={`${p.liczba.wielkosc}${p.liczba.miejsce.rodzaj}${p.liczba.miejsce.nr}${p.liczba.miejsce.x ?? ''}`} p={p} rachunek={rachunek} px={px} y={(v) => y(przytnij(v))} szerokosc={szerokosc} waski={waski} wlaczony={wlaczony} biezaca={(m) => wartoscPrzy(x, m.gora ? gora : dol, m.x)} />)}
          {podpisy.map((p) => {
            // Moment, który prawie zniknął, i jego wzorzec stoją przy swoich szczytach, a gdy są blisko, rozsuwają się.
            const { wzor } = p;
            const [a, b] = rozsun([{ srodek: y(p.wartosc), rozmiar: 18 }, { srodek: y(wzor ?? -1e6), rozmiar: 18 }], -1e7, 1e7, 0).map((srodek) => srodek + 4);
            const naSzczycie = wzor === null;

            return (
              <g key={p.x}>
                <text className={css.wlasnaLiczba} data-gruba x={px(p.x) + (naSzczycie ? 0 : 12)} y={naSzczycie ? y(p.wartosc) + 22 : a} textAnchor={naSzczycie ? 'middle' : 'start'}>{zapisWyniku(Math.abs(p.wartosc), wielkosc)}</text>
                {naSzczycie ? null : <text className={css.cudzaLiczba} data-cienka x={px(p.x) + 12} y={b}>{zapisWyniku(Math.abs(wzor), wielkosc)}</text>}
              </g>
            );
          })}
          {belka.podpory.map((p) => <text key={p.id} className={css.litera} x={px(p.x)} y={wysokosc - 6}>{p.id}</text>)}
        </svg>
      </div>
    </figure>
  );
}

/**
 * Po stronie dołu zostaje tylko to, co rozciąga dół, a po stronie góry to, co rozciąga górę. Druga linia obwiedni po tej samej stronie to
 * najmniejszy moment, którego nikt nie wymiaruje, a wygląda jak drugi wykres.
 */
const poStronach = ({ dol, gora }: Krzywa): Krzywa => (gora ? { dol: dol.map((v) => Math.max(v, 0)), gora: gora.map((v) => Math.min(v, 0)) } : { dol, gora });

const Probka = ({ styl }: { styl: string | undefined }) => <svg width="20" height="8" aria-hidden><line x1="0" x2="20" y1="4" y2="4" className={styl} /></svg>;

const opisPunktow = (punkty: readonly Punkt[]): string =>
  (punkty.length === 0 ? 'wykres Strzemienia' : punkty.map((p) => `twój wynik ${zapisWyniku(p.cudza, p.liczba.wielkosc)}, Strzemię ${zapisWyniku(p.wlasna, p.liczba.wielkosc)}`).join('; '));

/** Z tyloma miejscami po przecinku, z iloma ktoś wpisał liczbę. */
const jakWpisano = (v: number, { wielkosc, dokladnosc }: CudzaLiczba): string => `${zapis(v, Math.min(4, Math.max(0, Math.round(-Math.log10(2 * dokladnosc)))))}\u202f${jednostkaWyniku(wielkosc)}`;

function wartoscPrzy(x: Float64Array, t: readonly number[], w: number): number {
  let i = 0;

  while (i < x.length - 1 && element(x, i) < w) i++;

  return t[i] ?? 0;
}

/** Miejsce liczby na belce: podpora albo szczyt momentu w przęśle. */
export function miejsceLiczby(l: CudzaLiczba, r: Rachunek): number {
  const { miejsce } = l;
  if (miejsce.x !== undefined) return miejsce.x;
  if (miejsce.rodzaj === 'podpora') return wymagane(r.podpory[miejsce.nr], 'podpora').x;
  const { od, do: doo } = wymagane(r.podzial.przesla[miejsce.nr], 'przęsło');
  const M = wymagane(r.obwiednia({}), 'obwiednia momentów').Mmax;
  let i = od;
  for (let k = od; k <= doo; k++) if (element(M, k) > element(M, i) * (1 + 1e-9)) i = k;

  return element(r.x, i);
}

/** Kropka z cudzą liczbą i wartość Strzemienia w tym samym miejscu. W wąskim oknie podpisy sąsiednich przęseł zachodziłyby na siebie, więc zostają same liczby, w kolorach z legendy. */
function Porownanie({ p, rachunek, px, y, szerokosc, waski, wlaczony, biezaca }: {
  p: Punkt; rachunek: Rachunek; px: (x: number) => number; y: (v: number) => number; szerokosc: number; waski: boolean; wlaczony: boolean; biezaca: (m: { x: number; gora: boolean }) => number;
}) {
  const w = p.liczba.wielkosc;
  const miejsce = miejsceLiczby(p.liczba, rachunek);
  const cudza = p.cudza / p.razy;
  const wlasna = w === 'R' ? p.wlasna : biezaca({ x: miejsce, gora: p.wlasna < 0 });
  // Reakcja nie leży na wykresie, więc jej liczba stoi pod podporą.
  const xp = px(miejsce);
  const reakcja = w === 'R';
  const [yc, yw] = [y(cudza), y(wlasna)];
  // Obie liczby stoją po zewnętrznej stronie wykresu, dalsza dalej, więc nie leżą na linii.
  const wDol = yc + yw >= 2 * y(0);
  const skraj = reakcja ? y(0) + 26 : wDol ? Math.max(yc, yw) : Math.min(yc, yw);
  const dalej = Math.abs(p.cudza) >= Math.abs(p.wlasna);
  const napisy = [
    { klasa: css.wlasnaLiczba, tekst: `${waski ? '' : 'Strzemię '}${zapisWyniku(p.wlasna, w)}`, rzad: dalej ? 0 : 1 }, { klasa: css.cudzaLiczba, tekst: `${waski ? '' : 'Twój wynik '}${jakWpisano(reakcja ? p.cudza : cudza, p.liczba)}`, rzad: dalej ? 1 : 0 },
  ].filter((_, i) => i === 1 || !wlaczony || reakcja).sort((a, b) => a.rzad - b.rzad);
  const polowa = Math.max(...napisy.map((n) => szerokoscTekstu(n.tekst, PISMO))) / 2;
  const xt = Math.min(Math.max(xp, polowa), szerokosc - polowa);
  return (
    <g>
      {reakcja ? null : <circle className={css.punkt} cx={xp} cy={yc} r={5} />}
      {napisy.map((n, i) => <text key={n.klasa} className={n.klasa} textAnchor="middle" x={xt} y={skraj + (wDol || reakcja ? 22 + 17 * i : -12 - 17 * i)}>{n.tekst}</text>)}
    </g>
  );
}
