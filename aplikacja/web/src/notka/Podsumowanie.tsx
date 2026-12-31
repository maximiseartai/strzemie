/** Pierwsza strona: wszystko, czego potrzebuje osoba sprawdzająca, żeby zdecydować, czy czytać dalej. */
import { useState, type ReactNode } from 'react';
import { geometriaPrzekroju, PARAMETRY_PL, poleNaMetr, type GrupaPretow, type Obciazenie, type Projekt, type WynikAnalizy } from '@strzemie/silnik';
import { CIEZAR_BEZ_PLYTY } from '@strzemie/strop';
import { NAZWA_POLOZENIA, opisKruszywa, poleGrupy, wartoscObciazenia, zmienioneParametry } from '../dane/opisy.ts';
import { liczba, zJednostka } from '../format.ts';
import { TekstNaKartce } from './TekstNaKartce.tsx';
import { dokladnyZapas } from '../stan/analiza.ts';
import { maBok, NAZWA_RZUTU, rzutBelki, type Rzut } from '@strzemie/edycja/kierunki';
import { utworzUchwyt } from '../przekroj/Dymki.tsx';
import { strefaStrzemion, wierszePretow } from '../przekroj/odczyt.ts';
import Rysunek from '../przekroj/Rysunek.tsx';
import { Schemat } from '../przyklady/Schemat.tsx';
import { PARAMETRY, zapiszParametr } from './parametry.tsx';
import { Kawalki } from './Strony.tsx';
import { betonZOdwiertow, miejscaPrzekrojow, wniosek, zakresX, type MiejscePrzekroju } from './tresc.ts';
import type { PasmoPlyty } from '../teczka/elementy.ts';
import { nazwaKsztaltu, wymiaryZewnetrzne } from '../przekroj/nazwa.ts';
import { SkrotWarunkow } from './Warunki.tsx';
import css from './notka.module.css';

const podpisObciazenia = (o: Obciazenie): string =>
  `${o.nazwa} ${wartoscObciazenia(o)}${'mimosrod' in o && o.mimosrod !== 0 ? `, e\u202f=\u202f${zJednostka(o.mimosrod, 'wymiar')}` : ''}${'poziom' in o && o.poziom === 'dolna_polka' ? ', od dołu' : ''}`;

/**
 * Od pełnego podsumowania do najkrótszego. Notka bierze pierwsze, które mieści się na jednej kartce, więc belka z wieloma obciążeniami
 * i przekroczeniami traci najpierw światło między wierszami, potem uwagi, a dopiero na końcu rady. Komplet jest zawsze na dalszych stronach.
 */
export const ZWIEZLOSC = [
  { rysunek: 308, uwagi: 99, rady: 99, gesto: false },
  { rysunek: 240, uwagi: 99, rady: 99, gesto: false },
  { rysunek: 240, uwagi: 99, rady: 99, gesto: true },
  { rysunek: 240, uwagi: 2, rady: 4, gesto: true },
  { rysunek: 200, uwagi: 0, rady: 2, gesto: true },
  { rysunek: 200, uwagi: 0, rady: 0, gesto: true },
] as const;

interface Props {
  projekt: Projekt;
  wynik: WynikAnalizy;
  szerokosc: number;
  zwiezlosc: (typeof ZWIEZLOSC)[number];
}

