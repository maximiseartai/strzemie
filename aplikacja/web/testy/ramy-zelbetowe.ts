import { OGRANICZENIA, zUklad, type Uklad } from '@strzemie/uklady';

const NAWA_M = 6;

const KONDYGNACJA_M = 3.5;

const UTWIERDZENIE = { x: 'zablokowany', y: 'zablokowany', z: 'zablokowany', wokolX: 'zablokowany', wokolY: 'zablokowany', wokolZ: 'zablokowany' } as const;

const od0do = (ile: number): number[] => Array.from({ length: ile + 1 }, (_, k) => k);

export function ramaZelbetowa({ naw, kondygnacji, naRyglachKNm = 20 }: { readonly naw: number; readonly kondygnacji: number; readonly naRyglachKNm?: number }): Uklad {
  const pietra = od0do(kondygnacji).slice(1);
  const wezly = od0do(kondygnacji).flatMap((j) => od0do(naw).map((i) => ({ id: `${i}.${j}`, x: NAWA_M * i, y: KONDYGNACJA_M * j, z: 0, ...(j === 0 && { podpora: { wiezy: UTWIERDZENIE } }) })));
  const slupy = pietra.flatMap((j) => od0do(naw).map((i) => ({ id: `S${i}.${j}`, od: `${i}.${j - 1}`, do: `${i}.${j}`, przekroj: 'slup', material: 'beton' })));
  const rygle = pietra.flatMap((j) => od0do(naw).slice(1).map((i) => ({ id: `R${i}.${j}`, od: `${i - 1}.${j}`, do: `${i}.${j}`, przekroj: 'rygiel', material: 'beton' })));

  return zUklad.parse({
    rodzaj: 'uklad', wersja: 2, nazwa: 'Rama', ruchy: [...OGRANICZENIA.plaski], wezly, prety: [...slupy, ...rygle],
    materialy: [{ id: 'beton', rodzaj: 'beton', beton: 'C30/37', kruszywo: 16, ciezar: 25 }],
    przekroje: [{ id: 'slup', rodzaj: 'ksztalt', ksztalt: { ksztalt: 'prostokat', b: 400, h: 400 } }, { id: 'rygiel', rodzaj: 'ksztalt', ksztalt: { ksztalt: 'prostokat', b: 300, h: 550 } }],
    przypadki: [{ id: 'stale', nazwa: 'Stałe', dzialanie: 'G', ciezarWlasny: true }, { id: 'uzytkowe', nazwa: 'Użytkowe', dzialanie: 'B' }],
    obciazenia: rygle.flatMap(({ id }) => ['stale', 'uzytkowe'].map((przypadek) => ({ id: `${przypadek} ${id}`, przypadek, rodzaj: 'liniowe', prety: [id], x1: 0, x2: NAWA_M, q1: naRyglachKNm, q2: naRyglachKNm }))),
  });
}
