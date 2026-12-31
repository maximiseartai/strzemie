/** Stopa w przestrzeni: bryła z naciskiem gruntu pod spodem, a na niej siła, krawędzie, słup i obręcz przebicia do chwycenia. */
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Eye, Maximize } from 'lucide-react';
import { Legenda } from '../scena/Legenda.tsx';
import { RAMPA } from '../scena/mapy.ts';
import { useRozmiar } from '../ui/rozmiar.ts';
import cssSceny from '../scena/scena.module.css';
import { useUklad } from '../stan/uklad.ts';
import { pokazPanel } from '../stan/widok.ts';
import { Przycisk } from '../ui/index.tsx';
import { podlaczObraz, useKamera } from '../kamera/ekran.ts';
import { OBRACANIE } from '../kamera/obracanie.ts';
import { utworzBryleStopy, type BrylaStopy } from './bryla.ts';
import { ZnacznikOsi } from '../kamera/ZnacznikOsi.tsx';
import { zakresWokol } from '../siatka/linie.ts';
import { Siatka } from '../siatka/Siatka.tsx';
import { patrz, podjedzGdyTrzeba, pokazCalosc, ustawMiejsce } from './kadr.ts';
import { Nakladka } from './Nakladka.tsx';
import { obwodNaRysunku, type Obwod } from './obwod.ts';
import { nowaSkala, obraz, przechyl, type Obraz } from './przestrzen.ts';
import { ustaw, useStopa } from './stan.ts';
import css from './rysunek.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

interface Zaslonieta {
  zaslonieteLewo: number;
  zaslonietePrawo: number;
  zaslonietyDol: number;
  krawedzWReku: boolean;
}

/** Podpis i legenda mają własny wiersz, więc rysunek kończy się nad nimi, px. */
const LEGENDA = 52;

export function Rysunek({ waski, ...zaslonieta }: Zaslonieta & { waski: boolean }) {
  const u = wymagane(useUklad((s) => s.uklad), 'otwarta rama');
  const { kombinacja, obwod, skala, ciagnie, przechyl: przechylona, widok } = useStopa();
  const k = useKamera();
  const [podlacz, { szer, wys }, ref] = useRozmiar();
  const { zaslonieteLewo, zaslonietePrawo, zaslonietyDol, krawedzWReku } = zaslonieta;
  const o = useMemo(() => obraz(u, kombinacja), [u, kombinacja]);
  const przebicie = useMemo(() => obwodNaRysunku(o, obwod), [o, obwod]);
  const P = useMemo(() => przechyl(o, skala, przechylona), [o, skala, przechylona]);

  useLayoutEffect(() => {
    const el = wymagane(ref.current, 'element strony');
    const odlacz = podlaczObraz(el, { poObrocie: () => ustaw({ widok: null }) });
    return () => {
      odlacz();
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
    ustawMiejsce({ szer, wys, lewo: zaslonieteLewo, prawo: zaslonietePrawo, dol: zaslonietyDol + LEGENDA }, waski, { pierwszyRaz: !gotowy.current, krawedzWReku });
    gotowy.current = true;
  }, [szer, wys, zaslonieteLewo, zaslonietePrawo, zaslonietyDol, krawedzWReku, waski]);

  const { L, B } = wymagane(o.stopa.stopnie[0], 'stopień swobody');
  const zakres = useMemo(() => zakresWokol([{ x: -L / 2, y: 0, z: -B / 2 }, { x: L / 2, y: o.h, z: B / 2 }], 1), [L, B, o.h]);
  const calosc = ciagnie !== null || szer === 0 || !k.czesc;
  return (
    <div ref={podlacz} className={css.rysunek} role="group" aria-label="Rysunek stopy" data-rysunek="" data-kamera={JSON.stringify(k)} {...OBRACANIE} onDoubleClick={pokazCalosc}>
      <Siatka k={k} okno={{ szer, wys, lewo: zaslonieteLewo, prawo: zaslonietePrawo, dol: zaslonietyDol + LEGENDA }} zakres={zakres} podloga={0} waski={waski} />
      {szer > 0 ? <Plotno o={o} P={P} przebicie={przebicie} szer={szer} wys={wys} /> : null}
      {szer > 0 ? <Nakladka u={u} o={o} P={P} k={k} przebicie={przebicie} szer={szer} wys={wys} dol={wys - zaslonietyDol - LEGENDA} waski={waski} /> : null}
      <ZnacznikOsi k={k} widok={widok} patrz={patrz} maly={waski} lewo={zaslonieteLewo} dol={zaslonietyDol + LEGENDA} />
      {calosc ? null : <div className={cssSceny.calosc} style={{ right: zaslonietePrawo }}><Przycisk znak={Maximize} onClick={pokazCalosc}>Cała stopa</Przycisk></div>}
      <div className={cssSceny.dol} data-pasek="" style={{ left: zaslonieteLewo, right: zaslonietePrawo, bottom: zaslonietyDol }}><Podpis o={o} waski={waski} /></div>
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
    bryla.current = utworzBryleStopy(wymagane(plotno.current, 'płótno'));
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
function Podpis({ o, waski }: { o: Obraz; waski: boolean }) {
  const skala = useStopa((s) => s.skala);
  if (!o.policzone || !o.odpor) return null;
  const { k } = o.policzone;
  const zestawy = o.policzone.dane.zestawy;
  const nazwa = zestawy.length > 1 ? `${wymagane(zestawy[k.zestaw], 'zestaw sił').nazwa}, ${k.nazwa}` : k.nazwa;
  return (
    <div className={css.podpis}>
      <button type="button" className={css.kombinacja} title="Zmień kombinację" onClick={() => pokazPanel('widok')}><Eye size={16} aria-hidden /><span>{nazwa}</span></button>
      <Legenda
        nazwa={waski ? '' : 'Nacisk gruntu'} skala={{ tytul: 'Nacisk gruntu', wielkosc: 'nacisk', kolory: RAMPA, slowoDol: null, slowoGora: null, dol: 0, gora: skala, ponad: 'Więcej, niż wytrzyma grunt' }}
        znacznik={null} przekracza={o.granica !== null && o.odpor.max > o.granica} onKlik={() => pokazPanel('widok')}
      />
    </div>
  );
}
