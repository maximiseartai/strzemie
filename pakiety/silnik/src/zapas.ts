/** O ile mogą wzrosnąć wszystkie obciążenia naraz, zanim wyczerpie się pierwszy warunek nośności. */
import type { Model } from './model.ts';
import type { Obciazenie, Projekt } from './schemat.ts';
import { najblizszyWyczerpania, nosnoscWSytuacjach, zapasZ } from './sgn/sytuacje.ts';
import { silyBelki, type Przypadek } from './statyka/belka.ts';
import { zlozStan } from './statyka/kombinacje.ts';
import type { Sprawdzenie, WynikAnalizy, Zapas } from './wyniki.ts';

/** O tyle zwrócony mnożnik może być mniejszy od prawdziwego, względnie. */
const DOKLADNOSC = 0.003;
const PROB = 14;

/**
 * Większość wytężeń rośnie proporcjonalnie do obciążenia, więc mnożnik to odwrotność największego i podaje go już `analiza.zapas`.
 * Docisk, zakotwienie i stateczność rosną inaczej. Dlatego tutaj obciążamy belkę mocniej, sprawdzamy ją od nowa i w razie potrzeby
 * poprawiamy. Wynik to zawsze mnożnik, przy którym belka jeszcze wytrzymuje. Zapas dotyczy belki bez ognia.
 *
 * Zwykle kosztuje to jedno dodatkowe sprawdzenie nośności, a przy stateczności kilka, więc `analizuj` tego nie robi.
 */
export function zapasBelki({ model, analiza, zUkladu }: Extract<WynikAnalizy, { ok: true }>): Zapas {
  const teraz = analiza.zapas;
  let m = teraz.mnoznik;
  if (m <= 1 || m === Infinity) return teraz;

  let dobry = { m: 1, w: 1 / teraz.mnoznik };
  let zly: { m: number; w: number } | null = null;
  let przyczyna: Pick<Zapas, 'przyczyna' | 'x'> = teraz;
  for (let i = 0; i < PROB; i++) {
    const s = najgorszyPrzy(model, m, zUkladu);
    if (!s) break;
    if (s.wytezenie <= 1 + 1e-9) {
      dobry = { m, w: s.wytezenie };
      if (!zly) przyczyna = zapasZ(s);
    } else {
      zly = { m, w: s.wytezenie };
      przyczyna = zapasZ(s);
    }
    if (!zly || zly.m / dobry.m - 1 < DOKLADNOSC) break;
    // Między dwoma policzonymi miejscami wytężenie rośnie prawie jak potęga obciążenia. Przy stateczności rośnie szybciej, a czasem skacze,
    // więc co trzeci krok po prostu dzieli przedział na pół.
    const potega = Math.log(zly.w / dobry.w) / Math.log(zly.m / dobry.m);
    const proba = dobry.m * (1 / dobry.w) ** (1 / potega) * (1 - DOKLADNOSC / 3);
    m = i % 3 !== 2 && Number.isFinite(proba) && proba > dobry.m * (1 + 1e-6) && proba < zly.m ? proba : (dobry.m + zly.m) / 2;
  }
  return { mnoznik: dobry.m, przyczyna: przyczyna.przyczyna, x: przyczyna.x };
}

function najgorszyPrzy(model: Model, m: number, zUkladu?: readonly Przypadek[]): Sprawdzenie | null {
  const mocniej: Model = { ...model, projekt: przeciazony(model.projekt, m) };
  // Rama jest liczona sprężyście, więc siły pręta rosną razem z obciążeniem.
  const statyka = silyBelki(mocniej, zUkladu?.map((p) => ({ ...p, ...zlozStan([p], [m]) })));
  return statyka.ok ? najblizszyWyczerpania(nosnoscWSytuacjach(mocniej, statyka.wartosc)) : null;
}

/** Ta sama belka, na którą wszystko działa `m` razy mocniej, także jej ciężar i osiadanie podpór. */
const przeciazony = (p: Projekt, m: number): Projekt => ({
  ...p,
  belka: { ...p.belka, podpory: p.belka.podpory.map((s) => ({ ...s, osiadanie: s.osiadanie * m })) },
  materialy: { ...p.materialy, ciezar: p.materialy.ciezar * m },
  obciazenia: p.obciazenia.map((o) => przemnoz(o, m)),
});

function przemnoz(o: Obciazenie, m: number): Obciazenie {
  switch (o.rodzaj) {
    case 'sila': return { ...o, P: o.P * m };
    case 'liniowe': return { ...o, q1: o.q1 * m, q2: o.q2 * m };
    case 'moment': return { ...o, M: o.M * m };
    case 'skrecajacy': return { ...o, T: o.T * m };
    case 'skrecajace_liniowe': return { ...o, t1: o.t1 * m, t2: o.t2 * m };
    case 'pojazd': return { ...o, osie: o.osie.map((os) => ({ ...os, P: os.P * m })), ...(o.poziome && { poziome: { ...o.poziome, H: o.poziome.H * m } }) };
    case 'temperatura': return {
      ...o, roznica: o.roznica * m, ...(o.roznicaBok !== undefined && { roznicaBok: o.roznicaBok * m }), ...(o.rownomierna !== undefined && { rownomierna: o.rownomierna * m }),
    };
    default: return o satisfies never;
  }
}
