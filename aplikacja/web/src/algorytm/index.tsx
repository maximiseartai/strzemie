/** Eksperyment: wzory napisane przez model językowy obok wyniku programu, w tej belce, a po kliknięciu na zestawie testowym. */
import { useMemo, useState, type ReactNode } from 'react';
import { Accordion } from '@base-ui/react/accordion';
import { Check, ChevronDown, Copy } from 'lucide-react';
import type { Wielkosc } from '@strzemie/uproszczony';
import { liczba, zapis, zJednostka } from '../format.ts';
import { ZPaskami } from '../powloka/Paski.tsx';
import { useProjekt } from '../stan/projekt.ts';
import { Przycisk } from '../ui/index.tsx';
import dane from './dane.json';
import { porownaj, roznica, zdanie, type Porownana } from './porownaj.ts';
import css from './algorytm.module.css';

const NAZWY: Record<Wielkosc, string> = { m_rd_knm: 'Zginanie', v_rd_kn: 'Ścinanie', t_rd_knm: 'Skręcanie', w_k_mm: 'Rysa', f_mm: 'Ugięcie' };
const zdane = dane.wielkosci.filter((w) => w.spelnia).length;
const mikrosekundy = (ns: number): string => `${zapis(ns / 1000, ns < 1000 ? 2 : ns < 10_000 ? 1 : 0)}\u202fµs`;

export default function Algorytm() {
  const projekt = useProjekt((s) => s.projekt);
  const p = useMemo(() => porownaj(projekt), [projekt]);
  return (
    <ZPaskami strona srodek="dokument" kolumna={(
      <div>
        <h1 className={css.zdanie}>{p.zna ? zdanie(p, dane.belek) : p.dlaczego}</h1>
        <p className={css.osobno}>To osobny eksperyment. Twoją belkę liczy program według normy, a nie te wzory.</p>
      </div>
    )}
    >
      <div className={css.arkusz}>
        {p.zna ? <Belka wielkosci={p.wielkosci} pominiete={p.pominiete} /> : null}
        <Accordion.Root multiple>
          <Czesc id="test" nazwa={`Test na ${zapis(dane.belek, 0)} belek`} wartosc={`zdane ${zdane} z ${dane.wielkosci.length}`}><Test /></Czesc>
          <Czesc id="czas" nazwa="Czas obliczeń" wartosc={mikrosekundy(dane.czas.algorytm)}><Czas /></Czesc>
          <Czesc id="kod" nazwa="Kod wzorów" wartosc="JavaScript"><Kod /></Czesc>
          <Czesc id="przyklady" nazwa="Przykłady do pobrania" wartosc={`${zapis(Object.values(dane.zestawy).reduce((s, n) => s + n, 0), 0)} belek`}><Przyklady /></Czesc>
        </Accordion.Root>
      </div>
    </ZPaskami>
  );
}

function Czesc({ id, nazwa, wartosc, children }: { id: string; nazwa: string; wartosc: string; children: ReactNode }) {
  return (
    <Accordion.Item value={id} className={css.czesc}>
      <Accordion.Header render={<h2 />}>
        <Accordion.Trigger className={css.naglowek}>
          <span>{nazwa}</span><span className={css.wartosc}>{wartosc}</span><ChevronDown size={16} className={css.strzalka} aria-hidden />
        </Accordion.Trigger>
      </Accordion.Header>
      <Accordion.Panel className={css.rozwiniecie}><div className={css.tresc}>{children}</div></Accordion.Panel>
    </Accordion.Item>
  );
}

// ---------------------------------------------------------------- ta belka

function opisRoznicy(w: Porownana): string {
  const r = roznica(w);
  if (r === null) return w.ai > 0 ? 'widzi rysę, której nie ma' : 'nie widzi rysy';
  const procent = 100 * r;
  const tekst = zapis(procent, Math.abs(procent) < 10 ? 1 : 0);
  return `${/^[1-9]|^0,[1-9]/.test(tekst) ? '+' : ''}${tekst}%`;
}

function Belka({ wielkosci, pominiete }: { wielkosci: Porownana[]; pominiete: string | null }) {
  return (
    <div className={css.belka}>
      <table className={css.tabela}>
        <thead><tr><td /><th scope="col">Program</th><th scope="col">Wzory od AI</th><th scope="col">Różnica</th></tr></thead>
        <tbody>
          {wielkosci.map((w) => (
            <tr key={w.id}>
              <th scope="row">{w.nazwa}</th>
              <td>{zJednostka(w.program, w.format)}</td>
              <td>{liczba(w.ai, w.format)}</td>
              <td className={css.roznica}>{opisRoznicy(w)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {pominiete ? <p>{pominiete}</p> : null}
    </div>
  );
}

// ---------------------------------------------------------------- po kliknięciu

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
            <th scope="row">{NAZWY[w.id as Wielkosc]}<span className={css.wzor}>{w.wzor}</span></th>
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
        <tr><th scope="row">Wzory od AI, pięć wielkości</th><td>{mikrosekundy(algorytm)}</td></tr>
        <tr><th scope="row">Program, trzy nośności</th><td>{mikrosekundy(przekroj)}</td></tr>
        <tr><th scope="row">Program, cała belka</th><td>{mikrosekundy(belka)}</td></tr>
      </tbody>
    </table>
  );
}

function Kod() {
  const [stan, ustaw] = useState<'gotowy' | 'skopiowany' | 'blad'>('gotowy');
  const kopiuj = () => {
    navigator.clipboard.writeText(dane.kod).then(() => ustaw('skopiowany'), () => ustaw('blad'));
  };
  return (
    <>
      <Przycisk znak={stan === 'skopiowany' ? Check : Copy} onClick={kopiuj}>{stan === 'skopiowany' ? 'Skopiowano' : stan === 'blad' ? 'Nie udało się skopiować' : 'Kopiuj kod'}</Przycisk>
      {/* Długie wiersze przewijają się w bok, więc blok musi dać się przewinąć także z klawiatury. */}
      <pre className={css.kod} tabIndex={0} role="region" aria-label="Kod wzorów"><code>{dane.kod}</code></pre>
    </>
  );
}

const PLIKI = import.meta.glob<string>('../../../../eksperyment/zbiory/{testowy,pokazowy,poza_zakresem,trudny}{.csv,.excel.csv,.json}', { query: '?url', import: 'default', eager: true });
const ZESTAWY = { testowy: 'Test', pokazowy: 'Widziało je AI', poza_zakresem: 'Większe przekroje', trudny: 'Kruche zniszczenie' } as const;
const FORMATY = [['.csv', 'CSV'], ['.excel.csv', 'Excel'], ['.json', 'JSON']] as const;

function Przyklady() {
  return (
    <table className={css.tabela}>
      <tbody>
        {(Object.keys(ZESTAWY) as (keyof typeof ZESTAWY)[]).map((id) => (
          <tr key={id}>
            <th scope="row">{ZESTAWY[id]}</th>
            <td>{zapis(dane.zestawy[id], 0)}</td>
            {FORMATY.map(([koncowka, nazwa]) => (
              <td key={nazwa} className={css.plik}>
                <a href={PLIKI[`../../../../eksperyment/zbiory/${id}${koncowka}`]} download={`belki-${id.replaceAll('_', '-')}${koncowka}`} aria-label={`${ZESTAWY[id]}, ${nazwa}`}>{nazwa}</a>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
