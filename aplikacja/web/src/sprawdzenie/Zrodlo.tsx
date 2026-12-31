/** Książki i biblioteki: tematy, a po rozwinięciu pojedyncze porównania. */
import type { Projekt } from '@strzemie/silnik';
import { FolderOpen } from 'lucide-react';
import { zapis } from '../format.ts';
import { Przycisk } from '../ui/index.tsx';
import { Indeksy, Lista, Odnosnik, Pominiete, Wiersz } from './Czesci.tsx';
import { otworzBelke } from './otworz.ts';
import { projektBelki } from './projekt.ts';
import type { Porownanie, Temat, Zrodlo } from './typy.ts';
import { para, roznica, tolerancja } from './zapis.ts';
import css from './sprawdzenie.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

interface Props {
  dane: Zrodlo;
  projekty: Record<string, Projekt>;
  pominiete: string;
}

export function ZrodloDowodu({ dane, projekty, pominiete }: Props) {
  const biblioteki = [...new Set(dane.tematy.flatMap((t) => t.biblioteki ?? []))].sort((a, b) => a.localeCompare(b));
  return (
    <>
      {biblioteki.length > 0 ? <p className={css.drobne}>{biblioteki.join(', ')}</p> : null}
      <Lista kolumny={['Porównań', 'Średnia różnica', 'Największa']}>
        {dane.tematy.map((t) => (
          <Wiersz
            key={t.nazwa} id={t.nazwa} nazwa={t.nazwa}
            komorki={[
              { nazwa: 'porównań', wartosc: zapis(t.liczba, 0) }, { nazwa: 'średnio', wartosc: roznica(t.srednia, false) },
              { nazwa: 'najwięcej', wartosc: roznica(t.najwieksza, false) },
            ]}
          >
            <Porownania temat={t} zrodla={dane.zrodla} projekty={projekty} />
          </Wiersz>
        ))}
      </Lista>
      <Pominiete nazwa={pominiete} lista={dane.pominiete} />
    </>
  );
}

/** Kilka wielkości z jednego przykładu stoi pod jego nazwą. */
function przyklady(porownania: readonly Porownanie[]): Porownanie[][] {
  const wynik: Porownanie[][] = [];
  for (const p of porownania) {
    const ostatni = wynik.at(-1);
    if (ostatni && wymagane(ostatni[0], 'ostatnia pozycja').opis === p.opis && wymagane(ostatni[0], 'ostatnia pozycja').skad?.strona === p.skad?.strona) ostatni.push(p);
    else wynik.push([p]);
  }
  return wynik;
}

export function Porownania({ temat, zrodla, projekty }: { temat: Temat; zrodla: Zrodlo['zrodla']; projekty: Props['projekty'] }) {
  const lista = przyklady(temat.porownania);
  return (
    <>
      <div className={css.kolumnyPorownan}>
        <span>{temat.biblioteki ? `Największe różnice, wobec ${temat.biblioteki.join(' i ')}. ` : ''}Dopuszczamy {tolerancja(temat.tolerancja)}.</span>
        <span aria-hidden>Źródło</span><span aria-hidden>Program</span><span aria-hidden>Różnica</span>
      </div>
      <ul className={css.przyklady}>
        {lista.map((grupa, i) => <Przyklad key={`${wymagane(grupa[0], 'grupa').opis} ${i}`} grupa={grupa} zrodla={zrodla} projekty={projekty} />)}
      </ul>
    </>
  );
}

function Przyklad({ grupa, zrodla, projekty }: { grupa: Porownanie[]; zrodla: Zrodlo['zrodla']; projekty: Props['projekty'] }) {
  const { opis, skad } = wymagane(grupa[0], 'grupa');
  const poprawki = [...new Set(grupa.flatMap((p) => p.poprawka ?? []))];
  const zZrodla = grupa.find((p) => p.belka)?.belka;
  const gotowy = projekty[wymagane(grupa[0], 'grupa').projekt ?? ''];
  // Belka zbudowana z przekroju ma siłę dobraną do jednego wzoru, więc od razu pokazujemy ten wzór.
  const otworz = gotowy ? () => otworzBelke(gotowy) : zZrodla ? () => otworzBelke(wymagane(projektBelki(zZrodla, opis.replace(/_/g, '')), 'projekt belki'), 'zginanie') : null;
  return (
    <li className={css.przyklad}>
      <div className={css.opisPrzykladu}>
        <h4><Indeksy>{opis}</Indeksy></h4>
        {otworz ? <Przycisk znak={FolderOpen} onClick={() => void otworz()}>Otwórz belkę</Przycisk> : null}
      </div>
      {skad ? <p className={css.drobne}><Odnosnik url={wymagane(zrodla[skad.nr], 'źródło').url}>{wymagane(zrodla[skad.nr], 'źródło').tytul}</Odnosnik>, {skad.strona}</p> : null}
      {grupa.map((p) => {
        const [zrodlo, program] = para(p.zrodlo, p.program);
        return (
          <div key={p.wielkosc} className={css.porownanie}>
            <span>{p.wielkosc}{p.jednostka ? <span className={css.jednostka}>, {p.jednostka}</span> : null}</span>
            <span><span className={css.nazwaKomorki}>źródło </span>{zrodlo}</span>
            <span><span className={css.nazwaKomorki}>program </span>{program}</span>
            <span><span className={css.nazwaKomorki}>różnica </span>{roznica(p.roznica)}</span>
          </div>
        );
      })}
      {poprawki.map((p) => <p key={p} className={css.drobne}><Indeksy>{p}</Indeksy></p>)}
    </li>
  );
}
