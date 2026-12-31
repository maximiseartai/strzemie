/**
 * Mysz i palec na ścianie i płycie. Rzecz pod ręką idzie za nią jeden do jednego, a liczenie dogania ją w wątku.
 * Jeden gest to jedno cofnięcie, a przerwany nie zostawia śladu.
 */
import type { PointerEvent } from 'react';
import { flushSync } from 'react-dom';
import type { Kratownica, Otwor, Powierzchnia, Punkt } from '@strzemie/powierzchnie';
import { odwolajGestPowierzchni, usePowierzchnia, zakonczGestPowierzchni, zmienPowierzchnie } from '../stan/powierzchnia.ts';
import { obroc, przesunKamere, przybliz, useKamera, zatrzymajKamere, type Px } from '../uklad/kamera.ts';
import { krokSiatki, promien } from '../uklad/przyciaganie.ts';
import { ugiecieNaObrazie } from './obraz.ts';
import {
  doCm, dodajObrys, dodajPodpore, dodajPretKratownicy, dodajRozlozone, dodajSile, najblizszaKrawedz, obszar, obszarOtworu, odleglosc, przesunNaroze, przesunOtwor, przesunPoKrawedzi, przesunWezel, rogi, wSrodku, wytnijDrzwi, zmienPromien,
} from '@strzemie/edycja/powierzchnia';
import { naEkran, zEkranu } from './przestrzen.ts';
import { rozmiesc, wPolu, type Podpis, type Rozmieszczenie } from './rozmieszczenie.ts';
import { ekran, odlozPioro, poplyn, ustaw, zaznacz, type Zaznaczenie } from './stan.ts';
import { otworzWpis, zatwierdzWpis } from './wpisy.ts';
import { kratownicaNaEkranie } from './wynik.ts';

type Gest =
  | { co: 'przesun' | 'obrot'; az: number; el: number }
  | { co: 'podpis'; podpis: Podpis }
  | { co: 'pioro'; start: Punkt | null }
  | { co: 'postaw' }
  | { co: 'pret'; od: string | Punkt | null }
  | { co: 'rzecz'; z: Zaznaczenie; /** Od miejsca złapania do środka rzeczy, m. */ odsun: Punkt; otwor: Otwor | null; skad: Punkt; klucz: string }
  | { co: 'wybor'; z: Zaznaczenie };

interface WReku { gest: Gest; od: Px; ostatnio: Px; dotyk: boolean; ruszyl: boolean }

/** Krótszy ruch jest kliknięciem, px. */
const PROG = { mysz: 4, dotyk: 10 } as const;
/** Z tylu pikseli rzecz przyciąga się do osi i do sąsiada. */
const MAGNES = 8;

const palce = new Map<number, Px>();
let wReku: WReku | null = null;
let szczypta: { odstep: number; srodek: Px } | null = null;
let podlaczony: { element: HTMLElement; telefon: boolean; poGescie: () => void } | null = null;
export function podlaczEkran(e: typeof podlaczony): void {
  podlaczony = e;
}

