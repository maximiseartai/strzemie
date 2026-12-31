/**
 * Belka 3D wielokrotnego użytku. Wszystko dostaje przez propsy, więc ten sam widok pokazuje belkę
 * pod obecnym obciążeniem i kolejne kroki próby do zniszczenia.
 */
import { type KeyboardEvent, type ReactNode, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Maximize, RotateCw } from 'lucide-react';
import { Vector3 } from 'three';
import { obrotBelki, type Analiza, type AnalizaPozarowa, type Model, type PolaStanu, type StanPrzekroju, type UkladZmienny } from '@strzemie/silnik';
import { zJednostka } from '../format.ts';
import type { Pokaz } from '../stan/pokaz.ts';
import { coWiadomoO, mniejRuchu } from '../stan/zniszczenie.ts';
import { useWidok, type IdMapy, type Zaznaczenie } from '../stan/widok.ts';
import { wytrzymalosciStanu, type Wytrzymalosci } from '../stan/wytrzymalosci.ts';
import { Przycisk } from '../ui/index.tsx';
import { ZnakWykresow } from '../ui/znaki.tsx';
import { gest } from '../ui/gest.ts';
import { katObciazenia, maKierunek, pochylenieObciazenia, ugiecieWypadkowe } from '@strzemie/edycja/kierunki';
import type { ReakcjaPodpory } from '../wykresy/reakcje.ts';
import { Etykiety, type Etykieta } from './Etykiety.tsx';
import { WIDOKI_KAMERY, type IdWidoku, type Zaslonieta } from './kadr.ts';
import { Legenda } from './Legenda.tsx';
import { NAZWA_MAPY, opisSkali, skalaBetonu, skalaPrzekroju, skalaStali } from './mapy.ts';
import { nowyMost, type Most, type KoniecRuchu } from './most.ts';
import { DymekSceny, miejsceUchwytu, UchwytPrzekroju } from './Nakladki.tsx';
import { rosnaceObciazenie, rozstawWyposazenie, wysokoscPodpor, type MiejsceEtykiety, type Wyposazenie } from './obciazenia.ts';
import { miejsceObciazenia, napisPodpory, napisPrzegubu, opisz, podsumowanie, type Kontekst } from './opis.ts';
import { polaRuchu, utworzPola, WYCHYLENIE } from './pola.ts';
import { polozenieElementu } from './przesuwanie.ts';
import { rysyBelki, type Rysa } from './rysy.ts';
import css from './scena.module.css';
import { BEZ_CIECIA, utworzZasoby, type Zasoby } from './shadery.ts';
import { UchwytKata, zawin } from './UchwytKata.tsx';
import { useMysz, type Kursor } from './useMysz.ts';
import { naBelce, type Cel, type Strzemiona, type Wskazanie } from './wskazanie.ts';
import { osieStrzemienia, POZA_STREFAMI, typyStrzemion, zbrojeniePolek } from './zbrojenie.ts';
import { najwiekszaNaBelce, pelnaSkala, podpisyWykresu, wykresPol, type WielkoscNaBelce } from './wykres.ts';
import { WartosciObciazen } from './WartosciObciazen.tsx';
import { Zawartosc } from './Zawartosc.tsx';
import type { ZmianaNaOczach } from './ZbrojenieWZmianie.tsx';
import { wymagane } from '@strzemie/silnik/krotki';

