/** Rysunek ściany albo płyty: bryła, a na niej droga siły, podpisy i to, co ktoś właśnie rysuje. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Maximize } from 'lucide-react';
import { polePlyty, poleTarczy, wPunkciePlyty, wPunkcieTarczy, type Powierzchnia, type Punkt } from '@strzemie/powierzchnie';
import { Legenda } from '../scena/Legenda.tsx';
import { RAMPA, type Skala } from '../scena/mapy.ts';
import { KOLYSANIE_MS, useKolysanie, wychylenie } from '../stan/kolysanie.ts';
import { usePowierzchnia } from '../stan/powierzchnia.ts';
import { pokazPanel } from '../stan/widok.ts';
import { Przycisk } from '../ui/index.tsx';
import { podlaczObraz, rysujNaObrazie, useKamera } from '../kamera/ekran.ts';
import { ZnacznikOsi } from '../kamera/ZnacznikOsi.tsx';
import { zUkosa } from '../kamera/rzut.ts';
import { BETON, brylaKsztaltu, brylaPodpor, brylaSiatki, mieszaj, rampa, utworzRysunek, type Rysunek3D } from './bryla.ts';
import { GESTY, podlaczEkran } from './gesty.ts';
import { jestPoliczone, type Policzone } from './licz.ts';
import { wymiar } from './model.ts';
import { Nakladka } from './Nakladka.tsx';
import { jestWygieta, najwiekszeUgiecie, powiekszenie, ugiecieNaObrazie } from './obraz.ts';
import { naEkran, zEkranu } from './przestrzen.ts';
import { rozmiesc } from './rozmieszczenie.ts';
import { ekran, ustaw, useEkran } from './stan.ts';
import { plaszczyznaKsztaltu, Tlo } from './Tlo.tsx';
import { odswiezObraz, patrz, pokazCalosc, ustawMiejsce } from './widok.ts';
import { podlaczPole, zatwierdzWpis } from './wpisy.ts';
import { kratownicaNaEkranie, policzonaKratownica, useWynik, znajdz } from './wynik.ts';
import cssRysunku from '../uklad/rysunek.module.css';
import cssSceny from '../scena/scena.module.css';
import { zapisKrotko } from '@strzemie/silnik/zapis';

export interface Zaslonieta { zaslonieteLewo: number; zaslonietePrawo: number; zaslonietyDol: number; krawedzWReku: boolean }

/** Na telefonie legenda zajmuje całą szerokość, więc rysunek kończy się nad nią, px. */
const LEGENDA = 44;

