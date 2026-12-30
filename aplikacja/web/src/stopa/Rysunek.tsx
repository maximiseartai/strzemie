/** Stopa w przestrzeni: bryła z naciskiem gruntu pod spodem, a na niej siła, krawędzie, słup i obręcz przebicia do chwycenia. */
import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Maximize } from 'lucide-react';
import { Legenda } from '../scena/Legenda.tsx';
import { RAMPA } from '../scena/mapy.ts';
import cssSceny from '../scena/scena.module.css';
import { useUklad } from '../stan/uklad.ts';
import { pokazPanel } from '../stan/widok.ts';
import { Przycisk } from '../ui/index.tsx';
import { obroc, przesunKamere, przybliz, useKamera, zatrzymajKamere, type Px } from '../uklad/kamera.ts';
import { utworzBryleStopy, type BrylaStopy } from './bryla.ts';
import { jestCalosc, podjedzGdyTrzeba, pokazCalosc, ustawMiejsce } from './kadr.ts';
import { Nakladka } from './Nakladka.tsx';
import { obwodNaRysunku, type Obwod } from './obwod.ts';
import { nowaSkala, obraz, przechyl, type Obraz } from './przestrzen.ts';
import { ustaw, useStopa } from './stan.ts';
import css from './rysunek.module.css';

interface Zaslonieta {
  zaslonieteLewo: number;
  zaslonietePrawo: number;
  zaslonietyDol: number;
  krawedzWReku: boolean;
}

/** Na telefonie podpis i legenda zajmują całą szerokość, więc rysunek kończy się nad nimi, px. */
const LEGENDA = 52;

export function Rysunek({ telefon, ...zaslonieta }: Zaslonieta & { telefon: boolean }) {
  const u = useUklad((s) => s.uklad)!;
  const { kombinacja, obwod, skala, ciagnie, przechyl: przechylona } = useStopa();
  const k = useKamera();
  const ref = useRef<HTMLDivElement>(null);
  const [{ szer, wys }, ustawRozmiar] = useState({ szer: 0, wys: 0 });
  const { zaslonieteLewo, zaslonietePrawo, zaslonietyDol, krawedzWReku } = zaslonieta;
  const o = useMemo(() => obraz(u, kombinacja), [u, kombinacja]);
  const przebicie = useMemo(() => obwodNaRysunku(o, obwod), [o, obwod]);
  const P = useMemo(() => przechyl(o, skala, przechylona), [o, skala, przechylona]);

  useLayoutEffect(() => {
    const el = ref.current!;
    const zmierz = () => ustawRozmiar((r) => (r.szer === el.clientWidth && r.wys === el.clientHeight ? r : { szer: el.clientWidth, wys: el.clientHeight }));
    zmierz();
    const obserwator = new ResizeObserver(zmierz);
    obserwator.observe(el);
    // Reakcja na kółko w React nie może zatrzymać przewijania strony.
    const kolko = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      przybliz([e.clientX - r.left, e.clientY - r.top], Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)));
    };
    el.addEventListener('wheel', kolko, { passive: false });
    return () => {
      obserwator.disconnect();
      el.removeEventListener('wheel', kolko);
    };
  }, []);

  // Głębokość wykresu i kadr stoją, dopóki coś jest w ręku. Inaczej rosnący nacisk wyglądałby na taki sam.
  const gotowy = useRef(false);
  useLayoutEffect(() => {
    if (szer === 0 || wys === 0 || ciagnie !== null) return;
    ustaw({ skala: nowaSkala(o) });
    if (gotowy.current) podjedzGdyTrzeba();
  }, [o, ciagnie, szer, wys]);
  useLayoutEffect(() => {
    if (szer === 0 || wys === 0) return;
    ustawMiejsce({ lewo: zaslonieteLewo, prawo: szer - zaslonietePrawo, gora: 0, dol: wys - zaslonietyDol - LEGENDA }, telefon);
    pokazCalosc(!gotowy.current || krawedzWReku);
    gotowy.current = true;
  }, [szer, wys, zaslonieteLewo, zaslonietePrawo, zaslonietyDol, krawedzWReku, telefon]);

  const calosc = useMemo(() => ciagnie !== null || szer === 0 || jestCalosc(), [u, k, szer, ciagnie]);
  return (
    <div ref={ref} className={css.rysunek} role="group" aria-label="Rysunek stopy" data-rysunek="" data-kamera={JSON.stringify(k)} {...useObracanie(ref)} onDoubleClick={() => { ustaw({ widok: 'start' }); pokazCalosc(); }}>
      {szer > 0 ? <Plotno o={o} P={P} przebicie={przebicie} szer={szer} wys={wys} /> : null}
      {szer > 0 ? <Nakladka u={u} o={o} P={P} k={k} przebicie={przebicie} szer={szer} wys={wys} dol={wys - zaslonietyDol - LEGENDA} telefon={telefon} /> : null}
      {calosc ? null : <div className={cssSceny.calosc} style={{ right: zaslonietePrawo }}><Przycisk znak={Maximize} onClick={() => pokazCalosc()}>Cała stopa</Przycisk></div>}
      <div className={cssSceny.dol} data-pasek="" style={{ left: zaslonieteLewo, right: zaslonietePrawo, bottom: zaslonietyDol }}><Podpis o={o} telefon={telefon} /></div>
    </div>
  );
}

