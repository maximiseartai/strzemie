/** Bryła stopy: beton, słup, pod spodem nacisk gruntu, a w środku pręty i stożek, który słup by wyciął. Uchwyty i podpisy należą do nakładki. */
import { BufferGeometry, DoubleSide, LineBasicMaterial, LineSegments, Mesh, MeshLambertMaterial, ShapeUtils, Vector2 } from 'three';
import { przytnij, type PunktRzutu, type RozkladNacisku } from '@strzemie/silnik';
import { barwa, mieszanka, nowyBufor, trojkat, utworzScene, wstaw, wstawLinie, type Bufor, type Scena3d, type Trojka } from '../uklad/bryla.ts';
import type { Punkt } from '@strzemie/edycja/uklad';
import type { Pokaz } from './stan.ts';
import { glebokoscNacisku, naciskWPunkcie, nadStopa, odsuniety, type Obraz } from './przestrzen.ts';
import { paryWKolo, wymagane } from '@strzemie/silnik/krotki';

export interface BrylaStopy extends Pick<Scena3d, 'rysuj' | 'rozmiar' | 'zwolnij'> {
  zbuduj(o: Obraz, P: (p: Punkt) => Punkt, pokaz: Pokaz, skala: number, obwod: { a: number; zle: boolean } | null): void;
}

const BETON = mieszanka('var(--tekst)', 'var(--tlo)', 0.82);
const SLUP = mieszanka('var(--tekst)', 'var(--tlo)', 0.72);
const GRUNT = mieszanka('var(--tekst)', 'var(--tlo)', 0.95);
const PRET = mieszanka('var(--tekst)', 'var(--tlo)', 0.25);
const PRET_ZGINANY = 'var(--rozciaganie)';
const ZLE = 'var(--zle)';
const STOZEK = 'var(--dane-2)';
/** Oderwana część blednie, a gdy pokazujemy wnętrze, cały beton przepuszcza wzrok. */
const [BLADY, PRZEZROCZYSTY] = [0.3, 0.4];

const kolorNacisku = (u: number): string => (u < 0.5 ? mieszanka('var(--dane-1)', 'var(--dane-2)', 2 * Math.max(u, 0)) : mieszanka('var(--dane-2)', 'var(--dane-3)', Math.min(2 * u - 1, 1)));

export function utworzBryleStopy(plotno: HTMLCanvasElement): BrylaStopy | null {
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
  const [pelne, blade, grunt] = [siatka(1), siatka(BLADY), siatka(1)];
  // Grunt leży za wszystkim. Inaczej jego bliższy brzeg zasłaniałby wykres nacisku.
  grunt.renderOrder = -1;
  grunt.material.depthTest = false;
  grunt.material.depthWrite = false;
  const linie = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ vertexColors: true, transparent: true }));
  linie.frustumCulled = false;
  rysunek.scena.add(linie);

  return {
    zbuduj(o, P, pokaz, skala, obwod) {
      const [b, przezroczyste, ziemia]: [Bufor, Bufor, Bufor] = [nowyBufor(), nowyBufor(), nowyBufor()];
      const krawedzie: Bufor = { miejsca: [], kolory: [] };
      const wnetrze = pokaz !== 'nacisk';
      beton(o, P, wnetrze, b, przezroczyste, krawedzie);
      if (wnetrze) prety(o, P, pokaz, b);
      if (pokaz === 'przebicie' && obwod !== null) stozek(o, P, obwod, b);
      podloze(o, ziemia);
      nacisk(o, P, skala, b);
      blade.material.opacity = wnetrze ? PRZEZROCZYSTY : BLADY;
      wstaw(pelne, b);
      wstaw(blade, przezroczyste);
      wstaw(grunt, ziemia);
      wstawLinie(linie, krawedzie);
    },
    rysuj: rysunek.rysuj,
    rozmiar: rysunek.rozmiar,
    zwolnij() {
      for (const m of [pelne, blade, grunt, linie]) {
        m.geometry.dispose();
        m.material.dispose();
      }
      rysunek.zwolnij();
    },
  };
}