export function Plotno({ telefon, ...zaslonieta }: Zaslonieta & { telefon: boolean }) {
  const p = usePowierzchnia((s) => s.powierzchnia)!;
  const { wynik, dobry, podpowiedz } = useWynik();
  const k = useKamera();
  const ref = useRef<HTMLDivElement>(null);
  const [{ szer, wys }, ustawRozmiar] = useState({ szer: 0, wys: 0 });
  const { narzedzie, zaznaczone, wskazane, ciagnie, pokaz, mapa, skala, pioro, widok } = useEkran();
  const { zaslonieteLewo, zaslonietePrawo, zaslonietyDol, krawedzWReku } = zaslonieta;
  // Wynik ściany nie może stanąć na płycie, którą ktoś przed chwilą otworzył.
  const w = dobry?.praca === p.praca && p.obrys.length > 0 ? dobry : null;
  const stoi = wynik === null || jestPoliczone(wynik);
  const zLegenda = p.praca === 'plyta' ? pokaz !== 'prety' : mapa !== null && pokaz === 'nitki';

  useLayoutEffect(() => {
    const el = ref.current!;
    const zmierz = () => ustawRozmiar((r) => (r.szer === el.clientWidth && r.wys === el.clientHeight ? r : { szer: el.clientWidth, wys: el.clientHeight }));
    zmierz();
    const obserwator = new ResizeObserver(zmierz);
    obserwator.observe(el);
    const odlacz = podlaczObraz(el, { poObrocie: () => ustaw({ widok: null }), jednymPalcem: () => (ekran().narzedzie ? 'przesuniecie' : 'obrot') });
    podlaczEkran({ element: el, telefon, poGescie: () => odswiezObraz(false) });
    return () => {
      obserwator.disconnect();
      odlacz();
      podlaczEkran(null);
    };
  }, [telefon]);

  const dolRysunku = zaslonietyDol + (zLegenda ? LEGENDA : 0);
  // Pierwszy kadr stoi od razu, a następne podjeżdżają razem z paskiem.
  const gotowy = useRef(false);
  useLayoutEffect(() => {
    if (szer === 0 || wys === 0) return;
    ustawMiejsce({ szer, wys, lewo: zaslonieteLewo, prawo: zaslonietePrawo, dol: dolRysunku }, telefon, { pierwszyRaz: !gotowy.current, krawedzWReku });
    gotowy.current = true;
  }, [szer, wys, zaslonieteLewo, zaslonietePrawo, zaslonietyDol, krawedzWReku, telefon, dolRysunku]);

  useLayoutEffect(() => rysujNaObrazie(narzedzie === 'obrys' ? 1 : null), [narzedzie === 'obrys']);
  useLayoutEffect(() => odswiezObraz(ciagnie !== null || pioro.length > 0), [p, ciagnie, pioro.length > 0]);

  // Skala ugięcia stoi, dopóki coś jest w ręku, więc większe obciążenie zawsze wygląda na większe ugięcie.
  useLayoutEffect(() => { if (ciagnie === null && w?.praca === 'plyta') ustaw({ skala: powiekszenie(p, w) }); }, [p, w, ciagnie]);

  const E = useMemo(() => naEkran(p, k), [p.praca, p.grubosc, k]);
  const wysokosc = useMemo(() => ugiecieNaObrazie(), [w, skala, pokaz]);
  // Na kratownicy odległości okna mieszałyby się z siłami w prętach. Stoją w pasku, a na rysunek wracają, gdy ktoś je zmienia.
  const pokazany = zaznaczone?.co === 'otwor' && (pokaz !== 'kratownica' || ciagnie === 'otwor') ? zaznaczone.id : null;
  const r = useMemo(() => rozmiesc(p, k, telefon, pokazany, wysokosc), [p, k, telefon, pokazany, wysokosc]);
  const kratownica = useMemo(() => {
    if (pokaz !== 'kratownica' || w?.praca !== 'tarcza') return null;
    const q = kratownicaNaEkranie(p);
    const policzona = q && policzonaKratownica(p, q, w);
    return q && policzona ? { k: q, wynik: policzona } : null;
  }, [p, w, pokaz, podpowiedz]);
  const calosc = ciagnie !== null || szer === 0 || !k.czesc;
  const kursor = narzedzie ? undefined : wskazane ? (wskazane.co === 'pret' ? 'wybor' : 'chwyt') : undefined;
  return (
    // `data-kamera` czytają testy, żeby wiedzieć, gdzie na ekranie jest który punkt.
    <div
      ref={ref} className={cssRysunku.rysunek} tabIndex={0} role="group" aria-label={opis(p)} data-rysunek="" data-kamera={JSON.stringify(k)} data-narzedzie={narzedzie === 'obrys' ? 'pret' : (narzedzie ?? undefined)} data-ciagnie={ciagnie ?? undefined} data-kursor={kursor}
      {...GESTY}
      onDoubleClick={() => { if (ekran().narzedzie === null && ekran().wskazane === null) pokazCalosc(); }}
    >
      <Tlo p={p} k={k} okno={{ szer, wys, lewo: zaslonieteLewo, prawo: zaslonietePrawo, dol: dolRysunku }} telefon={telefon} />
      {szer > 0 ? <Bryly p={p} w={w} szer={szer} wys={wys} /> : null}
      {szer > 0 ? <Nakladka p={p} k={k} E={E} wysokosc={wysokosc} r={r} w={w} kratownica={kratownica} stoi={stoi} telefon={telefon} szer={szer} wys={wys} /> : null}
      <PoleWpisu />
      <ZnacznikOsi k={k} widok={widok} patrz={patrz} rysowana={narzedzie === 'obrys' ? plaszczyznaKsztaltu(p.praca).os : null} telefon={telefon} lewo={zaslonieteLewo} dol={dolRysunku} />
      {calosc ? null : <div className={cssSceny.calosc} style={{ right: zaslonietePrawo }}><Przycisk znak={Maximize} onClick={() => pokazCalosc()}>{p.praca === 'tarcza' ? 'Cała ściana' : 'Cała płyta'}</Przycisk></div>}
      {w && stoi && zLegenda ? <div className={cssSceny.dol} style={{ left: zaslonieteLewo, right: zaslonietePrawo, bottom: zaslonietyDol }}><LegendaKolorow p={p} w={w} telefon={telefon} /></div> : null}
    </div>
  );
}

const opis = (p: Powierzchnia): string => `Rysunek ${p.praca === 'tarcza' ? 'ściany' : 'płyty'}, naroży: ${p.obrys.length}, otworów: ${p.otwory.length}, podpór: ${p.podpory.length}, obciążeń: ${p.obciazenia.length}`;

// ---------------------------------------------------------------- kolory

