/** Strop w projekcie. Opis stropu jest zapisany przy obciążeniach, które z niego wynikają, i zawsze zmienia się razem z nimi. */
import {
  nowyProjekt, obciazeniaStropu, projektStartowy, ZAWARTOSC_STROPU, zgodneZeStropem, type Obciazenie, type Projekt, type Strop,
} from '@strzemie/silnik';
import { LIMITY, stropObciazenia, wolnyId } from '../dane/edycja.ts';
import { useProjekt } from '../stan/projekt.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export const obciazeniaZeStropu = (p: Pick<Projekt, 'obciazenia'>, id: string): Obciazenie[] => p.obciazenia.filter((o) => stropObciazenia(o)?.id === id);

/** Liczy obciążenia stropu od nowa i wstawia je w miejsce poprzednich. Zwraca ten sam projekt, gdy nie zmieściłyby się w limicie. */
export function zeStropem(p: Projekt, strop: Strop): Projekt {
  const stare = obciazeniaZeStropu(p, strop.id);
  const nowe = obciazeniaStropu(strop, p.belka, stare);
  if (p.obciazenia.length - stare.length + nowe.length > LIMITY.obciazenia) return p;
  const miejsce = stare[0] ? p.obciazenia.indexOf(stare[0]) : p.obciazenia.length;
  const reszta = (lista: Obciazenie[]) => lista.filter((o) => !stare.includes(o));
  return { ...p, obciazenia: [...reszta(p.obciazenia.slice(0, miejsce)), ...nowe, ...reszta(p.obciazenia.slice(miejsce))] };
}

const PRZYKLADOWE = [projektStartowy(), nowyProjekt()].flatMap((p) => p.obciazenia).filter((o) => o.rodzaj === 'liniowe');

/** Obciążenie, z którym program otwiera nową belkę. Zastępuje je pierwszy strop, bo inaczej liczyłoby się dwa razy. Zmienione przez użytkownika zostaje. */
const nietkniete = (o: Obciazenie, L: number): boolean => o.rodzaj === 'liniowe' && o.x1 === 0 && o.x2 === L && !o.zeStropu
  && PRZYKLADOWE.some((w) => w.id === o.id && w.nazwa === o.nazwa && w.dzialanie === o.dzialanie && w.q1 === o.q1 && w.q2 === o.q2);

/** Tyle zbiera belka, która ma z obu stron płyty po 5 m. */
const PASMO = 5;

export function dodajStrop(p: Projekt): { projekt: Projekt; id: string } {
  const stropy = p.obciazenia.flatMap((o) => stropObciazenia(o) ?? []);
  const { id, nr } = wolnyId(stropy, 'strop');
  const strop: Strop = { id, nazwa: nr === 1 ? 'Strop' : `Strop ${nr}`, ...ZAWARTOSC_STROPU.mieszkanie, rozklad: { rodzaj: 'pasmo', szerokosc: PASMO } };
  const zastepowane = p.obciazenia.filter((o) => nietkniete(o, p.belka.dlugosc));
  const miejsce = zastepowane[0] ? p.obciazenia.indexOf(zastepowane[0]) : p.obciazenia.length;
  const obciazenia = p.obciazenia.toSpliced(miejsce, 0, ...obciazeniaStropu(strop, p.belka)).filter((o) => !zastepowane.includes(o));
  const projekt = { ...p, obciazenia };
  return { projekt, id: wymagane(obciazeniaZeStropu(projekt, id)[0], 'obciążenie ze stropu').id };
}

/** Rozkład z płyty na czterech bokach zależy od długości przęseł, a αA od powierzchni, więc po zmianie belki liczą się od nowa. */
export function przeliczStropy(p: Projekt, przed: Projekt): Projekt {
  const stropy = new Map(p.obciazenia.flatMap((o) => { const s = stropObciazenia(o); return s ? [[s.id, s] as const] : []; }));
  return [...stropy.values()].reduce((q, s) => {
    const zgodny = (r: Projekt) => zgodneZeStropem(s, r.belka, obciazeniaZeStropu(r, s.id));
    // Wartość zmieniona wprost zostaje taka, jaką ktoś wpisał.
    return zgodny(przed) && !zgodny(q) ? zeStropem(q, s) : q;
  }, p);
}

/** Podporę można przesunąć na bryle i na schemacie, które o stropie nie wiedzą, dlatego pilnujemy zmian belki tutaj. */
export function pilnujStropow(): void {
  useProjekt.subscribe((s, przed) => {
    if (s.projekt.belka === przed.projekt.belka || s.sesja !== przed.sesja) return;
    const projekt = przeliczStropy(s.projekt, przed.projekt);
    if (projekt !== s.projekt) useProjekt.setState({ projekt });
  });
}
