/** Rysy i ugięcie dwiema drogami obok siebie: uproszczoną, która mówi, czy trzeba liczyć, i dokładną, którą program liczy zawsze. */
import { useMemo, useState } from 'react';
import { Calculator } from 'lucide-react';
import { dwieDrogi, type DwieDrogi as Drogi } from '@strzemie/silnik';
import { liczba, zapis, zJednostka } from '../format.ts';
import { pokazObliczenia } from '../stan/widok.ts';
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { Odnosnik } from '../ui/przejscia.tsx';
import { Pojecie } from './Pojecie.tsx';
import { Tok } from './Slad.tsx';
import { KrokPoKroku, type Props } from './Studia.tsx';
import studia from './studia.module.css';
import { zapiszPare } from './zapis.ts';
import css from './wymiarowanie.module.css';

const NAZWA = { rysa: 'Rysy', ugiecie: 'Ugięcie' } as const;
/** Granicę zaokrągla się w dół, żeby 25,04 nie wyglądało jak zgoda na 25,1. */
const wDol = (v: number): string => zapis(Math.floor(v * 10 + 1e-9) / 10, 1);

function uproszczenie({ rodzaj, uproszczona: u }: Drogi): string {
  if (!u) return '–';
  const znak = u.wystarcza ? '≤' : '>';
  return rodzaj === 'rysa' ? `⌀${zapis(u.wartosc, 0)} ${znak} ⌀${wDol(u.granica)}` : `${liczba(u.wartosc, 'sila')} ${znak} ${wDol(u.granica)}`;
}

function dokladnie({ dokladna: s }: Drogi): string {
  const para = zapiszPare(s.wartosc, s.granica, s.jednostka);
  return `${para.wartosc} ${s.wartosc <= s.granica ? '≤' : '>'} ${para.granica}`;
}

export function DwieDrogi({ wynik, nauka, onNauka }: Props) {
  const drogi = useMemo(() => dwieDrogi(wynik), [wynik]);
  const [nr, wybierz] = useState(0);
  const wybrana = drogi[nr] ?? drogi[0];
  if (!wybrana) return <p className={studia.czesc}>Uproszczenia z normy są na zginanie tylko w pionie. Rysy i ugięcie tej belki są policzone dokładnie, w grupie „Użytkowanie”.</p>;
  const { uproszczona, powod, dokladna, rodzaj, gdzie } = wybrana;
  return (
    <div className={studia.czesc}>
      <table className={css.tabela} aria-label="Rysy i ugięcie, uproszczenie i dokładny rachunek">
        <thead>
          <tr>
            <th scope="col">Co i gdzie</th>
            <th scope="col"><Pojecie tytul="Droga uproszczona" tresc="Przy rysach największa średnica prętów z tablicy 7.2N, przy ugięciu smukłość l/d. Gdy warunek jest spełniony, norma pozwala nie liczyć dokładnie.">Uproszczenie</Pojecie></th>
            <th scope="col"><Pojecie tytul="Dokładny rachunek" tresc="Szerokość rysy i ugięcie po latach, z pełzaniem i skurczem. To one decydują o belce.">Dokładnie</Pojecie></th>
          </tr>
        </thead>
        <tbody>
          {drogi.map((q, i) => (
            <tr key={q.dokladna.id} data-wybrany={q === wybrana || undefined} onClick={() => wybierz(i)}>
              <th scope="row"><Odnosnik aria-pressed={q === wybrana}>{NAZWA[q.rodzaj]}, {q.gdzie}</Odnosnik></th>
              <td>{nauka ? '?' : uproszczenie(q)}</td>
              <td data-zle={q.dokladna.status === 'przekroczone' || undefined}>{nauka ? '?' : dokladnie(q)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className={studia.gora}>
        <h4>{NAZWA[rodzaj]}, {gdzie}</h4>
        <Przyciski>
          <Przycisk znak={Calculator} onClick={() => pokazObliczenia(dokladna.id)}>Dokładny rachunek</Przycisk>
          {uproszczona ? <KrokPoKroku nauka={nauka} onNauka={onNauka} /> : null}
        </Przyciski>
      </div>
      <p>{powod ?? (nauka ? null : zdanie(wybrana))}</p>
      {uproszczona ? <Tok key={dokladna.id} kroki={uproszczona.kroki} nauka={nauka} /> : null}
    </div>
  );
}

function zdanie({ rodzaj, uproszczona, dokladna }: Drogi): string {
  const co = rodzaj === 'rysa' ? 'rysy' : 'ugięcia';
  const dobra = dokladna.status !== 'przekroczone';
  if (uproszczona!.wystarcza) return dobra ? `Uproszczenie wystarcza: norma pozwala nie liczyć ${co}. Dokładny rachunek to potwierdza.` : `Uproszczenie pozwoliłoby nie liczyć ${co}, ale dokładny rachunek wychodzi gorzej, więc to jemu trzeba wierzyć.`;
  const ile = rodzaj === 'rysa' ? `Rysa ma ${zJednostka(dokladna.wartosc, 'rysa')}` : `Ugięcie ma ${zJednostka(dokladna.wartosc, 'ugiecie')}`;
  return `Uproszczenie nie wystarcza, więc ${co} trzeba policzyć. ${ile} i ${dobra ? 'mieści się w granicy' : 'przekracza granicę'}.`;
}
