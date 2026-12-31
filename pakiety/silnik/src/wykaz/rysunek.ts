/**
 * Rysunek zbrojenia belki: widok z boku, przekroje, pręty wyciągnięte pod belką i wykaz stali. Wszystko w milimetrach, w skali 1:1.
 * Napisy mają taką wysokość, żeby na wydruku 1:20 miały 2,5 mm.
 */
import { analizuj } from '../analizuj.ts';
import type { Model, Sekcja } from '../model.ts';
import { oparcieWModelu } from '../oparcie.ts';
import { oparta, zamocowana } from '../podpory.ts';
import type { Geometria } from '../przekroj/geometria.ts';
import type { GrupaPretow, Podpora, Projekt } from '../schemat.ts';
import { pl } from '../sgn/wspolne.ts';
import type { WynikAnalizy } from '../wyniki.ts';
import { zapiszDxf, zasieg, type ElementRysunku, type Punkt2 } from './dxf.ts';
import { ksztaltZWymiarami, lamana, lancuch, linia, napis, poziomyKrawedzi, WARSTWY, wymiar, type NazwaWarstwy } from './kreski.ts';
import { punktyKsztaltu } from './ksztalt.ts';
import { wykazStali, type UlozonyPret, type Wykaz } from './pozycje.ts';
import { pismoWSkali, skalaNaA3 } from './skala.ts';
import type { Pozycja } from './spis.ts';
import { tabelaWykazu } from './tabela.ts';

const WARSTWA_PRETOW: Record<GrupaPretow['polozenie'], NazwaWarstwy> = { dol: 'PRETY_DOLNE', gora: 'PRETY_GORNE', bok: 'PRETY_BOCZNE' };

interface Miara {
  readonly skala: number;
  readonly pismo: number;
  readonly tytul: number;
  readonly odstep: number;
}

function miaraWSkali(skala: number): Miara {
  const pismo = pismoWSkali(skala);

  return { skala, pismo, tytul: 1.6 * pismo, odstep: 6 * pismo };
}

export interface SlupPrzyPodporze {
  readonly dol: boolean;
  readonly gora: boolean;
}

export type SlupyPodpor = ReadonlyMap<string, SlupPrzyPodporze>;

const BEZ_SLUPOW: SlupyPodpor = new Map();

export function skalaDxfBelki({ model }: Extract<WynikAnalizy, { ok: true }>): number {
  const [od, dokad] = koncePodpor(model);

  return skalaNaA3(() => [[linia('BETON', [od, 0], [dokad, model.geometria.h])]]);
}

const SKALA_PRZEKROJOW = 20;

const PRZEKROJE = miaraWSkali(SKALA_PRZEKROJOW);

const miaraBelki = (wynik: WynikAnalizy): Miara => miaraWSkali(wynik.ok ? skalaDxfBelki(wynik) : SKALA_PRZEKROJOW);

export function rysunekDxf(projekt: Projekt, wynik: WynikAnalizy = analizuj(projekt), slupy = BEZ_SLUPOW): string {
  const m = miaraBelki(wynik);

  return zapiszDxf(kreskiBelki(projekt, wynik, slupy, m), WARSTWY, m.skala);
}

export function kreskiBelki(projekt: Projekt, wynik: WynikAnalizy = analizuj(projekt), slupy = BEZ_SLUPOW, m = miaraBelki(wynik)): ElementRysunku[] {
  if (!wynik.ok) return wynik.uwagi.map((u, i) => podpis('OPISY', [0, -2 * m.pismo * i], u.tresc, m.pismo));
  const { model } = wynik;
  const wykaz = wykazStali(projekt, wynik);
  const przekroje = roznePrzekroje(model);
  const L = projekt.belka.dlugosc * 1000;
  const obok = L + 4 * m.odstep;
  const { h } = model.geometria;

  const wyciagniete = pretyWyciagniete(model, wykaz, -3.5 * m.odstep, m);
  const strzemiona = strzemionaWyciagniete(wykaz, obok, -3.5 * PRZEKROJE.odstep, PRZEKROJE);
  return [
    podpis('OPISY', [0, h + 2 * m.odstep], projekt.nazwa, m.tytul),
    podpis('OPISY', [0, h + 2 * m.odstep - 2 * m.pismo], opisMaterialow(projekt, m), m.pismo),
    ...widok(model, wykaz, przekroje, slupy, m),
    ...wyciagniete.elementy,
    ...przekroje.flatMap((p, i) => przekroj(model, wykaz, p, obok + i * (szerokosc(model) + 2.5 * PRZEKROJE.odstep), PRZEKROJE)),
    ...strzemiona.elementy,
    ...tabelaWykazu(wykaz, { nazwa: projekt.nazwa, y: Math.min(wyciagniete.dol, strzemiona.dol) - m.odstep, pismo: m.pismo, uwagi: wykaz.uwagi }),
  ];
}

