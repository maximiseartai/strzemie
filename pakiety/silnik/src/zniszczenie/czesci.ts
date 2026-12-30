/** Sztywne części belki między pęknięciami, z masą betonu i obciążenia, które na nich leży. SI: N, m, kg. */
import type { Model } from '../model.ts';
import { trzyma, zamocowana } from '../podpory.ts';
import type { Odcinek } from '../przekroj/geometria.ts';
import { brzegPekniecia, srodekPekniecia } from './pekniecie.ts';
import { lyzwa, prowadnica } from './polaczenia.ts';
import type { OpcjeRuchu, Pekniecie } from './typy.ts';
import { MM, szerokosc } from './wspolne.ts';
import { G } from './zlacze.ts';

export interface Cialo {
  odX: number;
  doX: number;
  nieruchome: boolean;
  /** Prowadzi ją łyżwa: nie obraca się, a wzdłuż rusza się tylko wtedy, gdy łyżwa to puszcza. */
  prowadzona: { id: string; wzdluz: boolean } | null;
  masa: number;
  masaObciazenia: number;
  /** Środek masy i moment bezwładności razem z obciążeniem. */
  cx: number;
  cy: number;
  J: number;
  /** To samo dla samego betonu, gdy obciążenie już spadło. */
  beton: { cx: number; cy: number; J: number };
  /** To samo, gdy ciężar po uderzeniu osiadł w zagłębieniu między częściami. Wysokość środka masy się nie zmienia. */
  osiadle: { cx: number; J: number };
  /** Bezwładność obrotu wokół osi belki i czy podpora ten obrót blokuje. */
  Jx: number;
  blokuje: boolean;
  /** Naroża, które mogą dotknąć podłogi. */
  naroza: { x: number; y: number }[];
  /** Zasięg spodu, którym część leży na podporach. */
  spod: [number, number];
  /** Siły bez masy: wiatr, podnoszenie, siłownik. `suw` = droga, po której siła znika, nieskończona dla sił stałych. */
  sily: { x: number; y: number; P: number; suw: number }[];
  /** Położenie w chwili zniszczenia: przesunięcie środka masy i obrót ugiętej belki. */
  start: { dx: number; dy: number; obrot: number };
  /** Pary sił w płaszczyźnie belki i skręcające, Nm. Pochodzą od ciężarów na ramieniu, więc maleją z kosinusem obrotu. */
  moment: number;
  skret: number;
}

/** Ramię, na którym leży ciężar dający moment skupiony. Stanowiska do skręcania mają je zwykle od 0,5 do 1 m. */
const RAMIE_MOMENTU = 1;

/** Rama i olej w prasie laboratoryjnej uginają się pod pełną siłą o ok. milimetr. */
const SUW_SILOWNIKA = 1e-3;

const WARSTWY = 24;

/** Gdzie kończy się część: pęknięcie, połączenie albo koniec belki. `beton` to miejsce, w którym kończy się tam beton, gdy nic nie pękło. */
export interface Brzeg {
  x: number;
  pekniecie?: Pekniecie;
  beton: number;
}

