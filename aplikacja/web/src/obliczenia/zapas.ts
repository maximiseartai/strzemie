/** O ile mogą wzrosnąć wszystkie obciążenia naraz, zanim wyczerpie się pierwszy warunek nośności. */
import type { Analiza, Obciazenie, Projekt, Sprawdzenie } from '@strzemie/silnik';
import { bez } from '../dane/edycja.ts';
import { analizaProjektu } from '../stan/analiza.ts';

export interface Zapas {
  /** 1,37 = obciążenia mogą wzrosnąć o 37%. Nieskończoność = belka nie jest obciążona. */
  mnoznik: number;
  /** Id sprawdzenia, które wyczerpie się pierwsze. */
  przyczyna: string;
  x: number | null;
}

/** Tych warunków wzrost wszystkich obciążeń nie zmienia: dwa zależą od kształtu belki, a przy odrywaniu tak samo rośnie siła, która belkę dociska. */
const STALE = /^(granicaBelki|smukloscBoczna|odrywanie)$/;
const rosnie = (s: Sprawdzenie): boolean => s.grupa === 'nosnosc' && s.status !== 'nieDotyczy' && !STALE.test(s.id) && !s.id.startsWith('pozar');

function najgorsze({ sprawdzenia }: Pick<Analiza, 'sprawdzenia'>): Sprawdzenie | null {
  return sprawdzenia.filter(rosnie).reduce<Sprawdzenie | null>((a, b) => (a && a.wytezenie >= b.wytezenie ? a : b), null);
}

function przemnoz(o: Obciazenie, m: number): Obciazenie {
  switch (o.rodzaj) {
    case 'sila': return { ...o, P: o.P * m };
    case 'liniowe': return { ...o, q1: o.q1 * m, q2: o.q2 * m };
    case 'moment': return { ...o, M: o.M * m };
    case 'skrecajacy': return { ...o, T: o.T * m };
    case 'skrecajace_liniowe': return { ...o, t1: o.t1 * m, t2: o.t2 * m };
    case 'pojazd': return { ...o, osie: o.osie.map((os) => ({ ...os, P: os.P * m })), ...(o.poziome ? { poziome: { ...o.poziome, H: o.poziome.H * m } } : {}) };
    case 'temperatura': return {
      ...o, roznica: o.roznica * m, ...(o.roznicaBok === undefined ? {} : { roznicaBok: o.roznicaBok * m }), ...(o.rownomierna === undefined ? {} : { rownomierna: o.rownomierna * m }),
    };
    default: return o satisfies never;
  }
}

/** Ta sama belka, na którą wszystko działa `m` razy mocniej, także jej ciężar i osiadanie podpór. Zapas dotyczy belki bez ognia, więc pożaru nie liczymy. */
const przeciazona = (p: Projekt, m: number): Projekt => ({
  ...bez(p, 'pozar'),
  belka: { ...p.belka, podpory: p.belka.podpory.map((s) => ({ ...s, osiadanie: s.osiadanie * m })) },
  materialy: { ...p.materialy, ciezar: p.materialy.ciezar * m },
  obciazenia: p.obciazenia.map((o) => przemnoz(o, m)),
});

const DOKLADNOSC = 0.003;
const PROB = 6;

/**
 * Większość wytężeń rośnie proporcjonalnie, więc mnożnik to odwrotność największego. Docisk i zakotwienie rosną inaczej, dlatego
 * wynik sprawdzamy na przeciążonej belce i w razie potrzeby poprawiamy. Zwracamy zawsze mnożnik, przy którym belka jeszcze wytrzymuje.
 */
function policz(projekt: Projekt, analiza: Analiza): Zapas {
  const teraz = najgorsze(analiza);
  if (!teraz || teraz.wytezenie <= 0) return { mnoznik: Number.POSITIVE_INFINITY, przyczyna: '', x: null };
  const zapas = (mnoznik: number, s: Sprawdzenie): Zapas => ({ mnoznik, przyczyna: s.id, x: s.x });
  let m = 1 / teraz.wytezenie;
  if (m <= 1) return zapas(m, teraz);

  let dobry = { m: 1, w: teraz.wytezenie };
  let zly: { m: number; w: number } | null = null;
  let przyczyna = teraz;
  for (let i = 0; i < PROB; i++) {
    const wynik = analizaProjektu(przeciazona(projekt, m));
    const s = wynik.ok ? najgorsze(wynik.analiza) : null;
    if (!s) break;
    if (s.wytezenie <= 1 + 1e-9) {
      dobry = { m, w: s.wytezenie };
      if (!zly) przyczyna = s;
    } else {
      zly = { m, w: s.wytezenie };
      przyczyna = s;
    }
    if (!zly || zly.m / dobry.m - 1 < DOKLADNOSC) break;
    // Między dwoma policzonymi miejscami wytężenie rośnie prawie jak potęga obciążenia. Skok kończy zawężanie na połowie.
    const potega = Math.log(zly.w / dobry.w) / Math.log(zly.m / dobry.m);
    const proba = dobry.m * (1 / dobry.w) ** (1 / potega) * (1 - DOKLADNOSC / 3);
    m = Number.isFinite(proba) && proba > dobry.m * (1 + 1e-6) && proba < zly.m ? proba : (dobry.m + zly.m) / 2;
  }
  return zapas(dobry.m, przyczyna);
}

const pamiec = new WeakMap<Projekt, Zapas>();

/**
 * Zapas w trakcie przeciągania belki, która zgina się w dwóch płaszczyznach. Jej analiza trwa kilka razy dłużej, a dokładny zapas wymaga
 * dwóch następnych, więc na czas ruchu wystarcza odwrotność wytężenia. Po puszczeniu liczy go `zapasBelki`.
 */
export function zapasWRuchu(analiza: Analiza): Zapas {
  const teraz = najgorsze(analiza);
  return teraz && teraz.wytezenie > 0 ? { mnoznik: 1 / teraz.wytezenie, przyczyna: teraz.id, x: teraz.x } : { mnoznik: Number.POSITIVE_INFINITY, przyczyna: '', x: null };
}

export function zapasBelki(projekt: Projekt, analiza: Analiza): Zapas {
  let wynik = pamiec.get(projekt);
  if (!wynik) pamiec.set(projekt, (wynik = policz(projekt, analiza)));
  return wynik;
}