export function Podsumowanie({ projekt, wynik, szerokosc, zwiezlosc }: Props) {
  const analiza = wynik.ok ? wynik.analiza : null;
  // Najpierw uwagi, które każą coś zrobić.
  const uwagi = (analiza?.uwagi ?? []).toSorted((a, b) => Number(a.poziom === 'informacja') - Number(b.poziom === 'informacja'));
  const widoczne = uwagi.slice(0, zwiezlosc.uwagi);
  const reszta = uwagi.length - widoczne.length;
  const przekroje = miejscaPrzekrojow(analiza, projekt.belka.dlugosc);
  const zle = !analiza || analiza.sprawdzenia.some((s) => s.status === 'przekroczone');
  return (
    <Kawalki>
      <div className={css.tytulowa}>
        <h1>{projekt.nazwa}</h1>
        <p className={css.wniosek} data-zle={zle || undefined}>
          {wynik.ok ? wniosek(wynik.analiza.sprawdzenia, dokladnyZapas(wynik), projekt, wynik.pominiete) : `Tej belki nie da się policzyć. ${wynik.uwagi.map((u) => u.tresc).join(' ')}`}
        </p>
      </div>
      {analiza && maBok(analiza) ? (['boku', 'gory'] as const satisfies readonly Rzut[]).map((r) => (
        <div key={r}><h3>{NAZWA_RZUTU[r]}</h3><Schemat projekt={rzutBelki(projekt, r)} szerokosc={szerokosc} podpis={podpisObciazenia} zGory={r === 'gory'} /></div>
      )) : <div><Schemat projekt={rzutBelki(projekt, 'boku')} szerokosc={szerokosc} podpis={podpisObciazenia} /></div>}
      <div className={css.przekrojIDane}>
        {przekroje.map((m) => <Przekroj key={m.rozciagana} projekt={projekt} miejsce={m} szerokosc={przekroje.length > 1 ? Math.min(264, zwiezlosc.rysunek) : zwiezlosc.rysunek} />)}
        <Dane projekt={projekt} />
      </div>
      {analiza ? <SkrotWarunkow projekt={projekt} sprawdzenia={analiza.sprawdzenia} rady={zwiezlosc.rady} gesto={zwiezlosc.gesto} /> : null}
      {uwagi.length > 0 ? (
        <div className={css.uwagi}>
          {widoczne.map((u) => <p key={u.pole + u.tresc}><TekstNaKartce>{u.tresc}</TekstNaKartce></p>)}
          {reszta > 0 ? <p className={css.dopisek}>{widoczne.length > 0 ? 'Pozostałe uwagi' : 'Uwagi'} ({reszta}) są na dalszych stronach notki.</p> : null}
        </div>
      ) : null}
    </Kawalki>
  );
}

const nic = () => {};

export function Przekroj({ projekt, miejsce: { x, rozciagana }, szerokosc }: { projekt: Projekt; miejsce: MiejscePrzekroju; szerokosc: number }) {
  const [uchwyt] = useState(utworzUchwyt);
  return (
    // Na papierze pojęcia na rysunku nie otwierają dymków, więc nie mogą też przyjmować fokusu.
    <figure className={css.przekroj} inert>
      <Rysunek
        ref={null} szerokosc={szerokosc} opis={`Przekrój w x = ${zJednostka(x, 'polozenie')}`} projekt={projekt} przekroj={null} samPrzekroj={rozciagana}
        wiersze={wierszePretow(projekt, null, x)} strefa={strefaStrzemion(projekt, x)} wytrzymalosci={null} krzywiznaMax={0}
        uchwyt={uchwyt} wskazany={null} zaznaczonaGrupa={null} onWskaz={nic} onZaznacz={nic}
      />
      <figcaption>x = {zJednostka(x, 'polozenie')}</figcaption>
    </figure>
  );
}

type PretyWRozstawie = Pick<GrupaPretow, 'srednica'> & { rozstaw: number };
/** Płyta ze stropu ma przy prętach rozstaw. Sztuk w metrze zwykle nie wychodzi równo, więc podaje się jego. */
const opisGrupy = (g: GrupaPretow | PretyWRozstawie): string => ('rozstaw' in g ? `⌀${liczba(g.srednica, 'wymiar')} co ${zJednostka(g.rozstaw, 'wymiar')}, ${zJednostka(poleNaMetr(g) / 100, 'pole')}/m`
  : `${g.liczba}⌀${liczba(g.srednica, 'wymiar')}, ${zJednostka(poleGrupy(g), 'pole')}`);

