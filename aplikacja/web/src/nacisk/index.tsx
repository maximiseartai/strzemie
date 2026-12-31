import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { GraduationCap, Ruler } from 'lucide-react';
import { krokiNacisku, krokiNajwezszej, krokiSilZNaprezen, naciskFundamentu, najwezszaPodstawa, silyZNaprezen, type FundamentZBryl, type Krok, type NaciskFundamentu } from '@strzemie/silnik';
import { Tok } from '../obliczenia/Slad.tsx';
import { ZPaskami } from '../powloka/Paski.tsx';
import cssMetod from '../przemieszczenia/przemieszczenia.module.css';
import { W4 } from '../przemieszczenia/liczby.ts';
import { chwycPalcem } from '../przemieszczenia/Plotno.tsx';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { Przycisk, Przyciski, Wybor } from '../ui/index.tsx';
import { DaneNacisku } from './Dane.tsx';
import { fundamentZNaciskow, PRZYKLADY, ustawNacisk, useNacisk, wybierzPrzyklad, zmienFundament, type IdPrzykladu, type Szukane } from './stan.ts';
import { ZBoku } from './ZBoku.tsx';
import { ZGory } from './ZGory.tsx';
import css from './nacisk.module.css';

const SZUKANE: { wartosc: Szukane; etykieta: string }[] = [
  { wartosc: 'nacisk', etykieta: 'Nacisk pod fundamentem' },
  { wartosc: 'szerokosc', etykieta: 'Szerokość, przy której nic się nie odrywa' },
  { wartosc: 'sily', etykieta: 'Siły z podanych nacisków' },
];

const UKLADY = (['sciana', 'mur', 'slup'] as const).map((wartosc: IdPrzykladu) => ({ wartosc, etykieta: PRZYKLADY[wartosc].nazwa }));

const WYSOKOSC = 380;

const OBOK_OD = 640;

interface Rozwiazanie {
  rysowany: FundamentZBryl | null;
  kroki: Krok[];
  odpowiedz: ReactNode;
}

function opisDocisku(f: FundamentZBryl, { wRdzeniu, odpor }: NaciskFundamentu): string {
  if (!odpor) return '';

  if (wRdzeniu) return `Siła stoi w rdzeniu, więc dociska cała podstawa. Najmniej jest ${W4(odpor.min)} kPa.`;

  const wJednymKierunku = odpor.e.B === 0;

  return wJednymKierunku ? `Siła stoi poza rdzeniem. Grunt nie ciągnie, więc podstawa dociska tylko na ${W4(odpor.udzial * f.podstawa.L)} m z ${W4(f.podstawa.L)} m.` : `Siła stoi poza rdzeniem. Grunt nie ciągnie, więc dociska tylko ${W4(100 * odpor.udzial)}% podstawy.`;
}

function zNacisku(f: FundamentZBryl): Rozwiazanie {
  const w = naciskFundamentu(f);

  const odpowiedz = w.odpor ? (
    <>
      <h1 className={cssMetod.zdanie}>Największy nacisk <span className={cssMetod.liczba}>{W4(w.odpor.max)} kPa</span></h1>
      <p>{opisDocisku(f, w)}</p>
    </>
  ) : (
    <>
      <h1 className={cssMetod.zdanie}>{w.N > 0 ? 'Fundament się przewróci' : 'Nic nie dociska gruntu'}</h1>
      <p>{w.N > 0 ? 'Wypadkowa wychodzi poza podstawę, więc grunt nie może jej zrównoważyć.' : 'Dodaj ciężar albo siłę w dół.'}</p>
    </>
  );

  return { rysowany: f, kroki: krokiNacisku(f, w), odpowiedz };
}

function zSzerokosci(f: FundamentZBryl): Rozwiazanie {
  const najwezsza = najwezszaPodstawa(f);

  if (!najwezsza) {
    return {
      rysowany: null, kroki: [],
      odpowiedz: <><h1 className={cssMetod.zdanie}>Każda albo żadna</h1><p>Szerokość niczego tu nie zmienia. Albo nie ma momentu w prawo ani w lewo, albo samo zginanie w poprzek odrywa podstawę.</p></>,
    };
  }

  const L = najwezsza.szerokosc;

  return {
    rysowany: { ...f, podstawa: { ...f.podstawa, L } },
    kroki: krokiNajwezszej(f, najwezsza),
    odpowiedz: (
      <>
        <h1 className={cssMetod.zdanie}>b = <span className={cssMetod.liczba}>{W4(L)} m</span></h1>
        <p>Przy tej szerokości nacisk na jednej krawędzi spada dokładnie do zera. Węższa podstawa zacznie się odrywać.</p>
        <Przyciski><Przycisk znak={Ruler} onClick={() => { zmienFundament({ podstawa: { ...f.podstawa, L: Math.ceil(L * 100) / 100 } }); ustawNacisk({ szukane: 'nacisk' }); }}>Ustaw ją i pokaż nacisk</Przycisk></Przyciski>
      </>
    ),
  };
}

