/** Kreski na bryle: droga siły albo kratownica, podpory, obciążenia, wymiary i kształt, który właśnie powstaje. */
import { Fragment, memo, useId, useMemo } from 'react';
import type { Kratownica, PoliczonaKratownica, Powierzchnia, PretyNaMetr, Punkt, Trajektoria } from '@strzemie/powierzchnie';
import { odmiana } from '../dane/opisy.ts';
import { liczba, zapis, zJednostka } from '../format.ts';
import { grot } from '../schemat/ksztalty.ts';
import { zUkosa, type Kamera, type Px } from '../kamera/rzut.ts';
import { PISMO, PISMO_TRESCI, rozstawPodpisy, szerokoscTekstu, type PodpisWMiejscu } from '../ui/etykiety.ts';
import { krokSiatki } from '../uklad/przyciaganie.ts';
import { bezZer } from '../uklad/rozmieszczenie.ts';
import { najwiekszeUgiecie } from './obraz.ts';
import { jestPozioma, wPodporze, type Policzone, type WynikPlyty, type WynikTarczy } from '@strzemie/edycja/powierzchnia-wynik';
import { naroza } from './otwory.ts';
import { doCm, obszar, obszarOtworu, rogi, wSrodku } from '@strzemie/edycja/powierzchnia';
import { zEkranu, type NaEkran } from './przestrzen.ts';
import type { Rozmieszczenie } from './rozmieszczenie.ts';
import { jestZaznaczone, useEkran, type Zaznaczenie } from './stan.ts';
import css from './powierzchnia.module.css';
import cssRysunku from '../uklad/rysunek.module.css';

interface Props {
  p: Powierzchnia;
  k: Kamera;
  E: NaEkran;
  /** Wysokość płyty na obrazie, m. */
  wysokosc: (q: Punkt) => number;
  r: Rozmieszczenie;
  w: Policzone | null;
  kratownica: { k: Kratownica; wynik: PoliczonaKratownica } | null;
  /** Bieżący kształt stoi. Gdy nie, wynik jest z poprzedniego. */
  stoi: boolean;
  telefon: boolean;
  szer: number;
  wys: number;
}

const f = (v: number): number => Math.round(v * 10) / 10 + 0;

const M = ([x, y]: Px): string => `M${f(x)} ${f(y)}`;

const L = ([x, y]: Px): string => `L${f(x)} ${f(y)}`;

const lamana = (px: readonly Px[], zamknij = false): string => (px.length === 0 ? '' : M(px[0]!) + px.slice(1).map(L).join('') + (zamknij ? 'Z' : ''));
export const zTablicy = (t: Float32Array, E: NaEkran): string => { let d = ''; for (let i = 0; i < t.length; i += 2) d += (i === 0 ? M : L)(E({ x: t[i]!, y: t[i + 1]! })); return d; };

