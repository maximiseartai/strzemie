import { nowaPlyta, nowyProjekt, RODZAJE_PODPOR, zbudujModel, type IdOddzialywania, type Obciazenie, type Plyta, type Podpora, type Projekt } from '@strzemie/silnik';
import { PODSTAWA, type Droga, type Element, type Polaczenie, type Teczka } from '@strzemie/strop';

type Zmienne = [IdOddzialywania, number][];
export type Styk = Record<string, number>;
type Zestaw = Record<'N' | 'Ndol' | 'M' | 'Mdol' | 'H', number>;
interface Wyniki {
  plyta: Styk[]; zebra: Styk[][]; droga: Record<string, number>; bilans: { stale: number; zmienne: number };
  slupy: { stale: number; staleM: number; skrajne: Record<string, [number, number]>; zestawyUklad: Record<string, Zestaw>; zestawyZajecia: Record<string, Zestaw> }[];
}
export interface Strop {
  id: string; zebra: number[]; podciagi: number[]; slupy: number[]; punkt: [number, number];
  plyta: { L: number; podpory: number[]; grubosc: number; g: number; zmienne: Zmienne };
  zebro: { L: number; podpory: number[]; bw: number; h: number; hf: number; bf: number; zmienne: Zmienne; sila: [number, number, IdOddzialywania] | null };
  podciag: { L: number; podpory: number[]; b: number; h: number; x_zeber: number[]; obrot: number[]; g: number };
  slup: { bok: number; H: number; podstawa: 'przegub' | 'utwierdzenie'; dach: [number, number] | null };
  stopa: { B: number; L: number; h: number; D: number; zasypka: number; posadzka: number };
  wyniki: Record<Droga, Wyniki>;
}
export const id = (i: number): string => String.fromCharCode(65 + i);
export const podpora = (x: number, i: number, obrot = 0): Podpora => ({
  id: id(i), x, szerokosc: 0, osiadanie: 0, blokujeSkrecanie: true,
  wiezy: { ...RODZAJE_PODPOR[i === 0 ? 'przegubowaNieprzesuwna' : 'przegubowaPrzesuwna'].wiezy, ...(obrot > 0 && { obrot: { sztywnosc: obrot } }) },
});
export const rowne = (nazwa: string, dzialanie: IdOddzialywania, q: number, L: number): Obciazenie & { rodzaj: 'liniowe' } => ({ id: nazwa, nazwa, dzialanie, rodzaj: 'liniowe', x1: 0, x2: L, q1: q, q2: q, mimosrod: 0 });

export function teczka(s: Strop, droga: Droga): Teczka {
  const { parametry } = nowyProjekt();
  const plyta: Plyta = { ...nowaPlyta(), grubosc: s.plyta.grubosc, belka: { dlugosc: s.plyta.L, podpory: s.plyta.podpory.map((x, i) => podpora(x, i)) }, obciazenia: [rowne('g', 'G', s.plyta.g, s.plyta.L), ...s.plyta.zmienne.map(([d, q]) => rowne(`q-${d}`, d, q, s.plyta.L))] };
  const zebro: Projekt = {
    ...nowyProjekt(), nazwa: 'Żebro', belka: { dlugosc: s.zebro.L, podpory: s.zebro.podpory.map((x, i) => podpora(x, i)) },
    przekroj: { ksztalt: 'teowy', bw: s.zebro.bw, h: s.zebro.h, bf: s.zebro.bf, hf: s.zebro.hf, polka: 'gora' },
    obciazenia: [...s.zebro.zmienne.map(([d, q]) => rowne(`q-${d}`, d, q, s.zebro.L)), ...(s.zebro.sila ? [{ id: 'P', nazwa: 'P', dzialanie: s.zebro.sila[2], rodzaj: 'sila', x: s.zebro.sila[0], P: s.zebro.sila[1], mimosrod: 0 } as const] : [])],
  };
  const podciag: Projekt = { ...nowyProjekt(), nazwa: 'Podciąg', przekroj: { ksztalt: 'prostokat', b: s.podciag.b, h: s.podciag.h }, obciazenia: [rowne('g', 'G', s.podciag.g, s.podciag.L)], belka: { dlugosc: s.podciag.L, podpory: s.podciag.podpory.map((x, i) => podpora(x, i)) } };
  // Podatność na obrót jest podana względem EI podciągu, a silnik chce kNm/rad.
  const m = zbudujModel(podciag);
  const EI = m.beton.Ecm * m.geometria.I * 1e-9;
  podciag.belka.podpory = s.podciag.podpory.map((x, i) => podpora(x, i, s.podciag.obrot[i]! * EI));
  const [nz, nb, ns] = [s.zebra.length, s.podciagi.length, s.slupy.length];
  const elementy: Element[] = [
    { id: 'plyta', rodzaj: 'plyta', plyta }, { id: 'zebro', rodzaj: 'belka', projekt: zebro, ile: nz }, { id: 'podciag', rodzaj: 'belka', projekt: podciag, ile: nb },
    { id: 'slup', rodzaj: 'slup', ile: nb * ns, slup: {
      nazwa: 'Słup', przekroj: { ksztalt: 'prostokat', b: s.slup.bok, h: s.slup.bok }, wysokosc: s.slup.H, ciezar: 25, podstawa: s.slup.podstawa, parametry,
      obciazenia: s.slup.dach ? [{ id: 'dach-g', nazwa: 'Dach', dzialanie: 'G', N: s.slup.dach[0], M: 0 }, { id: 'dach-s', nazwa: 'Śnieg', dzialanie: 'snieg', N: s.slup.dach[1], M: 0 }] : [],
    } },
    { id: 'stopa', rodzaj: 'stopa', ile: nb * ns, stopa: { nazwa: 'Stopa', B: s.stopa.B, L: s.stopa.L, wysokosc: s.stopa.h, ciezar: 25, parametry, ustawienia: { glebokosc: s.stopa.D, zasypka: s.stopa.zasypka, naziom: s.stopa.posadzka } } },
  ];
  const polaczenia: Polaczenie[] = [
    ...s.zebra.map((k, nr) => ({ id: `p${nr}`, z: { element: 'plyta', podpora: id(k) }, do: { element: 'zebro', nr } })),
    ...s.zebra.flatMap((_, nr) => s.podciagi.map((m2, b) => ({ id: `z${nr}-${b}`, z: { element: 'zebro', nr, podpora: id(m2) }, do: { element: 'podciag', nr: b, x: s.podciag.x_zeber[nr]! } }))),
    ...s.podciagi.flatMap((_, b) => s.slupy.map((c, i) => ({ id: `b${b}-${i}`, z: { element: 'podciag', nr: b, podpora: id(c) }, do: { element: 'slup', nr: b * ns + i } }))),
    ...Array.from({ length: nb * ns }, (_, nr) => ({ id: `s${nr}`, z: { element: 'slup', nr, podpora: PODSTAWA }, do: { element: 'stopa', nr } })),
  ];
  return { rodzaj: 'teczka', wersja: 1, nazwa: s.id, elementy, polaczenia, ustawienia: { droga, skladanie: 'uklad' } };
}