function Rysunki({ f, staly }: { f: FundamentZBryl; staly: boolean }) {
  const [ramka, szer] = useSzerokosc(900);
  const w = useMemo(() => naciskFundamentu(f), [f]);

  useEffect(() => chwycPalcem(ramka.current!), [ramka]);

  const obok = szer >= OBOK_OD;
  const szerRysunku = obok ? Math.floor((szer - 24) / 2) : szer;
  const wspolne = { f, w, szer: szerRysunku, wys: WYSOKOSC, staly };

  return (
    <section className={css.ramka} aria-label="Rysunek"><div ref={ramka} className={css.rysunki} data-obok={obok || undefined}>
      <figure><ZBoku {...wspolne} /><figcaption>{w.e.B === 0 ? 'Z boku. Niebieskie pole pod spodem to nacisk na grunt.' : 'Z boku. Niebieskie pole to nacisk w połowie długości l. W narożach jest inny, co widać z góry.'}</figcaption></figure>
      <figure><ZGory {...wspolne} /><figcaption>Z góry. Romb w środku to rdzeń. Gdy N z niego wychodzi, część podstawy się odrywa.</figcaption></figure>
    </div></section>
  );
}

function KrokiZeSpisem({ kroki }: { kroki: readonly Krok[] }) {
  const [nauka, uczSie] = useState(false);

  return (
    <section className={css.kroki} aria-label="Rozwiązanie">
      <header><h2>Rozwiązanie</h2><Przycisk znak={GraduationCap} aria-pressed={nauka} onClick={() => uczSie(!nauka)}>Krok po kroku</Przycisk></header>
      <Tok kroki={kroki} nauka={nauka} />
    </section>
  );
}

export default function NaciskNaGrunt() {
  const { szukane, przyklad, fundament, naciski } = useNacisk();

  const { rysowany, kroki, odpowiedz } = useMemo((): Rozwiazanie => {
    if (szukane === 'nacisk') return zNacisku(fundament);

    if (szukane === 'szerokosc') return zSzerokosci(fundament);

    const sily = silyZNaprezen(fundament.podstawa, naciski);

    return {
      rysowany: fundamentZNaciskow(fundament, naciski),
      kroki: krokiSilZNaprezen(fundament.podstawa, naciski, sily),
      odpowiedz: <><h1 className={cssMetod.zdanie}><span className={cssMetod.liczba}>N = {W4(sily.N)} kN</span>, <span className={cssMetod.liczba}>M = {W4(Math.abs(sily.M))} kNm</span></h1><p>To samo zrobi jedna siła N, która stoi {W4(Math.abs(sily.e))} m od środka, bliżej mocniej dociśniętej krawędzi.</p></>,
    };
  }, [szukane, fundament, naciski]);

  const kolumna = (
    <>
      <div className={cssMetod.gora}>
        <section className={cssMetod.pytanie} aria-label="Zadanie">
          <Wybor nazwa="Szukane" wartosc={szukane} opcje={SZUKANE} onZmiana={(wybrane) => ustawNacisk({ szukane: wybrane })} />
          {szukane === 'sily' ? null : <Wybor nazwa="Układ" wartosc={przyklad} opcje={UKLADY} onZmiana={wybierzPrzyklad} />}
        </section>
        <div className={cssMetod.odpowiedz} role="region" aria-label="Odpowiedź">{odpowiedz}</div>
      </div>
      <div className={`${cssMetod.dane} ${css.dane}`}><DaneNacisku /></div>
    </>
  );

  return (
    <ZPaskami strona srodek="dokument" kolumna={kolumna}>
      <div className={cssMetod.arkusz}>
        {rysowany ? <Rysunki f={rysowany} staly={szukane !== 'nacisk'} /> : null}
        {kroki.length > 0 ? <KrokiZeSpisem kroki={kroki} /> : null}
      </div>
    </ZPaskami>
  );
}
