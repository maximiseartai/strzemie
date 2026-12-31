/**
 * Słup w przestrzeni, z prętami w środku i siłą na głowicy. Odsunięcie siły od osi to mimośród, więc moment zmienia się przez pociągnięcie strzałki.
 * Przerywana linia między górą a dołem to droga siły: im dalej od osi słupa biegnie, tym większy tam moment.
 */
import { useLayoutEffect, useMemo, useRef, type KeyboardEvent } from 'react';
import { Maximize } from 'lucide-react';
import { wiersz } from '@strzemie/uklady';
import { zapis, zJednostka } from '../format.ts';
import { Legenda } from '../scena/Legenda.tsx';
import { RAMPA } from '../scena/mapy.ts';
import { grot } from '../schemat/ksztalty.ts';
import { zakonczGestUkladu, zmienUklad, useZeStropu } from '../stan/uklad.ts';
import { pokazPanel } from '../stan/widok.ts';
import { patrzZ, podlaczObraz, stanObraz, ustawNoweMiejsce, ustawObraz, useKamera, wrocDoCalosci } from '../kamera/ekran.ts';
import { katyKamery, KIERUNKI_KAMERY, naPlaszczyznie, osieKamery, rzut, type Kamera, type Px } from '../kamera/rzut.ts';
import type { Punkt } from '@strzemie/edycja/uklad';
import { gestyRysunku } from '../gest/rysunek.ts';
import { ZnacznikOsi } from '../kamera/ZnacznikOsi.tsx';
import { zakresWokol } from '../siatka/linie.ts';
import { Siatka } from '../siatka/Siatka.tsx';
import { Przycisk } from '../ui/index.tsx';
import { utworzBryle, type BrylaSlupa } from './bryla.ts';
import { OBOK_WYKRESU, ogladanySlup, opis, PODPIS_W_PODSTAWIE, punkt, SILA } from './kadr.ts';
import { mozliwe, zmienSily } from '@strzemie/edycja/slup';
import { zRamy } from './otworz.ts';
import { patrz } from './patrz.ts';
import { useRozmiar } from '../ui/rozmiar.ts';
import { otworzGrupe, ustawStan, useStanSlupa } from './stan.ts';
import type { PoliczonySlup } from './wynik.ts';
import type { WynikZestawu } from '@strzemie/silnik';
import css from './slup.module.css';

interface Props {
  w: PoliczonySlup;
  nr: number;
  sam: boolean;
  /** Próba dokłada siły po kolei: mnożnik i słup policzony przy tym mnożniku. */
  proba?: { k: number; z: WynikZestawu };
}

interface Chwyt {
  readonly koniec: 'gora' | 'dol';
  readonly start: Punkt;
  readonly naPoziomie: Punkt | null;
  readonly od: Px;
  readonly klucz: string;
}

