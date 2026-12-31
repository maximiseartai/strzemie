/** Dane stopy w pięciu wierszach, tak jak dane belki: kształt, grunt, siły, zbrojenie i materiały. */
import { useState, type ReactNode } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { GATUNKI_STALI, KLASY_BETONU, type Grunt, type KierunekStopy, type SilyStopy, type ZestawSilStopy, zGranic } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { ZNAK_GRUPY } from '../dane/ikony.tsx';
import { Liczba } from '../dane/pola.tsx';
import { WyborZRysunku } from '../dane/WyborZRysunku.tsx';
import { odmiana } from '../dane/opisy.ts';
import { liczba, zapis, zJednostka } from '../format.ts';
import { useZeStropu, zakonczGestUkladu, zmienUklad } from '../stan/uklad.ts';
import { Dodaj, Przycisk, Przyciski, Segmenty } from '../ui/index.tsx';
import { ZnakGruntu } from '../ui/znaki.tsx';
import { PoleUkladu, PoleWyboruUkladu, Wiersz, ZaznacznikUkladu } from '../uklad/Pola.tsx';
import { KLAWISZ, otworzGrupe } from './klawisze.ts';
import {
  bezPochodzenia, dodajZestaw, ksztalt, policzona, silyZ, slupZ, stopaZ, ustawBok, ustawGlebokosc, ustawKsztalt, ustawPrzesuniecie, ustawSlup, ustawWysokosc, usunZestaw, wysokosc, zakresBoku, zakresPrzesuniecia, zakresWysokosci,
  zmienBryle, zmienElement, zmienZestaw, zRamy, type Bryla, type Ksztalt,
} from './model.ts';
import { wymiary } from './opis.ts';
import { naProfil } from '@strzemie/edycja/profil-gruntu';
import { SlabszaWarstwa } from './SlabszaWarstwa.tsx';
import { useStopa, type Grupa } from './stan.ts';
import { Miejscowosc, Posadzka } from './Teren.tsx';
import { UwagiGrupy } from './Uwagi.tsx';
import { Warstwy } from './Warstwy.tsx';
import css from './dane.module.css';
import cssDanych from '../dane/dane.module.css';
import { klucze } from '@strzemie/silnik/krotki';

export function DaneStopy({ u }: { u: Uklad }) {
  const otwarte = useStopa((s) => s.otwarte);
  const e = stopaZ(u);
  const r = policzona(u);
  const { zbrojenie: z } = e.stopa;
  const wiersz = (id: Exclude<Grupa, 'warunki'>) => ({ klawisz: KLAWISZ[id], otwarty: otwarte === id, onZmiana: (o: boolean) => otworzGrupe(o ? id : null) });
  const sily = silyZ(u);
  const V = Math.max(...sily.map(({ sily: s }) => (s.rodzaj === 'obliczeniowe' ? s.razem.V : (s.zRamy?.razem.V ?? s.stale.V + s.zmienne.V))));
  return (
    <div>
      <Wiersz znak={ZNAK_GRUPY.przekroj} nazwa="Kształt" streszczenie={wymiary(e.stopa)} {...wiersz('ksztalt')}><PolaKsztaltu u={u} /><UwagiGrupy u={u} pole="stopa" /></Wiersz>
      <Wiersz znak={ZnakGruntu} nazwa="Grunt" streszczenie={streszczenieGruntu(e.grunt)} {...wiersz('grunt')}><PolaGruntu u={u} /><UwagiGrupy u={u} pole="grunt" /></Wiersz>
      <Wiersz znak={ZNAK_GRUPY.obciazenia} nazwa="Siły ze słupa" streszczenie={`${sily.length > 1 ? `${sily.length} ${odmiana(sily.length, 'zestaw', 'zestawy', 'zestawów')}, ` : ''}V = ${zJednostka(V, 'sila')}`} {...wiersz('sily')}><PolaSil u={u} /></Wiersz>
      <Wiersz znak={ZNAK_GRUPY.zbrojenie} nazwa="Zbrojenie" streszczenie={e.stopa.rodzaj === 'lawa' ? (r.ok ? `⌀${z.B.srednica} co ${zJednostka(r.wynik.prety.B.rozstaw, 'wymiar')}` : `⌀${z.B.srednica}`) : `${z.L.liczba}⌀${z.L.srednica} i ${z.B.liczba}⌀${z.B.srednica}`} {...wiersz('zbrojenie')}><PolaZbrojenia u={u} /></Wiersz>
      <Wiersz znak={ZNAK_GRUPY.materialy} nazwa="Materiały" streszczenie={`${e.beton}, ${e.stal}`} {...wiersz('materialy')}>
        <PoleWyboruUkladu nazwa="Beton" wartosc={e.beton} opcje={KLASY_BETONU.map((k) => ({ wartosc: k, etykieta: k }))} onZmiana={(beton) => zmienUklad((q) => zmienElement(q, { beton }))} />
        <PoleWyboruUkladu nazwa="Stal" wartosc={e.stal} opcje={GATUNKI_STALI.map((k) => ({ wartosc: k, etykieta: k }))} onZmiana={(stal) => zmienUklad((q) => zmienElement(q, { stal }))} />
        <PoleUkladu nazwa="Największe kruszywo" jednostka="mm" krok={1} miejsca={0} {...zGranic('kruszywo')} wartosc={e.kruszywo} zmien={(q, kruszywo) => zmienElement(q, { kruszywo })} />
        <PoleUkladu nazwa="Ciężar żelbetu" jednostka="kN/m³" krok={0.5} miejsca={1} {...zGranic('ciezar')} wartosc={e.ciezar} zmien={(q, ciezar) => zmienElement(q, { ciezar })} />
      </Wiersz>
    </div>
  );
}

