import type { ObciazenieUkladu, Uklad } from '@strzemie/uklady';
import { wartosciObciazen } from '../podpisy.ts';
import { PISMO, rozstawPodpisy, szerokoscTekstu, type PodpisWMiejscu } from '../../ui/etykiety.ts';
import { KIERUNKI_KAMERY, type Kamera, type Px } from '../../kamera/rzut.ts';
import { jestPrzegubem, wWezle } from '@strzemie/edycja/uklad';
import { Obciazenia, Podpory } from '../../uklad/Nakladka.tsx';
import { przegubyPretow } from '../../uklad/przeguby.ts';
import { kadruj, obrysRysunku, rozmiesc, type Rozmieszczenie } from '../../uklad/rozmieszczenie.ts';
import { obwiedniaPretow, wykresPretow, type WykresNaPrecie } from '../../uklad/wykres.ts';
import type { Obliczona, Wielkosc } from '../../uklad/wynik.ts';
import cssRysunku from '../../uklad/rysunek.module.css';
import cssWykresow from '../../uklad/wykresy.module.css';
import css from './rama.module.css';

export type Wskazany = { readonly pret: string } | { readonly wezel: string };

export type Warstwa =
  | { readonly co: 'plan'; readonly nazwyPretow: ReadonlyMap<string, string>; readonly wskazany?: Wskazany }
  | { readonly co: 'obciazenia' }
  | { readonly co: 'silyPretow'; readonly wartosci: ReadonlyMap<string, string> }
  | { readonly co: 'wykres'; readonly wielkosc: Wielkosc; readonly w: Obliczona; readonly rzednaPx: number; readonly liczby: 'najwieksza' | 'wszystkie' };

interface Props {
  readonly u: Uklad;
  readonly warstwa: Warstwa;
  readonly szer: number;
  readonly najwyzej: number;
  readonly opis: string;
}

const BEZ_OBCIAZEN: ObciazenieUkladu[] = [];

const stoiWJednejPlaszczyznie = ({ wezly }: Uklad): boolean => wezly.every((w) => Math.abs(w.z - wezly[0]!.z) < 1e-6);

export const stronaRysunku = (u: Uklad): Pick<Kamera, 'az' | 'el'> => (stoiWJednejPlaszczyznie(u) ? KIERUNKI_KAMERY.bok : KIERUNKI_KAMERY.start);

const ZAPAS_NA_WYKRES_PX = 20;

const BRZEG_PX = 3;

const NAD_GROTEM_PX = 5;

export function RysunekRamy({ u, warstwa, szer, najwyzej, opis }: Props) {
  const naRysunku: Uklad = warstwa.co === 'obciazenia' ? u : { ...u, obciazenia: BEZ_OBCIAZEN };
  const nalozone = warstwa.co === 'wykres' ? warstwa.rzednaPx + ZAPAS_NA_WYKRES_PX : 0;
  const zWymiarami = warstwa.co === 'plan';
  const k = kadruj(naRysunku, { szer, wys: najwyzej }, stronaRysunku(u), { telefon: true, nalozone, zWymiarami });
  const r = rozmiesc(naRysunku, k, true);
  const wykresy = warstwa.co === 'wykres' ? wykresyPretow(u, k, warstwa) : [];
  const wartosci = warstwa.co === 'obciazenia' ? wartosciObciazen(r, NAD_GROTEM_PX) : [];
  const { y0, y1 } = zPodpisami(zWykresami(obrysRysunku(naRysunku, k, true, 0, zWymiarami), wykresy), wartosci);
  const wys = Math.ceil(y1 - y0) + 2 * BRZEG_PX;

  return (
    <svg className={`${cssRysunku.nakladka} ${css.rysunek}`} width={szer} height={wys} viewBox={`0 ${Math.floor(y0) - BRZEG_PX} ${szer} ${wys}`} role="img" aria-label={opis} {...(warstwa.co === 'wykres' ? { 'data-naglowek': opis } : {})}>
      {warstwa.co === 'wykres' ? <Wykresy u={u} r={r} wykresy={wykresy} /> : <Prety u={u} r={r} wskazany={warstwa.co === 'plan' ? warstwa.wskazany : undefined} />}
      <Podpory r={r} />
      <Wezly u={u} r={r} />
      {warstwa.co === 'obciazenia' ? <Obciazenia r={r} zaznaczone={null} /> : null}
      {wartosci.map((p) => <Tekst key={p.klucz} p={p} klasa={cssRysunku.wartosc} />)}
      {warstwa.co === 'silyPretow' ? <NaPretach u={u} r={r} teksty={warstwa.wartosci} klasa={cssRysunku.rzedna} /> : null}
      {warstwa.co === 'plan' ? <Plan u={u} r={r} nazwyPretow={warstwa.nazwyPretow} /> : null}
    </svg>
  );
}

