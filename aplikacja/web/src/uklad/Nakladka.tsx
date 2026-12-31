/** Kreski i podpisy na bryle: siatka, osie prętów, obciążenia, podpory, wymiary i pręt, który idzie za kursorem. */
import { memo, useMemo } from 'react';
import type { Uklad } from '@strzemie/uklady';
import { zapis } from '../format.ts';
import { PISMO, poleTekstu, szerokoscTekstu, type PoleTekstu } from '../ui/etykiety.ts';
import { grot } from '../schemat/ksztalty.ts';
import { rzut, rzutKierunku, zUkosa, type Kamera, type Px } from '../kamera/rzut.ts';
import { dlugosc, jestPrzegubem, KIERUNKI, konce, linie, miedzy, odleglosc, OSIE, skrzyzowania, type IdKierunku, type Os, type Punkt } from '@strzemie/edycja/uklad';
import { przegubyPretow } from './przeguby.ts';
import { pretPod, promien, wezelPod } from './przyciaganie.ts';
import type { Wzgledem } from './kierunki.ts';
import { jakStanie, katKopii, podgladKopii } from './kopia.ts';
import { nazwyWezlow } from './nazwy.ts';
import { polaKolek } from './osie.ts';
import { bezZer, rozmiesc, type Rozmieszczenie } from './rozmieszczenie.ts';
import { jestZaznaczone, useRysowanie, type Cel, type KopiaWReku, type Zaznaczenie } from './stan.ts';
import type { WMiejscu } from './obwiednia.ts';
import { obwiedniaPretow, ukladPreta, wykresPretow, type WykresNaPrecie } from './wykres.ts';
import { jestObliczona, type Obliczona, type Widziany } from './wynik.ts';
import css from './rysunek.module.css';

interface Props {
  u: Uklad;
  k: Kamera;
  r: Rozmieszczenie;
  wynik: Widziany;
  /** Schemat pokazuje obciążenie razem z wykresem, a obwiednia sam wykres, bo obciążeń ma kilka naraz. */
  zObciazeniem: boolean;
  /** Miejsce, o którym mówią lista schematów i dymek. */
  miejsce: WMiejscu | null;
  waski: boolean;
  szer: number;
  wys: number;
}

/** Największa rzędna wykresu na konstrukcji, px. Obwiednia ma dwie krzywe, więc dostaje więcej miejsca, żeby się nie zlały. */
export const rzedna = (u: Pick<Uklad, 'obwiednia'>, waski: boolean): number => (u.obwiednia ? (waski ? 30 : 68) : 44);

