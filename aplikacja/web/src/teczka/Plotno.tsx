/** Rysunek stropu: bryły, a na nich rzut z liniami albo droga siły. Rzut to ten sam strop widziany z góry, więc przejście do 3D jest ruchem kamery. */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Maximize } from 'lucide-react';
import { ileSztuk, rzutTeczki, type Teczka } from '@strzemie/strop';
import { useTeczka } from '../stan/teczka.ts';
import { Przycisk } from '../ui/index.tsx';
import { mieszanka } from '../uklad/bryla.ts';
import { przybliz, useKamera } from '../uklad/kamera.ts';
import { utworzRysunek, type RysunekBryl } from './bryla.ts';
import { bryly, strumien, type Bryly, type Strumien } from './geometria.ts';
import { GESTY, podlaczEkran } from './gesty.ts';
import { NakladkaRzutu, PoleWymiaru } from './NakladkaRzutu.tsx';
import { NakladkaStropu } from './NakladkaStropu.tsx';
import { useSprawdzanie } from './sprawdzanie.ts';
import { useSily, useStrop } from './stan.ts';
import { jestCalosc, pokazCalosc, ustawMiejsce } from './widok.ts';
import css from './strop.module.css';
import cssSceny from '../scena/scena.module.css';

export interface Zaslonieta {
  zaslonieteLewo: number;
  zaslonietePrawo: number;
  zaslonietyDol: number;
  krawedzWReku: boolean;
}

export function Plotno({ telefon, naRzucie, ...zaslonieta }: Zaslonieta & { telefon: boolean; naRzucie: boolean }) {
  const t = useTeczka((s) => s.teczka)!;
  const sily = useSily();
  const k = useKamera();
  const ref = useRef<HTMLDivElement>(null);
  const [{ szer, wys }, ustawRozmiar] = useState({ szer: 0, wys: 0 });
  const rozsuniecie = useStrop((s) => (naRzucie ? 0 : s.rozsuniecie));
  const sila = useStrop((s) => (naRzucie ? null : s.sila));
  const ciagnie = useStrop((s) => s.ciagnie);
  const { zaslonieteLewo, zaslonietePrawo, zaslonietyDol, krawedzWReku } = zaslonieta;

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
      podlaczEkran(null);
    };
  }, []);
  useLayoutEffect(() => { podlaczEkran({ element: ref.current!, rzut: naRzucie }); }, [naRzucie]);

  const b = useMemo(() => (sily.ok ? bryly(t, sily, rozsuniecie) : null), [t, sily, rozsuniecie]);
  const s = useMemo(() => (b && sily.ok && sila ? strumien(t, sily, b, sila) : null), [t, sily, b, sila]);
  const r = naRzucie ? rzutTeczki(t) : null;

  // Pierwszy kadr stoi od razu, a następne podjeżdżają: z rzutu do 3D obraz się przechyla, za paskiem przesuwa.
  const gotowy = useRef(false);
  const wReku = ciagnie !== null;
  useLayoutEffect(() => {
    if (szer === 0 || wys === 0) return;
    ustawMiejsce({ lewo: zaslonieteLewo, prawo: szer - zaslonietePrawo, gora: 0, dol: wys - zaslonietyDol }, naRzucie);
    if (!wReku) pokazCalosc(!gotowy.current || krawedzWReku);
    gotowy.current = true;
    // Po puszczeniu linii hala mieści się w kadrze od nowa, a w trakcie obraz stoi pod ręką.
  }, [szer, wys, zaslonieteLewo, zaslonietePrawo, zaslonietyDol, krawedzWReku, naRzucie, wReku && ciagnie !== 'obraz', r?.rzut.dlugosc, r?.rzut.szerokosc, r?.rzut.podciagi, t.elementy.length]);

  const calosc = useMemo(() => wReku || szer === 0 || jestCalosc(), [k, szer, wReku, t]);
  return (
    // `data-kamera` czytają testy, żeby wiedzieć, gdzie na ekranie jest który punkt stropu.
    <div
      ref={ref} className={css.rysunek} tabIndex={0} role="group" aria-label={opis(t, naRzucie)} data-rysunek="" data-kamera={JSON.stringify(k)} data-ciagnie={ciagnie ?? undefined}
      {...GESTY}
    >
      {szer > 0 && b ? <BrylyStropu t={t} b={b} s={s} szer={szer} wys={wys} naRzucie={naRzucie} /> : null}
      {szer > 0 && b && sily.ok ? (
        <svg className={css.nakladka} viewBox={`0 0 ${szer} ${wys}`}>
          {naRzucie ? (r ? <NakladkaRzutu r={r} b={b} k={k} telefon={telefon} /> : null)
            : <NakladkaStropu t={t} sily={sily} b={b} k={k} strumien={s} telefon={telefon} pole={{ lewo: zaslonieteLewo, prawo: szer - zaslonietePrawo, dol: wys - zaslonietyDol }} />}
        </svg>
      ) : null}
      {r ? <PoleWymiaru rzut={r.rzut} /> : null}
      {calosc ? null : <div className={cssSceny.calosc} style={{ right: zaslonietePrawo }}><Przycisk znak={Maximize} onClick={() => pokazCalosc()}>Cały strop</Przycisk></div>}
    </div>
  );
}