const teraz = (): Powierzchnia => usePowierzchnia.getState().powierzchnia!;
const kamera = () => useKamera.getState();
const px = (a: Px, b: Px): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const miejscePx = (e: { clientX: number; clientY: number }): Px => { const r = podlaczony!.element.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const rozmieszczenie = (p: Powierzchnia): Rozmieszczenie => { const { zaznaczone, pokaz } = ekran(); return rozmiesc(p, kamera(), podlaczony?.telefon ?? false, zaznaczone?.co === 'otwor' && pokaz !== 'kratownica' ? zaznaczone.id : null, ugiecieNaObrazie()); };
const naKartce = (gdzie: Px): Punkt | null => zEkranu(teraz(), kamera(), gdzie);

// ---------------------------------------------------------------- w co się trafia

/** Kolejno od najmniejszej rzeczy do największej, więc małej nic nie zasłania. */
export function podKursorem(gdzie: Px, dotyk: boolean): Zaznaczenie | null {
  const p = teraz();
  if (p.obrys.length === 0) return null;
  const E = naEkran(p, kamera());
  const r = promien(dotyk);
  const { pokaz } = ekran();
  const najblizszy = <T extends Punkt & { id: string }>(lista: readonly T[], zasieg: number): T | undefined => lista.map((v) => ({ v, d: px(E(v), gdzie) })).filter(({ d }) => d < zasieg).sort((a, b) => a.d - b.d)[0]?.v;
  const k = pokaz === 'kratownica' ? kratownicaNaEkranie(p) : null;
  if (k) {
    const w = najblizszy(k.wezly, r);
    if (w) return { co: 'wezel', id: w.id };
  }
  const q = rozmieszczenie(p);
  const sila = q.obciazenia.find((o) => { const v = p.obciazenia.find((u) => u.id === o.id); return (v?.rodzaj === 'sila') && wPolu(o.pole, gdzie, dotyk ? 8 : 0); });
  if (sila) return { co: 'obciazenie', id: sila.id };
  const naroze = najblizszy([...p.obrys, ...p.otwory.flatMap((o) => (o.ksztalt === 'wielokat' ? o.naroza : [{ id: o.id, x: o.x + o.r, y: o.y }]))], r * 0.8);
  if (naroze) return { co: 'naroze', id: naroze.id };
  const podpora = q.podpory.find((v) => wPolu(v.pole, gdzie, dotyk ? 6 : 0) && p.podpory.some((u) => u.id === v.id && (u.rodzaj === 'slup' || !wSrodku(p, naKartce(gdzie) ?? { x: NaN, y: NaN }))));
  if (podpora) return { co: 'podpora', id: podpora.id };
  if (k) {
    const pret = k.prety.map((v) => { const [a, b] = [E(k.wezly.find((w) => w.id === v.od)!), E(k.wezly.find((w) => w.id === v.do)!)]; return { v, d: odOdcinka(gdzie, a, b) }; }).filter(({ d }) => d < r * 0.7).sort((a, b) => a.d - b.d)[0];
    if (pret) return { co: 'pret', id: pret.v.id };
  }
  const m = naKartce(gdzie);
  const otwor = m && p.otwory.find((o) => (o.ksztalt === 'kolo' ? odleglosc(o, m) < o.r : wSrodku({ obrys: o.naroza }, m)));
  if (otwor) return { co: 'otwor', id: otwor.id };
  const pasmo = q.obciazenia.find((o) => wPolu(o.pole, gdzie, 2) && !(m && wSrodku(p, m) && p.praca === 'tarcza'));
  return pasmo ? { co: 'obciazenie', id: pasmo.id } : null;
}
function odOdcinka(q: Px, a: Px, b: Px): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.min(Math.max(((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1), 0), 1);
  return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy);
}
const podpisPod = (gdzie: Px): Podpis | undefined => rozmieszczenie(teraz()).podpisy.findLast((v) => wPolu(v.pole, gdzie));

/** Gdzie wyląduje róg: na siatce, a z ośmiu pikseli równo z tym, co już stoi. */
function traf(gdzie: Px, dotyk: boolean): (Punkt & { rowno?: Partial<Punkt>; zamyka?: boolean }) | null {
  const q = naKartce(gdzie);
  if (!q) return null;
  const p = teraz();
  const k = kamera();
  const { pioro } = ekran();
  const pierwszy = pioro[0];
  if (pierwszy && pioro.length > 2 && px(naEkran(p, k)(pierwszy), gdzie) < promien(dotyk)) return { ...pierwszy, zamyka: true };
  const krok = krokSiatki(k.s, dotyk);
  const wzory = [...pioro, ...p.obrys, ...p.otwory.flatMap((o) => (o.ksztalt === 'wielokat' ? o.naroza : []))];
  const rowno: Partial<Punkt> = {};
  const wynik = { x: 0, y: 0 };
  for (const os of ['x', 'y'] as const) {
    const wzor = wzory.map((v) => v[os]).filter((v) => Math.abs(v - q[os]) * k.s < MAGNES).sort((a, b) => Math.abs(a - q[os]) - Math.abs(b - q[os]))[0];
    wynik[os] = wzor ?? doCm(Math.round(q[os] / krok) * krok);
    if (wzor !== undefined) rowno[os] = wzor;
  }
  return { ...wynik, ...(Object.keys(rowno).length > 0 && { rowno }) };
}

