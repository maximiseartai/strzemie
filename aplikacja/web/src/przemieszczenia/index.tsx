/**
 * Mechanika budowli: siły wewnętrzne, przemieszczenia, metoda sił i przemieszczeń, nośność graniczna i drgania, tak jak liczy się je na mechanice budowli. Z lewej pytanie i odpowiedź, w środku konstrukcja, która naprawdę
 * się przemieszcza, a pod nią droga do wyniku krok po kroku.
 */
import { useEffect, useMemo, type ReactNode } from 'react';
import { Link2 } from 'lucide-react';
import { indeksPrzyczyny, jestPlaski, metodaSil, ocenPodstawowy, przygotujPrzemieszczenie } from '@strzemie/metody';
import { ZPaskami } from '../powloka/Paski.tsx';
import { Przycisk, Pusto, Wybor } from '../ui/index.tsx';
import { jestUkladem } from '../stan/dokument.ts';
import { useOkno } from '../ui/kursor.tsx';
import { Arkusz, type PropsMetody, type PropsWlasnychDanych } from './Arkusz.tsx';
import { Drgania } from './Drgania.tsx';
import { LiniaUgiecia } from './LiniaUgiecia.tsx';
import { LinieWplywu } from './LinieWplywu.tsx';
import { KrokiPunktu } from './KrokiPunktu.tsx';
import { KrokiSil } from './KrokiSil.tsx';
import { Macierzowa } from './Macierzowa.tsx';
import { Nosnosc } from './Nosnosc.tsx';
import { Przemieszczen } from './MetodaPrzemieszczen.tsx';
import { useMoje, usePodstawa, useStartowyPunkt, wybranyPunkt } from './obliczenia.ts';
import { OdpowiedzPunktu, OdpowiedzSil, WyborPrzyczyny } from './Odpowiedz.tsx';
import { RysunekPunktu } from './RysunekPunktu.tsx';
import { RysunekSil } from './RysunekSil.tsx';
import { LukKolowy } from './LukKolowy.tsx';
import { SilyWewnetrzne } from './SilyWewnetrzne.tsx';
import { Statecznosc } from './Statecznosc.tsx';
import type { Podstawa } from './obliczenia.ts';
import { cofnijZadanie, otworzZadanie, ponowZadanie, usePrzemieszczenia, wybierzMetode, type Metoda, type Zrodlo } from './stan.ts';
import { WypadkowaUkladu } from './WypadkowaUkladu.tsx';
import { MasaPretow } from './MasaPretow.tsx';
import { PlytaKolowaEkran } from './PlytaKolowaEkran.tsx';
import { UkladTarczSztywnych } from './UkladTarczSztywnych.tsx';
import { TwierdzeniaOWzajemnosci } from './Wzajemnosc.tsx';
import { ZLinii } from './ZLinii.tsx';
import { ZMomentow } from './ZMomentow.tsx';
import { ID_PRZYKLADOW, PRZYKLADY, zginaSieUkosnie } from './zadania.ts';
import css from './przemieszczenia.module.css';
import { klucze, wymagane } from '@strzemie/silnik/krotki';

/** Każda metoda z zajęć to jedna pozycja: nazwa na liście, ekran i część wysokości okna na rysunek. */
type OpisMetody = { nazwa: string } & ({ Ekran: (p: PropsMetody) => ReactNode; rysunek: number } | { WlasneDane: (p: PropsWlasnychDanych) => ReactNode });

