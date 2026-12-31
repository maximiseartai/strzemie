/**
 * Mysz i palec na rysunku. Klik zaczyna pręt, a następny go kończy i prowadzi dalej. Pociągnięcie robi to samo dla jednego pręta.
 * Jeden gest to jedno cofnięcie, a przerwany nie zostawia śladu.
 */
import type { PointerEvent } from 'react';
import { flushSync } from 'react-dom';
import { odwolajGest, useUklad, zakonczGestUkladu, zmienUklad } from '../stan/uklad.ts';
import { obrazJedzie, reka, useKamera } from '../kamera/ekran.ts';
import type { Trzyma } from '../kamera/reka.ts';
import { rzut, rzutKierunku, naWprost, zUkosa, type Px } from '../kamera/rzut.ts';
import {
  dodajMoment, dodajPret, dodajRozlozone, dodajSile, KIERUNKI, konce, ktoryKierunek, odleglosc, osadzWezel, pret, przelaczPrzegub, przelaczPrzegubWezla, przesunWezel, wezelW, type IdKierunku, type Miejsce, type Punkt,
} from '@strzemie/edycja/uklad';
import { ustawPodpore } from '@strzemie/edycja/podpory';
import { krokSiatki, naPrecieCo, pretPod, promien, skrzyzowaniePod, traf, wezelPod, type Warunki } from './przyciaganie.ts';
import { rozmiesc, type Podpis } from './rozmieszczenie.ts';
import { rzedna } from './Nakladka.tsx';
import { gotowa, type Wskazane } from './obwiednia.ts';
import { coWidac, naKtorySchemat, odlozPioro, pokazObciazenie, rysowanie, ustaw, zaznacz, type Cel, type Zaznaczenie } from './stan.ts';
import { wskaz } from './wskazywanie.ts';
import { widoczny } from './wynik.ts';
import { otworzWartosc, otworzWymiar, zatwierdzWpis } from './wpisy.ts';

type Gest =
  | { co: 'obraz'; trzyma: Trzyma }
  | { co: 'ramka' }
  | { co: 'podpis'; podpis: Podpis }
  | { co: 'pret'; start: Cel | null; zWezla: Cel | null; /** Ciąg trwał, zanim zaczął się ten gest. */ ciag: boolean }
  | { co: 'maluj'; byly: Set<string> }
  | { co: 'obciazenie' }
  | { co: 'wezel'; id: string; skad: Punkt; klucz: string }
  | { co: 'wybor'; z: Zaznaczenie };

interface WReku {
  gest: Gest;
  od: Px;
  dotyk: boolean;
  shift: boolean;
  ruszyl: boolean;
}

/** Krótszy ruch jest kliknięciem, px. */
const PROG = { mysz: 5, dotyk: 10 } as const;

const BLIZEJ_NIZ_PODPIS = 8;

let wReku: WReku | null = null;
/** Ekran rysunku mówi, gdzie jest i co zrobić, gdy konstrukcja przestała się mieścić. */
let ekran: { element: HTMLElement; poGescie: () => void; waski: boolean } | null = null;
export function podlaczEkran(e: typeof ekran): void {
  ekran = e;
}
export const naWaskim = (): boolean => ekran?.waski ?? false;

const uklad = () => useUklad.getState().uklad!;
const kamera = () => useKamera.getState();
const warunki = (dotyk: boolean, od: Warunki['od'], bez?: string): Warunki => {
  const { blokada, plaszczyzna, poziom, osie } = rysowanie();

  return { dotyk, od, blokada, plaszczyzna, poziom, osie, ...(bez !== undefined && { bez }) };
};
const miejscePx = (e: { clientX: number; clientY: number }): Px => {
  const r = ekran!.element.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
};
/** Przy wykresie podpisów nie widać, więc nie ma w co trafić. Schemat pokazuje obciążenie i wykres naraz. */
const podpisPod = ([x, y]: Px): Podpis | undefined => (rysowanie().wykres && typeof coWidac(uklad(), rysowanie().pokaz) === 'string' ? undefined : rozmiesc(widoczny(uklad()), kamera(), naWaskim()).podpisy.findLast(({ pole: p }) => x >= p.x0 && x <= p.x1 && y >= p.y0 && y <= p.y1));

