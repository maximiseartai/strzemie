/** Z modelu i wyniku próby robi układ sztywnych części, złączy, podpór i obciążeń. SI: N, m, kg. */
import { zaokraglijX, type Model } from '../model.ts';
import { oparta, zamocowana } from '../podpory.ts';
import type { Proba } from '../wyniki.ts';
import { utworzCialo, rozlozObciazenia, obciazeniaGraniczne, type Cialo } from './czesci.ts';
import { ksztalty } from './ksztalt.ts';
import { rozpoznaj, miejscaZlaczy, zapasMechanizmu, type MiejsceZlacza } from './miejsca.ts';
import { utworzZlacze } from './opor.ts';
import type { Mechanizm, OpcjeRuchu, Pekniecie, Uklad } from './typy.ts';
import { MM, wartosc } from './wspolne.ts';
import type { Zlacze } from './zlacze.ts';

interface PodporaRuchu {
  x: number;
  polowa: number;
  /** Trzyma belkę także w górę, bo w próbie reakcja była ujemna. */
  kotwiona: boolean;
  /** Stoi na wałku, więc nie blokuje przesunięcia w poziomie. Bez tego popękana belka rozpierałaby się między podporami jak łuk. */
  przesuwna: boolean;
  /** O ile podkładka może się przechylić, rad. */
  przechyl: number;
}

/** Jednorazowe odbicie: ugięta belka prostuje się i podbija koniec, który leży na podporze. */
interface Odbicie {
  cialo: number;
  x: number;
  R: number;
  skok: number;
}

export interface UkladRuchu {
  mechanizm: Mechanizm;
  uklad: Uklad;
  mnoznik: number;
  ciala: Cialo[];
  zlacza: Zlacze[];
  pekniecia: Pekniecie[];
  /**
   * Przy dwóch utwierdzeniach prawe może się przesuwać w poziomie, razem z betonem, który się go trzyma. Statyka też tak liczy: bez siły
   * podłużnej. Nieprzesuwne ściany rozparłyby popękaną belkę jak łuk i uniosłaby dużo więcej.
   */
  przesuwnaSciana: boolean;
  podpory: PodporaRuchu[];
  odbicia: Odbicie[];
  /** Pręty, które po oderwaniu otuliny leżą na podporze jak wspornik i trzymają część `cialo`. */
  naPretach: { cialo: number; x: number; y: number; sila: number; sztywnosc: number; /** Ugięcie, przy którym końce prętów zsuwają się z podpory. */ droga: number } | null;
}

const NADWYZKA = 1.05;
const SPRAWNOSC_ODBICIA = 0.35;

/** Podkładka przechyla się razem z ugiętą belką i jeszcze o tyle, zanim jej brzeg zacznie podpierać obróconą część. */
const PRZECHYL = 0.04;