export interface PropsBryly {
  model: Model;
  pola: PolaStanu;
  mapa: IdMapy;
  /** Pożar, z którego mapa temperatury bierze kolory. Chwilę wybiera suwak w panelu przekroju. */
  ogien?: AnalizaPozarowa | null;
  /** Wytężenie wzdłuż belki, 1 = cała nośność. Potrzebne mapie wytężenia. */
  wytezenie?: Pick<Analiza, 'x' | 'wytezenia'> | null;
  /** Ile razy powiększyć ugięcie. 1 = prawdziwa skala. */
  skalaUgiecia: number;
  /** Ile razy powiększyć skręcenie. */
  skalaSkretu?: number;
  /** Domyślnie te, które ta belka dostała w ostatniej próbie. */
  rysy?: readonly Rysa[];
  /** Nieprzezroczysty beton, jak w laboratorium. Bez tego przez belkę widać pręty i kolory mapy. */
  pelny?: boolean;
  /** Pękająca belka. Chwycenie obrazu zatrzymuje pokaz. */
  pokaz?: Pokaz | null;
  /** Odległość od spodu belki do podłogi, m. Podaje się ją tylko wtedy, gdy belka ugnie się przed pęknięciem poniżej zwykłej podłogi. */
  podloga?: number | undefined;
  /** Miejsce przekroju, m. */
  x: number;
  /** Czy odciąć część belki na prawo od `x`. */
  przeciety: boolean;
  /** Rozkład naprężeń w `x`, widoczny na powierzchni cięcia. */
  przekroj: StanPrzekroju | null;
  reakcje?: readonly ReakcjaPodpory[];
  /** Wytrzymałości, do których odnoszą się kolory i procenty w dymku. Domyślnie charakterystyczne. */
  wytrzymalosci?: Wytrzymalosci;
  zaznaczenie?: Zaznaczenie | null;
  /** Kursor wskazuje miejsce na belce. null = zjechał z belki. Nie działa w trakcie cięcia. */
  onWskazX?: (x: number | null) => void;
  /** Użytkownik wybrał miejsce przekroju: kliknął w belkę albo przesunął płaszczyznę. */
  onX?: (x: number) => void;
  /** Zamiast oglądać przekrój, użytkownik wskazuje miejsce na belce. `koniec` = zatwierdził. */
  onWybor?: ((x: number, koniec: boolean) => void) | undefined;
  /** Kliknięto element albo puste miejsce. */
  onZaznacz?: (z: Zaznaczenie | null) => void;
  /** Klawiatura stanęła na elemencie. */
  onFokus?: (z: Zaznaczenie) => void;
  /** Przeciąganie obciążenia lub podpory. Bez tego propsa stoją w miejscu. */
  onPrzesun?: (z: Zaznaczenie, x: number, koniec: KoniecRuchu) => void;
  /** Klawisz G: nowy przegub w miejscu przekroju. */
  onPrzegub?: ((x: number) => void) | undefined;
  /** Obracanie obciążenia wokół belki. Bez tego propsa zaznaczone obciążenie nie ma uchwytu. */
  onKat?: ((id: string, kat: number, koniec: 'nie' | 'tak' | 'odwolaj') => void) | undefined;
  /** Moment albo siła poprzeczna rysowane wprost na belce. */
  wykres?: WielkoscNaBelce | null;
  /** Trwa zmiana belki, więc skala wykresu stoi i widać, czy rośnie on, czy maleje. */
  wRuchu?: boolean;
  /** Czy belka zgina się też w bok. */
  dwaKierunki?: boolean;
  /** Obciążenia rosną razem z pokazem: długość strzałek i liczby przy nich są takie jak w tej chwili próby, a nie jak w projekcie. */
  rosnace?: boolean;
  /** Belka, która nie stoi. Zamiast ugięcia pokazuje, dokąd pojedzie. */
  mechanizm?: UkladZmienny | null;
  /** Pasek pod belką zamiast legendy. */
  pasek?: ReactNode;
  /** Prośba, żeby spojrzeć z tej strony. Po jej spełnieniu bryła woła `onSpojrzenie`. */
  patrz?: IdWidoku | null;
  onSpojrzenie?: () => void;
  /** Strona, z której teraz patrzymy. null = ktoś obrócił belkę po swojemu. */
  onKierunek?: (kierunek: IdWidoku | null) => void;
  /** Narysowała się pierwsza klatka albo wiadomo, że obrazu nie będzie. */
  onGotowa?: (() => void) | undefined;
  /** Kliknięto legendę. Bez tego propsa legenda tylko objaśnia kolory. */
  onLegenda?: () => void;
  /** Obwódka przekroju w `x`. Domyślnie widać ją zawsze, gdy można obejrzeć przekrój. */
  zRamka?: boolean;
  /** Paski leżące na obrazie. Kamera odsuwa od nich belkę. */
  zaslonieta?: Zaslonieta;
  zmianaZbrojenia?: ZmianaNaOczach | null;
  nazwa?: string;
  bezNapisow?: boolean;
  spokojna?: boolean;
  bezObciazen?: boolean;
  koniecObciazenia?: number | undefined;
}

