import { useLayoutEffect, useMemo, useRef } from 'react';
import { Maximize, RotateCcw } from 'lucide-react';
import type { BelkaStalowaUkladu, Uklad } from '@strzemie/uklady';
import { podlaczObraz, useKamera } from '../kamera/ekran.ts';
import { OBRACANIE } from '../kamera/obracanie.ts';
import { W_ROGU_RYSUNKU } from '../kamera/miejsce-znacznika.ts';
import { ZnacznikOsi } from '../kamera/ZnacznikOsi.tsx';
import { Legenda } from '../scena/Legenda.tsx';
import { NAPREZENIA } from '../scena/mapy.ts';
import cssSceny from '../scena/scena.module.css';
import { zakresWokol } from '../siatka/linie.ts';
import { Siatka } from '../siatka/Siatka.tsx';
import { Przycisk } from '../ui/index.tsx';
import { useRozmiar } from '../ui/rozmiar.ts';
import { useUklad } from '../stan/uklad.ts';
import { mniejRuchu } from '../stan/zniszczenie.ts';
import { utworzBryleBelki, type BrylaBelki } from './bryla.ts';
import { patrz, podjedzGdyTrzeba, pokazCalosc, ustawMiejsce } from './kadr.ts';
import { pokazKsztalt, pokazOdPoczatku, useKlatka, zatrzymajKlatki } from './klatki.ts';
import { Nakladka } from './Nakladka.tsx';
import type { KsztaltBelki } from './ksztalt.ts';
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

const PRZYCISK_CALEJ_BELKI_PX = 144;

const STRZALKAMI = 'strzalki:';

const SIATKA_NAJMNIEJ_M = 1;

export function Rysunek({ u, b, zaslonieteLewo, zaslonietePrawo, zaslonietyDol, krawedzWReku }: Zaslonieta & { u: Uklad; b: BelkaStalowaUkladu }) {
  const { zeStropem, widok } = useStal();
  const k = useKamera();
  const [podlacz, { szer, wys }, ref] = useRozmiar();
  const sesja = useUklad((s) => s.sesja);
  const wReku = useUklad((s) => s.gest !== null && !s.gest.startsWith(STRZALKAMI));
  const o = useMemo(() => obrazBelki(u, b, zeStropem, wReku), [u, b, zeStropem, wReku]);
  const przekroje = useKlatka((s) => s.przekroje) ?? o.ksztalt.przekroje;
  const wKlatce = useMemo(() => ({ ...o, ksztalt: { ...o.ksztalt, przekroje } }), [o, przekroje]);
  const okno = { szer, wys, lewo: zaslonieteLewo, prawo: zaslonietePrawo, dol: zaslonietyDol + LEGENDA };
  const zmierzone = szer > 0 && wys > 0;
  const gotowy = useRef(false);

  useLayoutEffect(() => podlaczObraz(ref.current!, { poObrocie: () => ustaw({ widok: null }) }), []);

  useLayoutEffect(() => { if (zmierzone && gotowy.current && !wReku) podjedzGdyTrzeba(); }, [o, zmierzone, wReku]);

  useLayoutEffect(() => pokazKsztalt(o.ksztalt, { sesja, wReku }), [o, sesja, wReku]);

  useLayoutEffect(() => zatrzymajKlatki, []);

  useLayoutEffect(() => {
    if (!zmierzone) return;
    ustawMiejsce(okno, { pierwszyRaz: !gotowy.current, krawedzWReku });
    gotowy.current = true;
  }, [szer, wys, zaslonieteLewo, zaslonietePrawo, zaslonietyDol, krawedzWReku]);

  const { L, h } = o.ksztalt;
  const podloga = -h / 2 - PODPORA.wysokosc;
  const zakres = useMemo(() => zakresWokol([{ x: 0, y: podloga, z: -h }, { x: L, y: h, z: h }], SIATKA_NAJMNIEJ_M), [L, h, podloga]);

  const zPrzyciskiem = zmierzone && k.czesc && !wReku;

  return (
    <div ref={podlacz} className={css.rysunek} role="group" aria-label="Rysunek belki stalowej" data-rysunek="" data-kamera={JSON.stringify(k)} {...OBRACANIE} onDoubleClick={pokazCalosc}>
      <Siatka k={k} okno={okno} zakres={zakres} podloga={podloga} waski={false} />
      {zmierzone ? <><Plotno o={wKlatce} szer={szer} wys={wys} /><Nakladka u={u} o={wKlatce} k={k} szer={szer} wys={wys} /></> : null}
      <ZnacznikOsi k={k} widok={widok} patrz={patrz} okno={okno} miejsce={W_ROGU_RYSUNKU} />
      {zPrzyciskiem ? <div className={cssSceny.calosc} style={{ right: zaslonietePrawo }}><Przycisk znak={Maximize} onClick={pokazCalosc}>Cała belka</Przycisk></div> : null}
      <div className={css.coWidac} style={{ left: zaslonieteLewo, right: zaslonietePrawo + (zPrzyciskiem ? PRZYCISK_CALEJ_BELKI_PX : 0) }}><CoWidac ksztalt={o.ksztalt} ugiecieMm={b.wynik.ugiecieMm} /></div>
      <div className={cssSceny.dol} style={{ left: zaslonieteLewo, right: zaslonietePrawo, bottom: zaslonietyDol }}><LegendaStali fy={b.wynik.fy} /></div>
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

function CoWidac({ ksztalt, ugiecieMm }: { ksztalt: KsztaltBelki; ugiecieMm: number }) {
  return (
    <>
      <p>{coWidac(ksztalt, ugiecieMm)}</p>
      {ksztalt.pas?.rodzaj === 'ucieka' && !mniejRuchu() ? <Przycisk znak={RotateCcw} wariant="cichy" onClick={() => pokazOdPoczatku(ksztalt)}>Jeszcze raz</Przycisk> : null}
    </>
  );
}

const LegendaStali = ({ fy }: { fy: number }) => (
  <Legenda nazwa="Stal" skala={{ tytul: 'Stal', wielkosc: 'sigmaStali', dol: -fy, gora: fy, kolory: NAPREZENIA, slowoDol: 'ściskanie', slowoGora: 'rozciąganie', ponad: 'stal płynie' }} znacznik={null} przekracza={false} />
);