export function Nakladka(wszystko: Props) {
  const { p, k, E, wysokosc, r, w, kratownica, stoi, telefon, szer, wys } = wszystko;
  const przyciecie = useId();
  const zaznaczone = useEkran((s) => s.zaznaczone);
  const wskazane = useEkran((s) => s.wskazane);
  const pokaz = useEkran((s) => s.pokaz);
  const strona = useEkran((s) => s.strona);
  // Gdy kształt się zmienia, znowu płyną nitki, a kratownica wraca dopiero wtedy, gdy powstanie nowa.
  const plynie = pokaz === 'nitki' || (pokaz === 'kratownica' && kratownica === null);
  const obrys = useMemo(() => [p.obrys as readonly Punkt[], ...p.otwory.map(naroza)].map((n) => lamana(n.flatMap((a, i) => probki(a, n[(i + 1) % n.length]!, p.praca === 'plyta' ? 10 : 1)).map((q) => E(q, p.grubosc / 2000 * znakWierzchu(p, k) + wysokosc(q))), true)).join(''), [p, k, E, wysokosc]);

  return (
    <svg className={css.nakladka} width={szer} height={wys} aria-hidden>
      <clipPath id={przyciecie}><path d={obrys} clipRule="evenodd" /></clipPath>
      <Siatka p={p} k={k} telefon={telefon} szer={szer} wys={wys} />
      {/* Bez podparcia nie ma dokąd płynąć, więc wynik poprzedniego kształtu znika. */}
      <g clipPath={`url(#${przyciecie})`} visibility={stoi ? undefined : 'hidden'}>
        {w?.praca === 'tarcza' && plynie ? <Nitki w={w} E={E} wybrana={[zaznaczone, wskazane].find((z) => z?.co === 'podpora' || z?.co === 'obciazenie')?.id ?? null} /> : null}
        {w?.praca === 'tarcza' && !plynie && w.trajektorie ? <Tlo w={w} E={E} /> : null}
        {w?.praca === 'plyta' && pokaz === 'prety' ? <Prety p={p} w={w} E={E} strona={strona} co="kreski" /> : null}
        {w?.praca === 'plyta' && pokaz !== 'prety' && zUkosa(k) ? <Warstwice p={p} E={E} wysokosc={wysokosc} /> : null}
      </g>
      <path className={css.obrys} d={obrys} data-pod={p.otwory.some((o) => jestZaznaczone(wskazane, 'otwor', o.id)) || undefined} />
      {w?.praca === 'plyta' && pokaz === 'prety' && stoi ? <Prety p={p} w={w} E={E} strona={strona} co="napisy" /> : null}
      <Otwory p={p} E={E} wysokosc={wysokosc} zaznaczone={zaznaczone} wskazane={wskazane} />
      {pokaz === 'kratownica' && kratownica && stoi ? <Krata {...kratownica} srednica={p.zbrojenie.srednica} E={E} telefon={telefon} zaznaczone={zaznaczone} wskazane={wskazane} /> : null}
      <Wymiary r={r} />
      <Podpory p={p} r={r} w={stoi ? w : null} plynie={plynie} telefon={telefon} zaznaczone={zaznaczone} wskazane={wskazane} ukosem={zUkosa(k)} szer={szer} />
      <Obciazenia r={r} zaznaczone={zaznaczone} wskazane={wskazane} />
      {w?.praca === 'plyta' && stoi ? <WynikiPlyty p={p} w={w} E={E} wysokosc={wysokosc} k={k} telefon={telefon} /> : null}
      <Naroza p={p} E={E} wysokosc={wysokosc} zaznaczone={zaznaczone} wskazane={wskazane} />
      {r.podpisy.filter((q) => !(q.cel.co === 'wartosc' && stoi && plynie && w?.praca === 'tarcza' && podReakcja(q, r))).map((q) => <text key={q.klucz} className={q.cel.co === 'wartosc' ? cssRysunku.wartosc : cssRysunku.wymiar} x={q.x} y={q.y} textAnchor={q.kotwica} data-wybrane={(q.cel.co === 'wartosc' && jestZaznaczone(zaznaczone, 'obciazenie', q.cel.id)) || undefined}>{q.tekst}</text>)}
      <Pioro p={p} E={E} telefon={telefon} kratownica={kratownica?.k ?? null} />
    </svg>
  );
}

const probki = (a: Punkt, b: Punkt, ile: number): Punkt[] => Array.from({ length: ile }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / ile, y: a.y + ((b.y - a.y) * i) / ile }));

const znakWierzchu = (p: Powierzchnia, k: Kamera): number => (p.praca === 'tarcza' && Math.cos(k.az) < 0 ? -1 : 1);

// ---------------------------------------------------------------- droga siły

/** Każda nitka niesie tyle samo, więc tam, gdzie się zbiegają, jest ciasno, a w podporze da się je policzyć. */
const Nitki = memo(function Nitki({ w, E, wybrana }: { w: WynikTarczy; E: NaEkran; wybrana: string | null }) {
  const przeplyw = useEkran((s) => s.przeplyw);
  const drogi = useMemo(() => w.nitki.map((q) => zTablicy(q.punkty, E)), [w, E]);
  const poziome = useMemo(() => w.nitki.map((q) => jestPozioma(w.dokument, q.idObciazenia)), [w]);
  const mieszane = poziome.includes(true) && poziome.includes(false);
  const swoja = (i: number) => wybrana === null || !w.nitki.some((q) => q.idPodpory === wybrana || q.idObciazenia === wybrana) || w.nitki[i]!.idPodpory === wybrana || w.nitki[i]!.idObciazenia === wybrana;

  return (
    <>
      <g data-nitki={w.nitki.length}>{drogi.map((d, i) => <path key={i} className={css.nitka} d={d} data-obca={!swoja(i) || undefined} data-pozioma={(mieszane && poziome[i]) || undefined} />)}</g>
      <g key={przeplyw}>{drogi.map((d, i) => <path key={i} className={css.kropla} d={d} pathLength={1} />)}</g>
    </>
  );
});

