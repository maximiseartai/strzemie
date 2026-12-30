/** Pożar: jedno wejście w obciążeniach, a po włączeniu osobny wiersz danych z wymaganiem i wynikiem. */
import { useEffect } from 'react';
import { flushSync } from 'react-dom';
import { Collapsible } from '@base-ui/react/collapsible';
import { ChevronDown, TriangleAlert } from 'lucide-react';
import { KLASY_R, POZAR_PO_WLACZENIU, type AnalizaPozarowa, type KlasaR, type Model, type Projekt, type Uwaga, type UstawieniaPozaru } from '@strzemie/silnik';
import { zapis } from '../format.ts';
import { KRUSZYWO, nazwaKlasy, okolo, STRONY } from '../pozar/slowa.ts';
import { pokazOgien, useSuwak } from '../pozar/stan.ts';
import { przekroczone } from '../powloka/werdykt.ts';
import { useAnaliza } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { otworz, useWidok } from '../stan/widok.ts';
import { Przycisk } from '../ui/index.tsx';
import { bez, edytuj, zmienRaz } from './edycja.ts';
import { Pole, PoleWyboru, TrescUwagi, Wiecej } from './pola.tsx';
import css from './dane.module.css';

/** Najczęstsze wymaganie dla belki w budynku. Stoi w nazwie przycisku, więc nikt nie dostaje go po cichu. */
const POCZATKOWA: KlasaR = 60;
const ID_WIERSZA = 'pozar-wiersz';

const zPozarem = (z: Partial<UstawieniaPozaru>) => (p: Projekt): Projekt => ({ ...p, pozar: { ...POZAR_PO_WLACZENIU, ...p.pozar, ...z } });

/** Jedyny ślad pożaru w programie, dopóki nikt go nie włączy. */
export function WejsciePozaru() {
  const wlaczony = useProjekt((s) => s.projekt.pozar !== undefined);
  if (wlaczony) return null;
  const wlacz = () => {
    zmienRaz(zPozarem({ wymagana: POCZATKOWA }));
    useSuwak.setState({ minuta: null });
    // Przycisk zaraz zniknie, więc fokus przechodzi do wiersza, który go zastąpił.
    flushSync(() => otworz('pozar'));
    document.getElementById(ID_WIERSZA)?.focus({ preventScroll: true });
  };
  return <Przycisk onClick={wlacz}>Sprawdź pożar, {nazwaKlasy(POCZATKOWA)}</Przycisk>;
}

export function Pozar() {
  const pozar = useProjekt((s) => s.projekt.pozar);
  const otwarty = useWidok((s) => s.otwarte === 'pozar');
  // Cofnięcie zmiany może wyłączyć pożar, kiedy jego wiersz jest otwarty.
  useEffect(() => { if (!pozar && otwarty) otworz(null); }, [pozar, otwarty]);
  return pozar ? <Wiersz pozar={pozar} otwarty={otwarty} /> : null;
}

const wymagaUwagi = (u: Uwaga): boolean => u.poziom !== 'informacja' && u.pole.startsWith('pozar');