const PROMIEN_WSKAZANIA_PX = 15;

function Prety({ u, r, wskazany }: { u: Uklad; r: Rozmieszczenie; wskazany?: Wskazany | undefined }) {
  const wezel = wskazany && 'wezel' in wskazany ? r.wezly.get(wskazany.wezel) : undefined;

  return (
    <>
      {u.prety.map((p) => {
        const [a, b] = [r.wezly.get(p.od)!, r.wezly.get(p.do)!];
        const jest = wskazany && 'pret' in wskazany && wskazany.pret === p.id;

        return <line key={p.id} className={cssWykresow.pret} data-wskazany={jest || undefined} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />;
      })}
      {wezel ? <circle className={css.wskazanyWezel} cx={wezel[0]} cy={wezel[1]} r={PROMIEN_WSKAZANIA_PX} /> : null}
    </>
  );
}

function Wezly({ u, r }: { u: Uklad; r: Rozmieszczenie }) {
  return (
    <>
      {przegubyPretow(u, r.wezly).map((q) => <circle key={q.klucz} className={cssRysunku.przegub} cx={q.x} cy={q.y} r={4} />)}
      {u.wezly.map((w) => {
        const [x, y] = r.wezly.get(w.id)!;

        return jestPrzegubem(u, w.id) ? <circle key={w.id} className={cssRysunku.przegub} cx={x} cy={y} r={4} /> : <circle key={w.id} className={cssRysunku.wezel} cx={x} cy={y} r={3} />;
      })}
    </>
  );
}

const Tekst = ({ p, klasa }: { p: PodpisWMiejscu; klasa: string | undefined }) => <text className={klasa} x={p.x} y={p.y} textAnchor={p.kotwica}>{p.tekst}</text>;

const wykresyPretow = (u: Uklad, k: Kamera, { w, wielkosc, rzednaPx, liczby }: Extract<Warstwa, { co: 'wykres' }>): readonly WykresNaPrecie[] =>
  w.obwiednia ? obwiedniaPretow(u, w, w.obwiednia, k, wielkosc, rzednaPx) : wykresPretow(u, w, k, wielkosc, rzednaPx, liczby);

const WSPOLRZEDNE = /(-?[\d.]+)[ ,](-?[\d.]+)/g;

interface ZakresY {
  readonly y0: number;
  readonly y1: number;
}

const zPodpisami = ({ y0, y1 }: ZakresY, podpisy: readonly PodpisWMiejscu[]): ZakresY => ({
  y0: Math.min(y0, ...podpisy.map((p) => p.y - PISMO)), y1: Math.max(y1, ...podpisy.map((p) => p.y + PISMO / 2)),
});

function zWykresami({ y0, y1 }: ZakresY, wykresy: readonly WykresNaPrecie[]): ZakresY {
  const rzedne = wykresy.flatMap((q) => [...q.d.matchAll(WSPOLRZEDNE)].map(([, , y]) => Number(y)));

  return zPodpisami({ y0: Math.min(y0, ...rzedne), y1: Math.max(y1, ...rzedne) }, wykresy.flatMap((q) => q.podpisy));
}