const podpis = (warstwa: NazwaWarstwy, p: Punkt2, tresc: string, wysokosc: number, wyrownanie: 'lewo' | 'srodek' | 'prawo' = 'lewo'): ElementRysunku => napis(warstwa, p, tresc, wysokosc, { wyrownanie });

const poziomy = ({ pismo }: Miara, x1: number, x2: number, y: number, tresc?: string): ElementRysunku[] => wymiar([x1, y], [x2, y], { pismo, ...(tresc !== undefined && { tresc }) });

const opisMaterialow = ({ materialy: { beton, stalPodluzna, stalStrzemion }, zbrojenie, przekroj }: Projekt, { skala }: Miara): string =>
  `Beton ${beton}, pręty ${stalPodluzna}, strzemiona ${stalStrzemion}, otulina ${pl(zbrojenie.otulina)} mm. Wymiary w mm, napisy na wydruk 1:${skala}${skala === SKALA_PRZEKROJOW ? '' : `, a przekroje na 1:${SKALA_PRZEKROJOW}`}.${przekroj.ksztalt === 'katowy' ? ' Przekroje widziane od prawego końca belki.' : ''}`;

export const opisPozycji = (p: Pozycja): string => `${p.nr}  ${p.liczba}ø${pl(p.srednica)}  L=${p.dlugosc}`;

// --- Widok z boku ---

/** Prawdziwe końce betonu, mm. Model kończy belkę w osi podpory, a beton leży na całej jej szerokości. */
function koncePodpor(model: Model): [number, number] {
  const { belka } = model.projekt;
  const krawedzie = (x: number) => belka.podpory.filter((p) => oparta(p) && Math.abs(p.x - x) < 1e-6).flatMap((p) => oparcieWModelu(model, p).krawedzie_m);
  return [Math.min(0, ...krawedzie(0)) * 1000, Math.max(belka.dlugosc, ...krawedzie(belka.dlugosc)) * 1000];
}

function rysunekPodpory(model: Model, p: Podpora, h: number, L: number, slup: SlupPrzyPodporze | undefined, m: Miara): ElementRysunku[] {
  const x = p.x * 1000;

  if (slup) {
    const [lewy, prawy] = oparcieWModelu(model, p).krawedzie_m.map((v) => v * 1000) as [number, number];

    return [...(slup.dol ? [[0, -m.odstep] as const] : []), ...(slup.gora ? [[h, h + m.odstep] as const] : [])].flatMap(([od, dokad]) => [linia('PODPORY', [lewy, od], [lewy, dokad]), linia('PODPORY', [prawy, od], [prawy, dokad])]);
  }

  if (oparta(p)) {
    const { krawedzie_m: [lewa, prawa] } = oparcieWModelu(model, p);
    const [od, dokad] = [Math.min(lewa * 1000, x - 50), Math.max(prawa * 1000, x + 50)];
    return [lamana('PODPORY', [[od, 0], [dokad, 0], [dokad, -m.odstep], [od, -m.odstep]], true)];
  }
  if (!zamocowana(p)) return [];
  // Ściana stoi po tej stronie lica, po której nie ma belki.
  const grubosc = Math.max(p.szerokosc, 200) * (x < L / 2 ? -1 : 1);
  return [lamana('PODPORY', [[x, -m.odstep], [x + grubosc, -m.odstep], [x + grubosc, h + m.odstep], [x, h + m.odstep]], true)];
}

export function licaPodpor(model: Model): number[] {
  const [od, dokad] = koncePodpor(model).map((v) => v / 1000) as [number, number];
  const lica = model.projekt.belka.podpory.flatMap((p) => (oparta(p) && p.szerokosc > 0 ? oparcieWModelu(model, p).krawedzie_m : [p.x]));

  return [od, ...lica, dokad].filter((x) => x >= od - 1e-6 && x <= dokad + 1e-6).toSorted((a, b) => a - b).filter((x, i, t) => i === 0 || x - t[i - 1]! > 1e-4);
}

