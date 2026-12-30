/**
 * Którędy idzie siła. Dwa rodzaje linii, które odpowiadają na dwa różne pytania:
 *
 * - **trajektorie**: w którą stronę beton jest w danym miejscu najmocniej ściskany i rozciągany. Pręt ma sens wzdłuż rozciągania.
 * - **nitki**: którędy obciążenie schodzi do podpory. Między sąsiednimi nitkami płynie zawsze ta sama siła, więc tam, gdzie się zbiegają,
 *   jest ciasno, a przy podporze da się je policzyć i dostać reakcję.
 */
import { glowne, poleNaprezen, type PoleNaprezen } from './pole.ts';
import { odPunktuDoOdcinka, podwojnePole, type Punkt } from './schemat.ts';
import { naKrawedzi, zakresNaKrawedzi, type Siatka } from './siatka/index.ts';
import { kierunek, type PoliczonaTarcza, type StanTarczy } from './tarcza.ts';

export interface Trajektoria {
  /** x, y na przemian, m. */
  punkty: Float32Array;
  /** Naprężenie wzdłuż linii w każdym punkcie, MPa. Dodatnie = rozciąganie. */
  sigma: Float32Array;
}

export interface Trajektorie {
  /** Wzdłuż większego naprężenia głównego, zwykle rozciąganie. */
  rozciaganie: Trajektoria[];
  /** Wzdłuż mniejszego, zwykle ściskanie. Przecina poprzednie pod kątem prostym. */
  sciskanie: Trajektoria[];
}

/** Ile linii mieści się obok siebie na boku kwadratu o polu ściany. */
const GESTOSC_LINII = 15;
const NAJWIECEJ_KROKOW = 900;

export function trajektorie(w: PoliczonaTarcza, stan: StanTarczy): Trajektorie {
  const pole = poleNaprezen(w, stan);
  return { rozciaganie: rodzina(w.siatka, stan, pole, 1), sciskanie: rodzina(w.siatka, stan, pole, 2) };
}

