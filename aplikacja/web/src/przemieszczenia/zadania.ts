/**
 * Zadania do otwarcia na tym ekranie: belka z programu albo gotowy układ. Każde to zwykły dokument układu i trzy temperatury, bo na zajęciach
 * podaje się je po obu stronach pręta i przy montażu, a dokument trzyma już tylko różnicę i ogrzanie.
 */
import { OGRANICZENIA, temperaturaZPomiarow, ukladZBelki, zUklad, type ObciazenieUkladu, type PodporaWezla, type Pret, type Ruch, type Uklad, type Wezel } from '@strzemie/uklady';
import type { Projekt, Wiez } from '@strzemie/silnik';
import { przyczynaObciazenia, zdejmijCiezar, zProfilami, type ProfilePretow } from '@strzemie/metody';
import { jestUkladem, type BelkaAlboUklad } from '../stan/dokument.ts';
import { klucze, wPare, wymagane } from '@strzemie/silnik/krotki';

/**
 * °C. `naZewnatrz` to strona dalsza od środka konstrukcji, a w belce góra. Pręt, obok którego jest inaczej, ma własną parę: góra i dół przekroju,
 * czyli w pręcie pionowym lewa i prawa strona.
 */
export type Temperatury = { naZewnatrz: number; wSrodku: number; montaz: number; prety?: Readonly<Record<string, readonly [gora: number, dol: number]>> };

export type RuchPodpory = Record<'x' | 'y' | 'wokolZ', number>;

export type Zadanie = {
  uklad: Uklad;
  temperatury: Temperatury | null;
  /** Profile w grupach prętów zamiast sztywności zapisanych w układzie. */
  profile?: ProfilePretow | null;
};

const wiez = (trzymany: true | number | undefined): Wiez => (trzymany === undefined ? 'wolny' : trzymany === true ? 'zablokowany' : { sztywnosc: trzymany });

export const kazdaWiez = ({ x, y, z, wokolX, wokolY, wokolZ }: PodporaWezla['wiezy'], zmien: (w: Wiez) => Wiez): PodporaWezla['wiezy'] =>
  ({ x: zmien(x), y: zmien(y), z: zmien(z), wokolX: zmien(wokolX), wokolY: zmien(wokolY), wokolZ: zmien(wokolZ) });

const trzyma = ({ x, y, z, wokolX, wokolY, wokolZ }: Partial<Record<Ruch, true | number>>): PodporaWezla => ({
  wiezy: { x: wiez(x), y: wiez(y), z: wiez(z), wokolX: wiez(wokolX), wokolY: wiez(wokolY), wokolZ: wiez(wokolZ) },
});

const UTWIERDZENIE = trzyma({ x: true, y: true, wokolZ: true });
const NIEPRZESUWNA = trzyma({ x: true, y: true });
const PRZESUWNA = trzyma({ y: true });

const w = (id: string, x: number, y: number, podpora?: PodporaWezla): Wezel => ({ id, x, y, z: 0, ...(podpora && { podpora }) });
const p = (od: string, dokad: string, przekroj = '1', reszta: Partial<Pret> = {}): Pret => ({ id: `${od}${dokad}`, od, do: dokad, przekroj, ...reszta });

type Obc = ObciazenieUkladu extends infer T ? (T extends { przypadek: string } ? Omit<T, 'id' | 'przypadek'> : never) : never;

/** EI, kNm², i krotności typów. Kratownica ma zamiast tego EA, kN. Wysokość przekroju, mm, jest potrzebna tylko do temperatury. */
function zadanie(nazwa: string, EI: number, typy: readonly number[], wezly: Wezel[], prety: Pret[], obciazenia: Obc[], EA?: number): Uklad {
  return zUklad.parse({
    rodzaj: 'uklad', wersja: 2, nazwa, ruchy: [...OGRANICZENIA.plaski], wezly, prety, materialy: [], przypadki: [{ id: 'P', nazwa: 'Siły', dzialanie: 'G' }],
    przekroje: typy.map((k, i) => ({ id: String(i + 1), rodzaj: 'sztywnosc', h: 240, ...(EA ? { EA: k * EA } : { EI: k * EI }) })),
    obciazenia: obciazenia.map((o, i) => ({ ...o, id: `o${i + 1}`, przypadek: 'P' })), ...(!EA && { zapis: { EI } }),
  });
}