export function Dane({ projekt }: { projekt: Projekt | PasmoPlyty }) {
  const { belka, przekroj: s, materialy: m, srodowisko, zbrojenie, ciezarWlasny, parametry } = projekt;
  const L = belka.dlugosc;
  const zmienione = zmienioneParametry(parametry);
  const bezPlyty = projekt.obciazenia.find((o) => o.id === CIEZAR_BEZ_PLYTY);
  const strzemiona = Map.groupBy(zbrojenie.strzemiona, (z) => `⌀${liczba(z.srednica, 'wymiar')} co ${zJednostka(z.rozstaw, 'wymiar')}${z.ramiona > 2 ? `, ramion ${z.ramiona}` : ''}`);
  const prety = (polozenie: GrupaPretow['polozenie']) => zbrojenie.prety.filter((g) => g.polozenie === polozenie);
  return (
    <dl className={css.dane}>
      <Pozycja nazwa="Przekrój">{s.ksztalt === 'prostokat' ? wymiaryZewnetrzne(s) : `${nazwaKsztaltu(s)} ${s.ksztalt === 'teowy' ? `${liczba(s.bw, 'wymiar')} × ${zJednostka(s.h, 'wymiar')}` : wymiaryZewnetrzne(s)}`}, otulina {zJednostka(zbrojenie.otulina, 'wymiar')}, {srodowisko.ekspozycja}</Pozycja>
      <Pozycja nazwa="Materiały">{m.betonZBadan ? <TekstNaKartce>{betonZOdwiertow(m.betonZBadan)}</TekstNaKartce> : m.beton}, {m.stalPodluzna}{m.stalStrzemion === m.stalPodluzna ? '' : `, strzemiona ${m.stalStrzemion}`}{opisKruszywa(m) ? `, ${opisKruszywa(m)}` : ''}</Pozycja>
      {(['dol', 'gora', 'bok'] as const).map((polozenie) => (prety(polozenie).length === 0 ? null : (
        <Pozycja key={polozenie} nazwa={`Pręty: ${NAZWA_POLOZENIA[polozenie].toLowerCase()}`}>
          {prety(polozenie).map((g) => <div key={g.id}>{opisGrupy(g)}, {zakresX(g.odX, g.doX, L)}</div>)}
        </Pozycja>
      )))}
      {'rozdzielcze' in zbrojenie ? <Pozycja nazwa="Rozdzielcze">{opisGrupy(zbrojenie.rozdzielcze)}</Pozycja> : <Pozycja nazwa="Strzemiona">
        {strzemiona.size === 0 ? 'brak' : [...strzemiona].map(([typ, strefy]) => <div key={typ}>{typ}, {strefy.map((z) => zakresX(z.odX, z.doX, L)).join(', ')}</div>)}
      </Pozycja>}
      <Pozycja nazwa="Ciężar własny">{ciezarWlasny ? <>uwzględniony, {zJednostka((geometriaPrzekroju(s).A / 1e6) * m.ciezar, 'liniowe')}</> : bezPlyty ? `uwzględniony bez płyty, ${wartoscObciazenia(bezPlyty)}` : 'nieuwzględniony'}</Pozycja>
      {zmienione.length === 0 ? null : (
        <Pozycja nazwa="Zmieniono">
          {zmienione.map((k) => <div key={k} className={css.zmieniono}>{PARAMETRY[k].symbol || PARAMETRY[k].nazwa.toLowerCase()} = {zapiszParametr(k, parametry)}, domyślnie {zapiszParametr(k, PARAMETRY_PL)}</div>)}
        </Pozycja>
      )}
    </dl>
  );
}

const Pozycja = ({ nazwa, children }: { nazwa: string; children: ReactNode }) => <div><dt>{nazwa}</dt><dd>{children}</dd></div>;
