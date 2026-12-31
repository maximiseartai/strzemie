/** Belki zniszczone w laboratoriach: co przewidział program i przy jakiej sile naprawdę pękły. Osobno dla zginania, ścinania i skręcania. */
import { useMemo, useState } from 'react';
import { FolderOpen, List } from 'lucide-react';
import { zapis } from '../format.ts';
import { Przycisk, Segmenty } from '../ui/index.tsx';
import { Lista, Odnosnik, Pominiete, Wiersz, Zwiniete } from './Czesci.tsx';
import { otworzBelke } from './otworz.ts';
import { projektBelki } from './projekt.ts';
import { RODZAJE, wycinek, type GrupaZRozrzutem, type Rodzaj } from './rodzaje.ts';
import type { BelkaZbadana, DaneSprawdzenia, GrupaBelek } from './typy.ts';
import { jednostka, para, podpis, roznicaBadania, zakres } from './zapis.ts';
import { Wykres } from './Wykres.tsx';
import css from './sprawdzenie.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

type Dane = DaneSprawdzenia['laboratoria'];

const OPCJE = (Object.keys(RODZAJE) as Rodzaj[]).map((r) => ({ wartosc: r, etykieta: RODZAJE[r].nazwa }));

export function Laboratoria({ dane, blad }: { dane: Dane; blad: number }) {
  const [rodzaj, wybierz] = useState<Rodzaj>('zginanie');
  const w = useMemo(() => wycinek(dane, rodzaj, blad), [dane, rodzaj, blad]);
  const takieSame = w.grupy.flatMap((g) => g.takieSame ?? []);
  return (
    <>
      <div className={css.rodzaj}><Segmenty nazwa="Co zniszczyło belkę" wartosc={rodzaj} opcje={OPCJE} onZmiana={wybierz} /></div>
      <p>
        {zapis(w.belki.length, 0)} belek. W {w.naDziesiec} na 10 program przewidział siłę zniszczenia z różnicą do {zapis(blad * 100, 0)}%.
        {takieSame.length > 0 ? ` Nawet takie same belki różnią się między sobą o ${zapis(Math.max(...takieSame) * 100, 0)}%.` : ''}
      </p>
      <Wykres key={rodzaj} dane={dane} belki={w.belki} osie={RODZAJE[rodzaj]} blad={blad} />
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

/** Rozrzut takich samych belek mówi więcej niż wzór normy, więc gdy dane go mają, zajmuje jego kolumnę. */
export function GrupyBelek({ dane }: { dane: Dane }) {
  const grupy: readonly GrupaZRozrzutem[] = dane.grupy;
  const rozrzut = grupy.some((g) => g.takieSame !== undefined);
  return (
    <Lista kolumny={['Belek', 'Średnia różnica', '9 na 10 belek', rozrzut ? 'Takie same belki' : 'Wzór normy']}>
      {grupy.map((g) => (
        <Wiersz
          key={g.id} id={g.id}
          nazwa={<><span className={css.znak} data-wybor={g.wyborModelu || undefined} />{g.nazwa}{g.wyborModelu ? <span className="tylko-czytnik">, użyte przy doborze wzoru</span> : null}</>}
          komorki={[
            { nazwa: 'belek', wartosc: zapis(g.liczba, 0) }, { nazwa: 'średnio', wartosc: roznicaBadania(g.model.srednia) },
            { nazwa: '9 na 10', wartosc: zakres(g.model.od, g.model.do) }, rozrzut ? { nazwa: 'takie same', wartosc: g.takieSame === undefined ? '' : `${zapis(g.takieSame * 100, 0)}%` } : { nazwa: 'wzór normy', wartosc: roznicaBadania(g.norma.srednia) },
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
      {belka ? <Przycisk znak={FolderOpen} onClick={() => void otworzBelke(wymagane(projektBelki(belka, nazwa), 'projekt belki'))}>Otwórz</Przycisk> : null}
    </li>
  );
}
