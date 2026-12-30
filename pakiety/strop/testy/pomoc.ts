/** Strop z Wrocławia, research/22c, 3.1 i zadania 3 do 6 z rozdziału 9: łańcuch złożony ręcznie, po jednym elemencie każdego rodzaju. */
import { nowaPlyta, nowyProjekt, RODZAJE_PODPOR, type Obciazenie, type Plyta, type Podpora, type Projekt } from '@strzemie/silnik';
import { PODSTAWA, przelicz, silySztuki, skrajneStyku, type Element, type Polaczenie, type Skladanie, type Teczka } from '../src/index.ts';

export const podpory = (osie: readonly number[], szerokosc = 250): Podpora[] => osie.map((x, i) => ({
  id: String.fromCharCode(65 + i), x, szerokosc, osiadanie: 0, blokujeSkrecanie: true, zespolona: true, wiezy: RODZAJE_PODPOR[i === 0 ? 'przegubowaNieprzesuwna' : 'przegubowaPrzesuwna'].wiezy,
}));
export const osie = (przesla: readonly number[]): number[] => przesla.reduce<number[]>((x, l) => [...x, x.at(-1)! + l], [0]);
export const rowne = (id: string, dzialanie: Obciazenie['dzialanie'], q: number, L: number): Obciazenie & { rodzaj: 'liniowe' } => ({ id, nazwa: id, dzialanie, rodzaj: 'liniowe', x1: 0, x2: L, q1: q, q2: q, mimosrod: 0 });

export function belka(nazwa: string, przesla: readonly number[], przekroj: Projekt['przekroj'], obciazenia: Obciazenie[] = []): Projekt {
  const p = nowyProjekt();
  const x = osie(przesla);
  const L = x.at(-1)!;
  return {
    ...p, nazwa, belka: { dlugosc: L, podpory: podpory(x), stezonaZBoku: true }, przekroj, materialy: { ...p.materialy, beton: 'C25/30' }, obciazenia,
    zbrojenie: {
      ...p.zbrojenie, prety: (['dol', 'gora'] as const).map((polozenie) => ({ id: polozenie, polozenie, warstwa: 1, liczba: 4, srednica: 20, odX: 0, doX: L })),
      strzemiona: [{ id: 's', odX: 0, doX: L, srednica: 8, ramiona: 2, rozstaw: 150 }], polki: { srednica: 8, rozstaw: 150, zamkniete: false },
    },
  };
}

const T = { ksztalt: 'teowy', bw: 250, h: 500, bf: 900, hf: 100, polka: 'gora' } as const;
export const zebroWroclaw = (obciazenia: Obciazenie[] = []): Projekt => belka('Żebro', [6.625, 7, 6.625], T, obciazenia);

export function plytaWroclaw(): Plyta {
  const x = osie([2.225, 2.1, 2.1, 2.1, 2.1, 1.955]);
  const L = x.at(-1)!;
  const n = nowaPlyta();
  return {
    ...n, grubosc: 100, belka: { dlugosc: L, podpory: podpory(x) }, materialy: { ...n.materialy, beton: 'C25/30' }, ciezarWlasny: false,
    zbrojenie: { ...n.zbrojenie, otulina: 24, prety: (['dol', 'gora'] as const).map((polozenie) => ({ id: polozenie, polozenie, srednica: 8, rozstaw: 190, odX: 0, doX: L })) },
    // 3,34 kN/m² to w źródle już razem z płytą.
    obciazenia: [rowne('g', 'G', 3.34, L), rowne('q', 'E', 6, L)] as Plyta['obciazenia'],
  };
}

const polacz = (id: string, z: Polaczenie['z'], d: Polaczenie['do']): Polaczenie => ({ id, z, do: d });

/** Jedno żebro, to nad podporą B płyty, obciąża podciąg w trzech miejscach. Tak liczy się na zajęciach. */
export function wroclaw(ustawienia: Partial<Teczka['ustawienia']> = {}): Teczka {
  const { parametry } = nowyProjekt();
  const elementy: Element[] = [
    { id: 'plyta', rodzaj: 'plyta', plyta: plytaWroclaw() },
    { id: 'zebro', rodzaj: 'belka', projekt: zebroWroclaw() },
    { id: 'podciag', rodzaj: 'belka', projekt: belka('Podciąg', [6.75, 6.75], { ksztalt: 'prostokat', b: 350, h: 650 }) },
    { id: 'slup', rodzaj: 'slup', slup: { nazwa: 'Słup', przekroj: { ksztalt: 'prostokat', b: 350, h: 350 }, wysokosc: 4, ciezar: 25, podstawa: 'utwierdzenie', obciazenia: [], parametry } },
    { id: 'stopa', rodzaj: 'stopa', stopa: { nazwa: 'Stopa', B: 2, L: 2, wysokosc: 0.5, ciezar: 25, parametry } },
  ];
  const polaczenia = [
    polacz('p-z', { element: 'plyta', podpora: 'B' }, { element: 'zebro' }),
    ...[2.25, 4.5, 6.75, 9, 11.25].map((x, i) => polacz(`z-b${i}`, { element: 'zebro', podpora: 'B' }, { element: 'podciag', x })),
    polacz('b-s', { element: 'podciag', podpora: 'B' }, { element: 'slup' }),
    polacz('s-f', { element: 'slup', podpora: PODSTAWA }, { element: 'stopa' }),
  ];
  return { rodzaj: 'teczka', wersja: 1, nazwa: 'Strop hali', elementy, polaczenia, ustawienia: { droga: 'reakcja', skladanie: 'zajecia', ...ustawienia } };
}

/** Teczka z jednym elementem zmienionym przez `zmien`. Pozostałe zostają tymi samymi obiektami. */
export const zmienElement = (t: Teczka, id: string, zmien: (e: Element) => Element): Teczka => ({ ...t, elementy: t.elementy.map((e) => (e.id === id ? zmien(e) : e)) });
export const zGruboscia = (t: Teczka, grubosc: number): Teczka => zmienElement(t, 'plyta', (e) => (e.rodzaj === 'plyta' ? { ...e, plyta: { ...e.plyta, grubosc, ciezarWlasny: true } } : e));

/** Siła, którą element oddaje w tej podporze. */
export function styk(t: Teczka, element: string, podpora: string, skladanie: Skladanie = 'zajecia', nr = 0) {
  const s = silySztuki(przelicz(t).sily, element, nr)!.oddaje.find((o) => o.podpora === podpora)!;
  return skrajneStyku(s.sila[skladanie]);
}