const w3 = ({ x, y, z }: Punkt): Trojka => [x, y, z];
const prostokat = (L: number, B: number, s: PunktRzutu = { L: 0, B: 0 }): PunktRzutu[] =>
  [{ L: s.L - L / 2, B: s.B - B / 2 }, { L: s.L + L / 2, B: s.B - B / 2 }, { L: s.L + L / 2, B: s.B + B / 2 }, { L: s.L - L / 2, B: s.B + B / 2 }];

/** Bryła o danym obrysie między dwiema wysokościami, które mogą zmieniać się od punktu do punktu. */
function graniastoslup(b: Bufor, obrys: readonly PunktRzutu[], dol: (p: PunktRzutu) => Punkt, gora: (p: PunktRzutu) => Punkt, kolorDolu: (p: PunktRzutu) => string, kolorGory = kolorDolu): void {
  if (obrys.length < 3) return;
  const pierscien = (f: (p: PunktRzutu) => Punkt, kolor: (p: PunktRzutu) => string) => obrys.map((p) => [w3(f(p)), barwa(kolor(p))] as const);
  const [d, g] = [pierscien(dol, kolorDolu), pierscien(gora, kolorGory)];
  for (let i = 0; i < obrys.length; i++) {
    const j = (i + 1) % obrys.length;
    trojkat(b, wymagane(d[i], 'wartość')[0], wymagane(d[j], 'wartość')[0], wymagane(g[j], 'grupa prętów')[0], wymagane(d[i], 'wartość')[1], wymagane(d[j], 'wartość')[1], wymagane(g[j], 'grupa prętów')[1]);
    trojkat(b, wymagane(d[i], 'wartość')[0], wymagane(g[j], 'grupa prętów')[0], wymagane(g[i], 'grupa prętów')[0], wymagane(d[i], 'wartość')[1], wymagane(g[j], 'grupa prętów')[1], wymagane(g[i], 'grupa prętów')[1]);
  }
  for (const [x, y, z] of ShapeUtils.triangulateShape(obrys.map((p) => new Vector2(p.L, p.B)), []) as Trojka[]) {
    for (const s of [d, g]) trojkat(b, wymagane(s[x], 'odcinek')[0], wymagane(s[y], 'odcinek')[0], wymagane(s[z], 'odcinek')[0], wymagane(s[x], 'odcinek')[1], wymagane(s[y], 'odcinek')[1], wymagane(s[z], 'odcinek')[1]);
  }
}
const staly = (kolor: string) => () => kolor;
const naWysokosci = (P: (p: Punkt) => Punkt, y: number) => (p: PunktRzutu): Punkt => P({ x: p.L, y, z: p.B });

const odwrotna = ({ p0, L, B }: RozkladNacisku): RozkladNacisku => ({ p0: -p0, L: -L, B: -B });

function beton({ stopa, slup, c, h, odpor, ...o }: Obraz, P: (p: Punkt) => Punkt, wnetrze: boolean, pelne: Bufor, blade: Bufor, krawedzie: Bufor): void {
  const s = stopa.przesuniecie;
  let y = 0;
  stopa.stopnie.forEach((q, i) => {
    const obrys = prostokat(q.L, q.B, i === 0 ? undefined : s);
    const [dol, gora] = [naWysokosci(P, y), naWysokosci(P, y + q.h)];
    const oderwana = odpor && odpor.udzial < 1 ? przytnij(obrys, odwrotna(odpor.plaszczyzna)) : [];
    const dociska = oderwana.length > 0 ? przytnij(obrys, odpor!.plaszczyzna) : obrys;
    graniastoslup(wnetrze ? blade : pelne, dociska, dol, gora, staly(BETON));
    graniastoslup(blade, oderwana, dol, gora, staly(BETON));
    krawedz(krawedzie, obrys, dol, gora);
    y += q.h;
  });
  const obrysSlupa = slup.ksztalt === 'kolo' ? odsuniety({ L: 0, B: 0 }, slup.srednica / 2000, s, 0, wymagane(stopa.stopnie[0], 'stopień swobody')) : prostokat(c.L, c.B, s);
  const [dol, gora] = [naWysokosci(P, h), naWysokosci(P, h + nadStopa({ stopa, slup, c, h, odpor, ...o }))];
  graniastoslup(pelne, obrysSlupa, dol, gora, staly(SLUP));
  if (slup.ksztalt === 'prostokat') krawedz(krawedzie, obrysSlupa, dol, gora);
}