function widok(model: Model, wykaz: Wykaz, przekroje: readonly Przekroj[], slupy: SlupyPodpor, m: Miara): ElementRysunku[] {
  const { projekt, geometria: { h, obrys, otwor } } = model;
  const { belka, zbrojenie } = projekt;
  const L = belka.dlugosc * 1000;
  const [x0, x1] = koncePodpor(model);
  const krawedzie = (warstwa: NazwaWarstwy, punkty: readonly { y: number }[]) =>
    [...new Set(punkty.map((p) => p.y))].filter((y) => y > 0 && y < h).map((y) => linia(warstwa, [x0, y], [x1, y]));
  const osie = [0, ...belka.podpory.map((p) => p.x * 1000), L].sort((a, b) => a - b).filter((x, i, t) => i === 0 || x - t[i - 1]! > 1e-3);
  return [
    lamana('BETON', [[x0, 0], [x1, 0], [x1, h], [x0, h]], true),
    ...krawedzie('BETON', obrys),
    ...krawedzie('KRAWEDZIE_NIEWIDOCZNE', otwor ?? []),
    ...belka.podpory.flatMap((p) => rysunekPodpory(model, p, h, L, slupy.get(p.id), m)),
    // Miejsce połączenia. Jego kształt zależy od systemu, więc rysunek pokazuje tylko, gdzie jest.
    ...(belka.przeguby ?? []).map((g) => linia('PODPORY', [g.x * 1000, -0.5 * m.odstep], [g.x * 1000, h + 0.5 * m.odstep])),
    ...pretyWWidoku(wykaz.prety).map((p) => lamana(WARSTWA_PRETOW[zbrojenie.prety[p.indeksGrupy]!.polozenie], osPreta(p))),
    // Pętle stojące w tym samym miejscu zasłaniają się nawzajem, więc widać jedną kreskę.
    ...miejsca(wykaz).flatMap(({ x, y0, y1 }) => x.map((v) => linia('STRZEMIONA', [v * 1000, y0], [v * 1000, y1]))),
    ...zbrojenie.strzemiona.flatMap((s, i) => {
      const u = wykaz.strzemiona.find((q) => q.indeksStrefy === i);
      return u ? poziomy(m, Math.max(0, s.odX * 1000), Math.min(L, s.doX * 1000), -1.4 * m.odstep, `${u.x.length} nr${u.nr} co ${pl(Math.floor((u.rozstaw ?? s.rozstaw) + 1e-6))}`) : [];
    }),
    ...osie.slice(1).flatMap((x, i) => poziomy(m, osie[i]!, x, -1.9 * m.odstep)),
    ...lancuch(licaPodpor(model).map((x): Punkt2 => [x * 1000, -2.4 * m.odstep]), { pismo: m.pismo }),
    ...przekroje.flatMap((p) => {
      const x = p.x * 1000;
      return [
        linia('WYMIARY', [x, h + 0.2 * m.odstep], [x, h + 0.6 * m.odstep]), linia('WYMIARY', [x, -0.2 * m.odstep], [x, -0.6 * m.odstep]),
        podpis('OPISY', [x + m.pismo / 2, h + 0.35 * m.odstep], p.nazwa, m.pismo), podpis('OPISY', [x + m.pismo / 2, -0.55 * m.odstep], p.nazwa, m.pismo),
      ];
    }),
  ];
}

/** Pręty tej samej grupy leżą w widoku z boku jeden za drugim. Z każdego takiego zestawu rysujemy jeden. */
function pretyWWidoku(prety: readonly UlozonyPret[]): UlozonyPret[] {
  const rozne = new Map(prety.map((p) => [[p.indeksGrupy, p.y, p.odX, p.doX].join('/'), p]));
  return [...rozne.values()];
}

/** Oś pręta w widoku z boku, mm, razem z zagiętymi końcami. */
function osPreta({ odX, doX, y, ramieOd, ramieDo }: UlozonyPret, naY = y): Punkt2[] {
  const [a, b] = [odX * 1000, doX * 1000];
  return [...(ramieOd ? [[a, naY + ramieOd] as const] : []), [a, naY], [b, naY], ...(ramieDo ? [[b, naY + ramieDo] as const] : [])];
}

function miejsca({ strzemiona }: Wykaz): { x: number[]; y0: number; y1: number }[] {
  const strefy = new Map<number, { x: number[]; y0: number; y1: number }>();
  for (const { indeksStrefy, x, naroza } of strzemiona) {
    if (indeksStrefy === null || strefy.has(indeksStrefy)) continue;
    const y = naroza.map((p) => p.y);
    strefy.set(indeksStrefy, { x, y0: Math.min(...y), y1: Math.max(...y) });
  }
  return [...strefy.values()];
}

// --- Pręty wyciągnięte ---