// ---------------------------------------------------------------- początek

function zacznij(gdzie: Px, dotyk: boolean, e: PointerEvent): Gest {
  const { narzedzie, pioro, odWezla } = ekran();
  const { az, el } = kamera();
  if (e.button === 1 || e.button === 2) return { co: 'przesun', az, el };
  const podpis = pioro.length === 0 && odWezla === null ? podpisPod(gdzie) : undefined;
  if (podpis) return { co: 'podpis', podpis };
  if (narzedzie === 'obrys') return { co: 'pioro', start: pioro.length > 0 ? null : traf(gdzie, dotyk) };
  if (narzedzie === 'pret') { const z = podKursorem(gdzie, dotyk); return { co: 'pret', od: odWezla ?? (z?.co === 'wezel' ? z.id : naKartce(gdzie)) }; }
  if (narzedzie) return { co: 'postaw' };
  const z = podKursorem(gdzie, dotyk);
  const q = naKartce(gdzie);
  if (!z || !q) return { co: 'obrot', az, el };
  const p = teraz();
  const klucz = `${z.co}:${z.id}:${e.timeStamp}`;
  if (z.co === 'pret') return { co: 'wybor', z };
  const srodek = miejsce(p, z);
  if (!srodek) return { co: 'wybor', z };
  return { co: 'rzecz', z, klucz, skad: q, odsun: { x: srodek.x - q.x, y: srodek.y - q.y }, otwor: z.co === 'otwor' ? p.otwory.find((o) => o.id === z.id)! : null };
}

/** Gdzie teraz jest rzecz, którą da się przesunąć. null = można ją tylko zaznaczyć. */
function miejsce(p: Powierzchnia, z: Zaznaczenie): Punkt | null {
  if (z.co === 'wezel') return kratownicaNaEkranie(p)?.wezly.find((v) => v.id === z.id) ?? null;
  if (z.co === 'otwor') { const o = p.otwory.find((v) => v.id === z.id); if (!o) return null; const w = obszarOtworu(o); return { x: w.x0, y: w.y0 }; }
  if (z.co === 'naroze') { const kolo = p.otwory.find((o) => o.id === z.id); return kolo?.ksztalt === 'kolo' ? { x: kolo.x + kolo.r, y: kolo.y } : [...p.obrys, ...p.otwory.flatMap((o) => (o.ksztalt === 'wielokat' ? o.naroza : []))].find((v) => v.id === z.id) ?? null; }
  const v = [...p.podpory, ...p.obciazenia].find((u) => u.id === z.id);
  if (!v) return null;
  // Po krawędzi rzecz idzie tam, gdzie ręka, więc nie ma czego odsuwać.
  if ('s' in v) return null;
  return 'x' in v && typeof v.x === 'number' && 'y' in v && typeof v.y === 'number' ? { x: v.x, y: v.y } : null;
}
const poKrawedzi = (p: Powierzchnia, z: Zaznaczenie): boolean => [...p.podpory, ...p.obciazenia].some((u) => u.id === z.id && 's' in u);

