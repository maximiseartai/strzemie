/** Wykres wszystkich zbadanych belek, a pod nim te same belki według tego, co je niszczyło. */
import { useMemo, useState } from 'react';
import { FolderOpen, List } from 'lucide-react';
import { zapis } from '../format.ts';
import { Przycisk } from '../ui/index.tsx';
import { Lista, Odnosnik, Pominiete, Wiersz, Zwiniete } from './Czesci.tsx';
import { otworzBelke } from './otworz.ts';
import { projektBelki } from './projekt.ts';
import type { BelkaZbadana, DaneSprawdzenia, GrupaBelek } from './typy.ts';
import { jednostka, para, podpis, roznicaBadania, zakres } from './zapis.ts';
import { Wykres } from './Wykres.tsx';
import css from './sprawdzenie.module.css';

type Dane = DaneSprawdzenia['laboratoria'];

export function Laboratoria({ dane, blad }: { dane: Dane; blad: number }) {
  return (
    <>
      <Wykres dane={dane} blad={blad} />
      <Zwiniete nazwa="Belki i autorzy badań">
        <GrupyBelek dane={dane} />
        <Zwiniete nazwa="Skąd są dane">
          <ul className={css.autorzy}>
            {Object.values(dane.zbiory).map((z) => (
              <li key={z.url}>{z.autorzy} {z.rok}. <Odnosnik url={z.url}>{z.tytul}</Odnosnik>, {z.licencja}</li>
            ))}
          </ul>
        </Zwiniete>
        <Pominiete nazwa="Pominięte belki" lista={dane.pominiete} />
      </Zwiniete>
    </>
  );
}

export function GrupyBelek({ dane }: { dane: Dane }) {
  return (
    <Lista kolumny={['Belek', 'Średnia różnica', '9 na 10 belek', 'Wzór normy']}>
      {dane.grupy.map((g) => (
        <Wiersz
          key={g.id} id={g.id}
          nazwa={<><span className={css.znak} data-wybor={g.wyborModelu || undefined} />{g.nazwa}{g.wyborModelu ? <span className="tylko-czytnik">, użyte do wyboru modelu</span> : null}</>}
          komorki={[
            { nazwa: 'belek', wartosc: zapis(g.liczba, 0) }, { nazwa: 'średnio', wartosc: roznicaBadania(g.model.srednia) },
            { nazwa: '9 na 10', wartosc: zakres(g.model.od, g.model.do) }, { nazwa: 'wzór normy', wartosc: roznicaBadania(g.norma.srednia) },
          ]}
        >
          <Belki grupa={g} dane={dane} />
        </Wiersz>
      ))}
    </Lista>
  );
}

const NA_START = 10;

export function Belki({ grupa, dane }: { grupa: GrupaBelek; dane: Dane }) {
  const [wszystkie, pokaz] = useState(false);
  const belki = useMemo(() => {
    const blad = (b: BelkaZbadana) => Math.abs(b.model / b.zmierzone - 1);
    return dane.belki.filter((b) => b.grupa === grupa.id).sort((a, b) => blad(b) - blad(a));
  }, [dane, grupa.id]);
  return (
    <div className={css.zPrzyciskiem}>
      <div className={css.kolumnyPorownan}><span>Od największej różnicy</span><span aria-hidden>Badanie</span><span aria-hidden>Program</span><span aria-hidden>Różnica</span></div>
      <ul className={css.przyklady}>
        {(wszystkie ? belki : belki.slice(0, NA_START)).map((b) => <Belka key={b.id} b={b} dane={dane} />)}
      </ul>
      {wszystkie || belki.length <= NA_START ? null : <Przycisk znak={List} onClick={() => pokaz(true)}>Pokaż wszystkie {zapis(belki.length, 0)}</Przycisk>}
    </div>
  );
}

function Belka({ b, dane: { zbiory } }: { b: BelkaZbadana; dane: Dane }) {
  const [zmierzone, model] = para(b.zmierzone, b.model);
  const nazwa = podpis(b, zbiory);
  const { belka } = b;
  return (
    <li className={css.porownanie}>
      <span>{nazwa}<span className={css.jednostka}>, {jednostka(b)}</span></span>
      <span><span className={css.nazwaKomorki}>badanie </span>{zmierzone}</span>
      <span><span className={css.nazwaKomorki}>program </span>{model}</span>
      <span><span className={css.nazwaKomorki}>różnica </span>{roznicaBadania(b.model / b.zmierzone - 1)}</span>
      {belka ? <Przycisk znak={FolderOpen} onClick={() => void otworzBelke(projektBelki(belka, nazwa)!)}>Otwórz</Przycisk> : null}
    </li>
  );
}
