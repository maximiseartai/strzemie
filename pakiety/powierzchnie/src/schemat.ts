/**
 * Dokument powierzchni: ściany pracującej w swojej płaszczyźnie (tarcza) albo płyty zginanej. Jedyne źródło prawdy, wszystko inne jest z niego wyliczane.
 * Siatki tu nie ma i nie będzie.
 *
 * Jednostki jak w belce: położenie m, grubość, szerokości i pręty mm, siły kN, kN/m i kN/m², momenty kNm.
 *
 * Osie: x w prawo, y w górę. W tarczy to ściana widziana z przodu, w płycie rzut z góry.
 * Siły są dodatnie w dół: w tarczy to kierunek −y, a w płycie prostopadle do rysunku. Ugięcie płyty też jest dodatnie w dół.
 */
import { GATUNKI_STALI, KLASY_BETONU, ODDZIALYWANIA, RODZAJE_KRUSZYWA, wGranicach, zProjekt, zSladAgenta } from '@strzemie/silnik';
import { zKombinacja, zWiez } from '@strzemie/uklady';
import { z } from 'zod';

const id = z.string().min(1).max(40);
const nazwa = z.string().max(80).optional();

const zPrzypadekPowierzchni = z.object({ id, nazwa: z.string().max(80), dzialanie: z.enum(ODDZIALYWANIA), ciezarWlasny: z.boolean().optional() });

export const zPunkt = z.object({ x: wGranicach('wUkladzie'), y: wGranicach('wUkladzie') });
export type Punkt = z.infer<typeof zPunkt>;

/** Narożnik obrysu albo otworu. Krawędź nazywa się tak jak narożnik, od którego się zaczyna. */
export const zNaroze = zPunkt.extend({ id });
export type Naroze = z.infer<typeof zNaroze>;

export const zOtwor = z.discriminatedUnion('ksztalt', [
  z.object({ id, ksztalt: z.literal('wielokat'), naroza: z.array(zNaroze).min(3).max(60) }),
  z.object({ id, ksztalt: z.literal('kolo'), x: wGranicach('wUkladzie'), y: wGranicach('wUkladzie'), /** m. */ r: wGranicach('promien') }),
]);
export type Otwor = z.infer<typeof zOtwor>;

/** Kawałek krawędzi, m od narożnika, od którego się zaczyna. Brak `od` i `do` = cała krawędź. */
const naKrawedzi = { krawedz: id, od: wGranicach('naPrecie').optional(), do: wGranicach('naPrecie').optional() };
/** Jedno miejsce na krawędzi, m od jej początku. */
const wMiejscu = { krawedz: id, s: wGranicach('naPrecie') };

/** Sprężyna na krawędzi: kN/m² (kN na metr długości i metr przesunięcia). W jednym miejscu: kN/m. */
export const zPodporaTarczy = z.discriminatedUnion('rodzaj', [
  /** Krawędź stojąca na ścianie albo na ławie. */
  z.object({ id, nazwa, rodzaj: z.literal('krawedz'), ...naKrawedzi, x: zWiez, y: zWiez }),
  /** Słup albo podkładka. Nacisk jest równy na całej szerokości, a ściana może się na niej obrócić. */
  z.object({ id, nazwa, rodzaj: z.literal('slup'), ...wMiejscu, szerokosc: wGranicach('wymiar'), x: zWiez, y: zWiez }),
]);
export type PodporaTarczy = z.infer<typeof zPodporaTarczy>;

/** Stopnie od pionu w stronę dodatniego x, jak w belce: 0 = w dół, 90 = w prawo, 180 = w górę. Brak = 0. */
const pochylenie = z.number().min(-180).max(180).optional();
const zeWspolnych = { id, nazwa, przypadek: id };

export const zObciazenieTarczy = z.discriminatedUnion('rodzaj', [
  /** `q` na początku i `q2` na końcu odcinka, kN na metr krawędzi. Brak `q2` = równomierne. */
  z.object({ ...zeWspolnych, rodzaj: z.literal('krawedziowe'), ...naKrawedzi, q: wGranicach('rozlozone'), q2: wGranicach('rozlozone').optional(), pochylenie }),
  /** `P` w kN, rozłożone równo na `szerokosc` mm. */
  z.object({ ...zeWspolnych, rodzaj: z.literal('sila'), ...wMiejscu, P: wGranicach('sila'), szerokosc: wGranicach('wymiar'), pochylenie }),
]);
export type ObciazenieTarczy = z.infer<typeof zObciazenieTarczy>;

