/** Dwie belki obok siebie: co się zmieni, gdy zmieni się przekrój albo cokolwiek innego. */
import { useRef } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { Check, Undo2, X } from 'lucide-react';
import { idKsztaltu, type Projekt, type Uwaga } from '@strzemie/silnik';
import { wykorzystanie, zapis } from '../format.ts';
import { wymiaryZewnetrzne } from '../przekroj/nazwa.ts';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import WyborKsztaltu from '../przekroj/WyborKsztaltu.tsx';
import { useProjekt, zakonczGest, zmienProjekt } from '../stan/projekt.ts';
import { Przycisk, Segmenty } from '../ui/index.tsx';
import { policz, roznica, WIERSZE, wniosek, zapisRoznicy, type Liczby } from './liczby.ts';
import Rysunki from './Rysunki.tsx';
import Sily from './Sily.tsx';
import { paraKsztaltow, paraZmian, usePorownanie, zamknijPorownanie, type Para, type Tryb } from './stan.ts';
import css from './porownanie.module.css';

export { otworzPorownanie } from './stan.ts';

/** Część belki, którą pokazujemy, gdy różni się po zmianach. */
export interface Cecha {
  nazwa: string;
  wartosc: (p: Projekt) => unknown;
  opis: (p: Projekt) => string;
}

const TRYBY = [{ wartosc: 'ksztalt', etykieta: 'Inny kształt' }, { wartosc: 'zmiana', etykieta: 'Przed zmianami' }] as const;

