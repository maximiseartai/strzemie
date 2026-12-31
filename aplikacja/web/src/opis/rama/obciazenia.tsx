import { ciagPreta, type ObciazenieUkladu, type Uklad } from '@strzemie/uklady';
import { zapis, zJednostka } from '../../format.ts';
import notka from '../../notka/notka.module.css';
import { Kawalki } from '../../notka/Strony.tsx';
import { dlugoscCiagu, ktoryKierunek, maKierunek, wartoscObciazenia } from '@strzemie/edycja/uklad';
import { KIERUNEK_SLOWEM } from '../../uklad/Nakladka.tsx';
import { bezZer, jednostkaObciazenia } from '../../uklad/rozmieszczenie.ts';
import { schematy } from '@strzemie/edycja/schematy';
import { slowemWartosc } from '../../uklad/slowem.ts';
import type { Obliczona } from '../../uklad/wynik.ts';

type NaPretach = Extract<ObciazenieUkladu, { prety: string[] }>;

const naPretach = (o: ObciazenieUkladu): o is NaPretach => 'prety' in o;

const PELNA_DLUGOSC_M = 1e-3;

function wartosc(o: NaPretach): string {
  const j = jednostkaObciazenia(o);

  if (o.rodzaj === 'liniowe' && Math.abs(o.q1 - o.q2) > 1e-9) return `${bezZer(o.q1)} do ${bezZer(o.q2)}\u202f${j}`;

  return maKierunek(o) || o.rodzaj === 'moment' ? `${bezZer(Math.abs(wartoscObciazenia(o)))}\u202f${j}` : slowemWartosc(o);
}

function gdzie(u: Uklad, o: NaPretach): string {
  const naInnych = o.prety.length > 1 ? `, licząc od węzła ${u.prety.find((p) => p.id === o.prety[0])!.od}` : '';

  if ('x' in o) return `x = ${zJednostka(o.x, 'polozenie')}${naInnych}`;

  if (!('x1' in o)) return 'na całej długości';
  const calosc = o.x1 < PELNA_DLUGOSC_M && Math.abs(o.x2 - dlugoscCiagu(u, o.prety)) < PELNA_DLUGOSC_M;

  return calosc ? 'na całej długości' : `od ${zapis(o.x1, 2)} do ${zJednostka(o.x2, 'polozenie')}${naInnych}`;
}

function kierunek(u: Uklad, o: NaPretach): string {
  if (!maKierunek(o)) return '';
  const k = ktoryKierunek(u, o);

  if (k) return `${KIERUNEK_SLOWEM[k]}${o.rodzaj === 'liniowe' && o.naRzut ? ', na metr rzutu' : ''}`;

  return o.wzgledem === 'preta' ? 'prostopadle do pręta' : 'ukośnie';
}

export function ObciazeniaPreta({ u, w, idPreta }: { u: Uklad; w: Obliczona; idPreta: string }) {
  const ciag = ciagPreta(u, idPreta);
  const { model } = w.policzony;
  const { ciezar } = model.prety[model.numerPreta.get(idPreta)!]!.cechy;

  const wiersze = schematy(u).flatMap(({ p, symbol, nazwa }) => {
    const swoje = u.obciazenia.filter(naPretach).filter((o) => o.przypadek === p.id && o.prety.some((q) => ciag.includes(q)));
    const wlasny = p.ciezarWlasny ? [{ klucz: `${p.id} ciezar`, symbol, nazwa, wartosc: `${bezZer(ciezar)}\u202fkN/m`, gdzie: 'na całej długości', kierunek: 'w dół' }] : [];

    return [...wlasny, ...swoje.map((o) => ({ klucz: o.id, symbol, nazwa: `${nazwa}${o.nazwa && !o.nazwa.startsWith(symbol) ? `, ${o.nazwa}` : ''}`, wartosc: wartosc(o), gdzie: gdzie(u, o), kierunek: kierunek(u, o) }))];
  });

  if (wiersze.length === 0) return <Kawalki><p>Na tym pręcie nic nie leży. Ma tylko siły z reszty ramy.</p></Kawalki>;

  return (
    <Kawalki>
      <div>
        <table className={notka.tabela}>
          <thead><tr><th scope="col">Schemat</th><th scope="col" className={notka.doLewej}>Obciążenie</th><th scope="col">Charakterystyczne</th><th scope="col" className={notka.doLewej}>Gdzie</th><th scope="col" className={notka.doLewej}>Kierunek</th></tr></thead>
          <tbody>{wiersze.map((q) => <tr key={q.klucz}><td>{q.symbol}</td><th scope="row" className={notka.doLewej}>{q.nazwa}</th><td>{q.wartosc}</td><td className={notka.doLewej}>{q.gdzie}</td><td className={notka.doLewej}>{q.kierunek}</td></tr>)}</tbody>
        </table>
        <p className={notka.dopisek}>Każdy schemat działa osobno, a które działają razem, mówią kombinacje z poz. 1.</p>
      </div>
    </Kawalki>
  );
}