/** Miejsce obwiedni pod kursorem. null = nie widać obwiedni albo kursor jest daleko od prętów. */
function wskazTu(gdzie: Px): Wskazane | null {
  const { pokaz, stanObwiedni, wykres, kolory } = rysowanie();
  const u = uklad();
  const o = coWidac(u, pokaz) === 'obwiednia' ? gotowa(u, stanObwiedni) : null;
  return o ? wskaz(u, o, kamera(), gdzie, wykres ?? kolory ?? 'M', rzedna(u, naWaskim())) : null;
}

// ---------------------------------------------------------------- początek

function zacznij(gdzie: Px, dotyk: boolean, e: PointerEvent): Gest {
  const { narzedzie, od } = rysowanie();
  const u = uklad();
  const k = kamera();
  if (e.button === 1 || e.button === 2) return { co: 'obraz', trzyma: 'przesuniecie' };

  const podWezlem = wezelPod(u, k, gdzie, narzedzie ? promien(dotyk) : BLIZEJ_NIZ_PODPIS);
  const podpis = podWezlem === null ? podpisPod(gdzie) : undefined;

  // W trakcie ciągu liczba na rysunku nie może zabrać kliknięcia, które ma postawić koniec pręta.
  if (podpis && od === null && !(narzedzie === 'pret' && podpis.cel.co === 'wartosc')) return { co: 'podpis', podpis };
  if (narzedzie === 'pret') return { co: 'pret', start: od ?? traf(u, k, gdzie, warunki(dotyk, null)), zWezla: podWezlem === null || podWezlem === od?.wezel ? null : traf(u, k, gdzie, warunki(dotyk, null)), ciag: od !== null };
  if (narzedzie === 'podpora' || narzedzie === 'przegub') return { co: 'maluj', byly: new Set() };
  if (narzedzie) return { co: 'obciazenie' };
  const r = promien(dotyk);
  const w = wezelPod(u, k, gdzie, r);
  if (w !== null) {
    const { x, y, z } = u.wezly.find((q) => q.id === w)!;
    return { co: 'wezel', id: w, skad: { x, y, z }, klucz: `wezel:${w}:${e.timeStamp}` };
  }
  const s = skrzyzowaniePod(u, k, gdzie, r);
  if (s) return { co: 'wybor', z: { co: 'skrzyzowanie', ids: [], gdzie: s } };
  const p = pretPod(u, k, gdzie, r);
  if (p) return { co: 'wybor', z: { co: 'prety', ids: [p.id] } };
  return e.shiftKey ? { co: 'ramka' } : { co: 'obraz', trzyma: 'obrot' };
}

function nacisnij(e: PointerEvent): void {
  if (!ekran || rysowanie().otwierany || !reka.przyjmie(e)) return;
  if (e.target instanceof Element && e.target.closest('[data-wpis], button')) return;
  const gdzie = miejscePx(e);
  const dotyk = e.pointerType === 'touch';
  if (rysowanie().wpis) zatwierdzWpis();
  // Pole w pasku zatwierdza swoją liczbę, zanim zacznie się gest.
  if (document.activeElement instanceof HTMLElement && document.activeElement !== ekran.element) document.activeElement.blur();
  ekran.element.dataset.mysz = '';
  ekran.element.focus({ preventScroll: true });
  const wLocie = obrazJedzie();

  reka.poloz(e, 'rzecz');
  // Drugi palec przerywa pręt w połowie, zanim powstanie.
  if (reka.oburacz) return przerwij();
  const { ostatni } = rysowanie();
  if (ostatni?.swiezy) ustaw({ ostatni: { ...ostatni, swiezy: false } });
  wReku = { gest: zacznij(gdzie, dotyk, e), od: gdzie, dotyk, shift: e.shiftKey, ruszyl: false };

  if (wLocie && wReku.gest.co === 'wezel') wReku.gest = { co: 'obraz', trzyma: 'obrot' };

  if (wReku.gest.co === 'obraz') reka.trzymaj(wReku.gest.trzyma);
  if (wReku.gest.co === 'maluj') maluj(gdzie, wReku.gest.byly, dotyk);
  if (wReku.gest.co === 'pret' && dotyk) ustaw({ kursor: gdzie });
}
const odstep = (a: Px, b: Px): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

