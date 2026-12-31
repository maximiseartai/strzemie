import type { Kratownica, PoliczonaKratownica, Powierzchnia, Punkt } from '@strzemie/powierzchnie';
import { zapisKrotko, zKropka } from '@strzemie/silnik/zapis';
import { zapis } from '../../format.ts';
import type { Marginesy } from '../../kamera/prawo.ts';
import { KIERUNKI_KAMERY, type Px } from '../../kamera/rzut.ts';
import type { WynikPlyty, WynikTarczy } from '@strzemie/edycja/powierzchnia-wynik';
import { obszar } from '@strzemie/edycja/powierzchnia';
import { naroza } from '../../powierzchnia/otwory.ts';
import { Krata, Obciazenia, Podpory, Prety, Wymiary, zTablicy } from '../../powierzchnia/Nakladka.tsx';
import { naEkran, type NaEkran } from '../../powierzchnia/przestrzen.ts';
import { rozmiesc, type Pole } from '../../powierzchnia/rozmieszczenie.ts';
import cssPowierzchni from '../../powierzchnia/powierzchnia.module.css';
import cssRysunku from '../../uklad/rysunek.module.css';
import cssRamy from '../rama/rama.module.css';
import { wartosciObciazen } from '../podpisy.ts';
import { izolinia, poziomy } from './izolinie.ts';
import { kadrNaKartce } from './kadr.ts';
import css from './powierzchnia.module.css';

export type WielkoscPlyty = 'ugiecie' | 'Mx' | 'My' | 'Mxy';

export type Warstwa =
  | { readonly co: 'ksztalt' }
  | { readonly co: 'nitki'; readonly w: WynikTarczy }
  | { readonly co: 'kratownica'; readonly k: Kratownica; readonly wynik: PoliczonaKratownica }
  | { readonly co: 'izolinie'; readonly w: WynikPlyty; readonly wielkosc: WielkoscPlyty }
  | { readonly co: 'prety'; readonly w: WynikPlyty; readonly strona: 'dol' | 'gora' };

interface Props {
  readonly p: Powierzchnia;
  readonly warstwa: Warstwa;
  readonly szer: number;
  readonly najwyzej: number;
  readonly opis: string;
}

const Z_WYMIARAMI: Marginesy = { lewo: 64, prawo: 48, gora: 76, dol: 104 };

const BEZ_WYMIAROW: Marginesy = { lewo: 44, prawo: 44, gora: 20, dol: 44 };

const BRZEG_PX = 4;

const WIDOK = { tarcza: KIERUNKI_KAMERY.bok, plyta: KIERUNKI_KAMERY.gora } as const;

const lamana = (n: readonly Px[]): string => `M${n.map(([x, y]) => `${zKropka(x)} ${zKropka(y)}`).join('L')}Z`;

const zakresY = (rogi: readonly Px[], pola: readonly Pole[]): readonly [number, number] => [
  Math.min(...rogi.map((q) => q[1]), ...pola.map((q) => q.y0)) - BRZEG_PX, Math.max(...rogi.map((q) => q[1]), ...pola.map((q) => q.y1)) + BRZEG_PX,
];

