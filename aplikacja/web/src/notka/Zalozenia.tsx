/** Skąd wzięły się liczby: obciążenia, kombinacje, współczynniki, znaki, norma i zakres programu. */
import { geometriaPrzekroju, PARAMETRY_PL, TABELA_ODDZIALYWAN, type Obciazenie, type Parametry, type Projekt, type Sprawdzenie, type Uwaga } from '@strzemie/silnik';
import { stropObciazenia } from '../dane/edycja.ts';
import { wartoscObciazenia, zmienioneParametry } from '../dane/opisy.ts';
import { liczba, zapis, zJednostka } from '../format.ts';
import { Tekst } from '../obliczenia/Tekst.tsx';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { PARAMETRY, zapiszParametr } from './parametry.tsx';
import { RachunekStropu } from './Strop.tsx';
import { Kawalki } from './Strony.tsx';
import { porcje } from './strony.ts';
import { danePrzyjete, kombinacje, zakresX } from './tresc.ts';
import { pozaZakresem } from './zakres.ts';
import css from './notka.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

function polozenie(o: Obciazenie, L: number): string {
  switch (o.rodzaj) {
    case 'sila':
    case 'moment':
    case 'skrecajacy':
      return `w x = ${zJednostka(o.x, 'polozenie')}`;
    case 'liniowe':
    case 'skrecajace_liniowe':
      return zakresX(o.x1, o.x2, L);
    case 'pojazd':
      return o.przejazd ? `osi ${o.osie.length}, przejazd po całej belce` : `osi ${o.osie.length}, pierwsza w x = ${zJednostka(o.x, 'polozenie')}`;
    case 'temperatura':
      return [
        o.roznica < 0 ? 'dół cieplejszy' : 'góra cieplejsza', o.roznicaBok ? `przód minus tył ${zJednostka(o.roznicaBok, 'temperatura')}` : '', o.rownomierna ? `cały przekrój o ${zJednostka(o.rownomierna, 'temperatura')}` : '',
      ].filter(Boolean).join(', ');
    default:
      return o satisfies never;
  }
}