function nacisnij(e: PointerEvent): void {
  if (!podlaczony || !usePowierzchnia.getState().powierzchnia) return;
  if (e.target instanceof Element && e.target.closest('[data-wpis], button')) return;
  const gdzie = miejscePx(e);
  const dotyk = e.pointerType === 'touch';
  if (ekran().wpis) zatwierdzWpis();
  if (document.activeElement instanceof HTMLElement && document.activeElement !== podlaczony.element) document.activeElement.blur();
  podlaczony.element.dataset['mysz'] = '';
  podlaczony.element.focus({ preventScroll: true });
  podlaczony.element.setPointerCapture(e.pointerId);
  palce.set(e.pointerId, gdzie);
  zatrzymajKamere();
  if (palce.size === 2) {
    przerwij();
    const [a, b] = [...palce.values()] as [Px, Px];
    szczypta = { odstep: px(a, b), srodek: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
    return;
  }
  if (palce.size > 2) return;
  let gest = zacznij(gdzie, dotyk, e);
  // Podpora i siła na krawędzi mają swoje miejsce na niej, a nie w dwóch osiach.
  if (gest.co === 'wybor' && poKrawedzi(teraz(), gest.z)) gest = { co: 'rzecz', z: gest.z, klucz: `${gest.z.id}:${e.timeStamp}`, skad: { x: 0, y: 0 }, odsun: { x: 0, y: 0 }, otwor: null };
  wReku = { gest, od: gdzie, ostatnio: gdzie, dotyk, ruszyl: false };
}

function przerwij(): void {
  if (wReku?.gest.co === 'rzecz' && wReku.ruszyl) odwolajGestPowierzchni();
  if (wReku?.gest.co === 'pioro' && wReku.gest.start) odlozPioro();
  zakonczGestPowierzchni();
  wReku = null;
  ustaw({ ciagnie: null, prostokat: null });
}

// ---------------------------------------------------------------- w trakcie

function rusz(e: PointerEvent): void {
  if (!podlaczony || !usePowierzchnia.getState().powierzchnia) return;
  const gdzie = miejscePx(e);
  if (palce.has(e.pointerId)) palce.set(e.pointerId, gdzie);
  if (szczypta) {
    if (palce.size !== 2) return;
    const [a, b] = [...palce.values()] as [Px, Px];
    const [nowy, srodek]: [number, Px] = [px(a, b), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]];
    przybliz(szczypta.srodek, nowy / szczypta.odstep);
    przesunKamere(srodek[0] - szczypta.srodek[0], srodek[1] - szczypta.srodek[1]);
    szczypta = { odstep: nowy, srodek };
    return;
  }
  if (!wReku) {
    if (e.pointerType === 'touch') return;
    const { narzedzie } = ekran();
    const wskazane = narzedzie === null || narzedzie === 'pret' ? podKursorem(gdzie, false) : null;
    return ustaw({ kursor: gdzie, cel: narzedzie === 'obrys' ? traf(gdzie, false) : null, ...(zmienioneWskazanie(wskazane) && { wskazane }) });
  }
  const { gest, od, dotyk } = wReku;
  if (!wReku.ruszyl && px(gdzie, od) < (dotyk ? PROG.dotyk : PROG.mysz)) return;
  const [dx, dy] = [gdzie[0] - wReku.ostatnio[0], gdzie[1] - wReku.ostatnio[1]];
  wReku.ruszyl = true;
  wReku.ostatnio = gdzie;
  switch (gest.co) {
    case 'przesun': return przesunKamere(dx, dy);
    case 'obrot':
      obroc(gest.az - (gdzie[0] - od[0]) * 0.008, gest.el + (gdzie[1] - od[1]) * 0.008);
      return ustaw({ widok: null });
    case 'pioro': if (gest.start) ustaw({ kursor: gdzie, pioro: [gest.start], cel: traf(gdzie, dotyk) }); return;
    case 'postaw': {
      if (ekran().narzedzie !== 'rozlozone' || teraz().praca !== 'plyta') return;
      const [a, b] = [naKartce(od), naKartce(gdzie)];
      return a && b ? ustaw({ prostokat: [wPlycie(a), wPlycie(b)] }) : undefined;
    }
    case 'pret': return ustaw({ kursor: gdzie, odWezla: gest.od });
    case 'rzecz': return ciagnij(gest, gdzie, e.altKey);
    case 'podpis':
    case 'wybor': return;
    default: return gest satisfies never;
  }
}
const zmienioneWskazanie = (w: Zaznaczenie | null): boolean => { const s = ekran().wskazane; return s?.co !== w?.co || s?.id !== w?.id; };
const wPlycie = (q: Punkt): Punkt => { const c = obszar(teraz().obrys); return { x: doCm(Math.min(Math.max(q.x, c.x0), c.x1)), y: doCm(Math.min(Math.max(q.y, c.y0), c.y1)) }; };