const NIC_NIE_ZASLANIA: Zaslonieta = { prawo: 0, dol: 0 };
/** Próba ma pasek zawsze. */
export const Z_PASKIEM: Zaslonieta = { prawo: 0, dol: 0, pasek: true };
const nic = () => {};

const OBROT_KLAWISZEM = Math.PI / 24;
/** Logarytm: trochę ponad szóstą część bliżej. */
const KROK_PRZYBLIZENIA = 0.16;
const BEZ_REAKCJI: readonly ReakcjaPodpory[] = [];
/** W pytaniu „gdzie pęknie?” strzałka przesuwa obwódkę o tyle, m. */
const KROK_WYBORU = 0.1;
const KROK_PRZEKROJU = 0.05;

function maWebGl(): boolean {
  const kontekst = document.createElement('canvas').getContext('webgl2');
  kontekst?.getExtension('WEBGL_lose_context')?.loseContext();
  return kontekst !== null;
}

export function Bryla(props: PropsBryly) {
  const [dziala, ustawDziala] = useState(maWebGl);
  const { onGotowa } = props;
  useEffect(() => { if (!dziala) onGotowa?.(); }, [dziala, onGotowa]);
  if (!dziala) {
    return (
      <div className={css.bryla}>
        <div className={css.komunikat}>
          <h2>Obraz 3D jest niedostępny</h2>
          <p>Przeglądarka nie udostępnia karty graficznej (WebGL 2). Te same wyniki są na wykresach.</p>
          <Przycisk znak={ZnakWykresow} wariant="glowny" onClick={() => useWidok.setState({ widok: 'wykresy' })}>Pokaż wykresy</Przycisk>
          <Przycisk znak={RotateCw} onClick={() => ustawDziala(maWebGl())}>Spróbuj ponownie</Przycisk>
        </div>
      </div>
    );
  }
  return <Obraz {...props} onUtrata={() => ustawDziala(false)} />;
}