export function Obciazenia({ projekt }: { projekt: Projekt }) {
  const { obciazenia, ciezarWlasny, parametry: p, belka } = projekt;
  const L = belka.dlugosc;
  const stropy = [...new Map(obciazenia.flatMap((o) => { const s = stropObciazenia(o); return s ? [[s.id, s] as const] : []; })).values()];
  const wieleCzesci = new Set([0, ...belka.podpory.map((s) => s.x), L]).size > 2;
  const wiersze = [
    ...(ciezarWlasny ? [{
      id: 'ciezar', nazwa: 'Ciężar własny belki', dzialanie: TABELA_ODDZIALYWAN.G, gdzie: 'cała długość', mimosrod: 0, odDolu: false,
      wartosc: zJednostka((geometriaPrzekroju(projekt.przekroj).A / 1e6) * projekt.materialy.ciezar, 'liniowe'),
    }] : []),
    ...obciazenia.map((o) => ({
      id: o.id, nazwa: o.nazwa, dzialanie: TABELA_ODDZIALYWAN[o.dzialanie],
      gdzie: [polozenie(o, L), 'wysokosc' in o && o.wysokosc !== undefined ? `${zJednostka(o.wysokosc, 'wymiar')} nad spodem` : '', 'obustronne' in o && o.obustronne ? 'działa w obie strony' : ''].filter(Boolean).join(', '),
      mimosrod: 'mimosrod' in o ? o.mimosrod : 0, odDolu: 'poziom' in o && o.poziom === 'dolna_polka', wartosc: wartoscObciazenia(o),
    })),
  ];
  return (
    <Kawalki>
      {wiersze.length === 0 ? <p>Belka nie jest obciążona.</p> : null}
      {porcje(wiersze, 20).map((porcja) => (
        <table key={wymagane(porcja[0], 'porcja').id} className={css.tabela}>
          <thead>
            <tr><th scope="col">Obciążenie</th><th scope="col" className={css.doLewej}>Rodzaj</th><th scope="col">Wartość charakterystyczna</th><th scope="col">ψ<sub>0</sub></th><th scope="col">ψ<sub>1</sub></th><th scope="col">ψ<sub>2</sub></th></tr>
          </thead>
          <tbody>
            {porcja.map((w) => (
              <tr key={w.id}>
                <th scope="row">{w.nazwa}<small>{w.gdzie}{w.mimosrod === 0 ? '' : `, mimośród ${zJednostka(w.mimosrod, 'wymiar')}`}{w.odDolu ? ', działa od dołu belki' : ''}</small></th>
                <td className={css.doLewej}>{w.dzialanie.nazwa}</td>
                <td>{w.wartosc}</td>
                {(['psi0', 'psi1', 'psi2'] as const).map((k) => <td key={k}>{w.dzialanie.psi ? zapis(w.dzialanie.psi[k], 1) : ''}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      ))}
      {stropy.map((s) => <RachunekStropu key={s.id} strop={s} projekt={projekt} />)}
      <div>
        <h3>Kombinacje według PN-EN 1990</h3>
        <table className={css.tabela}>
          <tbody>
            {kombinacje(projekt).map((k) => (
              <tr key={k.punkt}><th scope="row">{k.nazwa} <i>{k.punkt}</i></th><td className={css.doLewej}><Wzor tex={k.wzor} /></td></tr>
            ))}
          </tbody>
        </table>
        <p className={css.dopisek}>
          W każdym miejscu belki decyduje kombinacja, która daje tam największy skutek. Obciążenie stałe, które odciąża, ma współczynnik {zapis(p.gammaGinf, 2)},
          a zmienne, które odciąża, jest pomijane.
          {wieleCzesci && obciazenia.length > 0
            ? p.szachownica ? ' Obciążenia zmienne działają na tych przęsłach, na których szkodzą najbardziej.' : ' Obciążenia zmienne działają na wszystkich przęsłach naraz.'
            : ''}
        </p>
      </div>
    </Kawalki>
  );
}

export function Wspolczynniki({ projekt }: { projekt: Projekt }) {
  const { parametry, srodowisko, materialy } = projekt;
  const zmienione = new Set(zmienioneParametry(parametry));
  const klucze = (Object.keys(PARAMETRY) as (keyof Parametry)[]).filter((k) => k !== 'ksi' || parametry.kombinacja === '6.10ab');
  return (
    <Kawalki>
      <table className={css.tabela}>
        <thead>
          <tr><th scope="col">Współczynnik</th><th scope="col">Symbol</th><th scope="col">Przyjęto</th><th scope="col" className={css.doLewej}>Punkt normy</th></tr>
        </thead>
        <tbody>
          {klucze.map((k) => (
            <tr key={k} data-zmieniony={zmienione.has(k) || undefined}>
              <th scope="row">{PARAMETRY[k].nazwa}{zmienione.has(k) ? <em>domyślnie {zapiszParametr(k, PARAMETRY_PL)}</em> : null}</th>
              <td>{PARAMETRY[k].symbol}</td>
              <td>{zapiszParametr(k, parametry)}</td>
              <td className={css.doLewej}>{PARAMETRY[k].punkt}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={css.dopisek}>
        Wilgotność powietrza {zJednostka(srodowisko.wilgotnosc, 'procent')}, wiek betonu w chwili obciążenia {liczba(srodowisko.wiekObciazenia, 'wymiar')} dni,
        kruszywo do {zJednostka(materialy.kruszywo, 'wymiar')}, ciężar żelbetu {liczba(materialy.ciezar, 'liniowe')}{'\u202f'}kN/m³.
      </p>
    </Kawalki>
  );
}

/** Osobno to, co podał projektant, i to, co program założył za niego. */
export function DanePrzyjete({ projekt }: { projekt: Projekt }) {
  return (
    <Kawalki>
      <table className={css.tabela}>
        <thead><tr><th scope="col">Dana</th><th scope="col">Wartość</th><th scope="col" className={css.doLewej}>Skąd</th></tr></thead>
        <tbody>
          {danePrzyjete(projekt).map((d) => (
            <tr key={d.nazwa}><th scope="row">{d.nazwa}</th><td>{d.wartosc}</td><td className={css.doLewej}>{d.podana ? 'z projektu' : 'przyjął program'}</td></tr>
          ))}
        </tbody>
      </table>
    </Kawalki>
  );
}

export function UwagiProgramu({ uwagi }: { uwagi: readonly Uwaga[] }) {
  return <Kawalki>{uwagi.map((u) => <p key={u.pole + u.tresc}><Tekst>{u.tresc}</Tekst></p>)}</Kawalki>;
}

export function Zakres({ projekt, sprawdzenia }: { projekt: Projekt; sprawdzenia: readonly Sprawdzenie[] }) {
  return (
    <Kawalki>
      <div className={css.akapity}>
        <p>Obliczenia nie obejmują:</p>
        <dl className={css.pozaZakresem}>
          {pozaZakresem(projekt, sprawdzenia).map((n) => <div key={n.nazwa}><dt>{n.nazwa}</dt><dd>{n.opis}</dd></div>)}
        </dl>
      </div>
    </Kawalki>
  );
}

export function Norma() {
  return (
    <Kawalki>
      <div className={css.akapity}>
        <p>
          Nośność i użytkowalność policzono według PN-EN 1992-1-1:2008 z polskim załącznikiem krajowym, a kombinacje obciążeń według PN-EN 1990.
          Norma z 2008 r. została wycofana 17.05.2024, gdy zastąpiło ją <span className={css.nielamane}>PN-EN 1992-1-1:2024-05</span>. W ocenie zgodności pozostaje aktualna do 31.03.2028
          (komunikat PKN nr 10/2026).
        </p>
        <p>
          Obliczenia wykonał zwykły kod, bez sztucznej inteligencji. Te same dane zawsze dają ten sam wynik. Wzory od AI
          z eksperymentu nie biorą udziału w tej notce. Notka nie zastępuje sprawdzenia przez projektanta.
        </p>
      </div>
    </Kawalki>
  );
}
