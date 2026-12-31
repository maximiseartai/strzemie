/** Kreski i podpisy na bryle: siatka, osie prętów, obciążenia, podpory, wymiary i pręt, który idzie za kursorem. */
import { memo } from 'react';
import type { Uklad } from '@strzemie/uklady';
import { zapis } from '../format.ts';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { grot } from '../schemat/ksztalty.ts';
import { naPlaszczyznie, naWprost, rzut, rzutKierunku, zUkosa, type Kamera, type Px } from '../kamera/rzut.ts';
import { dlugosc, jestPrzegubem, KIERUNKI, konce, linie, maPrzegub, miedzy, odleglosc, OSIE, skrzyzowania, type IdKierunku, type Os, type Punkt } from './model.ts';
import { krokSiatki, plaszczyznaRobocza, poziomRoboczy, pretPod, promien, wezelPod } from './przyciaganie.ts';
import { bezZer, type Rozmieszczenie } from './rozmieszczenie.ts';
import { jestZaznaczone, useRysowanie, type Cel, type Zaznaczenie } from './stan.ts';
import type { WMiejscu } from './obwiednia.ts';
import { obwiedniaPretow, ukladPreta, wykresPretow, type WykresNaPrecie } from './wykres.ts';
import { jestObliczona, type Obliczona, type WynikRamy } from './wynik.ts';
import css from './rysunek.module.css';

interface Props {
  u: Uklad;
  k: Kamera;
  r: Rozmieszczenie;
  wynik: WynikRamy;
  /** Schemat pokazuje obciążenie razem z wykresem, a obwiednia sam wykres, bo obciążeń ma kilka naraz. */
  zObciazeniem: boolean;
  /** Miejsce, o którym mówią lista schematów i dymek. */
  miejsce: WMiejscu | null;
  telefon: boolean;
  szer: number;
  wys: number;
}

/** Największa rzędna wykresu na konstrukcji, px. Obwiednia ma dwie krzywe, więc dostaje więcej miejsca, żeby się nie zlały. */
export const rzedna = (u: Pick<Uklad, 'obwiednia'>, telefon: boolean): number => (u.obwiednia ? (telefon ? 30 : 68) : 44);

export function Nakladka({ u, k, r, wynik, zObciazeniem, miejsce, telefon, szer, wys }: Props) {
  const zaznaczone = useRysowanie((s) => s.zaznaczone);
  const wykres = useRysowanie((s) => s.wykres);
  const otwierany = useRysowanie((s) => s.otwierany);
  if (otwierany !== null) return null;
  const wysokosc = rzedna(u, telefon);
  const linie_ = !wykres || !jestObliczona(wynik) ? [] : wynik.obwiednia ? obwiedniaPretow(u, wynik, wynik.obwiednia, k, wykres, wysokosc) : wykresPretow(u, wynik, k, wykres, wysokosc, zObciazeniem ? 'wszystkie' : 'najwieksza');
  const obciazenia = zObciazeniem || !wykres;
  return (
    <svg className={css.nakladka} width={szer} height={wys} aria-hidden>
      <Siatka u={u} k={k} telefon={telefon} szer={szer} wys={wys} />
      <Prety u={u} r={r} zaznaczone={zaznaczone} />
      {linie_.map((w) => <path key={w.pret} className={css.wykres} d={w.d} />)}
      {/* Wykres, wymiary i strzałki biegłyby przez siebie, więc przy wykresie zostają same podpory. */}
      {wykres ? null : <Wymiary r={r} />}
      <Podpory r={r} />
      {obciazenia ? <Obciazenia r={r} zaznaczone={zaznaczone} /> : null}
      <Wezly u={u} k={k} r={r} zaznaczone={zaznaczone} telefon={telefon} />
      {obciazenia ? <Podpisy r={r} zaznaczone={zaznaczone} bezWymiarow={wykres !== null} /> : null}
      {wykres && jestObliczona(wynik) ? <Liczby u={u} k={k} w={wynik} wykresy={linie_} m={wynik.obwiednia ? miejsce : null} wysokosc={wysokosc} /> : null}
      <Pioro u={u} k={k} telefon={telefon} />
    </svg>
  );
}