function przerwij(): void {
  if (wReku?.gest.co === 'wezel' && wReku.ruszyl) odwolajGest(wReku.gest.klucz);
  if (wReku?.gest.co === 'pret' && !wReku.gest.ciag) odlozPioro();
  zakonczGestUkladu();
  wReku = null;
  ustaw({ cel: null, strzalka: null, ramka: null, ciagnie: null });
}

// ---------------------------------------------------------------- w trakcie

function rusz(e: PointerEvent): void {
  if (!ekran) return;
  const gdzie = miejscePx(e);
  if (reka.rusz(e)) return;
  if (!wReku) {
    if (e.pointerType === 'touch') return;
    const { narzedzie, od } = rysowanie();
    ustaw({ kursor: gdzie, cel: narzedzie === 'pret' ? traf(uklad(), kamera(), gdzie, warunki(false, od)) : null, wskazane: narzedzie ? null : wskazTu(gdzie) });
    return;
  }
  const { gest, od, dotyk } = wReku;
  if (!wReku.ruszyl && odstep(gdzie, od) < (dotyk ? PROG.dotyk : PROG.mysz)) return;
  wReku.ruszyl = true;
  switch (gest.co) {
    case 'ramka': return ustaw({ ramka: [Math.min(od[0], gdzie[0]), Math.min(od[1], gdzie[1]), Math.max(od[0], gdzie[0]), Math.max(od[1], gdzie[1])] });
    case 'pret': {
      const start = gest.zWezla ?? gest.start;

      return ustaw({ kursor: gdzie, ciagnie: 'pret', od: start, cel: traf(uklad(), kamera(), gdzie, warunki(dotyk, start)) });
    }
    case 'maluj': return maluj(gdzie, gest.byly, dotyk);
    case 'obciazenie': return ustaw({ kursor: od, strzalka: kierunekRuchu(gdzie[0] - od[0], gdzie[1] - od[1]) });
    case 'wezel': {
      const cel = traf(uklad(), kamera(), gdzie, warunki(dotyk, zUkosa(kamera()) ? gest.skad : null, gest.id));
      if (!cel) return;
      // Z boku rusza się tylko w płaszczyźnie rysunku, a trzecia współrzędna węzła zostaje.
      const os = naWprost(kamera());
      const dokad = zUkosa(kamera()) || cel.wezel ? cel : { ...cel, [os]: gest.skad[os] };
      ustaw({ kursor: gdzie, ciagnie: 'wezel', cel: { ...cel, ...dokad } });
      return zmienUklad((s) => przesunWezel(s, gest.id, dokad), gest.klucz);
    }
    case 'obraz':
    case 'podpis':
    case 'wybor': return;
    default: return gest satisfies never;
  }
}

/** Kierunek ciągnięcia zamieniony na najbliższą oś widoczną na ekranie. */
function kierunekRuchu(dx: number, dy: number): IdKierunku {
  const k = kamera();
  let naj: { id: IdKierunku; c: number } | null = null;
  for (const id of Object.keys(KIERUNKI) as IdKierunku[]) {
    const [x, y, z] = KIERUNKI[id];
    const [ex, ey] = rzutKierunku(k, { x, y, z });
    const dl = Math.hypot(ex, ey);
    if (dl < 0.1 * k.s) continue;
    const c = (ex * dx + ey * dy) / dl;
    if (!naj || c > naj.c + 1e-9) naj = { id, c };
  }
  return naj!.id;
}

