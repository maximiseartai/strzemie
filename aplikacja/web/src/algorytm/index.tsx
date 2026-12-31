/** Co robi szybki algorytm, jak bardzo różni się od silnika i skąd się wziął. Na końcu pierwsza wersja, z której program nie korzysta. */
import { useMemo, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Copy, Search } from 'lucide-react';
import type { Wielkosc } from '@strzemie/uproszczony';
import { drugaOpinia, type DrugaOpinia } from '@strzemie/zestaw';
import { liczba, zapis, zJednostka, type Wielkosc as Format } from '../format.ts';
import { ZPaskami } from '../powloka/Paski.tsx';
import { analizaProjektu } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useWidok } from '../stan/widok.ts';
import { Przycisk, Segmenty } from '../ui/index.tsx';
import { ListaZwijanych } from '../ui/Zwijane.tsx';
import dane from './dane.json';
import { BELEK_W_TESCIE, KOD, kodPierwszej, NA_SEKUNDE, POTWIERDZONE, TEST, type Wariant } from './wersja2.ts';
import css from './algorytm.module.css';
import { klucze, wymagane } from '@strzemie/silnik/krotki';

const NAZWY: Record<Wielkosc, string> = { m_rd_knm: 'Zginanie', v_rd_kn: 'Ścinanie', t_rd_knm: 'Skręcanie', w_k_mm: 'Rysa', f_mm: 'Ugięcie' };
const zdane = dane.wielkosci.filter((w) => w.spelnia).length;
const mikrosekundy = (ns: number): string => `${zapis(ns / 1000, ns < 1000 ? 2 : ns < 10_000 ? 1 : 0)}\u202fµs`;

export default function Algorytm() {
  return (
    <ZPaskami strona srodek="dokument" kolumna={(
      <div>
        <h1 className={css.zdanie}>Szybki algorytm szuka belki, a silnik ją potwierdza</h1>
        <div className={css.wstep}>
          <p>Każdą belkę w programie liczy silnik, według normy. Algorytm tylko wybiera, które z milionów belek warto mu pokazać.</p>
          <Przycisk znak={Search} wariant="glowny" onClick={() => useWidok.setState({ strona: 'znajdz' })}>Znajdź belkę</Przycisk>
        </div>
      </div>
    )}
    >
      <div className={css.arkusz}>
        <TaBelka />
        <section>
          <h2>Różnica od silnika w teście na {zapis(BELEK_W_TESCIE, 0)} belek</h2>
          <TestDrugiej />
        </section>
        <Szybkosc />
        <ListaZwijanych.Calosc multiple>
          <Czesc id="kod" nazwa="Kod szybkiego algorytmu" wartosc="TypeScript"><Kod nazwa="Kod szybkiego algorytmu" kod={KOD} /></Czesc>
        </ListaZwijanych.Calosc>
        <section>
          <h2>Pierwsza wersja, której program nie używa</h2>
          <p>Napisała ją AI, która nie widziała ani normy, ani silnika, i nie mogła niczego uruchomić. Nie zdała testu. Obecną wersję napisała AI, która znała normę, silnik i każdą swoją pomyłkę.</p>
          <ListaZwijanych.Calosc multiple className={css.historia}>
            <Czesc id="test" nazwa={`Test na ${zapis(dane.belek, 0)} belek`} wartosc={`zdane ${zdane} z ${dane.wielkosci.length}`}><Test /></Czesc>
            <Czesc id="czas" nazwa="Czas obliczeń" wartosc={mikrosekundy(dane.czas.algorytm)}><Czas /></Czesc>
            <Czesc id="wzory" nazwa="Kod A, B i C" wartosc="JavaScript"><KodPierwszej /></Czesc>
            <Czesc id="przyklady" nazwa="Przykłady do pobrania" wartosc={`${zapis(Object.values(dane.zestawy).reduce((s, n) => s + n, 0), 0)} belek`}><Przyklady /></Czesc>
          </ListaZwijanych.Calosc>
        </section>
      </div>
    </ZPaskami>
  );
}

function Czesc({ id, nazwa, wartosc, children }: { id: string; nazwa: string; wartosc: string; children: ReactNode }) {
  return (
    <ListaZwijanych.Pozycja value={id} className={css.czesc}>
      <ListaZwijanych.Tytul render={<h2 />}>
        <ListaZwijanych.Naglowek className={css.naglowek}>
          <span>{nazwa}</span><span className={css.wartosc}>{wartosc}</span><ChevronDown size={16} className={css.strzalka} aria-hidden />
        </ListaZwijanych.Naglowek>
      </ListaZwijanych.Tytul>
      <ListaZwijanych.Tresc><div className={css.tresc}>{children}</div></ListaZwijanych.Tresc>
    </ListaZwijanych.Pozycja>
  );
}

