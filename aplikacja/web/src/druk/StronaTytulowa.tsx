import { Kawalki, type Sekcja } from '../notka/Strony.tsx';
import { jestTytulowa, wierszeTytulowej, type DaneTytulowe } from './tytulowa.ts';
import css from './tytulowa.module.css';

export function zeStronaTytulowa(sekcje: readonly Sekcja[], projekt: string, dane: DaneTytulowe, data: string): Sekcja[] {
  const [pierwsza, ...reszta] = sekcje;

  if (!pierwsza || !jestTytulowa(dane)) return [...sekcje];
  const temat = dane.temat.trim();

  const tresc = (
    <Kawalki>
      <div className={css.strona}>
        <h1>{temat || projekt}</h1>
        {temat && temat !== projekt ? <p>{projekt}</p> : null}
        <dl>{wierszeTytulowej(dane, data).map(([podpis, wartosc]) => <div key={podpis}><dt>{podpis}</dt><dd>{wartosc}</dd></div>)}</dl>
      </div>
    </Kawalki>
  );

  return [{ klucz: 'strona-tytulowa', tytul: null, tresc }, { ...pierwsza, odNowejStrony: true }, ...reszta];
}