const Podtytul = ({ children }: { children: ReactNode }) => <div className={cssDanych.podtytul}><h3>{children}</h3></div>;

// ---------------------------------------------------------------- kształt

const RYSUNKI: Record<Ksztalt, string> = { plaska: 'M4 26h40v-9H28V4h-8v13H4z', schodkowa: 'M4 26h40v-6H35v-6H28V4h-8v10h-7v6H4z', lawa: 'M10 26h28v-8H29V4H19v14h-9z' };
const NAZWY: Record<Ksztalt, string> = { plaska: 'Płaska', schodkowa: 'Schodkowa', lawa: 'Ława' };
const OPCJE_KSZTALTU = klucze(NAZWY).map((k) => ({ wartosc: k, nazwa: k === 'lawa' ? 'Ława pod ścianą, pasek 1 m' : `Stopa ${NAZWY[k].toLowerCase()}`, podpis: NAZWY[k], rysunek: <svg className={css.ksztalt} viewBox="0 0 48 30" aria-hidden><path d={RYSUNKI[k]} /></svg> }));

function PolaKsztaltu({ u }: { u: Uklad }) {
  const { stopa } = stopaZ(u);
  const slup = slupZ(u);
  const rodzaj = ksztalt(stopa);
  const lawa = rodzaj === 'lawa';
  // Słup należy do stropu albo do ramy i tam się go zmienia, a ława stoi pod ścianą.
  const zeStropu = useZeStropu() !== null;
  const skadSlup = zeStropu ? 'Ze stropu' : zRamy(u) ? 'Z ramy' : null;
  return (
    <>
      <WyborZRysunku nazwa="Rodzaj stopy" wartosc={rodzaj} odRazu={3} opcje={skadSlup ? OPCJE_KSZTALTU.filter((k) => k.wartosc !== 'lawa') : OPCJE_KSZTALTU} onZmiana={(k) => zmienUklad((q) => ustawKsztalt(q, k))} />
      {stopa.stopnie.map((s, i) => (
        <div key={i} className={css.pola}>
          {stopa.stopnie.length > 1 ? <Podtytul>{i === 0 ? 'Dolny stopień' : stopa.stopnie.length > 2 ? `Stopień ${i + 1}` : 'Górny stopień'}</Podtytul> : null}
          {lawa ? null : <Metry nazwa="Długość L" wartosc={s.L} zakres={zakresBoku(u, 'L', i)} zmien={(q, v) => ustawBok(q, 'L', v, i)} />}
          <Metry nazwa={lawa ? 'Szerokość' : 'Szerokość B'} wartosc={s.B} zakres={zakresBoku(u, 'B', i)} zmien={(q, v) => ustawBok(q, 'B', v, i)} />
          <Metry nazwa="Wysokość" wartosc={s.h} zakres={zakresWysokosci(u, i)} zmien={(q, v) => ustawWysokosc(q, v, i)} />
        </div>
      ))}
      <Podtytul>{lawa ? 'Ściana' : 'Słup'}</Podtytul>
      {lawa || skadSlup ? null : <PoleWyboruUkladu nazwa="Przekrój" wartosc={slup.ksztalt} opcje={[{ wartosc: 'prostokat', etykieta: 'Prostokątny' }, { wartosc: 'kolo', etykieta: 'Okrągły' }]} onZmiana={(k) => zmienUklad((q) => ustawSlup(q, k === 'kolo' ? { ksztalt: 'kolo', srednica: slup.ksztalt === 'kolo' ? slup.srednica : Math.max(slup.L, slup.B) } : { ksztalt: 'prostokat', L: slup.ksztalt === 'kolo' ? slup.srednica : slup.L, B: slup.ksztalt === 'kolo' ? slup.srednica : slup.B }))} />}
      {skadSlup ? <p className={css.podane}><span>{skadSlup}</span><span>{slup.ksztalt === 'kolo' ? `⌀${zJednostka(slup.srednica, 'wymiar')}` : `${zapis(slup.L, 0)} × ${zJednostka(slup.B, 'wymiar')}`}</span></p> : slup.ksztalt === 'kolo' ? <Milimetry nazwa="Średnica" wartosc={slup.srednica} zmien={(q, srednica) => ustawSlup(q, { ksztalt: 'kolo', srednica })} /> : (
        <>
          {lawa ? null : <Milimetry nazwa="Wzdłuż L" wartosc={slup.L} zmien={(q, L) => ustawSlup(q, { ...slup, L })} />}
          <Milimetry nazwa={lawa ? 'Grubość' : 'Wzdłuż B'} wartosc={slup.B} zmien={(q, B) => ustawSlup(q, { ...slup, B })} />
        </>
      )}
      {(['L', 'B'] as const).filter((k) => !lawa || k === 'B').map((k) => { const naj = zakresPrzesuniecia(u, k); return <Metry key={k} nazwa={lawa ? 'Przesunięcie' : `Przesunięcie wzdłuż ${k}`} wartosc={stopa.przesuniecie[k]} zakres={[-naj, naj]} zmien={(q, v) => ustawPrzesuniecie(q, { ...stopaZ(q).stopa.przesuniecie, [k]: v })} />; })}
      <Podtytul>W gruncie</Podtytul>
      <Metry nazwa="Głębokość spodu" wartosc={stopa.glebokosc} zakres={[wysokosc(stopa), 10]} zmien={ustawGlebokosc} />
      <Miejscowosc u={u} />
      <PoleUkladu nazwa="Ciężar zasypki" jednostka="kN/m³" krok={0.5} miejsca={1} {...zGranic('zasypka')} wartosc={stopa.zasypka} zmien={(q, zasypka) => zmienBryle(q, { zasypka })} />
      <Posadzka u={u} zeStropu={zeStropu} />
      {zeStropu ? null : <Metry nazwa="Siły podano nad spodem" wartosc={stopa.poziomSil ?? wysokosc(stopa)} zakres={[wysokosc(stopa), 20]} zmien={(q, poziomSil) => zmienBryle(q, { poziomSil })} />}
    </>
  );
}