const podparcieLinii = {
  /** Sprężyna: kN/m². */
  ugiecie: zWiez,
  /** Obrót w poprzek krawędzi. `zablokowany` = krawędź utwierdzona, sprężyna: kNm/rad na metr. */
  obrot: zWiez,
  /** Podpora tylko podpiera, więc płyta może się z niej unieść. Brak = trzyma w obie strony. */
  tylkoDociska: z.boolean().optional(),
};
export const zPodporaPlyty = z.discriminatedUnion('rodzaj', [
  z.object({ id, nazwa, rodzaj: z.literal('krawedz'), ...naKrawedzi, ...podparcieLinii, luk: z.boolean().optional() }),
  /** Ściana albo belka pod płytą, w dowolnym miejscu. Płyta nad nią jest ciągła. */
  z.object({ id, nazwa, rodzaj: z.literal('linia'), a: zPunkt, b: zPunkt, ugiecie: zWiez, tylkoDociska: z.boolean().optional() }),
  /** Słup o wymiarach `a` wzdłuż x i `b` wzdłuż y, mm. Nacisk jest równy na całym przekroju. */
  z.object({ id, nazwa, rodzaj: z.literal('slup'), x: wGranicach('wUkladzie'), y: wGranicach('wUkladzie'), a: wGranicach('wymiar'), b: wGranicach('wymiar'), ugiecie: zWiez }),
]);
export type PodporaPlyty = z.infer<typeof zPodporaPlyty>;

export const zObciazeniePlyty = z.discriminatedUnion('rodzaj', [
  /** kN/m² na całej płycie albo na wielokącie wypukłym `obszar`. */
  z.object({ ...zeWspolnych, rodzaj: z.literal('powierzchniowe'), q: wGranicach('rozlozone'), obszar: z.array(zPunkt).min(3).max(20).optional() }),
  /** Ścianka działowa, kN/m. */
  z.object({ ...zeWspolnych, rodzaj: z.literal('liniowe'), a: zPunkt, b: zPunkt, q: wGranicach('rozlozone') }),
  /** kN. Ze śladem `a` × `b` mm moment pod siłą ma wartość, a bez niego rośnie bez końca, gdy zagęszcza się siatkę. */
  z.object({ ...zeWspolnych, rodzaj: z.literal('sila'), x: wGranicach('wUkladzie'), y: wGranicach('wUkladzie'), P: wGranicach('sila'), slad: z.object({ a: wGranicach('wymiar'), b: wGranicach('wymiar') }).optional() }),
]);
export type ObciazeniePlyty = z.infer<typeof zObciazeniePlyty>;

/**
 * Model kratownicowy. Węzeł przypięty do podpory albo obciążenia przejmuje jego siłę, a gdy przypięto ich kilka, siła dzieli się między nie
 * tak, żeby wypadkowa została na swoim miejscu.
 */
export const zKratownica = z.object({
  wezly: z.array(zNaroze.extend({ /** Id podpór i obciążeń. `ciezar` = ciężar własny. */ na: z.array(id).max(20).optional() })).min(2).max(200),
  prety: z.array(z.object({ id, od: id, do: id })).min(1).max(600),
});
export type Kratownica = z.infer<typeof zKratownica>;
export type WezelKratownicy = Kratownica['wezly'][number];

/** Nazwa ciężaru własnego na liście `na`. */
export const CIEZAR = 'ciezar';

const { gammaC, gammaS, alfaCC, kombinacja, gammaGsup, gammaGinf, gammaQ, ksi } = zProjekt.shape.parametry.shape;

const { ekspozycja, wilgotnosc, wiekObciazenia } = zProjekt.shape.srodowisko.shape;

export const SRODOWISKO_DOMYSLNE = { ekspozycja: 'XC1', wilgotnosc: 50, wiekObciazenia: 28 } as const satisfies z.infer<typeof wspolne.srodowisko>;