// ---------------------------------------------------------------- koniec

function pusc(e: PointerEvent): void {
  if (!ekran) return;
  reka.pusc(e);
  const trwal = wReku;
  if (!trwal) return;
  if (e.type === 'pointercancel') return przerwij();
  wReku = null;
  const gdzie = miejscePx(e);
  zakoncz(trwal, gdzie);
  // Palec nie najeżdża, więc dotknięcie wykresu wskazuje miejsce i zostawia je wskazane.
  if (trwal.dotyk && !trwal.ruszyl && !rysowanie().narzedzie) ustaw({ wskazane: wskazTu(gdzie) });
  ustaw({ strzalka: null, ramka: null, ciagnie: null, ...(trwal.dotyk ? { kursor: null } : {}) });
  zakonczGestUkladu();
  if (trwal.gest.co !== 'obraz') ekran.poGescie();
}

function zakoncz({ gest, od, dotyk, ruszyl, shift }: WReku, gdzie: Px): void {
  switch (gest.co) {
    case 'pret': return ruszyl ? pociagniety(gest.zWezla ?? gest.start, gdzie, dotyk) : klikniety(gdzie, dotyk);
    case 'obciazenie': {
      const { strzalka } = rysowanie();
      przyloz(od, dotyk, ruszyl ? strzalka : null);
      return;
    }
    case 'podpis':
      if (ruszyl) return;
      if (gest.podpis.cel.co === 'wymiar') return otworzWymiar(gest.podpis);
      zaznacz({ co: 'obciazenie', ids: [gest.podpis.cel.id] });
      return otworzWartosc(gest.podpis.cel.id);
    case 'wezel':
      if (ruszyl) {
        zmienUklad((u) => osadzWezel(u, gest.id), gest.klucz);
        ustaw({ cel: null });
        return;
      }
      return wybierz({ co: 'wezly', ids: [gest.id] }, shift);
    case 'wybor': return ruszyl ? undefined : wybierz(gest.z, shift);
    case 'ramka': {
      const { ramka } = rysowanie();
      if (!ramka) return;
      const E = rzut(kamera());
      const w = uklad().wezly.filter((q) => { const [x, y] = E(q); return x >= ramka[0] && x <= ramka[2] && y >= ramka[1] && y <= ramka[3]; });
      return zaznacz(w.length > 0 ? { co: 'wezly', ids: w.map((q) => q.id) } : null);
    }
    case 'obraz': return reka.ruszyla || gest.trzyma !== 'obrot' ? undefined : zaznacz(null);
    case 'maluj': return;
    default: return gest satisfies never;
  }
}

/** Shift dokłada do zaznaczenia i zdejmuje z niego. */
function wybierz(z: Zaznaczenie, dodaj: boolean): void {
  const { zaznaczone } = rysowanie();
  if (!dodaj || zaznaczone?.co !== z.co || (z.co !== 'wezly' && z.co !== 'prety') || (zaznaczone.co !== 'wezly' && zaznaczone.co !== 'prety')) return zaznacz(z);
  const [id] = z.ids as [string];
  const ids = zaznaczone.ids.includes(id) ? zaznaczone.ids.filter((q) => q !== id) : [...zaznaczone.ids, id];
  zaznacz(ids.length > 0 ? { co: z.co, ids } : null);
}

// ---------------------------------------------------------------- pręt

/** Pręt od początku do końca. Zwraca węzeł, na którym się skończył. */
export function postawPret(od: Punkt, dokad: Punkt): string {
  const postawiony: Omit<ReturnType<typeof dodajPret>, 'u'> = { koniec: '', pret: null };

  zmienUklad((u) => {
    const w = dodajPret(u, od, dokad, rysowanie().kratownica, rysowanie().profil, rysowanie().materialJakRama);
    Object.assign(postawiony, { koniec: w.koniec, pret: w.pret });
    return w.u;
  });
  zakonczGestUkladu();
  const { koniec, pret: nowy } = postawiony;

  ustaw({ ostatni: nowy === null ? null : { pret: nowy, koniec, swiezy: true }, zaznaczone: null });

  return koniec;
}

