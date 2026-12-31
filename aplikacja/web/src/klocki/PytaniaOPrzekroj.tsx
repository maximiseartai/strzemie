import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { Check, CircleQuestionMark } from 'lucide-react';
import {
  katRownychNaprezen, krokiRownychMomentow, momentPoZmianieOsi, ramkaCalosci, rowneMomenty, skrecanieOdSily, zlozKlocki, type Krok, type PrzekrojKlockow, type ZmianaOsi,
} from '@strzemie/silnik';
import { zapisKrotko } from '@strzemie/silnik/zapis';
import { Tok } from '../obliczenia/Slad.tsx';
import { Tekst } from '../obliczenia/Tekst.tsx';
import { PoleLiczbowe, Przycisk, Przyciski, Wybor } from '../ui/index.tsx';
import { cyfry } from './liczby.ts';
import { doWyboru, kluczSzukanej, przyWymiarze, type Szukana } from './naprezenia.ts';
import { odSrodka, rozsuniete } from './PytanieOdwrotne.tsx';
import { useKlocki, zmien } from './stan.ts';
import { wymiar } from './uklad.ts';
import css from './klocki.module.css';

type Pytanie = 'momenty' | 'kat' | 'os' | 'skrecanie';

const PYTANIA: readonly { wartosc: Pytanie; etykieta: string }[] = [
  { wartosc: 'momenty', etykieta: 'Kiedy oba momenty bezwładności są równe?' },
  { wartosc: 'kat', etykieta: 'Pod jakim kątem siła zgina tak samo w pionie i w bok?' },
  { wartosc: 'skrecanie', etykieta: 'Czy siła w tym miejscu skręca pręt?' },
  { wartosc: 'os', etykieta: 'Ile wynosi I względem innej osi?' },
];

export function PytaniaOPrzekroj({ p: naPlanszy }: { p: PrzekrojKlockow }) {
  const p = useDeferredValue(naPlanszy);
  const [otwarte, otworz] = useState(false);
  const [pytanie, zapytaj] = useState<Pytanie>('momenty');

  return (
    <section className={css.wklad} aria-label="Pytania o przekrój">
      <Przyciski><Przycisk znak={CircleQuestionMark} aria-expanded={otwarte} onClick={() => otworz(!otwarte)}>Pytania o przekrój</Przycisk></Przyciski>
      {otwarte ? (
        <div className={css.cienkie}>
          <div className={css.grupa}><Wybor nazwa="Pytanie" wartosc={pytanie} opcje={PYTANIA} onZmiana={zapytaj} /></div>
          {pytanie === 'momenty' ? <RowneMomentyKlockow /> : pytanie === 'kat' ? <KatSily p={p} /> : pytanie === 'skrecanie' ? <SilaObokSrodka p={p} /> : <InnaOs />}
        </div>
      ) : null}
    </section>
  );
}

function Odpowiedz({ children, kroki }: { children: ReactNode; kroki: readonly Krok[] }) {
  return (
    <>
      <p role="status" className={css.skutek}>{children}</p>
      <Tok kroki={kroki} nauka={false} />
    </>
  );
}

type Zmieniane = { co: 'rozstaw' } | Extract<Szukana, { co: 'wymiar' }>;

const kluczZmienianego = (z: Zmieniane): string => (z.co === 'rozstaw' ? z.co : kluczSzukanej(z));

function RowneMomentyKlockow() {
  const klocki = useKlocki((s) => s.przekroj.klocki);
  const [wybrane, wybierz] = useState<string | null>(null);

  const opcje = useMemo(() => [
    ...(odSrodka(klocki) === null ? [] : [{ zmieniane: { co: 'rozstaw' } as const, nazwa: 'Odległość d od osi do środka klocka' }]),
    ...doWyboru(klocki).flatMap(({ szukana, nazwa }) => (szukana.co === 'wymiar' ? [{ zmieniane: szukana, nazwa }] : [])),
  ], [klocki]);

  const wybrana = opcje.find((q) => kluczZmienianego(q.zmieniane) === wybrane) ?? opcje[0];

  const przy = (v: number) => {
    if (!wybrana) return null;

    return wybrana.zmieniane.co === 'rozstaw' ? rozsuniete(klocki, v) : przyWymiarze(klocki, wybrana.zmieniane, v);
  };

  if (!wybrana) return <p>W kształtowniku z tablic nie ma wymiaru, który można zmienić. Dołóż drugi klocek, a wtedy zmieni się ich rozstaw.</p>;

  const { zmieniane, nazwa } = wybrana;
  const klocek = zmieniane.co === 'wymiar' ? klocki.find((k) => k.id === zmieniane.id)! : null;
  const teraz = klocek && zmieniane.co === 'wymiar' ? wymiar(klocek.ksztalt, zmieniane.klucz) : odSrodka(klocki)!;
  const wynik = rowneMomenty((v) => zlozKlocki(przy(v) ?? []), teraz);

  return (
    <>
      <div className={css.grupa}><Wybor nazwa="Co zmieniam" wartosc={kluczZmienianego(zmieniane)} opcje={opcje.map((q) => ({ wartosc: kluczZmienianego(q.zmieniane), etykieta: q.nazwa }))} onZmiana={wybierz} /></div>
      {wynik ? (
        <>
          <Odpowiedz kroki={krokiRownychMomentow(wynik, zmieniane.co === 'rozstaw')}>{nazwa}: {cyfry(wynik.wartosc)}{'\u202f'}mm. <Tekst>{wynik.osieGlowne ? 'Wtedy każda oś przez środek jest główna.' : 'To jeszcze nie są momenty główne, bo I_yz nie jest zerem.'}</Tekst></Odpowiedz>
          <Przyciski><Przycisk znak={Check} onClick={() => zmien((q) => ({ ...q, klocki: przy(wynik.wartosc) ?? q.klocki }))}>Ustaw {zapisKrotko(wynik.wartosc, 2)} mm</Przycisk></Przyciski>
        </>
      ) : <p role="status">Zmianą tej liczby nie da się zrównać obu momentów.</p>}
    </>
  );
}

