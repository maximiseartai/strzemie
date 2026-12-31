/** Krzywa nośności, a pod nią przekrój w chwili, w której nośność się kończy. Wskazany punkt krzywej pokazuje w nim swoją oś obojętną. */
import type { ReactNode } from 'react';
import { liczba, zapis, zJednostka } from '../format.ts';
import { zakonczGestUkladu, zmienUklad, useZeStropu } from '../stan/uklad.ts';
import { Segmenty } from '../ui/index.tsx';
import { mozliwe, odczytajSily, opisPretow, zmienSily, type SilyZestawu } from '@strzemie/edycja/slup';
import { RysunekPrzekroju, useStanPrzekroju } from './Przekroj.tsx';
import { useRozmiar } from './rozmiar.ts';
import { ustawStan, useStanSlupa } from './stan.ts';
import type { PropsWidoku } from './useSlup.ts';
import { WykresMN, type NaPrzesuniecie } from './WykresMN.tsx';
import { najgorszyKierunek, razemGorzej, type Kierunek, type PoliczonySlup } from './wynik.ts';
import css from './slup.module.css';

/** Wybrany kierunek, a bez wyboru ten najgorszy. „Oba naraz” znika, gdy niczego nie dodaje. */
export function useKierunek(w: PoliczonySlup, nr: number): Kierunek {
  const wybrany = useStanSlupa((s) => s.kierunek);
  const z = w.s.wynik.zestawy[nr]!;
  return wybrany && (wybrany !== 'ukosnie' || razemGorzej(z)) ? wybrany : najgorszyKierunek(z);
}

const NAZWA: Record<Kierunek, string> = { pion: 'Oś y', bok: 'Oś z', ukosnie: 'Obie naraz' };
export function WyborKierunku({ w, nr, kierunek }: { w: PoliczonySlup; nr: number; kierunek: Kierunek }) {
  const { kierunki } = w.s.dane;
  const opcje = [
    { wartosc: 'pion' as Kierunek, etykieta: NAZWA.pion, dymek: `Zginanie na wysokości h, ${kierunki.pion.nazwa}` }, { wartosc: 'bok' as Kierunek, etykieta: NAZWA.bok, dymek: `Zginanie na szerokości b, ${kierunki.bok.nazwa}` },
    ...(razemGorzej(w.s.wynik.zestawy[nr]!) ? [{ wartosc: 'ukosnie' as Kierunek, etykieta: NAZWA.ukosnie, dymek: 'Oba momenty razem. Oś obojętna leży ukośnie.' }] : []),
  ];
  return <Segmenty nazwa="Kierunek zginania" wartosc={kierunek} opcje={opcje} onZmiana={(k) => ustawStan({ kierunek: k })} />;
}

const krokM = (v: number, dokladnie: boolean): number => { const k = dokladnie ? 0.1 : Math.abs(v) > 200 ? 5 : 1; return Math.round(v / k) * k; };

/** Punkt z obciążeń w ręku. Moment zmienia się na tym końcu słupa, z którego jest, a drugi koniec zostaje. */
function przesuwanie(w: PoliczonySlup, nr: number, kierunek: Kierunek): { rusz: NaPrzesuniecie; koniec: () => void } {
  const wolno = mozliwe(w.u);
  return {
    koniec: zakonczGestUkladu,
    rusz: (M, N, dokladnie) => zmienUklad((u) => {
      const s = odczytajSily(u, nr);
      const nowe: Partial<SilyZestawu> = { N: Math.max(0, Math.round(N / (dokladnie ? 1 : 10)) * (dokladnie ? 1 : 10)) };
      const ustaw = (gora: 'gora' | 'goraBok', dol: 'dol' | 'dolBok', v: number) => {
        const naDole = wolno.dol && (!wolno.gora || Math.abs(s[dol]) > Math.abs(s[gora]));
        if (naDole) nowe[dol] = krokM(v, dokladnie);
        else if (wolno.gora) nowe[gora] = krokM(v, dokladnie);
      };
      if (kierunek === 'pion') ustaw('gora', 'dol', M);
      else if (kierunek === 'bok') ustaw('goraBok', 'dolBok', M);
      else {
        // Moment wypadkowy rośnie w tym kierunku, w którym już działa.
        const [a, b] = [Math.abs(s.gora) >= Math.abs(s.dol) ? s.gora : s.dol, Math.abs(s.goraBok) >= Math.abs(s.dolBok) ? s.goraBok : s.dolBok];
        const teraz = Math.hypot(a, b);
        const m = Math.max(M, 0);
        if (teraz < 0.05) ustaw('gora', 'dol', m);
        else { ustaw('gora', 'dol', (a / teraz) * m); if (b !== 0) ustaw('goraBok', 'dolBok', (b / teraz) * m); }
      }
      return zmienSily(u, nr, nowe);
    }, 'punkt'),
  };
}

export function NosnoscSlupa({ w, idPreta, nr, sam, telefon }: PropsWidoku) {
  const kierunek = useKierunek(w, nr);
  const swoje = useZeStropu() === null && sam;
  const [ref, { szer, wys }] = useRozmiar<HTMLDivElement>();
  const [refP, p] = useRozmiar<HTMLDivElement>();
  return (
    <>
      <section className={css.wykres} aria-label="Nośność">
        <div className={css.naglowek}><h2>Nośność</h2><WyborKierunku w={w} nr={nr} kierunek={kierunek} /></div>
        <div ref={ref} className={css.poleWykresu}>
          {szer > 0 && wys > 0 ? <WykresMN w={w} nr={nr} kierunek={kierunek} szer={szer} wys={wys} waski={szer < 380} onPrzesun={swoje ? przesuwanie(w, nr, kierunek) : null} /> : null}
        </div>
      </section>
      {telefon ? null : (
        <section className={css.przekroj} aria-label="Przekrój">
          <div ref={refP} className={css.poleRysunku}>{p.szer > 0 ? <RysunekPrzekroju w={w} idPreta={idPreta} nr={nr} kierunek={kierunek} szer={p.szer} wys={p.wys} /> : null}</div>
          <Fakty w={w} nr={nr} kierunek={kierunek} />
        </section>
      )}
    </>
  );
}

function Fakty({ w, nr, kierunek }: { w: PoliczonySlup; nr: number; kierunek: Kierunek }) {
  const stan = useStanPrzekroju(w, nr, kierunek);
  const { geometria: g } = w.s.wynik;
  const eyd = w.s.dane.stal.fyk / w.e.parametry.gammaS / w.s.dane.stal.Es;
  const fakt = (nazwa: string, tresc: ReactNode) => <div><dt>{nazwa}</dt><dd>{tresc}</dd></div>;
  return (
    <dl className={css.fakty}>
      {fakt('Pręty', `${opisPretow(w.e.zbrojenie.prety)}, ${zJednostka(g.As / 100, 'pole')}, ${zapis((100 * g.As) / g.A, 1)}% przekroju`)}
      {stan ? fakt('Strefa ściskana na granicy', Number.isFinite(stan.opis.x) && stan.opis.x < stan.opis.d1 ? zJednostka(stan.opis.x, 'wymiar') : 'cały przekrój') : null}
      {stan ? fakt('Skrajne pręty na granicy', `${liczba(1000 * stan.opis.epsStali, 'promile')}\u202f‰, ${stan.opis.epsStali > eyd ? 'płyną' : stan.opis.epsStali > 0 ? 'rozciągane' : 'ściskane'}`) : fakt('Na granicy', 'Sama siła jest za duża dla tego przekroju.')}
    </dl>
  );
}
