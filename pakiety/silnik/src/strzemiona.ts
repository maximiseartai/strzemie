/**
 * Miejsca strzemion wzdłuż belki. Jeden rozkład dla wykazu, rysunku, bryły i warunków z normy, więc to, co sprawdzamy, jest tym, co stanie w belce.
 *
 * Wpisany rozstaw to górna granica. Strefa dostaje tyle strzemion, żeby stały równo i nie rzadziej, a pierwsze i ostatnie stoją o pół oczka
 * od jej końców. Dlatego:
 * - na każde strzemię przypada odcinek nie dłuższy od wpisanego rozstawu, więc A_sw/s z wpisanego rozstawu nigdy nie jest większe od prawdziwego,
 * - przerwa na granicy stref to połowa jednego i połowa drugiego oczka, czyli najwyżej większy z dwóch rozstawów.
 */
import { zaokraglijX, type Model, type Sekcja } from './model.ts';
import { najmniejszeD } from './sgn/wspolne.ts';

export interface MiejscaStrzemion {
  indeksStrefy: number;
  srednica: number;
  ramiona: number;
  /** m, rosnąco. */
  x: number[];
  /** Prawdziwa odległość między osiami sąsiednich strzemion, mm. Nie większa od wpisanej. */
  rozstaw: number;
}

/** Rozstawy, które zwykle stosuje się na budowie, mm, od największego. */
export const ROZSTAWY_STRZEMION = [300, 250, 200, 175, 150, 125, 100, 75] as const;

/** Część strefy, w której strzemiona stoją równo. Zmiana prętów jej nie przerywa. */
interface Odcinek {
  odX: number;
  doX: number;
  ile: number;
  sekcje: Sekcja[];
}

/** Zaokrąglenie położeń nie dokłada strzemienia: 1,5 m co 150 mm to dziesięć, a nie jedenaście. */
const ileStrzemion = (dlugosc: number, rozstaw: number): number => Math.max(1, Math.ceil(dlugosc / (rozstaw / 1000) - 1e-6));

const oczko = ({ odX, doX, ile }: Odcinek): number => ((doX - odX) / ile) * 1000;

const rozstaw = (o: Odcinek): number[] => Array.from({ length: o.ile }, (_, k) => o.odX + ((k + 0.5) * (o.doX - o.odX)) / o.ile);

/** Pręty w poprzek półek: ta sama reguła na całej belce. */
export const rozstawione = (odX: number, doX: number, co: number): number[] => rozstaw({ odX, doX, ile: ileStrzemion(doX - odX, co), sekcje: [] });

/** Największy rozstaw wzdłuż belki, (9.6N), mm. Bez prętów podłużnych wzór nie daje granicy. */
export const rozstawZNormy = (model: Model, sekcja: Sekcja): number => 0.75 * najmniejszeD(model, sekcja) || Infinity;

/** Miejsca strzemion każdej strefy. Odcinek, na którym zachodzą dwie strefy, należy do pierwszej, tak jak w obliczeniu. */
export function miejscaStrzemion(model: Model): MiejscaStrzemion[] {
  const { sekcje } = model;
  const odcinki: Odcinek[] = [];
  for (let i = 0; i < sekcje.length; i++) {
    const { odX, strzemiona: s } = sekcje[i]!;
    if (!s) continue;
    const wOdcinku = [sekcje[i]!];
    // Zmiana prętów dzieli strefę na kilka sekcji, a strzemiona mają stać równo przez całą strefę.
    while (sekcje[i + 1]?.strzemiona?.indeksStrefy === s.indeksStrefy) wOdcinku.push(sekcje[++i]!);
    const { doX } = sekcje[i]!;
    odcinki.push({ odX, doX, ile: ileStrzemion(doX - odX, s.rozstaw), sekcje: wOdcinku });
  }
  for (let i = 1; i < odcinki.length; i++) zagescGranice(model, odcinki[i - 1]!, odcinki[i]!);
  return odcinki.map((o) => {
    const { indeksStrefy, srednica, ramiona } = o.sekcje[0]!.strzemiona!;
    return { indeksStrefy, srednica, ramiona, x: rozstaw(o), rozstaw: oczko(o) };
  });
}

/**
 * Gdy na granicy stref zmieniają się też pręty, każda strona ma inną wysokość użyteczną, a więc i inną granicę (9.6N). Przerwa leży po obu
 * stronach, więc musi spełnić ostrzejszą. Rzadsza strefa dostaje wtedy więcej strzemion. Za duży wpisany rozstaw zostaje, bo mówi o nim warunek.
 */
function zagescGranice(model: Model, a: Odcinek, b: Odcinek): void {
  if (zaokraglijX(a.doX) !== zaokraglijX(b.odX)) return;
  if ([a, b].some((o) => o.sekcje.some((s) => s.strzemiona!.rozstaw > rozstawZNormy(model, s)))) return;
  const przerwa = () => (oczko(a) + oczko(b)) / 2;
  const granica = () => Math.min(...[...a.sekcje, ...b.sekcje]
    .filter((s) => s.doX * 1000 > a.doX * 1000 - oczko(a) / 2 && s.odX * 1000 < b.odX * 1000 + oczko(b) / 2).map((s) => rozstawZNormy(model, s)));
  while (przerwa() > granica()) (oczko(a) > oczko(b) ? a : b).ile++;
}

/** Odległość między osiami dwóch sąsiednich strzemion. */
export interface Przerwa {
  /** m. */
  od: number;
  do: number;
  /** mm. */
  odleglosc: number;
  /** W świetle, mm. */
  wSwietle: number;
  /** Większa z dwóch średnic, mm. */
  srednica: number;
}

/** Wszystkie przerwy po kolei. Odcinek belki bez strzemion nie jest przerwą, bo zgłasza go osobny warunek. */
export function przerwyStrzemion(model: Model): Przerwa[] {
  const miejsca = miejscaStrzemion(model);
  const bezStrzemion = model.sekcje.filter((s) => !s.strzemiona);
  const strzemiona = miejsca.flatMap(({ x, srednica }) => x.map((v) => ({ x: v, srednica })));
  return strzemiona.slice(1).flatMap((b, i): Przerwa[] => {
    const a = strzemiona[i]!;
    if (bezStrzemion.some((s) => s.odX >= a.x && s.doX <= b.x)) return [];
    const odleglosc = (b.x - a.x) * 1000;
    return [{ od: a.x, do: b.x, odleglosc, wSwietle: odleglosc - (a.srednica + b.srednica) / 2, srednica: Math.max(a.srednica, b.srednica) }];
  });
}