/** Przesunięcie, po którym rzecz stanie równo z którąś z linii, jeśli jest do niej blisko. */
function domagnesuj(v: number, linie: readonly number[], naMetr: number): number {
  const naj = linie.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a), Infinity);
  return Math.abs(naj - v) * naMetr < MAGNES ? naj : v;
}

function ciagnij(gest: Extract<Gest, { co: 'rzecz' }>, gdzie: Px, bezMagnesu: boolean): void {
  const m = naKartce(gdzie);
  if (!m) return;
  const { z, odsun, klucz, otwor, skad } = gest;
  const s = kamera().s;
  const cel = { x: m.x + odsun.x, y: m.y + odsun.y };
  if (ekran().ciagnie !== z.co) ustaw({ ciagnie: z.co, zaznaczone: z.co === 'otwor' || z.co === 'wezel' ? z : ekran().zaznaczone });
  ustaw({ kursor: gdzie });
  zmienPowierzchnie((p) => {
    if (z.co === 'wezel') {
      const k = kratownicaNaEkranie(p);
      if (!k || p.praca !== 'tarcza') return p;
      // Ukośny pręt, któremu niewiele brakuje do pionu albo poziomu, sam się prostuje. Alt rusza tylko ten jeden węzeł, bez prostowania.
      const sasiedzi = k.prety.flatMap((r) => (r.od === z.id ? [r.do] : r.do === z.id ? [r.od] : [])).map((id) => k.wezly.find((v) => v.id === id)!);
      const q = bezMagnesu ? cel : { x: domagnesuj(cel.x, sasiedzi.map((v) => v.x), s), y: domagnesuj(cel.y, sasiedzi.map((v) => v.y), s) };
      const nowa = przesunWezel(p, k, z.id, q, bezMagnesu);
      return nowa === k ? p : { ...p, kratownica: nowa };
    }
    if (z.co === 'otwor' && otwor) {
      let [dx, dy] = [m.x - skad.x, m.y - skad.y];
      if (!bezMagnesu) {
        // Do osi całości i do innych otworów, środkiem i krawędziami.
        const [w, c] = [obszarOtworu(otwor), obszar(p.obrys)];
        const inne = p.otwory.filter((o) => o.id !== z.id).map(obszarOtworu);
        const doLinii = (od: number, dokad: number, srodki: number[], brzegi: number[], d: number) => {
          const [srodek, a, b] = [domagnesuj((od + dokad) / 2 + d, srodki, s) - (od + dokad) / 2, domagnesuj(od + d, brzegi, s) - od, domagnesuj(dokad + d, brzegi, s) - dokad];
          return [srodek, a, b].find((v) => v !== d) ?? d;
        };
        dx = doLinii(w.x0, w.x1, [(c.x0 + c.x1) / 2], inne.flatMap((o) => [o.x0, o.x1]), dx);
        dy = doLinii(w.y0, w.y1, [], inne.flatMap((o) => [o.y0, o.y1]), dy);
      }
      return przesunOtwor(p, otwor, dx, dy);
    }
    if (z.co === 'naroze') {
      const kolo = p.otwory.find((o) => o.id === z.id);
      if (kolo?.ksztalt === 'kolo') return zmienPromien(p, z.id, odleglosc(kolo, m));
      const krok = krokSiatki(s, false);
      const wzory = [...p.obrys, ...p.otwory.flatMap((o) => (o.ksztalt === 'wielokat' ? o.naroza : []))].filter((v) => v.id !== z.id);
      const os = (v: number, linie: number[]) => { if (bezMagnesu) return doCm(v); const w = domagnesuj(v, linie, s); return w !== v ? w : doCm(Math.round(v / (krok / 2)) * (krok / 2)); };
      return przesunNaroze(p, z.id, { x: os(cel.x, wzory.map((v) => v.x)), y: os(cel.y, wzory.map((v) => v.y)) });
    }
    return przesunPoKrawedzi(p, z.id, poKrawedzi(p, z) ? m : cel);
  }, klucz);
}

