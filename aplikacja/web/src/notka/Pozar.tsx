/** Pożar w notce: założenia, wynik z obu dróg normy i nośność w chwili, której wymaga budynek. */
import type { AnalizaPozarowa, Projekt } from '@strzemie/silnik';
import { zapis, zJednostka } from '../format.ts';
import { NORMA_POZARU } from '../obliczenia/norma.ts';
import { TekstNaKartce } from './TekstNaKartce.tsx';
import { KRUSZYWO, NAZWA_POSTACI, nazwaKlasy, okolo, poMinucie, STRONY } from '../pozar/slowa.ts';
import { poczatkowaMinuta, wChwili } from '../pozar/stan.ts';
import { Kawalki } from './Strony.tsx';
import css from './notka.module.css';
import { klucze, wymagane } from '@strzemie/silnik/krotki';

export function Pozar({ projekt, pozar }: { projekt: Projekt; pozar: AnalizaPozarowa }) {
  const { wymagana, strony, kruszywo, stalNaZimno, wilgotnosc, oslona } = wymagane(projekt.pozar, 'ustawienia pożaru');
  const { tablica, przebieg } = pozar;
  const minuta = poczatkowaMinuta(projekt, pozar);
  const postacie = klucze(przebieg).flatMap((id) => {
    const p = przebieg[id];

    return p ? [{ id, p }] : [];
  });

  return (
    <Kawalki>
      <p><TekstNaKartce>{pozar.zdanie}</TekstNaKartce></p>
      <table className={css.tabela}>
        <thead><tr><th scope="col">Nośność</th><th scope="col">{poMinucie(minuta)}</th><th scope="col">Skutek obciążenia</th><th scope="col">x</th><th scope="col">Wystarcza na</th></tr></thead>
        <tbody>
          {postacie.map(({ id, p }) => {
            const wielkosc = p.jednostka === 'kN' ? 'sila' : 'moment';
            return (
              <tr key={id}>
                <th scope="row">{NAZWA_POSTACI[id]}</th>
                <td>{zJednostka(wChwili(p.nosnosc, minuta), wielkosc)}</td>
                <td>{zJednostka(p.skutek, wielkosc)}</td>
                <td>{zJednostka(p.x, 'polozenie')}</td>
                <td>{okolo(p.czas)}</td>
              </tr>
            );
          })}
          <tr><th scope="row" colSpan={4}>Tablice normy, 5.6{tablica.stosuje ? '' : `. ${tablica.powod}`}</th><td>{!tablica.stosuje ? '' : tablica.klasa > 0 ? `R\u00a0${tablica.klasa}` : 'mniej niż R\u00a030'}</td></tr>
        </tbody>
      </table>
      <p className={css.dopisek}>
        {NORMA_POZARU}, pożar standardowy ISO 834. Wymaganie: {nazwaKlasy(wymagana)}. Ogień grzeje: {STRONY[strony].toLowerCase()}.
        Kruszywo {KRUSZYWO[kruszywo].toLowerCase()}, wilgotność betonu {zapis(wilgotnosc, 1)}%{oslona > 0 ? `, osłona równoważna ${zJednostka(oslona, 'wymiar')} betonu` : ''}
        {stalNaZimno === null ? '' : `, pręty walcowane na ${stalNaZimno ? 'zimno' : 'gorąco'}`}.
      </p>
    </Kawalki>
  );
}