const od = ([x1, y1]: Px, [x2, y2]: Px) => ({ x1, y1, x2, y2 });

// ---------------------------------------------------------------- to, co stoi

const Prety = memo(function Prety({ u, r, zaznaczone }: { u: Uklad; r: Rozmieszczenie; zaznaczone: Zaznaczenie | null }) {
  return u.prety.map((p) => {
    const [a, b] = [r.wezly.get(p.od)!, r.wezly.get(p.do)!];
    return <line key={p.id} className={css.os} data-wybrany={jestZaznaczone(zaznaczone, 'prety', p.id) || undefined} {...od(a, b)} />;
  });
});

const Wymiary = memo(function Wymiary({ r }: { r: Rozmieszczenie }) {
  return (
    <g className={css.wymiary}>
      {r.wymiary.linie.map(([x1, y1, x2, y2], i) => <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />)}
      {r.wymiary.kreski.map(([x1, y1, x2, y2], i) => <line key={`k${i}`} data-kreska="" x1={x1} y1={y1} x2={x2} y2={y2} />)}
    </g>
  );
});

export const Podpory = memo(function Podpory({ r }: { r: Rozmieszczenie }) {
  return r.podpory.map(({ wezel, transform, znak }) => (
    <g key={wezel} className={css.podpora} transform={transform} data-podpora={wezel}>
      <path className={css.podloze} d={znak.podloze} /><path d={znak.kreski + znak.naBelce} /><path className={css.bryly} d={znak.bryly} />
    </g>
  ));
});

export const Obciazenia = memo(function Obciazenia({ r, zaznaczone }: { r: Rozmieszczenie; zaznaczone: Zaznaczenie | null }) {
  return r.obciazenia.map((o) => (
    <g key={o.id} className={css.obciazenie} data-wybrane={jestZaznaczone(zaznaczone, 'obciazenie', o.id) || undefined}>
      {o.pasma.map((d) => <path key={d} className={css.pasmo} d={d} />)}
      <path className={css.cienka} d={o.cienkie.map(([a, b, c, d]) => `M${a} ${b}L${c} ${d}`).join('')} />
      <path className={css.gruba} d={o.grube.map(([a, b, c, d]) => `M${a} ${b}L${c} ${d}`).join('') + o.luki} />
      <path className={css.grot} d={o.groty} />
    </g>
  ));
});

const Podpisy = memo(function Podpisy({ r, zaznaczone, bezWymiarow }: { r: Rozmieszczenie; zaznaczone: Zaznaczenie | null; bezWymiarow: boolean }) {
  return r.podpisy.map((p) => (p.ukryty || (bezWymiarow && p.cel.co === 'wymiar') ? null : (
    <text
      key={p.klucz} className={p.cel.co === 'wymiar' ? css.wymiar : css.wartosc} x={p.x} y={p.y} textAnchor={p.kotwica}
      data-wybrane={(p.cel.co === 'wartosc' && jestZaznaczone(zaznaczone, 'obciazenie', p.cel.id)) || undefined}
    >
      {p.tekst}
    </text>
  )));
});

/** Liczby leżą na kropce wskazania, bo kropka jeździ za kursorem i zasłaniałaby cyfry. */
export function Liczby({ u, k, w, wykresy, m, wysokosc }: { u: Uklad; k: Kamera; w: Obliczona; wykresy: readonly WykresNaPrecie[]; m: WMiejscu | null; wysokosc: number }) {
  const miejsce = m && ukladPreta(u, k, m.sila.nr, m.gdzie.co, Math.abs(w.naj[m.gdzie.co].wartosc), wysokosc).punkt(m.gdzie.x, m.sila.wartosc);
  return (
    <>
      {miejsce ? <g className={css.wskazanie}><line {...od(miejsce.stopa, miejsce.szczyt)} /><circle cx={miejsce.szczyt[0]} cy={miejsce.szczyt[1]} r={4} /></g> : null}
      {wykresy.flatMap((q) => q.podpisy.map((p) => <text key={`${q.pret}${p.x}${p.y}`} className={css.rzedna} x={p.x} y={p.y} textAnchor={p.kotwica}>{p.tekst}</text>))}
    </>
  );
}