/** Blade kierunki naprężeń: w którą stronę beton jest tu ściskany i rozciągany. Pręt ma sens wzdłuż pomarańczowych. */
const Tlo = memo(function Tlo({ w, E }: { w: WynikTarczy; E: NaEkran }) {
  const d = useMemo(() => { const razem = (t: Trajektoria[]) => t.map((q) => zTablicy(q.punkty, E)).join('');

 return w.trajektorie && [razem(w.trajektorie.sciskanie), razem(w.trajektorie.rozciaganie)] as const; }, [w, E]);

  return d ? <><path className={css.tloSciskanie} d={d[0]} /><path className={css.tloRozciaganie} d={d[1]} /></> : null;
});

/** Słabsze pręty rysują się cienko i bez liczby: są po to, żeby węzeł stał, a nie po to, żeby nieść. */
export const SLABY = 0.05;

const GRUBOSC = { min: 1.5, max: 12 } as const;

export function Krata({ k, wynik, srednica, E, telefon, zaznaczone, wskazane }: { k: Kratownica; wynik: PoliczonaKratownica; srednica: number; E: NaEkran; telefon: boolean; zaznaczone: Zaznaczenie | null; wskazane: Zaznaczenie | null }) {
  const W = new Map(k.wezly.map((v) => [v.id, E(v)]));
  const naj = Math.max(...wynik.prety.map((r) => Math.abs(r.N)), 1e-9);
  const zle = new Set(wynik.wezly.filter((v) => v.docisk && v.docisk.wytezenie > 1).map((v) => v.id));
  const chwiejny = new Set(wynik.wRownowadze ? [] : wynik.wezly.filter((v) => Math.hypot(v.brakuje.x, v.brakuje.y) > 0.01 * naj).map((v) => v.id));
  // Najmocniejszy pręt pierwszy dostaje miejsce na liczbę. Na którą go nie ma, ta pojawia się po wskazaniu pręta.
  const zajete: { x0: number; x1: number; y0: number; y1: number }[] = [...W.values()].map(([x, y]) => ({ x0: x - 7, x1: x + 7, y0: y - 7, y1: y + 7 }));

  const podpisy = wynik.prety.toSorted((a, b) => Math.abs(b.N) - Math.abs(a.N)).flatMap((r) => {
    const pokazany = jestZaznaczone(zaznaczone, 'pret', r.id) || jestZaznaczone(wskazane, 'pret', r.id);

    if (Math.abs(r.N) < SLABY * naj && !pokazany) return [];
    const [a, b] = [W.get(r.od)!, W.get(r.do)!];
    const tekst = telefon && !pokazany ? zapis(Math.abs(r.N), 0) : `${zapis(Math.abs(r.N), 0)}\u202fkN${r.sciag ? `, ${r.sciag.prety}⌀${liczba(srednica, 'wymiar')}` : ''}`;
    const szer = szerokoscTekstu(tekst, PISMO) + 12;

    for (const t of [0.5, 0.38, 0.62, 0.27, 0.73]) {
      const [x, y] = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
      const pole = { x0: x - szer / 2, x1: x + szer / 2, y0: y - 11, y1: y + 11 };

      if (!pokazany && zajete.some((q) => q.x0 < pole.x1 && q.x1 > pole.x0 && q.y0 < pole.y1 && q.y1 > pole.y0)) continue;
      zajete.push(pole);

      return [{ id: r.id, x, y, tekst, szer }];
    }

    return [];
  });

  return (
    <g>
      {wynik.prety.toSorted((a, b) => Math.abs(a.N) - Math.abs(b.N)).map((r) => {
        const [a, b] = [W.get(r.od)!, W.get(r.do)!];
        const slaby = Math.abs(r.N) < SLABY * naj;

        return (
          <g key={r.id} data-pret={r.id} data-sila={Math.round(r.N)}>
            {jestZaznaczone(zaznaczone, 'pret', r.id) ? <line className={css.wybranyPret} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} strokeWidth={(GRUBOSC.max * Math.abs(r.N)) / naj + 8} /> : null}
            <line className={r.N < 0 ? css.krzyzulec : css.sciag} data-slaby={slaby || undefined} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} strokeWidth={slaby ? 1 : GRUBOSC.min + ((GRUBOSC.max - GRUBOSC.min) * Math.abs(r.N)) / naj} />
          </g>
        );
      })}
      {podpisy.map((q) => <g key={q.id}><rect className={css.plytka} x={q.x - q.szer / 2} y={q.y - 10} width={q.szer} height={20} rx={6} /><text className={css.sila} x={q.x} y={q.y + 4} textAnchor="middle">{q.tekst}</text></g>)}
      {k.wezly.map((v) => {
        const [x, y] = W.get(v.id)!;
        const duzy = jestZaznaczone(zaznaczone, 'wezel', v.id) || jestZaznaczone(wskazane, 'wezel', v.id);

        return (
          <g key={v.id} data-wezel={v.id}>
            {zle.has(v.id) || chwiejny.has(v.id) ? <circle className={css.zlyWezel} cx={x} cy={y} r={13} /> : null}
            <circle className={cssRysunku.wezel} cx={x} cy={y} r={duzy ? 7 : 5} />
            {duzy || zle.has(v.id) || chwiejny.has(v.id) ? <text className={cssRysunku.litera} x={x + 11} y={y - 11}>{v.id}</text> : null}
          </g>
        );
      })}
    </g>
  );
}

