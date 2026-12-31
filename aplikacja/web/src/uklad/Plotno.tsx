/** Rysunek konstrukcji: pręty jako bryły, a na nich kreski, podpisy i to, co ktoś właśnie rysuje. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Maximize } from 'lucide-react';
import { osOdksztalcona, type Pret, type Uklad } from '@strzemie/uklady';
import { Legenda } from '../scena/Legenda.tsx';
import { NAPREZENIA, RAMPA, type Skala } from '../scena/mapy.ts';
import { KOLYSANIE_MS, useKolysanie, wychylenie } from '../stan/kolysanie.ts';
import { useUklad } from '../stan/uklad.ts';
import { pokazPanel } from '../stan/widok.ts';
import { Przycisk } from '../ui/index.tsx';
import { CZESCI, mieszanka, utworzBryle, type Bryla, type WygladPreta } from './bryla.ts';
import { GESTY, podlaczEkran } from './gesty.ts';
import { podlaczObraz, useKamera } from '../kamera/ekran.ts';
import { ZnacznikOsi } from '../kamera/ZnacznikOsi.tsx';
import { zUkosa } from '../kamera/rzut.ts';
import { DymekKombinacji } from './DymekKombinacji.tsx';
import { Nakladka, rzedna } from './Nakladka.tsx';
import type { Obwiednie } from './obwiednia.ts';
import { naroznikiOsi } from './osie.ts';
import { OsieNaRysunku } from './Osie.tsx';
import { poleZnacznika } from '../kamera/miejsce-znacznika.ts';
import { kartkaRysownika, naKartce } from '../kamera/rownolegla.ts';
import { wymiar } from '@strzemie/edycja/podpory';
import { pretPod, promien, wezelPod } from './przyciaganie.ts';
import { NA_LEGENDE_PX, rozmiesc } from './rozmieszczenie.ts';
import { rysowanie, useRysowanie, ustaw, type Wpis } from './stan.ts';
import { Tlo, useRysowana } from './Tlo.tsx';
import { odswiezObraz, patrz, podjedzGdyTrzeba, pokazCalosc, ustawMiejsce, wezPioro } from './widok.ts';
import { oddajFokusRysunkowi, sledzFokus } from './fokus.ts';
import { literami, slowami, zLiterami } from './wspolrzedne.ts';
import { Wskazowka } from './Wskazowka.tsx';
import { Wspolrzedne } from './Wspolrzedne.tsx';
import { czytajLiczby, dalej, plaszczyznaWpisu, podlaczPole, poKazdymWpisie, zamknijWpis, zatwierdzWpis } from './wpisy.ts';
import { useKombinacja, useWidziany } from './useWidziany.ts';
import { naDlugosci } from './wykres.ts';
import { jestObliczona, naRysunku, powiekszenie, WYCHYLENIE, type Obliczona, type Wielkosc, type WynikRamy } from './wynik.ts';
import { otworzPretRamy } from './otworz.ts';
import { useSzerokoscRysunku, useUklad as useUkladOkna } from '../powloka/uklad.ts';
import { useRozmiar } from '../ui/rozmiar.ts';
import css from './rysunek.module.css';
import cssSceny from '../scena/scena.module.css';

export interface Zaslonieta {
  zaslonieteLewo: number;
  zaslonietePrawo: number;
  zaslonietyDol: number;
  krawedzWReku: boolean;
}

const LEGENDA_OBOK_ZNACZNIKA_PX = 640;

export function Plotno({ telefon, ...zaslonieta }: Zaslonieta & { telefon: boolean }) {
  const dokument = useUklad((s) => s.uklad)!;
  const { co, wynik } = useWidziany(dokument);
  const u = naRysunku(dokument, co);
  const miejsce = useKombinacja(dokument, wynik);
  const k = useKamera();
  const [podlacz, { szer, wys }, ref] = useRozmiar();
  const narzedzie = useRysowanie((s) => s.narzedzie);
  const ciagnie = useRysowanie((s) => s.ciagnie !== null);
  const wReku = useRysowanie((s) => s.ciagnie !== null || s.od !== null);
  const { zaslonieteLewo, zaslonietePrawo, zaslonietyDol, krawedzWReku } = zaslonieta;

  useEffect(sledzFokus, []);
  useLayoutEffect(() => {
    const el = ref.current!;
    const odlacz = podlaczObraz(el, { poObrocie: () => ustaw({ widok: null }), jednymPalcem: () => (rysowanie().narzedzie ? 'przesuniecie' : 'obrot') });
    podlaczEkran({ element: el, poGescie: podjedzGdyTrzeba, telefon });
    poKazdymWpisie(podjedzGdyTrzeba);
    return () => {
      odlacz();
      podlaczEkran(null);
    };
  }, [telefon]);

  const naTelefonie = useUkladOkna() === 'telefon';
  const legendaPodZnacznikiem = useSzerokoscRysunku() < LEGENDA_OBOK_ZNACZNIKA_PX;
  const dolRysunku = zaslonietyDol + (naTelefonie || legendaPodZnacznikiem ? NA_LEGENDE_PX : 0);
  const widok = useRysowanie((s) => s.widok);
  const rysowana = useRysowana(u, k);
  // Pierwszy kadr stoi od razu, a następne podjeżdżają razem z paskiem.
  const gotowy = useRef(false);
  useLayoutEffect(() => {
    if (szer === 0 || wys === 0) return;
    ustawMiejsce({ szer, wys, lewo: zaslonieteLewo, prawo: zaslonietePrawo, dol: dolRysunku }, { waski: telefon, znacznikObokLegendy: naTelefonie }, { pierwszyRaz: !gotowy.current, krawedzWReku });
    gotowy.current = true;
  }, [szer, wys, zaslonieteLewo, zaslonietePrawo, zaslonietyDol, krawedzWReku, telefon, naTelefonie, dolRysunku]);

  const osie = useRysowanie((s) => s.osie);
  const miesciSie = useMemo(() => naKartce(kartkaRysownika(naroznikiOsi(osie)), u.wezly), [osie, u.wezly]);

  useLayoutEffect(() => wezPioro(narzedzie === 'pret', miesciSie), [narzedzie === 'pret', miesciSie]);
  useLayoutEffect(() => { if (wReku) odswiezObraz(); else podjedzGdyTrzeba(); }, [u, wReku]);

  // Skala ugięcia stoi, dopóki coś jest w ręku.
  useLayoutEffect(() => { if (!wReku) ustaw({ skala: powiekszenie(u, wynik) }); }, [u, wynik, wReku]);

  const r = useMemo(() => rozmiesc(u, k, telefon), [u, k, telefon]);

  const zajete = useMemo(
    () => [...r.podpisy.map((p) => p.pole), poleZnacznika({ szer, wys, lewo: zaslonieteLewo, prawo: zaslonietePrawo, dol: dolRysunku }, { telefon: naTelefonie, nadDolemRysunku: naTelefonie ? -NA_LEGENDE_PX : 0 })],
    [r, szer, wys, zaslonieteLewo, zaslonietePrawo, dolRysunku, naTelefonie],
  );

  const calosc = wReku || szer === 0 || !k.czesc;
  // `data-kamera` czytają testy, żeby wiedzieć, gdzie na ekranie jest który punkt konstrukcji.
  return (
    <div
      ref={podlacz} className={css.rysunek} tabIndex={0} role="group" aria-label={opis(dokument)} data-rysunek="" data-kamera={JSON.stringify(k)} data-narzedzie={narzedzie ?? undefined} data-ciagnie={ciagnie || undefined} data-kursor={useKursor(u, telefon)}
      {...GESTY}
      onDoubleClick={(e) => {
        if (rysowanie().narzedzie === 'pret') return ustaw({ od: null, cel: null });
        const el = ref.current!.getBoundingClientRect();
        const gdzie = [e.clientX - el.left, e.clientY - el.top] as const;
        const p = wezelPod(u, k, gdzie, promien(telefon)) === null ? pretPod(u, k, gdzie, promien(telefon)) : null;
        if (p) otworzPretRamy(p.id);
        else if (wezelPod(u, k, gdzie, promien(telefon)) === null) pokazCalosc();
      }}
    >
      <Tlo u={u} k={k} okno={{ szer, wys, lewo: zaslonieteLewo, prawo: zaslonietePrawo, dol: dolRysunku }} telefon={telefon} rysowana={rysowana} zajete={zajete} />
      <OsieNaRysunku u={u} k={k} telefon={telefon} lewo={zaslonieteLewo} prawo={szer - zaslonietePrawo} />
      {szer > 0 ? <Bryly u={u} wynik={wynik} szer={szer} wys={wys} /> : null}
      <Nakladka u={u} k={k} r={r} wynik={wynik} zObciazeniem={typeof co === 'object'} miejsce={miejsce} telefon={telefon} szer={szer} wys={wys} />
      <Wskazowka k={k} />
      <PoleWpisu />
      <ZnacznikOsi k={k} widok={widok} patrz={patrz} rysowana={rysowana?.os ?? null} telefon={naTelefonie} lewo={zaslonieteLewo} dol={naTelefonie ? zaslonietyDol : dolRysunku} />
      {miejsce && jestObliczona(wynik) && useRysowanie.getState().wykres ? <DymekKombinacji u={dokument} k={k} w={wynik} m={miejsce} wysokosc={rzedna(dokument, telefon)} uGory={telefon} lewo={zaslonieteLewo} prawo={szer - zaslonietePrawo} /> : null}
      <Wspolrzedne lewo={zaslonieteLewo} dol={naTelefonie ? zaslonietyDol : dolRysunku} telefon={naTelefonie} />
      {calosc ? null : <div className={cssSceny.calosc} style={{ right: zaslonietePrawo }}><Przycisk znak={Maximize} onClick={() => pokazCalosc()}>Cała konstrukcja</Przycisk></div>}
      {jestObliczona(wynik) ? <div className={cssSceny.dol} style={{ left: zaslonieteLewo, right: zaslonietePrawo, bottom: zaslonietyDol }}><LegendaKolorow wynik={wynik} telefon={telefon} /></div> : null}
    </div>
  );
}

const opis = (u: Uklad): string => `Rysunek konstrukcji, prętów: ${u.prety.length}, podpór: ${u.wezly.filter((w) => w.podpora).length}, obciążeń: ${u.obciazenia.length}`;

/** Co zrobi naciśnięcie w tym miejscu. */
function useKursor(u: Uklad, telefon: boolean): 'chwyt' | 'wybor' | undefined {
  const kursor = useRysowanie((s) => (s.narzedzie || s.ciagnie ? null : s.kursor));
  const k = useKamera();
  if (!kursor) return undefined;
  return wezelPod(u, k, kursor, promien(telefon)) !== null ? 'chwyt' : pretPod(u, k, kursor, promien(telefon)) ? 'wybor' : undefined;
}