interface Barwione { wartosci: Float32Array; naj: number; skala: Pick<Skala, 'tytul' | 'wielkosc'>; jednostka?: string }
/** Jedna wielkość naraz. Kolor mówi ile, a stronę mówi podpis przy największej wartości. */
function barwione(w: Policzone, pokaz: string, kierunek: 'x' | 'y', mapa: 'sigma1' | 'sigma2' | null): Barwione | null {
  if (w.praca === 'tarcza') {
    if (mapa === null || pokaz !== 'nitki') return null;
    const v = poleTarczy({ siatka: w.siatka } as Parameters<typeof poleTarczy>[0], { naprezenia: w.naprezenia } as Parameters<typeof poleTarczy>[1], mapa).map((q) => Math.max(mapa === 'sigma2' ? -q : q, 0));
    // W narożach otworów naprężenie rośnie bez końca, więc skala kończy się tam, gdzie jest 98% ściany.
    const naj = v.toSorted()[Math.floor(0.98 * (v.length - 1))]!;
    return { wartosci: v, naj, skala: { tytul: mapa === 'sigma2' ? 'Ściskanie' : 'Rozciąganie', wielkosc: 'sigmaBetonu' } };
  }
  if (pokaz === 'prety') return null;
  const v = polePlyty({ siatka: w.siatka } as Parameters<typeof polePlyty>[0], { momenty: w.momenty, ruch: w.ruch } as Parameters<typeof polePlyty>[1], pokaz === 'ugiecie' ? 'ugiecie' : kierunek === 'x' ? 'Mx' : 'My').map(Math.abs);
  return { wartosci: v, naj: v.reduce((a, b) => Math.max(a, b), 0), skala: pokaz === 'ugiecie' ? { tytul: 'Ugięcie', wielkosc: 'ugiecie' } : { tytul: `Moment wzdłuż ${kierunek}`, wielkosc: 'moment' } };
}

