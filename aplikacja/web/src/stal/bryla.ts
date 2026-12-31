import { BufferGeometry, DoubleSide, LineBasicMaterial, LineSegments, Mesh, MeshLambertMaterial } from 'three';
import type { Punkt } from '@strzemie/edycja/uklad';
import { barwa, mieszanka, nowyBufor, trojkat, utworzScene, wstaw, wstawLinie, wypelnij, type Bufor, type Scena3d, type Trojka } from '../uklad/bryla.ts';
import { przekrojW, wierzchPasa, wPrzekroju, type KsztaltBelki, type PrzekrojBelki } from './ksztalt.ts';
import { PODPORA, STROP_BEZ_WARSTW, type ObrazBelki } from './obraz.ts';

export interface BrylaBelki extends Pick<Scena3d, 'rysuj' | 'rozmiar' | 'zwolnij'> {
  zbuduj(o: ObrazBelki): void;
}

interface Siatki {
  belka: Required<Bufor>;
  pelne: Bufor;
  strop: Bufor;
  krawedzie: Bufor;
}

const szary = (jasnosc: number): string => mieszanka('var(--tekst)', 'var(--tlo)', jasnosc);

const KOLOR = { stal: szary(0.84), sciskanie: 'var(--sciskanie)', rozciaganie: 'var(--rozciaganie)', cokol: szary(0.75), beton: szary(0.75), poprzeczna: szary(0.5), krawedz: szary(0.5), odcieta: szary(0.65) } as const;

const KRYCIE_STROPU = 0.4;

const BLACHA_M = 0.012;

const NAD_PASEM_M = 0.005;

const PROFIL_POPRZECZNEJ = 0.6;

const SWORZEN = { srednica: 0.019, wysokosc: 0.1, co: 0.3 } as const;

const CZESCI_SRODNIKA = 4;

type Obrys = readonly (readonly [wBok: number, wGore: number])[];

interface Gesty {
  obrys: Obrys;
  denko: readonly Trojka[];
}

const zageszczone = new WeakMap<Obrys, Gesty>();

function doRysowania(obrys: Obrys): Gesty {
  const jest = zageszczone.get(obrys);

  if (jest) return jest;
  const wysokosc = Math.max(...obrys.map(([, y]) => y));

  const gesty = obrys.flatMap(([z, y], i): [number, number][] => {
    const [z2, y2] = obrys[(i + 1) % obrys.length]!;
    const ile = Math.abs(y2 - y) > wysokosc ? CZESCI_SRODNIKA : 1;

    return Array.from({ length: ile }, (_, k) => [z + ((z2 - z) * k) / ile, y + ((y2 - y) * k) / ile]);
  });

  const nowy = { obrys: gesty, denko: wypelnij(gesty) };
  zageszczone.set(obrys, nowy);

  return nowy;
}

const w3 = ({ x, y, z }: Punkt): Trojka => [x, y, z];

const pomiedzy = (a: Trojka, b: Trojka, t: number): Trojka => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function kolorNaprezenia(doFy: number): Trojka {
  return pomiedzy(barwa(KOLOR.stal), barwa(doFy > 0 ? KOLOR.sciskanie : KOLOR.rozciaganie), Math.min(Math.abs(doFy), 1));
}

function dwuteownik(b: Required<Bufor>, { przekroje, h }: KsztaltBelki, profil: Obrys): void {
  const { obrys } = doRysowania(profil);

  const naZewnatrz = obrys.map(([z, y], j) => {
    const [z2, y2] = obrys[(j + 1) % obrys.length]!;
    const dlugosc = Math.hypot(z2 - z, y2 - y);

    return [(y - y2) / dlugosc, (z2 - z) / dlugosc] as const;
  });

  const pierscienie = przekroje.map((p) => ({ p, rogi: obrys.map(([z, y]) => ({ miejsce: w3(wPrzekroju(p, z, y)), kolor: kolorNaprezenia((p.naprezenieDoFy * y) / (h / 2)) })) }));

  for (let i = 1; i < pierscienie.length; i++) {
    const [r, q] = [pierscienie[i - 1]!, pierscienie[i]!];

    naZewnatrz.forEach(([wBok, wGore], j) => {
      const n = (j + 1) % obrys.length;
      const [nr, nq] = [r.p, q.p].map(({ obrot }): Trojka => [0, wGore * Math.cos(obrot) - wBok * Math.sin(obrot), wBok * Math.cos(obrot) + wGore * Math.sin(obrot)]) as [Trojka, Trojka];
      const [a, d, e, f] = [r.rogi[j]!, r.rogi[n]!, q.rogi[n]!, q.rogi[j]!];
      trojkat(b, a.miejsce, d.miejsce, e.miejsce, a.kolor, d.kolor, e.kolor);
      trojkat(b, a.miejsce, e.miejsce, f.miejsce, a.kolor, e.kolor, f.kolor);
      b.normalne.push(...nr, ...nr, ...nq, ...nr, ...nq, ...nq);
    });
  }
}

