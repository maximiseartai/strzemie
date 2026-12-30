/** Łączy kamerę z ekranem: mysz, dotyk i gładzik, wymiary okna i klatki. Zasady ruchu są w `kadr.ts`. */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { PerspectiveCamera } from 'three';
import type { Model } from '@strzemie/silnik';
import { katyWidoku, krzywa, obiektZBelki, przyciagnij, RuchKamery, ustawKamere, type IdWidoku, type Obiekt, type Okno, type Zaslonieta } from './kadr.ts';
import type { Most } from './most.ts';
import css from './scena.module.css';

/** O tyle razy dłuższa albo krótsza belka to dla oka inna belka. */
const INNA_BELKA = 1.25;
/** Mniejsze drgnięcie ręki to jeszcze kliknięcie, px. */
const PROG_RUCHU = 4;
/** Prędkość puszczenia liczymy z tylu ostatnich milisekund. Kto zatrzymał rękę przed puszczeniem, nie chce rozpędu. */
const OKNO_PREDKOSCI = 80;
const BEZRUCH_PRZED_PUSZCZENIEM = 50;
/** Logarytm przybliżenia na piksel kółka. Rozsunięcie palców na gładziku przychodzi jako kółko z klawiszem Ctrl i dużo mniejszymi liczbami. */
const KOLKO = 0.0022;
const SZCZYPANIE = 0.012;
const NAJWYZEJ_NARAZ = 0.5;
/** Pierwsza klatka po bezczynności miałaby przyrost liczony w sekundach, więc dostaje zwykły, s. */
const PIERWSZA_KLATKA = 1 / 60;
const NAJDLUZSZA_KLATKA = 0.1;

const MNIEJ_RUCHU = '(prefers-reduced-motion: reduce)';
export const mniejRuchu = () => window.matchMedia(MNIEJ_RUCHU).matches;

interface Props {
  most: Most;
  model: Model;
  x: number;
  przeciety: boolean;
  zaslonieta: Zaslonieta;
  /** Odległość od spodu belki do podłogi, m. Belka spadnie właśnie tam, więc podłoga zawsze jest w kadrze i kamera nie musi za nią jechać. */
  podloga: number;
  /** Czy belka zgina się też w bok. Kamera patrzy wtedy z wyższego miejsca. */
  dwaKierunki: boolean;
}