function KatSily({ p }: { p: PrzekrojKlockow }) {
  const wynik = useMemo(() => katRownychNaprezen(p), [p]);

  return wynik ? <Odpowiedz kroki={wynik.kroki}>{cyfry(wynik.katStopnie)}° od pionu. Wtedy obie części naprężenia w narożu są takie same.</Odpowiedz>
    : <p>Ten przekrój nie ma osi symetrii, więc nawet pionowa siła zgina go na ukos. Kąta względem osi y i z nie da się tu podać.</p>;
}

const SILA_NA_POCZATEK_KN = 10;

function SilaObokSrodka({ p }: { p: PrzekrojKlockow }) {
  const wpisanaV = useKlocki((s) => s.przekroj.sily.V);
  const { x0, x1 } = ramkaCalosci(p.klocki);
  const [odLewej, ustawMiejsce] = useState<number | null>(null);
  const V = wpisanaV === 0 ? SILA_NA_POCZATEK_KN : wpisanaV;
  const miejsce = odLewej ?? p.x - x0;
  const wynik = useMemo(() => skrecanieOdSily(p, V, x0 + miejsce), [p, V, x0, miejsce]);

  return (
    <>
      <div className={css.grupa}><PoleLiczbowe etykieta="Linia siły od lewej krawędzi" jednostka="mm" wartosc={miejsce} krok={5} min={-1e4} max={1e4 + x1} miejsca={1} onZmiana={ustawMiejsce} /></div>
      {wynik ? (
        <>
          <Odpowiedz kroki={wynik.kroki}>
            {wynik.ramieMm === 0 ? 'Nie skręca. Siła przechodzi przez środek ścinania.' : `Skręca. Siła idzie ${cyfry(Math.abs(wynik.ramieMm))} mm od środka ścinania, więc przy ${cyfry(V)} kN daje ${cyfry(Math.abs(wynik.MsKNm))} kNm.`}
          </Odpowiedz>
          {wynik.ramieMm === 0 ? null : <Przyciski><Przycisk znak={Check} onClick={() => zmien((q) => ({ ...q, sily: { ...q.sily, V, Ms: wynik.MsKNm } }))}>Przenieś do naprężeń</Przycisk></Przyciski>}
        </>
      ) : <p>Klocki się nie stykają albo zachodzą na siebie, więc nie wiadomo, jak taki przekrój się skręca.</p>}
    </>
  );
}

const Z_TRESCI: ZmianaOsi = { poleCm2: 10, znanyCm4: 300, odZnanejCm: 5, odSzukanejCm: 2 };

function InnaOs() {
  const [dane, ustaw] = useState(Z_TRESCI);
  const wynik = momentPoZmianieOsi(dane);
  const pole = (klucz: keyof ZmianaOsi, etykieta: string, jednostka: string, min: number) => <PoleLiczbowe etykieta={etykieta} jednostka={jednostka} wartosc={dane[klucz]} krok={1} min={min} max={1e6} miejsca={3} onZmiana={(v) => ustaw({ ...dane, [klucz]: v })} />;

  return (
    <>
      <div className={css.grupa}>
        {pole('poleCm2', 'Pole A', 'cm²', 0.001)}
        {pole('znanyCm4', 'Znany moment I₁', 'cm⁴', 0.001)}
        {pole('odZnanejCm', 'Od środka do osi 1', 'cm', 0)}
        {pole('odSzukanejCm', 'Od środka do osi 2', 'cm', 0)}
      </div>
      {wynik ? <Odpowiedz kroki={wynik.kroki}>I₂ = {cyfry(wynik.szukanyCm4)} cm⁴</Odpowiedz> : <p role="status">Tak się nie da. Moment względem osi 1 musi być większy niż A·d₁², czyli {cyfry(dane.poleCm2 * dane.odZnanejCm ** 2)} cm⁴.</p>}
    </>
  );
}
