/** Drugi poziom: obie drogi normy obok siebie, nośności w oglądanej minucie i temperatura każdego pręta. */
import { CZAS_MAX, type AnalizaPozarowa, type Model, type NosnoscWCzasie, type PostacWPozarze } from '@strzemie/silnik';
import { Calculator } from 'lucide-react';
import { NAZWA_POLOZENIA } from '../dane/opisy.ts';
import { liczba, zJednostka } from '../format.ts';
import { pokazObliczenia } from '../stan/widok.ts';
import przekrojCss from '../przekroj/przekroj.module.css';
import { Przycisk } from '../ui/index.tsx';
import { rzedyPretow, type PretWOgniu } from './prety.ts';
import { NAZWA_POSTACI, okolo } from './slowa.ts';
import { wChwili } from './stan.ts';
import css from './pozar.module.css';
import { zKropka } from '@strzemie/silnik/zapis';
import { wymagane } from '@strzemie/silnik/krotki';

interface Props {
  model: Model;
  pozar: AnalizaPozarowa;
  x: number;
  minuta: number;
}

export function Szczegoly({ model, pozar, x, minuta }: Props) {
  const { tablica, przebieg, sprawdzenia } = pozar;
  const zObliczeniami = (id: string, nazwa: string) =>
    (sprawdzenia.some((s) => s.id === `pozar-${id}` && s.status !== 'nieDotyczy') ? <Przycisk znak={Calculator} onClick={() => pokazObliczenia(`pozar-${id}`)}>{nazwa}</Przycisk> : nazwa);
  const postacie = (Object.entries(przebieg) as [PostacWPozarze, NosnoscWCzasie | null][]).flatMap(([id, p]) => (p ? [{ id, p }] : []));
  return (
    <div className={przekrojCss.tabele}>
      <dl className={css.drogi}>
        <div><dt>{zObliczeniami(pozar.przyczyna, 'Obliczenie')}</dt><dd>{okolo(pozar.czas)}</dd></div>
        <div><dt>{zObliczeniami('tablica', 'Tablica normy')}</dt><dd>{!tablica.stosuje ? 'nie dotyczy' : tablica.klasa > 0 ? `R\u00a0${tablica.klasa}` : 'mniej niż R\u00a030'}</dd></div>
      </dl>
      {tablica.stosuje ? null : <p>{tablica.powod}</p>}
      <table className={`${przekrojCss.tabela} ${css.postacie}`}>
        <caption className="tylko-czytnik">Nośność w pożarze</caption>
        <thead><tr><th scope="col"><span className="tylko-czytnik">Nośność</span></th><th scope="col">po {minuta} min</th><th scope="col">obciążenie</th><th scope="col">wystarcza na</th></tr></thead>
        <tbody>
          {postacie.map(({ id, p }) => {
            const wielkosc = p.jednostka === 'kN' ? 'sila' : 'moment';
            return (
              <tr key={id}>
                <th scope="row">{zObliczeniami(id, NAZWA_POSTACI[id])} <span className={przekrojCss.cichy}>{p.jednostka}</span></th>
                <td>{liczba(wChwili(p.nosnosc, minuta), wielkosc)}</td>
                <td>{liczba(p.skutek, wielkosc)}</td>
                <td>{p.czas >= CZAS_MAX ? '≥ ' : ''}{Math.floor(p.czas / 5) * 5}{'\u202f'}min</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Prety model={model} rzedy={rzedyPretow(model, pozar, x)} minuta={minuta} />
    </div>
  );
}

/** Pręty symetryczne względem osi mają tę samą temperaturę, więc są jednym wierszem. */
function Prety({ model, rzedy, minuta }: { model: Model; rzedy: readonly PretWOgniu[][]; minuta: number }) {
  const jednakowe = rzedy.flatMap((r) => [...Map.groupBy(r, (p) => `${p.idGrupy}/${zKropka(p.y, 1)}/${zKropka(p.temperatura(minuta), 3)}`).values()]);
  if (jednakowe.length === 0) return null;
  return (
    <table className={przekrojCss.tabela}>
      <caption className="tylko-czytnik">Temperatura prętów</caption>
      <thead><tr><th scope="col"><span className="tylko-czytnik">Pręty</span></th><th scope="col">od osi</th><th scope="col">temperatura</th><th scope="col">zostało siły</th></tr></thead>
      <tbody>
        {jednakowe.map((prety) => {
          const [p] = prety as [PretWOgniu];
          const polozenie = wymagane(model.projekt.zbrojenie.prety.find((g) => g.id === p.idGrupy), 'pręt').polozenie;
          return (
            <tr key={p.klucz}>
              <th scope="row">{prety.length}⌀{liczba(p.srednica, 'wymiar')} <span className={przekrojCss.cichy}>{NAZWA_POLOZENIA[polozenie].toLowerCase()}</span></th>
              <td>{zJednostka(Math.abs(p.z), 'wymiar')}</td>
              <td>{zJednostka(p.temperatura(minuta), 'temperatura')}</td>
              <td>{zJednostka(p.reszta(minuta) * 100, 'procent')}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