const pozycjaNr = ({ pozycje }: Wykaz, nr: number): Pozycja => pozycje[nr - 1]!;

/** Każda pozycja raz, dokładnie pod miejscem, w którym leży w belce. Od górnych do dolnych, tak jak w belce. */
function pretyWyciagniete(model: Model, wykaz: Wykaz, odY: number, m: Miara): { elementy: ElementRysunku[]; dol: number } {
  const grupy = model.projekt.zbrojenie.prety;
  const elementy: ElementRysunku[] = [];
  const kolejnosc = { gora: 0, bok: 1, dol: 2 } as const;
  const polozenie = (p: UlozonyPret) => grupy[p.indeksGrupy]!.polozenie;
  let y = odY;
  for (const p of rozneMiejsca(wykaz.prety).sort((a, b) => kolejnosc[polozenie(a)] - kolejnosc[polozenie(b)] || b.y - a.y || a.odX - b.odX)) {
    const sztuk = wykaz.prety.filter((q) => q.nr === p.nr && taSamaOs(p, q)).length;
    const pozycja = pozycjaNr(wykaz, p.nr);
    const [a, b] = [p.odX * 1000, p.doX * 1000];
    y -= Math.max(0, p.ramieOd, p.ramieDo);
    elementy.push(
      lamana(WARSTWA_PRETOW[polozenie(p)], osPreta(p, y)),
      podpis('OPISY', [(a + b) / 2, y + m.pismo / 2], opisPozycji({ ...pozycja, liczba: sztuk }), m.pismo, 'srodek'),
      // Odcinek prosty stoi w kształcie po ramieniu, a gdy ramion nie ma, jest jedyny.
      podpis('WYMIARY', [(a + b) / 2, y - 1.4 * m.pismo], pl(pozycja.ksztalt.odcinki[1] ?? pozycja.ksztalt.odcinki[0]!), m.pismo, 'srodek'),
      ...([[a, p.ramieOd, 'prawo'], [b, p.ramieDo, 'lewo']] as const).filter(([, ramie]) => ramie !== 0).map(([x, ramie, strona]) =>
        podpis('WYMIARY', [x + (strona === 'lewo' ? 1 : -1) * (m.pismo / 2), y + ramie / 2], pl(Math.abs(ramie)), m.pismo, strona)),
    );
    y -= Math.max(0, -p.ramieOd, -p.ramieDo) + m.odstep;
  }
  return { elementy, dol: y };
}

/** Pręty o tej samej pozycji i tym samym miejscu wzdłuż belki to jeden pręt wyciągnięty z podaną liczbą sztuk. */
const taSamaOs = (a: UlozonyPret, b: UlozonyPret): boolean =>
  a.indeksGrupy === b.indeksGrupy && a.odX === b.odX && a.doX === b.doX;

const rozneMiejsca = (prety: readonly UlozonyPret[]): UlozonyPret[] =>
  prety.filter((p, i) => prety.findIndex((q) => q.nr === p.nr && taSamaOs(p, q)) === i);

function strzemionaWyciagniete(wykaz: Wykaz, odX: number, odY: number, m: Miara): { elementy: ElementRysunku[]; dol: number } {
  const elementy: ElementRysunku[] = [];
  let x = odX;
  let dol = odY;
  for (const p of wykaz.pozycje) {
    if (p.rodzaj === 'pret') continue;
    const os = punktyKsztaltu(p.ksztalt, p.rodzaj === 'pretPolki' && p.ksztalt.odcinki.length === 1 ? 0 : -90);
    const [xs, ys] = [os.map((q) => q.x), os.map((q) => q.y)];
    const [szer, wys] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
    const start = p.rodzaj === 'pretPolki' && p.ksztalt.odcinki.length === 1 ? 0 : -90;
    const ksztalt = ksztaltZWymiarami(p.ksztalt, [x, odY - wys], { pismo: m.pismo, warstwa: p.rodzaj === 'pretPolki' ? 'PRETY_POLEK' : 'STRZEMIONA', start });
    elementy.push(...ksztalt, podpis('OPISY', [x, odY + m.pismo], opisPozycji(p), m.pismo));
    dol = Math.min(dol, zasieg(ksztalt).min[1]);
    x += Math.max(szer, 14 * m.pismo) + m.odstep;
  }
  return { elementy, dol };
}

// --- Przekroje ---

interface Przekroj {
  nazwa: string;
  sekcja: Sekcja;
  /** Środek sekcji, m. */
  x: number;
}

