/**
 * Mysz i palec na stropie. Klik w podłogę stawia siłę, klik w belkę ją zaznacza, pociągnięcie za to, co różowe, zmienia strop, a za tło obraca
 * albo przesuwa obraz. Jeden gest to jedno cofnięcie, a przerwany nie zostawia śladu.
 */
import type { PointerEvent } from 'react';
import { flushSync } from 'react-dom';
import { rzutTeczki, ustawGrubosc, zRzutem, type Teczka } from '@strzemie/strop';
import { odwolajGestTeczki, useTeczka, zakonczGestTeczki, zmienTeczke } from '../stan/teczka.ts';
import { naPlaszczyznie, obroc, osieKamery, przesunKamere, przybliz, useKamera, zatrzymajKamere, type Px } from '../uklad/kamera.ts';
import { bryly, trafiona, type BrylaElementu, type Bryly } from './geometria.ts';
import { miejsceLinii, przesunLinie, type Linia, type Rodzaj } from '@strzemie/edycja/linie';
import { polacz, przyjmie } from '@strzemie/edycja/polaczenia';
import { odznacz, postawSile, silyStropu, strop, ustaw, zaznaczSztuke, type SztukaNaEkranie } from './stan.ts';

type Gest =
  | { co: 'obrot'; az: number; el: number }
  | { co: 'przesun' }
  | { co: 'sila'; dx: number; dy: number }
  | { co: 'grubosc'; id: string; h: number }
  | { co: 'linia'; linia: Linia; /** O ile palec nie trafił w środek linii, m. */ odchylka: number }
  | { co: 'reakcja'; z: SztukaNaEkranie & { podpora: string } }
  | { co: 'wymiar'; wymiar: { linie: Rodzaj; nr: number } };

interface WReku {
  gest: Gest;
  od: Px;
  ostatnio: Px;
  prog: number;
  ruszyl: boolean;
}

/** Krótszy ruch jest kliknięciem, px. */
const PROG = { mysz: 4, dotyk: 10 } as const;
/** Tyle pikseli to 10 mm grubości. Płyta ma na ekranie kilka pikseli, więc w jej skali nie dałoby się jej chwycić. */
const PX_NA_CENTYMETR = 6;

const palce = new Map<number, Px>();
let wReku: WReku | null = null;
let szczypta: { odstep: number; srodek: Px } | null = null;
let ekran: { element: HTMLElement; rzut: boolean } | null = null;
export const podlaczEkran = (e: typeof ekran): void => { ekran = e; };