export function Kamera({ most, model, x, przeciety, zaslonieta, podloga, dwaKierunki }: Props) {
  const kamera = useThree((s) => s.camera) as PerspectiveCamera;
  const plotno = useThree((s) => s.gl.domElement);
  const { width: szer, height: wys } = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const { lewo = 0, prawo, dol, pasek = false, wReku = false } = zaslonieta;
  const { dlugosc } = model.projekt.belka;
  const podpisy = model.projekt.obciazenia.some((o) => o.rodzaj === 'liniowe');
  // `x` zmienia się przy każdym ruchu kursora i nie może ruszać kamery. Bierzemy je dopiero przy zmianie widoku.
  const ciecie = useRef<number | null>(null);
  useLayoutEffect(() => { ciecie.current = przeciety ? x : null; });

  const okno = useMemo<Okno>(() => ({ szer, wys, lewo, prawo, dol, pasek, podpisy }), [szer, wys, lewo, prawo, dol, pasek, podpisy]);
  const obiekt = useMemo(
    () => obiektZBelki(model, podloga, dwaKierunki, (p) => przyciagnij(model, most.obraz, ciecie.current ?? dlugosc)(p)),
    [model, podloga, dwaKierunki, most, dlugosc],
  );
  const ruch = useMemo(() => new RuchKamery(obiekt, okno), []);
  /** Widok wybrany z menu albo klawiszem. null = użytkownik ustawił obraz po swojemu i zmiana okna ma go takim zostawić. */
  const widok = useRef<IdWidoku | null>('start');
  /** Strona, z której patrzymy. Przybliżenie i przesunięcie jej nie zmieniają, więc to nie to samo co `widok`. */
  const kierunek = useRef<IdWidoku | null>(null);
  const oglosKierunek = (nowy: IdWidoku | null) => { if (kierunek.current !== nowy) most.naKierunek((kierunek.current = nowy)); };
  const poprzednio = useRef<{ okno: Okno; obiekt: Obiekt; podloga: number; dwaKierunki: boolean; przeciety: boolean; dlugosc: number } | null>(null);

  useLayoutEffect(() => {
    const p = poprzednio.current;
    poprzednio.current = { okno, obiekt, podloga, dwaKierunki, przeciety, dlugosc };
    const inna = p === null || Math.max(dlugosc / p.dlugosc, p.dlugosc / dlugosc) > INNA_BELKA;
    // Zmiana okna lub wymiarów belki przestawia obraz od razu. To, co robi się samo, na przykład podłoga niżej tuż przed pęknięciem, jest płynne.
    const skok = !inna && (pasek !== p.okno.pasek || podloga !== p.podloga || dwaKierunki !== p.dwaKierunki);
    ruch.ustaw(okno, obiekt, { wReku: wReku || inna, skok });
    const ustaw = (nowy: IdWidoku, natychmiast: boolean) => {
      widok.current = nowy;
      oglosKierunek(nowy);
      ruch.pokaz(katyWidoku(nowy, model, okno, dwaKierunki, przeciety), natychmiast);
      invalidate();
    };
    if (inna) ustaw('start', true);
    else if (przeciety !== p.przeciety) ustaw('start', false);
    // Kąt widoku zależy od okna i belki, ale nie od pasków: ciągnięta krawędź nie może obracać belki. Trwające przejście tylko dostaje nowy cel.
    else if (widok.current && (szer !== p.okno.szer || wys !== p.okno.wys || obiekt !== p.obiekt)) ustaw(widok.current, !skok && !ruch.wPrzejsciu);
    // Pytanie „gdzie pęknie?” dotyczy całej belki, więc widać ją także wtedy, gdy ktoś był akurat przy jednym pręcie.
    else if (pasek && !p.okno.pasek) ruch.calosc();
    invalidate();
    most.kamera = kamera;
    most.sterowanie = {
      wlaczone: most.sterowanie?.wlaczone ?? true,
      ustawWidok: (id) => ustaw(id, false),
      obroc: (obrot, wzniesienie) => { widok.current = null; oglosKierunek(null); ruch.krokObrotu(obrot, wzniesienie); invalidate(); },
      calosc: () => { ruch.calosc(); invalidate(); },
      przybliz: (ile) => { widok.current = null; ruch.krokPrzyblizenia(ile); invalidate(); },
    };
  }, [ruch, okno, obiekt, przeciety, wReku]);

  useLayoutEffect(() => {
    const styl = getComputedStyle(plotno);
    ruch.ruchPaska = { czas: Number.parseFloat(styl.getPropertyValue('--czas-okno')) / 1000, krzywa: krzywa(styl.getPropertyValue('--ease-drawer')) };
  }, [ruch, plotno]);
  useEffect(() => {
    const zapytanie = window.matchMedia(MNIEJ_RUCHU);
    const ustaw = () => { ruch.bezRuchu = zapytanie.matches; };
    ustaw();
    zapytanie.addEventListener('change', ustaw);
    return () => zapytanie.removeEventListener('change', ustaw);
  }, [ruch]);

  useEffect(() => podlaczGesty(plotno, ruch, most, (co) => { if (co) widok.current = null; if (co === 'obrot') oglosKierunek(null); invalidate(); }), [plotno, ruch, most, invalidate]);

  const plynie = useRef(false);
  const czesc = useRef(false);
  useFrame((_, dt) => {
    plynie.current = ruch.krok(Math.min(dt, plynie.current ? NAJDLUZSZA_KLATKA : PIERWSZA_KLATKA));
    ustawKamere(kamera, ruch.ujecie(), ruch.obiekt, ruch.okno);
    if (czesc.current !== ruch.czesc) most.naCzesc((czesc.current = ruch.czesc));
    for (const przesun of most.nakladki) przesun();
    if (plynie.current) invalidate();
  }, -1);
  return null;
}

interface Miejsce {
  x: number;
  y: number;
}

