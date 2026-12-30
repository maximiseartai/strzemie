/**
 * Belka 3D wielokrotnego użytku. Wszystko dostaje przez propsy, więc ten sam widok pokazuje belkę
 * pod obecnym obciążeniem i kolejne kroki próby do zniszczenia.
 */
import { type KeyboardEvent, type ReactNode, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import type { Model, PolaStanu, Reakcja, StanPrzekroju, Tablica } from '@strzemie/silnik';
import { useWidok, type IdMapy, type Zaznaczenie } from '../stan/widok.ts';
import { Przycisk } from '../ui/index.tsx';
import { KAT_WIDZENIA, type IdWidoku } from './kadr.ts';
import { Legenda } from './Legenda.tsx';
import { opisSkali, skalaBetonu, skalaPrzekroju, skalaStali, wytrzymalosciObliczeniowe, type Wytrzymalosci } from './mapy.ts';
import { nowyMost, type Most } from './most.ts';
import { DymekSceny, EtykietaObciazenia, UchwytPrzekroju } from './Nakladki.tsx';
import { rozstawWyposazenie, type Wyposazenie } from './obciazenia.ts';
import { opisz, podsumowanie, type Kontekst } from './opis.ts';
import { utworzPola } from './pola.ts';
import css from './scena.module.css';
import { BEZ_CIECIA, utworzZasoby, type Zasoby } from './shadery.ts';
import { useMysz, type Kursor } from './useMysz.ts';
import type { Cel, Strzemiona, Wskazanie } from './wskazanie.ts';
import { osieStrzemienia, typyStrzemion } from './zbrojenie.ts';
import { Zawartosc } from './Zawartosc.tsx';

export interface PropsBryly {
  model: Model;
  pola: PolaStanu;
  mapa: IdMapy;
  /** Wytężenie wzdłuż belki, 1 = cała nośność. Potrzebne mapie wytężenia. */
  wytezenie?: Tablica | null;
  /** Ile razy powiększyć ugięcie. 1 = prawdziwa skala. */
  skalaUgiecia: number;
  /** Miejsce przekroju, m. */
  x: number;
  /** Czy odciąć część belki na prawo od `x`. */
  przeciety: boolean;
  /** Rozkład naprężeń w `x`, widoczny na powierzchni cięcia. */
  przekroj: StanPrzekroju | null;
  reakcje?: readonly Reakcja[];
  /** Domyślnie obliczeniowe. Próba na średnich wytrzymałościach podaje własne. */
  wytrzymalosci?: Wytrzymalosci;
  zaznaczenie?: Zaznaczenie | null;
  /** Kursor wskazuje miejsce na belce. null = zjechał z belki. Nie działa w trakcie cięcia. */
  onWskazX?: (x: number | null) => void;
  /** Użytkownik wybrał miejsce przekroju: kliknął w belkę albo przesunął płaszczyznę. */
  onX?: (x: number) => void;
  onZaznacz?: (z: Zaznaczenie | null) => void;
  /** Przeciąganie obciążenia lub podpory. Bez tego propsa stoją w miejscu. */
  onPrzesun?: (z: Zaznaczenie, x: number, koniec: boolean) => void;
  /** Dlaczego nie ma wyników, na przykład przy belce bez wystarczającego podparcia. */
  ostrzezenie?: string | null;
  /** Sterowanie nad obrazem. */
  children?: ReactNode;
}

const WIDOKI: readonly { id: IdWidoku; nazwa: string; klawisz: string }[] = [
  { id: 'start', nazwa: 'Start', klawisz: '0' },
  { id: 'bok', nazwa: 'Z boku', klawisz: '1' },
  { id: 'przod', nazwa: 'Z przodu', klawisz: '2' },
  { id: 'gora', nazwa: 'Z góry', klawisz: '3' },
];

const OBROT_KLAWISZEM = Math.PI / 24;
const BEZ_REAKCJI: readonly Reakcja[] = [];

function maWebGl(): boolean {
  const kontekst = document.createElement('canvas').getContext('webgl2');
  kontekst?.getExtension('WEBGL_lose_context')?.loseContext();
  return kontekst !== null;
}

export function Bryla(props: PropsBryly) {
  const [dziala, ustawDziala] = useState(maWebGl);
  if (!dziala) {
    return (
      <div className={css.bryla}>
        <div className={css.komunikat}>
          <h2>Obraz 3D jest niedostępny</h2>
          <p>Przeglądarka nie udostępnia karty graficznej (WebGL 2). Te same wyniki są na wykresach.</p>
          <Przycisk wariant="glowny" onClick={() => useWidok.setState({ widok: 'wykresy' })}>Pokaż wykresy</Przycisk>
          <Przycisk onClick={() => ustawDziala(maWebGl())}>Spróbuj ponownie</Przycisk>
        </div>
      </div>
    );
  }
  return <Obraz {...props} onUtrata={() => ustawDziala(false)} />;
}

function Obraz({
  model, pola, mapa, wytezenie = null, skalaUgiecia, x, przeciety, przekroj, reakcje = BEZ_REAKCJI, wytrzymalosci, zaznaczenie = null,
  onWskazX, onX, onZaznacz, onPrzesun, ostrzezenie = null, children, onUtrata,
}: PropsBryly & { onUtrata: () => void }) {
  const plotno = useRef<HTMLDivElement>(null);
  const idOpisu = useId();
  const [most] = useState(nowyMost);
  const [zasoby] = useState(utworzZasoby);
  useEffect(() => () => zasoby.zwolnij(), [zasoby]);
  const [wskazanie, ustawWskazanie] = useState<{ w: Wskazanie; kursor: Kursor } | null>(null);

  const f = useMemo(() => wytrzymalosci ?? wytrzymalosciObliczeniowe(model), [wytrzymalosci, model]);
  const skala = useMemo(() => skalaPrzekroju(mapa, model), [mapa, model]);
  const dane = useMemo(() => {
    const zrodlo = mapa === 'wytezenie' ? wytezenie : mapa === 'ugiecie' ? pola.ugiecie : mapa === 'rysy' ? pola.rysa : null;
    const granica = mapa === 'wytezenie' ? 1 : (skala?.gora ?? 1);
    return utworzPola(model, pola, zrodlo && zrodlo.map((v) => Math.abs(v) / granica));
  }, [model, pola, wytezenie, mapa, skala]);

  const { zbrojenie, przekroj: ksztalt } = model.projekt;
  const strzemiona = useMemo<Strzemiona[]>(() => {
    let odNumeru = 0;
    return typyStrzemion(model).map((typ) => {
      const s = { ...typ, odNumeru, osie: osieStrzemienia(model, typ.srednica, typ.ramiona) };
      odNumeru += typ.x.length;
      return s;
    });
    // Strzemiona zależą tylko od zbrojenia i kształtu, a model zmienia się przy każdym ruchu obciążenia.
  }, [zbrojenie, ksztalt, model.projekt.belka.dlugosc]);
  const wyposazenie = useMemo(() => rozstawWyposazenie(model), [model]);

  useWyroznienie(most, zasoby, model, wyposazenie, wskazanie?.w ?? null, zaznaczenie);

  const ciecie = przeciety ? x : BEZ_CIECIA;
  const cel = useMemo<Cel>(
    () => ({ model, dane, skala: skalaUgiecia, ciecie, strzemiona, elementy: wyposazenie.elementy }),
    [model, dane, skalaUgiecia, ciecie, strzemiona, wyposazenie],
  );

  useMysz(plotno, {
    most, cel,
    onWskaz(w, kursor) {
      ustawWskazanie(w && { w, kursor });
      // Przy przecięciu położenie kursora nie może ruszać płaszczyzny, bo uciekałaby spod niego.
      if (!przeciety) onWskazX?.(w && w.rodzaj !== 'element' ? w.x : null);
    },
    onKlik(w) {
      if (w && w.rodzaj !== 'element' && !przeciety) onX?.(w.x);
      const { prety, strzemiona: strefy } = zbrojenie;
      onZaznacz?.(
        w?.rodzaj === 'element' ? w.zaznaczenie
          : w?.rodzaj === 'pret' ? { rodzaj: 'prety', id: prety[w.grupa]!.id }
            : w?.rodzaj === 'strzemie' ? { rodzaj: 'strzemiona', id: strefy[w.strefa]!.id } : null,
      );
    },
    onPrzesun: onPrzesun ?? null,
  });

  const kontekst: Kontekst = { model, pola, dane, mapa, wytezenie, przekroj: przeciety ? przekroj : null, reakcje, wytrzymalosci: f };
  const opis = wskazanie && istnieje(wskazanie.w, model) ? opisz(wskazanie.w, kontekst) : null;
  const wybrany = (e: number) => {
    const z = wyposazenie.elementy[e]?.zaznaczenie;
    const w = wskazanie?.w.rodzaj === 'element' ? wskazanie.w.zaznaczenie : null;
    return z !== undefined && [w, zaznaczenie].some((q) => q?.rodzaj === z.rodzaj && q.id === z.id);
  };
  const etykiety = wyposazenie.etykiety.filter((e, _, wszystkie) => wszystkie.length <= 8 || wybrany(e.element));
  const zarysowany = useMemo(() => pola.zarysowany.includes(1), [pola]);
  const naLegendzie = (s: 'przekroj' | 'beton' | 'stal') => (opis?.znacznik?.skala === s ? opis.znacznik.wartosc : null);

  const naKlawisz = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.metaKey || e.ctrlKey) return;
    const widok = WIDOKI.find((w) => w.klawisz === e.key);
    if (widok) {
      most.ustawWidok(widok.id);
      return;
    }
    const k = most.kontrolki;
    if (e.target !== plotno.current || !k) return;
    const ruchy: Record<string, () => void> = {
      ArrowLeft: () => void k.rotate(-OBROT_KLAWISZEM, 0, true),
      ArrowRight: () => void k.rotate(OBROT_KLAWISZEM, 0, true),
      ArrowUp: () => void k.rotate(0, -OBROT_KLAWISZEM, true),
      ArrowDown: () => void k.rotate(0, OBROT_KLAWISZEM, true),
      '+': () => void k.dollyTo(k.distance * 0.85, true),
      '=': () => void k.dollyTo(k.distance * 0.85, true),
      '-': () => void k.dollyTo(k.distance / 0.85, true),
    };
    const ruch = ruchy[e.key];
    if (!ruch) return;
    e.preventDefault();
    most.widok = null;
    ruch();
    most.odswiez();
  };

  return (
    <div className={css.bryla} onKeyDown={naKlawisz}>
      <div
        ref={plotno} className={css.plotno} tabIndex={0} role="group" aria-label="Belka w trzech wymiarach" aria-describedby={idOpisu}
      >
        <Canvas
          frameloop="demand" flat dpr={[1, 2]} camera={{ fov: KAT_WIDZENIA }} gl={{ antialias: true, alpha: true }}
          onCreated={({ gl, scene, camera }) => {
            gl.domElement.addEventListener('webglcontextlost', () => { if (gl.domElement.isConnected) onUtrata(); });
            // Dostęp dla pomiarów wydajności, tak jak `strzemie` w main.tsx.
            if (import.meta.env.DEV) Object.assign(window, { scena3d: { gl, scene, camera, most } });
          }}
        >
          <Zawartosc
            most={most} zasoby={zasoby} model={model} dane={dane} strzemiona={strzemiona} wyposazenie={wyposazenie} mapa={mapa}
            skala={skalaUgiecia} x={x} przeciety={przeciety} przekroj={przeciety ? przekroj : null} wytrzymalosci={f}
          />
        </Canvas>
      </div>
      <p id={idOpisu} className="tylko-czytnik">
        {podsumowanie(kontekst)} Strzałki obracają belkę, plus i minus przybliżają, cyfry od 0 do 3 zmieniają widok.
      </p>
      {etykiety.map((e) => <EtykietaObciazenia key={e.element} most={most} cel={cel} e={e} wybrana={wybrany(e.element)} />)}
      {onX ? <UchwytPrzekroju most={most} cel={cel} x={x} onX={onX} /> : null}
      <div className={css.gora}>
        <div className={css.sterowanie}>{children}</div>
        <div className={css.widoki} role="group" aria-label="Widok kamery">
          {WIDOKI.map((w) => (
            <Przycisk key={w.id} wariant="cichy" aria-keyshortcuts={w.klawisz} onClick={() => most.ustawWidok(w.id)}>{w.nazwa}</Przycisk>
          ))}
        </div>
      </div>
      <div className={css.legendy}>
        {skala ? <Legenda skala={skala} znacznik={naLegendzie('przekroj')} /> : null}
        {przeciety || mapa === 'betonNaprezenia' ? <Legenda skala={skalaBetonu(f)} znacznik={naLegendzie('beton')} /> : null}
        {przeciety || mapa === 'stalNaprezenia' ? <Legenda skala={skalaStali(f)} znacznik={naLegendzie('stal')} /> : null}
      </div>
      <p className={css.podpis}>
        {opisSkali(skalaUgiecia)}
        {zarysowany ? 'Położenie rys schematyczne.' : ''}
      </p>
      {ostrzezenie ? <p className={css.ostrzezenie} role="alert">{ostrzezenie}</p> : null}
      {opis ? <DymekSceny opis={opis} kursor={wskazanie!.kursor} /> : null}
    </div>
  );
}

