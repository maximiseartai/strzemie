/** Nośność graniczna na ekranie: przeguby stawia się ręką, a dwa oszacowania zbliżają się do siebie, aż się spotkają. */
import { useMemo } from 'react';
import { Pause, Play, Trash2, WandSparkles } from 'lucide-react';
import { mechanizm, nosnosciZelbetu, nosnoscStatyczna, przygotujNosnosc, rozkladMechanizmu, schematyZniszczenia, stalaNosnosc, zapisObciazenia, type Mechanizm, type Rozklad, type ZadanieGraniczne } from '@strzemie/metody';
import type { Projekt } from '@strzemie/silnik';
import { jestUkladem } from '../stan/dokument.ts';
import { useKolysanie } from '../stan/kolysanie.ts';
import { PoleLiczbowe, Przycisk, Przyciski } from '../ui/index.tsx';
import { ZnakPrzekroju } from '../ui/znaki.tsx';
import { Arkusz, type PropsMetody } from './Arkusz.tsx';
import { WierszDanych } from '../dane/WierszDanych.tsx';
import { nazwaKlocka } from '../klocki/uklad.ts';
import { useKlocki } from '../klocki/stan.ts';
import { KrokiNosnosci } from './KrokiNosnosci.tsx';
import { policzPrzekroj } from './KrokStref.tsx';
import { W4 } from './liczby.ts';
import { useMoje } from './obliczenia.ts';
import { RysunekNosnosci, ustawMechanizm, useStojace } from './RysunekNosnosci.tsx';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

/** Bez danych o przekroju każdy pręt ma tyle, kNm. */
const MPL = 60;

export function Nosnosc({ podstawa, gora, najwyzej }: PropsMetody) {
  const moje = useMoje();
  const { zrodlo, mpl } = usePrzemieszczenia();
  const zBelki = zrodlo === 'moja' && !jestUkladem(moje) ? moje : null;
  const gotowe = useMemo(() => przygotujNosnosc(podstawa.uklad, zBelki ? nosnosciZelbetu(zBelki, podstawa.uklad) : podstawa.uklad.prety.map((p) => stalaNosnosc(mpl[p.id] ?? MPL))), [podstawa.uklad, zBelki, mpl]);
  const dane = zBelki ? null : <Przekroje prety={podstawa.uklad.prety.map((p) => p.id)} mpl={mpl} />;
  if (!gotowe.ok) return <Arkusz podstawa={podstawa} uwagi={[]} gora={gora} dane={dane} odpowiedz={<div className={css.odpowiedz} role="region" aria-label="Odpowiedź"><h1 className={css.zdanie}>Nie ma czego łamać</h1><p>{gotowe.powod}</p></div>} />;
  return <Gotowa z={gotowe.zadanie} projekt={zBelki} {...{ podstawa, gora, najwyzej, dane }} />;
}

function Gotowa({ z, projekt, podstawa, gora, najwyzej, dane }: Omit<PropsMetody, 'wynik'> & { z: ZadanieGraniczne; projekt: Projekt | null; dane: React.ReactNode }) {
  const przeguby = useStojace(z);
  const m = useMemo(() => mechanizm(z, przeguby), [z, przeguby]);
  const rozklad = useMemo(() => rozkladMechanizmu(z, m), [z, m]);
  const graniczna = useMemo(() => nosnoscStatyczna(z), [z]);
  const lista = useMemo(() => schematyZniszczenia(z, graniczna), [z, graniczna]);
  const obciazenie = useMemo(() => zapisz(podstawa.uklad), [podstawa.uklad]);
  const przekrojMpl = usePrzemieszczenia((s) => s.przekrojMpl);
  const przekroj = useMemo(() => {
    const w = przekrojMpl && policzPrzekroj(przekrojMpl);

    return w?.ok ? w.policzony : null;
  }, [przekrojMpl]);

  return (
    <Arkusz podstawa={podstawa} uwagi={z.uwagi} gora={gora} dane={dane} odpowiedz={<Odpowiedz z={z} m={m} rozklad={rozklad} obciazenie={obciazenie} graniczna={graniczna?.mnoznik ?? null} najmniejszy={lista[0] ?? null} />}>
      <RysunekNosnosci zadanie={z} m={m} rozklad={rozklad} przeguby={przeguby} najwyzej={najwyzej} obciazenia={podstawa.uklad} />
      {graniczna ? <KrokiNosnosci z={z} m={m} lista={lista} rozklad={rozklad} statyczna={graniczna.mnoznik} przekroj={przekroj} obciazenie={obciazenie} projekt={projekt} /> : null}
    </Arkusz>
  );
}