type Czworokat = readonly [Trojka, Trojka, Trojka, Trojka];

function sciany(b: Bufor, przod: Czworokat, tyl: Czworokat, opis: string): void {
  const kolor = barwa(opis);

  const plat = ([p, q, r, s]: Czworokat) => {
    trojkat(b, p, q, r, kolor, kolor, kolor);
    trojkat(b, p, r, s, kolor, kolor, kolor);
  };

  plat(przod);
  plat(tyl);

  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    plat([przod[i]!, przod[j]!, tyl[j]!, tyl[i]!]);
  }
}

interface Pudlo {
  x: readonly [number, number];
  y: readonly [number, number];
  z: readonly [number, number];
}

function pudlo(b: Bufor, { x: [x0, x1], y: [y0, y1], z: [z0, z1] }: Pudlo, kolor: string): void {
  sciany(b, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], kolor);
}

function podpory(b: Bufor, { L, h, b: szer }: KsztaltBelki): void {
  for (const x of [0, L]) {
    pudlo(b, { x: [x - PODPORA.dlugosc / 2, x + PODPORA.dlugosc / 2], y: [-h / 2 - PODPORA.wysokosc, -h / 2], z: [-szer, szer] }, KOLOR.cokol);
    pudlo(b, { x: [x - BLACHA_M / 2, x + BLACHA_M / 2], y: [-h / 2, h / 2], z: [-szer / 2, szer / 2] }, KOLOR.stal);
  }
}

function poprzeczna(b: Bufor, k: KsztaltBelki, profil: Obrys, xM: number, polowaRozstawu: number): void {
  const p = przekrojW(k, xM);
  const wierzch = wierzchPasa(k, p);
  const kolor = barwa(KOLOR.poprzeczna);
  const { obrys, denko } = doRysowania(profil);
  const os = wierzch - (PROFIL_POPRZECZNEJ * k.h) / 2;

  for (const strona of [-1, 1]) {
    const [od, dokad] = [0.01, polowaRozstawu].map((z) => obrys.map(([a, y]): Trojka => [xM + PROFIL_POPRZECZNEJ * a, os + PROFIL_POPRZECZNEJ * y, strona * z])) as [Trojka[], Trojka[]];

    obrys.forEach((_, i) => {
      const j = (i + 1) % obrys.length;
      trojkat(b, od[i]!, od[j]!, dokad[j]!, kolor, kolor, kolor);
      trojkat(b, od[i]!, dokad[j]!, dokad[i]!, kolor, kolor, kolor);
    });

    for (const [x, y, z] of denko) trojkat(b, dokad[x]!, dokad[y]!, dokad[z]!, kolor, kolor, kolor);
  }
}

function sworznie(b: Bufor, k: KsztaltBelki): void {
  const ile = Math.floor(k.L / SWORZEN.co);

  for (let i = 0; i < ile; i++) {
    const p = przekrojW(k, (k.L * (i + 0.5)) / ile);
    const [r, y] = [SWORZEN.srednica / 2, wierzchPasa(k, p)];
    pudlo(b, { x: [p.x - r, p.x + r], y: [y, y + SWORZEN.wysokosc], z: [k.b / 4 - r, k.b / 4 + r] }, KOLOR.poprzeczna);
  }
}

function odcinek({ miejsca, kolory }: Bufor, a: Trojka, z: Trojka, opis: string): void {
  const kolor = barwa(opis);
  miejsca.push(...a, ...z);
  kolory.push(...kolor, ...kolor);
}