/** Obrys wskazanych i zaznaczonych elementów. Osobno od reszty sceny, bo zmienia się przy każdym ruchu myszy. */
function useWyroznienie(most: Most, { uniformy: u }: Zasoby, model: Model, wyposazenie: Wyposazenie, w: Wskazanie | null, z: Zaznaczenie | null): void {
  useLayoutEffect(() => {
    const { prety, strzemiona } = model.projekt.zbrojenie;
    const element = (q: Zaznaczenie | null) =>
      q ? wyposazenie.elementy.findIndex((e) => e.zaznaczenie.rodzaj === q.rodzaj && e.zaznaczenie.id === q.id) : -1;
    const nowe = [
      w?.rodzaj === 'pret' ? model.prety.slice(0, w.grupa).reduce((s, q) => s + q.length, 0) + w.nr : -1,
      z?.rodzaj === 'prety' ? prety.findIndex((g) => g.id === z.id) : -1,
      w?.rodzaj === 'strzemie' ? w.numer : -1,
      z?.rodzaj === 'strzemiona' ? strzemiona.findIndex((g) => g.id === z.id) : -1,
      element(w?.rodzaj === 'element' ? w.zaznaczenie : null),
      element(z),
    ];
    if (nowe.every((v, i) => v === (i < 4 ? u.uWybor.value[i] : u.uElement.value.getComponent(i - 4)))) return;
    u.uWybor.value = nowe.slice(0, 4);
    u.uElement.value.set(nowe[4]!, nowe[5]!);
    most.odswiez();
  }, [most, u, model, wyposazenie, w, z]);
}

/** Wskazany element mógł zniknąć po cofnięciu zmiany, zanim użytkownik ruszył myszą. */
function istnieje(w: Wskazanie, { projekt }: Model): boolean {
  switch (w.rodzaj) {
    case 'pret': return w.nr < (projekt.zbrojenie.prety[w.grupa]?.liczba ?? 0);
    case 'strzemie': return w.strefa < projekt.zbrojenie.strzemiona.length;
    case 'beton': return w.x <= projekt.belka.dlugosc;
    case 'element': return [...projekt.obciazenia, ...projekt.belka.podpory].some((q) => q.id === w.zaznaczenie.id);
    default: return w satisfies never;
  }
}