// ---------------------------------------------------------------- płyta

const podpis = ([x, y]: Px, tekst: string, dy: number): PodpisWMiejscu => ({ x, y: y + dy, tekst, kotwica: 'middle' });

function WynikiPlyty({ p, w, E, wysokosc, k, telefon }: { p: Powierzchnia; w: WynikPlyty; E: NaEkran; wysokosc: (q: Punkt) => number; k: Kamera; telefon: boolean }) {
  const pokaz = useEkran((s) => s.pokaz);
  const kierunek = useEkran((s) => s.kierunek);
  const h = p.grubosc / 2000;
  const na = (q: Punkt, wyzej = 0) => E(q, h + wysokosc(q) + wyzej);
  const napis = (klucz: string, [x, y]: Px, tekst: string, dy = -10) => <text key={klucz} className={css.wynik} x={x} y={y + dy} textAnchor="middle">{tekst}</text>;
  const { siatka: s } = w;
  const skrajny = (wartosc: (i: number) => number): number => { let naj = 0;

 for (let i = 1; i < s.wierzcholki; i++) if (wartosc(i) > wartosc(naj)) naj = i;

 return naj; };

  const punkt = (i: number): Punkt => ({ x: s.x[i]!, y: s.y[i]! });

  if (pokaz === 'ugiecie') {
    const { dol, gora } = najwiekszeUgiecie(w);
    const [i, j] = [skrajny((q) => w.ruch[3 * q]!), skrajny((q) => -w.ruch[3 * q]!)];
    // Siły skupione w narożach: tyle trzeba, żeby się nie uniosły. Rogi mają je równe, więc liczba stoi przy każdym.
    const sily = w.naroza.filter((q) => q.R < -0.1);

    const zUkosnejStrony = zUkosa(k);

    const przyUgieciu = [
      ...(dol > 1e-6 ? [podpis(na(punkt(i)), zJednostka(1000 * dol, 'ugiecie'), 20)] : []),
      ...(w.uniesione.length > 0 && gora > 1e-6 ? [podpis(na(punkt(j)), `${zJednostka(1000 * gora, 'ugiecie')} w górę`, -14)] : []),
    ];

    const wNarozach = zUkosnejStrony && telefon ? [] : sily.map((q) => {
      const [x, y] = na(q.miejsce);
      const { x0, y0 } = obszar(p.obrys);
      const obok: Px = [x + (q.miejsce.x > x0 + 0.1 ? -30 : 30), y + (q.miejsce.y > y0 + 0.1 ? 22 : -4)];

      return podpis(zUkosnejStrony ? [x, y - 46] : obok, zJednostka(-q.R, 'sila'), 0);
    });

    const podpisy = rozstawPodpisy([...przyUgieciu.map((q) => ({ podpis: q, waga: 2 })), ...wNarozach.map((q) => ({ podpis: q, waga: 1 }))]);

    return (
      <g>
        {dol > 1e-6 ? <circle className={css.punkt} cx={na(punkt(i))[0]} cy={na(punkt(i))[1]} r={3} /> : null}
        {zUkosnejStrony ? sily.map((q) => {
          const [x, y] = na(q.miejsce);

          return <g key={`${q.miejsce.x}${q.miejsce.y}`}><path className={css.trzyma} d={`M${f(x)} ${f(y - 40)}V${f(y - 10)}`} /><path className={css.trzymaGrot} d={grot(x, y - 3, 0, 1, 10)} /></g>;
        }) : null}
        {[...podpisy.values()].map((q) => <text key={`${q.x} ${q.y}`} className={css.wynik} x={q.x} y={q.y} textAnchor={q.kotwica}>{q.tekst}</text>)}
      </g>
    );
  }

  if (pokaz === 'momenty') {
    const os = kierunek === 'x' ? 0 : 1;
    const [i, j] = [skrajny((q) => w.momenty[3 * q + os]!), skrajny((q) => -w.momenty[3 * q + os]!)];
    const [dodatni, ujemny] = [w.momenty[3 * i + os]!, -w.momenty[3 * j + os]!];
    const naj = Math.max(dodatni, ujemny);

    return (
      <g>
        {dodatni > 0.05 * naj ? <><circle className={css.punkt} cx={na(punkt(i))[0]} cy={na(punkt(i))[1]} r={3} />{napis('d', na(punkt(i)), `${liczba(dodatni, 'moment')}, rozciąga dół`)}</> : null}
        {ujemny > 0.05 * naj ? <><circle className={css.punkt} cx={na(punkt(j))[0]} cy={na(punkt(j))[1]} r={3} />{napis('u', na(punkt(j)), `${liczba(ujemny, 'moment')}, rozciąga górę`)}</> : null}
      </g>
    );
  }

  return null;
}

