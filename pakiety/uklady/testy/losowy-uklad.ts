/** Losowe ramy i kratownice, płaskie i przestrzenne, ze wszystkim, co dokument potrafi zapisać. Część z nich nie stoi, i to też jest poprawny wynik. */
import { OGRANICZENIA, RUCHY_PRETA, zUklad, type KoniecPreta, type ObciazenieUkladu, type PodporaWezla, type Pret, type Uklad, type Wezel } from '../src/index.ts';
import type { Wiez } from '@strzemie/silnik';
import { losowe } from './pomoc.ts';

export interface Opcje {
  przestrzen: boolean;
  kratownica?: boolean;
  /** Bez temperatury i osiadań. */
  sameSily?: boolean;
}

export function losowyUklad(ziarno: number, { przestrzen, kratownica = false, sameSily = false }: Opcje): Uklad {
  const r = losowe(ziarno * 6151 + (przestrzen ? 7 : 0) + (kratownica ? 13 : 0));
  const szansa = (q: number) => r.los() < q;
  const cm = (v: number) => Math.round(v * 100) / 100;
  const [nx, ny, nz] = przestrzen ? [2, r.z([2, 2, 3]), r.z([1, 2])] : [r.z([2, 3, 4]), r.z([2, 3]), 1];
  const siatka = Array.from({ length: nx * ny * nz }, (_, i) => [i % nx, Math.floor(i / nx) % ny, Math.floor(i / (nx * ny))] as const);
  const odchylka = () => (szansa(0.6) ? r.miedzy(-0.8, 0.8) : 0);
  const sztywny = (): Wiez => (szansa(0.15) ? { sztywnosc: Math.round(10 ** r.miedzy(3, 5)) } : 'zablokowany');
  const podpora = (): PodporaWezla => {
    const obroty = kratownica ? 0.1 : r.z([0, 0.5, 1]);
    const obrot = (): Wiez => (szansa(obroty) ? sztywny() : 'wolny');
    return {
      wiezy: { x: szansa(0.85) ? sztywny() : 'wolny', y: sztywny(), z: szansa(0.85) ? sztywny() : 'wolny', wokolX: obrot(), wokolY: obrot(), wokolZ: obrot() },
      ...(szansa(0.25) && { obrot: przestrzen ? { x: r.z([0, 20, -35]), y: r.z([0, 40]), z: r.z([0, 15, 90]) } : { z: r.z([15, -30, 60]) } }),
    };
  };
  const wezly = siatka.map(([i, j, k], nr): Wezel => ({
    id: `w${nr}`, x: cm(4 * i + odchylka()), y: cm(3 * j + (j > 0 ? odchylka() : 0)), z: przestrzen ? cm(4 * k + odchylka()) : 0, ...(j === 0 && { podpora: podpora() }),
  }));
  const para = (a: number, b: number) => { const [p, q] = [siatka[a]!, siatka[b]!]; return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]); };
  const koniec = (): KoniecPreta | undefined => {
    if (kratownica || !szansa(0.25)) return undefined;
    if (szansa(0.3)) return { [r.z(['obrot', 'obrotWBok'] as const)]: { sztywnosc: Math.round(10 ** r.miedzy(3, 5)) } };
    return szansa(0.8) ? { obrot: 'wolny', ...(szansa(0.4) && { obrotWBok: 'wolny' }) } : { [r.z(RUCHY_PRETA)]: 'wolny' };
  };
  const prety: Pret[] = [];
  for (let a = 0; a < wezly.length; a++) {
    for (let b = a + 1; b < wezly.length; b++) {
      const d = para(a, b);
      if (siatka[a]![1] === 0 && siatka[b]![1] === 0 && !kratownica) continue;
      if (!(d === 1 || (d === 2 && szansa(kratownica ? 0.75 : 0.12)) || (d === 3 && kratownica && szansa(0.2)))) continue;
      const [od, dokad] = szansa(0.3) ? [b, a] : [a, b];
      const [k1, k2] = [koniec(), koniec()];
      prety.push({
        id: `p${prety.length}`, od: `w${od}`, do: `w${dokad}`, przekroj: r.z(['1', '2', '3']), material: 'm', ...(szansa(0.3) && { obrot: przestrzen ? r.z([90, 30, -45]) : 90 }),
        ...(kratownica && { praca: 'osiowa' }), ...(k1 && { koniecOd: k1 }), ...(k2 && { koniecDo: k2 }),
      });
    }
  }
  const dlugosc = (q: Pret) => { const [a, b] = [q.od, q.do].map((id) => wezly.find((v) => v.id === id)!); return Math.hypot(a!.x - b!.x, a!.y - b!.y, a!.z - b!.z); };
  const kierunek = () => (przestrzen ? { kat: r.miedzy(-180, 180), pochylenie: r.miedzy(-90, 90) } : { kat: r.z([0, 180]), pochylenie: r.miedzy(-90, 90) });
  const obciazenia: ObciazenieUkladu[] = [];
  for (let i = 0; i < 6; i++) {
    const wspolne = { id: `o${i}`, przypadek: i % 2 ? 'B' : 'A' };
    const q = r.z(prety);
    const L = dlugosc(q);
    const x = () => r.los() * L;
    const [a, b] = [x(), x()].sort((c, d) => c - d) as [number, number];
    const naPrecie = { ...wspolne, prety: [q.id] };
    const wzgledem = szansa(0.5) ? { wzgledem: 'preta' as const } : {};
    const mozliwe: (() => ObciazenieUkladu)[] = [
      () => ({ ...wspolne, rodzaj: 'silaWezla', wezel: r.z(wezly).id, P: r.miedzy(-50, 50), ...kierunek() }),
      ...(kratownica ? [] : [
        () => ({ ...wspolne, rodzaj: 'momentWezla' as const, wezel: r.z(wezly).id, M: r.miedzy(-20, 20), ...(przestrzen && kierunek()) }),
        () => ({ ...naPrecie, rodzaj: 'moment' as const, x: x(), M: r.miedzy(-20, 20), ...(przestrzen && { kat: r.miedzy(-180, 180) }), ...wzgledem }),
        ...(przestrzen ? [() => ({ ...naPrecie, rodzaj: 'skrecajacy' as const, x: x(), T: r.miedzy(-10, 10) }), () => ({ ...naPrecie, rodzaj: 'skrecajace_liniowe' as const, x1: a, x2: b, t1: r.miedzy(-5, 5), t2: r.miedzy(-5, 5) })] : []),
      ]),
      () => ({ ...naPrecie, rodzaj: 'sila', x: x(), P: r.miedzy(-50, 50), ...kierunek(), ...wzgledem }),
      () => ({ ...naPrecie, rodzaj: 'liniowe', x1: a, x2: b, q1: r.miedzy(-20, 20), q2: r.miedzy(-20, 20), ...kierunek(), ...wzgledem, ...(szansa(0.3) && { naRzut: true }) }),
      ...(sameSily ? [] : [
        () => ({ ...naPrecie, rodzaj: 'temperatura' as const, roznica: r.miedzy(-20, 20), roznicaBok: przestrzen ? r.miedzy(-20, 20) : 0, rownomierna: r.miedzy(-30, 30) }),
        () => {
          const v = r.z(wezly.filter((q2) => q2.podpora));
          return { ...wspolne, rodzaj: 'osiadanie' as const, wezel: v.id, ruch: { y: r.miedzy(-10, 10), ...(v.podpora!.wiezy.wokolZ !== 'wolny' && { wokolZ: r.miedzy(-3, 3) }) } };
        },
      ]),
    ];
    obciazenia.push(r.z(mozliwe)());
  }
  return zUklad.parse({
    rodzaj: 'uklad', wersja: 1, nazwa: `Losowy ${ziarno}`, ...(!przestrzen && { ruchy: [...OGRANICZENIA.plaski] }), scinanie: szansa(0.5),
    wezly, prety, materialy: [{ id: 'm', rodzaj: 'wlasny', E: 30_000, G: 12_000, alfaT: 1e-5, ciezar: 25 }],
    przekroje: [
      { id: '1', rodzaj: 'wlasny', A: 1500, I: 312_500, Ibok: 112_500, J: 280_000, Av: 1250, AvBok: 1250, h: 500, b: 300 },
      { id: '2', rodzaj: 'wlasny', A: 900, I: 67_500, Ibok: 67_500, J: 114_000, h: 300, b: 300 },
      { id: '3', rodzaj: 'wlasny', A: 53.8, I: 8360, Ibok: 604, J: 20.1, Av: 25, h: 300, b: 150 },
    ],
    przypadki: [{ id: 'A', nazwa: 'A', dzialanie: 'G', ciezarWlasny: szansa(0.5) }, { id: 'B', nazwa: 'B', dzialanie: 'A' }], obciazenia,
  } satisfies Uklad);
}