function krawedz(b: Bufor, obrys: readonly PunktRzutu[], dol: (p: PunktRzutu) => Punkt, gora: (p: PunktRzutu) => Punkt): void {
  const kolor = barwa(mieszanka('var(--tekst)', 'var(--tlo)', 0.45));
  obrys.forEach((p, i) => {
    const q = wymagane(obrys[(i + 1) % obrys.length], 'naroże');
    for (const [a, z] of [[dol(p), dol(q)], [gora(p), gora(q)], [dol(p), gora(p)]] as const) {
      b.miejsca.push(...w3(a), ...w3(z));
      b.kolory.push(...kolor, ...kolor);
    }
  });
}

/** Powierzchnia gruntu na poziomie posadowienia, naokoło stopy. Wykres nacisku wisi pod nią, a oderwana część stopy nad nią. */
export const POBOCZE = 0.35;
function podloze({ stopa: { stopnie: [p] } }: Obraz, b: Bufor): void {
  const [a, w, m] = [p!.L / 2, p!.B / 2, POBOCZE * Math.max(p!.L, p!.B) * 0.6];
  const plat = (x0: number, x1: number, z0: number, z1: number) => {
    const [A, B, C, D]: Trojka[] = [[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]] as Trojka[];
    const k = barwa(GRUNT);
    trojkat(b, A!, B!, C!, k, k, k);
    trojkat(b, A!, C!, D!, k, k, k);
  };
  plat(-a - m, a + m, -w - m, -w);
  plat(-a - m, a + m, w, w + m);
  plat(-a - m, -a, -w, w);
  plat(a, a + m, -w, w);
}

/** Nacisk to głębokość pod podstawą i kolor. To, co wychodzi poza podany opór gruntu, jest czerwone. */
function nacisk(o: Obraz, P: (p: Punkt) => Punkt, skala: number, b: Bufor): void {
  const { odpor, granica } = o;
  if (!odpor) return;
  const glebokosc = glebokoscNacisku(o, skala);
  const pod = (sigma: (p: PunktRzutu) => number) => (p: PunktRzutu): Punkt => { const q = P({ x: p.L, y: 0, z: p.B }); return { ...q, y: q.y - glebokosc(sigma(p)) }; };
  const s = (p: PunktRzutu) => naciskWPunkcie(odpor, p);
  const kolor = (p: PunktRzutu) => kolorNacisku(s(p) / skala);
  const spod = pod(() => 0);
  const { plaszczyzna, docisk } = odpor;
  if (granica === null || odpor.max <= granica) {
    graniastoslup(b, docisk, pod(s), spod, kolor);
    return;
  }
  const nadmiar = { ...plaszczyzna, p0: plaszczyzna.p0 - granica };
  graniastoslup(b, przytnij(docisk, odwrotna(nadmiar)), pod(s), spod, kolor);
  const zaDuzy = przytnij(docisk, nadmiar);
  graniastoslup(b, zaDuzy, pod(() => granica), spod, staly(kolorNacisku(granica / skala)));
  graniastoslup(b, zaDuzy, pod(s), pod(() => granica), staly(ZLE));
}