/** Pręty jak w gotowych kratownicach: D to pas dolny, G górny, S słupki, a K krzyżulce. Dwie cyfry to węzły na końcach. */
const pretyKratownicy = (grupy: Partial<Record<'D' | 'G' | 'S' | 'K', readonly string[]>>): Pret[] =>
  Object.entries(grupy).flatMap(([litera, pary]) => pary.map((ab, i): Pret => ({ id: `${litera}${i + 1}`, od: wymagane(ab[0], 'koniec'), do: wymagane(ab[1], 'koniec'), przekroj: '1', praca: 'osiowa' })));

export const PRZYKLADY = {
  belka: {
    nazwa: 'Belka na trzech podporach',
    uklad: () => zadanie('Belka na trzech podporach', 17_000, [1, 1.5], [w('A', 0, 0, UTWIERDZENIE), w('B', 5, 0, PRZESUWNA), w('C', 9, 0, PRZESUWNA)], [p('A', 'B', '2'), p('B', 'C')],
      [{ rodzaj: 'liniowe', prety: ['AB'], x1: 0, x2: 5, q1: 12, q2: 12 }, { rodzaj: 'sila', prety: ['BC'], x: 2, P: 12 }]),
  },
  belkaZWysiegnikiem: {
    nazwa: 'Belka z wysięgnikiem',
    uklad: () => zadanie('Belka z wysięgnikiem', 8000, [1], [w('A', 0, 0, NIEPRZESUWNA), w('B', 6, 0, PRZESUWNA), w('C', 8, 0)], [p('A', 'B'), p('B', 'C')],
      [{ rodzaj: 'liniowe', prety: ['AB'], x1: 0, x2: 4, q1: 9, q2: 9 }, { rodzaj: 'silaWezla', wezel: 'C', P: 8 }]),
  },
  rama: {
    nazwa: 'Rama ze słupem i ryglem',
    uklad: () => zadanie('Rama ze słupem i ryglem', 33_000, [1], [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 4), w('C', 5, 4, PRZESUWNA)], [p('A', 'B'), p('B', 'C')],
      [{ rodzaj: 'liniowe', prety: ['BC'], x1: 0, x2: 5, q1: 10, q2: 10 }, { rodzaj: 'silaWezla', wezel: 'B', P: 15, pochylenie: 90 }]),
  },
  ramaUkosna: {
    nazwa: 'Rama z ukośnym słupem',
    uklad: () => zadanie('Rama z ukośnym słupem', 60_000, [1, 1.4], [w('A', 0, 0, trzyma({ x: true, y: 4000 })), w('B', 2, 4), w('C', 8, 4), w('D', 8, 0, UTWIERDZENIE)], [p('A', 'B'), p('B', 'C', '2'), p('C', 'D')],
      [{ rodzaj: 'silaWezla', wezel: 'B', P: 18 }, { rodzaj: 'liniowe', prety: ['BC'], x1: 0, x2: 6, q1: 8, q2: 8 }, { rodzaj: 'sila', prety: ['CD'], x: 2, P: 24, pochylenie: -90 }]),
  },
  ramaPrzegub: {
    nazwa: 'Rama z przegubem',
    uklad: () => zadanie('Rama z przegubem', 17_000, [1], [w('A', 0, 0, NIEPRZESUWNA), w('B', 1.5, 4), w('G', 4, 4), w('C', 6, 4), w('D', 7.5, 4), w('E', 6, 0, NIEPRZESUWNA)],
      [p('A', 'B'), p('B', 'G', '1', { koniecDo: { obrot: 'wolny' } }), p('G', 'C'), p('C', 'D'), p('E', 'C')],
      [{ rodzaj: 'silaWezla', wezel: 'B', P: 12, pochylenie: 90 }, { rodzaj: 'liniowe', prety: ['GC', 'CD'], x1: 0, x2: 3.5, q1: 6, q2: 6 }]),
  },
  ramaSciskana: {
    nazwa: 'Rama z siłami na słupach',
    uklad: () => zadanie('Rama z siłami na słupach', 20_000, [1, 2], [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 4), w('C', 5, 4), w('D', 5, 0, NIEPRZESUWNA)], [p('A', 'B'), p('B', 'C', '2'), p('D', 'C')],
      [{ rodzaj: 'silaWezla', wezel: 'B', P: 1 }, { rodzaj: 'silaWezla', wezel: 'C', P: 0.6 }]),
  },
  kratownica: {
    nazwa: 'Kratownica',
    uklad: () => zadanie('Kratownica', 0, [1], [w('1', 0, 0, NIEPRZESUWNA), w('2', 3, 0), w('3', 6, 0), w('4', 9, 0, PRZESUWNA), w('5', 0, 2), w('6', 3, 2.5), w('7', 6, 3), w('8', 9, 3.5)],
      pretyKratownicy({ D: ['12', '23', '34'], G: ['56', '67', '78'], S: ['15', '26', '37', '48'], K: ['52', '63', '74'] }),
      [{ rodzaj: 'silaWezla', wezel: '6', P: 40 }, { rodzaj: 'silaWezla', wezel: '7', P: 25 }, { rodzaj: 'silaWezla', wezel: '8', P: 15, pochylenie: 90 }], 200_000),
  },
  kratownicaCiagla: {
    nazwa: 'Kratownica na trzech podporach',
    uklad: () => zadanie('Kratownica na trzech podporach', 0, [1], [w('1', 0, 0, NIEPRZESUWNA), w('2', 3, 0), w('3', 6, 0, PRZESUWNA), w('4', 9, 0), w('5', 12, 0, PRZESUWNA), w('6', 1.5, 2.5), w('7', 4.5, 2.5), w('8', 7.5, 2.5), w('9', 10.5, 2.5)],
      pretyKratownicy({ D: ['12', '23', '34', '45'], G: ['67', '78', '89'], K: ['16', '62', '27', '73', '38', '84', '49', '95'] }),
      [{ rodzaj: 'silaWezla', wezel: '7', P: 50 }, { rodzaj: 'silaWezla', wezel: '9', P: 30 }], 180_000),
  },
} as const satisfies Record<string, { nazwa: string; uklad: () => Uklad }>;
export type IdPrzykladu = keyof typeof PRZYKLADY;
export const ID_PRZYKLADOW = klucze(PRZYKLADY);

