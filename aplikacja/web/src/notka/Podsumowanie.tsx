/** Pierwsza strona: wszystko, czego potrzebuje osoba sprawdzająca, żeby zdecydować, czy czytać dalej. */
import { useState, type ReactNode } from 'react';
import { geometriaPrzekroju, PARAMETRY_PL, type GrupaPretow, type Obciazenie, type Projekt, type WynikAnalizy } from '@strzemie/silnik';
import { NAZWA_POLOZENIA, poleGrupy, wartoscObciazenia, zmienioneParametry } from '../dane/opisy.ts';
import { liczba, zJednostka } from '../format.ts';
import { utworzUchwyt } from '../przekroj/Dymki.tsx';
import { strefaStrzemion, wierszePretow, wytrzymalosci } from '../przekroj/odczyt.ts';
import Rysunek from '../przekroj/Rysunek.tsx';
import { Schemat } from '../przyklady/Schemat.tsx';
import { PARAMETRY, zapiszParametr } from './parametry.tsx';
import { Kawalki } from './Strony.tsx';
import { miejscaPrzekrojow, wniosek, zakresX, type MiejscePrzekroju } from './tresc.ts';
import { nazwaKsztaltu, wymiaryZewnetrzne } from '../przekroj/nazwa.ts';
import { SkrotWarunkow } from './Warunki.tsx';
import css from './notka.module.css';

const podpisObciazenia = (o: Obciazenie): string =>
  `${o.nazwa} ${wartoscObciazenia(o)}${'mimosrod' in o && o.mimosrod !== 0 ? `, e\u202f=\u202f${zJednostka(o.mimosrod, 'wymiar')}` : ''}`;

export function Podsumowanie({ projekt, wynik, szerokosc }: { projekt: Projekt; wynik: WynikAnalizy; szerokosc: number }) {
  const analiza = wynik.ok ? wynik.analiza : null;
  const przekroje = miejscaPrzekrojow(analiza, projekt.belka.dlugosc);
  const zle = !analiza || analiza.sprawdzenia.some((s) => s.status === 'przekroczone');
  return (
    <Kawalki>
      <div className={css.tytulowa}>
        <h1>{projekt.nazwa}</h1>
        <p className={css.wniosek} data-zle={zle || undefined}>
          {wynik.ok ? wniosek(wynik.analiza) : `Tej belki nie da się policzyć. ${wynik.uwagi.map((u) => u.tresc).join(' ')}`}
        </p>
      </div>
      <div className={css.schemat}><Schemat projekt={projekt} szerokosc={szerokosc} podpis={podpisObciazenia} /></div>
      <div className={css.przekrojIDane}>
        {przekroje.map((m) => <Przekroj key={m.rozciagana} projekt={projekt} miejsce={m} szerokosc={przekroje.length > 1 ? 264 : 308} />)}
        <Dane projekt={projekt} />
      </div>
      {analiza ? <SkrotWarunkow sprawdzenia={analiza.sprawdzenia} /> : null}
      {analiza && analiza.uwagi.length > 0 ? <div className={css.uwagi}>{analiza.uwagi.map((u) => <p key={u.pole + u.tresc}>{u.tresc}</p>)}</div> : null}
    </Kawalki>
  );
}

const nic = () => {};

function Przekroj({ projekt, miejsce: { x, rozciagana }, szerokosc }: { projekt: Projekt; miejsce: MiejscePrzekroju; szerokosc: number }) {
  const [uchwyt] = useState(utworzUchwyt);
  return (
    // Na papierze pojęcia na rysunku nie otwierają dymków, więc nie mogą też przyjmować fokusu.
    <figure className={css.przekroj} inert>
      <Rysunek
        ref={null} szerokosc={szerokosc} opis={`Przekrój w x = ${zJednostka(x, 'polozenie')}`} projekt={projekt} przekroj={null} samPrzekroj={rozciagana}
        wiersze={wierszePretow(projekt, null, x)} strefa={strefaStrzemion(projekt, x)} wytrzymalosci={wytrzymalosci(projekt, 'sgn')} krzywiznaMax={0}
        uchwyt={uchwyt} wskazany={null} zaznaczonaGrupa={null} onWskaz={nic} onZaznacz={nic}
      />
      <figcaption>x = {zJednostka(x, 'polozenie')}</figcaption>
    </figure>
  );
}

function Dane({ projekt }: { projekt: Projekt }) {
  const { belka, przekroj: s, materialy: m, srodowisko, zbrojenie, ciezarWlasny, parametry } = projekt;
  const L = belka.dlugosc;
  const zmienione = zmienioneParametry(parametry);
  const strzemiona = Map.groupBy(zbrojenie.strzemiona, (z) => `⌀${liczba(z.srednica, 'wymiar')} co ${zJednostka(z.rozstaw, 'wymiar')}${z.ramiona > 2 ? `, ramion ${z.ramiona}` : ''}`);
  const prety = (polozenie: GrupaPretow['polozenie']) => zbrojenie.prety.filter((g) => g.polozenie === polozenie);
  return (
    <dl className={css.dane}>
      <Pozycja nazwa="Przekrój">{s.ksztalt === 'prostokat' ? wymiaryZewnetrzne(s) : `${nazwaKsztaltu(s)} ${s.ksztalt === 'teowy' ? `${liczba(s.bw, 'wymiar')} × ${zJednostka(s.h, 'wymiar')}` : wymiaryZewnetrzne(s)}`}, otulina {zJednostka(zbrojenie.otulina, 'wymiar')}, {srodowisko.ekspozycja}</Pozycja>
      <Pozycja nazwa="Materiały">{m.beton}, {m.stalPodluzna}{m.stalStrzemion === m.stalPodluzna ? '' : `, strzemiona ${m.stalStrzemion}`}</Pozycja>
      {(['dol', 'gora', 'bok'] as const).map((polozenie) => (prety(polozenie).length === 0 ? null : (
        <Pozycja key={polozenie} nazwa={`Pręty: ${NAZWA_POLOZENIA[polozenie].toLowerCase()}`}>
          {prety(polozenie).map((g) => <div key={g.id}>{g.liczba}⌀{liczba(g.srednica, 'wymiar')}, {zJednostka(poleGrupy(g), 'pole')}, {zakresX(g.odX, g.doX, L)}</div>)}
        </Pozycja>
      )))}
      <Pozycja nazwa="Strzemiona">
        {strzemiona.size === 0 ? 'brak' : [...strzemiona].map(([typ, strefy]) => <div key={typ}>{typ}, {strefy.map((z) => zakresX(z.odX, z.doX, L)).join(', ')}</div>)}
      </Pozycja>
      <Pozycja nazwa="Ciężar własny">{ciezarWlasny ? <>uwzględniony, {zJednostka((geometriaPrzekroju(s).A / 1e6) * m.ciezar, 'liniowe')}</> : 'nieuwzględniony'}</Pozycja>
      {zmienione.length === 0 ? null : (
        <Pozycja nazwa="Zmieniono">
          {zmienione.map((k) => <div key={k} className={css.zmieniono}>{PARAMETRY[k].symbol || PARAMETRY[k].nazwa.toLowerCase()} = {zapiszParametr(k, parametry)}, domyślnie {zapiszParametr(k, PARAMETRY_PL)}</div>)}
        </Pozycja>
      )}
    </dl>
  );
}

const Pozycja = ({ nazwa, children }: { nazwa: string; children: ReactNode }) => <div><dt>{nazwa}</dt><dd>{children}</dd></div>;