// ---------------------------------------------------------------- koniec

function pusc(e: PointerEvent): void {
  if (!podlaczony) return;
  palce.delete(e.pointerId);
  if (szczypta) {
    if (palce.size === 0) szczypta = null;
    return;
  }
  const trwal = wReku;
  if (!trwal) return;
  if (e.type === 'pointercancel') return przerwij();
  wReku = null;
  zakoncz(trwal, miejscePx(e));
  ustaw({ ciagnie: null, prostokat: null, ...(trwal.dotyk && { kursor: null }) });
  zakonczGestPowierzchni();
  if (trwal.ruszyl && (trwal.gest.co === 'rzecz' || trwal.gest.co === 'pioro')) {
    poplyn();
    podlaczony.poGescie();
  }
}

/** Tyle może minąć między dwoma dotknięciami tego samego miejsca, ms. */
const DWUKLIK = 400;
let poprzedni: { gdzie: Px; czas: number } | null = null;

function zakoncz({ gest, od, dotyk, ruszyl }: WReku, gdzie: Px): void {
  switch (gest.co) {
    case 'podpis':
      if (ruszyl) return;
      if (gest.podpis.cel.co === 'wartosc') zaznacz({ co: 'obciazenie', id: gest.podpis.cel.id });
      return otworzWpis(gest.podpis);
    case 'pioro': {
      const cel = traf(gdzie, dotyk);
      if (!cel) return;
      if (ruszyl && gest.start) return domknij([gest.start, cel]);
      const t = performance.now();
      const drugiRaz = poprzedni !== null && t - poprzedni.czas < DWUKLIK && px(gdzie, poprzedni.gdzie) < promien(dotyk);
      poprzedni = drugiRaz ? null : { gdzie, czas: t };
      const { pioro } = ekran();
      if (drugiRaz && pioro.length > 2) return domknij(pioro);
      return postawRog(cel);
    }
    case 'pret': return koniecPreta(gest.od, gdzie, dotyk, ruszyl);
    case 'postaw': return postaw(od, ruszyl);
    case 'rzecz':
    case 'wybor': return ruszyl && gest.co === 'rzecz' ? undefined : zaznacz(gest.z);
    case 'obrot': return ruszyl ? undefined : zaznacz(null);
    case 'przesun': return;
    default: return gest satisfies never;
  }
}

/** Drugi róg na ukos to od razu prostokąt, a róg w tym samym poziomie albo pionie to początek obrysu narożnik po narożniku. */
export function postawRog(q: Punkt & { zamyka?: boolean }): void {
  const { pioro } = ekran();
  const [pierwszy, ostatni] = [pioro[0], pioro.at(-1)];
  if (!pierwszy || !ostatni) return ustaw({ pioro: [{ x: q.x, y: q.y }], cel: null });
  if (q.zamyka) return domknij(pioro);
  if (odleglosc(ostatni, q) < 0.02) return;
  if (pioro.length === 1 && Math.abs(q.x - ostatni.x) > 0.02 && Math.abs(q.y - ostatni.y) > 0.02) return domknij([pierwszy, q]);
  ustaw({ pioro: [...pioro, { x: q.x, y: q.y }], cel: null });
}

