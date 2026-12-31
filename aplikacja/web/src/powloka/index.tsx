/** Układ całej aplikacji: góra, środek z bryłą albo dokumentem i dwa paski po bokach. */
import { lazy, Suspense, useCallback, useEffect, useState, type ComponentType } from 'react';
import { Search } from 'lucide-react';
import { sluchajAgenta } from '../agent/wlacz.ts';
import { Konflikt } from '../api/Konflikt.tsx';
import { Powiadomienia } from '../api/powiadomienia.tsx';
import { Projekty } from '../api/Projekty.tsx';
import { sluchajPulpitu } from '../api/pulpit.ts';
import { sluchajLinkow, uruchomZapis } from '../api/zapis.ts';
import { pilnujNiezatwierdzonych } from '../stan/niezatwierdzone.ts';
import Dane from '../dane/index.tsx';
import { CZESCI_BELKI } from '../dane/opisy.ts';
import Porownanie from '../porownanie/index.tsx';
import { otworzKartki, zamknijKartki } from '../druk/okno-kartek.ts';
import { CECHA_POZARU } from '../pozar/slowa.ts';
import { useUpuszczonyPlik } from '../roznica/upusc.ts';
import { jestBelka, useDokument, useNaEkranieBelkaStalowa, useNaEkraniePowierzchnia, useNaEkranieStopa, useNaEkranieStrop, useNaEkranieUklad } from '../stan/dokument.ts';
import { naStope } from '../stan/na-stope.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useSlupNaEkranie, useUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { useWydruk, type Wydruk } from '../stan/wydruk.ts';
import { DostawcaDymkow } from '../ui/index.tsx';
import { WierszPrzejscia } from '../ui/przejscia.tsx';
import { Granica } from './Granica.tsx';
import Naglowek from './Naglowek.tsx';
import { useDroga } from '../droga/stan.ts';
import Odpowiedz from './Odpowiedz.tsx';
import { ZPaskami } from './Paski.tsx';
import { useSkroty } from './skroty.ts';
import { Szkic } from './Szkic.tsx';
import { tytulOkna } from './tytul.ts';
import { usePaski, useZasloniete } from './uklad.ts';
import { CZESCI_POWIERZCHNI } from '../powierzchnia/opisy.ts';
import { CZESCI_STROPU } from '../teczka/opisy.ts';
import { CZESCI_KONSTRUKCJI } from '../uklad/opisy.ts';
import { EkranKonstrukcji, EkranPowierzchni, EkranSlupa, EkranStali, EkranStartowy, EkranStopy, EkranStropu, STRONY, WIDOKI } from './widoki.ts';
import css from './uklad.module.css';

const PanelDrogi = lazy(() => import('../droga/Panel.tsx'));
const Scena = lazy(() => import('../scena/index.tsx'));
const Notka = lazy(() => import('../notka/index.tsx'));
const OpisStropu = lazy(() => import('../opis/index.tsx'));

const OpisRamy = lazy(() => import('../opis/rama/index.tsx'));

const OpisPowierzchni = lazy(() => import('../opis/powierzchnia/index.tsx'));

const OknoRysunku = lazy(() => import('../rysunek/index.tsx'));

const OknoKompletu = lazy(() => import('../rysunek/OknoKompletu.tsx'));

const RYSUNKI = { jeden: OknoRysunku, komplet: OknoKompletu } as const;

const KARTKI = { notka: Notka, strop: OpisStropu, rama: OpisRamy, powierzchnia: OpisPowierzchni } as const satisfies Record<Wydruk, ComponentType<{ onZamknij: () => void }>>;

pilnujNiezatwierdzonych();

uruchomZapis();
naStope.otworz = (sily) => void import('../stopa/otworz.ts').then((m) => m.otworzZeSlupa(sily));
naStope.otworzWRamie = (wezel) => void import('../stopa/otworz.ts').then((m) => m.otworzStopeRamy(wezel));

const CECHY = { belki: [...CZESCI_BELKI, CECHA_POZARU], konstrukcji: CZESCI_KONSTRUKCJI, stropu: CZESCI_STROPU, powierzchni: CZESCI_POWIERZCHNI };

