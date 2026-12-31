import { otoczkaWypukla } from '../przekroj/rdzen.ts';
import { momentyPola, przytnij, wartosc, type MomentyPola, type PunktRzutu, type RozkladNacisku } from './pole.ts';

export type ObrysyPodstawy = readonly (readonly PunktRzutu[])[];

export interface Docisk {
  plaszczyzna: RozkladNacisku;
  dociskane: PunktRzutu[][];
  udzial: number;
}

const NAJBLIZEJ_KRAWEDZI = 1e-4;

const NAJWIECEJ_KROKOW = 100;

const momentyObrysow = (obrysy: ObrysyPodstawy): MomentyPola => obrysy.map(momentyPola).reduce((a, b) => ({ A: a.A + b.A, SL: a.SL + b.SL, SB: a.SB + b.SB, ILL: a.ILL + b.ILL, IBB: a.IBB + b.IBB, ILB: a.ILB + b.ILB }));

type Trojka = readonly [number, number, number];

function rozwiaz({ A, SL, SB, ILL, IBB, ILB }: MomentyPola, [a, b, c]: Trojka): Trojka {
  const [m00, m01, m02] = [ILL * IBB - ILB * ILB, SB * ILB - SL * IBB, SL * ILB - SB * ILL];
  const [m11, m12, m22] = [A * IBB - SB * SB, SL * SB - A * ILB, A * ILL - SL * SL];
  const w = A * m00 + SL * m01 + SB * m02;

  return [(m00 * a + m01 * b + m02 * c) / w, (m01 * a + m11 * b + m12 * c) / w, (m02 * a + m12 * b + m22 * c) / w];
}

const plaszczyzna = ([p0, L, B]: Trojka): RozkladNacisku => ({ p0, L, B });

const razy = (p: RozkladNacisku, t: number): RozkladNacisku => ({ p0: t * p.p0, L: t * p.L, B: t * p.B });

function wOtoczce(obrysy: ObrysyPodstawy, sila: PunktRzutu): boolean {
  const otoczka = otoczkaWypukla(obrysy.flat().map(({ L, B }) => ({ y: B, z: L })));

  const odBokow = otoczka.map((a, i) => {
    const b = otoczka[(i + 1) % otoczka.length]!;

    return ((b.z - a.z) * (sila.B - a.y) - (b.y - a.y) * (sila.L - a.z)) / Math.hypot(b.z - a.z, b.y - a.y);
  });

  return odBokow.every((d) => d > NAJBLIZEJ_KRAWEDZI) || odBokow.every((d) => d < -NAJBLIZEJ_KRAWEDZI);
}

interface Proba {
  p: RozkladNacisku;
  momenty: MomentyPola;
  energia: number;
  blad: Trojka;
}

function sprobuj(obrysy: ObrysyPodstawy, sila: PunktRzutu, p: RozkladNacisku): Proba {
  const momenty = momentyObrysow(obrysy.map((o) => przytnij(o, p)));
  const R = p.p0 * momenty.A + p.L * momenty.SL + p.B * momenty.SB;
  const ML = p.p0 * momenty.SL + p.L * momenty.ILL + p.B * momenty.ILB;
  const MB = p.p0 * momenty.SB + p.L * momenty.ILB + p.B * momenty.IBB;

  return { p, momenty, energia: (p.p0 * R + p.L * ML + p.B * MB) / 2 - wartosc(p, sila), blad: [R - 1, ML - sila.L, MB - sila.B] };
}

function plaszczyznaBezCiagniecia(obrysy: ObrysyPodstawy, sila: PunktRzutu, sprezysta: RozkladNacisku): RozkladNacisku {
  const naPoczatek = sprobuj(obrysy, sila, sprezysta);
  const podSila = wartosc(sprezysta, sila);
  let teraz = sprobuj(obrysy, sila, razy(sprezysta, podSila / (2 * (naPoczatek.energia + podSila))));

  for (let i = 0; i < NAJWIECEJ_KROKOW; i++) {
    const blad = Math.hypot(...teraz.blad);

    if (blad < 1e-14) break;

    const { p, energia } = teraz;
    const kierunek = plaszczyzna(rozwiaz(teraz.momenty, teraz.blad));
    const krok = (t: number): Proba => sprobuj(obrysy, sila, { p0: p.p0 - t * kierunek.p0, L: p.L - t * kierunek.L, B: p.B - t * kierunek.B });
    const wyzej = (q: Proba): boolean => q.energia > energia + 1e-12 * Math.abs(energia);
    let t = 1;
    let nowa = krok(t);

    while (wyzej(nowa) && t > 1e-6) nowa = krok((t /= 2));

    if (wyzej(nowa) || (blad < 1e-9 && Math.hypot(...nowa.blad) >= blad)) break;

    teraz = nowa;
  }

  return teraz.p;
}

function wymiar(obrysy: ObrysyPodstawy) {
  const [L, B] = [obrysy.flat().map((q) => q.L), obrysy.flat().map((q) => q.B)];
  const [l0, l1, b0, b1] = [Math.min(...L), Math.max(...L), Math.min(...B), Math.max(...B)];

  return { srodek: { L: (l0 + l1) / 2, B: (b0 + b1) / 2 }, bok: { L: l1 - l0, B: b1 - b0 } };
}

export function dociskPodstawy(obrysy: ObrysyPodstawy, V: number, sila: PunktRzutu): Docisk | null {
  if (!(V > 0)) return null;

  const { srodek, bok } = wymiar(obrysy);
  const naJednostke = (q: PunktRzutu): PunktRzutu => ({ L: (q.L - srodek.L) / bok.L, B: (q.B - srodek.B) / bok.B });
  const [jednostkowe, punkt] = [obrysy.map((o) => o.map(naJednostke)), naJednostke(sila)];

  if (!wOtoczce(jednostkowe, punkt)) return null;

  const calosc = momentyObrysow(jednostkowe);
  const sprezysta = plaszczyzna(rozwiaz(calosc, [1, punkt.L, punkt.B]));
  const cala = jednostkowe.flat().every((q) => wartosc(sprezysta, q) >= -1e-12);
  const p = cala ? sprezysta : plaszczyznaBezCiagniecia(jednostkowe, punkt, sprezysta);
  const naMetr = V / (bok.L * bok.B);
  const [pL, pB] = [(naMetr * p.L) / bok.L, (naMetr * p.B) / bok.B];
  const wynik = { p0: naMetr * p.p0 - pL * srodek.L - pB * srodek.B, L: pL, B: pB };

  return {
    plaszczyzna: wynik,
    dociskane: obrysy.map((o) => (cala ? [...o] : przytnij(o, wynik))).filter((o) => o.length > 2),
    udzial: cala ? 1 : momentyObrysow(jednostkowe.map((o) => przytnij(o, p))).A / calosc.A,
  };
}
