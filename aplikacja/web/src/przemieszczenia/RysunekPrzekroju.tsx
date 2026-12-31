/**
 * Konstrukcja przecięta w jednym miejscu. Część, od której liczy się x, zostaje, druga robi się cieniem, a w przekroju stoją siły, którymi ta
 * druga trzyma pierwszą. Z tego rysunku powstaje każdy wzór N, T i M.
 */
import { useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { flushSync } from 'react-dom';
import type { Rachunek, Uklad } from '@strzemie/uklady';
import { odcietaCzesc, przyczynaObciazenia, reakcjePodpor, silyWPrzekroju, type Reakcja, type WzoryPreta } from '@strzemie/metody';
import { grot, luk } from '../schemat/ksztalty.ts';
import { TELEFON } from '../stan/widok.ts';
import { useZapytanie } from '../ui/kursor.tsx';
import { dana, W4, zJednostka } from './liczby.ts';
import type { Podstawa } from './obliczenia.ts';
import { jestBelka, Plotno } from './Plotno.tsx';
import {
  lamana, najblizszyPunkt, Nazwy, Obciazenia, Podpis, Podpory, pretNaEkranie, Przeguby, punktPreta, rozstaw, Schemat, SilyWPretach, Wymiary, wysokoscPieter, type PodpisRysunku, type Punkt, type Rzut,
} from './rysunek/index.ts';
import { gdzie, odPoczatku, type Ciecie } from './SilyWewnetrzne.tsx';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';

const KROK = 0.05;
/** Przekrój zatrzaskuje się na brzegu przedziału i na ekstremum, px. */
const ZAPADKA = 7;
/** Reakcja zaczyna się za znakiem podpory i ma tyle długości, px. */
const REAKCJA = { od: 30, dlugosc: 30 };

const marginesy = (uklad: Uklad, telefon: boolean) => {
  const [belka, pietra] = [jestBelka(uklad), wysokoscPieter(uklad.obciazenia)];
  return { gora: 72 + pietra, prawo: belka ? 72 : telefon ? 78 : 120, dol: belka ? 124 : 118, lewo: belka ? 72 : telefon ? 78 : 96 };
};

export function RysunekPrzekroju({ podstawa: { uklad, przyczyny }, rachunek, prety, ciecie, najwyzej }: { podstawa: Podstawa; rachunek: Rachunek; prety: readonly WzoryPreta[]; ciecie: Ciecie; najwyzej: number }) {
  const telefon = useZapytanie(TELEFON);
  const [trzymany, ustawTrzymany] = useState(false);
  const { wzory, x } = ciecie;
  const poprzeczna = usePrzemieszczenia((s) => s.oznaczenia.poprzeczna);
  const reakcje = useMemo(() => reakcjePodpor(rachunek), [rachunek]);
  const czesc = useMemo(() => odcietaCzesc(rachunek.wynik, wzory.nr, wzory.odKonca ? 'od' : 'do'), [rachunek, wzory.nr, wzory.odKonca]);
  const sily = silyWPrzekroju(wzory, x);
  const calosc = prety.reduce((s, p) => s + p.L, 0);
  const przed = prety.slice(0, wzory.nr).reduce((s, p) => s + p.L, 0);

  const postaw = (nr: number, nowe: number, skala: number) => {
    const p = prety[nr]!;
    const zapadki = p.przedzialy.flatMap((q) => q.punkty.map((t) => odPoczatku(p, t.x)));
    const bliska = zapadki.find((z) => Math.abs(z - nowe) * skala < ZAPADKA);
    flushSync(() => ustaw({ przekroj: { pret: p.pret, x: bliska ?? Math.min(Math.max(Math.round(nowe / KROK) * KROK, 0), p.L) } }));
  };
  const wskaz = (e: PointerEvent<SVGElement>, rzut: Rzut) => {
    const r = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    return najblizszyPunkt(uklad, rzut, [e.clientX - r.left, e.clientY - r.top]);
  };
  const klawisz = (e: KeyboardEvent) => {
    const krok = e.shiftKey ? 0.5 : KROK;
    let s = { ArrowLeft: przed + x - krok, ArrowRight: przed + x + krok, ArrowDown: przed + x - krok, ArrowUp: przed + x + krok, Home: 0, End: calosc }[e.key];
    if (s === undefined) return;
    e.preventDefault();
    s = Math.min(Math.max(s, 0), calosc);
    let nr = 0;
    // Za końcem pręta przekrój przechodzi na następny, więc klawiszami dochodzi się wszędzie.
    while (nr < prety.length - 1 && s > prety[nr]!.L + 1e-9) s -= prety[nr++]!.L;
    postaw(nr, s, 0.01);
  };

  return (
    <Plotno
      uklad={uklad} margines={marginesy(uklad, telefon)} najwyzej={najwyzej} opis="Konstrukcja przecięta w wybranym miejscu" poczatkowa={900} svg={{ className: css.glowny }}
      nad={(rzut) => {
        const [px, py] = punktPreta(pretNaEkranie(uklad, wzory.nr, rzut), x);
        const zero = (v: number) => (Math.abs(v) < 1e-6 ? 0 : v);
        return (
          <dl className={css.odczytPrzekroju} style={{ '--x': `${px}px`, '--y': `${py}px` } as React.CSSProperties} aria-label="Siły w przekroju">
            {([['N', sily.N, 'kN'], [poprzeczna, sily.T, 'kN'], ['M', sily.M, 'kNm']] as const).map(([litera, v, jednostka]) => <div key={litera}><dt>{litera}</dt><dd>{zJednostka(zero(v), jednostka)}</dd></div>)}
          </dl>
        );
      }}
    >
      {(rzut, { szer, wys }) => {
        const p = pretNaEkranie(uklad, wzory.nr, rzut);
        const [cx, cy] = punktPreta(p, x);
        const poczatek = wzory.odKonca ? p.b : p.a;
        return (
          <g>
            <rect width={szer} height={wys} className={css.tlo} onClick={(e) => { const q = wskaz(e as unknown as PointerEvent<SVGElement>, rzut); if (q.odleglosc < 26) postaw(q.pret, q.x, rzut.skala); }} />
            <Schemat uklad={uklad} rzut={rzut} cien={czesc !== null} />
            {czesc ? <path className={css.odcieta} pointerEvents="none" d={[...uklad.prety.flatMap((_, nr) => (nr !== wzory.nr && czesc.prety.has(nr) ? [lamana([pretNaEkranie(uklad, nr, rzut).a, pretNaEkranie(uklad, nr, rzut).b])] : [])), lamana([poczatek, [cx, cy]])].join('')} /> : null}
            <path className={css.spod} pointerEvents="none" d={lamana([punktPreta(p, 0, 5), punktPreta(p, p.L, 5)])} />
            <Podpory uklad={uklad} rzut={rzut} /><Przeguby uklad={uklad} rzut={rzut} />
            <Obciazenia uklad={uklad} rzut={rzut} zapis={dana} pokaz={(o) => przyczyny.includes(przyczynaObciazenia(o))} />
            <Reakcje uklad={uklad} reakcje={reakcje} rzut={rzut} wCzesci={(id) => czesc === null || czesc.wezly.has(rachunek.wynik.model.numerWezla.get(id)!)} />
            <Nazwy uklad={uklad} rzut={rzut} /><Wymiary uklad={uklad} rzut={rzut} odstep={{ dol: 104, prawo: telefon ? 42 : 92 }} zapis={dana} />
            <SilyPrzekroju miejsce={[cx, cy]} wzdluz={wzory.odKonca ? [-p.wzdluz[0], -p.wzdluz[1]] : p.wzdluz} dol={p.dol} sily={sily} litera={poprzeczna} />
            <g
              role="slider" tabIndex={0} aria-label="Przekrój" aria-valuemin={0} aria-valuemax={Math.round(calosc * 100) / 100} aria-valuenow={Math.round((przed + x) * 100) / 100} className={css.punkt} data-trzymany={trzymany || undefined}
              aria-valuetext={`pręt ${wzory.pret}, ${gdzie(wzory, sily.x)}: N ${W4(sily.N)}, ${poprzeczna} ${W4(sily.T)}, M ${W4(sily.M)}`} onKeyDown={klawisz}
              onPointerDown={(e) => { if (e.button !== 0 || !e.isPrimary) return; e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.focus({ preventScroll: true }); ustawTrzymany(true); }}
              onPointerMove={(e) => { if (trzymany) { const q = wskaz(e, rzut); postaw(q.pret, q.x, rzut.skala); } }} onPointerUp={() => ustawTrzymany(false)} onPointerCancel={() => ustawTrzymany(false)}
            >
              <circle className={css.poleChwytu} cx={cx} cy={cy} r={22} />
              <path className={css.kreskaPrzekroju} d={lamana([[cx - p.dol[0] * 15, cy - p.dol[1] * 15], [cx + p.dol[0] * 15, cy + p.dol[1] * 15]])} />
              <circle className={css.uchwyt} cx={cx} cy={cy} r={8} />
            </g>
          </g>
        );
      }}
    </Plotno>
  );
}

/** Siły z przekroju tak, jak działają na część, która została. Zwrot jest prawdziwy, więc strzałka nie potrzebuje znaku. */
function SilyPrzekroju({ miejsce: [x, y], wzdluz: [wx, wy], dol, sily, litera }: { miejsce: Punkt; wzdluz: Punkt; dol: Punkt; sily: { N: number; T: number; M: number }; litera: string }) {
  const naj = Math.max(Math.abs(sily.N), Math.abs(sily.T), Math.abs(sily.M), 1e-6);
  const jest = (v: number) => Math.abs(v) > 1e-6 * naj && Math.abs(v) > 1e-6;
  const strzalka = ([ax, ay]: Punkt, [dx, dy]: Punkt, dl: number): readonly [string, string] => [lamana([[ax, ay], [ax + dx * (dl - 8), ay + dy * (dl - 8)]]), grot(ax + dx * dl, ay + dy * dl, dx, dy, 10)];
  const [px, py] = [-wy, wx];
  const [sN, sT] = [Math.sign(sily.N), Math.sign(sily.T)];
  // Dodatni moment na tej ściance kręci przeciwnie do zegara, gdy spód jest po prawej ręce idącego wzdłuż x.
  const zegar = sily.M * (wx * dol[1] - wy * dol[0]) < 0;
  const kat = (Math.atan2(wy, wx) * 180) / Math.PI;
  const l = zegar ? luk(x, y, 26, 26, kat - 55, kat + 55, 9) : luk(x, y, 26, 26, kat + 55, kat - 55, 9);
  const N = strzalka(sN > 0 ? [x + wx * 34, y + wy * 34] : [x + wx * 64, y + wy * 64], [sN * wx, sN * wy], 30);
  const T = strzalka([x + wx * 14 - px * sT * 17, y + wy * 14 - py * sT * 17], [sT * px, sT * py], 34);
  // Litera M stoi po drugiej stronie osi niż grot siły poprzecznej.
  const katM = ((kat - (sT || 1) * 52) * Math.PI) / 180;
  const podpis = (px0: number, py0: number, tekst: string) => <text x={px0} y={py0 + 4} textAnchor="middle">{tekst}</text>;
  return (
    <g pointerEvents="none" className={css.silyPrzekroju}>
      {jest(sily.N) ? <><path d={N[0]} /><path d={N[1]} />{podpis(x + wx * 74, y + wy * 74, 'N')}</> : null}
      {jest(sily.T) ? <><path d={T[0]} /><path d={T[1]} />{podpis(x + wx * 14 + px * sT * 30, y + wy * 14 + py * sT * 30, litera)}</> : null}
      {jest(sily.M) ? <><path d={l.linia} /><path d={l.grot} />{podpis(x + 38 * Math.cos(katM), y + 38 * Math.sin(katM), 'M')}</> : null}
    </g>
  );
}

/** Reakcje przy podporach, w tę stronę, w którą naprawdę działają. */
function Reakcje({ uklad, reakcje, rzut, wCzesci }: { uklad: Uklad; reakcje: readonly Reakcja[]; rzut: Rzut; wCzesci: (wezel: string) => boolean }) {
  const srodek = (Math.min(...uklad.wezly.map((w) => w.x)) + Math.max(...uklad.wezly.map((w) => w.x))) / 2;
  const naj = Math.max(...reakcje.map((q) => Math.abs(q.wartosc)), 1e-6);
  // Łuk momentu zajmuje miejsce nad strzałką poziomą, więc jej liczba schodzi pod nią.
  const zMomentem = new Set(reakcje.flatMap((q) => (q.ruch === 'wokolZ' && Math.abs(q.wartosc) > 1e-6 * naj ? [q.wezel] : [])));
  const rysunki = reakcje.flatMap((q): { q: Reakcja; linia: string; grot: string; podpis: PodpisRysunku; kierunek: Punkt }[] => {
    if (Math.abs(q.wartosc) < 1e-6 * naj) return [];
    const [x, y] = rzut.px(q.gdzie[0], q.gdzie[1]);
    const tekst = zJednostka(Math.abs(q.wartosc), q.jednostka);
    const naZewnatrz = q.gdzie[0] < srodek - 1e-6 ? -1 : 1;
    if (q.ruch === 'wokolZ') {
      const [a, b] = naZewnatrz < 0 ? [120, 240] : [-60, 60];
      const l = q.wartosc > 0 ? luk(x, y, 24, 24, a, b, 9) : luk(x, y, 24, 24, b, a, 9);
      return [{ q, linia: l.linia, grot: l.grot, podpis: { x: x + naZewnatrz * 4, y: y - 29, tekst, kotwica: naZewnatrz < 0 ? 'end' : 'start' }, kierunek: [naZewnatrz, 0] }];
    }
    const s = Math.sign(q.wartosc);
    const [dx, dy]: Punkt = [s * q.kierunek[0], -s * q.kierunek[1]];
    // Strzałka stoi po tej stronie podpory, po której nie ma prętów: pod nią albo na zewnątrz.
    const pionowa = Math.abs(dy) > 0.7;
    const strona: Punkt = pionowa ? [dx * Math.sign(dy), Math.abs(dy)] : [naZewnatrz * Math.abs(dx), dy * naZewnatrz * Math.sign(dx)];
    const [blisko, daleko] = [REAKCJA.od, REAKCJA.od + REAKCJA.dlugosc].map((d): Punkt => [x + strona[0] * d, y + strona[1] * d]) as [Punkt, Punkt];
    const doPodpory = dx * strona[0] + dy * strona[1] < 0;
    const [start, koniec] = doPodpory ? [daleko, blisko] : [blisko, daleko];
    return [{
      q, linia: lamana([start, [koniec[0] - dx * 8, koniec[1] - dy * 8]]), grot: grot(koniec[0], koniec[1], dx, dy, 10), kierunek: strona,
      podpis: pionowa ? { x: daleko[0] + 7, y: daleko[1], tekst, kotwica: 'start' } : zMomentem.has(q.wezel) ? { x: blisko[0], y: blisko[1] + 18, tekst, kotwica: naZewnatrz < 0 ? 'end' : 'start' } : { x: daleko[0], y: daleko[1] - 8, tekst, kotwica: naZewnatrz < 0 ? 'start' : 'end' },
    }];
  });
  const podpisy = rozstaw(rysunki.map(({ podpis, kierunek }) => ({ podpis, kierunek })));
  return (
    <g pointerEvents="none">
      {rysunki.map(({ q, linia, grot: g }) => <g key={q.symbol} className={css.silyPrzekroju} data-cien={!wCzesci(q.wezel) || undefined}><path d={linia} /><path d={g} /></g>)}
      {podpisy.map((p) => <Podpis key={`${p.tekst}-${p.x}-${p.y}`} {...p} mocny />)}
    </g>
  );
}

/** Kratownica: siła jest na całej długości pręta ta sama, więc zamiast przekroju stoi od razu przy pręcie. */
export function SilyKratownicy({ podstawa: { uklad, przyczyny }, rachunek, najwyzej }: { podstawa: Podstawa; rachunek: Rachunek; najwyzej: number }) {
  const telefon = useZapytanie(TELEFON);
  const reakcje = useMemo(() => reakcjePodpor(rachunek), [rachunek]);
  return (
    <Plotno uklad={uklad} margines={marginesy(uklad, telefon)} najwyzej={najwyzej} opis="Siły w prętach i reakcje" poczatkowa={900} svg={{ className: css.glowny }}>
      {(rzut) => (
        <>
          <SilyWPretach wynik={rachunek.wynik} stan={rachunek.stan} rzut={rzut} zapis={W4} />
          <Podpory uklad={uklad} rzut={rzut} /><Przeguby uklad={uklad} rzut={rzut} />
          <Obciazenia uklad={uklad} rzut={rzut} zapis={dana} pokaz={(o) => przyczyny.includes(przyczynaObciazenia(o))} />
          <Reakcje uklad={uklad} reakcje={reakcje} rzut={rzut} wCzesci={() => true} /><Nazwy uklad={uklad} rzut={rzut} />
        </>
      )}
    </Plotno>
  );
}