const METODY: Record<Metoda, OpisMetody> = {
  wypadkowa: { nazwa: 'Wypadkowa układu sił', WlasneDane: WypadkowaUkladu },
  tarcze: { nazwa: 'Układ tarcz', WlasneDane: UkladTarczSztywnych },
  wewnetrzne: { nazwa: 'Reakcje i siły wewnętrzne', Ekran: SilyWewnetrzne, rysunek: 0.54 },
  punkt: { nazwa: 'Przemieszczenie punktu', Ekran: Punkt, rysunek: 0.5 },
  ugiecie: { nazwa: 'Linia ugięcia', Ekran: LiniaUgiecia, rysunek: 0.46 },
  luk: { nazwa: 'Łuk kołowy', WlasneDane: LukKolowy },
  // X potrzebuje pod konstrukcją miejsca na szczelinę i strzałkę.
  sily: { nazwa: 'Metoda sił', Ekran: Sily, rysunek: 0.57 },
  przemieszczenia: { nazwa: 'Metoda przemieszczeń', Ekran: Przemieszczen, rysunek: 0.54 },
  macierzowa: { nazwa: 'Metoda przemieszczeń, macierzowo', Ekran: Macierzowa, rysunek: 0.46 },
  drgania: { nazwa: 'Drgania z masami', Ekran: Drgania, rysunek: 0.42 },
  masaPretow: { nazwa: 'Drgania z masą prętów', Ekran: MasaPretow, rysunek: 0.42 },
  nosnosc: { nazwa: 'Nośność graniczna', Ekran: Nosnosc, rysunek: 0.46 },
  statecznosc: { nazwa: 'Stateczność ramy', Ekran: Statecznosc, rysunek: 0.46 },
  plytaKolowa: { nazwa: 'Płyta kołowa', WlasneDane: PlytaKolowaEkran },
  linie: { nazwa: 'Linie wpływu', Ekran: LinieWplywu, rysunek: 0.5 },
  wzajemnosc: { nazwa: 'Twierdzenia o wzajemności', Ekran: TwierdzeniaOWzajemnosci, rysunek: 0.4 },
};
const NAZWY_METOD = klucze(METODY).map((id) => ({ wartosc: id, etykieta: METODY[id].nazwa }));
const uklady = (moja: string): { wartosc: Zrodlo; etykieta: string }[] => [{ wartosc: 'moja', etykieta: moja }, ...ID_PRZYKLADOW.map((id) => ({ wartosc: id, etykieta: PRZYKLADY[id].nazwa }))];

const WLASNE_DANE_UGIECIA = { linia: ZLinii, momenty: ZMomentow } as const;

const WyborMetody = ({ metoda }: { metoda: Metoda }) => <Wybor nazwa="Metoda" wartosc={metoda} opcje={NAZWY_METOD} onZmiana={wybierzMetode} />;

export default function Przemieszczenia() {
  const { metoda, ugiecie: { znam } } = usePrzemieszczenia();
  const opis = METODY[metoda];
  const WlasneDane = 'WlasneDane' in opis ? opis.WlasneDane : metoda === 'ugiecie' && znam !== 'obciazenie' ? WLASNE_DANE_UGIECIA[znam] : null;

  useCofanie();

  if (WlasneDane) return <WlasneDane gora={{ nadWlasnymiDanymi: <section className={css.pytanie} aria-label="Zadanie"><WyborMetody metoda={metoda} /></section> }} />;

  return 'Ekran' in opis ? <MetodaUkladu metoda={metoda} {...opis} /> : null;
}

function MetodaUkladu({ metoda, Ekran, rysunek }: { metoda: Metoda } & Extract<OpisMetody, { rysunek: number }>) {
  const podstawa = usePodstawa();
  const zrodlo = usePrzemieszczenia((s) => s.zrodlo);
  const konstrukcja = jestUkladem(useMoje());
  const najwyzej = useWysokosc(rysunek);

  const gora = (
    <section className={css.pytanie} aria-label="Zadanie">
      <WyborMetody metoda={metoda} />
      <Wybor nazwa="Układ" wartosc={zrodlo} opcje={uklady(konstrukcja ? 'Moja konstrukcja' : 'Moja belka')} onZmiana={otworzZadanie} />
      <WyborPrzyczyny podstawa={podstawa} />
    </section>
  );

  const powod = powodOdmowy(podstawa);

  if (!podstawa.wynik.ok || powod !== null) {
    return (
      <ZPaskami strona srodek="dokument" kolumna={<div className={css.gora}>{gora}</div>}>
        <Pusto przyciski={<Przycisk znak={Link2} onClick={() => otworzZadanie('belka')}>Otwórz belkę na trzech podporach</Przycisk>}>{powod}</Pusto>
      </ZPaskami>
    );
  }

  return <Ekran podstawa={podstawa} wynik={podstawa.wynik} gora={{ nadArkuszemUkladu: gora }} najwyzej={najwyzej} />;
}