function pociagniety(start: Cel | null, gdzie: Px, dotyk: boolean): void {
  const cel = start && traf(uklad(), kamera(), gdzie, warunki(dotyk, start));
  odlozPioro();
  if (start && cel && odleglosc(start, cel) > 1e-3) postawPret(start, cel);
}

/** Tyle może minąć między dwoma dotknięciami tego samego miejsca, ms. */
const DWUKLIK = 450;
let poprzedniKlik: { gdzie: Px; czas: number } | null = null;

function klikniety(gdzie: Px, dotyk: boolean): void {
  const { od } = rysowanie();
  const teraz = performance.now();
  // Po postawieniu końca obraz może jeszcze podjeżdżać, więc to samo miejsce na ekranie jest już innym miejscem konstrukcji.
  const drugiRaz = od !== null && poprzedniKlik !== null && teraz - poprzedniKlik.czas < DWUKLIK && odstep(gdzie, poprzedniKlik.gdzie) <= promien(dotyk);
  poprzedniKlik = drugiRaz ? null : { gdzie, czas: teraz };
  if (drugiRaz) return odlozPioro();
  const cel = traf(uklad(), kamera(), gdzie, warunki(dotyk, od));
  if (!cel) return;
  if (!od) return ustaw({ od: cel, cel: null, ostatni: null });
  // Drugi raz w to samo miejsce kończy ciąg.
  if (odleglosc(od, cel) < 1e-3) return odlozPioro();
  const zamyka = cel.wezel !== undefined || cel.pret !== undefined;
  const koniec = postawPret(od, cel);
  const w = uklad().wezly.find((q) => q.id === koniec);
  // Koniec na czymś, co już stoi, zamyka ciąg. Koniec w pustym miejscu prowadzi dalej.
  const { ostatni } = rysowanie();
  ustaw({ od: zamyka || !w ? null : { x: w.x, y: w.y, z: w.z, wezel: w.id }, cel: null, blokada: null, ostatni: ostatni && { ...ostatni, samZamkniety: zamyka } });
}

// ---------------------------------------------------------------- podpory, przeguby i obciążenia