const naObwodzie = (p: PrzekrojBelki, y: readonly [number, number], z: readonly [number, number]): Czworokat => [[p.x, y[0], z[0]], [p.x, y[0], z[1]], [p.x, y[1], z[1]], [p.x, y[1], z[0]]];

const SCIANY_OD_NAJDALSZEJ = [0, 3, 1, 2] as const;

function stropNadBelka({ strop, krawedzie }: Siatki, { ksztalt: k, polowaRozstawu, gruboscStropu }: ObrazBelki): void {
  if (polowaRozstawu === null) return;
  const grubosc = gruboscStropu ?? STROP_BEZ_WARSTW;
  const kolor = barwa(KOLOR.beton);

  const pierscienie = k.przekroje.map((p) => {
    const spod = wierzchPasa(k, p) + NAD_PASEM_M;

    return naObwodzie(p, [spod, spod + grubosc], [-polowaRozstawu, 0]);
  });

  const plat = (p: Trojka, q: Trojka, r: Trojka, s: Trojka) => {
    trojkat(strop, p, q, r, kolor, kolor, kolor);
    trojkat(strop, p, r, s, kolor, kolor, kolor);
  };

  for (const [p, q, r, s] of [pierscienie[0]!, pierscienie.at(-1)!]) {
    plat(p, q, r, s);

    for (const [a, z] of [[p, q], [q, r], [r, s], [s, p]] as const) odcinek(krawedzie, a, z, KOLOR.krawedz);
  }

  const odcinki = pierscienie.slice(1).map((z, i) => [pierscienie[i]!, z] as const);

  for (const j of SCIANY_OD_NAJDALSZEJ) for (const [a, z] of odcinki) plat(a[j], a[(j + 1) % 4]!, z[(j + 1) % 4]!, z[j]);

  for (const [a, z] of odcinki) {
    for (let j = 0; j < 4; j++) odcinek(krawedzie, a[j]!, z[j]!, KOLOR.krawedz);
    odcinek(krawedzie, [a[1][0], a[1][1], polowaRozstawu], [z[1][0], z[1][1], polowaRozstawu], KOLOR.odcieta);
  }

  for (const [, q] of [pierscienie[0]!, pierscienie.at(-1)!]) odcinek(krawedzie, q, [q[0], q[1], polowaRozstawu], KOLOR.odcieta);
}

export function siatkiBelki(o: ObrazBelki): Siatki {
  const s: Siatki = { belka: { ...nowyBufor(), normalne: [] }, pelne: nowyBufor(), strop: nowyBufor(), krawedzie: nowyBufor() };
  dwuteownik(s.belka, o.ksztalt, o.profil);
  podpory(s.pelne, o.ksztalt);

  if (o.stezenia === 'plyta') sworznie(s.pelne, o.ksztalt);
  else for (const x of o.stezenia) poprzeczna(s.pelne, o.ksztalt, o.profil, x, o.polowaRozstawu ?? o.ksztalt.h);
  stropNadBelka(s, o);

  return s;
}

export function utworzBryleBelki(plotno: HTMLCanvasElement): BrylaBelki | null {
  const rysunek = utworzScene(plotno);

  if (!rysunek) return null;

  const siatka = (krycie: number) => {
    const m = new Mesh(new BufferGeometry(), new MeshLambertMaterial({
      vertexColors: true, side: DoubleSide, transparent: krycie < 1, opacity: krycie, depthWrite: krycie === 1, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    }));

    m.frustumCulled = false;
    rysunek.scena.add(m);

    return m;
  };

  const [belka, pelne, strop] = [siatka(1), siatka(1), siatka(KRYCIE_STROPU)];
  const krawedzie = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ vertexColors: true }));
  krawedzie.frustumCulled = false;
  rysunek.scena.add(krawedzie);

  return {
    zbuduj(o) {
      const s = siatkiBelki(o);
      wstaw(belka, s.belka);
      wstaw(pelne, s.pelne);
      wstaw(strop, s.strop);
      wstawLinie(krawedzie, s.krawedzie);
    },
    rysuj: rysunek.rysuj,
    rozmiar: rysunek.rozmiar,
    zwolnij() {
      for (const m of [belka, pelne, strop, krawedzie]) {
        m.geometry.dispose();
        m.material.dispose();
      }

      rysunek.zwolnij();
    },
  };
}