export function utworzCialo(model: Model, lewyBrzeg: Brzeg, prawyBrzeg: Brzeg, sciany: { scianaL: boolean; scianaP: boolean }, pekniecia: readonly Pekniecie[]): Cialo {
  const [lewe, prawe] = [lewyBrzeg.pekniecie, prawyBrzeg.pekniecie];
  const { projekt, geometria } = model;
  const h = geometria.h * MM;
  const L = projekt.belka.dlugosc;
  const ro = (projekt.materialy.ciezar * 1000) / G;
  const od = (y: number) => (lewe ? Math.max(0, brzegPekniecia(lewe, h, szerokosc(model, y), 'prawa', y, 0)) : lewyBrzeg.beton);
  const do_ = (y: number) => (prawe ? Math.min(L, brzegPekniecia(prawe, h, szerokosc(model, y), 'lewa', y, 0)) : prawyBrzeg.beton);
  let [m, Sx, Sy, J0] = [0, 0, 0, 0];
  for (let k = 0; k < WARSTWY; k++) {
    const y = ((k + 0.5) * h) / WARSTWY;
    const [a, b] = [od(y), do_(y)];
    const dm = Math.max(0, b - a) * szerokosc(model, y) * (h / WARSTWY) * ro;
    const x = (a + b) / 2;
    m += dm;
    Sx += dm * x;
    Sy += dm * y;
    J0 += dm * (x * x + y * y + (b - a) ** 2 / 12 + (h / WARSTWY) ** 2 / 12);
  }
  const [cx, cy] = [Sx / m, Sy / m];
  const [odX, doX] = [lewyBrzeg.x, prawyBrzeg.x];
  // Pokruszony narożnik już nie dotknie podłogi, więc obrys bierzemy tam, gdzie beton zostaje.
  const naroza = [0, 0.3 * h, 0.7 * h, h].flatMap((y) => [{ x: od(Math.min(Math.max(y, 1e-6), h - 1e-6)), y }, { x: do_(Math.min(Math.max(y, 1e-6), h - 1e-6)), y }])
    .filter((p, i) => i < 2 || i > 5 || (i % 2 === 0 ? lewe : prawe) !== undefined);
  const naPodporach = projekt.belka.podpory.filter((p) => p.x > odX - 1e-6 && p.x < doX + 1e-6);
  const nieruchome = (!lewe && odX === 0 && sciany.scianaL) || (!prawe && doX === L && sciany.scianaP)
    || naPodporach.some((p) => zamocowana(p) && !lyzwa(p) && p.x > odX + 1e-6 && p.x < doX - 1e-6);
  const naLyzwie = nieruchome ? undefined : prowadnica(model, pekniecia, { odX, doX });
  // Podpora pod przegubem niesie także ten skrawek nad nią, w którym jest już szczelina.
  const zPodpora = (b: Brzeg) => (!b.pekniecie && naPodporach.some((p) => Math.abs(p.x - b.x) < 1e-6) ? b.x : null);
  return {
    odX, doX, nieruchome, prowadzona: naLyzwie ? { id: naLyzwie.id, wzdluz: trzyma(naLyzwie.wiezy.wzdluz) } : null, masa: m, masaObciazenia: 0, cx, cy, J: J0 - m * (cx * cx + cy * cy), beton: { cx, cy, J: J0 - m * (cx * cx + cy * cy) }, osiadle: { cx, J: J0 - m * (cx * cx + cy * cy) }, Jx: m * promienBezwladnosci2(geometria),
    blokuje: nieruchome || naPodporach.some((p) => p.blokujeSkrecanie && Math.abs(p.x - odX) + Math.abs(p.x - doX) > 1e-6 && (p.x > odX + 1e-6 || !lewe) && (p.x < doX - 1e-6 || !prawe)),
    naroza, spod: [lewe?.odspojenieDo != null && lewe.strona === 'dol' ? lewe.odX : zPodpora(lewyBrzeg) ?? od(1e-6), prawe?.odspojenieDo != null && prawe.strona === 'dol' ? prawe.odX : zPodpora(prawyBrzeg) ?? do_(1e-6)],
    sily: [], start: { dx: 0, dy: 0, obrot: 0 }, moment: 0, skret: 0,
  };
}

/** Kwadrat promienia bezwładności przekroju względem osi belki, m². */
function promienBezwladnosci2({ kawalki, I, A }: Model['geometria']): number {
  const trzecia = (o: Odcinek) => (o.do ** 3 - o.od ** 3) / 3;
  // Wzór Simpsona jest dokładny, bo boki kawałka są proste.
  const poprzeczny = kawalki.reduce((s, { y0, y1, dol, gora }) =>
    s + ((y1 - y0) / 6) * (trzecia(dol) + 4 * trzecia({ od: (dol.od + gora.od) / 2, do: (dol.do + gora.do) / 2 }) + trzecia(gora)), 0);
  return ((I + poprzeczny) / A) * MM * MM;
}