// ---------------------------------------------------------------- bryły

const BEZ_KOLORU = mieszanka('var(--dane-1)', 'var(--tlo)', 0.25);
const SPOKOJNY = mieszanka('var(--tekst)', 'var(--tlo)', 0.85);

/** Kolor pręta: moment jedną rampą, a siła podłużna dwoma kolorami, bo ściskanie i rozciąganie to co innego. */
function kolorPreta(w: Obliczona, nr: number, co: Wielkosc | null): WygladPreta['kolor'] {
  if (co === null || Math.abs(w.naj[co].wartosc) < 1e-6) return () => BEZ_KOLORU;
  if (w.obwiednia) return kolorObwiedni(w.obwiednia, nr, co, Math.abs(w.naj[co].wartosc));
  const wartosci = [naDlugosci(w.policzony, w.teraz, nr, co, CZESCI), ...(co === 'N' ? [] : [naDlugosci(w.policzony, w.teraz, nr, co === 'M' ? 'Mbok' : 'Vbok', CZESCI)])];
  const naj = Math.abs(w.naj[co].wartosc);
  return (t) => {
    const i = Math.round(t * CZESCI);
    const v = co === 'N' ? wartosci[0]![i]! / naj : Math.max(...wartosci.map((q) => Math.abs(q[i]!))) / naj;
    return co === 'N' ? zeZnakiem(v) : naRampie(v);
  };
}
const SPOKOJNY_TON = 'var(--tlo)';
const naRampie = (v: number): string => (v < 0.5 ? mieszanka('var(--dane-1)', 'var(--dane-2)', 2 * v) : mieszanka('var(--dane-2)', 'var(--dane-3)', 2 * v - 1));
const zeZnakiem = (v: number): string => (Math.abs(v) < 1e-3 ? SPOKOJNY : mieszanka(SPOKOJNY_TON, v < 0 ? 'var(--sciskanie)' : 'var(--rozciaganie)', 0.3 + 0.7 * Math.abs(v)));

