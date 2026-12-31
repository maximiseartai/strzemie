/** Skąd wzięło się obciążenie zebrane ze stropu: warstwy, użytkowanie i działanie, które prowadzi do kN/m. */
import { ciezarWarstwy, OPIS_UZYTKOWANIA, TABELA_ODDZIALYWAN, zgodneZeStropem, type Projekt, type Strop } from '@strzemie/silnik';
import { opisaneWarstwy } from '@strzemie/strop';
import { liczba, zapis, zJednostka } from '../format.ts';
import { obciazeniaZeStropu } from '../strop/edycja.ts';
import { rachunek } from '../strop/rachunek.ts';
import css from './notka.module.css';

function skadUzytkowe({ uzytkowanie, q }: Strop): string {
  const { zakres: [od, dokad], zalacznikPL } = OPIS_UZYTKOWANIA[uzytkowanie];
  const norma = od === dokad ? `PN-EN 1991-1-1 podaje ${liczba(od, 'liniowe')}` : `PN-EN 1991-1-1 pozwala przyjąć od ${liczba(od, 'liniowe')} do ${liczba(dokad, 'liniowe')}`;
  return `${norma}${zalacznikPL === null || od === dokad ? '' : `, polski załącznik ${liczba(zalacznikPL, 'liniowe')}`}, przyjęto ${zapis(q, 2)}\u202fkN/m².`;
}

export function RachunekStropu({ strop, projekt }: { strop: Strop; projekt: Projekt }) {
  const obciazenia = obciazeniaZeStropu(projekt, strop.id);
  const { nazwa, dzialanie } = OPIS_UZYTKOWANIA[strop.uzytkowanie];
  const stoiCos = obciazenia.some((o) => o.rodzaj === 'liniowe' && o.zeStropu?.czesc === 'zmienne');
  const zgodne = stoiCos ? zgodneZeStropem(strop, projekt.belka, obciazenia) : obciazenia.every((o) => o.rodzaj === 'liniowe' && opisaneWarstwy(o));
  return (
    <div>
      <h3>{strop.nazwa}: zebranie obciążeń</h3>
      <table className={css.tabela}>
        <thead><tr><th scope="col">Warstwa</th><th scope="col">Grubość</th><th scope="col">Ciężar objętościowy</th><th scope="col">Obciążenie</th></tr></thead>
        <tbody>
          {strop.warstwy.map((w, i) => (
            <tr key={i}>
              <th scope="row">{w.nazwa}</th>
              <td>{'grubosc' in w ? zJednostka(w.grubosc, 'wymiar') : ''}</td>
              <td>{'grubosc' in w ? `${zapis(w.ciezar, 2)}\u202fkN/m³` : ''}</td>
              <td>{zapis(ciezarWarstwy(w), 2)}{'\u202f'}kN/m²</td>
            </tr>
          ))}
          {stoiCos ? <tr><th scope="row" colSpan={3}>{TABELA_ODDZIALYWAN[dzialanie].nazwa}{nazwa === 'Mieszkanie' ? '' : `, ${nazwa.toLowerCase()}`}</th><td>{zapis(strop.q, 2)}{'\u202f'}kN/m²</td></tr> : null}
          {strop.scianki > 0 ? <tr><th scope="row" colSpan={3}>Lekkie ścianki, obciążenie zastępcze</th><td>{zapis(strop.scianki, 2)}{'\u202f'}kN/m²</td></tr> : null}
          {rachunek(strop, projekt.belka, obciazenia).slice(0, stoiCos ? 2 : 1).map((w) => (
            <tr key={w.nazwa}><th scope="row"><b>{w.nazwa} na {stoiCos ? 'belkę' : 'pas płyty'}</b></th><td colSpan={2}>{w.dzialanie}</td><td><b>{w.wynik}</b></td></tr>
          ))}
        </tbody>
      </table>
      <p className={css.dopisek}>
        {zgodne ? '' : 'Obciążenie belki zmieniono potem ręcznie, obowiązuje wartość z tabeli obciążeń. '}
        {stoiCos ? <>Użytkowe: {skadUzytkowe(strop)}</> : null}
        {strop.scianki > 0 ? ' Ścianki, które można przestawić: 6.3.1.2(8).' : ''}
        {strop.redukcja ? <> Obciążenie użytkowe zmniejszono współczynnikiem α<sub>A</sub> według 6.3.1.2(10), dla najkrótszego przęsła.</> : null}
        {strop.rozklad.rodzaj === 'krzyzowo'
          ? ' Płyta leży na czterech bokach. Podzielono ją liniami pod kątem 45° z narożników, więc belkę obciąża trapez albo trójkąt (Concrete Centre, Economic Concrete Frame Elements to Eurocode 2, 8.3.4; IIT Kharagpur, Reinforced Concrete Slabs, lekcja 19). Zakłada to jednakowe oparcie wszystkich boków.'
          : ''}
        {' '}Ciężary: PN-EN 1991-1-1, załącznik A, uzupełniony według PN-82/B-02001.
      </p>
    </div>
  );
}