/** Belka z programu jako zadanie: bez ciężaru własnego i współczynników, tylko to, co ktoś na niej położył, i tylko w płaszczyźnie rysunku. */
export function zadanieZBelki(projekt: Projekt): Zadanie {
  const uklad = ukladZBelki(projekt);
  // Końce i przeguby belki nie mają w programie nazw, więc dostają kolejne litery.
  const zajete = new Set(projekt.belka.podpory.map((q) => q.id));
  const wolne = Array.from('ABCDEFGHIJLMNOPRSTUW').filter((l) => !zajete.has(l));
  const nazwy = new Map(uklad.wezly.map((q) => [q.id, zajete.has(q.id) ? q.id : wolne.shift() ?? q.id]));
  const nowa = (id: string) => wymagane(nazwy.get(id), 'nazwa');
  const prety = new Map(uklad.prety.map((q) => [q.id, `${nowa(q.od)}${nowa(q.do)}`]));
  const plaskie = (uklad.ruchy ?? OGRANICZENIA.plaski).filter((r) => OGRANICZENIA.plaski.some((plaski) => plaski === r));

  return {
    temperatury: null,
    uklad: zdejmijCiezar({
      ...uklad, ruchy: plaskie, elementy: undefined,
      wezly: uklad.wezly.map((q) => ({ ...q, id: nowa(q.id) })),
      prety: uklad.prety.map((q) => ({ ...q, id: wymagane(prety.get(q.id), 'pręt'), od: nowa(q.od), do: nowa(q.do) })),
      obciazenia: uklad.obciazenia.map((o) => ('prety' in o ? { ...o, prety: o.prety.map((id) => wymagane(prety.get(id), 'pręt')) } : { ...o, wezel: nowa(o.wezel) })),
    }),
  };
}

/** Konstrukcja z rysunku ma już nazwy z liter, więc wystarczy zdjąć ciężar własny i to, co należy do elementów żelbetowych. */
function zadanieZUkladu({ elementy: _e, kombinacje: _k, ...uklad }: Uklad): Zadanie {
  return { temperatury: null, uklad: zdejmijCiezar(uklad) };
}
export const zadanieZ = (moje: BelkaAlboUklad): Zadanie => (jestUkladem(moje) ? zadanieZUkladu(moje) : zadanieZBelki(moje));