/** Pręty w prawdziwym rozstawie, a jeden w każdym kierunku pogrubiony i opisany, tak jak na rysunku zbrojenia płyty. */
export function Prety({ p, w, E, strona, co }: { p: Powierzchnia; w: WynikPlyty; E: NaEkran; strona: 'dol' | 'gora'; co: 'kreski' | 'napisy' }) {
  const z = w.zbrojenie;

  if (!z) return null;
  const c = obszar(p.obrys);
  const warstwa = (os: 'x' | 'y'): PretyNaMetr | 'zaGesto' | null => z.prety[strona === 'dol' ? (os === 'x' ? 'dolX' : 'dolY') : os === 'x' ? 'goraX' : 'goraY'];

  const rysunki = (['x', 'y'] as const).flatMap((os) => {
    const q = warstwa(os);

    if (!q || q === 'zaGesto') return [];
    const [od, dokad, l0, l1] = os === 'x' ? [c.y0, c.y1, c.x0, c.x1] : [c.x0, c.x1, c.y0, c.y1];
    const [krok, zapas] = [q.rozstaw / 1000, p.zbrojenie.otulina / 1000];
    const ile = Math.max(0, Math.floor((dokad - od - 2 * zapas) / krok));
    const poczatek = (od + dokad - ile * krok) / 2;
    const kreska = (v: number) => { const [a, b] = os === 'x' ? [{ x: l0 + zapas, y: v }, { x: l1 - zapas, y: v }] : [{ x: v, y: l0 + zapas }, { x: v, y: l1 - zapas }];

 return M(E(a)) + L(E(b)); };

    // Opisany pręt nie przechodzi przez otwór, a jego napis stoi na betonie.
    const punkt = (v: number, t: number): Punkt => (os === 'x' ? { x: l0 + t * (l1 - l0), y: v } : { x: v, y: l0 + t * (l1 - l0) });
    const czysty = (v: number) => p.otwory.every((o) => { const q0 = obszarOtworu(o);

 return os === 'x' ? v < q0.y0 || v > q0.y1 : v < q0.x0 || v > q0.x1; });
    const linie = [0.3, 0.2, 0.4, 0.5, 0.6, 0.7, 0.8, 0.1].map((t) => poczatek + Math.round(ile * t) * krok);
    const doNapisu = os === 'x' ? [0.62, 0.3, 0.5, 0.8] : [0.7, 0.3, 0.5, 0.15];
    const [wzor, gdzie] = linie.flatMap((v) => doNapisu.map((t) => [v, t] as const)).find(([v, t]) => czysty(v) && wSrodku(p, punkt(v, t))) ?? [linie[0]!, doNapisu[0]!];
    const opis = `⌀${liczba(q.srednica, 'wymiar')} co ${liczba(q.rozstaw, 'wymiar')}`;

    return [{ os, opis, szer: szerokoscTekstu(opis, PISMO_TRESCI) + 16, wszystkie: Array.from({ length: ile + 1 }, (_, i) => kreska(poczatek + i * krok)).join(''), jeden: kreska(wzor), miejsce: E(punkt(wzor, gdzie)) }];
  });

  if (co === 'kreski') return <g>{rysunki.map((r) => <path key={r.os} className={css.pret} d={r.wszystkie} />)}{rysunki.map((r) => <path key={r.os} className={css.pretWzor} d={r.jeden} />)}</g>;

  return (
    <g>
      {rysunki.map(({ os, opis, szer, miejsce: [x, y] }) => <g key={os} data-prety={`${os}: ${opis}`}><rect className={css.plytka} x={x - szer / 2} y={y - 14} width={szer} height={28} rx={6} /><text className={css.opisPreta} x={x} y={y + 5} textAnchor="middle">{opis}</text></g>)}
    </g>
  );
}

