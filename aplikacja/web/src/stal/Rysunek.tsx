import { useLayoutEffect, useMemo, useRef } from 'react';
import { Maximize } from 'lucide-react';
import type { BelkaStalowaUkladu, Uklad } from '@strzemie/uklady';
import { podlaczObraz, useKamera } from '../kamera/ekran.ts';
import { OBRACANIE } from '../kamera/obracanie.ts';
import { ZnacznikOsi } from '../kamera/ZnacznikOsi.tsx';
import { Legenda } from '../scena/Legenda.tsx';
import { NAPREZENIA } from '../scena/mapy.ts';
import cssSceny from '../scena/scena.module.css';
import { zakresWokol } from '../siatka/linie.ts';
import { Siatka } from '../siatka/Siatka.tsx';
import { Przycisk } from '../ui/index.tsx';
import { useRozmiar } from '../ui/rozmiar.ts';
import { utworzBryleBelki, type BrylaBelki } from './bryla.ts';
import { patrz, podjedzGdyTrzeba, pokazCalosc, ustawMiejsce } from './kadr.ts';
import { Nakladka } from './Nakladka.tsx';
import { obrazBelki, PODPORA, type ObrazBelki } from './obraz.ts';
import { coWidac } from './slowa.ts';
import { ustaw, useStal } from './stan.ts';
import css from './rysunek.module.css';

interface Zaslonieta {
  zaslonieteLewo: number;
  zaslonietePrawo: number;
  zaslonietyDol: number;
  krawedzWReku: boolean;
}

const LEGENDA = 52;

const SIATKA_NAJMNIEJ_M = 1;

export function Rysunek({ u, b, zaslonieteLewo, zaslonietePrawo, zaslonietyDol, krawedzWReku }: Zaslonieta & { u: Uklad; b: BelkaStalowaUkladu }) {
  const { zeStropem, widok } = useStal();
  const k = useKamera();
  const [podlacz, { szer, wys }, ref] = useRozmiar();
  const o = useMemo(() => obrazBelki(u, b, zeStropem), [u, b, zeStropem]);
  const okno = { szer, wys, lewo: zaslonieteLewo, prawo: zaslonietePrawo, dol: zaslonietyDol + LEGENDA };
  const zmierzone = szer > 0 && wys > 0;
  const gotowy = useRef(false);

  useLayoutEffect(() => podlaczObraz(ref.current!, { poObrocie: () => ustaw({ widok: null }) }), []);

  useLayoutEffect(() => { if (zmierzone && gotowy.current) podjedzGdyTrzeba(); }, [o, zmierzone]);

  useLayoutEffect(() => {
    if (!zmierzone) return;
    ustawMiejsce(okno, { pierwszyRaz: !gotowy.current, krawedzWReku });
    gotowy.current = true;
  }, [szer, wys, zaslonieteLewo, zaslonietePrawo, zaslonietyDol, krawedzWReku]);

  const { L, h } = o.ksztalt;
  const podloga = -h / 2 - PODPORA.wysokosc;
  const zakres = useMemo(() => zakresWokol([{ x: 0, y: podloga, z: -h }, { x: L, y: h, z: h }], SIATKA_NAJMNIEJ_M), [L, h, podloga]);

  return (
    <div ref={podlacz} className={css.rysunek} role="group" aria-label="Rysunek belki stalowej" data-rysunek="" data-kamera={JSON.stringify(k)} {...OBRACANIE} onDoubleClick={pokazCalosc}>
      <Siatka k={k} okno={okno} zakres={zakres} podloga={podloga} telefon={false} />
      {zmierzone ? <><Plotno o={o} szer={szer} wys={wys} /><Nakladka o={o} k={k} szer={szer} wys={wys} /></> : null}
      <ZnacznikOsi k={k} widok={widok} patrz={patrz} telefon={false} lewo={zaslonieteLewo} dol={zaslonietyDol + LEGENDA} />
      {zmierzone && k.czesc ? <div className={cssSceny.calosc} style={{ right: zaslonietePrawo }}><Przycisk znak={Maximize} onClick={pokazCalosc}>Cała belka</Przycisk></div> : null}
      <div className={cssSceny.dol} data-pasek="" style={{ left: zaslonieteLewo, right: zaslonietePrawo, bottom: zaslonietyDol }}><Podpis o={o} b={b} /></div>
    </div>
  );
}

function Plotno({ o, szer, wys }: { o: ObrazBelki; szer: number; wys: number }) {
  const plotno = useRef<HTMLCanvasElement>(null);
  const bryla = useRef<BrylaBelki | null>(null);
  const k = useKamera();

  useLayoutEffect(() => {
    bryla.current = utworzBryleBelki(plotno.current!);

    return () => {
      bryla.current?.zwolnij();
      bryla.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    bryla.current?.rozmiar(szer, wys);
    bryla.current?.zbuduj(o);
    bryla.current?.rysuj(useKamera.getState());
  }, [o, szer, wys]);

  useLayoutEffect(() => bryla.current?.rysuj(k), [k]);

  return <canvas ref={plotno} className={css.plotno} />;
}

function Podpis({ o, b: { wynik: { fy, ugiecieMm } } }: { o: ObrazBelki; b: BelkaStalowaUkladu }) {
  return (
    <div className={css.podpis}>
      <p>{coWidac(o.ksztalt, ugiecieMm)}</p>
      <Legenda nazwa="Stal" skala={{ tytul: 'Stal', wielkosc: 'sigmaStali', dol: -fy, gora: fy, kolory: NAPREZENIA, slowoDol: 'ściskanie', slowoGora: 'rozciąganie', ponad: 'stal płynie' }} znacznik={null} przekracza={false} />
    </div>
  );
}