const teczka = (): Teczka => useTeczka.getState().teczka!;
const kamera = () => useKamera.getState();
const miejscePx = (e: { clientX: number; clientY: number }): Px => { const r = ekran!.element.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

export function brylyTeraz(): Bryly | null {
  const sily = silyStropu(teczka());
  return sily.ok ? bryly(teczka(), sily, ekran?.rzut ? 0 : strop().rozsuniecie) : null;
}

function podKursorem(b: Bryly, [x, y]: Px, ktore: (q: BrylaElementu) => boolean = () => true): ReturnType<typeof trafiona> {
  const k = kamera();
  const { prawo, gora, oko } = osieKamery(k);
  const [u, v] = [(x - k.cx) / k.s, (k.cy - y) / k.s];
  const os = (q: 'x' | 'y' | 'z') => k.srodek[q] + u * prawo[q] + v * gora[q] + 500 * oko[q];
  return trafiona(b.elementy.filter(ktore), { x: os('x'), y: os('y'), z: os('z') }, { x: -oko.x, y: -oko.y, z: -oko.z });
}

/** Punkt podłogi pod kursorem, dociśnięty do krawędzi stropu. */
function naPodlodze(b: Bryly, gdzie: Px): { x: number; z: number } | null {
  const plyta = b.elementy.find((q) => q.rodzaj === 'plyta');
  const p = plyta && naPlaszczyznie(kamera(), gdzie, 'y', plyta.do.y);
  if (!plyta || !p) return null;
  const cm = (v: number, a: number, c: number) => Math.round(Math.min(Math.max(v, a), c) * 100) / 100;
  return { x: cm(p.x, plyta.od.x, plyta.do.x), z: cm(p.z, plyta.od.z, plyta.do.z) };
}

// ---------------------------------------------------------------- początek

function zacznij(cel: Element | null, gdzie: Px, e: PointerEvent): Gest {
  const { az, el } = kamera();
  if (e.button === 1 || e.button === 2) return { co: 'przesun' };
  const liczba = cel?.closest<SVGElement>('[data-wymiar]')?.dataset['wymiar'];
  if (liczba) return { co: 'wymiar', wymiar: JSON.parse(liczba) as { linie: Rodzaj; nr: number } };
  const chwyt = cel?.closest<SVGElement>('[data-chwyt]')?.dataset;
  switch (chwyt?.['chwyt']) {
    case 'sila': {
      const { sila } = strop();
      const b = brylyTeraz();
      const p = b && naPodlodze(b, gdzie);
      return { co: 'sila', dx: sila && p ? sila.x - p.x : 0, dy: sila && p ? sila.z - p.z : 0 };
    }
    case 'grubosc': {
      const plyta = teczka().elementy.find((q) => q.id === chwyt['element']);
      if (plyta?.rodzaj === 'plyta') return { co: 'grubosc', id: plyta.id, h: plyta.plyta.grubosc };
      break;
    }
    case 'linia': {
      const linia = JSON.parse(chwyt['linia']!) as Linia;
      const r = rzutTeczki(teczka());
      if (r) return { co: 'linia', linia, odchylka: miejsceLinii(r.rzut, linia) - naOsi(gdzie, linia) };
      break;
    }
    case 'reakcja': return { co: 'reakcja', z: { element: chwyt['element']!, nr: Number(chwyt['nr']), podpora: chwyt['podpora']! } };
    default:
  }
  return ekran!.rzut ? { co: 'przesun' } : { co: 'obrot', az, el };
}

const naOsi = (gdzie: Px, l: Linia): number => {
  const p = naPlaszczyznie(kamera(), gdzie, 'y', 0) ?? { x: 0, y: 0, z: 0 };
  return (l.co === 'krawedz' ? l.os : l.co === 'podciagi' ? 'z' : 'x') === 'x' ? p.x : p.z;
};

function nacisnij(e: PointerEvent): void {
  if (!ekran || (e.target instanceof Element && e.target.closest('button, input'))) return;
  const gdzie = miejscePx(e);
  if (document.activeElement instanceof HTMLElement && document.activeElement !== ekran.element) document.activeElement.blur();
  ekran.element.dataset['mysz'] = '';
  ekran.element.focus({ preventScroll: true });
  ekran.element.setPointerCapture(e.pointerId);
  palce.set(e.pointerId, gdzie);
  zatrzymajKamere();
  if (palce.size === 2) {
    przerwij();
    const [a, b] = [...palce.values()] as [Px, Px];
    szczypta = { odstep: Math.hypot(a[0] - b[0], a[1] - b[1]), srodek: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
    return;
  }
  if (palce.size > 2) return;
  const gest = zacznij(e.target instanceof Element ? e.target : null, gdzie, e);
  wReku = { gest, od: gdzie, ostatnio: gdzie, prog: PROG[e.pointerType === 'touch' ? 'dotyk' : 'mysz'], ruszyl: false };
}

function przerwij(): void {
  if (wReku?.ruszyl && (wReku.gest.co === 'linia' || wReku.gest.co === 'grubosc')) odwolajGestTeczki();
  wReku = null;
  ustaw({ ciagnie: null, przenoszona: null });
}

// ---------------------------------------------------------------- w trakcie

function rusz(e: PointerEvent): void {
  if (!ekran) return;
  const gdzie = miejscePx(e);
  if (palce.has(e.pointerId)) palce.set(e.pointerId, gdzie);
  if (szczypta) {
    if (palce.size !== 2) return;
    const [a, b] = [...palce.values()] as [Px, Px];
    const nowa = { odstep: Math.hypot(a[0] - b[0], a[1] - b[1]), srodek: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const };
    przybliz(szczypta.srodek, nowa.odstep / szczypta.odstep);
    przesunKamere(nowa.srodek[0] - szczypta.srodek[0], nowa.srodek[1] - szczypta.srodek[1]);
    szczypta = nowa;
    return;
  }
  if (!wReku) return void (e.pointerType === 'mouse' && wskaz(gdzie));
  if (!wReku.ruszyl && Math.hypot(gdzie[0] - wReku.od[0], gdzie[1] - wReku.od[1]) < wReku.prog) return;
  const pierwszy = !wReku.ruszyl;
  wReku.ruszyl = true;
  const { gest, od } = wReku;
  if (pierwszy) ustaw({ ciagnie: gest.co === 'obrot' || gest.co === 'przesun' || gest.co === 'wymiar' ? 'obraz' : gest.co });
  switch (gest.co) {
    case 'obrot':
      obroc(gest.az - (gdzie[0] - od[0]) * 0.008, gest.el + (gdzie[1] - od[1]) * 0.006);
      if (strop().kamera !== null) ustaw({ kamera: null });
      break;
    case 'przesun': przesunKamere(gdzie[0] - wReku.ostatnio[0], gdzie[1] - wReku.ostatnio[1]); break;
    case 'sila': {
      const b = brylyTeraz();
      const p = b && naPodlodze(b, gdzie);
      const plyta = b?.elementy.find((q) => q.rodzaj === 'plyta');
      if (p && plyta) {
        const w = (v: number, a: number, c: number) => Math.round(Math.min(Math.max(v, a), c) * 100) / 100;
        ustaw({ sila: { x: w(p.x + gest.dx, plyta.od.x, plyta.do.x), z: w(p.z + gest.dy, plyta.od.z, plyta.do.z) } });
      }
      break;
    }
    case 'grubosc': {
      const h = Math.min(Math.max(gest.h + 10 * Math.round((od[1] - gdzie[1]) / PX_NA_CENTYMETR), 60), 400);
      zmienTeczke((t) => ustawGrubosc(t, gest.id, h), 'grubosc');
      break;
    }
    case 'linia': {
      const v = naOsi(gdzie, gest.linia) + gest.odchylka;
      zmienTeczke((t) => { const r = rzutTeczki(t)!; const rzut = przesunLinie(r.rzut, gest.linia, v, e.altKey); return rzut === r.rzut ? t : zRzutem(t, rzut, r.zalozenia); }, 'linia');
      break;
    }
    case 'reakcja': ustaw({ przenoszona: { z: gest.z, kursor: gdzie, cel: celReakcji(gest.z, gdzie) } }); break;
    default:
  }
  wReku.ostatnio = gdzie;
}

/** Element, na którym wyląduje strzałka. Na belce siła staje co 5 cm, a płyta kładzie się na niej całą długością. */
function celReakcji(z: SztukaNaEkranie & { podpora: string }, gdzie: Px): (SztukaNaEkranie & { x?: number }) | null {
  const b = brylyTeraz();
  const t = teczka();
  const dawca = t.elementy.find((q) => q.id === z.element)!;
  const w = b && podKursorem(b, gdzie, (q) => q.element !== z.element && przyjmie(dawca, t.elementy.find((e) => e.id === q.element)!));
  if (!w) return null;
  const { element, nr, os, od, do: d } = w.bryla;
  const naBelce = dawca.rodzaj !== 'plyta' && os !== 'y';
  const x = naBelce ? Math.round(Math.min(Math.max(w.punkt[os as 'x' | 'z'] - od[os as 'x' | 'z'], 0), d[os as 'x' | 'z'] - od[os as 'x' | 'z']) * 20) / 20 : undefined;
  const cel = { element, nr, ...(x !== undefined && { x }) };
  return polacz(t, z, cel) ? cel : null;
}

function wskaz(gdzie: Px): void {
  if (ekran!.rzut) return;
  const b = brylyTeraz();
  const w = b && podKursorem(b, gdzie);
  const nowa = w && w.bryla.rodzaj !== 'plyta' ? { element: w.bryla.element, nr: w.bryla.nr } : null;
  const { wskazana } = strop();
  if (wskazana?.element !== nowa?.element || wskazana?.nr !== nowa?.nr) ustaw({ wskazana: nowa });
  ekran!.element.dataset['kursor'] = nowa ? 'wybor' : w ? 'podloga' : '';
}

// ---------------------------------------------------------------- koniec

function pusc(e: PointerEvent): void {
  const przerwany = e.type === 'pointercancel';
  palce.delete(e.pointerId);
  if (szczypta) { if (palce.size === 0) szczypta = null; return; }
  const w = wReku;
  if (!w) return;
  if (przerwany) return przerwij();
  wReku = null;
  const { przenoszona } = strop();
  ustaw({ ciagnie: null, przenoszona: null });
  if (w.ruszyl) {
    if (przenoszona?.cel) { const { z, cel } = przenoszona; zmienTeczke((t) => polacz(t, z, cel) ?? t); }
    zakonczGestTeczki();
    return;
  }
  if (w.gest.co === 'wymiar') { const [x, y] = w.od; ustaw({ wymiar: { ...w.gest.wymiar, x, y } }); return; }
  if (e.button !== 0 || ekran!.rzut || w.gest.co !== 'obrot') return;
  const b = brylyTeraz();
  const trafil = b && podKursorem(b, w.od);
  if (!b || !trafil) odznacz();
  else if (trafil.bryla.rodzaj === 'plyta') postawSile(naPodlodze(b, w.od)!);
  else zaznaczSztuke({ element: trafil.bryla.element, nr: trafil.bryla.nr });
}

/** Obraz ma nadążać za ręką, więc zmiana trafia na ekran jeszcze w tym samym zdarzeniu. */
const odRazu = (f: (e: PointerEvent) => void) => (e: PointerEvent) => flushSync(() => f(e));
export const GESTY = {
  onPointerDown: odRazu(nacisnij), onPointerMove: odRazu(rusz), onPointerUp: odRazu(pusc), onPointerCancel: odRazu(pusc),
  onPointerLeave: () => { if (!wReku && strop().wskazana) ustaw({ wskazana: null }); },
  onBlur: (e: { currentTarget: HTMLElement }) => { delete e.currentTarget.dataset['mysz']; },
  onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
};
/** Esc w trakcie gestu przywraca to, co było. */
export function przerwijGest(): boolean {
  if (!wReku?.ruszyl) return false;
  przerwij();
  return true;
}