const BOKI_PRETA = 6;
function prety({ stopa: { stopnie: [podstawa], zbrojenie: z } }: Obraz, P: (p: Punkt) => Punkt, pokaz: Pokaz, b: Bufor): void {
  const a = podstawa!;
  const kolor = barwa(pokaz === 'zginanie' ? PRET_ZGINANY : PRET);
  for (const k of ['L', 'B'] as const) {
    const w = k === 'L' ? 'B' : 'L';
    const { liczba, srednica } = z[k];
    const nizej = z.dolem === k ? 0 : z[w].srednica;
    const y = (z.otulina + nizej + srednica / 2) / 1000;
    const [r, dlugosc, szerokosc] = [srednica / 2000, a[k] / 2 - z.otulina / 1000, a[w] - (2 * z.otulina + srednica) / 1000];
    const zagiecie = z.zagiecie ? z.zagiecie / 1000 : 0;
    for (let i = 0; i < liczba; i++) {
      const v = -szerokosc / 2 + (szerokosc * i) / (liczba - 1);
      const punkt = (u: number, wys: number) => (k === 'L' ? { x: u, y: wys, z: v } : { x: v, y: wys, z: u });
      pret(b, P, punkt(-dlugosc, y), punkt(dlugosc, y), r, kolor);
      if (zagiecie) for (const s of [-1, 1]) pret(b, P, punkt(s * dlugosc, y), punkt(s * dlugosc, Math.min(y + zagiecie, a.h - z.otulina / 1000)), r, kolor);
    }
  }
}
function pret(b: Bufor, P: (p: Punkt) => Punkt, od: Punkt, dokad: Punkt, r: number, kolor: Trojka): void {
  const [dx, dy, dz] = [dokad.x - od.x, dokad.y - od.y, dokad.z - od.z];
  const poziomy = Math.abs(dy) < 1e-9;
  const obwod = Array.from({ length: BOKI_PRETA }, (_, i) => {
    const [s, c] = [Math.sin((2 * Math.PI * i) / BOKI_PRETA) * r, Math.cos((2 * Math.PI * i) / BOKI_PRETA) * r];
    return poziomy ? (Math.abs(dx) > Math.abs(dz) ? { x: 0, y: s, z: c } : { x: c, y: s, z: 0 }) : { x: c, y: 0, z: s };
  });
  const w = (p: Punkt, q: Punkt) => w3(P({ x: p.x + q.x, y: p.y + q.y, z: p.z + q.z }));

  for (const [p, q] of paryWKolo(obwod)) {
    trojkat(b, w(od, p), w(od, q), w(dokad, q), kolor, kolor, kolor);
    trojkat(b, w(od, p), w(dokad, q), w(dokad, p), kolor, kolor, kolor);
  }
}

/** Tak pękłby beton: od krawędzi słupa skośnie w dół do prętów, aż do wskazanego obwodu. */
function stozek({ stopa: { stopnie, przesuniecie }, policzone }: Obraz, P: (p: Punkt) => Punkt, { a, zle }: { a: number; zle: boolean }, b: Bufor): void {
  const przebicie = policzone?.wynik.przebicie;
  if (!przebicie) return;
  const { podparcie: { bok, promien, h }, d } = przebicie;
  const [gora, dol] = [odsuniety(bok, promien, przesuniecie, 0, wymagane(stopnie[0], 'stopień swobody')), odsuniety(bok, promien, przesuniecie, a, wymagane(stopnie[0], 'stopień swobody'))];
  const kolor = barwa(zle ? ZLE : STOZEK);
  const [yg, yd] = [h / 1000, (h - d) / 1000];
  const g = gora.map((p) => w3(P({ x: p.L, y: yg, z: p.B })));
  const s = dol.map((p) => w3(P({ x: p.L, y: yd, z: p.B })));
  g.forEach((_, i) => {
    const j = (i + 1) % g.length;
    trojkat(b, wymagane(g[i], 'grupa prętów'), wymagane(g[j], 'grupa prętów'), wymagane(s[j], 'odcinek'), kolor, kolor, kolor);
    trojkat(b, wymagane(g[i], 'grupa prętów'), wymagane(s[j], 'odcinek'), wymagane(s[i], 'odcinek'), kolor, kolor, kolor);
  });
}
