/** Lewy pasek pod odpowiedzią: czym rysować, zaznaczona rzecz i dane całej konstrukcji. */
import type { KeyboardEvent } from 'react';
import { ArrowDown, ArrowDownToLine, ArrowDownLeft, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, ChevronRight, Combine, Layers2, Trash2 } from 'lucide-react';
import { RODZAJE_PODPOR, type IdRodzajuPodpory, type Przekroj, type RodzajPodpory } from '@strzemie/silnik';
import { ciagPreta, type ObciazenieUkladu, type Pret, type PrzekrojUkladu, type Uklad } from '@strzemie/uklady';
import { ZNAK_GRUPY, ZNAK_OBCIAZENIA } from '../dane/ikony.tsx';
import { odmiana } from '../dane/opisy.ts';
import { WyborZRysunku } from '../dane/WyborZRysunku.tsx';
import { liczba, zJednostka } from '../format.ts';
import { nowaPowierzchnia } from '../api/zapis.ts';
import { pusta as pustaPowierzchnia } from '@strzemie/edycja/powierzchnia-wzory';
import { useUklad, zmienUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { Wiecej } from '../dane/pola.tsx';
import { useUklad as useUkladOkna } from '../powloka/uklad.ts';
import { KRESKA, Przycisk, Przyciski, Segmenty } from '../ui/index.tsx';
import {
  ZnakKlockow, ZnakKraty, ZnakObrysu, ZnakPodpory, ZnakPodpor, ZnakPreta, ZnakPrzegubu, ZnakPrzekroju, ZnakWezla, ZnakWGlab, type Znak,
} from '../ui/znaki.tsx';
import { useKamera } from '../kamera/ekran.ts';
import { zUkosa } from '../kamera/rzut.ts';
import { oddajFokusRysunkowi } from './fokus.ts';
import { polozObciazenie } from './gesty.ts';
import { MaterialPretow } from './Material.tsx';
import { jestWlasny, materialPreta } from '@strzemie/edycja/material';
import { KLAWISZ, usunPodpory, usunZaznaczone, wybierzNarzedzie } from './klawisze.ts';
import {
  dlugosc, dodajMoment, dodajRozlozone, dodajSile, jestKratownica, jestPlaska, jestPrzegubem, ktoryKierunek, linie, maCiezar, maKierunek, maPrzegub, materialNowego, nazwaPreta, nazwaRygla, pochyly, polacz, poloz, powielWGlab, pret, przelaczPrzegub, przelaczPrzegubWezla,
  przesunWezel, rola, RYGIEL, SLUP, jestRura, typyPretow, ustawDlugosc, ustawKratownice, ustawProfil, ustawKsztalt, wezel, wKierunku, zCiezarem, zespol, zmienObciazenie, zmienTyp, type IdKierunku, type Os,
} from '@strzemie/edycja/uklad';
import { maNaprezenia, otworzNaprezenia } from './naprezenia.ts';
import { dodajOsiadanie, trzymaneRuchy } from '@strzemie/edycja/osiadanie';
import { NastepnyKrok, Odpowiedz, pierwszaZla, useOceny } from './Odpowiedz.tsx';
import { otworzPretRamy } from './otworz.ts';
import { czemuBezOceny, otwieraSieJakZelbet } from '@strzemie/edycja/ocena-pretow';
import { PoleNarzedzia, PoleUkladu, PoleWyboruUkladu, Wiersz, ZaznacznikUkladu } from './Pola.tsx';
import { PolaOsi } from './Osie.tsx';
import { jestProfilem } from '@strzemie/edycja/profil-stalowy';
import { WyborProfilu } from './WyborProfilu.tsx';
import { jestSciana, katPodpory, rodzajWezla, sprezyna, ustawPodpore, wiezyZnaku, zeSprezyna, type NowaPodpora } from '@strzemie/edycja/podpory';
import { RuchyWezla, UgieciePreta } from './Ruchy.tsx';
import { znakWokolZera } from './rozmieszczenie.ts';
import { SchematObciazenia } from './SchematObciazenia.tsx';
import { DodajStropRamie, StropRygla } from './StropRygla.tsx';
import { Schematy } from './Schematy.tsx';
import { slowemWartosc } from './slowem.ts';
import { naKtorySchemat, ogladanySchemat, pokazObciazenie, rysowanie, ustaw, useRysowanie, zaznacz, type Narzedzie } from './stan.ts';
import { usePokaz, useWidziany } from './useWidziany.ts';
import { patrz } from './widok.ts';
import { silyPreta } from './wykres.ts';
import { nazwaZeStropu, stropObciazeniaRamy } from '@strzemie/edycja/warstwy-rygla';
import { dodajTemperature } from '@strzemie/edycja/wymuszenia';
import { PolaOsiadania, PolaTemperatury, UwagiObciazenia } from './Wymuszenia.tsx';
import { jestObliczona, naRysunku } from './wynik.ts';
import { ZACZATKI, zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import css from './pasek.module.css';
import cssPodpory from '../dane/podpora.module.css';

const NARZEDZIA: readonly { id: Narzedzie; nazwa: string; znak: Znak }[] = [
  { id: 'pret', nazwa: 'Pręt', znak: ZnakPreta }, { id: 'podpora', nazwa: 'Podpora', znak: ZnakPodpory }, { id: 'przegub', nazwa: 'Przegub', znak: ZnakPrzegubu },
  { id: 'sila', nazwa: 'Siła', znak: ZNAK_OBCIAZENIA.sila }, { id: 'rozlozone', nazwa: 'Obciążenie', znak: ZNAK_OBCIAZENIA.liniowe }, { id: 'moment', nazwa: 'Moment', znak: ZNAK_OBCIAZENIA.moment },
];

export function Kolumna({ telefon }: { telefon: boolean }) {
  const jestZaznaczenie = useRysowanie((s) => s.zaznaczone !== null);
  const rysuje = useRysowanie((s) => s.narzedzie !== null);
  const u = useUklad((s) => s.uklad)!;
  const lista = u.obwiednia ? <Schematy u={u} /> : null;
  // Wykresy i zestawienia biorą na telefonie cały ekran, tak jak przy belce. Narzędzia i dane czekają pod rysunkiem.
  const samoZdanie = useWidok((s) => telefon && s.widok !== '3d');
  if (samoZdanie) return <Odpowiedz telefon />;
  return (
    <>
      <Odpowiedz telefon={telefon} />
      <section className={css.pasek} aria-label="Rysowanie" onKeyDown={klawiszPola}>
        {/* Na telefonie pod rysunkiem jest jedno miejsce. W trakcie rysowania należy do narzędzia, więc rysunek nie zmienia wysokości, a potem do zaznaczonej rzeczy. */}
        {telefon && rysuje ? <><Narzedzia /><NastepnyKrok /><OpcjeNarzedzia /><Zaznaczone zwiezle /></>
          : telefon && jestZaznaczenie ? <Zaznaczone />
            // Rama ze schematami jest już narysowana, więc najpierw stoi to, co się z niej czyta, a narzędzia czekają niżej.
              : lista && !telefon ? <>{lista}<Zaznaczone /><NastepnyKrok /><Narzedzia /><OpcjeNarzedzia /><PolaZaczatku /><DaneKonstrukcji /></>
                : <><Narzedzia />{lista}<NastepnyKrok /><PolaZaczatku /><OpcjeNarzedzia /><Zaznaczone /><DaneKonstrukcji /></>}
      </section>
    </>
  );
}

/** Enter i Esc oddają klawiaturę rysunkowi, więc zaraz po wpisaniu liczby działają skróty narzędzi. */
function klawiszPola(e: KeyboardEvent): void {
  if (!(e.target instanceof HTMLInputElement) || e.target.type === 'checkbox' || (e.key !== 'Enter' && e.key !== 'Escape')) return;
  e.preventDefault();
  e.target.blur();
  oddajFokusRysunkowi();
}

function Narzedzia() {
  const wybrane = useRysowanie((s) => s.narzedzie);
  const telefon = useUkladOkna() === 'telefon';
  const pusta = useUklad((s) => s.uklad!.prety.length === 0);

  return (
    <div className={css.narzedzia} role="group" aria-label="Narzędzia">
      {NARZEDZIA.map(({ id, nazwa, znak }) => (
        <Przycisk key={id} znak={znak} aria-pressed={wybrane === id} title={KLAWISZ[id] ? `Klawisz ${KLAWISZ[id]}` : undefined} aria-keyshortcuts={KLAWISZ[id]} onClick={() => wybierzNarzedzie(wybrane === id ? null : id)}>{nazwa}</Przycisk>
      ))}
      {pusta && !telefon ? <ScianaAlboPlyta /> : null}
    </div>
  );
}

function ScianaAlboPlyta() {
  const zGory = useRysowanie((s) => s.widok === 'gora');

  return <Przycisk znak={ZnakObrysu} title="Dwa rogi albo róg po rogu" onClick={() => void nowaPowierzchnia(pustaPowierzchnia(zGory ? 'plyta' : 'tarcza'))}>{zGory ? 'Płyta' : 'Ściana'}</Przycisk>;
}

// ---------------------------------------------------------------- zaczątek

/** Wymiary gotowej konstrukcji w polach, dopóki nikt nie zmienił jej na rysunku. */
function PolaZaczatku() {
  const zaczatek = useRysowanie((s) => s.zaczatek);
  const uklad = useUklad((s) => s.uklad);
  const zaznaczone = useRysowanie((s) => s.zaznaczone);
  if (!zaczatek || zaczatek.uklad !== uklad || zaznaczone) return null;
  const { id, wartosci } = zaczatek;
  const zmien = (klucz: string, v: number | string) => {
    const nowe = { ...wartosci, [klucz]: v };
    const nazwa = useUklad.getState().uklad!.nazwa;
    const nowy = { ...zbudujZaczatek(id, nowe), nazwa };
    zmienUklad(() => nowy, `zaczatek:${klucz}`);
    ustaw({ zaczatek: { id, wartosci: nowe, uklad: nowy } });
  };
  return (
    <div className={css.pola}>
      {ZACZATKI[id].parametry.map((p) => ('opcje' in p
        ? <PoleWyboruUkladu key={p.klucz} nazwa={p.nazwa} wartosc={String(wartosci[p.klucz])} opcje={p.opcje.map((o) => ({ wartosc: o.wartosc, etykieta: o.nazwa }))} onZmiana={(v) => zmien(p.klucz, v)} />
        : <PoleNarzedzia key={p.klucz} nazwa={p.nazwa} jednostka={p.jednostka} wartosc={Number(wartosci[p.klucz])} krok={p.krok} min={p.min} max={p.max} miejsca={p.krok === 1 ? 0 : 2} onZmiana={(v) => zmien(p.klucz, v)} />))}
    </div>
  );
}

// ---------------------------------------------------------------- narzędzie w ręku

const zeZnakiem = <T extends string>(lista: readonly { wartosc: T; nazwa: string; Znak: Znak }[]) =>
  lista.map(({ wartosc, nazwa, Znak: Z }) => ({ wartosc, nazwa, podpis: nazwa, rysunek: <Z className={css.kafelek} strokeWidth={KRESKA} aria-hidden /> }));

const PLASZCZYZNY: readonly { wartosc: Os | 'sama'; nazwa: string }[] = [{ wartosc: 'sama', nazwa: 'Dobrana' }, { wartosc: 'y', nazwa: 'Pozioma' }, { wartosc: 'z', nazwa: 'Przednia' }, { wartosc: 'x', nazwa: 'Boczna' }];
const POLOZENIE_PLASZCZYZNY: Record<Os, string> = { y: 'Wysokość', z: 'W głąb', x: 'W prawo' };

function OpcjeNarzedzia() {
  const s = useRysowanie();
  if (!s.narzedzie || s.zaznaczone) return null;
  switch (s.narzedzie) {
    case 'pret': return <OpcjePreta />;
    case 'podpora': return <div className={css.pola}><WyborPodpory wartosc={s.podpora} onZmiana={(podpora) => ustaw({ podpora })} /></div>;
    case 'przegub': return null;
    case 'sila': return <div className={css.pola}><PoleNarzedzia nazwa="Wartość" jednostka="kN" wartosc={s.sila.P} onZmiana={(P) => ustaw({ sila: { ...s.sila, P } })} /><Kierunek wartosc={s.sila.kierunek} onZmiana={(kierunek) => ustaw({ sila: { ...s.sila, kierunek } })} /></div>;
    case 'rozlozone': return <div className={css.pola}><PoleNarzedzia nazwa="Wartość" jednostka="kN/m" wartosc={s.rozlozone.q} onZmiana={(q) => ustaw({ rozlozone: { ...s.rozlozone, q } })} /><Kierunek wartosc={s.rozlozone.kierunek} onZmiana={(kierunek) => ustaw({ rozlozone: { ...s.rozlozone, kierunek } })} /></div>;
    case 'moment': return <div className={css.pola}><PoleNarzedzia nazwa="Wartość" jednostka="kNm" wartosc={s.moment} onZmiana={(moment) => ustaw({ moment })} /></div>;
    default: return s.narzedzie satisfies never;
  }
}

const NIC: readonly string[] = [];

const JAK_RYSUJESZ = [{ wartosc: 'plasko', etykieta: 'Na płasko' }, { wartosc: 'przestrzen', etykieta: 'W przestrzeni' }] as const;

function OpcjePreta() {
  const telefon = useUkladOkna() === 'telefon';
  const { plaszczyzna, poziom, kratownica, od, profil, materialJakRama, osie } = useRysowanie();
  const ukosem = useKamera((k) => zUkosa(k));
  const u = useUklad((s) => s.uklad)!;
  const krata = u.prety.length > 0 ? jestKratownica(u) : kratownica;
  const idMaterialu = materialJakRama ? materialNowego(u, krata, profil) : undefined;
  const jakRama = u.materialy.find((m) => m.id === idMaterialu);
  const rzadsze = <><PolaOsi telefon={telefon} /><WyborProfilu profil={profil} kratownica={krata} wlasnyMaterial={jakRama !== undefined && jestWlasny(jakRama)} onZwykly={(p) => ustaw({ profil: p, materialJakRama: false })} onProfil={(p) => ustaw({ profil: p })} /></>;

  return (
    <div className={css.pola}>
      {u.prety.length === 0 ? <Segmenty nazwa="Jak rysujesz" wartosc={ukosem ? 'przestrzen' : 'plasko'} opcje={JAK_RYSUJESZ} onZmiana={(jak) => patrz(jak === 'przestrzen' ? 'start' : 'bok')} /> : null}
      {/* Z boku i z góry płaszczyzna wynika z tego, skąd się patrzy. */}
      {ukosem && (u.prety.length > 0 || plaszczyzna) ? (
        <>
          <div className={css.slowa} role="group" aria-label="Płaszczyzna rysowania">
            {PLASZCZYZNY.map(({ wartosc, nazwa }) => (
              <button
                key={wartosc} type="button" aria-pressed={(plaszczyzna ?? 'sama') === wartosc}
                onClick={() => ustaw({ plaszczyzna: wartosc === 'sama' ? null : wartosc, ...(wartosc !== 'sama' && od ? { poziom: { ...poziom, [wartosc]: od[wartosc] } } : {}) })}
              >
                {nazwa}
              </button>
            ))}
          </div>
          {plaszczyzna ? <PoleNarzedzia nazwa={POLOZENIE_PLASZCZYZNY[plaszczyzna]} jednostka="m" krok={0.5} wartosc={plaszczyzna === 'z' ? -poziom.z + 0 : poziom[plaszczyzna]} onZmiana={(v) => ustaw({ poziom: { ...poziom, [plaszczyzna]: plaszczyzna === 'z' ? -v : v } })} /> : null}
        </>
      ) : null}
      <WyborZRysunku
        nazwa="Węzły" wartosc={krata ? 'krata' : 'sztywne'} odRazu={2} opcje={zeZnakiem([{ wartosc: 'sztywne', nazwa: 'Sztywne węzły', Znak: ZnakWezla }, { wartosc: 'krata', nazwa: 'Kratownica', Znak: ZnakKraty }])}
        onZmiana={(v) => { ustaw({ kratownica: v === 'krata', kolory: v === 'krata' ? 'N' : 'M' }); if (u.prety.length > 0) zmienUklad((q) => ustawKratownice(q, v === 'krata')); }}
      />
      {telefon ? <Wiecej nazwa="Więcej o pręcie" pola={NIC} zmienione={osie !== null || profil !== null} obok={u.prety.length === 0 ? <ScianaAlboPlyta /> : null}>{rzadsze}</Wiecej> : rzadsze}
    </div>
  );
}

// ---------------------------------------------------------------- podpora

const RODZAJE = Object.keys(RODZAJE_PODPOR) as IdRodzajuPodpory[];
const PODPIS: Record<IdRodzajuPodpory, string> = {
  przegubowaNieprzesuwna: 'Przegubowa nieprzesuwna', przegubowaPrzesuwna: 'Przegubowa przesuwna', utwierdzenie: 'Utwierdzenie', utwierdzeniePrzesuwneWzdluz: 'Teleskop', utwierdzeniePrzesuwneWPoprzek: 'Łyżwa',
  sprezysta: 'Sprężysta', utwierdzenieSprezyste: 'Utwierdzenie sprężyste',
};
function ZnakRodzaju({ rodzaj }: { rodzaj: IdRodzajuPodpory }) {
  const { wiezy }: RodzajPodpory = RODZAJE_PODPOR[rodzaj];
  const z = znakWokolZera({ wiezy });
  // Ściana stoi na dole słupa, a pozostałe pod końcem pręta.
  const sciana = jestSciana(wiezy);
  return (
    <svg className={cssPodpory.znak} viewBox={sciana ? '-28 -26 56 40' : '-28 -12 56 40'} aria-hidden>
      <path d={sciana ? 'M0 0V-22' : 'M-22 0H22'} strokeWidth={3} />
      <g transform={sciana ? 'rotate(-90)' : undefined}><path className={cssPodpory.podloze} d={z.podloze} /><path d={z.kreski + z.naBelce} /><path className={cssPodpory.bryly} d={z.bryly} /></g>
    </svg>
  );
}

function WyborPodpory({ wartosc, onZmiana, sztywnosc }: { wartosc: NowaPodpora | null; onZmiana: (p: NowaPodpora) => void; sztywnosc?: { wartosc: number; jednostka: string; onZmiana: (v: number) => void } | null }) {
  const [rodzaj, kat, wBok] = [wartosc?.rodzaj ?? null, wartosc?.kat ?? 0, wartosc?.wBok ?? false];
  const sciana = rodzaj !== null && jestSciana(RODZAJE_PODPOR[rodzaj].wiezy);
  return (
    <>
      <WyborZRysunku
        nazwa="Rodzaj podpory" wartosc={rodzaj} odRazu={3} znakReszty={ZnakPodpor} reszta="Rzadsze podpory" opcje={RODZAJE.map((k) => { const r: RodzajPodpory = RODZAJE_PODPOR[k]; return { wartosc: k, nazwa: r.inaczej ? `${r.nazwa}, ${r.inaczej}` : r.nazwa, podpis: PODPIS[k], rysunek: <ZnakRodzaju rodzaj={k} /> }; })}
        onZmiana={(k) => onZmiana({ rodzaj: k, kat: 0, wBok: false })}
      />
      {/* Podpora zwykle stoi prosto. Kąt pojawia się, gdy ktoś ją obróci. */}
      {rodzaj && !sciana && kat !== 0 ? <PoleNarzedzia nazwa="Kąt" jednostka="°" krok={15} miejsca={1} min={-180} max={180} wartosc={kat} onZmiana={(v) => onZmiana({ rodzaj, kat: v, wBok })} /> : null}
      {rodzaj && !sciana ? <Przyciski><Przycisk znak={ZnakPodpory} onClick={() => onZmiana({ rodzaj, kat: kat >= 180 ? kat - 270 : kat + 90, wBok })}>Obróć o 90°</Przycisk></Przyciski> : null}
      {sztywnosc ? <PoleNarzedzia nazwa="Sprężyna" jednostka={sztywnosc.jednostka} krok={1000} miejsca={0} min={1} wartosc={sztywnosc.wartosc} onZmiana={sztywnosc.onZmiana} /> : null}
      {rodzaj === 'sprezysta' ? <ZaznacznikUkladu nazwa="Trzyma też w bok" wartosc={wBok} onZmiana={(v) => onZmiana({ rodzaj, kat, wBok: v })} /> : null}
    </>
  );
}

// ---------------------------------------------------------------- kierunek

const KIERUNKI: readonly { wartosc: IdKierunku; nazwa: string; Znak: Znak }[] = [
  { wartosc: 'dol', nazwa: 'W dół', Znak: ArrowDown }, { wartosc: 'gora', nazwa: 'W górę', Znak: ArrowUp }, { wartosc: 'prawo', nazwa: 'W prawo', Znak: ArrowRight }, { wartosc: 'lewo', nazwa: 'W lewo', Znak: ArrowLeft },
  { wartosc: 'glab', nazwa: 'W głąb', Znak: ArrowUpRight }, { wartosc: 'przod', nazwa: 'Ku sobie', Znak: ArrowDownLeft },
];
/** W ramie płaskiej, na którą patrzy się z boku, siła w głąb tylko by ją przewróciła, więc pojawia się dopiero w przestrzeni. */
function Kierunek({ wartosc, onZmiana }: { wartosc: IdKierunku | null; onZmiana: (k: IdKierunku) => void }) {
  const ukosem = useKamera((k) => zUkosa(k));
  const plaska = useUklad((s) => jestPlaska(s.uklad!));
  const wszystkie = ukosem || !plaska || wartosc === 'glab' || wartosc === 'przod';
  return <WyborZRysunku nazwa="Kierunek" wartosc={wartosc} odRazu={wszystkie ? 6 : 4} opcje={zeZnakiem(wszystkie ? KIERUNKI : KIERUNKI.slice(0, 4))} onZmiana={onZmiana} />;
}

// ---------------------------------------------------------------- zaznaczona rzecz

/** @param zwiezle tylko to, co zmienia się zaraz po postawieniu */
function Zaznaczone({ zwiezle = false }: { zwiezle?: boolean }) {
  const z = useRysowanie((s) => s.zaznaczone);
  const u = useUklad((s) => s.uklad)!;
  if (!z) return null;
  switch (z.co) {
    case 'wezly': { const ids = z.ids.filter((id) => u.wezly.some((w) => w.id === id)); return ids.length > 0 ? <Wezly u={u} ids={ids} zwiezle={zwiezle} /> : null; }

    case 'prety': { const p = u.prety.filter((q) => z.ids.includes(q.id)); return p.length > 0 ? <Prety u={u} prety={p} /> : null; }

    case 'obciazenie': { const o = u.obciazenia.find((q) => q.id === z.ids[0]); return o ? <Obciazenie u={u} o={o} zwiezle={zwiezle} /> : null; }

    case 'skrzyzowanie': return (
      <Grupa nazwa={`Pręty ${z.gdzie.prety.join(' i ')} mijają się`}>
        <Przyciski>
          <Przycisk znak={Combine} onClick={() => { zmienUklad((q) => polacz(q, z.gdzie)); zaznacz(null); }}>Połącz</Przycisk>
          <Przycisk znak={Layers2} onClick={() => { zmienUklad((q) => poloz(q, z.gdzie)); zaznacz(null); }}>Połóż jeden na drugim</Przycisk>
        </Przyciski>
      </Grupa>
    );
    case 'lacznik': return null;
    default: return z satisfies never;
  }
}

const Grupa = ({ nazwa, children }: { nazwa: string; children: React.ReactNode }) => <section className={css.zaznaczone} aria-label={nazwa}><h2>{nazwa}</h2>{children}</section>;

function Wezly({ u, ids, zwiezle }: { u: Uklad; ids: readonly string[]; zwiezle: boolean }) {
  const [pierwszy] = ids as [string];
  const w = wezel(u, pierwszy);
  const { podpora } = w;
  const rodzaj = rodzajWezla(podpora);
  const wszystkie = new Set(ids);
  const lacznik = u.laczniki?.find((l) => l.a === pierwszy || l.b === pierwszy);
  const przestrzenna = !jestPlaska(u);
  const k = podpora && sprezyna(podpora);
  const przesun = (os: Os) => (q: Uklad, v: number) => przesunWezel(q, pierwszy, { ...wezel(q, pierwszy), [os]: os === 'z' ? -v : v });
  return (
    <Grupa nazwa={ids.length > 1 ? `Węzły, ${ids.length}` : `Węzeł ${pierwszy}`}>
      {ids.length > 1 || zwiezle ? null : (
        <>
          <PoleUkladu nazwa="W prawo" jednostka="m" wartosc={w.x} zmien={przesun('x')} />
          <PoleUkladu nazwa="W górę" jednostka="m" wartosc={w.y} zmien={przesun('y')} />
          {przestrzenna ? <PoleUkladu nazwa="W głąb" jednostka="m" wartosc={-w.z + 0} zmien={przesun('z')} /> : null}
        </>
      )}
      <WyborPodpory
        wartosc={rodzaj && podpora ? { rodzaj, kat: jestSciana(wiezyZnaku(podpora)) ? 0 : katPodpory(podpora), wBok: rodzaj === 'sprezysta' && podpora.wiezy.x === 'zablokowany' } : null}
        onZmiana={(p) => zmienUklad((q) => ustawPodpore(q, wszystkie, p))}
        sztywnosc={k ? { ...k, onZmiana: (v) => zmienUklad((q) => ({ ...q, wezly: q.wezly.map((s) => (wszystkie.has(s.id) && s.podpora ? { ...s, podpora: zeSprezyna(s.podpora, v) } : s)) }), 'sprezyna') } : null}
      />
      {ids.length > 1 || zwiezle ? null : <RuchyWezla u={u} id={pierwszy} />}
      {zwiezle ? null : <Przyciski>
        <Przycisk znak={ZNAK_OBCIAZENIA.sila} onClick={() => polozObciazenie(dodajSile(u, { wezel: pierwszy }, rysowanie().sila.P, rysowanie().sila.kierunek, naKtorySchemat(u)))}>Siła</Przycisk>
        <Przycisk znak={ZNAK_OBCIAZENIA.moment} onClick={() => polozObciazenie(dodajMoment(u, { wezel: pierwszy }, rysowanie().moment, naKtorySchemat(u)))}>Moment</Przycisk>
        {ids.length === 1 && trzymaneRuchy(u, podpora).length > 0 ? <Przycisk znak={ArrowDownToLine} onClick={() => polozObciazenie(dodajOsiadanie(u, pierwszy, ogladanySchemat(u)))}>Osiadanie</Przycisk> : null}
        {jestKratownica(u) ? null : <Przycisk znak={ZnakPrzegubu} aria-pressed={ids.every((id) => jestPrzegubem(u, id))} onClick={() => zmienUklad((q) => ids.reduce(przelaczPrzegubWezla, q))}>Przegub</Przycisk>}
        {lacznik ? <Przycisk znak={Combine} onClick={() => { zmienUklad((q) => zespol(q, lacznik.id)); zaznacz(null); }}>Połącz sztywno</Przycisk> : null}
        {podpora ? <Przycisk znak={Trash2} onClick={() => usunPodpory(ids)}>Usuń podporę</Przycisk> : null}
        <Przycisk znak={Trash2} onClick={usunZaznaczone}>{ids.length > 1 ? 'Usuń węzły' : 'Usuń węzeł'}</Przycisk>
      </Przyciski>}
    </Grupa>
  );
}

const CZESTE: readonly Przekroj[] = [SLUP, RYGIEL, ...([[250, 400], [300, 400], [300, 600], [400, 400], [400, 700]] as const).map(([b, h]): Przekroj => ({ ksztalt: 'prostokat', b, h }))];
const nazwaKsztaltuPreta = (s: PrzekrojUkladu): string => (s.rodzaj === 'kolo' ? `średnica ${zJednostka(s.srednica, 'wymiar')}` : s.rodzaj !== 'ksztalt' ? (s.nazwa ?? 'Własny')
  : s.ksztalt.ksztalt === 'prostokat' ? `${liczba(s.ksztalt.b, 'wymiar')} × ${zJednostka(s.ksztalt.h, 'wymiar')}` : `${s.ksztalt.ksztalt}, ${zJednostka(s.ksztalt.h, 'wymiar')}`);

/** Dlaczego przy tym pręcie nie ma odpowiedzi, czy wytrzyma. */
function bezOdpowiedzi(u: Uklad, p: Pret): string | null {
  return p.praca === 'osiowa' ? null : czemuBezOceny(u, p);
}

function Prety({ u, prety }: { u: Uklad; prety: readonly Pret[] }) {
  const [p] = prety as [Pret, ...Pret[]];
  const ids = new Set(prety.flatMap((q) => ciagPreta(u, q.id)));
  const jeden = prety.length === 1;
  const { wynik, co } = useWidziany(u);
  const oceny = useOceny(u);
  const rygiel = ciagPreta(u, p.id);
  const ocena = oceny.find((o) => o.pret === rygiel[0]);
  const s = u.przekroje.find((q) => q.id === p.przekroj)!;
  const swoj = materialPreta(u, p);
  const maWlasny = swoj !== undefined && jestWlasny(swoj);
  const opcje = new Map([...CZESTE.map((k): PrzekrojUkladu => ({ id: '', rodzaj: 'ksztalt', ksztalt: k })), ...typyPretow(u).filter((t) => t.rodzaj === 'ksztalt')].map((t) => [JSON.stringify('ksztalt' in t ? t.ksztalt : ''), nazwaKsztaltuPreta(t)]));
  const sily = jeden && jestObliczona(wynik) ? silyPreta(wynik, u.prety.indexOf(p)) : null;
  const schemat = naKtorySchemat(u);
  const dlaczego = jeden ? bezOdpowiedzi(u, p) : null;
  return (
    <Grupa nazwa={jeden ? nazwaPreta(u, p) : `Pręty, ${prety.length}`}>
      {jeden && ocena && ocena !== pierwszaZla(oceny) ? <p>{ocena.zdanie}.</p> : null}
      {jeden ? <PoleUkladu nazwa="Długość" jednostka="m" wartosc={dlugosc(u, p)} min={0.05} zmien={(q, v) => ustawDlugosc(q, p.id, v)} /> : null}
      {s.rodzaj === 'ksztalt' || jestProfilem(s) || jestRura(s) ? <WyborProfilu profil={jestProfilem(s) ? s.nazwa : null} kratownica={p.praca !== undefined} wlasnyMaterial={maWlasny} onZwykly={(n) => { zmienUklad((q) => ustawProfil(q, ids, n)); ustaw({ profil: n, materialJakRama: false }); }} onProfil={(n) => { zmienUklad((q) => ustawProfil(q, ids, n, maWlasny)); ustaw({ profil: n }); }} /> : null}
      {s.rodzaj === 'ksztalt' ? <PoleWyboruUkladu nazwa="Kształt" wartosc={JSON.stringify(s.ksztalt)} opcje={[...opcje].map(([wartosc, etykieta]) => ({ wartosc, etykieta }))} onZmiana={(v) => zmienUklad((q) => ustawKsztalt(q, ids, JSON.parse(v) as Przekroj))} /> : null}
      <MaterialPretow key={`material ${p.id}`} u={u} prety={[p, ...prety.slice(1)]} ids={ids} />
      {sily ? (
        <dl className={css.sily}>
          {p.praca ? null : <><div><dt>Moment</dt><dd>{zJednostka(sily.M, 'moment')}</dd></div><div><dt>Siła poprzeczna</dt><dd>{zJednostka(sily.V, 'sila')}</dd></div></>}
          <div><dt>{Math.abs(sily.N) < 0.05 ? 'Siła podłużna' : sily.N < 0 ? 'Ściskanie' : 'Rozciąganie'}</dt><dd>{zJednostka(Math.abs(sily.N), 'sila')}</dd></div>
        </dl>
      ) : null}
      {sily && !p.praca ? <UgieciePreta u={u} id={p.id} /> : null}
      {dlaczego && sily ? <p className={css.dopisek}>{dlaczego}</p> : null}
      <Przyciski>
        {jeden && sily && otwieraSieJakZelbet(u, p) ? <Przycisk znak={ZnakPrzekroju} wariant="glowny" onClick={() => otworzPretRamy(p.id)}>{rola(u, p) === 'slup' ? 'Otwórz jak słup' : rygiel.length > 1 ? `Otwórz ${nazwaRygla(u, p).toLowerCase().replace(/ .*/, '')} ${nazwaRygla(u, p).replace(/^\S+ /, '')} jak belkę` : 'Otwórz jak belkę'}</Przycisk> : null}
        {jeden && sily && jestObliczona(wynik) && maNaprezenia(u, p) ? <Przycisk znak={ZnakKlockow} onClick={() => otworzNaprezenia({ u, w: wynik, co }, p.id)}>Naprężenia</Przycisk> : null}
        {p.praca ? null : <Przycisk znak={ZNAK_OBCIAZENIA.liniowe} onClick={() => polozObciazenie(prety.reduce((r, q) => dodajRozlozone(r.u, q.id, rysowanie().rozlozone.q, 'dol', schemat), { u, id: '' }))}>Obciążenie</Przycisk>}
        {prety.every((q) => rola(u, q) === 'rygiel') ? <DodajStropRamie u={u} rygle={prety.map((q) => q.id)} /> : null}
        {jeden && !p.praca ? <Przycisk znak={ZNAK_OBCIAZENIA.sila} onClick={() => polozObciazenie(dodajSile(u, { pret: p.id, t: 0.5 }, rysowanie().sila.P, 'dol', schemat))}>Siła</Przycisk> : null}
        <Przycisk znak={ZNAK_OBCIAZENIA.temperatura} onClick={() => polozObciazenie(dodajTemperature(u, [p.id, ...prety.slice(1).map((q) => q.id)], ogladanySchemat(u)))}>Temperatura</Przycisk>
        {jeden && !p.praca ? (['od', 'do'] as const).map((q) => <Przycisk key={q} znak={ZnakPrzegubu} aria-pressed={maPrzegub(p, q)} onClick={() => zmienUklad((v) => przelaczPrzegub(v, p.id, q))}>Przegub przy {p[q]}</Przycisk>) : null}
        <Przycisk znak={Trash2} onClick={usunZaznaczone}>{jeden ? 'Usuń pręt' : 'Usuń pręty'}</Przycisk>
      </Przyciski>
    </Grupa>
  );
}

const NAZWA_OBCIAZENIA: Record<ObciazenieUkladu['rodzaj'], string> = {
  sila: 'Siła', silaWezla: 'Siła', liniowe: 'Obciążenie', moment: 'Moment', momentWezla: 'Moment', skrecajacy: 'Skręcanie', skrecajace_liniowe: 'Skręcanie', pojazd: 'Pojazd', temperatura: 'Temperatura', osiadanie: 'Osiadanie',
};
const NAZW_PRETOW_NAJWYZEJ = 4;
const ilePretow = (u: Uklad, prety: readonly string[]): string => (prety.length === u.prety.length ? 'wszystkie pręty' : prety.length > NAZW_PRETOW_NAJWYZEJ ? `${prety.length} ${odmiana(prety.length, 'pręt', 'pręty', 'prętów')}` : `pręty ${prety.join(', ')}`);
const gdzieLezy = (u: Uklad, o: ObciazenieUkladu): string => ('wezel' in o ? `węzeł ${o.wezel}` : o.prety.length === 1 ? nazwaPreta(u, pret(u, o.prety[0]!)).toLowerCase().replace(/ .*/, ` ${o.prety[0]}`) : ilePretow(u, o.prety));

function Obciazenie({ u, o, zwiezle }: { u: Uklad; o: ObciazenieUkladu; zwiezle: boolean }) {
  const strop = stropObciazeniaRamy(o);

  if (strop) return <Grupa nazwa={strop.nazwa}><StropRygla key={strop.id} u={u} strop={strop} wskazane={o} gdzie={gdzieLezy(u, o)} /></Grupa>;
  const zmien = (f: (q: ObciazenieUkladu) => ObciazenieUkladu) => (s: Uklad) => zmienObciazenie(s, o.id, f);
  const L = 'prety' in o ? o.prety.reduce((s, id) => s + dlugosc(u, pret(u, id)), 0) : 0;
  const od = 'prety' in o ? pret(u, o.prety[0]!).od : '';
  const naPochylym = o.rodzaj === 'liniowe' && o.prety.some((id) => pochyly(u, pret(u, id))) && ['dol', 'gora'].includes(ktoryKierunek(u, o) ?? '');
  return (
    <Grupa nazwa={`${NAZWA_OBCIAZENIA[o.rodzaj]}, ${gdzieLezy(u, o)}`}>
      {'P' in o ? <PoleUkladu nazwa="Wartość" jednostka="kN" krok={1} wartosc={o.P} zmien={(s, v) => { ustaw({ sila: { ...rysowanie().sila, P: v } }); return zmien((q) => ({ ...q, P: v }) as ObciazenieUkladu)(s); }} /> : null}
      {'M' in o ? <PoleUkladu nazwa="Wartość" jednostka="kNm" krok={1} wartosc={o.M} zmien={(s, v) => { ustaw({ moment: v }); return zmien((q) => ({ ...q, M: v }) as ObciazenieUkladu)(s); }} /> : null}
      {o.rodzaj === 'liniowe' ? (
        <>
          <PoleUkladu nazwa={zwiezle ? 'Wartość' : 'Na początku'} jednostka="kN/m" krok={1} wartosc={o.q1} zmien={(s, v) => { ustaw({ rozlozone: { ...rysowanie().rozlozone, q: v } }); return zmien((q) => ({ ...q, q1: v, ...(o.q1 === o.q2 && { q2: v }) }) as ObciazenieUkladu)(s); }} />
          {zwiezle ? null : <><PoleUkladu nazwa="Na końcu" jednostka="kN/m" krok={1} wartosc={o.q2} zmien={(s, v) => zmien((q) => ({ ...q, q2: v }) as ObciazenieUkladu)(s)} />
          <PoleUkladu nazwa={`Od ${od}`} jednostka="m" wartosc={o.x1} min={0} max={o.x2 - 0.05} zmien={(s, v) => zmien((q) => ({ ...q, x1: v }) as ObciazenieUkladu)(s)} />
          <PoleUkladu nazwa="Do" jednostka="m" wartosc={o.x2} min={o.x1 + 0.05} max={L} zmien={(s, v) => zmien((q) => ({ ...q, x2: Math.min(v, L) }) as ObciazenieUkladu)(s)} /></>}
        </>
      ) : null}
      {'x' in o && o.rodzaj !== 'pojazd' ? <PoleUkladu nazwa={`Od ${od}`} jednostka="m" wartosc={o.x} min={0} max={L} zmien={(s, v) => zmien((q) => ({ ...q, x: v }) as ObciazenieUkladu)(s)} /> : null}
      {maKierunek(o) ? <Kierunek wartosc={ktoryKierunek(u, o)} onZmiana={(k) => zmienUklad(zmien((q) => (maKierunek(q) ? wKierunku(u, q, k) : q)))} /> : null}
      {naPochylym && o.rodzaj === 'liniowe' ? <ZaznacznikUkladu nazwa="Na metr rzutu, jak śnieg" wartosc={o.naRzut ?? false} onZmiana={(naRzut) => zmienUklad(zmien(({ ...q }) => { if ('naRzut' in q) delete q.naRzut; return { ...q, ...(naRzut && { naRzut }) } as ObciazenieUkladu; }))} /> : null}
      {o.rodzaj === 'temperatura' ? <PolaTemperatury u={u} o={o} /> : null}
      {o.rodzaj === 'osiadanie' ? <PolaOsiadania key={o.id} u={u} o={o} /> : null}
      <UwagiObciazenia u={u} id={o.id} />
      {zwiezle ? null : <SchematObciazenia u={u} o={o} />}
      <Przyciski><Przycisk znak={Trash2} onClick={usunZaznaczone}>Usuń</Przycisk></Przyciski>
    </Grupa>
  );
}

// ---------------------------------------------------------------- dane całej konstrukcji

function DaneKonstrukcji() {
  const u = useUklad((s) => s.uklad)!;
  const otwarte = useRysowanie((s) => s.otwarte);
  const co = usePokaz(u);
  if (u.prety.length === 0) return null;
  const typy = typyPretow(u);
  // Przy jednym schemacie na liście stoją tylko jego obciążenia, tak jak na rysunku.
  const { obciazenia } = co === 'obwiednia' ? u : naRysunku(u, co);
  const otworz = (id: NonNullable<typeof otwarte>) => (o: boolean) => ustaw({ otwarte: o ? id : null });
  return (
    <>
      <div>
        <Wiersz znak={ZNAK_GRUPY.przekroj} nazwa="Kształt" streszczenie={typy.length === 1 ? nazwaKsztaltuPreta(typy[0]!) : `${typy.length} typy`} klawisz="K" otwarty={otwarte === 'ksztalt'} onZmiana={otworz('ksztalt')}><Typy u={u} typy={typy} /></Wiersz>
        <Wiersz znak={ZnakPreta} nazwa="Pręty" streszczenie={String(u.prety.length)} klawisz="P" otwarty={otwarte === 'prety'} onZmiana={otworz('prety')}>
          <ul className={css.lista}>
            {u.prety.map((p) => <li key={p.id}><button type="button" onClick={() => zaznacz({ co: 'prety', ids: [p.id] })}><span>{nazwaPreta(u, p)}</span><span>{zJednostka(dlugosc(u, p), 'polozenie')}</span><ChevronRight size={16} aria-hidden /></button></li>)}
          </ul>
        </Wiersz>
        <Wiersz znak={ZNAK_GRUPY.obciazenia} nazwa="Obciążenia" streszczenie={`${obciazenia.length}${typeof co === 'string' && maCiezar(u) ? ' i ciężar własny' : ''}`} klawisz="O" otwarty={otwarte === 'obciazenia'} onZmiana={otworz('obciazenia')}>
          <ZaznacznikUkladu nazwa="Ciężar własny" wartosc={maCiezar(u)} onZmiana={(tak) => zmienUklad((q) => zCiezarem(q, tak))} />
          <ul className={css.lista}>
            {obciazenia.map((o) => <li key={o.id}><button type="button" onClick={() => pokazObciazenie(u, o.id)}><span>{nazwaZeStropu(o) ?? NAZWA_OBCIAZENIA[o.rodzaj]}, {gdzieLezy(u, o)}</span><span>{slowemWartosc(o)}</span><ChevronRight size={16} aria-hidden /></button></li>)}
          </ul>
        </Wiersz>
      </div>
      <div className={css.pod}><Przycisk znak={ZnakWGlab} onClick={() => powielWGlabIPokaz(u)}>Powiel w głąb</Przycisk></div>
    </>
  );
}

function powielWGlabIPokaz(u: Uklad): void {
  const l = linie(u, 'z');
  // Następna rama staje w takim samym odstępie jak poprzednia.
  const odstep = l.length > 1 ? l[1]! - l[0]! : 4;
  zmienUklad((q) => powielWGlab(q, odstep));
  ustaw({ zaznaczone: null, narzedzie: null, plaszczyzna: null });
  patrz('start');
}

/** Wymiary typu zmieniają się w każdym pręcie, który go ma. */
function Typy({ u, typy }: { u: Uklad; typy: readonly PrzekrojUkladu[] }) {
  return typy.map((t, i) => {
    const ile = u.prety.filter((p) => p.przekroj === t.id).length;
    return (
      <fieldset key={t.id} className={css.typ}>
        <legend>{typy.length > 1 ? `Typ ${i + 1}, prętów ${ile}` : `Wszystkie pręty`}</legend>
        {t.rodzaj === 'ksztalt' && t.ksztalt.ksztalt === 'prostokat' ? (
          <>
            <PoleUkladu nazwa="Szerokość" jednostka="mm" krok={10} miejsca={0} min={50} max={3000} wartosc={t.ksztalt.b} zmien={(q, b) => zmienTyp(q, t.id, { ...t.ksztalt, b } as Przekroj)} />
            <PoleUkladu nazwa="Wysokość" jednostka="mm" krok={10} miejsca={0} min={50} max={5000} wartosc={t.ksztalt.h} zmien={(q, h) => zmienTyp(q, t.id, { ...t.ksztalt, h } as Przekroj)} />
          </>
        ) : <p>{nazwaKsztaltuPreta(t)}</p>}
      </fieldset>
    );
  });
}