function Bryly({ p, w, szer, wys }: { p: Powierzchnia; w: Policzone | null; szer: number; wys: number }) {
  const plotno = useRef<HTMLCanvasElement>(null);
  const rysunek = useRef<Rysunek3D | null>(null);
  const k = useKamera();
  const { pokaz, kierunek, mapa, skala } = useEkran();
  const wynik = useWynik((s) => s.wynik);
  const gra = useKolysanie((s) => s.gra);
  const ukosem = zUkosa(k);
  useLayoutEffect(() => {
    rysunek.current = utworzRysunek(plotno.current!);
    return () => {
      rysunek.current?.zwolnij();
      rysunek.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const b = rysunek.current;
    if (!b) return;
    b.rozmiar(szer, wys);
    const stoi = wynik === null || jestPoliczone(wynik);
    const kolory = w && stoi ? barwione(w, pokaz, kierunek, mapa) : null;
    if (p.obrys.length === 0) b.beton(null);
    else if (w?.praca === 'plyta' && stoi && (kolory || jestWygieta())) {
      const { ruch } = w;
      b.beton(brylaSiatki(w.siatka, p, (i) => (kolory && kolory.naj > 1e-9 ? rampa(kolory.wartosci[i]! / kolory.naj) : BETON()), jestWygieta() ? (i) => -skala * ruch[3 * i]! : null));
    } else if (w && kolory && kolory.naj > 1e-9) b.beton(brylaSiatki(w.siatka, p, (i) => { const v = Math.min(kolory.wartosci[i]! / kolory.naj, 1); return mieszaj('var(--tlo)', mapa === 'sigma1' ? 'var(--rozciaganie)' : 'var(--sciskanie)', 0.06 + 0.5 * v); }, null));
    else b.beton(brylaKsztaltu(p));
    b.podpory(p.praca === 'plyta' || ukosem ? brylaPodpor(p) : null);
    // Dopóki nikt nie dodał podpory, nie ma się co ruszać: pierwszy ruch pokazuje, czego brakuje, a nie że niczego jeszcze nie ma.
    const ruch = wynik && !jestPoliczone(wynik) && p.podpory.length > 0 ? wynik.ruch : null;
    if (!ruch) {
      b.wychyl(null, 0);
      b.rysuj(useKamera.getState());
      return;
    }
    // Ściana, której nic nie trzyma, odjeżdża albo przewraca się tak, jak pozwalają podpory.
    const dalej = Math.abs(ruch.obrot) > 1e-6 ? 0.06 / Math.abs(ruch.obrot) : (0.05 * wymiar(p)) / Math.max(Math.hypot(ruch.x, ruch.y), 1e-9);
    if (!gra) {
      b.wychyl(ruch, dalej);
      b.rysuj(useKamera.getState());
      return;
    }
    let klatka = 0;
    const krok = (t: number) => {
      b.wychyl(ruch, dalej * wychylenie(t % KOLYSANIE_MS));
      b.rysuj(useKamera.getState());
      klatka = requestAnimationFrame(krok);
    };
    krok(0);
    return () => cancelAnimationFrame(klatka);
    // Sama kamera nie zmienia brył, więc rysuje je efekt poniżej.
  }, [p, w, wynik, pokaz, kierunek, mapa, skala, gra, szer, wys, ukosem]);
  useLayoutEffect(() => { rysunek.current?.rysuj(k); }, [k]);
  return <canvas ref={plotno} className={cssRysunku.plotno} />;
}

/** Kolor na ścianie jest o połowę jaśniejszy niż sam token, bo leżą na nim nitki. */
const SCISKANIE = ['var(--tlo)', 'color-mix(in oklab, var(--sciskanie) 15%, var(--tlo))', 'color-mix(in oklab, var(--sciskanie) 50%, var(--tlo))'] as const;
const ROZCIAGANIE = ['var(--tlo)', 'color-mix(in oklab, var(--rozciaganie) 15%, var(--tlo))', 'color-mix(in oklab, var(--rozciaganie) 50%, var(--tlo))'] as const;

function LegendaKolorow({ p, w, telefon }: { p: Powierzchnia; w: Policzone; telefon: boolean }) {
  const { pokaz, kierunek, mapa, kursor, skala } = useEkran();
  const k = useKamera();
  const kolory = useMemo(() => barwione(w, pokaz, kierunek, mapa), [w, pokaz, kierunek, mapa]);
  if (!kolory || kolory.naj < 1e-9) return null;
  const m = kursor && zEkranu(p, k, [kursor[0], kursor[1]]);
  const znacznik = m ? wPunkcie(w, m, pokaz, kierunek, mapa) : null;
  const powiekszone = w.praca === 'plyta' && pokaz === 'ugiecie' && skala > 1 && Math.max(najwiekszeUgiecie(w).dol, najwiekszeUgiecie(w).gora) > 1e-6;
  const nazwa = telefon ? kolory.skala.tytul : powiekszone ? `${kolory.skala.tytul}, na obrazie ×${zapisKrotko(skala, 3)}` : kolory.skala.tytul;
  const barwy = w.praca === 'plyta' ? RAMPA : mapa === 'sigma1' ? ROZCIAGANIE : SCISKANIE;
  return <Legenda nazwa={nazwa} skala={{ ...kolory.skala, kolory: barwy, slowoDol: null, slowoGora: null, dol: 0, gora: kolory.naj, ponad: '' }} znacznik={znacznik} przekracza={false} onKlik={() => pokazPanel('widok')} />;
}
function wPunkcie(w: Policzone, m: Punkt, pokaz: string, kierunek: 'x' | 'y', mapa: 'sigma1' | 'sigma2' | null): number | null {
  if (w.praca === 'tarcza') { const v = wPunkcieTarczy(w, w, m); return v && mapa ? Math.max(mapa === 'sigma1' ? v.s1 : -v.s2, 0) : null; }
  const v = wPunkciePlyty({ siatka: w.siatka, znajdz: znajdz(w) }, w, m);
  return v && Math.abs(pokaz === 'ugiecie' ? v.ugiecie : kierunek === 'x' ? v.Mx : v.My);
}

function PoleWpisu() {
  const wpis = useEkran((s) => s.wpis);
  const pole = useRef<HTMLInputElement>(null);
  useEffect(() => {
    podlaczPole(pole.current);
    if (!wpis) return;
    pole.current!.value = wpis.tekst;
    pole.current!.focus({ preventScroll: true });
    if (wpis.bezZmian) pole.current!.select();
  }, [wpis]);
  const naRysunek = useCallback(() => document.querySelector<HTMLElement>('[data-rysunek]')?.focus({ preventScroll: true }), []);
  if (!wpis) return null;
  return (
    <div className={cssRysunku.wpis} data-wpis="" style={{ left: wpis.x, top: wpis.y }}>
      <input
        ref={pole} aria-label={`${wpis.nazwa}, ${wpis.jednostka}`} inputMode={wpis.nazwa === 'Wymiary' ? 'text' : 'decimal'} autoComplete="off"
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') zatwierdzWpis();
          else if (e.key === 'Escape') ustaw({ wpis: null });
          else return;
          e.preventDefault();
          naRysunek();
        }}
        onBlur={() => { if (ekran().wpis === wpis) zatwierdzWpis(); }}
      />
      <span>{wpis.jednostka}</span>
    </div>
  );
}