/** Linie jednej rodziny w równych odstępach (B. Jobard i W. Lefer, 1997): nowa zaczyna się obok gotowej i kończy, gdy za bardzo zbliży się do innej. */
function rodzina(siatka: Siatka, { naprezenia: s }: StanTarczy, pole: PoleNaprezen, ktora: 1 | 2): Trajektoria[] {
  const { x, y, wierzcholki, trojkaty } = siatka;
  let [x0, y0, x1, y1, A] = [Infinity, Infinity, -Infinity, -Infinity, 0];
  for (let i = 0; i < wierzcholki; i++) { x0 = Math.min(x0, x[i]!); x1 = Math.max(x1, x[i]!); y0 = Math.min(y0, y[i]!); y1 = Math.max(y1, y[i]!); }
  for (let t = 0; t < trojkaty.length; t += 3) {
    const [a, b, c] = [trojkaty[t]!, trojkaty[t + 1]!, trojkaty[t + 2]!];
    A += ((x[b]! - x[a]!) * (y[c]! - y[a]!) - (x[c]! - x[a]!) * (y[b]! - y[a]!)) / 2;
  }
  const odstep = Math.sqrt(A) / GESTOSC_LINII;
  const krok = odstep / 4;
  const nx = Math.ceil((x1 - x0) / odstep) + 1;
  const kratki: number[][] = Array.from({ length: nx * (Math.ceil((y1 - y0) / odstep) + 1) }, () => []);
  const kratka = (px: number, py: number) => Math.floor((py - y0) / odstep) * nx + Math.floor((px - x0) / odstep);
  const zaBlisko = (px: number, py: number, d: number): boolean => {
    const [i, j] = [Math.floor((px - x0) / odstep), Math.floor((py - y0) / odstep)];
    for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
      if (a < 0 || a >= nx) continue;
      const k = kratki[b * nx + a];
      if (k) for (let q = 0; q < k.length; q += 2) if ((k[q]! - px) ** 2 + (k[q + 1]! - py) ** 2 < d * d) return true;
    }
    return false;
  };
  let najwieksze = 0;
  for (let i = 0; i < 3 * wierzcholki; i++) najwieksze = Math.max(najwieksze, Math.abs(s[i]!));
  /** Kierunek i naprężenie linii albo null, gdy tu żaden kierunek nie jest główny. */
  const wPunkcie = (px: number, py: number): readonly [number, number, number] | null => {
    const v = pole(px, py);
    if (!v) return null;
    const g = glowne(...v);
    if (g.s1 - g.s2 < 1e-4 * najwieksze) return null;
    const kat = ktora === 1 ? g.kat : g.kat + Math.PI / 2;
    return [Math.cos(kat), Math.sin(kat), ktora === 1 ? g.s1 : g.s2];
  };
  const wStrone = (px: number, py: number, znak: number): number[] => {
    const wynik: number[] = [];
    const start = wPunkcie(px, py)!;
    let [dx, dy] = [znak * start[0], znak * start[1]];
    let [qx, qy] = [px, py];
    for (let i = 0; i < NAJWIECEJ_KROKOW; i++) {
      const pol = wPunkcie(qx + (dx * krok) / 2, qy + (dy * krok) / 2);
      if (!pol) break;
      const z = Math.sign(pol[0] * dx + pol[1] * dy) || 1;
      [dx, dy] = [z * pol[0], z * pol[1]];
      const [kx, ky] = [qx + dx * krok, qy + dy * krok];
      const v = wPunkcie(kx, ky);
      if (!v || zaBlisko(kx, ky, 0.5 * odstep)) break;
      // Linia zamknięta wróciła do początku.
      if (i > 8 && (kx - px) ** 2 + (ky - py) ** 2 < krok * krok) break;
      [qx, qy] = [kx, ky];
      wynik.push(qx, qy, v[2]);
    }
    return wynik;
  };
  const linie: Trajektoria[] = [];
  const poczatki: [number, number][] = [];
  const dodaj = (px: number, py: number): void => {
    const v = wPunkcie(px, py);
    if (!v || zaBlisko(px, py, 0.95 * odstep)) return;
    const [wstecz, naprzod] = [wStrone(px, py, -1), wStrone(px, py, 1)];
    const ile = (wstecz.length + naprzod.length) / 3 + 1;
    if (ile < 6) return;
    const [punkty, sigma] = [new Float32Array(2 * ile), new Float32Array(ile)];
    const wpisz = (i: number, a: number, b: number, c: number) => { punkty[2 * i] = a; punkty[2 * i + 1] = b; sigma[i] = c / 1000; };
    const przed = wstecz.length / 3;
    for (let i = 0; i < przed; i++) wpisz(przed - 1 - i, wstecz[3 * i]!, wstecz[3 * i + 1]!, wstecz[3 * i + 2]!);
    wpisz(przed, px, py, v[2]);
    for (let i = 0; i < naprzod.length / 3; i++) wpisz(przed + 1 + i, naprzod[3 * i]!, naprzod[3 * i + 1]!, naprzod[3 * i + 2]!);
    linie.push({ punkty, sigma });
    for (let i = 0; i < ile; i++) {
      const [a, b] = [punkty[2 * i]!, punkty[2 * i + 1]!];
      kratki[kratka(a, b)]?.push(a, b);
      if (i % 3 !== 0 || i + 1 >= ile) continue;
      const [ex, ey] = [punkty[2 * i + 2]! - a, punkty[2 * i + 3]! - b];
      const l = Math.hypot(ex, ey);
      poczatki.push([a - (ey / l) * odstep, b + (ex / l) * odstep], [a + (ey / l) * odstep, b - (ex / l) * odstep]);
    }
  };
  // Zaczynamy tam, gdzie beton jest najbardziej wytężony, potem obok gotowych linii, a na końcu w miejscach, których nic nie dosięgło.
  let naj = 0;
  let gdzie = 0;
  for (let i = 0; i < wierzcholki; i++) { const g = glowne(s[3 * i]!, s[3 * i + 1]!, s[3 * i + 2]!); const v = ktora === 1 ? g.s1 : -g.s2; if (v > naj) { naj = v; gdzie = i; } }
  dodaj(x[gdzie]!, y[gdzie]!);
  for (let i = 0; i < poczatki.length; i++) dodaj(...poczatki[i]!);
  for (let py = y0 + odstep / 2; py < y1; py += odstep) for (let px = x0 + odstep / 2; px < x1; px += odstep) {
    const ile = poczatki.length;
    dodaj(px, py);
    for (let i = ile; i < poczatki.length; i++) dodaj(...poczatki[i]!);
  }
  return linie;
}

