/**
 * Słup w przestrzeni, z prętami w środku i siłą na głowicy. Odsunięcie siły od osi to mimośród, więc moment zmienia się przez pociągnięcie strzałki.
 * Przerywana linia między górą a dołem to droga siły: im dalej od osi słupa biegnie, tym większy tam moment.
 */
import { useLayoutEffect, useMemo, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { flushSync } from 'react-dom';
import { Maximize } from 'lucide-react';
import { osiePreta, wiersz } from '@strzemie/uklady';
import { zapis, zJednostka } from '../format.ts';
import { Legenda } from '../scena/Legenda.tsx';
import { RAMPA } from '../scena/mapy.ts';
import { grot } from '../schemat/ksztalty.ts';
import { odwolajGest, zakonczGestUkladu, zmienUklad, useZeStropu } from '../stan/uklad.ts';
import { pokazPanel } from '../stan/widok.ts';
import { iloczyn, KIERUNKI_KAMERY, jedz, naPlaszczyznie, obroc, osieKamery, przesunKamere, przybliz, rzut, useKamera, zatrzymajKamere, type Kamera, type Px } from '../uklad/kamera.ts';
import { gabaryt, konce, pret, wWezle, type Punkt } from '@strzemie/edycja/uklad';
import { Przycisk } from '../ui/index.tsx';
import { utworzBryle, type BrylaSlupa, type OpisBryly, type Sasiad } from './bryla.ts';
import { ksztalt, naObrazie, powiekszenie } from './ksztalt.ts';
import { mozliwe, wysokoscSlupa, zmienSily } from '@strzemie/edycja/slup';
import { zRamy } from './otworz.ts';
import { useRozmiar } from './rozmiar.ts';
import { otworzGrupe, ustawStan, useStanSlupa } from './stan.ts';
import { miedzyTrzema, wytezenieNaWysokosci, type PoliczonySlup } from './wynik.ts';
import type { WynikZestawu } from '@strzemie/silnik';
import css from './slup.module.css';

interface Props {
  w: PoliczonySlup;
  nr: number;
  sam: boolean;
  telefon: boolean;
  /** Próba dokłada siły po kolei: mnożnik i słup policzony przy tym mnożniku. */
  proba?: { k: number; z: WynikZestawu };
}

const SILA = { dlugosc: 74, luz: 6 } as const;
/** Dalej niż tyle siły na obrazie nie odsuwamy, m. Przy bardzo małej sile mimośród ucieka w nieskończoność. */
const NAJDALEJ = 1.5;
const punkt = ({ 0: x, 1: y, 2: z }: ArrayLike<number>): Punkt => ({ x: x!, y: y!, z: z! });

/** Wszystko, co w słupie nie zależy od tego, skąd się na niego patrzy. */
function opis(w: PoliczonySlup, z: WynikZestawu, nr: number, k: number, kolory: boolean, sam: boolean): OpisBryly & { mimosrody: [dol: Punkt, gora: Punkt] | null } {
  const { u, e, s } = w;
  const pierwszy = pret(u, e.prety[0]!);
  const [A] = konce(u, pierwszy);
  const { osie } = osiePreta(...konce(u, pierwszy), pierwszy.obrot);
  const L = wysokoscSlupa(u, e);
  const [ex, ey, ez] = [wiersz(osie, 0), wiersz(osie, 1), wiersz(osie, 2)];
  const kszt = ksztalt(s, nr);
  const trzy = wytezenieNaWysokosci(z, s.dlugosci);
  const swoje = new Set(e.prety);
  const ostatni = konce(u, pret(u, e.prety.at(-1)!))[1];
  const sasiedzi = [A, ostatni].flatMap((wezel): Sasiad[] => wWezle(u, wezel.id).filter((p) => !swoje.has(p.id)).map((p) => {
    const [a, b] = konce(u, p);
    const dalej = a.id === wezel.id ? b : a;
    const d = Math.hypot(dalej.x - wezel.x, dalej.y - wezel.y, dalej.z - wezel.z);
    const ile = Math.min(0.75, d / 3) / d;
    const g = gabaryt(u.przekroje.find((q) => q.id === p.przekroj)!);
    return { od: [wezel.x, wezel.y, wezel.z], do: [wezel.x + (dalej.x - wezel.x) * ile, wezel.y + (dalej.y - wezel.y) * ile, wezel.z + (dalej.z - wezel.z) * ile], h: g.h / 1000, b: g.b / 1000 };
  }));
  const utwierdzony = (v: typeof A) => v.podpora?.wiezy.wokolZ === 'zablokowany';
  const { N, pion, bok } = z.zestaw;
  /** Gdzie na końcu słupa leży siła, żeby dać taki moment. */
  const odsun = (M: number, Mbok: number, p: typeof A): Punkt => {
    const [y, v] = [M / N, -Mbok / N].map((q) => Math.min(Math.max(q!, -NAJDALEJ), NAJDALEJ)) as [number, number];
    return { x: p.x + ey[0] * y + ez[0] * v, y: p.y + ey[1] * y + ez[1] * v, z: p.z + ey[2] * y + ez[2] * v };
  };
  return {
    dol: [A.x, A.y, A.z], L, osie, przekroj: s.dane.przekroj, geometria: s.wynik.geometria, zbrojenie: e.zbrojenie, przesuniecie: naObrazie(kszt.przy(k), powiekszenie(kszt, L), L),
    kolor: (t) => {
      if (!kolory) return ['var(--dane-1)', 'var(--tlo)', 0.25];
      const v = miedzyTrzema(trzy, t);
      if (v > 1 + 1e-6) return ['var(--zle)', 'var(--zle)', 0];
      return v < 0.5 ? ['var(--dane-1)', 'var(--dane-2)', 2 * Math.max(v, 0)] : ['var(--dane-2)', 'var(--dane-3)', 2 * v - 1];
    },
    naDole: ex[1] > 0 && A.podpora ? (utwierdzony(A) ? 'blok' : 'przegub') : null,
    naGorze: sam && ostatni.podpora ? (utwierdzony(ostatni) ? 'blok' : 'plyta') : null,
    sasiedzi, mimosrody: N > 1 ? [odsun(pion.poczatek, bok.poczatek, A), odsun(pion.koniec, bok.koniec, ostatni)] : null,
  };
}

/** Punkty, które mają się zmieścić na obrazie. */
function skrajne(o: ReturnType<typeof opis>): Punkt[] {
  const ex = wiersz(o.osie, 0);
  const [x, y, z] = o.dol;
  const a = o.naDole ? Math.max(0.55, (2 * Math.max(o.geometria.h, o.geometria.b)) / 1000) / 2 : Math.max(o.geometria.h, o.geometria.b) / 2000;
  const g = o.naGorze === 'plyta' ? 1.9 * a : a;
  const wokol = (px: number, py: number, pz: number, r: number): Punkt[] => [[-r, -r], [r, -r], [r, r], [-r, r]].map(([p, q]) => ({ x: px + p!, y: py, z: pz + q! }));
  return [
    ...wokol(x, y - (o.naDole ? (o.naDole === 'przegub' ? 0.42 : 0.32) : 0), z, a), ...wokol(x + ex[0] * o.L, y + ex[1] * o.L + (o.naGorze === 'blok' ? 0.3 : 0), z + ex[2] * o.L, g),
    ...o.sasiedzi.map((s) => punkt(s.do)), ...(o.mimosrody ?? []),
  ];
}

/** Kamera, w której cały słup ze strzałką i podpisem mieści się w tym miejscu. Podpisy mają stały rozmiar w pikselach. */
function kadruj(punkty: readonly Punkt[], szer: number, wys: number, strona: Pick<Kamera, 'az' | 'el'>, waski: boolean): Kamera {
  const os = osieKamery(strona);
  const [a, b] = [punkty.map((p) => iloczyn(p, os.prawo)), punkty.map((p) => iloczyn(p, os.gora))];
  const [x0, x1, y0, y1] = [Math.min(...a), Math.max(...a), Math.min(...b), Math.max(...b)];
  const [lewo, prawo, gora, dol] = waski ? [8, 8, SILA.dlugosc + 30, 12] : [40, 40, SILA.dlugosc + 48, 56];
  const s = Math.min((szer - lewo - prawo) / Math.max(x1 - x0, 0.1), (wys - gora - dol) / Math.max(y1 - y0, 0.1), 320);
  return { az: strona.az, el: strona.el, s, srodek: { x: 0, y: 0, z: 0 }, cx: lewo + (szer - lewo - prawo) / 2 - (s * (x0 + x1)) / 2, cy: gora + (wys - gora - dol) / 2 + (s * (y0 + y1)) / 2 };
}

type Gest = { co: 'obrot'; az: number; el: number } | { co: 'przesun' } | { co: 'sila'; koniec: 'gora' | 'dol'; start: Punkt; chwyt: Punkt | null; klucz: string };

export function Slup3D({ w, nr, sam, telefon, proba }: Props) {
  const [podlacz, { szer, wys }, ref] = useRozmiar<HTMLDivElement>();
  const plotno = useRef<HTMLCanvasElement>(null);
  const bryla = useRef<BrylaSlupa | null>(null);
  const k = useKamera();
  const kolory = useStanSlupa((s) => s.kolory);
  const widok = useStanSlupa((s) => s.widok);
  const z = proba?.z ?? w.s.wynik.zestawy[nr]!;
  const mnoznik = proba?.k ?? 1;
  const o = useMemo(() => opis(w, z, nr, mnoznik, kolory, sam), [w, z, nr, mnoznik, kolory, sam]);
  // Siły z ramy i ze stropu mają właściciela gdzie indziej, więc na słupie się ich nie chwyta.
  const swoje = useZeStropu() === null && sam && !proba;
  const wolno = useMemo(() => (swoje ? mozliwe(w.u) : { gora: false, dol: false, H: false }), [w.u, swoje]);
  const palce = useRef(new Map<number, Px>());
  const wReku = useRef<{ gest: Gest; od: Px; ostatnio: Px; ruszyl: boolean } | null>(null);
  const szczypta = useRef<{ odstep: number; srodek: Px } | null>(null);

  useLayoutEffect(() => {
    bryla.current = utworzBryle(plotno.current!);
    const el = ref.current!;
    return () => {
      przesunKamere(el.getBoundingClientRect().left, 0);
      bryla.current?.zwolnij();
      bryla.current = null;
    };
  }, []);

  // Kadr zależy od wymiarów słupa, a nie od sił, więc strzałka w ręku nie rusza obrazem.
  const wymiary = JSON.stringify([szer, wys, telefon, o.dol, o.L, o.przekroj, o.naDole, o.naGorze, o.sasiedzi.length]);
  const kadr = (strona: Pick<Kamera, 'az' | 'el'>) => kadruj(skrajne({ ...o, mimosrody: null }), szer, wys, strona, telefon);
  useLayoutEffect(() => {
    if (szer === 0 || wys === 0) return;
    const { widok: strona } = useStanSlupa.getState();
    // Rysunek ramy leży pod paskiem, a słup obok niego, więc ten sam obraz zaczyna się w innym miejscu.
    if (zRamy.jest) przesunKamere(-ref.current!.getBoundingClientRect().left, 0);
    const cel = kadr(strona ? KIERUNKI_KAMERY[strona] : useKamera.getState());
    jedz(cel, !zRamy.jest);
    zRamy.jest = false;
  }, [wymiary]);
  const patrzono = useRef(widok);
  useLayoutEffect(() => {
    if (widok && widok !== patrzono.current && szer > 0) jedz(kadr(KIERUNKI_KAMERY[widok]));
    patrzono.current = widok;
  }, [widok]);

  useLayoutEffect(() => {
    if (szer === 0) return;
    bryla.current?.rozmiar(szer, wys);
    bryla.current?.zbuduj(o);
    bryla.current?.rysuj(useKamera.getState());
  }, [o, szer, wys]);
  useLayoutEffect(() => { bryla.current?.rysuj(k); }, [k]);

  useLayoutEffect(() => {
    const el = ref.current!;
    const kolko = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      przybliz([e.clientX - r.left, e.clientY - r.top], Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)));
    };
    el.addEventListener('wheel', kolko, { passive: false });
    return () => el.removeEventListener('wheel', kolko);
  }, []);

  const E = rzut(k);
  const ex = wiersz(o.osie, 0);
  const glowica: Punkt = { x: o.dol[0] + ex[0] * o.L, y: o.dol[1] + ex[1] * o.L, z: o.dol[2] + ex[2] * o.L };
  const srodek = szer > 0 ? { gora: E(glowica), dol: E(punkt(o.dol)) } : null;
  const calosc = szer === 0 || Math.abs(Math.log(k.s / kadr(k).s)) < 0.12 && srodek !== null && srodek.gora[1] > 20 && srodek.dol[1] < wys && srodek.dol[0] > 0 && srodek.dol[0] < szer;

  const gdzie = (e: { clientX: number; clientY: number }): Px => { const r = ref.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  /** Punkt poziomej płaszczyzny pod kursorem. Gdy widać ją z krawędzi, ruch idzie wzdłuż ekranu. */
  const naPoziomie = (px: Px, y: number): Punkt | null => (Math.abs(osieKamery(k).oko.y) > 0.12 ? naPlaszczyznie(k, px, 'y', y) : null);

  function nacisnij(e: PointerEvent<HTMLDivElement>): void {
    if (e.target instanceof Element && e.target.closest('button')) return;
    const px = gdzie(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    palce.current.set(e.pointerId, px);
    zatrzymajKamere();
    if (palce.current.size === 2) {
      if (wReku.current?.gest.co === 'sila') odwolajGest(wReku.current.gest.klucz);
      wReku.current = null;
      const [a, b] = [...palce.current.values()] as [Px, Px];
      szczypta.current = { odstep: Math.hypot(a[0] - b[0], a[1] - b[1]), srodek: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
      return;
    }
    if (palce.current.size > 2) return;
    const uchwyt = e.target instanceof Element ? e.target.closest('[data-uchwyt]')?.getAttribute('data-uchwyt') : null;
    if (document.activeElement instanceof HTMLElement && !uchwyt) document.activeElement.blur();
    let gest: Gest = e.button === 0 ? { co: 'obrot', az: k.az, el: k.el } : { co: 'przesun' };
    if (e.button === 0 && (uchwyt === 'gora' || uchwyt === 'dol') && o.mimosrody) {
      const start = o.mimosrody[uchwyt === 'gora' ? 1 : 0];
      gest = { co: 'sila', koniec: uchwyt, start, chwyt: naPoziomie(px, start.y), klucz: `mimosrod:${e.timeStamp}` };
    }
    wReku.current = { gest, od: px, ostatnio: px, ruszyl: false };
  }

  function rusz(e: PointerEvent<HTMLDivElement>): void {
    const px = gdzie(e);
    if (palce.current.has(e.pointerId)) palce.current.set(e.pointerId, px);
    const s = szczypta.current;
    if (s) {
      if (palce.current.size !== 2) return;
      const [a, b] = [...palce.current.values()] as [Px, Px];
      const nowa = { odstep: Math.hypot(a[0] - b[0], a[1] - b[1]), srodek: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Px };
      przybliz(s.srodek, nowa.odstep / s.odstep);
      przesunKamere(nowa.srodek[0] - s.srodek[0], nowa.srodek[1] - s.srodek[1]);
      szczypta.current = nowa;
      return;
    }
    const r = wReku.current;
    if (!r) return;
    if (!r.ruszyl && Math.hypot(px[0] - r.od[0], px[1] - r.od[1]) < (e.pointerType === 'touch' ? 8 : 3)) return;
    r.ruszyl = true;
    const { gest } = r;
    if (gest.co === 'przesun') przesunKamere(px[0] - r.ostatnio[0], px[1] - r.ostatnio[1]);
    else if (gest.co === 'obrot') {
      obroc(gest.az - (px[0] - r.od[0]) * 0.008, gest.el + (px[1] - r.od[1]) * 0.008);
      ustawStan({ widok: null });
    } else przesunSile(gest, r.od, px, e.altKey);
    r.ostatnio = px;
  }

  function przesunSile({ koniec, start, chwyt, klucz }: Extract<Gest, { co: 'sila' }>, od: Px, px: Px, dokladnie: boolean): void {
    const teraz = chwyt && naPoziomie(px, start.y);
    const { prawo } = osieKamery(k);
    const cel: Punkt = teraz && chwyt ? { x: start.x + teraz.x - chwyt.x, y: start.y, z: start.z + teraz.z - chwyt.z }
      : { x: start.x + (prawo.x * (px[0] - od[0])) / k.s, y: start.y, z: start.z + (prawo.z * (px[0] - od[0])) / k.s };
    const os = koniec === 'gora' ? glowica : punkt(o.dol);
    const [ey, ez] = [wiersz(o.osie, 1), wiersz(o.osie, 2)];
    const v = { x: cel.x - os.x, y: 0, z: cel.z - os.z };
    const krok = dokladnie ? 0.001 : 0.005;
    // W osi słupa siła się zatrzaskuje, osobno w każdym kierunku.
    const zatrzask = (m: number) => (!dokladnie && Math.abs(m) * k.s < 6 ? 0 : Math.round(m / krok) * krok);
    const [y, b] = [zatrzask(v.x * ey[0] + v.z * ey[2]), zatrzask(v.x * ez[0] + v.z * ez[2])];
    const { N } = z.zestaw;
    const zaokr = (m: number) => Math.round(m * 10) / 10 + 0;
    zmienUklad((u) => zmienSily(u, nr, koniec === 'gora' ? { gora: zaokr(-N * y), goraBok: zaokr(N * b) } : { dol: zaokr(-N * y), dolBok: zaokr(N * b) }), klucz);
  }

  function pusc(e: PointerEvent<HTMLDivElement>): void {
    palce.current.delete(e.pointerId);
    if (szczypta.current) {
      if (palce.current.size === 0) szczypta.current = null;
      return;
    }
    const r = wReku.current;
    wReku.current = null;
    if (!r) return;
    if (r.gest.co === 'sila') {
      if (e.type === 'pointercancel') odwolajGest(r.gest.klucz);
      zakonczGestUkladu();
      if (!r.ruszyl) otworzGrupe('sily');
      return;
    }
    if (r.ruszyl || e.type === 'pointercancel' || r.gest.co !== 'obrot' || !srodek) return;
    // Klik w słup otwiera pręty, a w podporę podparcie, tak jak w belce.
    const [px, [a, b]] = [gdzie(e), [srodek.dol, srodek.gora]];
    const L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1;
    const t = ((px[0] - a[0]) * (b[0] - a[0]) + (px[1] - a[1]) * (b[1] - a[1])) / L2;
    const obok = Math.hypot(px[0] - a[0] - (b[0] - a[0]) * t, px[1] - a[1] - (b[1] - a[1]) * t);
    if (obok > (Math.max(o.geometria.h, o.geometria.b) / 1600) * k.s + 8) return;
    if (t > 0 && t < 1) otworzGrupe('zbrojenie');
    else if (Math.abs(t < 0 ? t : t - 1) * Math.sqrt(L2) < 0.5 * k.s) otworzGrupe('wysokosc');
  }

  const strzalkami = (koniec: 'gora' | 'dol') => (e: KeyboardEvent) => {
    const krok = e.shiftKey ? 25 : e.altKey ? 1 : 5;
    const ruch = ({ ArrowRight: [krok, 0], ArrowLeft: [-krok, 0], ArrowDown: [0, krok], ArrowUp: [0, -krok] } as Partial<Record<string, readonly [number, number]>>)[e.key];
    if (!ruch) return;
    e.preventDefault();
    e.stopPropagation();
    const { N } = z.zestaw;
    zmienUklad((u) => {
      const [M, B] = koniec === 'gora' ? ['gora', 'goraBok'] as const : ['dol', 'dolBok'] as const;
      const { pion, bok } = z.zestaw;
      const [teraz, terazBok] = koniec === 'gora' ? [-pion.koniec, -bok.koniec] : [-pion.poczatek, -bok.poczatek];
      return zmienSily(u, nr, { [M]: Math.round((teraz + (N * ruch[0]) / 1000) * 10) / 10, [B]: Math.round((terazBok + (N * ruch[1]) / 1000) * 10) / 10 });
    });
    zakonczGestUkladu();
  };

  // Ruch trafia na ekran, zanim zdarzenie się skończy, więc obraz jest pod ręką w tej samej klatce.
  const odRazu = (f: (e: PointerEvent<HTMLDivElement>) => void) => (e: PointerEvent<HTMLDivElement>) => flushSync(() => f(e));
  return (
    <div
      ref={podlacz} className={css.scena} role="group" aria-label={`Słup, wysokość ${zJednostka(o.L, 'polozenie')}`} data-slup="" data-kamera={JSON.stringify(k)}
      onPointerDown={odRazu(nacisnij)} onPointerMove={odRazu(rusz)} onPointerUp={odRazu(pusc)} onPointerCancel={odRazu(pusc)} onContextMenu={(e) => e.preventDefault()}
      onDoubleClick={() => jedz(kadr(k))}
    >
      <canvas ref={plotno} className={css.plotno} />
      {srodek && o.mimosrody ? <Sily k={k} mimosrody={o.mimosrody} wychylenie={punkt(o.przesuniecie.slice(-3))} srodek={srodek} z={z} wolno={wolno} szer={szer} waski={telefon} wGore={o.naGorze === 'blok' ? 0.3 * k.s * Math.cos(k.el) : 0} onKlawisz={strzalkami} /> : null}
      {calosc ? null : <div className={css.calosc}><Przycisk znak={Maximize} onClick={() => jedz(kadr(k))}>Cały słup</Przycisk></div>}
      {kolory && szer >= 300 ? <div className={css.legenda}><Legenda nazwa="Wytężenie" skala={{ tytul: 'Wytężenie', wielkosc: 'procent', dol: 0, gora: 100, kolory: RAMPA, slowoDol: null, slowoGora: null, ponad: 'przekroczone' }} znacznik={null} przekracza={z.wytezenie > 1} onKlik={() => pokazPanel('widok')} /></div> : null}
    </div>
  );
}

/** Strzałka na głowicy, droga siły przez słup i punkt, w którym wychodzi z podstawy. */
function Sily({ k, mimosrody: [a, b], wychylenie, srodek, z, wolno, szer, waski, wGore, onKlawisz }: {
  k: Kamera; mimosrody: [Punkt, Punkt]; /** O ile głowica odjechała na obrazie, m. Siła jedzie razem z nią. */ wychylenie: Punkt; srodek: { gora: Px; dol: Px }; z: WynikZestawu; wolno: { gora: boolean; dol: boolean }; szer: number; waski: boolean; wGore: number; onKlawisz: (koniec: 'gora' | 'dol') => (e: KeyboardEvent) => void;
}) {
  const E = rzut(k);
  const [d, g] = [E(a), E({ x: b.x + wychylenie.x, y: b.y + wychylenie.y, z: b.z + wychylenie.z })];
  const { N, pion, bok } = z.zestaw;
  const e = (M: number, B: number) => (1000 * Math.hypot(M, B)) / N;
  const [eg, ed] = [e(pion.koniec, bok.koniec), e(pion.poczatek, bok.poczatek)];
  const ostrze = g[1] - SILA.luz - wGore;
  const ogon = ostrze - SILA.dlugosc;
  const x = Math.min(Math.max(g[0], 34), szer - 34);
  const poPrawej = g[0] >= srodek.gora[0];
  const napis = (v: number) => `e ${zapis(v, 0)}\u202fmm`;
  const uchwyt = (koniec: 'gora' | 'dol', nazwa: string) => (wolno[koniec] ? { 'data-uchwyt': koniec, tabIndex: 0, role: 'button', 'aria-label': `${nazwa} Strzałki przesuwają.`, onKeyDown: onKlawisz(koniec) } : {});
  // Napisy stoją obok uchwytów, a nie w nich, bo czytnik dostaje całe zdanie. Chwyta się je tak samo jak strzałkę.
  const napisUchwytu = (koniec: 'gora' | 'dol') => (wolno[koniec] ? { 'data-uchwyt': koniec, 'data-chwyt': '' } : {});
  return (
    <svg className={css.nakladka}>
      <line className={css.drogaSily} data-chwyt={wolno.gora || wolno.dol || undefined} x1={g[0]} y1={g[1]} x2={d[0]} y2={d[1]} />
      <g className={css.sila} data-chwyt={wolno.gora || undefined} {...uchwyt('gora', `Siła na głowicy ${zJednostka(N, 'sila')}, mimośród ${zapis(eg, 0)} mm.`)}>
        <rect className={css.trafienie} x={g[0] - 24} y={ogon - 24} width={48} height={SILA.dlugosc + 34} />
        <line x1={g[0]} x2={g[0]} y1={ogon} y2={ostrze - 9} /><path d={grot(g[0], ostrze, 0, 1, 14)} />
      </g>
      <g className={css.sila} aria-hidden {...napisUchwytu('gora')}>
        <text x={x} y={ogon - 8} textAnchor="middle">{zJednostka(N, 'sila')}</text>
        {eg >= 0.5 && !waski ? <text className={css.mimosrod} x={g[0] + (poPrawej ? 12 : -12)} y={ostrze - 16} textAnchor={poPrawej ? 'start' : 'end'}>{napis(eg)}</text> : null}
      </g>
      {ed >= 0.5 || wolno.dol ? (
        <>
          <g className={css.sila} data-chwyt={wolno.dol || undefined} {...uchwyt('dol', `Siła w podstawie, mimośród ${zapis(ed, 0)} mm.`)}>
            <circle className={css.trafienie} cx={d[0]} cy={d[1]} r={22} /><circle className={css.kropka} cx={d[0]} cy={d[1]} r={wolno.dol ? 7 : 4} />
          </g>
          {ed >= 0.5 && !waski ? <g className={css.sila} aria-hidden {...napisUchwytu('dol')}><text className={css.mimosrod} x={d[0] + (d[0] >= srodek.dol[0] ? 14 : -14)} y={d[1] + 5} textAnchor={d[0] >= srodek.dol[0] ? 'start' : 'end'}>{napis(ed)}</text></g> : null}
        </>
      ) : null}
    </svg>
  );
}