function maluj(gdzie: Px, byly: Set<string>, dotyk: boolean): void {
  const [u, k] = [uklad(), kamera()];
  const { narzedzie, podpora } = rysowanie();
  const r = promien(dotyk) + 4;
  const w = wezelPod(u, k, gdzie, r);
  // W trakcie malowania liczą się tylko węzły, bo pręt leży między nimi na całej drodze.
  const p = w === null && byly.size === 0 ? pretPod(u, k, gdzie, r) : null;
  const klucz = w ?? p?.id;
  if (klucz === undefined || byly.has(klucz)) return;
  byly.add(klucz);
  if (narzedzie === 'podpora') {
    let id = w ?? '';
    zmienUklad((s) => {
      let nowy = s;
      if (w === null) ({ u: nowy, id } = wezelW(s, naPrecieCo(s, k, p!, krokSiatki(k.s, dotyk))));
      return ustawPodpore(nowy, new Set([id]), podpora);
    }, 'maluj');
    byly.add(id);
    return zaznacz({ co: 'wezly', ids: [id] });
  }
  zmienUklad((s) => {
    if (w !== null) return przelaczPrzegubWezla(s, w);
    // Bliżej końca zwalnia się tylko ten jeden pręt, a w środku powstaje przegub między dwiema częściami.
    if (p!.t < 0.3) return przelaczPrzegub(s, p!.id, 'od');
    if (p!.t > 0.7) return przelaczPrzegub(s, p!.id, 'do');
    const srodek = wezelW(s, naPrecieCo(s, k, p!, krokSiatki(k.s, dotyk)));
    byly.add(srodek.id);
    return przelaczPrzegubWezla(srodek.u, srodek.id);
  }, 'maluj');
}
/** Obciążenie tam, gdzie wskazano. Klik kładzie takie jak poprzednio, a w to samo miejsce drugi raz tylko je zaznacza. */
function przyloz(gdzie: Px, dotyk: boolean, kierunek: IdKierunku | null): void {
  const k = kamera();
  let u = uklad();
  const { narzedzie, sila, rozlozone, moment } = rysowanie();
  const schemat = naKtorySchemat(u);
  const swoje = widoczny(u).obciazenia;
  const r = promien(dotyk) + 4;
  let w = narzedzie === 'rozlozone' ? null : wezelPod(u, k, gdzie, r);
  const s = w === null && narzedzie !== 'rozlozone' ? skrzyzowaniePod(u, k, gdzie, r) : null;
  if (s) ({ u, id: w } = wezelW(u, s.miejsce));
  const p = w === null ? pretPod(u, k, gdzie, promien(dotyk)) : null;
  if (w === null && !p) return zaznacz(null);
  if (narzedzie === 'rozlozone') {
    const kier = kierunek ?? rozlozone.kierunek;
    const jest = swoje.find((o) => o.rodzaj === 'liniowe' && o.prety.includes(p!.id) && ktoryKierunek(u, o) === kier);
    if (jest) return zaznacz({ co: 'obciazenie', ids: [jest.id] });
    ustaw({ rozlozone: { ...rozlozone, kierunek: kier } });

    return polozObciazenie(dodajRozlozone(u, p!.id, rozlozone.q, kier, schemat));
  }
  const naPrecie = p && naPrecieCo(u, k, p, krokSiatki(k.s, dotyk));
  const q = p && pret(u, p.id);
  const L = q ? odleglosc(...konce(u, q)) : 0;
  const miejsce: Miejsce = w !== null ? { wezel: w } : naPrecie!.t * L < 1e-3 ? { wezel: q!.od } : (1 - naPrecie!.t) * L < 1e-3 ? { wezel: q!.do } : { pret: p!.id, t: naPrecie!.t };

  if (narzedzie === 'moment') return polozObciazenie(dodajMoment(u, miejsce, moment, schemat));
  const kier = kierunek ?? sila.kierunek;
  const jest = swoje.find((o) => ((o.rodzaj === 'silaWezla' && 'wezel' in miejsce && o.wezel === miejsce.wezel) || (o.rodzaj === 'sila' && 'pret' in miejsce && o.prety.length === 1 && o.prety[0] === miejsce.pret && Math.abs(o.x - miejsce.t * L) < 1e-3)) && ktoryKierunek(u, o) === kier);
  if (jest) return zaznacz({ co: 'obciazenie', ids: [jest.id] });
  ustaw({ sila: { ...sila, kierunek: kier } });
  polozObciazenie(dodajSile(u, miejsce, sila.P, kier, schemat));
}

export function polozObciazenie({ u, id }: ReturnType<typeof dodajSile>): void {
  zmienUklad(() => u);
  pokazObciazenie(u, id);
}

// ---------------------------------------------------------------- dla ekranu

/** Obraz idzie za ręką w tej samej klatce, więc zmiana trafia na ekran, zanim zdarzenie się skończy. */
const odRazu = (f: (e: PointerEvent) => void) => (e: PointerEvent) => flushSync(() => f(e));
export const GESTY = {
  onPointerDown: odRazu(nacisnij),
  onPointerMove: odRazu(rusz),
  onPointerUp: odRazu(pusc),
  onPointerCancel: odRazu(pusc),
  onBlur: (e: { currentTarget: HTMLElement }) => { delete e.currentTarget.dataset.mysz; },
  onPointerLeave: (e: PointerEvent) => { if (!wReku && e.pointerType !== 'touch') ustaw({ kursor: null, wskazane: null, ...(rysowanie().od ? {} : { cel: null }) }); },
  onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
};