const wspolne = {
  rodzaj: z.literal('powierzchnia'),
  wersja: z.literal(1),
  nazwa: z.string().min(1).max(120),
  obrys: z.array(zNaroze).min(3).max(100),
  otwory: z.array(zOtwor).max(40),
  /** mm. */
  grubosc: wGranicach('grubosc'),
  materialy: z.object({
    beton: z.enum(KLASY_BETONU),
    stal: z.enum(GATUNKI_STALI),
    rodzajKruszywa: z.enum(RODZAJE_KRUSZYWA).optional(),
    /** kN/m³. */
    ciezar: wGranicach('ciezar'),
    /** Współczynnik Poissona. Beton bez rys ma 0,2, a zarysowany 0 (3.1.3(4)). Tablice z zajęć mają różne. Brak = 0,2. */
    poisson: wGranicach('poisson').optional(),
  }),
  /** Otulina i pręty, dla których liczy się zbrojenie, mm. */
  zbrojenie: z.object({
    otulina: wGranicach('otulina'),
    srednica: wGranicach('srednica'),
    /** Kierunek prętów bliżej powierzchni płyty. Drugi leży głębiej i ma mniejsze ramię. Brak = x. */
    blizej: z.enum(['x', 'y']).optional(),
  }),
  srodowisko: z.object({ ekspozycja, wilgotnosc, wiekObciazenia }).optional(),
  przypadki: z.array(zPrzypadekPowierzchni).min(1).max(20),
  kombinacje: z.array(zKombinacja).max(50).optional(),
  parametry: z.object({ gammaC, gammaS, alfaCC, kombinacja, gammaGsup, gammaGinf, gammaQ, ksi }),
  agent: zSladAgenta,
};

const zTarczaKsztalt = z.object({
  ...wspolne, praca: z.literal('tarcza'),
  podpory: z.array(zPodporaTarczy).max(40), obciazenia: z.array(zObciazenieTarczy).max(200), kratownica: zKratownica.optional(),
});
const zPlytaKsztalt = z.object({
  ...wspolne, praca: z.literal('plyta'),
  podpory: z.array(zPodporaPlyty).max(60), obciazenia: z.array(zObciazeniePlyty).max(200),
  /** Czy ścinanie też wygina płytę. Ma znaczenie, gdy jest grubsza niż 1/10 rozpiętości. Brak = nie, jak w tablicach. */
  scinanie: z.boolean().optional(),
});
export type Tarcza = z.infer<typeof zTarczaKsztalt>;
export type Plyta = z.infer<typeof zPlytaKsztalt>;
export type Powierzchnia = Tarcza | Plyta;

/** Bliżej siebie dwa narożniki są jednym miejscem, m. */
export const NAJKROTSZA_KRAWEDZ = 0.01;

