import { nowyProjekt, PRZYKLADY, type Projekt } from '../src/index.ts';

export function silaSkupiona(x: number, P: number) {
  return { id: `P${x}`, nazwa: 'P', dzialanie: 'A' as const, rodzaj: 'sila' as const, x, P, mimosrod: 0 };
}

export function belkaZmieniona(zmien: (p: Projekt) => void): Projekt {
  const p = nowyProjekt();
  zmien(p);

  return p;
}

export function strzemionaCo(srednica: number, rozstaw: number, doX = 6) {
  return [{ id: 's', odX: 0, doX, srednica, ramiona: 2, rozstaw }];
}

function przyklad(id: string): Projekt {
  return structuredClone(PRZYKLADY.find((p) => p.id === id)!.projekt);
}

export const BELKI_NA_KAZDE_ZNISZCZENIE = {
  'a. płynąca stal': () => belkaZmieniona((p) => { p.obciazenia = [silaSkupiona(3, 100)]; p.zbrojenie.strzemiona = strzemionaCo(10, 100); }),
  'b. za mało prętów': () => belkaZmieniona((p) => {
    p.zbrojenie.prety = [{ id: 'd', polozenie: 'dol', warstwa: 1, liczba: 2, srednica: 8, odX: 0, doX: 6 }];
    p.obciazenia = [silaSkupiona(2.7, 40)];
  }),
  'c. za dużo prętów': () => belkaZmieniona((p) => {
    p.przekroj = { ksztalt: 'prostokat', b: 350, h: 500 };
    p.materialy.beton = 'C20/25';
    p.zbrojenie.prety = [1, 2].map((warstwa) => ({ id: `d${warstwa}`, polozenie: 'dol', warstwa, liczba: 5, srednica: 28, odX: 0, doX: 6 }));
    p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 6, srednica: 12, ramiona: 4, rozstaw: 80 }];
    p.obciazenia = [silaSkupiona(2, 100), silaSkupiona(4, 100)];
  }),
  'd. ścinanie bez strzemion': () => belkaZmieniona((p) => {
    p.zbrojenie.strzemiona = [];
    p.zbrojenie.prety[0]!.srednica = 25;
    p.obciazenia = [silaSkupiona(1.6, 100)];
  }),
  'e. ścinanie ze strzemionami': () => belkaZmieniona((p) => {
    p.zbrojenie.prety[0]!.liczba = 5;
    p.zbrojenie.prety[0]!.srednica = 28;
    p.zbrojenie.strzemiona = strzemionaCo(6, 180);
    p.obciazenia = [silaSkupiona(1.7, 100)];
  }),
  'f. skręcanie': () => przyklad('B3'),
  'g. wspornik': () => przyklad('B4'),
  'h. belka ciągła': () => belkaZmieniona((p) => {
    p.belka.dlugosc = 10;
    p.belka.podpory = [0, 5, 10].map((x, i) => ({ ...p.belka.podpory[0]!, id: 'ABC'[i]!, x }));
    p.zbrojenie.prety = [
      { id: 'd', polozenie: 'dol', warstwa: 1, liczba: 3, srednica: 16, odX: 0, doX: 10 },
      { id: 'g', polozenie: 'gora', warstwa: 1, liczba: 2, srednica: 16, odX: 0, doX: 10 },
    ];
    p.zbrojenie.strzemiona = strzemionaCo(10, 100, 10);
    p.obciazenia = [silaSkupiona(2.2, 60)];
  }),
  'i. bez prętów': () => belkaZmieniona((p) => {
    p.belka.dlugosc = 4;
    p.belka.podpory[1]!.x = 4;
    p.zbrojenie.prety = [];
    p.zbrojenie.strzemiona = [];
    p.obciazenia = [silaSkupiona(1.8, 10)];
  }),
} satisfies Record<string, () => Projekt>;