function Obraz({
  model, pola, mapa, ogien = null, wytezenie = null, skalaUgiecia, skalaSkretu = 1, rysy: podaneRysy, pelny = false, pokaz = null, podloga: podanaPodloga, x, przeciety, przekroj,
  reakcje = BEZ_REAKCJI, wytrzymalosci, zaznaczenie = null,
  onWskazX, onX, onWybor, onZaznacz, onFokus = nic, onPrzesun, onPrzegub, onKat, wykres = null, wRuchu = false, dwaKierunki = false, rosnace = false, mechanizm = null, pasek, patrz = null, onSpojrzenie = nic, onKierunek = nic, onGotowa = nic, onLegenda, zRamka = onX !== undefined || onWybor !== undefined, zaslonieta = NIC_NIE_ZASLANIA, zmianaZbrojenia = null, nazwa = 'Belka w trzech wymiarach', bezNapisow = false, spokojna = false, bezObciazen = false, koniecObciazenia, onUtrata,
}: PropsBryly & { onUtrata: () => void }) {
  const plotno = useRef<HTMLDivElement>(null);
  useEffect(() => gest(plotno.current), []);
  const idOpisu = useId();
  const [most] = useState(nowyMost);
  const ustawKamere = useCallback((widok: IdWidoku) => most.sterowanie?.ustawWidok(widok), [most]);
  const [tylkoCzesc, ustawTylkoCzesc] = useState(false);
  useLayoutEffect(() => { Object.assign(most, { naCzesc: ustawTylkoCzesc, naKierunek: onKierunek }); }, [most, onKierunek]);
  useEffect(() => {
    const klatka = () => {
      most.nakladki.delete(klatka);
      onGotowa();
    };
    most.nakladki.add(klatka);
    return () => { most.nakladki.delete(klatka); };
  }, [most, onGotowa]);
  // Kto w pytaniu „gdzie pęknie?” podszedł do jednego miejsca, samo pęknięcie i tak ma zobaczyć w całości.
  useEffect(() => { if (pokaz) most.sterowanie?.calosc(); }, [pokaz, most]);
  // Prośba może przyjść razem z powrotem do bryły, zanim powstanie obraz, więc spełnia ją dopiero klatka.
  useEffect(() => {
    if (!patrz) return;
    const spojrz = () => {
      most.nakladki.delete(spojrz);
      ustawKamere(patrz);
      onSpojrzenie();
    };
    most.nakladki.add(spojrz);
    most.odswiez();
    return () => { most.nakladki.delete(spojrz); };
  }, [patrz, most, ustawKamere, onSpojrzenie]);
  const [zasoby] = useState(utworzZasoby);
  useEffect(() => () => zasoby.zwolnij(), [zasoby]);
  const [wskazanie, ustawWskazanie] = useState<{ w: Wskazanie; kursor: Kursor; ciagniety: boolean } | null>(null);

  const f = useMemo(() => wytrzymalosci ?? wytrzymalosciStanu(model, 'teraz'), [wytrzymalosci, model]);
  const skala = useMemo(() => skalaPrzekroju(mapa, model), [mapa, model]);
  const podloga = podanaPodloga ?? wysokoscPodpor(model);
  const naBelce = przeciety || pelny ? null : wykres;
  const skalaWykresu = useSkalaWykresu(naBelce && najwiekszaNaBelce(pola, naBelce), naBelce, wRuchu);
  const daneWykresu = useMemo(() => naBelce && wykresPol(pola, naBelce, skalaWykresu, podloga), [pola, naBelce, skalaWykresu, podloga]);
  const { dane, przekracza } = useMemo(() => {
    const wartosci = mapa === 'ugiecie' ? ugiecieWypadkowe(pola) : mapa === 'rysy' ? pola.rysa : null;
    const granica = skala?.gora ?? 1;
    const udzial = mapa === 'wytezenie' ? wytezenie && { x: wytezenie.x, czescGranicy: wytezenie.wytezenia.miarodajne } : wartosci && { x: pola.x, czescGranicy: wartosci.map((v) => Math.abs(v) / granica) };
    return { dane: mechanizm ? polaRuchu(model, mechanizm, WYCHYLENIE * podloga) : utworzPola(model, pola, udzial, daneWykresu), przekracza: udzial?.czescGranicy.some((v) => v > 1) ?? false };
  }, [model, pola, wytezenie, mapa, skala, daneWykresu, mechanizm, podloga]);

  const { zbrojenie, przekroj: ksztalt } = model.projekt;
  const { strzemiona, narysowane } = useMemo(() => {
    let odNumeru = 0;
    const srodnikow = typyStrzemion(model).map((typ): Strzemiona => {
      const s = { ...typ, odNumeru, osie: osieStrzemienia(model, typ.srednica, typ.ramiona) };
      odNumeru += typ.x.length;
      return s;
    });
    // Zbrojenie półek tylko rysujemy. Wskazać można strefę strzemion, a ono do żadnej nie należy.
    const polek = zbrojeniePolek(model);
    return { strzemiona: srodnikow, narysowane: polek ? [...srodnikow, { ...polek, odNumeru: POZA_STREFAMI }] : srodnikow };
    // Strzemiona zależą tylko od zbrojenia i kształtu, a model zmienia się przy każdym ruchu obciążenia.
  }, [zbrojenie, ksztalt, model.projekt.belka.dlugosc]);
  const rysy = useMemo(() => podaneRysy ?? rysyBelki(model, null), [podaneRysy, model]);
  const wyposazenie = useMemo(() => rozstawWyposazenie(bezObciazen ? { ...model, projekt: { ...model.projekt, obciazenia: [] } } : model, podloga), [model, podloga, bezObciazen]);
  const wProbie = useMemo(() => (rosnace && pokaz ? rosnaceObciazenie(model, podloga, pokaz, koniecObciazenia) : null), [rosnace, model, podloga, pokaz, koniecObciazenia]);

  useWyroznienie(most, zasoby, model, wyposazenie, wskazanie?.w ?? null, zaznaczenie);

  const ciecie = przeciety ? x : BEZ_CIECIA;
  const cel = useMemo<Cel>(
    // W próbie nic nie robi się z samą strzałką, a jej pełna długość nie jest tą, którą widać.
    () => ({ model, obraz: most.obraz, ciecie, strzemiona, elementy: rosnace ? [] : wyposazenie.elementy }),
    [model, most, ciecie, strzemiona, wyposazenie, rosnace],
  );
  /** Naciśnięcie, które zatrzymało pokaz, nie jest już kliknięciem w belkę. */
  const zatrzymanie = useRef(false);

  useMysz(plotno, {
    most, cel,
    onWskaz(w, kursor, ciagniety) {
      ustawWskazanie(w && { w, kursor, ciagniety });
      // Przy przecięciu położenie kursora nie może ruszać płaszczyzny, bo uciekałaby spod niego.
      if (!przeciety) onWskazX?.(w && w.rodzaj !== 'element' ? w.x : null);
    },
    onKlik(w) {
      if (zatrzymanie.current) return;
      if (w && w.rodzaj !== 'element' && !przeciety) onX?.(w.x);
      const { prety, strzemiona: strefy } = zbrojenie;
      onZaznacz?.(
        w?.rodzaj === 'element' ? w.zaznaczenie
          : w?.rodzaj === 'pret' ? { rodzaj: 'prety', id: wymagane(prety[w.grupa], 'pręt').id }
            : w?.rodzaj === 'strzemie' ? { rodzaj: 'strzemiona', id: wymagane(strefy[w.strefa], 'strefa').id } : null,
      );
    },
    onDwuklikObok: () => most.sterowanie?.calosc(),
    onPrzesun: onPrzesun ?? null, onWybor: onWybor ?? null,
  });

  const kontekst: Kontekst = { model, pola, dane, mapa, wytezenie, przekroj: przeciety ? przekroj : null, reakcje, wytrzymalosci: f, ogien };
  const w = wskazanie && istnieje(wskazanie.w, model) ? wskazanie.w : null;
  // Pełny beton nie ma kolorów, a w pytaniu dymek podpowiadałby odpowiedź.
  const opis = w && w.rodzaj !== 'element' && !pelny ? opisz(w, kontekst) : null;
  const etykiety = zlozEtykiety(cel, wyposazenie, reakcje, w?.rodzaj === 'element' ? w.zaznaczenie : null, zaznaczenie, wskazanie?.ciagniety ?? false);
  // Po przecięciu naprężenia na powierzchni cięcia objaśnia rysunek przekroju obok, więc druga legenda nie jest potrzebna.
  const wyniki = useMemo(() => (naBelce && daneWykresu ? podpisyWykresu(cel, pola, naBelce, daneWykresu) : []), [cel, pola, naBelce, daneWykresu]);
  const obracane = onKat && zaznaczenie?.rodzaj === 'obciazenie' && !przeciety && !pelny ? wyposazenie.obracane.find((q) => q.id === zaznaczenie.id) : undefined;
  const obciazenie = obracane && model.projekt.obciazenia.find((o) => o.id === obracane.id);
  const legenda = skala ?? (mapa === 'betonNaprezenia' ? skalaBetonu(f) : mapa === 'stalNaprezenia' ? skalaStali(f) : null);

  const obroc = (z: Zaznaczenie, krok: number, koniec: boolean) => {
    const o = model.projekt.obciazenia.find((q) => q.id === z.id);
    // Siła dokładnie wzdłuż belki nie ma kąta, o który można by ją obrócić.
    if (!o || !maKierunek(o) || o.rodzaj === 'moment' || Math.abs(pochylenieObciazenia(o)) === 90) return;
    onKat?.(z.id, zawin(katObciazenia(o) + krok), koniec ? 'tak' : 'nie');
  };
  const naKlawisz = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = most.sterowanie;
    if (e.target !== plotno.current || !k) return;
    if (e.key === ' ' && pokaz) {
      e.preventDefault();
      if (pokaz.gra) pokaz.stoj();
      else if (!mniejRuchu()) pokaz.graj();
      return;
    }
    if (e.key.toLowerCase() === 'g' && onPrzegub) {
      e.preventDefault();
      onPrzegub(x);
      return;
    }
    const widok = WIDOKI_KAMERY.find((q) => q.klawisz === e.key);
    if (widok) {
      k.ustawWidok(widok.id);
      return;
    }
    const ruchy: Record<string, () => void> = {
      ArrowLeft: () => k.obroc(-OBROT_KLAWISZEM, 0),
      ArrowRight: () => k.obroc(OBROT_KLAWISZEM, 0),
      ArrowUp: () => k.obroc(0, OBROT_KLAWISZEM),
      ArrowDown: () => k.obroc(0, -OBROT_KLAWISZEM),
      '+': () => k.przybliz(KROK_PRZYBLIZENIA),
      '=': () => k.przybliz(KROK_PRZYBLIZENIA),
      '-': () => k.przybliz(-KROK_PRZYBLIZENIA),
    };
    const ruch = ruchy[e.key];
    if (!ruch) return;
    e.preventDefault();
    ruch();
  };

  return (
    <div className={css.bryla} onKeyDown={naKlawisz}>
      <div
        ref={plotno} className={css.plotno} tabIndex={0} role="group" aria-label={nazwa} aria-describedby={idOpisu}
        onPointerDownCapture={() => {
          zatrzymanie.current = pokaz?.gra ?? false;
          pokaz?.stoj();
        }}
      >
        <Canvas
          frameloop="demand" flat dpr={[1, 2]} gl={{ antialias: true, alpha: true }}
          onCreated={({ gl, scene, camera }) => {
            gl.domElement.addEventListener('webglcontextlost', () => { if (gl.domElement.isConnected) onUtrata(); });
            // Dostęp dla pomiarów wydajności, tak jak `strzemie` w main.tsx.
            if (import.meta.env.DEV) Object.assign(window, { scena3d: { gl, scene, camera, most, coWiadomoO } });
          }}
        >
          <Zawartosc
            most={most} zasoby={zasoby} model={model} dane={dane} strzemiona={narysowane} wyposazenie={wyposazenie} rosnaceObciazenie={wProbie} mapa={mapa} ogien={ogien}
            skala={mechanizm ? 1 : skalaUgiecia} mechanizm={mechanizm !== null} skalaSkretu={skalaSkretu} rysy={rysy} pelny={pelny} pokaz={pokaz} podloga={podloga} x={x} przeciety={przeciety} przekroj={przeciety ? przekroj : null} wytrzymalosci={f} zRamka={zRamka} zaslonieta={zaslonieta} zmianaZbrojenia={zmianaZbrojenia} spokojna={spokojna}
            wykres={daneWykresu ? (dwaKierunki ? 'obie' : 'pion') : null} dwaKierunki={dwaKierunki}
          />
        </Canvas>
      </div>
      <p id={idOpisu} className="tylko-czytnik">
        {podsumowanie(kontekst)} {opisSkali(skalaUgiecia, skalaSkretu)}. Położenie rys jest schematyczne. Strzałki obracają belkę, plus i minus przybliżają, cyfry od 0 do 3 zmieniają widok.
      </p>
      {bezNapisow ? null : wProbie ? <WartosciObciazen most={most} cel={cel} obciazenie={wProbie} /> : <Etykiety most={most} etykiety={etykiety} L={model.projekt.belka.dlugosc} onFokus={onFokus} onOtworz={(z) => onZaznacz?.(z)} onPrzesun={onPrzesun ?? null} onObroc={onKat ? obroc : null} wyniki={wyniki} uchwyt={() => (onX ? miejsceUchwytu(most, cel, x) : null)} zaslonieta={zaslonieta} />}
      {obracane && obciazenie ? (
        <UchwytKata
          key={obracane.id} most={most} cel={cel} obracane={obracane} kat={katObciazenia(obciazenie)} obrot={obrotBelki(model.projekt)} nazwa={obciazenie.nazwa || 'Obciążenie'}
          onKat={(kat) => onKat?.(obracane.id, kat, 'nie')} onKoniec={(kat) => onKat?.(obracane.id, kat, 'tak')} onOdwolaj={() => onKat?.(obracane.id, katObciazenia(obciazenie), 'odwolaj')}
        />
      ) : null}
      {onWybor ? (
        <UchwytPrzekroju most={most} cel={cel} x={x} krok={KROK_WYBORU} nazwa="Miejsce pęknięcia" onX={(v) => onWybor(v, false)} onWybor={(v) => onWybor(v, true)} />
      ) : onX && !pokaz ? <UchwytPrzekroju most={most} cel={cel} x={x} krok={KROK_PRZEKROJU} nazwa="Miejsce przekroju" onX={onX} /> : null}
      <div className={css.dol} data-pasek={pasek ? '' : undefined} data-w-reku={zaslonieta.wReku || undefined} style={{ left: zaslonieta.lewo ?? 0, right: zaslonieta.prawo, bottom: zaslonieta.dol }}>
        {pasek ?? (legenda ? <Legenda nazwa={NAZWA_MAPY[mapa]} skala={legenda} znacznik={opis?.znacznik ?? null} przekracza={legenda !== skala || przekracza} onKlik={onLegenda} /> : null)}
      </div>
      {tylkoCzesc ? (
        <div className={css.calosc} data-w-reku={zaslonieta.wReku || undefined} style={{ right: zaslonieta.prawo }}>
          <Przycisk znak={Maximize} onClick={() => most.sterowanie?.calosc()}>Cała belka</Przycisk>
        </div>
      ) : null}
      {opis && wskazanie ? <DymekSceny opis={opis} kursor={wskazanie.kursor} /> : null}
    </div>
  );
}

