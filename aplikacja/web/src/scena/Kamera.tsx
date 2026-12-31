/** Łączy kamerę belki z ekranem: wymiary okna, gesty i klatki. Zasady ruchu i gestów są w `kamera/`. */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PerspectiveCamera } from 'three';
import type { Model } from '@strzemie/silnik';
import { krzywa } from '../kamera/krzywa.ts';
import { RuchKamery } from '../kamera/prawo.ts';
import { RekaKamery } from '../kamera/reka.ts';
import { katyWidoku, obiektZBelki, przyciagnij, ustawKamere, type IdWidoku, type Obiekt, type Okno, type Zaslonieta } from './kadr.ts';
import type { Most } from './most.ts';
import css from './scena.module.css';

/** O tyle razy dłuższa albo krótsza belka to dla oka inna belka. */
const INNA_BELKA = 1.25;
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
  const kamera = useThree((s) => (s.camera instanceof PerspectiveCamera ? s.camera : null));

  if (kamera === null) throw new Error('Belkę pokazuje kamera z perspektywą.');

  const plotno = useThree((s) => s.gl.domElement);
  const { width: szer, height: wys } = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const { lewo = 0, prawo, dol, pasek = false, wReku = false, ciasno = false } = zaslonieta;
  const { dlugosc } = model.projekt.belka;
  const podpisy = model.projekt.obciazenia.some((o) => o.rodzaj === 'liniowe');
  // `x` zmienia się przy każdym ruchu kursora i nie może ruszać kamery. Bierzemy je dopiero przy zmianie widoku.
  const ciecie = useRef<number | null>(null);
  useLayoutEffect(() => { ciecie.current = przeciety ? x : null; });

  const okno = useMemo<Okno>(() => ({ szer, wys, lewo, prawo, dol, pasek, podpisy, ciasno }), [szer, wys, lewo, prawo, dol, pasek, podpisy, ciasno]);
  const obiekt = useMemo(
    () => obiektZBelki(model, podloga, dwaKierunki, (p) => przyciagnij(model, most.obraz, ciecie.current ?? dlugosc)(p)),
    [model, podloga, dwaKierunki, most, dlugosc],
  );
  const ruch = useMemo(() => new RuchKamery<Okno>(obiekt, okno), []);
  const biezacy = useRef(obiekt);
  /** Widok wybrany z menu albo klawiszem. null = użytkownik ustawił obraz po swojemu i zmiana okna ma go takim zostawić. */
  const widok = useRef<IdWidoku | null>('start');
  /** Strona, z której patrzymy. Przybliżenie i przesunięcie jej nie zmieniają, więc to nie to samo co `widok`. */
  const kierunek = useRef<IdWidoku | null>(null);
  const oglosKierunek = (nowy: IdWidoku | null) => { if (kierunek.current !== nowy) most.naKierunek((kierunek.current = nowy)); };
  const poprzednio = useRef<{ okno: Okno; obiekt: Obiekt; podloga: number; dwaKierunki: boolean; przeciety: boolean; dlugosc: number } | null>(null);

  useLayoutEffect(() => {
    const p = poprzednio.current;
    biezacy.current = obiekt;
    poprzednio.current = { okno, obiekt, podloga, dwaKierunki, przeciety, dlugosc };
    plotno.dataset.kadr = '';

    const inna = p === null || Math.max(dlugosc / p.dlugosc, p.dlugosc / dlugosc) > INNA_BELKA;
    // Zmiana okna lub wymiarów belki przestawia obraz od razu. To, co robi się samo, na przykład podłoga niżej tuż przed pęknięciem, jest płynne.
    const skok = !inna && (pasek !== p.okno.pasek || podloga !== p.podloga || dwaKierunki !== p.dwaKierunki);
    ruch.ustaw(okno, obiekt, { krawedzWReku: wReku || inna, plynnie: skok });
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
    else if (pasek && !p.okno.pasek) ruch.wroc();
    invalidate();
    most.kamera = kamera;
    most.sterowanie = {
      wlaczone: most.sterowanie?.wlaczone ?? true,
      jedzie: () => !ruch.prawieNaMiejscu,
      ustawWidok: (id) => ustaw(id, false),
      obroc: (obrot, wzniesienie) => { widok.current = null; oglosKierunek(null); ruch.krokObrotu(obrot, wzniesienie); invalidate(); },
      calosc: () => { ruch.wroc(); invalidate(); },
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

  useEffect(() => podlaczGesty(plotno, ruch, most, (co) => { if (co === 'obrot' || co === 'kadr') widok.current = null; if (co === 'obrot') oglosKierunek(null); invalidate(); }), [plotno, ruch, most, invalidate]);

  const plynie = useRef(false);
  const czesc = useRef(false);
  useFrame((_, dt) => {
    plynie.current = ruch.krok(Math.min(dt, plynie.current ? NAJDLUZSZA_KLATKA : PIERWSZA_KLATKA));
    ustawKamere(kamera, ruch.ujecie(), biezacy.current, ruch.okno);
    if (czesc.current !== ruch.czesc) most.naCzesc((czesc.current = ruch.czesc));
    for (const przesun of most.nakladki) przesun();

    const kadr = plynie.current ? '' : `${ruch.okno.szer} ${ruch.okno.wys}`;
    if (plotno.dataset.kadr !== kadr) plotno.dataset.kadr = kadr;

    if (plynie.current) invalidate();
  }, -1);
  return null;
}

function podlaczGesty(plotno: HTMLCanvasElement, ruch: RuchKamery<Okno>, most: Most, zmieniono: ConstructorParameters<typeof RekaKamery<Okno>>[2]): () => void {
  const reka = new RekaKamery(ruch, () => plotno, zmieniono);
  const wlaczone = () => most.sterowanie?.wlaczone ?? false;
  const naWcisniecie = (e: PointerEvent) => {
    if (reka.przyjmie(e)) reka.poloz(e, !wlaczone() ? null : e.pointerType === 'touch' || e.button === 0 ? 'obrot' : 'przesuniecie');
  };
  const naRuch = (e: PointerEvent) => { reka.rusz(e); };
  const naPuszczenie = (e: PointerEvent) => reka.pusc(e);
  const bezMenu = (e: Event) => e.preventDefault();
  const bezKolka = reka.podlaczKolko(plotno.closest<HTMLElement>(`.${css.bryla}`) ?? plotno, wlaczone);
  plotno.addEventListener('pointerdown', naWcisniecie);
  window.addEventListener('pointermove', naRuch);
  window.addEventListener('pointerup', naPuszczenie);
  window.addEventListener('pointercancel', naPuszczenie);
  plotno.addEventListener('contextmenu', bezMenu);
  return () => {
    bezKolka();
    plotno.removeEventListener('pointerdown', naWcisniecie);
    window.removeEventListener('pointermove', naRuch);
    window.removeEventListener('pointerup', naPuszczenie);
    window.removeEventListener('pointercancel', naPuszczenie);
    plotno.removeEventListener('contextmenu', bezMenu);
  };
}