function Wiersz({ pozar, otwarty }: { pozar: UstawieniaPozaru; otwarty: boolean }) {
  const wynik = useAnaliza();
  const uwagi = (wynik.ok ? wynik.analiza.uwagi : wynik.uwagi).filter(wymagaUwagi);
  // Uwaga o osłonie stoi przy swoim polu.
  const ogolne = uwagi.filter((u) => u.pole !== 'pozar.oslona');
  return (
    <Collapsible.Root render={<section />} open={otwarty} onOpenChange={(o) => otworz(o ? 'pozar' : null)}>
      <h2 className={css.naglowekGrupy}>
        <Collapsible.Trigger id={ID_WIERSZA} className={css.przelacznikGrupy}>
          <span className={css.nazwaGrupy}>Pożar</span>
          {uwagi.length > 0 && !otwarty ? <TriangleAlert size={14} aria-label={`uwagi: ${uwagi.length}`} className={css.znakUwagi} /> : null}
          <span className={css.streszczenie}>{nazwaKlasy(pozar.wymagana)}</span>
          <ChevronDown size={16} aria-hidden className={css.strzalka} />
        </Collapsible.Trigger>
      </h2>
      <Collapsible.Panel className={css.panelGrupy}>
        <div className={css.trescGrupy}>
          <PoleWyboru
            nazwa="Wymagana odporność" wartosc={String(pozar.wymagana)} opcje={KLASY}
            onZmiana={(v) => {
              zmienRaz(zPozarem({ wymagana: KLASY_R.find((k) => String(k) === v) ?? null }));
              useSuwak.setState({ minuta: null });
            }}
          />
          <PoleWyboru nazwa="Ogień grzeje" wartosc={pozar.strony} opcje={opcje(STRONY)} onZmiana={(strony) => zmienRaz(zPozarem({ strony }))} />
          {wynik.ok && wynik.analiza.pozar ? <Wynik model={wynik.model} pozar={wynik.analiza.pozar} wymagana={pozar.wymagana} wOdpowiedzi={przekroczone(wynik.analiza.sprawdzenia)[0]?.id.startsWith('pozar-') ?? false} /> : null}
          {ogolne.length > 0 ? <ul className={css.uwagi}>{ogolne.map((u) => <TrescUwagi key={u.pole + u.tresc} u={u} />)}</ul> : null}
          <Wiecej pola={['pozar.oslona']}>
            <Pole nazwa="Osłona" jednostka="mm betonu" wartosc={pozar.oslona} miejsca={0} krok={5} min={0} max={100} uwagi="pozar.oslona" onZmiana={(oslona) => edytuj('pozar:oslona', zPozarem({ oslona }))} />
            <Pole nazwa="Wilgotność betonu" jednostka="%" wartosc={pozar.wilgotnosc} miejsca={1} krok={0.5} min={0} max={3} onZmiana={(wilgotnosc) => edytuj('pozar:wilgotnosc', zPozarem({ wilgotnosc }))} />
            <PoleWyboru nazwa="Kruszywo" wartosc={pozar.kruszywo} opcje={opcje(KRUSZYWO)} onZmiana={(kruszywo) => zmienRaz(zPozarem({ kruszywo }))} />
            <PoleWyboru nazwa="Pręty walcowane" wartosc={walcowanie(pozar.stalNaZimno)} opcje={WALCOWANIE} onZmiana={(w) => zmienRaz(zPozarem({ stalNaZimno: w === 'gatunek' ? null : w === 'zimno' }))} />
          </Wiecej>
          <Przycisk onClick={() => { zmienRaz((p) => bez(p, 'pozar')); otworz(null); }}>Nie sprawdzaj pożaru</Przycisk>
        </div>
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}

const KLASY = [...KLASY_R.map((k) => ({ wartosc: String(k), etykieta: nazwaKlasy(k), opis: `${zapis(k, 0)} minut` })), { wartosc: 'null', etykieta: 'Bez wymagania' }];
const opcje = <T extends string>(nazwy: Record<T, string>) => (Object.keys(nazwy) as T[]).map((wartosc) => ({ wartosc, etykieta: nazwy[wartosc] }));

type Walcowanie = 'gatunek' | 'goraco' | 'zimno';
const WALCOWANIE: readonly { wartosc: Walcowanie; etykieta: string }[] = [
  { wartosc: 'gatunek', etykieta: 'Jak w gatunku' }, { wartosc: 'goraco', etykieta: 'Na gorąco' }, { wartosc: 'zimno', etykieta: 'Na zimno' },
];
const walcowanie = (naZimno: boolean | null): Walcowanie => (naZimno === null ? 'gatunek' : naZimno ? 'zimno' : 'goraco');

/** Czas stoi tu tylko wtedy, gdy nie podaje go już odpowiedź nad danymi albo uwaga pod polami. */
function Wynik({ model, pozar, wymagana, wOdpowiedzi }: { model: Model; pozar: AnalizaPozarowa; wymagana: KlasaR | null; wOdpowiedzi: boolean }) {
  const wUwadze = pozar.spelnia === true && wymagana !== null && pozar.czas < wymagana;
  return (
    <>
      {wOdpowiedzi || wUwadze ? null : <p className={css.wartosc}><span className={css.etykieta}>Wytrzyma</span><b>{okolo(pozar.czas)}</b></p>}
      <Przycisk onClick={() => pokazOgien(model, pozar)}>Zobacz, jak się nagrzewa</Przycisk>
    </>
  );
}
