import { nowyProjekt, RODZAJE_PRZEGUBOW, type IdRodzajuPrzegubu, type Podpora, type Projekt } from '../src/index.ts';

import { liniowe, podpora, sila } from './pomoc.ts';

export const przegub = (x: number, rodzaj: IdRodzajuPrzegubu = 'przegub') => ({ id: `${rodzaj}-${x}`, x, zwalnia: { ...RODZAJE_PRZEGUBOW[rodzaj].zwalnia } });

export function belkaZPolaczeniami(L: number, podpory: Podpora[], przeguby: ReturnType<typeof przegub>[], zmien: (p: Projekt) => void = () => {}): Projekt {
  const p = nowyProjekt();
  p.belka = { dlugosc: L, podpory, ...(przeguby.length > 0 && { przeguby }) };
  p.zbrojenie.prety = (['dol', 'gora'] as const).map((polozenie) => ({ id: polozenie, polozenie, warstwa: 1, liczba: 4, srednica: 16, odX: 0, doX: L }));
  p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: L, srednica: 8, ramiona: 2, rozstaw: 150 }];
  p.obciazenia = [liniowe('g', 'G', 10, 0, L), liniowe('q', 'A', 12, 0, L)];
  zmien(p);

  return p;
}

export const nieprzesuwna = (x: number, z?: Partial<Podpora>) => podpora('A', x, 'przegubowaNieprzesuwna', z);

export const przesuwna = (id: string, x: number, z?: Partial<Podpora>) => podpora(id, x, 'przegubowaPrzesuwna', z);

const gerbera = (rodzaj: IdRodzajuPrzegubu = 'przegub', zmien?: (p: Projekt) => void) =>
  belkaZPolaczeniami(18, [nieprzesuwna(0), przesuwna('B', 6), przesuwna('C', 12), przesuwna('D', 18)], [przegub(7.2, rodzaj), przegub(10.8)], zmien);

export const BELKI_Z_POLACZENIAMI = {
  'Gerbera, pęka skrajne przęsło': () => gerbera(),
  'Gerbera, pęka część zawieszona na przegubach': () => gerbera('przegub', (p) => { p.obciazenia = [sila('P', 'G', 9, 100)]; }),
  'Gerbera z przegubem przesuwnym': () => gerbera('przegubPrzesuwny', (p) => { p.obciazenia = [sila('P', 'G', 9, 100)]; }),
  'Gerbera, ścina się przy przegubie': () => gerbera('przegub', (p) => { p.zbrojenie.strzemiona = []; p.obciazenia = [sila('P', 'G', 7.9, 100)]; p.zbrojenie.prety.forEach((g) => { g.srednica = 25; }); }),
  'wspornik z doczepioną belką': () => belkaZPolaczeniami(7, [podpora('A', 0, 'utwierdzenie', { zakotwienie: 800 }), przesuwna('B', 7)], [przegub(2)]),
  'przegub nad podporą': () => belkaZPolaczeniami(10, [nieprzesuwna(0), przesuwna('B', 5), przesuwna('C', 10)], [przegub(5)]),
  'łyżwa na końcu, połowa belki': () => belkaZPolaczeniami(3, [przesuwna('A', 0), podpora('B', 3, 'utwierdzeniePrzesuwneWPoprzek')], []),
  'łyżwa w belce': () => belkaZPolaczeniami(8, [podpora('A', 0, 'utwierdzenie', { zakotwienie: 800 }), podpora('B', 8, 'utwierdzeniePrzesuwneWzdluz', { zakotwienie: 800 })], [przegub(3, 'lyzwa')]),
  'teleskop w belce': () => belkaZPolaczeniami(6, [nieprzesuwna(0), przesuwna('B', 6)], [przegub(2, 'teleskop')]),
  'sprężyna pod jednym końcem': () => belkaZPolaczeniami(6, [nieprzesuwna(0), podpora('B', 6, 'sprezysta')], []),
  'belka na trzech sprężynach': () => belkaZPolaczeniami(10, [nieprzesuwna(0, podpora('A', 0, 'sprezysta')), podpora('B', 5, 'sprezysta'), podpora('C', 10, 'sprezysta')], []),
} satisfies Record<string, () => Projekt>;