/** Linie co równy odstęp, wygięte razem z płytą. Bez nich na gładkiej powierzchni nie widać, że się ugięła. */
const Warstwice = memo(function Warstwice({ p, E, wysokosc }: { p: Powierzchnia; E: NaEkran; wysokosc: (q: Punkt) => number }) {
  const d = useMemo(() => {
    const c = obszar(p.obrys);
    const krok = Math.max(c.x1 - c.x0, c.y1 - c.y0) / 12;
    const [nx, ny] = [Math.max(2, Math.round((c.x1 - c.x0) / krok)), Math.max(2, Math.round((c.y1 - c.y0) / krok))];
    const na = (x: number, y: number) => { const q = { x, y };

 return E(q, p.grubosc / 2000 + wysokosc(q)); };

    const PROBEK = 24;
    const linia = (f0: (t: number) => Px) => lamana(Array.from({ length: PROBEK + 1 }, (_, i) => f0(i / PROBEK)));
    let s = '';

    for (let i = 1; i < nx; i++) { const x = c.x0 + ((c.x1 - c.x0) * i) / nx; s += linia((t) => na(x, c.y0 + t * (c.y1 - c.y0))); }

    for (let i = 1; i < ny; i++) { const y = c.y0 + ((c.y1 - c.y0) * i) / ny; s += linia((t) => na(c.x0 + t * (c.x1 - c.x0), y)); }

    return s;
  }, [p.obrys, p.grubosc, E, wysokosc]);

  return <path className={css.warstwice} d={d} />;
});

// ---------------------------------------------------------------- to, co się chwyta

const POL_REAKCJI = 40;

const WYSOKOSC_REAKCJI = 20;

const podReakcja = (q: Rozmieszczenie['podpisy'][number], r: Rozmieszczenie): boolean =>
  r.podpory.some(({ podpis: [x, y] }) => Math.abs(q.y - y) < WYSOKOSC_REAKCJI && q.pole.x1 > x - POL_REAKCJI && q.pole.x0 < x + POL_REAKCJI);

export function Podpory({ p, r, w, telefon, zaznaczone, wskazane, ukosem, szer, plynie }: { p: Powierzchnia; r: Rozmieszczenie; w: Policzone | null; plynie: boolean; telefon: boolean; zaznaczone: Zaznaczenie | null; wskazane: Zaznaczenie | null; ukosem: boolean; szer: number }) {
  return r.podpory.map((v) => {
    const wybrana = jestZaznaczone(zaznaczone, 'podpora', v.id) || jestZaznaczone(wskazane, 'podpora', v.id);
    const reakcja = w?.praca === 'tarcza' && plynie ? w.reakcje.find((q) => q.idPodpory === v.id) : undefined;
    const wiersze = reakcja && w?.praca === 'tarcza' ? wPodporze(w, v.id) : [];
    // Podpora przy samej krawędzi ekranu nie może mieć uciętej liczby.
    const x = Math.min(Math.max(v.podpis[0], POL_REAKCJI), szer - POL_REAKCJI);
    const krawedziowa = p.podpory.find((q) => q.id === v.id)?.rodzaj === 'krawedz';

    return (
      <g key={v.id} data-podpora={v.id}>
        <g className={cssRysunku.podpora} data-wybrana={wybrana || undefined}>
          <path className={css.oparcie} d={v.kreski} data-wybrane={wybrana || undefined} data-szerokie={v.znak !== null || undefined} />
          {v.cienkie ? <path className={css.cienka} d={v.cienkie} data-wybrane={wybrana || undefined} /> : null}
          {v.znak && !ukosem ? <g transform={v.znak.transform}><path className={cssRysunku.podloze} d={v.znak.znak.podloze} /><path d={v.znak.znak.kreski + v.znak.znak.naBelce} /><path className={cssRysunku.bryly} d={v.znak.znak.bryly} /></g> : null}
        </g>
        {reakcja ? (
          <text className={css.reakcja} x={x} y={v.podpis[1] + 4} textAnchor="middle" data-nitek={wiersze.reduce((q, r1) => q + r1.ile, 0)}>
            {wiersze.map((q, i) => (
              <Fragment key={q.kierunek}>
                <tspan className={css.liczbaReakcji} x={x} dy={i === 0 ? 0 : 22}>{q.kierunek === 'poziom' ? 'w bok ' : ''}{zJednostka(q.sila, 'sila')}</tspan>
                <tspan x={x} dy={telefon ? 15 : 17}>{q.ile} {odmiana(q.ile, 'nitka', 'nitki', 'nitek')}</tspan>
              </Fragment>
            ))}
          </text>
        ) : krawedziowa && wybrana && w?.praca === 'plyta' ? (
          <text className={css.reakcja} x={v.podpis[0]} y={v.podpis[1] + 4} textAnchor="middle"><tspan className={css.liczbaReakcji}>{zJednostka(w.reakcje.find((q) => q.idPodpory === v.id)?.R ?? 0, 'sila')}</tspan></text>
        ) : null}
      </g>
    );
  });
}