export function RysunekPowierzchni({ p, warstwa, szer, najwyzej, opis }: Props) {
  const zWymiarami = warstwa.co === 'ksztalt';
  const k = kadrNaKartce(p, WIDOK[p.praca], { szer, wys: najwyzej }, zWymiarami ? Z_WYMIARAMI : BEZ_WYMIAROW);
  const E = naEkran(p, k);
  const r = rozmiesc(p, k, true, null);
  const rogi = p.obrys.map((q) => E(q));
  const wartosci = zWymiarami ? wartosciObciazen(r) : [];
  const numery = r.podpory.map((v, i) => ({ id: v.id, nr: i + 1, miejsce: zWymiarami && p.praca === 'plyta' ? wGlab(v.podpis, rogi) : v.podpis }));
  const napisy = [...wartosci.map((q): Px => [q.x, q.y]), ...numery.map((q): Px => [q.miejsce[0], q.miejsce[1] + 4])].map(([x, y]): Pole => ({ x0: x, x1: x, y0: y - 14, y1: y + 6 }));
  const [y0, y1] = zakresY(rogi, [...r.podpory.map((q) => q.pole), ...napisy, ...(zWymiarami ? [...r.obciazenia.flatMap((q) => (q.cienkie || q.grube ? [q.pole] : [])), ...r.podpisy.map((q) => q.pole)] : [])]);
  const ksztalt = [p.obrys, ...p.otwory.map(naroza)].map((n) => lamana(n.map((q) => E(q)))).join('');

  return (
    <svg className={`${cssRysunku.nakladka} ${cssRamy.rysunek}`} width={szer} height={Math.ceil(y1 - y0)} viewBox={`0 ${Math.floor(y0)} ${szer} ${Math.ceil(y1 - y0)}`} role="img" aria-label={opis}>
      <path className={css.beton} d={ksztalt} fillRule="evenodd" />
      {warstwa.co === 'nitki' ? warstwa.w.nitki.map((q, i) => <path key={i} className={cssPowierzchni.nitka} d={zTablicy(q.punkty, E)} />) : null}
      {warstwa.co === 'izolinie' ? <Izolinie {...warstwa} E={E} /> : null}
      {warstwa.co === 'prety' ? <><Prety p={p} w={warstwa.w} E={E} strona={warstwa.strona} co="kreski" /><path className={css.otwory} d={p.otwory.map((o) => lamana(naroza(o).map((q) => E(q)))).join('')} /><Prety p={p} w={warstwa.w} E={E} strona={warstwa.strona} co="napisy" /></> : null}
      <Podpory p={p} r={r} w={null} plynie={false} telefon zaznaczone={null} wskazane={null} ukosem={false} szer={szer} />
      {warstwa.co === 'kratownica' ? <><Krata k={warstwa.k} wynik={warstwa.wynik} srednica={p.zbrojenie.srednica} E={E} telefon={false} zaznaczone={null} wskazane={null} /><NazwyWezlow k={warstwa.k} E={E} /></> : null}
      {zWymiarami ? <><Wymiary r={r} /><Obciazenia r={r} zaznaczone={null} wskazane={null} /><Litery p={p} E={E} /></> : null}
      {zWymiarami ? r.podpisy.map((q) => (q.cel.co === 'wartosc' ? null : <text key={q.klucz} className={cssRysunku.wymiar} x={q.x} y={q.y} textAnchor={q.kotwica}>{q.tekst}</text>)) : null}
      {wartosci.map((q) => <text key={q.klucz} className={cssRysunku.wartosc} x={q.x} y={q.y} textAnchor={q.kotwica}>{q.tekst}</text>)}
      {numery.map((q) => <text key={q.id} className={cssRamy.nazwaPreta} x={q.miejsce[0]} y={q.miejsce[1] + 4} textAnchor="middle">{q.nr}</text>)}
    </svg>
  );
}

const NUMER_W_GLAB_PX = 42;

function wGlab([x, y]: Px, rogi: readonly Px[]): Px {
  const [sx, sy] = [(Math.min(...rogi.map((q) => q[0])) + Math.max(...rogi.map((q) => q[0]))) / 2, (Math.min(...rogi.map((q) => q[1])) + Math.max(...rogi.map((q) => q[1]))) / 2];
  const l = Math.hypot(sx - x, sy - y) || 1;

  return [x + ((sx - x) / l) * NUMER_W_GLAB_PX, y + ((sy - y) / l) * NUMER_W_GLAB_PX];
}

const LITERA_OD_ROGU_PX = 15;

function Litery({ p, E }: { p: Powierzchnia; E: NaEkran }) {
  const c = obszar(p.obrys);
  const [sx, sy] = E({ x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1) / 2 });

  return p.obrys.map((q) => {
    const [x, y] = E(q);

    return <text key={q.id} className={cssRamy.litera} x={x + Math.sign(sx - x) * LITERA_OD_ROGU_PX} y={y + Math.sign(sy - y) * LITERA_OD_ROGU_PX + 4} textAnchor="middle">{q.id}</text>;
  });
}

const NazwyWezlow = ({ k, E }: { k: Kratownica; E: NaEkran }) => k.wezly.map((v) => {
  const [x, y] = E(v);

  return <text key={v.id} className={cssRamy.litera} x={x + 10} y={y - 8}>{v.id}</text>;
});

const ILE_POZIOMOW = 6;

const SZUM = 0.02;

const MIEDZY_LICZBAMI_PX = 26;

const LICZBA_OD_BRZEGU_PX = 14;

const KIERUNKI_LICZB = [0.7, 2.4, 3.9, 5.5] as const;

const WARTOSC = {
  ugiecie: { zTablicy: (w: WynikPlyty) => (i: number) => 1000 * w.ruch[3 * i]!, miejsca: 1 },
  Mx: { zTablicy: (w: WynikPlyty) => (i: number) => w.momenty[3 * i]!, miejsca: 1 },
  My: { zTablicy: (w: WynikPlyty) => (i: number) => w.momenty[3 * i + 1]!, miejsca: 1 },
  Mxy: { zTablicy: (w: WynikPlyty) => (i: number) => w.momenty[3 * i + 2]!, miejsca: 1 },
} as const satisfies Record<WielkoscPlyty, { zTablicy: (w: WynikPlyty) => (i: number) => number; miejsca: number }>;