export default function Powloka() {
  const strona = useWidok((s) => s.strona);
  const nazwa = useDokument((d) => d.tresc.nazwa);
  const konstrukcja = useNaEkranieUklad();
  const slup = useSlupNaEkranie() !== null;
  const stopa = useNaEkranieStopa();
  const stalowa = useNaEkranieBelkaStalowa();
  const strop = useNaEkranieStrop();
  const powierzchnia = useNaEkraniePowierzchnia();
  const notka = useWidok((s) => s.notka);
  const [rysunek, ustawRysunek] = useState<keyof typeof RYSUNKI | null>(null);
  const OknoZRysunkiem = rysunek && RYSUNKI[rysunek];

  const rodzajKartek = useWydruk();
  const DoWydruku = notka && rodzajKartek ? KARTKI[rodzajKartek] : null;

  const zDokumentu = powierzchnia ? EkranPowierzchni : strop ? EkranStropu : slup ? EkranSlupa : stopa ? EkranStopy : stalowa ? EkranStali : konstrukcja ? EkranKonstrukcji : undefined;
  const Dodatkowa = strona === 'nowa' ? EkranStartowy : (STRONY.find((s) => s.id === strona)?.Widok ?? zDokumentu);
  const krawedz = usePaski((s) => s.wReku);
  useSkroty();
  useUpuszczonyPlik();
  useEffect(sluchajLinkow, []);
  useEffect(sluchajAgenta, []);
  useEffect(() => sluchajPulpitu(), []);
  useEffect(() => { document.title = tytulOkna(strona, nazwa); }, [strona, nazwa]);
  return (
    <DostawcaDymkow delay={500}>
      <div className={css.aplikacja} data-krawedz={krawedz ?? undefined}>
        <Naglowek onNotka={otworzKartki} onRysunek={() => ustawRysunek('jeden')} onKomplet={() => ustawRysunek('komplet')} />
        {Dodatkowa ? <Granica><Suspense fallback={<Wczytywanie />}><Dodatkowa /></Suspense></Granica> : <Belka />}
      </div>
      {DoWydruku ? <Granica><Suspense fallback={null}><DoWydruku onZamknij={zamknijKartki} /></Suspense></Granica> : null}
      {OknoZRysunkiem && !DoWydruku ? <Granica><Suspense fallback={null}><OknoZRysunkiem onZamknij={() => ustawRysunek(null)} /></Suspense></Granica> : null}
      <RamaWTle />
      <Projekty />
      <Konflikt cechy={CECHY} />
      <Porownanie cechy={CZESCI_BELKI} />
      <Powiadomienia />
    </DostawcaDymkow>
  );
}

function RamaWTle() {
  const pret = useUklad((s) => s.pret);
  const projekt = useProjekt((s) => s.projekt);

  useEffect(() => pret?.wTle?.dolicz(projekt), [pret, projekt]);

  return null;
}

function Belka() {
  const widok = useWidok((s) => s.widok);
  const zRamy = useDokument((d) => !jestBelka(d.tresc));
  const droga = useDroga((s) => s.otwarta !== null);
  const Widok = WIDOKI.find((w) => w.id === widok)?.Widok;

  return (
    <ZPaskami srodek={Widok ? 'dokument' : 'bryla'} odpowiedz={<Odpowiedz />} dane={droga ? <Suspense fallback={null}><PanelDrogi /></Suspense> : <>{zRamy ? null : <ZnajdzBelke />}<Dane /></>}>
      <Granica><Suspense fallback={<Wczytywanie />}>{Widok ? <div className={css.widok}><Widok /></div> : <Bryla />}</Suspense></Granica>
    </ZPaskami>
  );
}

/** Stoi zawsze w tym samym miejscu, nad danymi: kto nie ma jeszcze wymiarów, zaczyna stąd, a nie od ich wpisywania. */
const ZnajdzBelke = () => <WierszPrzejscia znak={Search} nazwa="Znajdź belkę" onClick={() => useWidok.setState({ strona: 'znajdz' })} />;

/** Osobno, żeby ciągnięta krawędź odświeżała tylko bryłę, a nie cały ekran. */
function Bryla() {
  const zasloniete = useZasloniete();
  const [gotowa, ustawGotowa] = useState(false);
  const naGotowa = useCallback(() => ustawGotowa(true), []);
  return (
    <>
      <Suspense fallback={null}><Scena {...zasloniete} onGotowa={naGotowa} /></Suspense>
      {gotowa ? null : <Szkic {...zasloniete} />}
    </>
  );
}

const Wczytywanie = () => <p className={css.wczytywanie}>Wczytuję widok</p>;