export const Obciazenia = memo(function Obciazenia({ r, zaznaczone, wskazane }: { r: Rozmieszczenie; zaznaczone: Zaznaczenie | null; wskazane: Zaznaczenie | null }) {
  return r.obciazenia.map((o) => (
    <g key={o.id} className={cssRysunku.obciazenie} data-obciazenie={o.id} data-wybrane={jestZaznaczone(zaznaczone, 'obciazenie', o.id) || jestZaznaczone(wskazane, 'obciazenie', o.id) || undefined}>
      {o.pasmo ? <path className={cssRysunku.pasmo} d={o.pasmo} /> : null}
      <path d={o.cienkie} /><path className={cssRysunku.gruba} d={o.grube} /><path className={cssRysunku.grot} d={o.groty} />
    </g>
  ));
});

export const Wymiary = memo(function Wymiary({ r }: { r: Rozmieszczenie }) {
  return (
    <g className={cssRysunku.wymiary}>
      {r.wymiary.linie.map(([x1, y1, x2, y2], i) => <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />)}
      {r.wymiary.kreski.map(([x1, y1, x2, y2], i) => <line key={`k${i}`} data-kreska="" x1={x1} y1={y1} x2={x2} y2={y2} />)}
    </g>
  );
});

function Otwory({ p, E, wysokosc, zaznaczone, wskazane }: { p: Powierzchnia; E: NaEkran; wysokosc: (q: Punkt) => number; zaznaczone: Zaznaczenie | null; wskazane: Zaznaczenie | null }) {
  return p.otwory.map((o) => <path key={o.id} data-otwor={o.id} className={css.otwor} data-wybrany={jestZaznaczone(zaznaczone, 'otwor', o.id) || undefined} data-pod={jestZaznaczone(wskazane, 'otwor', o.id) || undefined} d={lamana(naroza(o).map((q) => (p.praca === 'plyta' ? E(q, p.grubosc / 2000 + wysokosc(q)) : E(q))), true)} />);
}

function Naroza({ p, E, wysokosc, zaznaczone, wskazane }: { p: Powierzchnia; E: NaEkran; wysokosc: (q: Punkt) => number; zaznaczone: Zaznaczenie | null; wskazane: Zaznaczenie | null }) {
  const punkty = [...p.obrys, ...p.otwory.flatMap((o) => (o.ksztalt === 'wielokat' ? o.naroza : [{ id: o.id, x: o.x + o.r, y: o.y }]))];

  return punkty.map((v) => { const [x, y] = p.praca === 'plyta' ? E(v, p.grubosc / 2000 + wysokosc(v)) : E(v);

 return <circle key={v.id} data-naroze={v.id} className={cssRysunku.wezel} cx={x} cy={y} r={jestZaznaczone(zaznaczone, 'naroze', v.id) || jestZaznaczone(wskazane, 'naroze', v.id) ? 6 : 3.5} />; });
}

// ---------------------------------------------------------------- pióro i siatka

