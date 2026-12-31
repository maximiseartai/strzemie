/** Kto dostaje które numery i jakie wyniki powinny z nich wyjść. */
import { ArrowRight, Eye, FileSpreadsheet, Link } from 'lucide-react';
import { csvKlucza, NAJWYZSZY_NUMER, type Wariant, type Zadanie } from '@strzemie/zadania';
import { nazwaPliku } from '../api/klient.ts';
import { skopiujLink } from '../api/link.ts';
import { pobierzPlik } from '../api/zapis.ts';
import { Symbol } from '../obliczenia/Tekst.tsx';
import { Przycisk, Przyciski, Pusto } from '../ui/index.tsx';
import type { Postep } from './licz.ts';
import { symbolWielkosci, wartosc, wielkoscZ, wynik } from './opis.ts';
import { PustaLiczba } from './pola.tsx';
import { dlaStudenta, rozdano, zmienNumery, zobaczJakStudent, type Ukladane } from './stan.ts';
import css from './zadania.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

interface PropsKlucza {
  readonly u: Ukladane;
  readonly klucz: readonly Wariant[] | null;
  readonly postep: Postep | null;
  readonly nieudane: boolean;
}

export function Klucz({ u: { zadanie, od, ile }, klucz, postep, nieudane }: PropsKlucza) {
  const nastepna = od + ile;
  return (
    <section aria-label="Klucz">
      <div className={css.numery} data-pola="">
        <label><span>Od numeru</span><PustaLiczba nazwa="Od numeru" calkowita wartosc={od} min={1} max={NAJWYZSZY_NUMER} onZmiana={(v) => v !== null && zmienNumery({ od: v, ile: Math.min(ile, NAJWYZSZY_NUMER - v + 1) })} /></label>
        <label><span>Ile osób</span><PustaLiczba nazwa="Ile osób" calkowita wartosc={ile} min={1} max={NAJWYZSZY_NUMER - od + 1} onZmiana={(v) => v !== null && zmienNumery({ ile: v })} /></label>
        <Przyciski>
          {nastepna <= NAJWYZSZY_NUMER ? <Przycisk znak={ArrowRight} onClick={() => zmienNumery({ od: nastepna, ile: Math.min(ile, NAJWYZSZY_NUMER - nastepna + 1) })}>Następna grupa</Przycisk> : null}
          <Przycisk znak={FileSpreadsheet} disabled={!klucz?.length} onClick={() => { if (klucz) pobierzPlik(csvKlucza(zadanie, klucz), 'text/csv', nazwaPliku(`${zadanie.tytul}, klucz ${od} do ${od + klucz.length - 1}`, 'csv')); }}>Zapisz do arkusza</Przycisk>
        </Przyciski>
      </div>
      {klucz && klucz.length < ile && postep?.roznych.dokladnie ? <p>{klucz.length === 0 ? 'Na te numery nie starczy już różnych belek.' : `Różnych belek starczy tylko dla ${klucz.length} osób.`} Poszerz zakresy albo zmniejsz krok.</p> : null}
      {klucz === null ? <Pusto>{nieudane ? 'Nie udało się policzyć klucza.' : 'Liczę klucz.'}</Pusto> : klucz.length > 0 ? (
        <div className={css.tabelaPrzewijana} tabIndex={0} role="region" aria-label="Tabela klucza">
          <TabelaKlucza zadanie={zadanie} warianty={klucz} zPrzyciskami />
        </div>
      ) : null}
    </section>
  );
}

/** Ta sama tabela stoi na ekranie i na wydruku. `wielkosci` wybiera kolumny, gdy wszystkie nie mieszczą się na kartce. */
export function TabelaKlucza({ zadanie, warianty, zPrzyciskami = false, wielkosci }: { zadanie: Zadanie; warianty: readonly Wariant[]; zPrzyciskami?: boolean; wielkosci?: readonly string[] }) {
  const parametry = Object.entries(zadanie.parametry);
  const znana = wielkoscZ(zadanie);
  const pytania = zadanie.pytania.flatMap((p) => (!wielkosci || wielkosci.includes(p.wielkosc) ? [znana(p.wielkosc)] : []));
  return (
    <table className={css.klucz}>
      <thead>
        <tr>
          <th scope="col">Numer</th>
          {parametry.map(([s, p]) => <th key={s} scope="col" title={p.nazwa}>{s} {p.jednostka ? <span>{p.jednostka}</span> : null}</th>)}
          {pytania.map((w) => <th key={w.id} scope="col" title={w.nazwa} data-wynik=""><Symbol>{symbolWielkosci(w, zadanie)}</Symbol> {w.jednostka ? <span>{w.jednostka}</span> : null}</th>)}
          {zPrzyciskami ? <td /> : null}
        </tr>
      </thead>
      <tbody>
        {warianty.map((w) => (
          <tr key={w.numer}>
            <th scope="row">{w.numer}</th>
            {parametry.map(([s]) => <td key={s}>{wartosc(wymagane(w.parametry[s], `zmienna ${s}`))}</td>)}
            {pytania.map(({ id }) => <td key={id} data-wynik="">{wynik(w.wyniki[id], zadanie.zapis.cyfry)}</td>)}
            {zPrzyciskami ? (
              <td className={css.przyciskiWiersza}>
                <Przycisk znak={Eye} ikona={`Zobacz numer ${w.numer} tak jak student`} onClick={() => zobaczJakStudent(zadanie, w.numer)} />
                <Przycisk znak={Link} ikona={`Skopiuj link dla numeru ${w.numer}`} onClick={() => { void skopiujLink('zadanie', dlaStudenta(zadanie, w.numer)); rozdano(); }} />
              </td>
            ) : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