/** Obciążenia jako ciężary leżące na wierzchu. Rozłożone dzielimy na krótkie odcinki. */
export interface Ladunek {
  x: number;
  P: number;
  /** Długość wzdłuż belki. */
  dl: number;
  e: number;
}

const LICZBA_LADUNKOW = 120;
/** Ciężar opiera się o podkładkę albo o własny spód. Połowa jego szerokości względem wysokości belki: słup 300 mm na belce 600 mm. */
const POLOWA_CIEZARU = 0.25;

function ladunki(model: Model): Ladunek[] {
  return model.projekt.obciazenia.flatMap((o): Ladunek[] => {
    switch (o.rodzaj) {
      case 'sila': return [{ x: o.x, P: o.P * 1000, dl: 0, e: o.mimosrod * MM }];
      case 'pojazd':
        return o.osie.map((s) => ({ x: o.x + s.dx, P: s.P * 1000, dl: 0, e: 0 })).filter((s) => s.x >= 0 && s.x <= model.projekt.belka.dlugosc);
      case 'liniowe': {
        const ile = Math.max(1, Math.ceil((LICZBA_LADUNKOW * (o.x2 - o.x1)) / model.projekt.belka.dlugosc));
        const dl = (o.x2 - o.x1) / ile;
        return Array.from({ length: ile }, (_, k) => {
          const u = (k + 0.5) / ile;
          return { x: o.x1 + u * (o.x2 - o.x1), P: (o.q1 + (o.q2 - o.q1) * u) * dl * 1000, dl, e: o.mimosrod * MM };
        });
      }
      case 'moment': case 'skrecajacy': case 'skrecajace_liniowe': case 'temperatura': return [];
      default: return o satisfies never;
    }
  });
}

function momenty(model: Model): { x: number; M: number; T: number }[] {
  return model.projekt.obciazenia.flatMap((o) => {
    switch (o.rodzaj) {
      case 'moment': return [{ x: o.x, M: o.M * 1000, T: 0 }];
      case 'skrecajacy': return [{ x: o.x, M: 0, T: o.T * 1000 }];
      case 'skrecajace_liniowe': {
        const dl = (o.x2 - o.x1) / 24;
        return Array.from({ length: 24 }, (_, k) => {
          const u = (k + 0.5) / 24;
          return { x: o.x1 + u * (o.x2 - o.x1), M: 0, T: (o.t1 + (o.t2 - o.t1) * u) * dl * 1000 };
        });
      }
      case 'sila': case 'pojazd': case 'liniowe': case 'temperatura': return [];
      default: return o satisfies never;
    }
  });
}

/** Do których części trafia ładunek w `x`: do dwóch po połowie, gdy stoi dokładnie nad pęknięciem. */
function podzialLadunku(model: Model, pekniecia: readonly Pekniecie[], ciala: readonly Cialo[], x: number): { cialo: number; czesc: number }[] {
  const h = model.geometria.h * MM;
  for (let i = 0; i + 1 < ciala.length; i++) {
    const p = pekniecia.find((q) => q.x === ciala[i]!.doX);
    if (!p) {
      // Obciążenie w samym połączeniu działa na część po prawej, tak jak w statyce.
      if (x < ciala[i]!.doX - 1e-9) return [{ cialo: i, czesc: 1 }];
      continue;
    }
    const gora = srodekPekniecia(p, h, szerokosc(model, h), h, 0);
    if (Math.abs(x - gora) <= 0.08 * h) return [{ cialo: i, czesc: 0.5 }, { cialo: i + 1, czesc: 0.5 }];
    if (x < gora) return [{ cialo: i, czesc: 1 }];
  }
  return [{ cialo: ciala.length - 1, czesc: 1 }];
}

