/** Z modelu i wyniku próby robi układ sztywnych części, złączy, podpór i obciążeń. SI: N, m, kg. */
import { zaokraglijX, type Model } from '../model.ts';
import { oparcieWModelu } from '../oparcie.ts';
import { oparta, sztywnosc, trzyma, zamocowana } from '../podpory.ts';
import type { Proba } from '../wyniki.ts';
import { utworzCialo, rozlozObciazenia, obciazeniaGraniczne, type Brzeg, type Cialo } from './czesci.ts';
import { ksztalty, kotwa } from './ksztalt.ts';
import { rozpoznaj, miejscaZlaczy, zapasMechanizmu, type MiejsceZlacza } from './miejsca.ts';
import { skretBezGranic, utworzZlacze } from './opor.ts';
import { lyzwa, polaczeniaBelki, szczelina, type DanePolaczenia } from './polaczenia.ts';
import type { Mechanizm, OpcjeRuchu, Pekniecie, Uklad } from './typy.ts';
import { MM, odspojoneDo, wartosc } from './wspolne.ts';
import type { Skrecanie, Zlacze } from './zlacze.ts';

interface PodporaRuchu {
  id: string;
  x: number;
  polowa: number;
  /** Trzyma belkę także w górę, bo w próbie reakcja była ujemna. */
  kotwiona: boolean;
  /** Stoi na wałku, więc nie blokuje przesunięcia w poziomie. Bez tego popękana belka rozpierałaby się między podporami jak łuk. */
  przesuwna: boolean;
  /** O ile podkładka może się przechylić, rad. */
  przechyl: number;
  /** Sprężyna pod podkładką: sztywność, N/m, i ugięcie na początku, m. null = podpora stoi sztywno. */
  sprezyna: { k: number; start: number } | null;
}

/** Połączenie przed ruchem, razem z oporem na skręcanie, które przekazuje dalej. */
export type PolaczenieUkladu = DanePolaczenia & { skret: Skrecanie | null; /** Gdzie kończy się i zaczyna beton, m. */ beton: [number, number] };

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
  polaczenia: PolaczenieUkladu[];
  /** Łyżwy na końcach belki, przy których coś pękło. Ich wózek jedzie razem z pękniętym końcem. */
  wozki: { lewy: string | null; prawy: string | null };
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
  const polaczenia = polaczeniaBelki(model);
  // Pęknąć przy samym końcu belka może w ścianie i w łyżwie. Ściana stoi, a łyżwa jedzie razem z belką.
  const koniecL = zamocowana(podpory[0]!) && podpory[0]!.x === 0;
  const koniecP = zamocowana(podpory.at(-1)!) && zaokraglijX(podpory.at(-1)!.x) === zaokraglijX(L);
  const [scianaL, scianaP] = [koniecL && !lyzwa(podpory[0]!), koniecP && !lyzwa(podpory.at(-1)!)];
  const nadmiar = podpory.reduce((s, p) => s + Number(trzyma(p.wiezy.pion)) + Number(zamocowana(p)), 0) - polaczenia.reduce((s, g) => s + Number(g.zwalnia.pion) + Number(g.zwalnia.obrot), 0) - 2;
  const uklad: Uklad = nadmiar > 0 ? 'ciagla' : podpory.length === 1 ? 'wspornik' : 'swobodna';

  const miejsca = miejscaZlaczy(model, proba, pola, nadmiar > 0);
  const pekniecia = miejsca.map((m) => m.pekniecie);
  const mnoznik = opcje.mnoznik ?? zapas * NADWYZKA * proba.mnoznikGraniczny * (nadmiar > 0 ? zapasMechanizmu(model, proba, pola, miejsca) : 1);
  const naScianie = (x: number) => (koniecL && x < 0.02 * h ? -1 : koniecP && x > L - 0.02 * h ? 1 : 0);

  // Części między kolejnymi pęknięciami i połączeniami. Pęknięcie na ścianie nie zostawia części po jej stronie.
  const ciala: Cialo[] = [];
  /** Pęknięcie na lewym i prawym końcu każdej części. -1 = koniec belki albo połączenie. */
  const konce: [lewe: number, prawe: number][] = [];
  const doPolaczen: PolaczenieUkladu[] = [];
  const granice = [
    ...pekniecia.map((p, j) => ({ x: p.x, j, g: undefined })), ...polaczenia.map((g) => ({ x: g.x, j: -1, g })),
  ].sort((p, q) => p.x - q.x);
  let lewy: Brzeg & { j: number } = { x: 0, beton: 0, j: -1 };
  const zamknij = (prawy: Brzeg & { j: number }) => {
    ciala.push(utworzCialo(model, lewy, prawy, { scianaL, scianaP }, pekniecia));
    konce.push([lewy.j, prawy.j]);
  };
  for (const { x, j, g } of granice) {
    const beton = g && szczelina(model, g);
    const brzeg = { x, beton: beton?.od ?? x, j, ...(j >= 0 && { pekniecie: pekniecia[j]! }) };
    if (!g && naScianie(x) === -1) {
      lewy = brzeg;
      continue;
    }
    zamknij(brzeg);
    lewy = beton ? { ...brzeg, beton: beton.do } : brzeg;
    if (g && beton) {
      const n = ciala.length;
      doPolaczen.push({ id: g.id, x, zwalnia: g.zwalnia, lewa: n - 1, prawa: n, luz: [x - beton.od, beton.do - x], a: { x, y: h / 2 }, b: { x, y: h / 2 }, h, skret: skretBezGranic(model, pola, x), beton: [beton.od, beton.do] });
    }
  }
  // Pęknięcie na prawej ścianie zamknęło już ostatnią część.
  if (!(lewy.j >= 0 && naScianie(lewy.x) === 1)) zamknij({ x: L, beton: L, j: -1 });
  const cialoPo = (j: number, strona: -1 | 1): number => konce.findIndex(([lewe, prawe]) => (strona === 1 ? lewe : prawe) === j);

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
  for (const p of doPolaczen) {
    p.a = kotwa(model, start[p.lewa]!, ciala[p.lewa]!, p.x, h / 2);
    p.b = kotwa(model, start[p.prawa]!, ciala[p.prawa]!, p.x, h / 2);
  }
  // Wzdłuż belkę trzyma jedna podpora. Gdy przegub puszcza ten ruch, każda oddzielona część potrzebuje własnej.
  const przesuwne = polaczenia.filter((g) => g.zwalnia.wzdluz).map((g) => g.x);
  const czescWzdluz = (x: number) => przesuwne.filter((g) => g < x - 1e-9).length;
  const trzymane = new Set<number>([...(koniecL ? [0] : []), ...(koniecP ? [przesuwne.length] : [])]);
  const oporyPodpor = podpory.filter((p) => oparta(p)).map((p): PodporaRuchu & { R: number } => {
    const x = zaokraglijX(p.x);
    const przed = x === 0 ? 0 : wartosc(model.x, pola.sily.V, x, 'lewa');
    const po = x === zaokraglijX(L) ? 0 : wartosc(model.x, pola.sily.V, x, 'prawa');
    const R = (po - przed) * 1000;
    const nr = czescWzdluz(x);
    const przesuwna = trzymane.has(nr);
    trzymane.add(nr);
    const k = sztywnosc(p.wiezy.pion) * 1000;
    const obrot = ciala.reduce((m, c) => (x >= c.odX - 1e-6 && x <= c.doX + 1e-6 ? Math.max(m, Math.abs(c.start.obrot)) : m), 0);
    return {
      id: p.id, x, polowa: Math.max(oparcieWModelu(model, p).doOsiTeoretycznej_m, 0.06 * h), kotwiona: R < -1, przesuwna, przechyl: obrot + PRZECHYL, R, sprezyna: Number.isFinite(k) ? { k, start: R / k } : null,
    };
  });

  return {
    mechanizm, uklad, mnoznik, ciala, zlacza, pekniecia, podpory: oporyPodpor, polaczenia: doPolaczen, przesuwnaSciana: scianaL && scianaP && przesuwne.length === 0,
    wozki: {
      lewy: koniecL && !scianaL && konce[0]![0] >= 0 ? podpory[0]!.id : null,
      prawy: koniecP && !scianaP && konce.at(-1)![1] >= 0 && naScianie(pekniecia[konce.at(-1)![1]]!.x) === 1 ? podpory.at(-1)!.id : null,
    },
    odbicia: odbicia(model, proba, ciala, pekniecia, zlacza, oporyPodpor, doPolaczen),
    naPretach: pretyNaPodporze(model, proba, miejsca, zlacza, oporyPodpor),
  };
}