function Plotno({ o, P, przebicie, szer, wys }: { o: Obraz; P: ReturnType<typeof przechyl>; przebicie: Obwod | null; szer: number; wys: number }) {
  const plotno = useRef<HTMLCanvasElement>(null);
  const bryla = useRef<BrylaStopy | null>(null);
  const k = useKamera();
  const pokaz = useStopa((s) => s.pokaz);
  const skala = useStopa((s) => s.skala);
  useLayoutEffect(() => {
    bryla.current = utworzBryleStopy(plotno.current!);
    return () => {
      bryla.current?.zwolnij();
      bryla.current = null;
    };
  }, []);
  useLayoutEffect(() => {
    const b = bryla.current;
    if (!b) return;
    b.rozmiar(szer, wys);
    b.zbuduj(o, P, pokaz, skala, przebicie && { a: przebicie.o.a, zle: przebicie.o.wytezenie > 1 });
    b.rysuj(useKamera.getState());
  }, [o, P, pokaz, skala, przebicie, szer, wys]);
  useLayoutEffect(() => { bryla.current?.rysuj(k); }, [k]);
  return <canvas ref={plotno} className={css.plotno} />;
}

/** Która kombinacja jest na rysunku i co znaczą kolory. Oba prowadzą do paska, w którym się je zmienia. */
function Podpis({ o, telefon }: { o: Obraz; telefon: boolean }) {
  const skala = useStopa((s) => s.skala);
  if (!o.policzone || !o.odpor) return null;
  const { k } = o.policzone;
  const zestawy = o.policzone.dane.zestawy;
  const nazwa = zestawy.length > 1 ? `${zestawy[k.zestaw]!.nazwa}, ${k.nazwa}` : k.nazwa;
  return (
    <div className={css.podpis}>
      <button type="button" className={css.kombinacja} title="Zmień kombinację" onClick={() => pokazPanel('widok')}>{nazwa}</button>
      <Legenda
        nazwa={telefon ? '' : 'Nacisk gruntu'} skala={{ tytul: 'Nacisk gruntu', wielkosc: 'nacisk', kolory: RAMPA, slowoDol: null, slowoGora: null, dol: 0, gora: skala, ponad: 'Więcej, niż wytrzyma grunt' }}
        znacznik={null} przekracza={o.granica !== null && o.odpor.max > o.granica} onKlik={() => pokazPanel('widok')}
      />
    </div>
  );
}

/** Obrót na piksel, radiany. Tyle samo co w rysunku konstrukcji. */
const NA_PIKSEL = 0.008;
/** Puste miejsce obraca, prawy przycisk i dwa palce przesuwają, a szczypanie przybliża. */
function useObracanie(ref: React.RefObject<HTMLDivElement | null>) {
  const palce = useRef(new Map<number, Px>());
  const start = useRef<{ od: Px; az: number; el: number; przesuwa: boolean } | null>(null);
  const szczypta = useRef<{ odstep: number; srodek: Px } | null>(null);
  const miejsce = (e: PointerEvent): Px => { const r = ref.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const para = () => { const [a, b] = [...palce.current.values()] as [Px, Px]; return { odstep: Math.hypot(a[0] - b[0], a[1] - b[1]), srodek: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Px }; };
  const pusc = (e: PointerEvent) => {
    palce.current.delete(e.pointerId);
    start.current = null;
    szczypta.current = null;
  };
  return {
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onPointerDown: (e: PointerEvent) => {
      if (e.target instanceof Element && e.target.closest('button')) return;
      ref.current!.setPointerCapture(e.pointerId);
      zatrzymajKamere();
      palce.current.set(e.pointerId, miejsce(e));
      const { az, el } = useKamera.getState();
      start.current = palce.current.size === 1 ? { od: miejsce(e), az, el, przesuwa: e.button === 1 || e.button === 2 } : null;
      szczypta.current = palce.current.size === 2 ? para() : null;
    },
    onPointerMove: (e: PointerEvent) => {
      if (!palce.current.has(e.pointerId)) return;
      const [gdzie, przedtem] = [miejsce(e), palce.current.get(e.pointerId)!];
      palce.current.set(e.pointerId, gdzie);
      if (szczypta.current && palce.current.size === 2) {
        const p = para();
        przesunKamere(p.srodek[0] - szczypta.current.srodek[0], p.srodek[1] - szczypta.current.srodek[1]);
        przybliz(p.srodek, p.odstep / Math.max(szczypta.current.odstep, 1));
        szczypta.current = p;
      } else if (start.current?.przesuwa) przesunKamere(gdzie[0] - przedtem[0], gdzie[1] - przedtem[1]);
      else if (start.current) {
        const { od, az, el } = start.current;
        ustaw({ widok: null });
        // Od spodu stopy nie widać, bo leży na gruncie.
        obroc(az - (gdzie[0] - od[0]) * NA_PIKSEL, Math.max(el + (gdzie[1] - od[1]) * NA_PIKSEL, 0));
      }
    },
    onPointerUp: pusc,
    onPointerCancel: pusc,
  };
}