/** Każdy id wskazuje coś, co istnieje, a kształt da się wyciąć z betonu. Czy powierzchnia stoi, mówią dopiero obliczenia. */
export const zPowierzchnia = z.discriminatedUnion('praca', [zTarczaKsztalt, zPlytaKsztalt]).superRefine((p, ctx) => {
  const zle = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });
  const zajete = new Set<string>([CIEZAR]);
  const nowy = (path: (string | number)[], v: string) => {
    if (zajete.has(v)) zle(path, `Dwie rzeczy mają tę samą nazwę ${v}.`);
    zajete.add(v);
  };
  const krawedzie = new Map<string, number>();
  const wielokat = (path: (string | number)[], n: readonly Naroze[]) => n.forEach((v, i) => {
    nowy([...path, i, 'id'], v.id);
    const w = n[(i + 1) % n.length]!;
    const dlugosc = Math.hypot(w.x - v.x, w.y - v.y);
    if (dlugosc < NAJKROTSZA_KRAWEDZ) zle([...path, i], `Narożniki ${v.id} i ${w.id} leżą w tym samym miejscu.`);
    krawedzie.set(v.id, dlugosc);
  });
  wielokat(['obrys'], p.obrys);
  p.otwory.forEach((o, i) => {
    nowy(['otwory', i, 'id'], o.id);
    if (o.ksztalt === 'wielokat') wielokat(['otwory', i, 'naroza'], o.naroza);
  });
  const blad = bladKsztaltu(p);
  if (blad) zle(['obrys'], blad);

  p.przypadki.forEach((v, i) => nowy(['przypadki', i, 'id'], v.id));
  const przypadki = new Set(p.przypadki.map((v) => v.id));
  p.kombinacje?.forEach((k, i) => {
    nowy(['kombinacje', i, 'id'], k.id);
    for (const v of Object.keys(k.mnozniki)) if (!przypadki.has(v)) zle(['kombinacje', i, 'mnozniki', v], `Kombinacja ${k.nazwa} mnoży przypadek ${v}, którego nie ma.`);
  });
  const naBrzegu = (path: (string | number)[], czyj: string, v: PodporaTarczy | ObciazenieTarczy | PodporaPlyty | ObciazeniePlyty) => {
    if (!('krawedz' in v)) return;
    const l = krawedzie.get(v.krawedz);
    if (l === undefined) return zle([...path, 'krawedz'], `${czyj} ${v.id} leży na krawędzi ${v.krawedz}, której nie ma.`);
    const [a, b] = 's' in v ? [v.s, v.s] : [v.od ?? 0, v.do ?? l];
    if (b > l + 1e-6) zle(path, `${czyj} ${v.id} wystaje poza krawędź ${v.krawedz}.`);
    if (!('s' in v) && b - a < 1e-3) zle(path, `${czyj} ${v.id} nie ma długości.`);
  };
  p.podpory.forEach((v, i) => {
    nowy(['podpory', i, 'id'], v.id);
    naBrzegu(['podpory', i], 'Podpora', v);

    if ('luk' in v && v.luk && v.tylkoDociska) zle(['podpory', i, 'luk'], `Podpora ${v.id} jest łukiem, a łuk trzyma płytę w obie strony. Wybierz jedno: łuk albo płytę, która tylko leży.`);
  });
  p.obciazenia.forEach((v, i) => {
    nowy(['obciazenia', i, 'id'], v.id);
    naBrzegu(['obciazenia', i], 'Obciążenie', v);
    if (!przypadki.has(v.przypadek)) zle(['obciazenia', i, 'przypadek'], `Obciążenie ${v.id} należy do przypadku ${v.przypadek}, którego nie ma.`);
  });
  if (p.praca !== 'tarcza' || !p.kratownica) return;
  const wezly = new Set<string>();
  const doczego = new Set([CIEZAR, ...p.podpory.map((v) => v.id), ...p.obciazenia.map((v) => v.id)]);
  p.kratownica.wezly.forEach((w, i) => {
    if (wezly.has(w.id)) zle(['kratownica', 'wezly', i, 'id'], `Dwa węzły kratownicy mają tę samą nazwę ${w.id}.`);
    wezly.add(w.id);
    for (const v of w.na ?? []) if (!doczego.has(v)) zle(['kratownica', 'wezly', i, 'na'], `Węzeł ${w.id} przejmuje siłę ${v}, której nie ma.`);
  });
  p.kratownica.prety.forEach((r, i) => {
    if (!wezly.has(r.od) || !wezly.has(r.do)) zle(['kratownica', 'prety', i], `Pręt ${r.id} łączy węzeł, którego nie ma.`);
    else if (r.od === r.do) zle(['kratownica', 'prety', i], `Pręt ${r.id} łączy węzeł ${r.od} z nim samym.`);
  });
});

/** Dwa razy pole wielokąta, dodatnie, gdy narożniki idą przeciwnie do ruchu wskazówek zegara. */
export const podwojnePole = (n: readonly Punkt[]): number => n.reduce((s, a, i) => { const b = n[(i + 1) % n.length]!; return s + a.x * b.y - b.x * a.y; }, 0);

export function wewnatrz(n: readonly Punkt[], { x, y }: Punkt): boolean {
  let w = false;
  n.forEach((a, i) => {
    const b = n[(i + 1) % n.length]!;
    if (a.y > y !== b.y > y && x < a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x)) w = !w;
  });
  return w;
}

/** Najkrótsza odległość dwóch odcinków, 0 gdy się przecinają. */
export function odlegloscOdcinkow(a: Punkt, b: Punkt, c: Punkt, d: Punkt): number {
  const strona = (p: Punkt, q: Punkt, r: Punkt) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  if (strona(a, b, c) * strona(a, b, d) < 0 && strona(c, d, a) * strona(c, d, b) < 0) return 0;
  return Math.min(odPunktuDoOdcinka(a, c, d), odPunktuDoOdcinka(b, c, d), odPunktuDoOdcinka(c, a, b), odPunktuDoOdcinka(d, a, b));
}