// ---------------------------------------------------------------- druga wersja

const POLA: readonly { pole: keyof DrugaOpinia['wyniki']; nazwa: string; format: Format }[] = [
  { pole: 'MRd', nazwa: 'Zginanie', format: 'moment' }, { pole: 'VRd', nazwa: 'Ścinanie', format: 'sila' },
  { pole: 'TRd', nazwa: 'Skręcanie', format: 'moment' }, { pole: 'wk', nazwa: 'Rysa', format: 'rysa' }, { pole: 'f', nazwa: 'Ugięcie', format: 'ugiecie' },
];

/** Mała różnica zapisana jako zero wyglądałaby na przechwałkę. */
const procent = (v: number): string => (v === 0 ? '0%' : v < 0.01 ? '<\u202f0,01%' : `${zapis(v, v < 1 ? 2 : 1)}%`);

function TaBelka() {
  const projekt = useProjekt((s) => s.projekt);
  const opinia = useMemo(() => drugaOpinia(projekt, analizaProjektu(projekt)), [projekt]);
  const wiersze = opinia ? POLA.filter(({ pole }) => opinia.roznica[pole] !== null) : [];
  return (
    <section>
      <h2>Różnica w tej belce</h2>
      {opinia ? (
        <>
          <table className={css.tabela}>
            <thead><tr><td /><th scope="col">Silnik</th><th scope="col">Szybki algorytm</th><th scope="col">Różnica</th></tr></thead>
            <tbody>
              {wiersze.map(({ pole, nazwa, format }) => (
                <tr key={pole}>
                  <th scope="row">{nazwa}</th>
                  <td>{zJednostka(wymagane(opinia.silnik[pole], 'wynik silnika'), format)}</td>
                  <td>{liczba(wymagane(opinia.wyniki[pole], 'wynik'), format)}</td>
                  <td className={css.roznica}>{procent(100 * Math.abs(wymagane(opinia.roznica[pole], 'różnica')))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {opinia.roznica.VRd === null ? <p className={css.dopisek}>Tę belkę coś skręca. Silnik liczy wtedy ścinanie i skręcanie razem, a algorytm osobno, więc nie ma czego porównać.</p> : null}
          {opinia.roznica.wk === null ? <p className={css.dopisek}>Rysę i ugięcie algorytm zna tylko przy stałym obciążeniu równomiernym.</p> : null}
        </>
      ) : <p>Takiej belki algorytm nie zna. Zna prostokąt i belkę teową na dwóch podporach, ze stałym zbrojeniem i stalą B500.</p>}
    </section>
  );
}

function TestDrugiej() {
  return (
    <table className={css.tabela}>
      <thead><tr><td /><th scope="col">Średnia</th><th scope="col">Największa</th></tr></thead>
      <tbody>
        {TEST.map((w) => (
          <tr key={w.id}><th scope="row">{NAZWY[w.id]}</th><td>{procent(w.srednia)}</td><td>{procent(w.najwieksza)}</td></tr>
        ))}
      </tbody>
    </table>
  );
}

/** Paski mają prawdziwą proporcję, więc pasek silnika to tylko kreska. */
function Szybkosc() {
  const pasek = (nazwa: string, v: number) => (
    <tr>
      <th scope="row">{nazwa}</th>
      <td className={css.pasek}><span style={{ width: `${(100 * v) / NA_SEKUNDE.algorytm}%` }} /></td>
      <td>{zapis(v, 0)}</td>
    </tr>
  );
  return (
    <section>
      <h2>Belek na sekundę, w jednym wątku</h2>
      <table className={css.tabela}><tbody>{pasek('Szybki algorytm', NA_SEKUNDE.algorytm)}{pasek('Silnik', NA_SEKUNDE.silnik)}</tbody></table>
      <p className={css.dopisek}>W próbie silnik potwierdził najtańszą belkę w {POTWIERDZONE.ile} z {POTWIERDZONE.zadan} zadań.</p>
    </section>
  );
}

// ---------------------------------------------------------------- pierwsza wersja


const blad = (v: number): string => `${zapis(v, v < 10 ? 1 : 0)}%`;
/** Tylko po niebezpiecznej stronie: za duża nośność albo za mała rysa i ugięcie. Różnica niewidoczna w tabeli to żadna pomyłka. */
const grozny = (v: number | null): string => (v === null || v < 0.05 ? 'żadna' : blad(v));

function Test() {
  return (
    <table className={`${css.tabela} ${css.test}`}>
      <thead>
        <tr><td rowSpan={2} /><th scope="colgroup" colSpan={2}>Średni błąd</th><th scope="colgroup" colSpan={2}>Najgroźniejsza pomyłka</th><th scope="col" rowSpan={2}>Wymagania</th></tr>
        <tr><th scope="col">AI</th><th scope="col">książka</th><th scope="col">AI</th><th scope="col">książka</th></tr>
      </thead>
      <tbody>
        {dane.wielkosci.map((w) => (
          <tr key={w.id}>
            <th scope="row">{wymagane(new Map<string, string>(Object.entries(NAZWY)).get(w.id), 'nazwa wielkości')}<span className={css.wzor}>{w.wzor}</span></th>
            <td data-nazwa="średnio">{blad(w.algorytm.sredni)}</td>
            <td data-nazwa="książka">{blad(w.ksiazka.sredni)}</td>
            <td data-nazwa="najgroźniej">{grozny(w.algorytm.najgorszy)}</td>
            <td data-nazwa="książka">{grozny(w.ksiazka.najgorszy)}</td>
            <td data-nazwa="wymagania">{w.spelnia ? 'spełnia' : 'nie spełnia'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Czas() {
  const { algorytm, przekroj, belka } = dane.czas;
  return (
    <table className={css.tabela}>
      <tbody>
        <tr><th scope="row">Pierwsza wersja, pięć wielkości</th><td>{mikrosekundy(algorytm)}</td></tr>
        <tr><th scope="row">Silnik, trzy nośności</th><td>{mikrosekundy(przekroj)}</td></tr>
        <tr><th scope="row">Silnik, cała belka</th><td>{mikrosekundy(belka)}</td></tr>
      </tbody>
    </table>
  );
}

const WARIANTY: readonly { wartosc: Wariant; etykieta: string }[] = [
  { wartosc: 'A', etykieta: 'A: same liczby' }, { wartosc: 'B', etykieta: 'B: liczby i opis' }, { wartosc: 'C', etykieta: 'C: sam opis' },
];

/** Trzy sesje różniły się tym, co dostał model. */
function KodPierwszej() {
  const [wariant, wybierz] = useState<Wariant>('A');
  return (
    <>
      <div className={css.warianty}><Segmenty nazwa="Co widział model" wartosc={wariant} opcje={WARIANTY} onZmiana={wybierz} /></div>
      <Kod key={wariant} nazwa={`Kod ${wariant}`} kod={kodPierwszej(wariant)} />
    </>
  );
}

function Kod({ nazwa, kod }: { nazwa: string; kod: string }) {
  const [stan, ustaw] = useState<'gotowy' | 'skopiowany' | 'blad'>('gotowy');
  const kopiuj = () => {
    navigator.clipboard.writeText(kod).then(() => ustaw('skopiowany'), () => ustaw('blad'));
  };
  return (
    <>
      <Przycisk znak={stan === 'skopiowany' ? Check : Copy} onClick={kopiuj}>{stan === 'skopiowany' ? 'Skopiowano' : stan === 'blad' ? 'Nie udało się skopiować' : 'Kopiuj kod'}</Przycisk>
      {/* Długie wiersze przewijają się w bok, więc blok musi dać się przewinąć także z klawiatury. */}
      <pre className={css.kod} tabIndex={0} role="region" aria-label={nazwa}><code>{kod}</code></pre>
    </>
  );
}

const PLIKI = import.meta.glob<string>('./zbiory/{testowy,pokazowy,poza_zakresem,trudny}{.csv,.excel.csv,.json}', { query: '?url', import: 'default', eager: true });
const ZESTAWY = { testowy: 'Test', pokazowy: 'Widziało je AI', poza_zakresem: 'Większe przekroje', trudny: 'Kruche zniszczenie' } as const;
const FORMATY = [['.csv', 'CSV'], ['.excel.csv', 'Excel'], ['.json', 'JSON']] as const;

function Przyklady() {
  return (
    <table className={css.tabela}>
      <tbody>
        {klucze(ZESTAWY).map((id) => (
          <tr key={id}>
            <th scope="row">{ZESTAWY[id]}</th>
            <td>{zapis(dane.zestawy[id], 0)}</td>
            {FORMATY.map(([koncowka, nazwa]) => (
              <td key={nazwa} className={css.plik}>
                <a href={PLIKI[`./zbiory/${id}${koncowka}`]} download={`belki-${id.replaceAll('_', '-')}${koncowka}`} aria-label={`${ZESTAWY[id]}, ${nazwa}`}>{nazwa}</a>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