export default function Porownanie({ cechy }: { cechy: readonly Cecha[] }) {
  const otwarte = usePorownanie((s) => s.tryb !== null);
  // Fokus na oknie, a nie na przycisku zamykania, bo tam od razu wyskakiwałby jego dymek.
  const okno = useRef<HTMLDivElement>(null);
  return (
    <Dialog.Root open={otwarte} onOpenChange={(o) => { if (!o) zamknijPorownanie(); }}>
      <Dialog.Portal>
        <Dialog.Backdrop className={css.tlo} />
        <Dialog.Popup ref={okno} initialFocus={okno} className={css.okno}><Tresc cechy={cechy} /></Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Tresc({ cechy }: { cechy: readonly Cecha[] }) {
  const projekt = useProjekt((s) => s.projekt);
  const poczatek = useProjekt((s) => (s.okno ? s.okno.naPoczatku() : (s.przeszlosc[0] ?? null)));
  const ksztalt = usePorownanie((s) => s.ksztalt);
  const tryb = usePorownanie((s) => (s.tryb === 'zmiana' && poczatek ? 'zmiana' : 'ksztalt'));
  const para = tryb === 'zmiana' && poczatek ? paraZmian(poczatek, projekt) : paraKsztaltow(projekt, ksztalt);
  const [a, b] = [policz(para.a.projekt), policz(para.b.projekt)];
  const skrecana = [a, b].some(({ wynik }) => wynik.ok && wynik.analiza.stany.sgn.sily.T.some((T) => Math.abs(T) > 0.05));

  const przyjmij = (nowy: Projekt) => {
    zakonczGest();
    zmienProjekt(() => nowy);
    zamknijPorownanie();
  };
  return (
    <>
      <header className={css.naglowek}>
        <Dialog.Title className={css.wniosek}>
          {a.liczby && b.liczby ? wniosek(a.liczby, b.liczby, para.a.podmiot, para.b.podmiot, skrecana) : `${(b.liczby ? para.a : para.b).podmiot}: tego nie da się policzyć`}
        </Dialog.Title>
        <Dialog.Close render={<Przycisk znak={X} ikona="Zamknij" />} />
      </header>
      <div className={css.sterowanie}>
        {poczatek ? <Segmenty<Tryb> nazwa="Z czym porównać" wartosc={tryb} opcje={TRYBY} onZmiana={(t) => usePorownanie.setState({ tryb: t })} /> : null}
        {tryb === 'ksztalt'
          ? <div className={css.ksztalty}><WyborKsztaltu wartosc={ksztalt} bez={idKsztaltu(projekt.przekroj)} onZmiana={(id) => usePorownanie.setState({ ksztalt: id })} /></div>
          : <Zmienione para={para} cechy={cechy} />}
      </div>
      {a.wynik.ok && b.wynik.ok && a.liczby && b.liczby ? (
        <Zestawienie para={para} a={a.wynik} b={b.wynik} liczbyA={a.liczby} liczbyB={b.liczby} />
      ) : <Powody uwagi={[a, b].flatMap(({ wynik }) => (wynik.ok ? [] : wynik.uwagi))} />}
      <footer className={css.stopka}>
        {tryb === 'ksztalt'
          ? <Przycisk znak={Check} wariant="glowny" onClick={() => przyjmij(para.b.projekt)}>Przyjmij {para.b.nazwa.toLocaleLowerCase('pl')}</Przycisk>
          : <Przycisk znak={Undo2} onClick={() => przyjmij(para.a.projekt)}>Przywróć belkę sprzed zmian</Przycisk>}
      </footer>
    </>
  );
}

type Ok = Extract<ReturnType<typeof policz>['wynik'], { ok: true }>;

function Zestawienie({ para, a, b, liczbyA, liczbyB }: { para: Para; a: Ok; b: Ok; liczbyA: Liczby; liczbyB: Liczby }) {
  const [ramka, szerokosc] = useSzerokosc(680);
  const waski = szerokosc < 560;
  return (
    <div className={css.tresc}>
      <div ref={ramka} className={css.lewa}>
        <div className={css.podpisy} data-waski={waski || undefined}>
          {[para.a, para.b].map((s, i) => (
            <div key={s.nazwa}>
              <Probka przerywana={i === 0} /> <b>{s.nazwa}</b> <span>{wymiaryZewnetrzne(s.projekt.przekroj)}</span>
            </div>
          ))}
        </div>
        <Rysunki a={a} b={b} szerokosc={szerokosc} waski={waski} />
      </div>
      <div>
        <Tabela para={para} a={liczbyA} b={liczbyB} />
        {para.komunikat ? <p className={css.komunikat}>{para.komunikat}</p> : null}
      </div>
      <Sily a={a} b={b} szerokosc={szerokosc} waski={waski} />
    </div>
  );
}

/** Kawałek linii, którą dana belka ma na wykresach. */
const Probka = ({ przerywana }: { przerywana: boolean }) => (
  <svg width="20" height="8" aria-hidden><line x1="0" x2="20" y1="4" y2="4" className={przerywana ? css.wzor : css.druga} /></svg>
);

function Tabela({ para, a, b }: { para: Para; a: Liczby; b: Liczby }) {
  const przekroczone = a.wytezenie > 1 || b.wytezenie > 1;
  return (
    <table className={css.tabela}>
      <thead>
        <tr><th scope="col"><span className="tylko-czytnik">Wielkość</span></th><th scope="col">{para.a.nazwa}</th><th scope="col">{para.b.nazwa}</th><th scope="col">Różnica</th></tr>
      </thead>
      <tbody>
        {przekroczone ? (
          <tr>
            <th scope="row">Wykorzystanie</th>
            {[a, b].map((l, i) => <td key={i} data-zle={l.wytezenie > 1 || undefined}>{wykorzystanie(l.wytezenie)}</td>)}
            <td />
          </tr>
        ) : null}
        {WIERSZE.map((w) => (
          <tr key={w.klucz}>
            <th scope="row">{w.nazwa}{w.symbol ? <> <i>{w.symbol[0]}</i><sub>{w.symbol[1]}</sub></> : null} <span>{w.jednostka}</span></th>
            <td>{zapis(a[w.klucz], w.miejsca)}</td>
            <td>{zapis(b[w.klucz], w.miejsca)}</td>
            <td>{zapisRoznicy(roznica(a[w.klucz], b[w.klucz]))}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Zmienione({ para, cechy }: { para: Para; cechy: readonly Cecha[] }) {
  const { a: { projekt: przed }, b: { projekt: po } } = para;
  const rozne = cechy.filter((c) => JSON.stringify(c.wartosc(przed)) !== JSON.stringify(c.wartosc(po)));
  if (rozne.length === 0) return <p>Obie belki są takie same.</p>;
  return (
    <ul className={css.zmienione}>
      {rozne.map((c) => {
        const [stara, nowa] = [c.opis(przed), c.opis(po)];
        return <li key={c.nazwa}><span>{c.nazwa}</span> {stara === nowa ? nowa : <>{stara} → {nowa}</>}</li>;
      })}
    </ul>
  );
}

const Powody = ({ uwagi }: { uwagi: readonly Uwaga[] }) => <ul className={css.powody}>{uwagi.map((u) => <li key={u.pole + u.tresc}>{u.tresc}</li>)}</ul>;