interface Skrajne {
  readonly najwiecej: number;
  readonly najmniej: number;
  readonly max: Punkt;
  readonly min: Punkt;
}

export function skrajne(w: WynikPlyty, wielkosc: WielkoscPlyty): Skrajne {
  const wartosc = WARTOSC[wielkosc].zTablicy(w);
  let [max, min] = [0, 0];

  for (let i = 1; i < w.siatka.wierzcholki; i++) {
    if (wartosc(i) > wartosc(max)) max = i;

    if (wartosc(i) < wartosc(min)) min = i;
  }

  const punkt = (i: number): Punkt => ({ x: w.siatka.x[i]!, y: w.siatka.y[i]! });

  return { najwiecej: wartosc(max), najmniej: wartosc(min), max: punkt(max), min: punkt(min) };
}

const roznicaKatow = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

function Izolinie({ w, wielkosc, E }: { w: WynikPlyty; wielkosc: WielkoscPlyty; E: NaEkran }) {
  const wartosc = WARTOSC[wielkosc].zTablicy(w);
  const { najwiecej, najmniej, max, min } = skrajne(w, wielkosc);
  const naj = Math.max(Math.abs(najwiecej), Math.abs(najmniej));
  const srodek = E(max);
  const zajete: Px[] = [srodek, E(min)];
  const c = obszar(w.dokument.obrys);
  const [lewyDol, prawaGora] = [E({ x: c.x0, y: c.y0 }), E({ x: c.x1, y: c.y1 })];
  const rogi: Pole = { x0: lewyDol[0] + LICZBA_OD_BRZEGU_PX, x1: prawaGora[0] - LICZBA_OD_BRZEGU_PX, y0: prawaGora[1] + LICZBA_OD_BRZEGU_PX, y1: lewyDol[1] - LICZBA_OD_BRZEGU_PX };

  const zmieniaZnak = Math.min(najwiecej, -najmniej) > SZUM * naj;

  const linie = poziomy(najmniej, najwiecej, ILE_POZIOMOW).filter((v) => zmieniaZnak || Math.abs(v) > SZUM * naj).map((poziom) => {
    const lamane = izolinia(w.siatka, wartosc, poziom).map((l) => l.map((q) => E(q)));
    const naLiczbe = lamane.flat().filter((q) => rogi.x0 < q[0] && q[0] < rogi.x1 && rogi.y0 < q[1] && q[1] < rogi.y1);

    const wKierunku = KIERUNKI_LICZB.flatMap((kat) => {
      const najblizej = naLiczbe.toSorted((a, b) => roznicaKatow(Math.atan2(a[1] - srodek[1], a[0] - srodek[0]), kat) - roznicaKatow(Math.atan2(b[1] - srodek[1], b[0] - srodek[0]), kat))[0];

      return najblizej ? [najblizej] : [];
    });

    const miejsce = wKierunku.find((q) => zajete.every((z) => Math.hypot(z[0] - q[0], z[1] - q[1]) > MIEDZY_LICZBAMI_PX));

    if (miejsce) zajete.push(miejsce);

    return { poziom, miejsce, d: lamane.map((l) => `M${l.map(([x, y]) => `${zKropka(x)} ${zKropka(y)}`).join('L')}`).join('') };
  });

  const szczyty = [{ q: max, v: najwiecej }, { q: min, v: najmniej }].filter(({ v }) => Math.abs(v) > 0.05 * naj);

  return (
    <>
      {linie.map((l) => <path key={l.poziom} className={css.izolinia} data-ujemna={l.poziom < 0 || undefined} data-zero={Math.abs(l.poziom) < 1e-9 || undefined} d={l.d} />)}
      {linie.map((l) => (l.miejsce ? <text key={l.poziom} className={cssRysunku.rzedna} x={l.miejsce[0]} y={l.miejsce[1] + 4} textAnchor="middle">{zapisKrotko(l.poziom)}</text> : null))}
      {szczyty.map(({ q, v }) => <g key={v}><circle className={cssPowierzchni.punkt} cx={E(q)[0]} cy={E(q)[1]} r={2.5} /><text className={cssPowierzchni.wynik} x={E(q)[0]} y={E(q)[1] - 8} textAnchor="middle">{zapis(v, WARTOSC[wielkosc].miejsca)}</text></g>)}
    </>
  );
}