/** Skala wykresu zmienia się dopiero po puszczeniu albo gdy wykres przestaje się mieścić. Inaczej większe obciążenie mogłoby wyglądać na mniejsze. */
function useSkalaWykresu(max: number | null, wielkosc: WielkoscNaBelce | null, wRuchu: boolean): number {
  const poprzednia = useRef<{ wielkosc: WielkoscNaBelce | null; skala: number } | null>(null);
  return useMemo(() => {
    const p = poprzednia.current;
    const teraz = p && wRuchu && p.wielkosc === wielkosc && (max ?? 0) <= p.skala ? p : { wielkosc, skala: pelnaSkala(max ?? 0) };

    poprzednia.current = teraz;

    return teraz.skala;
  }, [max, wielkosc, wRuchu]);
}

/** W spoczynku widać same wartości obciążeń. Nazwa dochodzi po wskazaniu, miejsce w trakcie przesuwania. */
function zlozEtykiety(
  cel: Cel, { elementy, etykiety }: Wyposazenie, reakcje: readonly ReakcjaPodpory[], wskazany: Zaznaczenie | null, zaznaczony: Zaznaczenie | null, ciagniety: boolean,
): Etykieta[] {
  const { projekt } = cel.model;
  const ten = (z: Zaznaczenie, q: Zaznaczenie | null) => q?.rodzaj === z.rodzaj && q.id === z.id;
  const zlozona = (i: number, tekst: (wskazana: boolean) => string, miejsca: readonly MiejsceEtykiety[], opis: string, cicha: boolean, ku?: Vector3): Etykieta => {
    const e = wymagane(elementy[i], 'element');
    const z = e.zaznaczenie;
    const wskazana = ten(z, wskazany);
    return {
      element: i, z, tekst: tekst(wskazana), miejsca: () => miejsca.map((m) => ({ ...m, punkt: naBelce(cel, e, m.punkt) })),
      lezy: () => z.rodzaj === 'podpora' || (cel.obraz.rozpad?.trzymaSie(e.kx ?? wymagane(miejsca[0], 'miejsce podpisu').punkt.x) ?? true), x: polozenieElementu(projekt, z) ?? 0, opis, aktywna: wskazana || ten(z, zaznaczony), cicha, ku,
    };
  };
  const obciazenia = etykiety.flatMap((q) => {
    const o = projekt.obciazenia.find((v) => v.id === wymagane(elementy[q.element], 'element').zaznaczenie.id);
    if (!o) return [];
    const nazwa = o.nazwa || 'Obciążenie';
    return zlozona(q.element, (wskazana) => (!wskazana ? q.tekst : ciagniety ? `${q.tekst}, ${miejsceObciazenia(o)}` : `${nazwa}, ${q.tekst}`), q.miejsca, `${nazwa}, położenie`, false, q.ku);
  });
  const podpory = elementy.flatMap((e, i) => {
    if (e.zaznaczenie.rodzaj !== 'podpora') return [];
    const { id } = e.zaznaczenie;
    const najnizej = e.punkty.reduce((a, p) => (p.y < a.y || (p.y === a.y && p.z > a.z) ? p : a));
    const srodek = new Vector3(e.kx ?? najnizej.x, najnizej.y, najnizej.z);
    const napis = (wskazana: boolean) => (wskazana && ciagniety ? `Podpora ${id}, x ${zJednostka(e.kx ?? 0, 'polozenie')}` : napisPodpory(id, reakcje));
    return zlozona(i, napis, [{ punkt: srodek, strona: 'pod' }], `Podpora ${id}, położenie`, true);
  });
  const przeguby = elementy.flatMap((e, i) => {
    const g = e.zaznaczenie.rodzaj === 'przegub' ? projekt.belka.przeguby?.find((q) => q.id === e.zaznaczenie.id) : undefined;
    if (!g) return [];
    const najnizej = e.punkty.reduce((a, p) => (p.y < a.y ? p : a));
    const napis = (wskazana: boolean) => (wskazana && ciagniety ? `Przegub ${g.id}, x ${zJednostka(g.x, 'polozenie')}` : napisPrzegubu(g));
    return zlozona(i, napis, [{ punkt: new Vector3(g.x, Math.min(najnizej.y, 0), najnizej.z), strona: 'na' }], `Przegub ${g.id}, położenie`, true);
  });
  return [...obciazenia, ...podpory, ...przeguby];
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
    u.uElement.value.set(wymagane(nowe[4], 'nowy pręt'), wymagane(nowe[5], 'nowy pręt'));
    most.odswiez();
  }, [most, u, model, wyposazenie, w, z]);
}

/** Wskazany element mógł zniknąć po cofnięciu zmiany, zanim użytkownik ruszył myszą. */
function istnieje(w: Wskazanie, { projekt }: Model): boolean {
  switch (w.rodzaj) {
    case 'pret': return w.nr < (projekt.zbrojenie.prety[w.grupa]?.liczba ?? 0);
    case 'strzemie': return w.strefa < projekt.zbrojenie.strzemiona.length;
    case 'beton': return w.x <= projekt.belka.dlugosc;
    case 'element': return polozenieElementu(projekt, w.zaznaczenie) !== null;
    default: return w satisfies never;
  }
}