export function rozlozObciazenia(model: Model, ciala: Cialo[], pekniecia: readonly Pekniecie[], mnoznik: number, opcje: OpcjeRuchu): void {
  const h = model.geometria.h * MM;
  const silownik = opcje.obciazenie === 'silownik';
  const suw = opcje.suwSilownika ?? SUW_SILOWNIKA;
  const naCiele = ciala.map(() => ({ m: 0, Sx: 0, Jo: 0, Jx: 0, osiadle: 0, osiadleJ: 0 }));
  const odRysy = POLOWA_CIEZARU * h;
  for (const { x, P, dl, e } of ladunki(model)) {
    const F = P * mnoznik;
    for (const { cialo, czesc } of podzialLadunku(model, pekniecia, ciala, x)) {
      const c = ciala[cialo]!;
      const n = naCiele[cialo]!;
      c.skret += F * czesc * e;
      if (F > 0 && !(silownik && dl === 0)) {
        const m = (F * czesc) / G;
        n.m += m;
        n.Sx += m * x;
        n.Jo += m * (x * x + dl ** 2 / 12);
        const peklo = (gdzie: number) => pekniecia.some((q) => q.x === gdzie);
        const doPrawej = cialo > 0 && peklo(c.odX) ? Math.min(c.odX + odRysy, (c.odX + c.doX) / 2) : -Infinity;
        const doLewej = cialo < ciala.length - 1 && peklo(c.doX) ? Math.max(c.doX - odRysy, (c.odX + c.doX) / 2) : Infinity;
        const xo = Math.min(Math.max(x, doPrawej), doLewej);
        n.osiadle += m * xo;
        n.osiadleJ += m * (xo * xo + dl ** 2 / 12);
        n.Jx += m * (e * e + (h / 2) ** 2);
      } else c.sily.push({ x, y: h, P: F * czesc, suw: silownik ? suw : Infinity });
    }
  }
  for (const { x, M, T } of momenty(model)) {
    for (const { cialo, czesc } of podzialLadunku(model, pekniecia, ciala, x)) {
      ciala[cialo]!.moment += M * mnoznik * czesc;
      ciala[cialo]!.skret += T * mnoznik * czesc;
      naCiele[cialo]!.Jx += (Math.abs(T) * mnoznik * czesc * RAMIE_MOMENTU) / G;
      naCiele[cialo]!.Jo += (Math.abs(M) * mnoznik * czesc * RAMIE_MOMENTU) / G;
      naCiele[cialo]!.osiadleJ += (Math.abs(M) * mnoznik * czesc * RAMIE_MOMENTU) / G;
    }
  }
  ciala.forEach((c, i) => {
    const { m, Sx, Jo, Jx, osiadle, osiadleJ } = naCiele[i]!;
    const [m0, cx0, cy0, J0] = [c.masa, c.cx, c.cy, c.J];
    const razem = m0 + m;
    c.masaObciazenia = m;
    c.cx = (m0 * cx0 + Sx) / razem;
    c.cy = (m0 * cy0 + m * h) / razem;
    const wzgledem = (cx: number, odCiezaru: number) => J0 + m0 * (cx0 ** 2 + cy0 ** 2) + odCiezaru + m * h * h - razem * (cx ** 2 + c.cy ** 2);
    c.J = wzgledem(c.cx, Jo);
    const cx = (m0 * cx0 + osiadle) / razem;
    c.osiadle = { cx, J: wzgledem(cx, osiadleJ) };
    c.Jx += Jx;
  });
}

/** Suma ładunków przy nośności, ich położenia, z których liczymy równowagę części. */
export const obciazeniaGraniczne = (model: Model, mnoznik: number): Ladunek[] => ladunki(model).map((o) => ({ ...o, P: o.P * mnoznik }));