const opis = (t: Teczka, naRzucie: boolean): string => `${naRzucie ? 'Rzut stropu' : 'Strop w przestrzeni'}: ${t.elementy.map((e) => `${e.rodzaj === 'belka' ? e.projekt.nazwa : e.rodzaj === 'plyta' ? e.plyta.nazwa : e.rodzaj === 'slup' ? e.slup.nazwa : e.stopa.nazwa} ${ileSztuk(e)}`).join(', ')}${naRzucie ? '' : '. Strzałki wybierają element, a Enter go otwiera.'}`;

// ---------------------------------------------------------------- bryły

const BEZ_KOLORU = mieszanka('var(--dane-1)', 'var(--tlo)', 0.25);
const ZLY = mieszanka('var(--zle)', 'var(--tlo)', 0.35);
const RAZEM = mieszanka('var(--chwyt)', 'var(--tlo)', 0.35);

/** Im więcej siły niesie element, tym jest ciemniejszy, ale zawsze jaśniejszy od strumienia, który po nim płynie. */
const kolorUdzialu = (v: number): string => (Math.abs(v) < 0.04 ? BEZ_KOLORU : mieszanka('var(--dane-1)', 'var(--dane-2)', 0.15 + 0.75 * Math.min(Math.abs(v), 1)));

function BrylyStropu({ t, b, s, szer, wys, naRzucie }: { t: Teczka; b: Bryly; s: Strumien | null; szer: number; wys: number; naRzucie: boolean }) {
  const plotno = useRef<HTMLCanvasElement>(null);
  const rysunek = useRef<RysunekBryl | null>(null);
  const k = useKamera();
  const { zaznaczona, wskazana, przenoszona } = useStrop();
  const oceny = useSprawdzanie((q) => q.oceny);
  // Rzut pokazuje, jak strop stoi. Czy wytrzyma, widać dopiero w 3D.
  const zle = useMemo(() => new Set((naRzucie ? [] : [...oceny]).flatMap(([id, o]) => o.skrot.wersje.filter((w) => w.wytezenie > 1).flatMap((w) => w.nry.map((nr) => `${id}#${nr}`)))), [oceny, naRzucie]);

  useLayoutEffect(() => {
    rysunek.current = utworzRysunek(plotno.current!);
    return () => {
      rysunek.current?.zwolnij();
      rysunek.current = null;
    };
  }, []);
  const [wybrany, pod] = [zaznaczona && `${zaznaczona.element}#${zaznaczona.nr}`, przenoszona?.cel ?? wskazana];
  const cel = pod && `${pod.element}#${pod.nr}`;
  useLayoutEffect(() => {
    const q = rysunek.current;
    if (!q) return;
    q.rozmiar(szer, wys);
    q.zbuduj(b, {
      kolor: (klucz) => (klucz === wybrany || (przenoszona?.cel && klucz === cel) ? RAZEM : s && b.wgKlucza.get(klucz)?.rodzaj !== 'plyta' ? kolorUdzialu(s.udzialy.get(klucz) ?? 0) : zle.has(klucz) ? ZLY : klucz === cel ? mieszanka('var(--dane-1)', 'var(--dane-2)', 0.4) : BEZ_KOLORU),
      plyta: naRzucie ? 0 : s ? 0.45 : 0.6, sciany: true,
    });
    q.rysuj(useKamera.getState());
    // Sama kamera nie zmienia brył, więc rysuje je efekt poniżej.
  }, [t, b, s, zle, wybrany, cel, przenoszona, szer, wys, naRzucie]);
  useLayoutEffect(() => { rysunek.current?.rysuj(k); }, [k]);
  return <canvas ref={plotno} className={css.plotno} />;
}
