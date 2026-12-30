/** Miejsce na tabelę sił ze schowka i to, co program z niej odczytał. */
import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import type { WynikSil } from '@strzemie/silnik';
import { wykorzystanie, zJednostka } from '../format.ts';
import { odmiana } from '../dane/opisy.ts';
import { Przycisk, Segmenty, Wybor } from '../ui/index.tsx';
import type { OdczytanaTabela } from './liczby.ts';
import { useRoznica } from './stan.ts';
import css from './roznica.module.css';

type Tabela = NonNullable<ReturnType<typeof useRoznica.getState>['tabela']>;
const WSZYSTKIE = '\0';

export default function Tabela({ tabela, odczytana, sprawdzenie }: { tabela: Tabela; odczytana: OdczytanaTabela | null; sprawdzenie: WynikSil | null }) {
  const pole = useRef<HTMLTextAreaElement>(null);
  const zmien = (z: Partial<Tabela>) => useRoznica.setState({ tabela: { ...tabela, ...z }, wlaczony: null });
  useEffect(() => { if (tabela.tekst === '') pole.current?.focus(); }, [tabela.tekst]);
  const t = odczytana?.tabela;
  return (
    <section className={css.pytanie} aria-label="Tabela ze schowka">
      <div className={css.tytulTabeli}>
        <label htmlFor="tabela-sil">Tabela z siłami</label>
        <Przycisk znak={X} ikona="Usuń tabelę" onClick={() => useRoznica.setState({ tabela: null, wlaczony: null })} />
      </div>
      <textarea
        ref={pole} id="tabela-sil" className={css.schowek} rows={tabela.tekst === '' ? 6 : 3} spellCheck={false} value={tabela.tekst} placeholder={'x\tM\tV\tN'}
        aria-describedby="odczyt-tabeli" onChange={(e) => zmien({ tekst: e.target.value, odwrocM: null, przypadek: null })}
      />
      <div id="odczyt-tabeli" className={css.odczyt}>
        {tabela.tekst.trim() === '' ? null : !odczytana || !t ? <p>Nie widzę tu tabeli z liczbami. Potrzebne są kolumny z położeniem i momentem.</p> : (
          <p>{`Odczytano ${t.wiersze.length} ${odmiana(t.wiersze.length, 'wiersz', 'wiersze', 'wierszy')}.${t.bezNaglowka ? ' Tabela nie ma nagłówka, więc kolumny to po kolei x, M, V i N.' : ''}${odczytana.problem ? ` ${odczytana.problem}` : ''}`}</p>
        )}
        {t && t.niezrozumiane.length > 0 ? <Niezrozumiane lista={t.niezrozumiane} /> : null}
      </div>
      {odczytana ? (
        <>
          <div className={css.wiersz}>
            <span className={css.nazwa}>Dodatni moment rozciąga</span>
            <Segmenty nazwa="Dodatni moment rozciąga" wartosc={odczytana.odwrocM ? 'gora' : 'dol'} opcje={[{ wartosc: 'dol', etykieta: 'Dół' }, { wartosc: 'gora', etykieta: 'Górę' }]} onZmiana={(v) => zmien({ odwrocM: v === 'gora' })} />
          </div>
          {odczytana.przypadki.length > 1 ? (
            <div className={css.wiersz}>
              <span className={css.nazwa}>Przypadek</span>
              <Wybor
                nazwa="Przypadek" wartosc={tabela.przypadek ?? WSZYSTKIE} onZmiana={(v) => zmien({ przypadek: v === WSZYSTKIE ? null : v })}
                opcje={[{ wartosc: WSZYSTKIE, etykieta: 'Wszystkie' }, ...odczytana.przypadki.map((p) => ({ wartosc: p, etykieta: p }))]}
              />
            </div>
          ) : null}
          {sprawdzenie ? (
            <p data-zle={sprawdzenie.wytezenie > 1 || undefined} className={css.sprawdzenie}>
              {`Ten przekrój ${sprawdzenie.wytezenie > 1 ? 'nie wytrzyma' : 'wytrzyma'} sił z tabeli. Najgorzej jest w ${zJednostka(sprawdzenie.x, 'polozenie')}, ${sprawdzenie.rodzaj === 'zginanie' ? 'zginanie' : 'ścinanie'} ${wykorzystanie(sprawdzenie.wytezenie)}.`}
            </p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

/** Której linii program nie zrozumiał i dlaczego. Więcej niż kilka nikomu nie pomoże, a powód zwykle jest ten sam. */
export function Niezrozumiane({ lista }: { lista: readonly { linia: number; tekst: string; powod: string }[] }) {
  const POKAZ = 4;
  return (
    <ul className={css.niezrozumiane} aria-label="Czego nie zrozumiałem">
      {lista.slice(0, POKAZ).map((n) => <li key={`${n.linia}${n.powod}`}>{n.linia > 0 ? <><b>Linia {n.linia}.</b> </> : null}{n.powod}{n.tekst ? <code>{n.tekst}</code> : null}</li>)}
      {lista.length > POKAZ ? <li>{`I jeszcze ${lista.length - POKAZ} ${odmiana(lista.length - POKAZ, 'taka linia', 'takie linie', 'takich linii')}.`}</li> : null}
    </ul>
  );
}