export function odPunktuDoOdcinka(p: Punkt, a: Punkt, b: Punkt): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/** Dlaczego takiego kształtu nie da się wyciąć, albo null. Sprawdza go też `policz`, bo przy przeciąganiu otworu nikt nie woła `parse`. */
export function bladKsztaltu({ obrys, otwory }: Pick<Powierzchnia, 'obrys' | 'otwory'>): string | null {
  const NAJCIENIEJ = NAJKROTSZA_KRAWEDZ;
  const sam = (n: readonly Punkt[]) => n.some((a, i) => n.some((c, j) => {
    if (j < i + 2 || (i === 0 && j === n.length - 1)) return false;
    return odlegloscOdcinkow(a, n[i + 1]!, c, n[(j + 1) % n.length]!) < NAJCIENIEJ;
  }));
  if (Math.abs(podwojnePole(obrys)) < 2e-4 || sam(obrys)) return 'Obrys przecina sam siebie albo jest za wąski.';
  const boki = (n: readonly Punkt[]) => n.map((a, i) => [a, n[(i + 1) % n.length]!] as const);
  for (const [i, o] of otwory.entries()) {
    const srodek = o.ksztalt === 'kolo' ? o : o.naroza[0]!;
    if (o.ksztalt === 'wielokat' && (Math.abs(podwojnePole(o.naroza)) < 2e-4 || sam(o.naroza))) return `Otwór ${o.id} przecina sam siebie albo jest za wąski.`;
    const odstep = (a: Punkt, b: Punkt) => (o.ksztalt === 'kolo' ? odPunktuDoOdcinka(o, a, b) - o.r : Math.min(...boki(o.naroza).map(([c, d]) => odlegloscOdcinkow(a, b, c, d))));
    if (!wewnatrz(obrys, srodek) || boki(obrys).some(([a, b]) => odstep(a, b) < NAJCIENIEJ)) return `Otwór ${o.id} wychodzi poza obrys.`;
    for (const w of otwory.slice(0, i)) {
      const styk = w.ksztalt === 'wielokat' ? boki(w.naroza).some(([a, b]) => odstep(a, b) < NAJCIENIEJ) || wewnatrz(w.naroza, srodek)
        : o.ksztalt === 'kolo' ? Math.hypot(o.x - w.x, o.y - w.y) - o.r - w.r < NAJCIENIEJ
          : boki(o.naroza).some(([a, b]) => odPunktuDoOdcinka(w, a, b) - w.r < NAJCIENIEJ);
      const w0 = w.ksztalt === 'kolo' ? w : w.naroza[0]!;
      const wSrodku = o.ksztalt === 'wielokat' ? wewnatrz(o.naroza, w0) : Math.hypot(w0.x - o.x, w0.y - o.y) < o.r;
      if (styk || wSrodku) return `Otwory ${w.id} i ${o.id} zachodzą na siebie. Połącz je w jeden.`;
    }
  }
  return null;
}

/** Kąt, który beton zajmuje w każdym narożu, radiany. W narożach otworów jest większy od półpełnego. */
export function katyNarozy({ obrys, otwory }: Pick<Powierzchnia, 'obrys' | 'otwory'>): (Punkt & { kat: number })[] {
  const petle = [[obrys, 1], ...otwory.flatMap((o) => (o.ksztalt === 'wielokat' ? [[o.naroza, -1] as const] : []))] as const;
  return petle.flatMap(([n, znak]) => {
    const obieg = Math.sign(podwojnePole(n)) * znak;
    return n.map((b, i) => {
      const [a, c] = [n[(i + n.length - 1) % n.length]!, n[(i + 1) % n.length]!];
      const skret = Math.atan2((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x), (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y));
      return { x: b.x, y: b.y, kat: Math.PI - obieg * skret };
    });
  });
}

/** Naroża, w których naprężenia i momenty rosną bez ograniczeń. */
export const wklesleNaroza = (p: Pick<Powierzchnia, 'obrys' | 'otwory'>): Punkt[] => katyNarozy(p).filter((v) => v.kat > 1.02 * Math.PI).map(({ x, y }) => ({ x, y }));