const Metry = ({ zakres: [min, max], ...reszta }: { nazwa: string; wartosc: number; zakres: readonly [number, number]; zmien: (u: Uklad, v: number) => Uklad }) => <PoleUkladu jednostka="m" krok={0.05} miejsca={3} min={min} max={max} {...reszta} />;
const Milimetry = (p: { nazwa: string; wartosc: number; zmien: (u: Uklad, v: number) => Uklad }) => <PoleUkladu jednostka="mm" krok={50} miejsca={0} {...zGranic('scianaNaLawie')} {...p} />;

// ---------------------------------------------------------------- grunt

function streszczenieGruntu(grunt: Grunt): string {
  if (grunt.rodzaj === 'opor') return zJednostka(grunt.q, 'nacisk');

  if (grunt.rodzaj === 'profil') return `${grunt.warstwy.length} ${odmiana(grunt.warstwy.length, 'warstwa', 'warstwy', 'warstw')}`;

  return `φ = ${zapis(grunt.fi, 0)}°, c = ${zJednostka(grunt.c, 'nacisk')}`;
}

const bezPolaGruntu = (klucz: string): void => zmienUklad((q) => {
  const grunt = { ...stopaZ(q).grunt };

  Reflect.deleteProperty(grunt, klucz);

  return zmienElement(q, { grunt });
});