/** Kolor mówi o większej z dwóch wartości, bo na nią wymiaruje się przekrój. */
function kolorObwiedni(o: Obwiednie, nr: number, co: Wielkosc, naj: number): WygladPreta['kolor'] {
  const { x, sily } = o.prety[nr]!;
  const { min, max } = sily[co]!;
  const L = x[x.length - 1]!;
  return (t) => {
    let i = 0;
    while (i < x.length - 1 && x[i]! < t * L) i++;
    const v = Math.abs(min[i]!) > Math.abs(max[i]!) ? min[i]! : max[i]!;
    return co === 'N' ? zeZnakiem(v / naj) : naRampie(Math.abs(v) / naj);
  };
}

function Bryly({ u, wynik, szer, wys }: { u: Uklad; wynik: WynikRamy; szer: number; wys: number }) {
  const plotno = useRef<HTMLCanvasElement>(null);
  const bryla = useRef<Bryla | null>(null);
  const k = useKamera();
  const kolory = useRysowanie((s) => s.kolory);
  const skala = useRysowanie((s) => s.skala);
  const otwierany = useRysowanie((s) => s.otwierany);
  // W trakcie rysowania pręta konstrukcja jest prosta, bo nie wiadomo jeszcze, czym będzie. Ciągnięty węzeł wygina ją na żywo.
  const prosta = useRysowanie((s) => s.od !== null || s.ciagnie === 'pret');
  const gra = useKolysanie((s) => s.gra);

  useLayoutEffect(() => {
    bryla.current = utworzBryle(plotno.current!);
    return () => {
      bryla.current?.zwolnij();
      bryla.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const b = bryla.current;
    if (!b) return;
    b.rozmiar(szer, wys);
    const zCokolami = zUkosa(k);
    if (jestObliczona(wynik) && !prosta) {
      b.zbuduj(u, (_, nr) => ({ przesuniecie: wynik.obwiednia ? null : osOdksztalcona(wynik.policzony, wynik.teraz, nr, CZESCI).map((v) => (v * skala) / 1000), kolor: kolorPreta(wynik, nr, kolory) }), otwierany, zCokolami);
    } else if (wynik.stan === 'nieStoi' && !prosta) {
      const wychyl = (ile: number) => b.zbuduj(u, wychylony(u, wynik, ile * WYCHYLENIE * wymiar(u)), null, zCokolami);
      if (!gra) wychyl(1);
      else {
        let klatka = 0;
        const krok = (t: number) => {
          wychyl(wychylenie(t % KOLYSANIE_MS));
          b.rysuj(useKamera.getState());
          klatka = requestAnimationFrame(krok);
        };
        klatka = requestAnimationFrame(krok);
        wychyl(0);
        b.rysuj(useKamera.getState());
        return () => cancelAnimationFrame(klatka);
      }
    } else b.zbuduj(u, () => ({ przesuniecie: null, kolor: () => BEZ_KOLORU }), otwierany, zCokolami);
    b.rysuj(useKamera.getState());
    return undefined;
    // Sama kamera nie zmienia brył, więc rysuje je efekt poniżej.
  }, [u, wynik, kolory, skala, otwierany, prosta, gra, szer, wys, zUkosa(k)]);

  useLayoutEffect(() => { bryla.current?.rysuj(k); }, [k]);
  return <canvas ref={plotno} className={css.plotno} />;
}

/** Ruch, którego nic nie blokuje: końce prętów jadą tam, dokąd pojechałyby naprawdę, a pręty zostają proste. */
function wychylony(u: Uklad, { mechanizm }: Extract<WynikRamy, { stan: 'nieStoi' }>, ile: number): (p: Pret) => WygladPreta {
  const ruchy = new Map(mechanizm.ruch.prety.map((r) => [r.id, r]));
  return (p) => {
    const r = ruchy.get(p.id)!;
    return {
      przesuniecie: Float32Array.from({ length: 3 * (CZESCI + 1) }, (_, i) => { const [t, os] = [Math.floor(i / 3) / CZESCI, i % 3 as 0 | 1 | 2]; return ile * (r.od[os] + (r.do[os] - r.od[os]) * t); }),
      kolor: () => BEZ_KOLORU,
    };
  };
}

// ---------------------------------------------------------------- legenda i pole z liczbą

const SKALA: Record<Wielkosc, Pick<Skala, 'tytul' | 'wielkosc' | 'kolory' | 'slowoDol' | 'slowoGora'>> = {
  M: { tytul: 'Moment', wielkosc: 'moment', kolory: RAMPA, slowoDol: null, slowoGora: null },
  V: { tytul: 'Siła poprzeczna', wielkosc: 'sila', kolory: RAMPA, slowoDol: null, slowoGora: null },
  N: { tytul: 'Siła podłużna', wielkosc: 'sila', kolory: NAPREZENIA, slowoDol: 'ściskanie', slowoGora: 'rozciąganie' },
};
function LegendaKolorow({ wynik, telefon }: { wynik: Obliczona; telefon: boolean }) {
  const kolory = useRysowanie((s) => s.kolory);
  if (kolory === null) return null;
  const naj = Math.abs(wynik.naj[kolory].wartosc);
  if (naj < 1e-6) return null;
  const { tytul, ...reszta } = SKALA[kolory];
  // Ściskanie i rozciąganie same mówią, o jaką siłę chodzi, a na telefonie nazwa już się nie mieści.
  return <Legenda nazwa={telefon && kolory === 'N' ? '' : tytul} skala={{ tytul, ...reszta, dol: kolory === 'N' ? -naj : 0, gora: naj, ponad: '' }} znacznik={null} przekracza={false} onKlik={() => pokazPanel('widok')} />;
}

function podgladWpisu(rodzaj: Wpis['rodzaj'], tekst: string): string {
  const liczby = czytajLiczby(tekst);

  if (liczby.length < 2) return '';

  if (rodzaj === 'miejsce') return zLiterami(liczby, plaszczyznaWpisu());

  return rodzaj === 'dlugosc' ? slowami(liczby, plaszczyznaWpisu()) : '';
}

function PoleWpisu() {
  const wpis = useRysowanie((s) => s.wpis);
  const pole = useRef<HTMLInputElement>(null);
  const [podglad, ustawPodglad] = useState('');
  useEffect(() => {
    podlaczPole(pole.current);
    if (!wpis) return;
    ustawPodglad('');
    pole.current!.value = wpis.tekst;
    pole.current!.focus({ preventScroll: true });
    // Pole otwarte cyfrą już ma pierwszą cyfrę, a otwarte kliknięciem ma całą starą liczbę do zastąpienia.
    if (wpis.bezZmian) pole.current!.select();
  }, [wpis]);
  if (!wpis) return null;
  return (
    <div className={css.wpis} data-wpis="" style={{ left: wpis.x, top: wpis.y }}>
      <input
        ref={pole} aria-label={`${wpis.nazwa}, ${wpis.jednostka}`} inputMode={wpis.rodzaj === 'dlugosc' || wpis.rodzaj === 'miejsce' ? 'text' : 'decimal'} placeholder={wpis.rodzaj === 'miejsce' ? literami(zUkosa(useKamera.getState()) ? 3 : 2, plaszczyznaWpisu()) : undefined} autoComplete="off"
        onInput={(e) => ustawPodglad(podgladWpisu(wpis.rodzaj, e.currentTarget.value))}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') zatwierdzWpis();
          else if (e.key === 'Escape') zamknijWpis();
          else if (e.key === 'Tab') { e.preventDefault(); dalej(e.shiftKey); return; }
          else return;
          oddajFokusRysunkowi();
        }}
        onBlur={() => { if (rysowanie().wpis === wpis) zatwierdzWpis(); }}
      />
      <span>{podglad || wpis.jednostka}</span>
    </div>
  );
}