/** Lewy przycisk i jeden palec obracają, prawy, środkowy i dwa palce przesuwają, kółko i szczypanie przybliżają. */
function podlaczGesty(plotno: HTMLCanvasElement, ruch: RuchKamery, most: Most, zmiana: (co?: 'obrot' | 'kadr') => void): () => void {
  // Kółko działa też nad uchwytem i legendą. Uchwyt jeździ za kursorem, więc inaczej oddalanie stawałoby w połowie.
  const bryla = plotno.closest<HTMLElement>(`.${css.bryla}`) ?? plotno;
  const wskazniki = new Map<number, Miejsce>();
  let przyciskObrotu = true;
  let ruszony = false;
  let slad: (Miejsce & { t: number })[] = [];

  const srodek = (): Miejsce => {
    const m = [...wskazniki.values()];
    return { x: m.reduce((s, p) => s + p.x, 0) / m.length, y: m.reduce((s, p) => s + p.y, 0) / m.length };
  };
  const rozstaw = () => {
    const [a, b] = [...wskazniki.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const obraca = () => przyciskObrotu && wskazniki.size === 1;
  const naObrazie = ({ x, y }: Miejsce): Miejsce => {
    const r = plotno.getBoundingClientRect();
    return { x: x - r.left, y: y - r.top };
  };
  const predkosc = (t: number): Miejsce | undefined => {
    const [a, b] = [slad[0], slad.at(-1)];
    if (!a || !b || b.t - a.t < 8 || t - b.t > BEZRUCH_PRZED_PUSZCZENIEM) return undefined;
    return { x: (1000 * (b.x - a.x)) / (b.t - a.t), y: (1000 * (b.y - a.y)) / (b.t - a.t) };
  };

  const naWcisniecie = (e: PointerEvent) => {
    if (wskazniki.size >= 2 || (wskazniki.size === 1 && e.pointerType === 'mouse')) return;
    wskazniki.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // Pierwszy palec może trzymać obciążenie (`useMysz.ts`). Zostaje na liście, bo gdy dojdzie drugi, oba przejmuje kamera.
    if (!most.sterowanie?.wlaczone) return;
    for (const id of wskazniki.keys()) plotno.setPointerCapture(id);
    przyciskObrotu = e.pointerType === 'touch' || e.button === 0;
    ruszony = wskazniki.size > 1;
    slad = [];
    ruch.chwyc();
    zmiana();
  };
  const naRuch = (e: PointerEvent) => {
    const stary = wskazniki.get(e.pointerId);
    if (!stary) return;
    if (!most.sterowanie?.wlaczone) {
      wskazniki.set(e.pointerId, { x: e.clientX, y: e.clientY });
      return;
    }
    if (!ruszony && Math.hypot(e.clientX - stary.x, e.clientY - stary.y) <= PROG_RUCHU) return;
    const przed = { ...srodek(), rozstaw: rozstaw() };
    wskazniki.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // Pierwszy ruch za progiem tylko zaczyna gest. Inaczej belka przeskoczyłaby o szerokość progu.
    if (!ruszony) {
      ruszony = true;
      return;
    }
    const po = srodek();
    slad = [...slad.filter((p) => e.timeStamp - p.t < OKNO_PREDKOSCI), { ...po, t: e.timeStamp }];
    const obrot = obraca();
    if (obrot) ruch.obroc(po.x - przed.x, po.y - przed.y);
    else {
      ruch.przesun(po.x - przed.x, po.y - przed.y);
      if (przed.rozstaw > 0 && rozstaw() > 0) ruch.przybliz(naObrazie(po), Math.log(rozstaw() / przed.rozstaw));
    }
    zmiana(obrot ? 'obrot' : 'kadr');
  };
  const naPuszczenie = (e: PointerEvent) => {
    if (!wskazniki.has(e.pointerId)) return;
    const v = e.type === 'pointerup' ? predkosc(e.timeStamp) : undefined;
    const obrot = obraca();
    wskazniki.delete(e.pointerId);
    slad = [];
    // Drugi palec dalej trzyma obraz i przejmuje go bez skoku.
    if (wskazniki.size > 0) return;
    ruch.pusc(obrot ? v : undefined, obrot ? undefined : v);
    zmiana();
  };
  const naKolko = (e: WheelEvent) => {
    e.preventDefault();
    if (!most.sterowanie?.wlaczone) return;
    const piksele = e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : e.deltaMode === WheelEvent.DOM_DELTA_PAGE ? plotno.clientHeight : 1);
    const ile = -piksele * (e.ctrlKey ? SZCZYPANIE : KOLKO);
    if (ile === 0) return;
    ruch.kolko(naObrazie({ x: e.clientX, y: e.clientY }), Math.min(Math.max(ile, -NAJWYZEJ_NARAZ), NAJWYZEJ_NARAZ));
    zmiana('kadr');
  };
  const bezMenu = (e: Event) => e.preventDefault();

  plotno.addEventListener('pointerdown', naWcisniecie);
  // Palec trzymający obciążenie należy do elementu nad płótnem, więc jego ruch i puszczenie słychać dopiero w oknie.
  window.addEventListener('pointermove', naRuch);
  window.addEventListener('pointerup', naPuszczenie);
  window.addEventListener('pointercancel', naPuszczenie);
  bryla.addEventListener('wheel', naKolko, { passive: false });
  plotno.addEventListener('contextmenu', bezMenu);
  return () => {
    plotno.removeEventListener('pointerdown', naWcisniecie);
    window.removeEventListener('pointermove', naRuch);
    window.removeEventListener('pointerup', naPuszczenie);
    window.removeEventListener('pointercancel', naPuszczenie);
    bryla.removeEventListener('wheel', naKolko);
    plotno.removeEventListener('contextmenu', bezMenu);
  };
}