const zmienGrunt = (zmiana: object): void => zmienUklad((q) => zmienElement(q, { grunt: { ...stopaZ(q).grunt, ...zmiana } }));

const poleGruntu = (klucz: string) => (q: Uklad, v: number): Uklad => zmienElement(q, { grunt: { ...stopaZ(q).grunt, [klucz]: v } });

interface PoleNieobowiazkowe {
  klucz: string;
  nazwa: string;
  podpis: string;
  wartosc: number | undefined;
  domyslna: number;
  jednostka: string;
  max: number;
  krok?: number;
}

function PolaGruntu({ u }: { u: Uklad }) {
  const { grunt: g, stopa: { glebokosc } } = stopaZ(u);
  // Kto przełączy się tam i z powrotem, nie traci wpisanych liczb.
  const [drugi, ustawDrugi] = useState<typeof g | null>(null);
  /** Liczba, której można nie znać. Bez niej program mówi, czego nie sprawdził. */
  const nieobowiazkowe = ({ klucz, nazwa, podpis, wartosc, domyslna, jednostka, max, krok = 1 }: PoleNieobowiazkowe) => (
    <>
      <ZaznacznikUkladu nazwa={nazwa} wartosc={wartosc !== undefined} onZmiana={(tak) => (tak ? zmienGrunt({ [klucz]: domyslna }) : bezPolaGruntu(klucz))} />
      {wartosc === undefined ? null : <PoleUkladu nazwa={podpis} jednostka={jednostka} krok={krok} miejsca={2} min={0} max={max} wartosc={wartosc} zmien={poleGruntu(klucz)} />}
    </>
  );
  return (
    <>
      <Segmenty
        nazwa="Co wiadomo o gruncie" wartosc={g.rodzaj} opcje={[{ wartosc: 'opor', etykieta: 'Znam opór' }, { wartosc: 'parametry', etykieta: 'Znam φ i c' }, { wartosc: 'profil', etykieta: 'Warstwy' }]}
        onZmiana={(rodzaj) => {
          if (rodzaj === g.rodzaj) return;
          ustawDrugi(g);
          const nowy: typeof g = drugi?.rodzaj === rodzaj ? drugi : rodzaj === 'profil' ? naProfil(g, glebokosc) : rodzaj === 'opor' ? { rodzaj, q: 300, wartosc: 'obliczeniowy', tarcie: 20 } : { rodzaj, ciezar: 19, fi: 30, c: 0 };
          zmienUklad((q) => zmienElement(q, { grunt: nowy }));
        }}
      />
      {g.rodzaj === 'opor' ? (
        <>
          <PoleUkladu nazwa="Opór gruntu" jednostka="kPa" krok={10} miejsca={1} {...zGranic('oporGruntu')} wartosc={g.q} zmien={poleGruntu('q')} />
          <PoleWyboruUkladu nazwa="Rodzaj oporu" wartosc={g.wartosc} opcje={[{ wartosc: 'obliczeniowy', etykieta: 'Obliczeniowy' }, { wartosc: 'dopuszczalny', etykieta: 'Dopuszczalny' }]} onZmiana={(wartosc) => zmienGrunt({ wartosc })} />
          {nieobowiazkowe({ klucz: 'tarcie', nazwa: 'Sprawdź przesuw', podpis: 'Kąt tarcia pod stopą', wartosc: g.tarcie, domyslna: 20, jednostka: '°', max: 50 })}
        </>
      ) : g.rodzaj === 'profil' ? (
        <>
          <Warstwy profil={g} />
          {nieobowiazkowe({ klucz: 'tarcie', nazwa: 'Własny kąt tarcia pod stopą', podpis: 'Kąt tarcia pod stopą', wartosc: g.tarcie, domyslna: 20, jednostka: '°', max: 50 })}
        </>
      ) : (
        <>
          <PoleUkladu nazwa="Ciężar gruntu" jednostka="kN/m³" krok={0.5} miejsca={1} {...zGranic('ciezarGruntu')} wartosc={g.ciezar} zmien={poleGruntu('ciezar')} />
          <PoleUkladu nazwa="Kąt tarcia φ′" jednostka="°" krok={1} miejsca={1} {...zGranic('katTarcia')} wartosc={g.fi} zmien={poleGruntu('fi')} />
          <PoleUkladu nazwa="Spójność c′" jednostka="kPa" krok={1} miejsca={1} {...zGranic('spojnosc')} wartosc={g.c} zmien={poleGruntu('c')} />
          {nieobowiazkowe({ klucz: 'cu', nazwa: 'Sprawdź bez odpływu', podpis: 'Wytrzymałość bez odpływu', wartosc: g.cu, domyslna: 60, jednostka: 'kPa', max: 1000 })}
          {nieobowiazkowe({ klucz: 'woda', nazwa: 'Woda gruntowa', podpis: 'Od terenu do wody', wartosc: g.woda, domyslna: 1, jednostka: 'm', max: 50, krok: 0.1 })}
          {nieobowiazkowe({ klucz: 'ciezarPod', nazwa: 'Inny grunt pod stopą', podpis: 'Ciężar pod stopą', wartosc: g.ciezarPod, domyslna: g.ciezar, jednostka: 'kN/m³', max: 30, krok: 0.5 })}
          <SlabszaWarstwa u={u} grunt={g} />
          {nieobowiazkowe({ klucz: 'tarcie', nazwa: 'Własny kąt tarcia pod stopą', podpis: 'Kąt tarcia pod stopą', wartosc: g.tarcie, domyslna: Math.round((2 / 3) * g.fi), jednostka: '°', max: 50 })}
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------- siły

const WIERSZE = (kierunki: readonly KierunekStopy[]) => [{ id: 'V', co: null, nazwa: 'V', jednostka: 'kN' } as const, ...kierunki.flatMap((k) => [{ id: `M${k}`, co: 'M' as const, nazwa: `M ${k}`, jednostka: 'kNm', kierunek: k }, { id: `H${k}`, co: 'H' as const, nazwa: `H ${k}`, jednostka: 'kN', kierunek: k }])] as const;
type WierszSil = ReturnType<typeof WIERSZE>[number];
const odczytaj = (s: SilyStopy, w: WierszSil): number => (w.co === null ? s.V : s[w.co][w.kierunek]);
const wpisz = (s: SilyStopy, w: WierszSil, v: number): SilyStopy => 
  (w.co === null ? { ...s, V: v } : { ...s, [w.co]: { ...s[w.co], [w.kierunek]: v } });

/** Siły ze stropu: te same liczby, tylko do oglądania. */
function PodaneSily({ u }: { u: Uklad }) {
  const kierunki = (['L', 'B'] as const).filter((k) => silyZ(u).some(({ sily: s }) => s.rodzaj === 'charakterystyczne' && Math.abs(s.stale.M[k]) + Math.abs(s.zmienne.M[k]) + Math.abs(s.stale.H[k]) + Math.abs(s.zmienne.H[k]) > 0.05));
  return (
    <>
      {silyZ(u).map(({ id, nazwa, sily: s }) => (s.rodzaj !== 'charakterystyczne' ? null : (
        <section key={id} className={css.zestaw} aria-label={nazwa}>
          <Podtytul>{nazwa}</Podtytul>
          <div className={css.sily} data-kolumny={2}>
            <span /><span className={css.kolumna}>Stałe</span><span className={css.kolumna}>Zmienne</span>
            {WIERSZE(kierunki).map((w) => (
              <div key={w.id} className={css.wierszSil}><span>{w.nazwa}</span><span className={css.podana}>{zapis(odczytaj(s.stale, w), 1)}</span><span className={css.podana}>{zapis(odczytaj(s.zmienne, w), 1)}</span><span className={css.jednostka}>{w.jednostka}</span></div>
            ))}
          </div>
        </section>
      )))}
      <p className={cssDanych.dopisek}>Siły są ze stropu, charakterystyczne, na wierzchu stopy.</p>
    </>
  );
}

function PolaSil({ u }: { u: Uklad }) {
  const zeStropu = useZeStropu() !== null;
  return zeStropu ? <PodaneSily u={u} /> : zRamy(u) ? <SilyZRamy sily={silyZ(u)} /> : <WpisaneSily u={u} />;
}
function WpisaneSily({ u }: { u: Uklad }) {
  const e = stopaZ(u);
  const zmien = (id: string, f: (z: ZestawSilStopy) => ZestawSilStopy, gest: string | null = null) => zmienUklad((q) => bezPochodzenia(zmienZestaw(q, id, f)), gest);
  const lawa = e.stopa.rodzaj === 'lawa';
  const jednostka = lawa ? '/m' : '';
  const sily = silyZ(u);
  return (
    <>
      {e.skadSily?.uwaga ? <p>{e.skadSily.uwaga}</p> : null}
      {sily.map((z) => {
        const kolumny = z.sily.rodzaj === 'charakterystyczne' ? [{ klucz: 'stale', nazwa: 'Stałe', s: z.sily.stale }, { klucz: 'zmienne', nazwa: 'Zmienne', s: z.sily.zmienne }] : [{ klucz: 'razem', nazwa: 'Obliczeniowe', s: z.sily.razem }];
        return (
          <section key={z.id} className={css.zestaw} aria-label={z.nazwa}>
            {sily.length > 1 ? <div className={cssDanych.podtytul}><h3>{z.nazwa}</h3><Przycisk znak={Trash2} ikona={`Usuń: ${z.nazwa}`} onClick={() => zmienUklad((q) => usunZestaw(q, z.id))} /></div> : null}
            <Segmenty
              nazwa={`Rodzaj sił, ${z.nazwa}`} wartosc={z.sily.rodzaj} opcje={[{ wartosc: 'charakterystyczne', etykieta: 'Stałe i zmienne' }, { wartosc: 'obliczeniowe', etykieta: 'Obliczeniowe' }]}
              onZmiana={(rodzaj) => { if (rodzaj !== z.sily.rodzaj) zmien(z.id, naRodzaj); }}
            />
            <div className={css.sily} data-kolumny={kolumny.length}>
              <span />{kolumny.map((k) => <span key={k.klucz} className={css.kolumna}>{k.nazwa}</span>)}
              {WIERSZE(lawa ? ['B'] : ['L', 'B']).map((w) => (
                <div key={w.id} className={css.wierszSil}>
                  <span>{lawa ? w.nazwa.replace(' B', '') : w.nazwa}</span>
                  {kolumny.map((k) => (
                    <Liczba
                      key={k.klucz} nazwa={`${w.nazwa}, ${k.nazwa.toLowerCase()}`} jednostka={`${w.jednostka}${jednostka}`} bezJednostki={kolumny.length > 1} wartosc={odczytaj(k.s, w)} miejsca={2} krok={w.co === null ? 10 : 1} {...(w.co === null ? { min: 0 } : {})}
                      onZmiana={(v) => zmien(z.id, (q) => ({ ...q, sily: zSilami(q.sily, k.klucz, (s) => wpisz(s, w, v)) }), `sily:${z.id}:${w.id}:${k.klucz}`)}
                      onKoniec={zakonczGestUkladu}
                    />
                  ))}
                  {kolumny.length > 1 ? <span className={css.jednostka}>{w.jednostka}{jednostka}</span> : null}
                </div>
              ))}
            </div>
            {/* Odrywanie i opór dopuszczalny sprawdza się na siłach charakterystycznych, więc trzeba wiedzieć, przez co podzielić. */}
            {z.sily.rodzaj === 'obliczeniowe' ? <PoleUkladu nazwa="Średni współczynnik" jednostka="" krok={0.05} miejsca={2} {...zGranic('sredniWspolczynnik')} wartosc={z.sily.srednia ?? 1.4} zmien={(q, srednia) => zmienZestaw(q, z.id, (v) => (v.sily.rodzaj === 'obliczeniowe' ? { ...v, sily: { ...v.sily, srednia } } : v))} />
              : <PoleUkladu nazwa="Stała część zmiennych ψ₂" jednostka="" krok={0.1} miejsca={2} {...zGranic('czescZmiennych')} wartosc={z.sily.psi2 ?? 1} zmien={(q, psi2) => zmienZestaw(q, z.id, (v) => (v.sily.rodzaj === 'charakterystyczne' ? { ...v, sily: { ...v.sily, psi2 } } : v))} />}
          </section>
        );
      })}
      <Przyciski><Przycisk znak={Plus} onClick={() => zmienUklad((q) => bezPochodzenia(dodajZestaw(q)))}><Dodaj />Zestaw sił</Przycisk></Przyciski>
    </>
  );
}
/** Siły poprawione ręką nie są już kombinacją, którą wybrała rama. */
function zSilami(sily: ZestawSilStopy['sily'], klucz: string, wpisane: (s: SilyStopy) => SilyStopy): ZestawSilStopy['sily'] {
  const bez = bezRamy(sily);

  if (bez.rodzaj === 'obliczeniowe') return { ...bez, razem: wpisane(bez.razem) };

  return klucz === 'stale' ? { ...bez, stale: wpisane(bez.stale) } : { ...bez, zmienne: wpisane(bez.zmienne) };
}

function bezRamy(s: ZestawSilStopy['sily']): ZestawSilStopy['sily'] {
  if (s.rodzaj !== 'charakterystyczne') return s;
  const { zRamy: _, ...reszta } = s;
  return reszta;
}

/** W wąskiej kolumnie mieszczą się tylko oznaczenia z zajęć. */
const SKROTY: readonly (readonly [string, string])[] = [
  ['Największa siła', 'N max'], ['Najmniejsza siła', 'N min'], ['Największy moment', 'M max'], ['Najmniejszy moment', 'M min'], ['Największy nacisk pod krawędzią', 'q max'], ['Najmniejszy nacisk pod krawędzią', 'q min'], ['rama prosta', 'prosta'], ['przechył ', ''],
];
const krotko = (nazwa: string): string => SKROTY.reduce((t, [pelna, skrot]) => t.replace(pelna, skrot), nazwa);

/** Zestawy z obwiedni ramy. Zmienia się je w ramie, więc tutaj są tylko do czytania. */
function SilyZRamy({ sily }: { sily: readonly ZestawSilStopy[] }) {
  return (
    <table className={css.zRamy}>
      <thead><tr><th scope="col">Zestaw</th><th scope="col">V, kN</th><th scope="col">M, kNm</th><th scope="col">H, kN</th></tr></thead>
      <tbody>
        {sily.map((z) => { const s = z.sily.rodzaj === 'obliczeniowe' ? z.sily.razem : (z.sily.zRamy?.razem ?? z.sily.stale); return <tr key={z.id}><th scope="row">{krotko(z.nazwa)}</th><td>{liczba(s.V, 'sila')}</td><td>{liczba(s.M.L, 'moment')}</td><td>{liczba(s.H.L, 'sila')}</td></tr>; })}
      </tbody>
    </table>
  );
}

/** Te same liczby w drugim zapisie. Z obliczeniowych robią się stałe, bo nie wiadomo, jaka ich część jest zmienna. */
function naRodzaj(z: ZestawSilStopy): ZestawSilStopy {
  const { sily: s } = z;
  const razy = (a: SilyStopy, g: number, b?: SilyStopy, q = 0): SilyStopy => { const w = (f: (v: SilyStopy) => number) => Math.round((g * f(a) + (b ? q * f(b) : 0)) * 100) / 100; return { V: w((v) => v.V), H: { L: w((v) => v.H.L), B: w((v) => v.H.B) }, M: { L: w((v) => v.M.L), B: w((v) => v.M.B) } }; };
  return s.rodzaj === 'charakterystyczne' ? { ...z, sily: { rodzaj: 'obliczeniowe', razem: razy(s.stale, 1.35, s.zmienne, 1.5) } } : { ...z, sily: { rodzaj: 'charakterystyczne', stale: razy(s.razem, 1 / (s.srednia ?? 1.4)), zmienne: { V: 0, H: { L: 0, B: 0 }, M: { L: 0, B: 0 } } } };
}

// ---------------------------------------------------------------- zbrojenie

const SREDNICE = [8, 10, 12, 14, 16, 20, 25, 28, 32] as const;
function PolaZbrojenia({ u }: { u: Uklad }) {
  const { zbrojenie: z, rodzaj } = stopaZ(u).stopa;
  const lawa = rodzaj === 'lawa';
  const zmien = (q: Uklad, zmiana: Partial<Bryla['zbrojenie']>) => zmienBryle(q, { zbrojenie: { ...stopaZ(q).stopa.zbrojenie, ...zmiana } });
  return (
    <>
      {(lawa ? ['B', 'L'] as const : ['L', 'B'] as const).map((k) => (
        <div key={k} className={css.pola}>
          <Podtytul>{lawa ? (k === 'B' ? 'W poprzek ławy, na metr' : 'Wzdłuż ławy') : `Wzdłuż ${k}`}</Podtytul>
          <PoleUkladu nazwa="Liczba prętów" jednostka="szt." krok={1} miejsca={0} {...zGranic('pretowStopy')} wartosc={z[k].liczba} zmien={(q, liczba) => zmien(q, { [k]: { ...z[k], liczba: Math.round(liczba) } })} />
          <PoleWyboruUkladu nazwa="Średnica" wartosc={String(z[k].srednica)} opcje={[...new Set([...SREDNICE, z[k].srednica])].sort((a, b) => a - b).map((d) => ({ wartosc: String(d), etykieta: `⌀${d} mm` }))} onZmiana={(d) => zmienUklad((q) => zmien(q, { [k]: { ...z[k], srednica: Number(d) } }))} />
        </div>
      ))}
      <Podtytul>Ułożenie</Podtytul>
      <PoleUkladu nazwa="Otulina od spodu" jednostka="mm" krok={5} miejsca={0} {...zGranic('otulina')} wartosc={z.otulina} zmien={(q, otulina) => zmien(q, { otulina })} />
      {lawa ? null : <PoleWyboruUkladu nazwa="Najniżej leżą" wartosc={z.dolem} opcje={[{ wartosc: 'L', etykieta: 'Pręty wzdłuż L' }, { wartosc: 'B', etykieta: 'Pręty wzdłuż B' }]} onZmiana={(dolem) => zmienUklad((q) => zmien(q, { dolem }))} />}
      <ZaznacznikUkladu nazwa="Końce zagięte w górę" wartosc={z.zagiecie !== undefined} onZmiana={(tak) => zmienUklad((q) => { const { zagiecie: _, ...reszta } = stopaZ(q).stopa.zbrojenie; return zmienBryle(q, { zbrojenie: tak ? { ...reszta, zagiecie: 250 } : reszta }); })} />
      {z.zagiecie === undefined ? null : <PoleUkladu nazwa="Długość zagięcia" jednostka="mm" krok={10} miejsca={0} {...zGranic('zagiecie')} wartosc={z.zagiecie} zmien={(q, zagiecie) => zmien(q, { zagiecie })} />}
      <ZaznacznikUkladu nazwa="Bez chudego betonu" wartosc={z.wprostNaGruncie ?? false} onZmiana={(wprostNaGruncie) => zmienUklad((q) => zmien(q, { wprostNaGruncie }))} />
    </>
  );
}