/** Widać ją tylko wtedy, gdy ktoś rysuje kształt. Leży tam, gdzie trafi następny róg. */
function Siatka({ p, k, telefon, szer, wys }: { p: Powierzchnia; k: Kamera; telefon: boolean; szer: number; wys: number }) {
  const rysuje = useEkran((s) => s.narzedzie === 'obrys');

  if (!rysuje || zUkosa(k)) return null;
  const [a, b] = [zEkranu(p, k, [0, wys]), zEkranu(p, k, [szer, 0])];

  if (!a || !b) return null;
  const krok = krokSiatki(k.s, telefon);
  let d = '';

  for (let x = Math.ceil(a.x / krok) * krok; x <= b.x; x += krok) { const X = f(((x - a.x) / (b.x - a.x)) * szer); d += `M${X} 0V${f(wys)}`; }

  for (let y = Math.ceil(a.y / krok) * krok; y <= b.y; y += krok) { const Y = f(wys - ((y - a.y) / (b.y - a.y)) * wys); d += `M0 ${Y}H${f(szer)}`; }

  return <path className={cssRysunku.siatka} d={d} />;
}

function Pioro({ p, E, telefon, kratownica }: { p: Powierzchnia; E: NaEkran; telefon: boolean; kratownica: Kratownica | null }) {
  const { pioro, cel, kursor, odWezla, prostokat, wpis, narzedzie } = useEkran();
  const wyzej = telefon ? 70 : 34;

  if (prostokat) return <path className={css.duchKsztaltu} d={lamana(rogi(prostokat).map((q) => E(q)), true)} />;

  if (odWezla && kursor) {
    const w = typeof odWezla === 'string' ? kratownica?.wezly.find((v) => v.id === odWezla) : odWezla;
    const a = w && E(w);

    return a ? <><line className={cssRysunku.duch} x1={a[0]} y1={a[1]} x2={kursor[0]} y2={kursor[1]} /><circle className={cssRysunku.wezel} cx={a[0]} cy={a[1]} r={6} /></> : null;
  }

  if (narzedzie !== 'obrys' || (!cel && pioro.length === 0)) return null;
  const ostatni = pioro.at(-1);
  const naUkos = pioro.length === 1 && cel && ostatni && Math.abs(cel.x - ostatni.x) > 0.02 && Math.abs(cel.y - ostatni.y) > 0.02;
  const ksztalt = naUkos ? rogi([ostatni, cel]) : null;
  const c = cel && E(cel);
  const opis = cel && ostatni ? (ksztalt ? `${bezZer(doCm(Math.abs(cel.x - ostatni.x)))} × ${bezZer(doCm(Math.abs(cel.y - ostatni.y)))}\u202fm` : `${bezZer(Math.hypot(cel.x - ostatni.x, cel.y - ostatni.y))}\u202fm`) : null;
  const szer = opis ? szerokoscTekstu(opis, PISMO) + 24 : 0;

  return (
    <>
      {ksztalt ? <path className={css.duchKsztaltu} d={lamana(ksztalt.map((q) => E(q)), true)} /> : <path className={css.duchKreski} d={lamana([...pioro, ...(cel ? [cel] : [])].map((q) => E(q)))} />}
      {cel?.rowno && c ? (['x', 'y'] as const).map((os) => { const w = cel.rowno?.[os] === undefined ? undefined : [...pioro, ...p.obrys].find((v) => Math.abs(v[os] - cel[os]) < 1e-6 && Math.hypot(v.x - cel.x, v.y - cel.y) > 0.02); const q = w && E(w);

 return q ? <line key={os} className={cssRysunku.prowadnica} data-czynna="" x1={q[0]} y1={q[1]} x2={c[0]} y2={c[1]} /> : null; }) : null}
      {pioro.map((q, i) => { const [x, y] = E(q);

 return <circle key={i} className={cssRysunku.wezel} cx={x} cy={y} r={5} />; })}
      {c ? (cel?.zamyka ? <circle className={cssRysunku.obwodka} cx={c[0]} cy={c[1]} r={11} /> : <circle className={cssRysunku.wezel} cx={c[0]} cy={c[1]} r={4} />) : null}
      {opis && c && !wpis ? <g data-dymek=""><rect className={cssRysunku.dymek} x={c[0] - szer / 2} y={c[1] - wyzej - 17} width={szer} height={24} rx={6} /><text className={cssRysunku.dymekTekst} x={c[0]} y={c[1] - wyzej} textAnchor="middle">{opis}</text></g> : null}
    </>
  );
}