export interface Nitka {
  punkty: Float32Array;
  /** Siła, którą niesie, kN. */
  sila: number;
  /** Obciążenie, od którego się zaczyna. */
  idObciazenia: string;
  /** Podpora, w której się kończy. `null` = zgubiła się po drodze. */
  idPodpory: string | null;
}

/**
 * Nitki od obciążeń na krawędziach do podpór. Płynie po nich składowa pionowa, a przy obciążeniu bardziej poziomym niż pionowym pozioma.
 * Ciężar własny zbiera się po drodze w całej ścianie i nie ma od czego zacząć, więc nitek nie dostaje.
 * @param ile ile nitek na całe obciążenie, @param mnozniki te same co w `stanTarczy`
 */
export function nitki(w: PoliczonaTarcza, stan: StanTarczy, mnozniki: readonly number[], ile = 16): Nitka[] {
  const { dokument: p, siatka } = w;
  const pole = poleNaprezen(w, stan);
  const krawedz = new Map(siatka.krawedzie.map((k) => [k.id, k]));
  const mnoznik = new Map(p.przypadki.map((v, i) => [v.id, mnozniki[i]!]));
  const zrodla = p.obciazenia.flatMap((o) => {
    const k = krawedz.get(o.krawedz)!;
    const [od, dokad] = zakresNaKrawedzi(o, k.dlugosc);
    const [kx, ky] = kierunek(o.pochylenie);
    const poziomo = Math.abs(kx) > Math.abs(ky);
    const m = mnoznik.get(o.przypadek)! * (poziomo ? kx : ky);
    const [q1, q2] = o.rodzaj === 'sila' ? [o.P / (dokad - od), o.P / (dokad - od)] : [o.q, o.q2 ?? o.q];
    return m === 0 ? [] : [{ o, k, od, dokad, poziomo, q1: q1 * m, q2: q2 * m }];
  });
  const calosc = zrodla.reduce((s, z) => s + (Math.abs(z.q1 + z.q2) / 2) * (z.dokad - z.od), 0);
  if (calosc === 0) return [];
  const naNitke = calosc / ile;
  const krok = Math.sqrt(Math.abs(podwojnePole(p.obrys)) / 2) / 65;
  return zrodla.flatMap(({ o, k, od, dokad, poziomo, q1, q2 }): Nitka[] => {
    const sila = ((q1 + q2) / 2) * (dokad - od);
    const n = Math.max(1, Math.round(Math.abs(sila) / naNitke));
    return Array.from({ length: n }, (_, i) => {
      // Miejsce, przed którym leży (i + ½)/n całej siły: q1·t + (q2 − q1)·t²/2.
      const c = (((i + 0.5) / n) * (q1 + q2)) / 2;
      const t = Math.abs(q2 - q1) < 1e-9 * Math.abs(q1 + q2) ? c / q1 : (-q1 + Math.sign(q1 + q2) * Math.sqrt(q1 * q1 + 2 * (q2 - q1) * c)) / (q2 - q1);
      return prowadz(w, pole, naKrawedzi(k, od + t * (dokad - od)), poziomo, sila / n, krok, o.id);
    });
  });
}

/** Kolejne próby skrętu, od najmniejszego, radiany. */
const SKRETY = Array.from({ length: 15 }, (_, i) => ((i + 1) * Math.PI) / 18).flatMap((k) => [k, -k]);