/** @param zapas ile razy zwiększyć domyślne obciążenie, gdy poprzednie belkę tylko popękało */
export function zbudujUklad(model: Model, proba: Proba, opcje: OpcjeRuchu, los: () => number, zapas = 1): UkladRuchu {
  const { projekt, geometria } = model;
  const h = geometria.h * MM;
  const L = projekt.belka.dlugosc;
  const pola = proba.kroki.at(-1)!.pola;
  const mechanizm = rozpoznaj(model, proba);
  const podpory = projekt.belka.podpory.filter((p) => oparta(p) || zamocowana(p)).sort((a, b) => a.x - b.x);
  const scianaL = zamocowana(podpory[0]!) && podpory[0]!.x === 0;
  const scianaP = zamocowana(podpory.at(-1)!) && zaokraglijX(podpory.at(-1)!.x) === zaokraglijX(L);
  const nadmiar = podpory.reduce((s, p) => s + (zamocowana(p) ? 2 : 1), 0) - 2;
  const uklad: Uklad = nadmiar > 0 ? 'ciagla' : podpory.length === 1 ? 'wspornik' : 'swobodna';

  const miejsca = miejscaZlaczy(model, proba, pola, nadmiar > 0);
  const pekniecia = miejsca.map((m) => m.pekniecie);
  const mnoznik = opcje.mnoznik ?? zapas * NADWYZKA * proba.mnoznikGraniczny * (nadmiar > 0 ? zapasMechanizmu(model, proba, pola, miejsca) : 1);
  const naScianie = (x: number) => (scianaL && x < 0.02 * h ? -1 : scianaP && x > L - 0.02 * h ? 1 : 0);

  // Części między kolejnymi pęknięciami. Pęknięcie na ścianie nie zostawia części po jej stronie.
  const ciala: Cialo[] = [];
  const lewePekniecie: number[] = [];
  let lewe = -1;
  const krawedzie = [...pekniecia.keys(), pekniecia.length];
  for (const j of krawedzie) {
    const p = pekniecia[j];
    if (p && naScianie(p.x) === -1) {
      lewe = j;
      continue;
    }
    if (!p && lewe >= 0 && naScianie(pekniecia[lewe]!.x) === 1) break;
    ciala.push(utworzCialo(model, pekniecia[lewe], p, { scianaL, scianaP }));
    lewePekniecie.push(lewe);
    lewe = j;
  }
  const cialoPo = (j: number, strona: -1 | 1): number => {
    const i = strona === 1 ? lewePekniecie.indexOf(j) : ciala.findIndex((_, k) => (lewePekniecie[k + 1] ?? pekniecia.length) === j
      || (k === ciala.length - 1 && j === pekniecia.length - 1 && lewePekniecie[k] !== j));
    return i;
  };

  rozlozObciazenia(model, ciala, pekniecia, mnoznik, opcje);

  const nr = miejsca.findIndex((m) => m.glowne);
  // Przęsło, które się wali, leży po tej stronie głównego pęknięcia, która nie została na podporze.
  const sasiednie = new Set(pekniecia.filter((p, j) => {
    const strona = pekniecia[nr]!.naPodporze;
    const [od, do_] = pekniecia[nr]!.strona === 'dol' ? [nr - 1, nr + 1] : strona === 'prawa' ? [nr - 2, nr] : strona === 'lewa' ? [nr, nr + 2] : [nr - 2, nr + 2];
    return j >= od && j <= do_;
  }));
  const zlacza = miejsca.map((m, j): Zlacze => {
    const [a, b] = [cialoPo(j, -1), cialoPo(j, 1)];
    return utworzZlacze(model, proba, pola, m, a, b, { ciala, mechanizm, obciazenia: obciazeniaGraniczne(model, proba.mnoznikGraniczny), sasiednie, los });
  });

  const start = ksztalty(model, pola, pekniecia, ciala);
  start.forEach((k, i) => { ciala[i]!.start = k.start; });
  const oporyPodpor = podpory.filter((p) => oparta(p)).map((p, k): PodporaRuchu & { R: number } => {
    const x = zaokraglijX(p.x);
    const przed = x === 0 ? 0 : wartosc(model.x, pola.sily.V, x, 'lewa');
    const po = x === zaokraglijX(L) ? 0 : wartosc(model.x, pola.sily.V, x, 'prawa');
    const R = (po - przed) * 1000;
    const obrot = ciala.reduce((m, c) => (x >= c.odX - 1e-6 && x <= c.doX + 1e-6 ? Math.max(m, Math.abs(c.start.obrot)) : m), 0);
    return { x, polowa: Math.max(p.szerokosc * MM / 2, 0.06 * h), kotwiona: R < -1, przesuwna: k > 0 || scianaL || scianaP, przechyl: obrot + PRZECHYL, R };
  });

  return {
    mechanizm, uklad, mnoznik, ciala, zlacza, pekniecia, podpory: oporyPodpor, przesuwnaSciana: scianaL && scianaP,
    odbicia: odbicia(model, proba, ciala, pekniecia, zlacza, oporyPodpor),
    naPretach: pretyNaPodporze(model, proba, miejsca, zlacza, oporyPodpor),
  };
}

