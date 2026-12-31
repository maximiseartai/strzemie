import { useDeferredValue, useMemo, type ReactNode } from 'react';
import { Pause, Play } from 'lucide-react';
import type { NosnoscRamy } from '@strzemie/metody';
import type { PrzekrojUkladu, Uklad } from '@strzemie/uklady';
import { zJednostka } from '../format.ts';
import { useKolysanie } from '../stan/kolysanie.ts';
import { Przycisk, Segmenty } from '../ui/index.tsx';
import cssWykresow from '../wykresy/wykresy.module.css';
import { nazwaKsztaltuPreta } from './nazwy-przekrojow.ts';
import {
  ksztaltMechanizmu, momentyPrzekrojow, policzNosnosc, przegubyNaRysunku, skadMoment, wierszePrzegubow, zalozeniaNosnosci, zdanieMechanizmu, zdanieNosnosci, type MomentPrzekroju,
} from './nosnosc-ramy.ts';
import { PoleNarzedzia } from './Pola.tsx';
import { RysunekRuchu } from './RuchRamy.tsx';
import css from './ruch.module.css';
import { GATUNKI_PROFILI, rysowanie, ustaw, useRysowanie } from './stan.ts';
import { policzWyboczenie } from './wyboczenie.ts';
import type { Obliczona } from './wynik.ts';

const OPCJE_GATUNKU = GATUNKI_PROFILI.map((g) => ({ wartosc: g, etykieta: `S${g}` }));

const nazwaPrzekroju = (s: PrzekrojUkladu): string => `Moment, ${nazwaKsztaltuPreta(s)}`;

const wpisz = (przekroj: string, M: number): void => ustaw({ momentyPlastyczne: { ...rysowanie().momentyPlastyczne, [przekroj]: M } });

function NosnoscPrzekrojow({ momenty }: { momenty: readonly MomentPrzekroju[] }) {
  const gatunek = useRysowanie((s) => s.gatunekProfili);

  return (
    <section className={css.przekroje} aria-label="Nośność przekrojów">
      <h2>Nośność przekrojów</h2>
      {momenty.some((m) => m.skad === 'profil') ? <Segmenty nazwa="Gatunek stali" wartosc={gatunek} opcje={OPCJE_GATUNKU} onZmiana={(gatunekProfili) => ustaw({ gatunekProfili })} /> : null}
      {momenty.map((m) => (
        <div key={m.przekroj}>
          <PoleNarzedzia nazwa={m.nazwa} jednostka="kNm" wartosc={m.M} krok={5} min={0.1} max={100_000} miejsca={1} onZmiana={(M) => wpisz(m.przekroj, M)} />
          <p className={css.dopisek}>{skadMoment(m)}</p>
        </div>
      ))}
    </section>
  );
}

function Zniszczona({ u, n }: { u: Uklad; n: NosnoscRamy }) {
  const ksztalt = useMemo(() => ksztaltMechanizmu(u, n), [u, n]);
  const przeguby = useMemo(() => przegubyNaRysunku(u, n), [u, n]);

  return <RysunekRuchu u={u} ksztalt={ksztalt} przeguby={przeguby} wObieStrony={false} opis="Mechanizm zniszczenia ramy" />;
}

function Opis({ u, w, n, kombinacja }: { u: Uklad; w: Obliczona; n: NosnoscRamy; kombinacja: string | null }) {
  const gra = useKolysanie((q) => q.gra);
  const krytyczny = useMemo(() => policzWyboczenie(u, w).wynik, [u, w]);

  return (
    <>
      <h2>{zdanieNosnosci(n)}.</h2>
      <p>{zdanieMechanizmu(u, n)}</p>
      <div><Przycisk znak={gra ? Pause : Play} onClick={() => useKolysanie.setState({ gra: !gra })}>{gra ? 'Zatrzymaj ruch' : 'Pokaż ruch'}</Przycisk></div>
      <table>
        <thead><tr><th scope="col">Przegub</th><th scope="col">Moment</th></tr></thead>
        <tbody>{wierszePrzegubow(u, n).map((q) => <tr key={q.klucz}><th scope="row">{q.gdzie}</th><td>{zJednostka(q.M, 'moment')}</td></tr>)}</tbody>
      </table>
      {kombinacja ? <p>Najgorsza kombinacja: {kombinacja}.</p> : null}
      {zalozeniaNosnosci(u, krytyczny.ok ? krytyczny.wynik.mnoznik : null).map((z) => <p key={z} className={css.dopisek}>{z}</p>)}
    </>
  );
}

export function NosnoscGranicznaRamy({ u, w, powrot }: { u: Uklad; w: Obliczona; powrot: ReactNode }) {
  const wpisane = useRysowanie((s) => s.momentyPlastyczne);
  const gatunek = useRysowanie((s) => s.gatunekProfili);
  const momenty = useMemo(() => momentyPrzekrojow(u, { momenty: wpisane, gatunek }, nazwaPrzekroju), [u, wpisane, gatunek]);
  const doRachunku = useDeferredValue(momenty);
  const { wynik, kombinacja } = useMemo(() => policzNosnosc(u, w, doRachunku), [u, w, doRachunku]);

  return (
    <div className={css.strona}>
      <header className={cssWykresow.nadTabela}>{powrot}</header>
      <div className={css.tresc}>
        {wynik.ok ? <Zniszczona u={u} n={wynik.wynik} /> : <div />}
        <section className={css.opis} aria-label="Nośność graniczna ramy" tabIndex={0}>
          {wynik.ok ? <Opis u={u} w={w} n={wynik.wynik} kombinacja={kombinacja} /> : <p>{wynik.powod}</p>}
          <NosnoscPrzekrojow momenty={momenty} />
        </section>
      </div>
    </div>
  );
}