/** Obrys, okno albo drzwi, zależnie od tego, gdzie powstał kształt. */
export function domknij(punkty: readonly Punkt[]): void {
  odlozPioro();
  const p = teraz();
  const n = rogi(punkty);
  if (n.length < 3) return;
  const nowy = dodajObrys(p, punkty);
  if (nowy) {
    zmienPowierzchnie(() => nowy.p);
    ustaw({ narzedzie: null, zaznaczone: nowy.otwor ? { co: 'otwor', id: nowy.otwor } : null });
    poplyn();
    if (!nowy.otwor) podlaczony?.poGescie();
    return;
  }
  const c = obszar(n);
  const drzwi = p.obrys.length > 0 && n.length === 4 ? wytnijDrzwi(p, [{ x: c.x0, y: c.y0 }, { x: c.x1, y: c.y1 }]) : null;
  if (!drzwi) return;
  zmienPowierzchnie(() => drzwi);
  ustaw({ narzedzie: null, zaznaczone: null });
  poplyn();
}

function postaw(od: Px, ruszyl: boolean): void {
  const { narzedzie, podpora, sila, rozlozone, prostokat } = ekran();
  const q = naKartce(od);
  const p = teraz();
  if (!q || p.obrys.length === 0) return;
  // Klik daleko od betonu niczego nie stawia.
  const blisko = wSrodku(p, q) || (najblizszaKrawedz(p, q)?.d ?? Infinity) * kamera().s < 40;
  if (!blisko) return zaznacz(null);
  const czesc = ruszyl && prostokat && Math.abs(prostokat[0].x - prostokat[1].x) > 0.1 && Math.abs(prostokat[0].y - prostokat[1].y) > 0.1 ? rogi(prostokat) : null;
  const r = narzedzie === 'podpora' ? dodajPodpore(p, q, podpora) : narzedzie === 'sila' ? dodajSile(p, q, sila) : dodajRozlozone(p, q, rozlozone, czesc);
  if (!r) return zaznacz(null);
  if (r.p !== p) { zmienPowierzchnie(() => r.p); poplyn(); }
  zaznacz({ co: narzedzie === 'podpora' ? 'podpora' : 'obciazenie', id: r.id });
}

function koniecPreta(od: string | Punkt | null, gdzie: Px, dotyk: boolean, ruszyl: boolean): void {
  const p = teraz();
  const k = kratownicaNaEkranie(p);
  const z = podKursorem(gdzie, dotyk);
  const koniec = z?.co === 'wezel' ? z.id : naKartce(gdzie);
  if (p.praca !== 'tarcza' || !k || !koniec || (typeof koniec !== 'string' && !wSrodku(p, koniec))) return odlozPioro();
  if (!ruszyl && ekran().odWezla === null) return ustaw({ odWezla: koniec });
  if (od === null) return odlozPioro();
  const nowa: Kratownica = dodajPretKratownicy(k, od, koniec);
  if (nowa !== k) zmienPowierzchnie(() => ({ ...p, kratownica: nowa }));
  odlozPioro();
}

// ---------------------------------------------------------------- dla ekranu

/** Kształt idzie za ręką w tej samej klatce, więc zmiana trafia na ekran, zanim zdarzenie się skończy. */
const odRazu = (f: (e: PointerEvent) => void) => (e: PointerEvent) => flushSync(() => f(e));
export const GESTY = {
  onPointerDown: odRazu(nacisnij),
  onPointerMove: odRazu(rusz),
  onPointerUp: odRazu(pusc),
  onPointerCancel: odRazu(pusc),
  onBlur: (e: { currentTarget: HTMLElement }) => { delete e.currentTarget.dataset['mysz']; },
  onPointerLeave: (e: PointerEvent) => { if (!wReku && e.pointerType !== 'touch') ustaw({ kursor: null, wskazane: null, cel: null }); },
  onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
};