function powodOdmowy({ wynik, uklad }: Podstawa): string | null {
  if (!wynik.ok) return wynik.uwagi[0]?.tresc ?? 'Tego układu nie da się policzyć.';

  if (!jestPlaski(uklad)) return 'Ta konstrukcja jest przestrzenna, a zadania na tym ekranie są płaskie.';

  return zginaSieUkosnie(uklad) ? 'Ta belka jest obrócona i zgina się w dwóch płaszczyznach naraz, a zadania na tym ekranie są płaskie.' : null;
}

/** Rysunek zostawia miejsce, żeby było widać, że pod nim coś jest. */
const useWysokosc = (czesc: number) => Math.min(Math.max(useOkno().wysokosc * czesc, 260), 520);

function Punkt({ podstawa, wynik, gora, najwyzej }: PropsMetody) {
  const stan = usePrzemieszczenia();
  const startowy = useStartowyPunkt();
  const { punkt, kierunek } = useMemo(() => wybranyPunkt(wynik, stan.punkt, stan.kierunek, startowy), [wynik, stan.punkt, stan.kierunek, startowy]);
  const zadanie = useMemo(() => przygotujPrzemieszczenie(podstawa.uklad, punkt), [podstawa.uklad, punkt]);
  const nazwa = 'wezel' in punkt ? punkt.wezel : podstawa.kratownica ? punkt.pret : zadanie.ok ? zadanie.wezel : '';
  return (
    <Arkusz podstawa={podstawa} uwagi={zadanie.uwagi} gora={gora} odpowiedz={zadanie.ok ? <OdpowiedzPunktu podstawa={podstawa} zadanie={zadanie} kierunek={kierunek} nazwa={nazwa} /> : null}>
      <RysunekPunktu podstawa={podstawa} wynik={wynik} punkt={punkt} kierunek={kierunek} najwyzej={najwyzej} />
      <KrokiPunktu podstawa={podstawa} wynik={wynik} punkt={punkt} kierunek={kierunek} />
    </Arkusz>
  );
}

function Sily({ podstawa, wynik, gora, najwyzej }: PropsMetody) {
  const { zdjete, X, oznaczenia } = usePrzemieszczenia();
  const { uklad, przyczyny } = podstawa;
  const ocena = useMemo(() => (zdjete.length > 0 ? ocenPodstawowy(uklad, zdjete) : null), [uklad, zdjete]);
  const metoda = useMemo(() => (ocena && ocena.stan !== 'mechanizm' ? metodaSil(uklad, zdjete) : null), [ocena, uklad, zdjete]);
  const mechanizm = ocena?.stan === 'mechanizm' ? ocena.wynik.mechanizm : null;
  const gotowa = ocena?.stan === 'gotowy';
  const indeks = indeksPrzyczyny(oznaczenia, przyczyny.length === 1 ? wymagane(przyczyny[0], 'przyczyna') : 'sily');
  return (
    <Arkusz podstawa={podstawa} uwagi={metoda?.uwagi ?? []} gora={gora} odpowiedz={<OdpowiedzSil podstawa={podstawa} wynik={wynik} metoda={metoda} mechanizm={mechanizm} X={X} indeks={indeks} />}>
      <RysunekSil podstawa={podstawa} wynik={wynik} metoda={metoda} mechanizm={mechanizm} X={X} najwyzej={najwyzej} />
      {wynik.wyznaczalnosc.stopien > 0 ? <KrokiSil podstawa={podstawa} wynik={wynik} metoda={metoda} gotowa={gotowa} /> : null}
    </Arkusz>
  );
}

/** Cofanie najpierw oddaje zmiany zrobione na tym ekranie, a dopiero potem w belce. */
function useCofanie(): void {
  useEffect(() => {
    const klawisz = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || !['z', 'y'].includes(e.key.toLowerCase())) return;
      if (e.target instanceof HTMLInputElement && e.target.ariaRoleDescription !== 'Number field') return;
      if (!(e.shiftKey || e.key.toLowerCase() === 'y' ? ponowZadanie() : cofnijZadanie())) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', klawisz, true);
    return () => window.removeEventListener('keydown', klawisz, true);
  }, []);
}