export function Slup3D({ w, nr, sam, proba }: Props) {
  const [podlacz, { szer, wys }, ref] = useRozmiar();
  const plotno = useRef<HTMLCanvasElement>(null);
  const bryla = useRef<BrylaSlupa | null>(null);
  const k = useKamera();
  const kolory = useStanSlupa((s) => s.kolory);
  const widok = useStanSlupa((s) => s.widok);
  const z = proba?.z ?? w.s.wynik.zestawy[nr]!;
  const mnoznik = proba?.k ?? 1;
  const o = useMemo(() => opis(w, z, nr, mnoznik, kolory, sam), [w, z, nr, mnoznik, kolory, sam]);
  // Siły z ramy i ze stropu mają właściciela gdzie indziej, więc na słupie się ich nie chwyta.
  const swoje = useZeStropu() === null && sam && !proba;
  const wolno = useMemo(() => (swoje ? mozliwe(w.u) : { gora: false, dol: false, H: false }), [w.u, swoje]);

  useLayoutEffect(() => {
    bryla.current = utworzBryle(plotno.current!);
    const odlacz = podlaczObraz(ref.current!, { poObrocie: () => ustawStan({ widok: null }) });
    return () => {
      odlacz();
      bryla.current?.zwolnij();
      bryla.current = null;
    };
  }, []);

  const okno = { szer, wys, lewo: 0, prawo: 0, dol: 0 };
  const widziany = useRef(false);
  // Kadr zależy od wymiarów słupa, a nie od sił, więc strzałka w ręku nie rusza obrazem.
  const wymiary = JSON.stringify([szer, wys, o.dol, o.L, o.przekroj, o.naDole, o.naGorze, o.sasiedzi.length]);
  useLayoutEffect(() => {
    if (szer === 0 || wys === 0) return;
    const { widok: strona } = useStanSlupa.getState();
    const katy = katyKamery(strona ? KIERUNKI_KAMERY[strona] : useKamera.getState());
    const zRysunkuRamy = zRamy.jest;
    zRamy.jest = false;
    const rzecz = ogladanySlup(o);
    if (zRysunkuRamy) ustawObraz(okno, rzecz, { krawedzWReku: true, plynnie: true });
    else ustawNoweMiejsce(okno, rzecz);
    if (zRysunkuRamy) patrzZ(katy);
    else if (!widziany.current) stanObraz(katy);
    widziany.current = true;
  }, [wymiary]);

  useLayoutEffect(() => {
    if (szer === 0) return;
    bryla.current?.rozmiar(szer, wys);
    bryla.current?.zbuduj(o);
    bryla.current?.rysuj(useKamera.getState());
  }, [o, szer, wys]);
  useLayoutEffect(() => { bryla.current?.rysuj(k); }, [k]);

  const E = rzut(k);
  const ex = wiersz(o.osie, 0);
  const glowica: Punkt = { x: o.dol[0] + ex[0] * o.L, y: o.dol[1] + ex[1] * o.L, z: o.dol[2] + ex[2] * o.L };
  const srodek = szer > 0 ? { gora: E(glowica), dol: E(punkt(o.dol)) } : null;
  const zakres = useMemo(() => zakresWokol([punkt(o.dol), glowica], 0.75), [wymiary]);
  const calosc = szer === 0 || !k.czesc;

  /** Punkt poziomej płaszczyzny pod kursorem. Gdy widać ją z krawędzi, ruch idzie wzdłuż ekranu. */
  const naPoziomie = (px: Px, y: number): Punkt | null => (Math.abs(osieKamery(k).oko.y) > 0.12 ? naPlaszczyznie(k, px, 'y', y) : null);

  function przesunSile({ koniec, start, naPoziomie: chwyt, od, klucz }: Chwyt, px: Px, dokladnie: boolean): void {
    const teraz = chwyt && naPoziomie(px, start.y);
    const { prawo } = osieKamery(k);
    const cel: Punkt = teraz ? { x: start.x + teraz.x - chwyt.x, y: start.y, z: start.z + teraz.z - chwyt.z }
      : { x: start.x + (prawo.x * (px[0] - od[0])) / k.s, y: start.y, z: start.z + (prawo.z * (px[0] - od[0])) / k.s };
    const os = koniec === 'gora' ? glowica : punkt(o.dol);
    const [ey, ez] = [wiersz(o.osie, 1), wiersz(o.osie, 2)];
    const v = { x: cel.x - os.x, y: 0, z: cel.z - os.z };
    const krok = dokladnie ? 0.001 : 0.005;
    // W osi słupa siła się zatrzaskuje, osobno w każdym kierunku.
    const zatrzask = (m: number) => (!dokladnie && Math.abs(m) * k.s < 6 ? 0 : Math.round(m / krok) * krok);
    const [y, b] = [zatrzask(v.x * ey[0] + v.z * ey[2]), zatrzask(v.x * ez[0] + v.z * ez[2])];
    const { N } = z.zestaw;
    const zaokr = (m: number) => Math.round(m * 10) / 10 + 0;
    zmienUklad((u) => zmienSily(u, nr, koniec === 'gora' ? { gora: zaokr(-N * y), goraBok: zaokr(N * b) } : { dol: zaokr(-N * y), dolBok: zaokr(N * b) }), klucz);
  }

  function otworzTrafione(px: Px): void {
    if (!srodek) return;
    const [a, b] = [srodek.dol, srodek.gora];
    const L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1;
    const t = ((px[0] - a[0]) * (b[0] - a[0]) + (px[1] - a[1]) * (b[1] - a[1])) / L2;
    const obok = Math.hypot(px[0] - a[0] - (b[0] - a[0]) * t, px[1] - a[1] - (b[1] - a[1]) * t);
    if (obok > (Math.max(o.geometria.h, o.geometria.b) / 1600) * k.s + 8) return;
    if (t > 0 && t < 1) otworzGrupe('zbrojenie');
    else if (Math.abs(t < 0 ? t : t - 1) * Math.sqrt(L2) < 0.5 * k.s) otworzGrupe('wysokosc');
  }

  const gesty = gestyRysunku({
    element: () => ref.current,
    gotowy: () => true,
    zatwierdzWpis: () => 'gest zaczyna sie',
    najedz: () => undefined,
    odjedz: () => undefined,
    zacznij: ({ gdzie, krok, cel, obrazStoi }) => {
      const koniec = cel?.closest('[data-uchwyt]')?.getAttribute('data-uchwyt');

      if (!obrazStoi || !o.mimosrody || (koniec !== 'gora' && koniec !== 'dol')) return { co: 'obrot', klik: otworzTrafione };
      const start = o.mimosrody[koniec === 'gora' ? 1 : 0];
      const chwyt: Chwyt = { koniec, start, naPoziomie: naPoziomie(gdzie, start.y), od: gdzie, klucz: krok };

      return {
        co: 'rzecz',
        rusz: (px, dokladnie) => przesunSile(chwyt, px, dokladnie),
        pusc: (_, ruszyl) => { if (!ruszyl) otworzGrupe('sily'); },
        odwolaj: () => undefined,
      };
    },
  });

  const strzalkami = (koniec: 'gora' | 'dol') => (e: KeyboardEvent) => {
    const krok = e.shiftKey ? 25 : e.altKey ? 1 : 5;
    const ruch = ({ ArrowRight: [krok, 0], ArrowLeft: [-krok, 0], ArrowDown: [0, krok], ArrowUp: [0, -krok] } as Partial<Record<string, readonly [number, number]>>)[e.key];
    if (!ruch) return;
    e.preventDefault();
    e.stopPropagation();
    const { N } = z.zestaw;
    zmienUklad((u) => {
      const [M, B] = koniec === 'gora' ? ['gora', 'goraBok'] as const : ['dol', 'dolBok'] as const;
      const { pion, bok } = z.zestaw;
      const [teraz, terazBok] = koniec === 'gora' ? [-pion.koniec, -bok.koniec] : [-pion.poczatek, -bok.poczatek];
      return zmienSily(u, nr, { [M]: Math.round((teraz + (N * ruch[0]) / 1000) * 10) / 10, [B]: Math.round((terazBok + (N * ruch[1]) / 1000) * 10) / 10 });
    });
    zakonczGestUkladu();
  };

  return (
    <div
      ref={podlacz} className={css.scena} role="group" aria-label={`Słup, wysokość ${zJednostka(o.L, 'polozenie')}`} data-slup="" data-kamera={JSON.stringify(k)}
      {...gesty}
      onDoubleClick={wrocDoCalosci}
    >
      <Siatka k={k} waski={false} okno={okno} zakres={zakres} poczatek={punkt(o.dol)} podloga={o.dol[1]} />
      <canvas ref={plotno} className={css.plotno} />
      {srodek && o.mimosrody ? <Sily k={k} mimosrody={o.mimosrody} wychylenie={punkt(o.przesuniecie.slice(-3))} srodek={srodek} z={z} wolno={wolno} szer={szer} wGore={o.naGorze === 'blok' ? 0.3 * k.s * Math.cos(k.el) : 0} onKlawisz={strzalkami} /> : null}
      <ZnacznikOsi k={k} widok={widok} patrz={patrz} okno={okno} miejsce={OBOK_WYKRESU} />
      {calosc ? null : <div className={css.calosc}><Przycisk znak={Maximize} onClick={wrocDoCalosci}>Cały słup</Przycisk></div>}
      {kolory && szer >= 300 ? <div className={css.legenda}><Legenda nazwa="Wytężenie" skala={{ tytul: 'Wytężenie', wielkosc: 'procent', dol: 0, gora: 100, kolory: RAMPA, slowoDol: null, slowoGora: null, ponad: 'przekroczone' }} znacznik={null} przekracza={z.wytezenie > 1} onKlik={() => pokazPanel('widok')} /></div> : null}
    </div>
  );
}