function Przekroje({ prety, mpl }: { prety: readonly string[]; mpl: Readonly<Record<string, number>> }) {
  const wartosci = [...new Set(prety.map((id) => mpl[id] ?? MPL))];
  const { klocki, material } = useKlocki((s) => s.przekroj);
  const zKlockow = useMemo(() => policzPrzekroj({ klocki, material }), [klocki, material]);

  return (
    <section className={css.dane} aria-label="Nośność przekroju">
      <WierszDanych znak={ZnakPrzekroju} nazwa="Nośność przekroju" streszczenie={wartosci.length === 1 ? `${W4(wymagane(wartosci[0], 'wartość'))}\u202fkNm` : 'różna'}>
        {prety.map((id) => <PoleLiczbowe key={id} etykieta={`Pręt ${id}`} jednostka="kNm" wartosc={mpl[id] ?? MPL} krok={5} min={0.1} miejsca={2} onZmiana={(v) => ustaw((s) => ({ mpl: { ...s.mpl, [id]: v }, przekrojMpl: null }))} />)}
        <Przyciski><Przycisk znak={ZnakPrzekroju} disabled={!zKlockow.ok} onClick={() => { if (zKlockow.ok) ustaw({ mpl: Object.fromEntries(prety.map((id) => [id, zKlockow.policzony.M0])), przekrojMpl: { klocki, material } }); }}>Weź z „Dowolnego przekroju”</Przycisk></Przyciski>
        <p>{zKlockow.ok ? `${klocki.map((k) => nazwaKlocka(k.ksztalt)).join(', ')}: M₀ = ${W4(zKlockow.policzony.M0)} kNm przy ${W4(material.f)} MPa.` : `„Dowolny przekrój” ${zKlockow.powod}, więc nie ma z niego momentu.`}</p>
      </WierszDanych>
    </section>
  );
}

const zapisz = (uklad: PropsMetody['podstawa']['uklad']) => (mnoznik: number) => zapisObciazenia(uklad, mnoznik);

const przegubow = (n: number): string => (n === 1 ? 'jeden przegub' : n < 5 ? `${n} przeguby` : `${n} przegubów`);

function Odpowiedz({ z, m, rozklad, obciazenie, graniczna, najmniejszy }: { z: ZadanieGraniczne; m: Mechanizm; rozklad: Rozklad | null; obciazenie: ReturnType<typeof zapisz>; graniczna: number | null; najmniejszy: Mechanizm | null }) {
  const gra = useKolysanie((s) => s.gra);
  const stoja = m.przeguby.length;
  const zamkniete = rozklad !== null && rozklad.wykorzystanie < 1 + 1e-4;
  const dol = rozklad && m.mnoznik !== null ? m.mnoznik / rozklad.wykorzystanie : null;
  return (
    <div className={css.odpowiedz} role="region" aria-label="Odpowiedź">
      <h1 className={css.zdanie}>
        {graniczna === null ? 'To obciążenie niczego nie złamie' : m.mnoznik !== null ? <>{zamkniete ? 'Nośność graniczna' : 'Najwyżej'} <span className={css.liczba}>{obciazenie(m.mnoznik).krotko}</span></> : m.ruchy > 1 ? 'Za dużo przegubów' : m.ruchy === 1 ? 'Obciążenie nie porusza tego mechanizmu' : stoja === 0 ? 'Gdzie się złamie?' : 'Jeszcze stoi'}
      </h1>
      {graniczna === null ? null : m.mnoznik !== null ? (
        <>
          <Oszacowania dol={wymagane(dol, 'oszacowanie od dołu')} gora={m.mnoznik} zamkniete={zamkniete} />
          {obciazenie(1).wartosci.length > 1 ? <p>{obciazenie(m.mnoznik).wartosci.join(', ')}</p> : null}
          <p>{zamkniete ? 'Oszacowanie z pracy i oszacowanie z równowagi są równe.' : <>Od dołu {obciazenie(wymagane(dol, 'oszacowanie od dołu')).krotko}. Postaw przegub tam, gdzie moment przekracza M<sub>pl</sub>.</>}</p>
        </>
      ) : <p>{m.ruchy > 1 ? 'Układ rusza się już na kilka sposobów. Zabierz przegub, klikając go.' : m.ruchy === 1 ? 'Żadna siła nie wykonuje na nim pracy. Postaw przeguby gdzie indziej.' : `Do mechanizmu całości trzeba ${z.stopien + 1 - stoja > 0 ? `postawić ${stoja > 0 ? 'jeszcze ' : ''}${przegubow(z.stopien + 1 - stoja)}` : 'przestawić przeguby'}, a do złamania jednego przęsła czasem mniej.`}</p>}
      {graniczna === null ? null : (
        <Przyciski>
          {!zamkniete ? <Przycisk znak={WandSparkles} wariant="glowny" disabled={!najmniejszy} onClick={() => { if (najmniejszy) ustawMechanizm(najmniejszy); }}>Znajdź najmniejszy</Przycisk> : null}
          {m.ruchy === 1 ? <Przycisk znak={gra ? Pause : Play} onClick={() => useKolysanie.setState({ gra: !gra })}>{gra ? 'Zatrzymaj' : 'Porusz'}</Przycisk> : null}
          {stoja > 0 ? <Przycisk znak={Trash2} onClick={() => ustaw({ przeguby: [] })}>Bez przegubów</Przycisk> : null}
        </Przyciski>
      )}
    </div>
  );
}

/** Przedział, w którym leży nośność. Gdy oba końce się spotkają, zostaje jedna kreska. */
function Oszacowania({ dol, gora, zamkniete }: { dol: number; gora: number; zamkniete: boolean }) {
  const [szer, koniec] = [288, 1.25 * gora];
  const x = (v: number) => (szer * v) / koniec;
  return (
    <svg className={css.oszacowania} width={szer} height={30} role="img" aria-label={zamkniete ? 'Oszacowania od dołu i od góry są równe' : `Nośność leży między ${W4(dol)} a ${W4(gora)} razy obciążenie`}>
      <path className={css.tor} d={`M0 12H${szer}`} />
      {zamkniete ? null : <path className={css.przedzial} d={`M${x(dol)} 12H${x(gora)}`} />}
      <path className={css.granicaDolna} d={`M${x(dol)} 4V20`} /><path className={css.granicaGorna} d={`M${x(gora)} 4V20`} />
    </svg>
  );
}
