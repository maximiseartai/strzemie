import { useMemo, type ReactNode } from 'react';
import { Pause, Play } from 'lucide-react';
import { osOdksztalcona, type StatecznoscRamy, type Uklad } from '@strzemie/uklady';
import { liczba, zapis } from '../format.ts';
import { useKolysanie } from '../stan/kolysanie.ts';
import { Przycisk, Pusto } from '../ui/index.tsx';
import cssWykresow from '../wykresy/wykresy.module.css';
import { jestKratownica } from '@strzemie/edycja/uklad';
import { CZESCI_RUCHU, rownomiernie, RysunekRuchu, type KsztaltPreta } from './RuchRamy.tsx';
import css from './ruch.module.css';
import { policzWyboczenie, wierszeWyboczenia, zalozeniaWyboczenia, zdanieDrugiegoRzedu, zdanieKratownicy, zdanieWyboczenia } from './wyboczenie.ts';
import type { Obliczona } from './wynik.ts';

const MM_NA_M = 1000;

const ksztaltPostaci = (u: Uklad, { postac }: StatecznoscRamy): KsztaltPreta[] => u.prety.map((_, nr) => rownomiernie(osOdksztalcona(postac.wynik, postac.stan, nr, CZESCI_RUCHU).map((v) => v / MM_NA_M)));

function Slupy({ u, s }: { u: Uklad; s: StatecznoscRamy }) {
  const wiersze = wierszeWyboczenia(u, s);

  return (
    <section>
      <table>
        <thead><tr><th scope="col">Pręt</th><th scope="col">N, kN</th><th scope="col">N kr, kN</th><th scope="col">Długość, m</th><th scope="col">Wyboczeniowa, m</th><th scope="col">Ile długości</th></tr></thead>
        <tbody>
          {wiersze.map(({ klucz, nazwa, N, Nkr, L, l0, decyduje }) => (
            <tr key={klucz}>
              <th scope="row">{nazwa}</th><td>{liczba(N, 'sila')}</td><td>{liczba(Nkr, 'sila')}</td><td>{zapis(L, 2)}</td><td>{decyduje ? zapis(l0, 2) : `(${zapis(l0, 2)})`}</td><td>{decyduje ? zapis(l0 / L, 2) : `(${zapis(l0 / L, 2)})`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {wiersze.every((w) => w.decyduje) ? null : <p className={css.dopisek}>Długość w nawiasie jest za duża i nie opisuje tego pręta. Jest słabo ściskany, a wyboczenie zaczyna się w innym.</p>}
    </section>
  );
}

function Wynik({ u, s, kombinacja }: { u: Uklad; s: StatecznoscRamy; kombinacja: string | null }) {
  const gra = useKolysanie((q) => q.gra);
  const ksztalt = useMemo(() => ksztaltPostaci(u, s), [u, s]);

  return (
    <div className={css.tresc}>
      <RysunekRuchu u={u} ksztalt={ksztalt} wObieStrony opis="Konstrukcja wychylona w postaci wyboczenia" />
      <section className={css.opis} aria-label="Wyboczenie ramy" tabIndex={0}>
        <h2>{zdanieWyboczenia(u, s)}.</h2>
        <p>{jestKratownica(u) ? zdanieKratownicy(s) : zdanieDrugiegoRzedu(s)}</p>
        <div><Przycisk znak={gra ? Pause : Play} onClick={() => useKolysanie.setState({ gra: !gra })}>{gra ? 'Zatrzymaj ruch' : 'Pokaż ruch'}</Przycisk></div>
        <Slupy u={u} s={s} />
        {kombinacja ? <p>Najgorsza kombinacja: {kombinacja}.</p> : null}
        {zalozeniaWyboczenia(u, s).map((z) => <p key={z} className={css.dopisek}>{z}</p>)}
      </section>
    </div>
  );
}

export function WyboczenieRamy({ u, w, powrot }: { u: Uklad; w: Obliczona; powrot: ReactNode }) {
  const { wynik, kombinacja } = useMemo(() => policzWyboczenie(u, w), [u, w]);

  return (
    <div className={css.strona}>
      <header className={cssWykresow.nadTabela}>{powrot}</header>
      {wynik.ok ? <Wynik u={u} s={wynik.wynik} kombinacja={kombinacja} /> : <Pusto>{wynik.uwagi.map((q) => q.tresc).join(' ')}</Pusto>}
    </div>
  );
}