function Wezly({ u, k, r, zaznaczone, telefon }: { u: Uklad; k: Kamera; r: Rozmieszczenie; zaznaczone: Zaznaczenie | null; telefon: boolean }) {
  const kursor = useRysowanie((s) => (s.ciagnie || s.od ? null : s.kursor));
  const pod = kursor && wezelPod(u, k, kursor, promien(telefon));
  // Litery stoją tylko przy tym, o czym mówi lewy pasek.
  const litery = new Set(zaznaczone?.co === 'wezly' ? zaznaczone.ids : zaznaczone?.co === 'prety' ? u.prety.filter((p) => zaznaczone.ids.includes(p.id)).flatMap((p) => [p.od, p.do]) : []);
  return (
    <>
      {u.prety.flatMap((p) => (['od', 'do'] as const).flatMap((q) => {
        if (!maPrzegub(p, q) || p.praca || jestPrzegubem(u, p[q])) return [];
        // Przegub ma stronę: kółko stoi na pręcie, który zwalnia, a nie na węźle.
        const [a, b] = [r.wezly.get(p[q])!, r.wezly.get(p[q === 'od' ? 'do' : 'od'])!];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [<circle key={p.id + q} className={css.przegub} cx={a[0] + ((b[0] - a[0]) / L) * 10} cy={a[1] + ((b[1] - a[1]) / L) * 10} r={4.5} />];
      }))}
      {skrzyzowania(u).map((s) => { const [x, y] = rzut(k)(s.miejsce); return <circle key={s.prety.join()} className={css.mijaSie} cx={x} cy={y} r={6} />; })}
      {(u.laczniki ?? []).map((l) => { const [x, y] = r.wezly.get(l.a)!; return <rect key={l.id} className={css.lezy} x={x - 6} y={y - 6} width={12} height={12} />; })}
      {u.wezly.map((w) => {
        const [x, y] = r.wezly.get(w.id)!;
        const wybrany = jestZaznaczone(zaznaczone, 'wezly', w.id);
        const duzy = wybrany || pod === w.id;
        return (
          <g key={w.id}>
            {wybrany ? <circle className={css.obwodka} cx={x} cy={y} r={11} /> : null}
            <circle className={jestPrzegubem(u, w.id) ? css.przegub : css.wezel} cx={x} cy={y} r={duzy ? 6 : jestPrzegubem(u, w.id) ? 4.5 : 3.5} />
            {litery.has(w.id) ? <text className={css.litera} x={x + 12} y={y - 12}>{w.id}</text> : null}
          </g>
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------- siatka

/** Widać ją tylko wtedy, gdy ktoś rysuje albo ciągnie węzeł. Leży tam, gdzie trafi następny punkt. */
function Siatka({ u, k, telefon, szer, wys }: { u: Uklad; k: Kamera; telefon: boolean; szer: number; wys: number }) {
  const rysuje = useRysowanie((s) => s.narzedzie === 'pret' || s.ciagnie !== null);
  const poczatek = useRysowanie((s) => s.od);
  const plaszczyzna = useRysowanie((s) => s.plaszczyzna);
  const poziom = useRysowanie((s) => s.poziom);
  if (!rysuje) return null;
  const E = rzut(k);
  if (!zUkosa(k)) {
    const os = naWprost(k);
    const [a, b] = OSIE.filter((q) => q !== os) as [Os, Os];
    const krok = krokSiatki(k.s, telefon);
    const [p, q] = [naPlaszczyznie(k, [0, 0], os, 0)!, naPlaszczyznie(k, [szer, wys], os, 0)!];
    const kreski = (wzdluz: Os, inna: Os) => {
      const [od_, dokad] = [Math.min(p[wzdluz], q[wzdluz]), Math.max(p[wzdluz], q[wzdluz])];
      return Array.from({ length: Math.max(0, Math.floor(dokad / krok) - Math.ceil(od_ / krok) + 1) }, (_, i) => (Math.ceil(od_ / krok) + i) * krok).map((v) => {
        const [x1, y1] = E({ x: 0, y: 0, z: 0, [wzdluz]: v, [inna]: p[inna] });
        const [x2, y2] = E({ x: 0, y: 0, z: 0, [wzdluz]: v, [inna]: q[inna] });
        return `M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`;
      }).join('');
    };
    return <path className={css.siatka} d={kreski(a, b) + kreski(b, a)} />;
  }
  const w = { od: poczatek, plaszczyzna, poziom };
  const os = plaszczyznaRobocza(k, w);
  const wartosc = poziomRoboczy(u, k, os, w);
  const [a, b] = OSIE.filter((q) => q !== os) as [Os, Os];
  const zakres = (q: Os): [number, number] => { const l = linie(u, q); return [Math.floor((l[0] ?? (q === 'z' ? -4 : 0)) - 2), Math.ceil((l.at(-1) ?? (q === 'z' ? 0 : 6)) + 2)]; };
  const [[a0, a1], [b0, b1]] = [zakres(a), zakres(b)];
  const P = (x: number, y: number): string => { const [px, py] = E({ x: 0, y: 0, z: 0, [os]: wartosc, [a]: x, [b]: y }); return `${f(px)} ${f(py)}`; };
  const co = (od_: number, dokad: number) => Array.from({ length: dokad - od_ + 1 }, (_, i) => od_ + i);
  return (
    <>
      <path className={css.plaszczyzna} d={`M${P(a0, b0)}L${P(a1, b0)}L${P(a1, b1)}L${P(a0, b1)}Z`} />
      <path className={css.siatka} d={co(a0, a1).map((x) => `M${P(x, b0)}L${P(x, b1)}`).join('') + co(b0, b1).map((y) => `M${P(a0, y)}L${P(a1, y)}`).join('')} />
    </>
  );
}
const f = (v: number): number => Math.round(v * 10) / 10;

// ---------------------------------------------------------------- pręt za kursorem

const DOKAD: Record<Os, readonly [string, string]> = { x: ['w prawo', 'w lewo'], y: ['w górę', 'w dół'], z: ['ku sobie', 'w głąb'] };

function opisDlugosci(start: Punkt, cel: Cel): string {
  const L = `${bezZer(odleglosc(start, cel))}\u202fm`;
  if (cel.os) return `${L}, ${DOKAD[cel.os][cel[cel.os] >= start[cel.os] ? 0 : 1]}`;
  const kat = Math.round((Math.atan2(Math.abs(cel.y - start.y), Math.hypot(cel.x - start.x, cel.z - start.z)) * 180) / Math.PI);
  return kat % 90 === 0 ? L : `${L}, ${zapis(kat, 0)}°`;
}

function Pioro({ u, k, telefon }: { u: Uklad; k: Kamera; telefon: boolean }) {
  const s = useRysowanie();
  const E = rzut(k);
  const start = s.ciagnie === 'wezel' ? null : s.od;
  const { cel } = s;
  const naPrecie = s.kursor && !s.ciagnie && s.narzedzie && s.narzedzie !== 'pret' && wezelPod(u, k, s.kursor, promien(telefon)) === null ? pretPod(u, k, s.kursor, promien(telefon)) : null;
  const wskazany = naPrecie && u.prety.find((p) => p.id === naPrecie.id)!;
  const c = cel && E(cel);
  const o = start && E(start);
  const dlugi = start && cel && dlugoscPodpisu(opisDlugosci(start, cel));
  // Palec zasłaniałby dymek, więc na telefonie stoi on wyżej.
  const wyzej = telefon ? 70 : 34;
  return (
    <>
      {s.ramka ? <rect className={css.ramka} x={s.ramka[0]} y={s.ramka[1]} width={s.ramka[2] - s.ramka[0]} height={s.ramka[3] - s.ramka[1]} /> : null}
      {wskazany ? <line className={css.duch} {...od(E(konce(u, wskazany)[0]), E(konce(u, wskazany)[1]))} /> : null}
      {wskazany && s.narzedzie === 'przegub' ? <circle className={css.przegub} {...srodekKola(u, wskazany.id, naPrecie!.t, E)} r={4.5} /> : null}
      {s.strzalka && s.kursor ? <Strzalka k={k} gdzie={s.kursor} kierunek={s.strzalka} wyzej={wyzej} /> : null}
      {start && zUkosa(k) ? OSIE.map((os) => <line key={os} className={css.prowadnica} data-czynna={cel?.os === os || undefined} {...od(E({ ...start, [os]: start[os] - 30 }), E({ ...start, [os]: start[os] + 30 }))} />) : null}
      {cel && c && !cel.os ? Object.keys(cel.rowno ?? {}).map((os) => <Rowno key={os} u={u} os={os as Os} cel={cel} E={E} />) : null}
      {o ? <circle className={css.wezel} cx={o[0]} cy={o[1]} r={5} /> : null}
      {o && c ? <line className={css.duch} {...od(o, c)} /> : null}
      {c && cel ? (
        <>
          {cel.wezel !== undefined ? <circle className={css.obwodka} cx={c[0]} cy={c[1]} r={11} />
            : cel.pret !== undefined ? <rect className={css.lezy} x={c[0] - 5} y={c[1] - 5} width={10} height={10} /> : <circle className={css.wezel} cx={c[0]} cy={c[1]} r={4} />}
          {cel.srodek && !start ? <text className={css.podpowiedz} x={c[0]} y={c[1] - 16} textAnchor="middle">środek</text> : null}
        </>
      ) : null}
      {start && cel && c && dlugi && !s.wpis && odleglosc(start, cel) > 1e-3 ? (
        <g data-dymek="">
          <rect className={css.dymek} x={c[0] - dlugi / 2} y={c[1] - wyzej - 17} width={dlugi} height={24} rx={6} />
          <text className={css.dymekTekst} x={c[0]} y={c[1] - wyzej} textAnchor="middle">{opisDlugosci(start, cel)}{cel.srodek ? ', środek' : ''}</text>
        </g>
      ) : null}
    </>
  );
}
/** Siła, zanim ktoś ją puści: idzie w stronę, w którą się ją ciągnie. */
function Strzalka({ k, gdzie: [x, y], kierunek, wyzej }: { k: Kamera; gdzie: Px; kierunek: IdKierunku; wyzej: number }) {
  const [vx, vy, vz] = KIERUNKI[kierunek];
  const [ex, ey] = rzutKierunku({ ...k, s: 1 }, { x: vx, y: vy, z: vz });
  const [kx, ky] = [x + 56 * ex, y + 56 * ey];
  const dl = Math.hypot(ex, ey) || 1;
  return (
    <g data-dymek="">
      <line className={css.duch} x1={x} y1={y} x2={kx - 8 * ex} y2={ky - 8 * ey} />
      <path className={css.grot} d={grot(kx, ky, ex / dl, ey / dl, 12)} />
      <text className={css.podpowiedz} x={kx} y={ky - (kierunek === 'dol' ? -20 : wyzej / 2)} textAnchor="middle">{KIERUNEK_SLOWEM[kierunek]}</text>
    </g>
  );
}
const KIERUNEK_SLOWEM = { dol: 'w dół', gora: 'w górę', prawo: 'w prawo', lewo: 'w lewo', glab: 'w głąb', przod: 'ku sobie' } as const;
const dlugoscPodpisu = (t: string): number => szerokoscTekstu(t, PISMO) + 24;
/** Gdzie stanie przegub: przy bliższym końcu na samym pręcie, a dalej od końców pod kursorem. */
function srodekKola(u: Uklad, id: string, t: number, E: (p: Punkt) => Px): { cx: number; cy: number } {
  const p = u.prety.find((q) => q.id === id)!;
  const [a, b] = konce(u, p).map(E) as [Px, Px];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const w = t < 0.3 ? 10 / L : t > 0.7 ? 1 - 10 / L : t;
  const [cx, cy] = E(miedzy(...konce(u, p), dlugosc(u, p) > 0 ? w : 0));
  return { cx, cy };
}

/** Kreska do węzła, z którym koniec stanie równo. */
function Rowno({ u, os, cel, E }: { u: Uklad; os: Os; cel: Cel; E: (p: Punkt) => Px }) {
  const rowne = u.wezly.filter((w) => Math.abs(w[os] - cel[os]) < 1e-3).sort((a, b) => odleglosc(a, cel) - odleglosc(b, cel))[0];
  return rowne && odleglosc(rowne, cel) > 0.01 ? <line className={css.prowadnica} data-czynna="" {...od(E(rowne), E(cel))} /> : null;
}