/** Strzałka na głowicy, droga siły przez słup i punkt, w którym wychodzi z podstawy. */
export function Sily({ k, mimosrody: [a, b], wychylenie, srodek, z, wolno, szer, wGore, onKlawisz }: {
  k: Kamera; mimosrody: [Punkt, Punkt]; /** O ile głowica odjechała na obrazie, m. Siła jedzie razem z nią. */ wychylenie: Punkt; srodek: { gora: Px; dol: Px }; z: WynikZestawu; wolno: { gora: boolean; dol: boolean }; szer: number; wGore: number; onKlawisz: (koniec: 'gora' | 'dol') => (e: KeyboardEvent) => void;
}) {
  const E = rzut(k);
  const [d, g] = [E(a), E({ x: b.x + wychylenie.x, y: b.y + wychylenie.y, z: b.z + wychylenie.z })];
  const { N, pion, bok } = z.zestaw;
  const e = (M: number, B: number) => (1000 * Math.hypot(M, B)) / N;
  const [eg, ed] = [e(pion.koniec, bok.koniec), e(pion.poczatek, bok.poczatek)];
  const ostrze = g[1] - SILA.luz - wGore;
  const ogon = ostrze - SILA.dlugosc;
  const x = Math.min(Math.max(g[0], 34), szer - 34);
  const poPrawej = g[0] >= srodek.gora[0];
  const napis = (v: number) => `e ${zapis(v, 0)}\u202fmm`;
  const uchwyt = (koniec: 'gora' | 'dol', nazwa: string) => (wolno[koniec] ? { 'data-uchwyt': koniec, tabIndex: 0, role: 'button', 'aria-label': `${nazwa} Strzałki przesuwają.`, onKeyDown: onKlawisz(koniec) } : {});
  // Napisy stoją obok uchwytów, a nie w nich, bo czytnik dostaje całe zdanie. Chwyta się je tak samo jak strzałkę.
  const napisUchwytu = (koniec: 'gora' | 'dol') => (wolno[koniec] ? { 'data-uchwyt': koniec, 'data-chwyt': '' } : {});
  return (
    <svg className={css.nakladka}>
      <line className={css.drogaSily} data-chwyt={wolno.gora || wolno.dol || undefined} x1={g[0]} y1={g[1]} x2={d[0]} y2={d[1]} />
      <g className={css.sila} data-chwyt={wolno.gora || undefined} {...uchwyt('gora', `Siła na głowicy ${zJednostka(N, 'sila')}, mimośród ${zapis(eg, 0)} mm.`)}>
        <rect className={css.trafienie} x={g[0] - 24} y={ogon - 24} width={48} height={SILA.dlugosc + 34} />
        <line x1={g[0]} x2={g[0]} y1={ogon} y2={ostrze - 9} /><path d={grot(g[0], ostrze, 0, 1, 14)} />
      </g>
      <g className={css.sila} aria-hidden {...napisUchwytu('gora')}>
        <text x={x} y={ogon - 8} textAnchor="middle">{zJednostka(N, 'sila')}</text>
        {eg >= 0.5 ? <text className={css.mimosrod} x={g[0] + (poPrawej ? 12 : -12)} y={ostrze - 16} textAnchor={poPrawej ? 'start' : 'end'}>{napis(eg)}</text> : null}
      </g>
      {ed >= 0.5 || wolno.dol ? (
        <>
          <g className={css.sila} data-chwyt={wolno.dol || undefined} {...uchwyt('dol', `Siła w podstawie, mimośród ${zapis(ed, 0)} mm.`)}>
            <circle className={css.trafienie} cx={d[0]} cy={d[1]} r={22} /><circle className={css.kropka} cx={d[0]} cy={d[1]} r={wolno.dol ? 7 : 4} />
          </g>
          {ed >= 0.5 ? <g className={css.sila} aria-hidden {...napisUchwytu('dol')}><text className={css.mimosrod} x={d[0] + (d[0] >= srodek.dol[0] ? 1 : -1) * PODPIS_W_PODSTAWIE.obok} y={d[1] + PODPIS_W_PODSTAWIE.nizej} textAnchor={d[0] >= srodek.dol[0] ? 'start' : 'end'}>{napis(ed)}</text></g> : null}
        </>
      ) : null}
    </svg>
  );
}