/**
 * Energia, którą ugięta belka oddaje, gdy pęka: siła podpory na drodze, o jaką koniec przy pęknięciu wróciłby po odciążeniu.
 * Na ruch idzie z niej ok. jedna trzecia, reszta na drgania, tarcie i wyrywanie prętów. To wartość pośrednia: podskok odciętej części o kąt
 * widoczny na filmie DTU-S (10 stopni) wymaga mniej, a na CAM-SC (30 stopni) więcej.
 */
function odbicia(model: Model, proba: Proba, ciala: readonly Cialo[], pekniecia: readonly Pekniecie[], zlacza: readonly Zlacze[], podpory: readonly (PodporaRuchu & { R: number })[], polaczenia: readonly PolaczenieUkladu[]): Odbicie[] {
  const { ugiecieMax, pola } = proba.kroki.at(-1)!;
  const glowne = zlacza.findIndex((z) => z.glowne);
  const { x } = pekniecia[glowne]!;
  const wraca = ugiecieMax > 0 ? (ugiecieMax - proba.ugiecieTrwale) / ugiecieMax : 0;
  const skok = SPRAWNOSC_ODBICIA * wraca * Math.abs(wartosc(model.x, pola.ugiecie, zaokraglijX(x), 'lewa')) * MM;
  if (!(skok > 1e-5)) return [];
  return [zlacza[glowne]!.lewa, zlacza[glowne]!.prawa].flatMap((i): Odbicie[] => {
    const c = ciala[i];
    // Część przypięta do sąsiedniej nie podskoczy sama, a pod belką na sprężynie robi to sprężyna.
    if (!c || c.nieruchome || c.prowadzona || polaczenia.some((g) => g.lewa === i || g.prawa === i)) return [];
    const swoje = podpory.filter((p) => p.x >= c.odX - 1e-6 && p.x <= c.doX + 1e-6);
    const [p] = swoje;
    return swoje.length === 1 && p && !p.sprezyna && p.R > 0 && Math.abs(p.x - x) > 1e-6 ? [{ cialo: i, x: p.x, R: p.R, skok }] : [];
  });
}

/**
 * Po oderwaniu otuliny dolne pręty leżą na podporze i podpierają resztę belki jak krótki wspornik. Trzymają kilka kN,
 * czyli własny ciężar małej belki z laboratorium, ale nie obciążony strop.
 */
function pretyNaPodporze(model: Model, proba: Proba, miejsca: readonly MiejsceZlacza[], zlacza: readonly Zlacze[], podpory: readonly PodporaRuchu[]): UkladRuchu['naPretach'] {
  const j = miejsca.findIndex((m) => m.glowne);
  const p = miejsca[j]!.pekniecie;
  const odspojenieDo = odspojoneDo(model, proba);
  if (odspojenieDo === null || p.strona !== 'dol') return null;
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