/**
 * Energia, którą ugięta belka oddaje, gdy pęka: siła podpory na drodze, o jaką koniec przy pęknięciu wróciłby po odciążeniu.
 * Na ruch idzie z niej ok. jedna trzecia, reszta na drgania, tarcie i wyrywanie prętów. To wartość pośrednia: podskok odciętej części o kąt
 * widoczny na filmie DTU-S (10 stopni) wymaga mniej, a na CAM-SC (30 stopni) więcej.
 */
function odbicia(model: Model, proba: Proba, ciala: readonly Cialo[], pekniecia: readonly Pekniecie[], zlacza: readonly Zlacze[], podpory: readonly (PodporaRuchu & { R: number })[]): Odbicie[] {
  const { ugiecieMax, pola } = proba.kroki.at(-1)!;
  const glowne = zlacza.findIndex((z) => z.glowne);
  const { x } = pekniecia[glowne]!;
  const wraca = ugiecieMax > 0 ? (ugiecieMax - proba.ugiecieTrwale) / ugiecieMax : 0;
  const skok = SPRAWNOSC_ODBICIA * wraca * Math.abs(wartosc(model.x, pola.ugiecie, zaokraglijX(x), 'lewa')) * MM;
  if (!(skok > 1e-5)) return [];
  return [zlacza[glowne]!.lewa, zlacza[glowne]!.prawa].flatMap((i): Odbicie[] => {
    const c = ciala[i];
    if (!c || c.nieruchome) return [];
    const swoje = podpory.filter((p) => p.x >= c.odX - 1e-6 && p.x <= c.doX + 1e-6);
    const [p] = swoje;
    return swoje.length === 1 && p && p.R > 0 && Math.abs(p.x - x) > 1e-6 ? [{ cialo: i, x: p.x, R: p.R, skok }] : [];
  });
}

/**
 * Po oderwaniu otuliny dolne pręty leżą na podporze i podpierają resztę belki jak krótki wspornik. Trzymają kilka kN,
 * czyli własny ciężar małej belki z laboratorium, ale nie obciążony strop.
 */
function pretyNaPodporze(model: Model, { zniszczenie: z }: Proba, miejsca: readonly MiejsceZlacza[], zlacza: readonly Zlacze[], podpory: readonly PodporaRuchu[]): UkladRuchu['naPretach'] {
  const j = miejsca.findIndex((m) => m.glowne);
  const p = miejsca[j]!.pekniecie;
  if (z.rodzaj !== 'rysaUkosna' || z.odspojenieDo === null || p.strona !== 'dol') return null;
  const { odspojenieDo } = z;
  const podpora = podpory.find((q) => Math.abs(q.x - odspojenieDo) < 1e-3);
  if (!podpora) return null;
  const poLewej = odspojenieDo < p.odX;
  const l = Math.max(Math.abs(p.odX - odspojenieDo) - podpora.polowa, 0.05);
  const prety = zlacza[j]!.prety.filter((w) => w.y < (model.geometria.h * MM) / 2);
  const fi4 = prety.reduce((s, w) => s + w.nry.length * ((6 * w.Mp) / (w.nry.length * model.stal.fyk * 1e6)) ** (4 / 3), 0);
  return {
    cialo: poLewej ? zlacza[j]!.prawa : zlacza[j]!.lewa, x: p.odX, y: p.yPretow,
    droga: Math.sqrt((l + podpora.polowa) ** 2 - l * l),
    sila: (prety.reduce((s, w) => s + w.Mp, 0) * model.stal.k) / l, sztywnosc: (3 * model.stal.Es * 1e6 * (Math.PI / 64) * fi4) / l ** 3,
  };
}