function prowadz({ siatka: { krawedzie }, dokument: { podpory } }: PoliczonaTarcza, pole: PoleNaprezen, start: Punkt, poziomo: boolean, sila: number, krok: number, idObciazenia: string): Nitka {
  const punkty = [start.x, start.y];
  const znak = -Math.sign(sila);
  const predkosc = (x: number, y: number): readonly [number, number] | null => {
    const v = pole(x, y);
    if (!v) return null;
    // Strumień siły to wiersz tensora naprężeń. Ze znakiem przeciwnym do siły wchodzi do ściany na obciążonej krawędzi, a wychodzi w podporze.
    const [a, b] = poziomo ? [v[0], v[2]] : [v[2], v[1]];
    const l = Math.hypot(a, b);
    return l > 0 ? [(znak * a) / l, (znak * b) / l] : null;
  };
  const najblizsza = (q: Punkt) => krawedzie.reduce((naj, k) => {
    const d = k.kolo ? Math.abs(Math.hypot(q.x - k.kolo.x, q.y - k.kolo.y) - k.kolo.r) : odPunktuDoOdcinka(q, k.a, k.b);
    return d < naj.d ? { k, d } : naj;
  }, { k: krawedzie[0]!, d: Infinity }).k;
  const wPodporze = (q: Punkt): string | null => podpory.find((v) => {
    if ((poziomo ? v.x : v.y) === 'wolny') return false;
    const k = krawedzie.find((e) => e.id === v.krawedz)!;
    const [od, dokad] = zakresNaKrawedzi(v, k.dlugosc);
    return odPunktuDoOdcinka(q, naKrawedzi(k, od), naKrawedzi(k, dokad)) < 0.6 * krok;
  })?.id ?? null;
  // Pierwszy krok w głąb ściany, bo na samej krawędzi punkt może wypaść na zewnątrz.
  const k0 = najblizsza(start);
  const [tx, ty] = [(k0.b.x - k0.a.x) / k0.dlugosc, (k0.b.y - k0.a.y) / k0.dlugosc];
  let q = [[-ty, tx], [ty, -tx]].map(([a, b]) => ({ x: start.x + (a! * krok) / 3, y: start.y + (b! * krok) / 3 })).find((v) => pole(v.x, v.y)) ?? start;
  let idPodpory: string | null = null;
  let [skret, odKrawedzi] = [0, 0];
  for (let i = 0; i < 1500; i++) {
    const v = predkosc(q.x, q.y);
    if (!v) break;
    const w = predkosc(q.x + (v[0] * krok) / 2, q.y + (v[1] * krok) / 2) ?? v;
    let nowy = { x: q.x + w[0] * krok, y: q.y + w[1] * krok };
    if (!pole(nowy.x, nowy.y)) {
      idPodpory = wPodporze(nowy) ?? wPodporze(q);
      if (idPodpory) { punkty.push(nowy.x, nowy.y); break; }
      // Przez wolną krawędź siła nie wychodzi. To niedokładność pola, więc nitka skręca o tyle, ile trzeba, żeby zostać w betonie: wzdłuż krawędzi i za naroże.
      const wBok = SKRETY.map((kat) => ({ x: q.x + krok * (w[0] * Math.cos(kat) - w[1] * Math.sin(kat)), y: q.y + krok * (w[0] * Math.sin(kat) + w[1] * Math.cos(kat)), kat }))
        // Przy narożu skręca dalej w tę samą stronę, zamiast wracać.
        .filter((v) => (skret === 0 || Math.sign(v.kat) === skret) && pole(v.x, v.y))[0];
      if (!wBok) break;
      skret = Math.sign(wBok.kat);
      odKrawedzi = 0;
      nowy = wBok;
    } else if (++odKrawedzi > 4) skret = 0;
    punkty.push(nowy.x, nowy.y);
    q = nowy;
  }
  return { punkty: Float32Array.from(punkty), sila: Math.abs(sila), idObciazenia, idPodpory };
}
