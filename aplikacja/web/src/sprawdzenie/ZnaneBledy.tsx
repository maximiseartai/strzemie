/** Gdzie obliczenie odbiega od pomiaru, co jeszcze jest źle i co już naprawiliśmy. */
import { zapis } from '../format.ts';
import { Zwiniete } from './Czesci.tsx';
import type { DaneSprawdzenia, ZnanyBlad } from './typy.ts';
import { data, roznicaBadania, zakres } from './zapis.ts';
import css from './sprawdzenie.module.css';

export function ZnaneBledy({ pomylki, bledy }: { pomylki: DaneSprawdzenia['pomylki']; bledy: readonly ZnanyBlad[] }) {
  const naprawione = bledy.filter((b) => b.naprawiony !== null);
  return (
    <>
      <table className={css.zestawienie}>
        <thead><tr><th scope="col">Gdzie program się myli</th><th scope="col">Belek</th><th scope="col">Typowa różnica</th><th scope="col">9 na 10 belek</th></tr></thead>
        <tbody>
          {pomylki.map((p) => (
            <tr key={p.nazwa}>
              <th scope="row">{p.nazwa}</th>
              <td data-nazwa="Belek">{zapis(p.liczba, 0)}{p.zIlu === undefined ? '' : ` z ${zapis(p.zIlu, 0)}`}</td>
              <td data-nazwa="Typowa różnica">{p.typowa === undefined ? '' : roznicaBadania(p.typowa)}</td>
              <td data-nazwa={p.liczba === 2 ? 'Obie belki' : '9 na 10 belek'}>{p.od === undefined || p.do === undefined ? '' : p.liczba === 2 ? `${roznicaBadania(p.od)} i ${roznicaBadania(p.do)}` : zakres(p.od, p.do)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Bledy lista={bledy.filter((b) => b.naprawiony === null)} />
      <Zwiniete nazwa={`Naprawione, ${zapis(naprawione.length, 0)}`}><Bledy lista={naprawione} /></Zwiniete>
    </>
  );
}

const Bledy = ({ lista }: { lista: readonly ZnanyBlad[] }) => (
  <ul className={css.bledy}>
    {lista.map((b) => (
      <li key={b.tytul}>
        <h3>{b.tytul}</h3>
        <span className={css.drobne}>{b.naprawiony ? 'naprawiony' : 'znany od'} {data(b.naprawiony ?? b.znaleziony)}</span>
        <p>{b.skutek}</p>
      </li>
    ))}
  </ul>
);