function Wykresy({ u, r, wykresy }: { u: Uklad; r: Rozmieszczenie; wykresy: readonly WykresNaPrecie[] }) {
  return (
    <>
      {wykresy.map((q) => <path key={q.pret} className={cssRysunku.wykres} d={q.d} />)}
      <Prety u={u} r={r} />
      {wykresy.flatMap((q) => q.podpisy.map((p) => <Tekst key={`${q.pret} ${p.x} ${p.y}`} p={p} klasa={cssRysunku.rzedna} />))}
    </>
  );
}

const LITERA_OD_WEZLA_PX = { wolny: 13, podparty: 24 } as const;

const POL_PISMA = PISMO * 0.35;

const KIERUNKI_LITERY: readonly Px[] = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4 - (3 * Math.PI) / 4).map((kat): Px => [Math.cos(kat), Math.sin(kat)]);

const kotwica = (dx: number): PodpisWMiejscu['kotwica'] => (dx > 0.3 ? 'start' : dx < -0.3 ? 'end' : 'middle');

function litera(u: Uklad, r: Rozmieszczenie, id: string, jestPodparty: boolean): PodpisWMiejscu {
  const [x, y] = r.wezly.get(id)!;

  const zajete = wWezle(u, id).map((p): Px => {
    const [bx, by] = r.wezly.get(p.od === id ? p.do : p.od)!;
    const L = Math.hypot(bx - x, by - y) || 1;

    return [(bx - x) / L, (by - y) / L];
  });

  if (jestPodparty) zajete.push([0, 1]);
  const najblizszyPret = ([dx, dy]: Px): number => Math.max(...zajete.map(([ex, ey]) => dx * ex + dy * ey));
  const [dx, dy] = KIERUNKI_LITERY.reduce((a, b) => (najblizszyPret(b) < najblizszyPret(a) - 1e-6 ? b : a));

  const odWezla = LITERA_OD_WEZLA_PX[jestPodparty ? 'podparty' : 'wolny'];

  return { x: x + dx * odWezla, y: y + dy * odWezla + POL_PISMA, tekst: id, kotwica: kotwica(dx) };
}

const NAZWA_OD_PRETA_PX = 9;

function nazwaNaPrecie(u: Uklad, r: Rozmieszczenie, idPreta: string, tekst: string): PodpisWMiejscu {
  const p = u.prety.find((q) => q.id === idPreta)!;
  const [a, b] = [r.wezly.get(p.od)!, r.wezly.get(p.do)!];
  const [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const pionowy = Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]);

  return pionowy ? { x: mx + NAZWA_OD_PRETA_PX, y: my + POL_PISMA, tekst, kotwica: 'start' } : { x: mx, y: my - NAZWA_OD_PRETA_PX, tekst, kotwica: 'middle' };
}

function NaPretach({ u, r, teksty, klasa }: { u: Uklad; r: Rozmieszczenie; teksty: ReadonlyMap<string, string>; klasa: string | undefined }) {
  const podpisy = [...teksty].map(([id, tekst]) => ({ podpis: { klucz: id, ...nazwaNaPrecie(u, r, id, tekst) }, waga: szerokoscTekstu(tekst, PISMO) }));

  return [...rozstawPodpisy(podpisy).values()].map((p) => <Tekst key={p.klucz} p={p} klasa={klasa} />);
}

function Plan({ u, r, nazwyPretow }: { u: Uklad; r: Rozmieszczenie; nazwyPretow: ReadonlyMap<string, string> }) {
  return (
    <>
      <g className={cssRysunku.wymiary}>
        {[...r.wymiary.linie, ...r.wymiary.kreski].map(([x1, y1, x2, y2]) => <line key={`${x1} ${y1} ${x2} ${y2}`} x1={x1} y1={y1} x2={x2} y2={y2} />)}
      </g>
      {r.podpisy.map((p) => (p.ukryty ? null : <Tekst key={p.klucz} p={p} klasa={cssRysunku.wymiar} />))}
      <NaPretach u={u} r={r} teksty={nazwyPretow} klasa={css.nazwaPreta} />
      {u.wezly.map((w) => <Tekst key={w.id} p={litera(u, r, w.id, w.podpora !== undefined)} klasa={css.litera} />)}
    </>
  );
}