export function Nakladka({ u, k, r, wynik, zObciazeniem, miejsce, waski, szer, wys }: Props) {
  const zaznaczone = useRysowanie((s) => s.zaznaczone);
  const wykres = useRysowanie((s) => s.wykres);
  const osie = useRysowanie((s) => s.osie);
  const otwierany = useRysowanie((s) => s.otwierany);
  if (otwierany !== null) return null;
  const wysokosc = rzedna(u, waski);
  const linie_ = !wykres || !jestObliczona(wynik) ? [] : wynik.obwiednia ? obwiedniaPretow(u, wynik, wynik.obwiednia, k, wykres, wysokosc) : wykresPretow(u, wynik, k, wykres, wysokosc, zObciazeniem ? 'wszystkie' : 'najwieksza', zObciazeniem ? r.podpisy.filter((p) => !p.ukryty && p.cel.co === 'wartosc') : []);
  const obciazenia = zObciazeniem || !wykres;
  return (
    <svg className={css.nakladka} width={szer} height={wys} aria-hidden>
      <Prety u={u} r={r} zaznaczone={zaznaczone} />
      {linie_.map((w) => <path key={w.pret} className={css.wykres} d={w.d} />)}
      {/* Wykres, wymiary i strzałki biegłyby przez siebie, więc przy wykresie zostają same podpory. */}
      {wykres ? null : <Wymiary r={r} />}
      <Podpory r={r} />
      {obciazenia ? <Obciazenia r={r} zaznaczone={zaznaczone} /> : null}
      <Wezly u={u} k={k} r={r} zaznaczone={zaznaczone} zajete={[...linie_.flatMap((w) => w.podpisy.map(poleTekstu)), ...polaKolek(u, k, osie, waski)]} />
      {obciazenia ? <Podpisy r={r} zaznaczone={zaznaczone} bezWymiarow={wykres !== null} /> : null}
      {wykres && jestObliczona(wynik) ? <Liczby u={u} k={k} w={wynik} wykresy={linie_} m={wynik.obwiednia ? miejsce : null} wysokosc={wysokosc} /> : null}
      <Zapowiedz k={k} waski={waski} />
      <Kopia u={u} k={k} waski={waski} />
      <Pioro u={u} k={k} />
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
      <path d={o.cienkie.map(([a, b, c, d]) => `M${a} ${b}L${c} ${d}`).join('')} />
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

function Wezly({ u, k, r, zaznaczone, zajete }: { u: Uklad; k: Kamera; r: Rozmieszczenie; zaznaczone: Zaznaczenie | null; zajete: readonly PoleTekstu[] }) {
  const kursor = useRysowanie((s) => (s.ciagnie || s.od ? null : s.kursor));
  const pod = kursor && wezelPod(u, k, kursor, promien());
  const wybrane = new Set(zaznaczone?.co === 'wezly' ? zaznaczone.ids : zaznaczone?.co === 'prety' ? u.prety.filter((p) => zaznaczone.ids.includes(p.id)).flatMap((p) => [p.od, p.do]) : []);
  return (
    <>
      {przegubyPretow(u, r.wezly).map((q) => <circle key={q.klucz} className={css.przegub} cx={q.x} cy={q.y} r={4.5} />)}
      {skrzyzowania(u).map((s) => { const [x, y] = rzut(k)(s.miejsce); return <circle key={s.prety.join()} className={css.mijaSie} cx={x} cy={y} r={6} />; })}
      {(u.laczniki ?? []).map((l) => { const [x, y] = r.wezly.get(l.a)!; return <rect key={l.id} className={css.lezy} x={x - 6} y={y - 6} width={12} height={12} />; })}
      {nazwyWezlow(u, k, r, new Set(pod ? [...wybrane, pod] : wybrane), zajete).map(({ wezel, x, y }) => <text key={wezel} className={css.litera} data-wybrany={wybrane.has(wezel) || undefined} data-nazwa={wezel} x={x} y={y}>{wezel}</text>)}
      {u.wezly.map((w) => {
        const [x, y] = r.wezly.get(w.id)!;
        const wybrany = jestZaznaczone(zaznaczone, 'wezly', w.id);
        const duzy = wybrany || pod === w.id;
        return (
          <g key={w.id}>
            {wybrany ? <circle className={css.obwodka} cx={x} cy={y} r={11} /> : null}
            <circle className={jestPrzegubem(u, w.id) ? css.przegub : css.wezel} cx={x} cy={y} r={duzy ? 6 : jestPrzegubem(u, w.id) ? 4.5 : 3.5} />
          </g>
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------- pręt za kursorem

const DOKAD: Record<Os, readonly [string, string]> = { x: ['w prawo', 'w lewo'], y: ['w górę', 'w dół'], z: ['ku sobie', 'w głąb'] };

const JAK: Record<Wzgledem['jak'], string> = { rownolegle: 'równolegle do', prostopadle: 'prostopadle do' };

function opisDlugosci(start: Punkt, cel: Cel): string {
  const L = `${bezZer(odleglosc(start, cel))}\u202fm`;

  if (cel.wzgledem) return `${L}, ${JAK[cel.wzgledem.jak]} ${cel.wzgledem.pret}`;

  if (cel.os) return `${L}, ${DOKAD[cel.os][cel[cel.os] >= start[cel.os] ? 0 : 1]}`;
  const kat = Math.round((Math.atan2(Math.abs(cel.y - start.y), Math.hypot(cel.x - start.x, cel.z - start.z)) * 180) / Math.PI);
  return kat % 90 === 0 ? L : `${L}, ${zapis(kat, 0)}°`;
}

function opisKopii({ sposob, razy }: KopiaWReku, start: Punkt, cel: Cel): string {
  const ile = razy > 1 ? `${razy}\u202f×\u202f` : '';

  switch (sposob) {
    case 'przesun': return `${ile}${opisDlugosci(start, cel)}`;
    case 'odbij': return 'Oś odbicia';
    case 'obroc': return `${ile}${bezZer(katKopii(start, cel))}°`;
  }
}

const NAD_KURSOREM_PX = 34;

function Pioro({ u, k }: { u: Uklad; k: Kamera }) {
  const s = useRysowanie();
  const E = rzut(k);
  const start = s.ciagnie === 'wezel' ? null : s.od;
  const { cel } = s;
  const naPrecie = s.kursor && !s.ciagnie && s.narzedzie && s.narzedzie !== 'pret' && wezelPod(u, k, s.kursor, promien()) === null ? pretPod(u, k, s.kursor, promien()) : null;
  const wskazany = naPrecie && u.prety.find((p) => p.id === naPrecie.id)!;
  const c = cel && E(cel);
  const o = start && E(start);
  const dymek = start && cel ? (s.kopia ? opisKopii(s.kopia, start, cel) : opisDlugosci(start, cel)) + (cel.srodek ? ', środek' : '') : '';
  const dlugi = dlugoscPodpisu(dymek);
  return (
    <>
      {s.ramka ? <rect className={css.ramka} x={s.ramka[0]} y={s.ramka[1]} width={s.ramka[2] - s.ramka[0]} height={s.ramka[3] - s.ramka[1]} /> : null}
      {wskazany ? <line className={css.duch} {...od(E(konce(u, wskazany)[0]), E(konce(u, wskazany)[1]))} /> : null}
      {wskazany && s.narzedzie === 'przegub' ? <circle className={css.przegub} {...srodekKola(u, wskazany.id, naPrecie.t, E)} r={4.5} /> : null}
      {s.strzalka && s.kursor ? <Strzalka k={k} gdzie={s.kursor} kierunek={s.strzalka} /> : null}
      {start && zUkosa(k) ? OSIE.map((os) => <line key={os} className={css.prowadnica} data-czynna={cel?.os === os || undefined} {...od(E({ ...start, [os]: start[os] - 30 }), E({ ...start, [os]: start[os] + 30 }))} />) : null}
      {cel && c && s.narzedzie === 'pret' && zUkosa(k) ? <NadPodloga u={u} cel={cel} E={E} /> : null}
      {cel && c && !cel.os ? Object.keys(cel.rowno ?? {}).map((os) => <Rowno key={os} u={u} os={os as Os} cel={cel} E={E} />) : null}
      {start && cel?.wzgledem ? <Wzor u={u} pret={cel.wzgledem.pret} E={E} /> : null}
      {o ? <circle className={css.wezel} cx={o[0]} cy={o[1]} r={5} /> : null}
      {cel && s.kopia?.sposob === 'odbij' ? OSIE.filter((os) => os !== s.kopia?.osLustra).map((os) => <line key={`lustro ${os}`} className={css.prowadnica} data-czynna="" data-lustro="" {...od(E({ ...cel, [os]: cel[os] - 30 }), E({ ...cel, [os]: cel[os] + 30 }))} />) : null}
      {o && c && s.kopia?.sposob !== 'odbij' ? <line className={s.kopia ? css.prowadnica : css.duch} data-czynna="" {...od(o, c)} /> : null}
      {c ? (
        <>
          {cel.wezel !== undefined ? <circle className={css.obwodka} cx={c[0]} cy={c[1]} r={11} />
            : cel.pret !== undefined ? <rect className={css.lezy} x={c[0] - 5} y={c[1] - 5} width={10} height={10} /> : <circle className={css.wezel} cx={c[0]} cy={c[1]} r={4} />}
          {cel.srodek && !start ? <text className={css.podpowiedz} x={c[0]} y={c[1] - 16} textAnchor="middle">środek</text> : null}
        </>
      ) : null}
      {start && cel && c && !s.wpis && odleglosc(start, cel) > 1e-3 ? (
        <g data-dymek="">
          <rect className={css.dymek} x={c[0] - dlugi / 2} y={c[1] - NAD_KURSOREM_PX - 17} width={dlugi} height={24} rx={6} />
          <text className={css.dymekTekst} x={c[0]} y={c[1] - NAD_KURSOREM_PX} textAnchor="middle">{dymek}</text>
        </g>
      ) : null}
    </>
  );
}
function Wzor({ u, pret: id, E }: { u: Uklad; pret: string; E: (p: Punkt) => Px }) {
  const p = u.prety.find((q) => q.id === id);

  if (!p) return null;

  const [a, b] = konce(u, p);

  return <line className={css.wzor} data-wzor={id} {...od(E(a), E(b))} />;
}

function Zapowiedz({ k, waski }: { k: Kamera; waski: boolean }) {
  const u = useRysowanie((s) => s.zapowiedz);

  return u ? <Duch u={u} k={k} waski={waski} /> : null;
}

function Duch({ u, k, waski, zObciazeniami = false }: { u: Uklad; k: Kamera; waski: boolean; zObciazeniami?: boolean }) {
  const r = useMemo(() => rozmiesc(u, k, waski), [u, k, waski]);

  return (
    <g className={css.zapowiedz} data-zapowiedz={u.prety.length}>
      {u.prety.map((p) => <line key={p.id} className={css.duch} {...od(r.wezly.get(p.od)!, r.wezly.get(p.do)!)} />)}
      <Podpory r={r} />
      {zObciazeniami ? <Obciazenia r={r} zaznaczone={null} /> : null}
    </g>
  );
}

function Kopia({ u, k, waski }: { u: Uklad; k: Kamera; waski: boolean }) {
  const s = useRysowanie();
  const jak = jakStanie(s);
  const { kopia } = s;
  const podglad = useMemo(() => (kopia ? podgladKopii(u, kopia, jak) : null), [u, kopia?.kawalek, kopia?.polacz, kopia?.sposob, JSON.stringify(jak)]);

  return podglad ? <Duch u={podglad} k={k} waski={waski} zObciazeniami /> : null;
}

function NadPodloga({ u, cel, E }: { u: Uklad; cel: Punkt; E: (p: Punkt) => Px }) {
  const podloga = linie(u, 'y')[0] ?? 0;

  if (Math.abs(cel.y - podloga) < 0.01) return null;

  const slad = { ...cel, y: podloga };
  const kreska = (os: 'x' | 'z') => od(E({ ...slad, [os]: slad[os] - SLAD_M }), E({ ...slad, [os]: slad[os] + SLAD_M }));

  return <g className={css.nadPodloga} data-nad-podloga=""><line className={css.wDol} {...od(E(cel), E(slad))} /><line {...kreska('x')} /><line {...kreska('z')} /></g>;
}

const SLAD_M = 0.25;

/** Siła, zanim ktoś ją puści: idzie w stronę, w którą się ją ciągnie. */
function Strzalka({ k, gdzie: [x, y], kierunek }: { k: Kamera; gdzie: Px; kierunek: IdKierunku }) {
  const [vx, vy, vz] = KIERUNKI[kierunek];
  const [ex, ey] = rzutKierunku({ ...k, s: 1 }, { x: vx, y: vy, z: vz });
  const [kx, ky] = [x + 56 * ex, y + 56 * ey];
  const dl = Math.hypot(ex, ey) || 1;
  return (
    <g data-dymek="">
      <line className={css.duch} x1={x} y1={y} x2={kx - 8 * ex} y2={ky - 8 * ey} />
      <path className={css.grot} d={grot(kx, ky, ex / dl, ey / dl, 12)} />
      <text className={css.podpowiedz} x={kx} y={ky - (kierunek === 'dol' ? -20 : NAD_KURSOREM_PX / 2)} textAnchor="middle">{KIERUNEK_SLOWEM[kierunek]}</text>
    </g>
  );
}
export const KIERUNEK_SLOWEM = { dol: 'w dół', gora: 'w górę', prawo: 'w prawo', lewo: 'w lewo', glab: 'w głąb', przod: 'ku sobie' } as const;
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