/** Miejsca, w których zmienia się układ prętów albo rodzaj strzemion. Sam rozstaw strzemion nie zmienia przekroju. */
function roznePrzekroje({ sekcje }: Model): Przekroj[] {
  const klucz = (s: Sekcja) => [s.prety.map((p) => `${p.indeksGrupy}.${p.nr}`).join(), s.strzemiona?.srednica, s.strzemiona?.ramiona].join('/');
  return [...new Map(sekcje.map((s) => [klucz(s), s] as const).reverse()).values()].sort((a, b) => a.indeks - b.indeks)
    .map((sekcja, i) => ({ nazwa: String.fromCharCode(65 + i), sekcja, x: (sekcja.odX + sekcja.doX) / 2 }));
}

const szerokosc = ({ geometria: { szerokoscCalkowita: { od, do: dokad } } }: Model): number => dokad - od;

/**
 * Miejsce punktu na rysunku przekroju, mm od lewego brzegu. Dodatnie z jest po lewej, bo tak widać cięcie belki, gdy patrzy się na nie
 * od prawego końca, i tak samo rysuje je panel przekroju. Różnicę widać tylko w przekroju kątowym, a odbity poszedłby źle na budowę.
 */
export const odLewejNaPrzekroju = ({ szerokoscCalkowita }: Pick<Geometria, 'szerokoscCalkowita'>, z: number): number => szerokoscCalkowita.do - z;

function wymiaryPrzekroju({ obrys, h }: Geometria, naRysunek: (p: { y: number; z: number }) => Punkt2, { pismo }: Miara): ElementRysunku[] {
  const [wPoprzek, wPionie] = [poziomyKrawedzi(obrys.map((p) => naRysunek(p)[0])), poziomyKrawedzi(obrys.map((p) => p.y))];
  const [lewy, prawy] = [wPoprzek[0]!, wPoprzek.at(-1)!];

  return [
    ...lancuch(wPoprzek.map((x): Punkt2 => [x, 0]), { pismo, odsun: -2 * pismo }), ...(wPoprzek.length > 2 ? wymiar([lewy, 0], [prawy, 0], { pismo, odsun: -4.5 * pismo }) : []),
    ...lancuch(wPionie.map((y): Punkt2 => [lewy, y]), { pismo, odsun: 1.5 * pismo }), ...(wPionie.length > 2 ? wymiar([lewy, 0], [lewy, h], { pismo, odsun: 4 * pismo }) : []),
  ];
}

function przekroj(model: Model, wykaz: Wykaz, { nazwa, sekcja, x }: Przekroj, wX: number, m: Miara): ElementRysunku[] {
  const { geometria, projekt: { zbrojenie } } = model;
  const { h, obrys, otwor } = geometria;
  const naRysunek = ({ y, z }: { y: number; z: number }): Punkt2 => [wX + odLewejNaPrzekroju(geometria, z), y];
  const strefa = sekcja.strzemiona?.indeksStrefy;
  const opisy = zbrojenie.prety.flatMap((g, i) => {
    const wSekcji = sekcja.prety.filter((p) => p.indeksGrupy === i);
    const nr = [...new Set(wykaz.prety.filter((p) => p.indeksGrupy === i && p.odX <= x && x <= p.doX).map((p) => p.nr))];
    return wSekcji.length > 0 ? [`${nr.join(', ')}: ${wSekcji.length}ø${pl(g.srednica)} ${{ dol: 'dołem', gora: 'górą', bok: 'po bokach' }[g.polozenie]}`] : [];
  });
  const strzemiona = wykaz.strzemiona.filter((s) => s.indeksStrefy === null || s.indeksStrefy === strefa);
  return [
    lamana('BETON', obrys.map(naRysunek), true),
    ...(otwor ? [lamana('BETON', otwor.map(naRysunek), true)] : []),
    ...strzemiona.map((s) => lamana(s.indeksStrefy === null ? 'PRETY_POLEK' : 'STRZEMIONA', s.naroza.map(naRysunek), s.naroza.length > 2)),
    ...sekcja.prety.map((p): ElementRysunku => ({
      typ: 'okrag', warstwa: WARSTWA_PRETOW[zbrojenie.prety[p.indeksGrupy]!.polozenie], srodek: naRysunek(p), r: p.srednica / 2,
    })),
    podpis('OPISY', [wX, h + 0.35 * m.odstep], `${nazwa}-${nazwa}`, m.tytul),
    ...wymiaryPrzekroju(geometria, naRysunek, m),
    ...opisy.map((o, i) => podpis('OPISY', [wX, -m.odstep - 1.5 * m.pismo * i], o, m.pismo)),
  ];
}