export type Zrodlo = 'moja' | IdPrzykladu;

export const zadanieZeZrodla = (zrodlo: Zrodlo, moje: BelkaAlboUklad): Zadanie => (zrodlo === 'moja' ? zadanieZ(moje) : { uklad: PRZYKLADY[zrodlo].uklad(), temperatury: null });

/** Belka obrócona wokół osi o kąt pośredni zgina się w dwóch płaszczyznach naraz, więc nie jest zadaniem płaskim. */
export const zginaSieUkosnie = ({ prety }: Uklad): boolean => prety.some((q) => (q.obrot ?? 0) % 90 !== 0);

/** Czy zewnętrzna strona pręta to góra jego przekroju. W ryglu tak, a w prawym słupie na zewnątrz patrzy dół. */
export function goraNaZewnatrz(uklad: Uklad, pret: Pret): boolean {
  const [a, b] = wPare([pret.od, pret.do], (id) => wymagane(uklad.wezly.find((q) => q.id === id), 'węzeł'));
  const srodek = uklad.wezly.reduce<readonly [number, number]>((s, q) => [s[0] + q.x / uklad.wezly.length, s[1] + q.y / uklad.wezly.length], [0, 0]);
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  // Góra przekroju patrzy w górę, a w pręcie pionowym w lewo.
  const gora = Math.abs(dx) < 1e-5 * Math.hypot(dx, dy) ? [-1, 0] as const : wPare([-dy, dx], (v) => v * Math.sign(dx));
  const odSrodka = ((a.x + b.x) / 2 - srodek[0]) * gora[0] + ((a.y + b.y) / 2 - srodek[1]) * gora[1];
  return odSrodka > -1e-9;
}

/** Temperatura nad górą i pod dołem przekroju tego pręta. */
export const temperaturyPreta = (uklad: Uklad, pret: Pret, t: Temperatury): readonly [gora: number, dol: number] => t.prety?.[pret.id] ?? (goraNaZewnatrz(uklad, pret) ? [t.naZewnatrz, t.wSrodku] : [t.wSrodku, t.naZewnatrz]);

/** Dokument do obliczeń: profile zamieniają się w sztywności, a temperatury z trzech liczb w obciążenia prętów. */
export function zlozUklad({ uklad: zadany, temperatury: t, profile }: Zadanie): Uklad {
  const uklad = profile ? zProfilami(zadany, profile) : zadany;
  if (!t) return uklad;

  return {
    ...uklad,
    obciazenia: [...uklad.obciazenia, ...uklad.prety.map((q): ObciazenieUkladu =>
      ({ id: `t-${q.id}`, przypadek: wymagane(uklad.przypadki[0], 'przypadek').id, rodzaj: 'temperatura', prety: [q.id], ...temperaturaZPomiarow(...temperaturyPreta(uklad, q, t), t.montaz) }))],
  };
}

export const bezTemperatury = (z: Zadanie): Zadanie => ({ ...z, temperatury: null, uklad: { ...z.uklad, obciazenia: z.uklad.obciazenia.filter((o) => przyczynaObciazenia(o) !== 'temperatura') } });

export const zPomiarami = (z: Zadanie, temperatury: Temperatury): Zadanie => ({ ...bezTemperatury(z), temperatury });

export const podmienObciazenie = (z: Zadanie, nowe: ObciazenieUkladu): Zadanie => ({ ...z, uklad: { ...z.uklad, obciazenia: z.uklad.obciazenia.map((o) => (o.id === nowe.id ? { ...nowe, przypadek: o.przypadek } : o)) } });

export function zRuchemPodpory(z: Zadanie, wezel: string, ruch: RuchPodpory): Zadanie {
  const reszta = z.uklad.obciazenia.filter((o) => o.rodzaj !== 'osiadanie' || o.wezel !== wezel);
  const stoi = Object.values(ruch).every((v) => v === 0);

  return { ...z, uklad: { ...z.uklad, obciazenia: stoi ? reszta : [...reszta, { id: `osiadanie-${wezel}`, przypadek: wymagane(z.uklad.przypadki[0], 'przypadek').id, rodzaj: 'osiadanie', wezel, ruch }] } };
}
