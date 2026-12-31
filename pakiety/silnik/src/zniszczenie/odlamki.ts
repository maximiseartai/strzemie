/**
 * Kawałki betonu, które odpadają: pokruszona strefa ściskana, otulina oderwana przez pręty, naroże ukręconej belki i drobne okruchy.
 * Ich łączna objętość to dokładnie beton, którego brakuje w częściach. Lot jest balistyczny, więc każde położenie liczy się wprost z czasu.
 */
import type { Model } from '../model.ts';
import { oparcieWModelu } from '../oparcie.ts';
import { zamocowana } from '../podpory.ts';
import { srodekPekniecia } from './pekniecie.ts';
import type { Czesc, Odlamek, OdcinekLotu, Pekniecie } from './typy.ts';
import { MM, odcinkiBetonu, szerokosc } from './wspolne.ts';
import { G } from './zlacze.ts';

interface Swiat {
  model: Model;
  czesci: readonly Czesc[];
  dt: number;
  klatki: number;
  podloga: number;
  los: () => number;
}

/** Położenie i obrót punktu części w chwili `t`, z interpolacją między klatkami. */
export function punktCzesci({ ruch, srodek }: Pick<Czesc, 'ruch' | 'srodek'>, dt: number, t: number, x: number, y: number): { x: number; y: number; obrot: number; skret: number } {
  const ostatnia = ruch.length / 4 - 1;
  const u = Math.min(Math.max(t / dt, 0), ostatnia);
  const a = Math.min(Math.floor(u), Math.max(ostatnia - 1, 0));
  const w = (k: number) => ruch[4 * a + k]! + (ruch[4 * Math.min(a + 1, ostatnia) + k]! - ruch[4 * a + k]!) * (u - a);
  const obrot = w(2);
  const [c, s] = [Math.cos(obrot), Math.sin(obrot)];
  const [rx, ry] = [x - srodek.x, y - srodek.y];
  return { x: srodek.x + w(0) + c * rx - s * ry, y: srodek.y + w(1) + s * rx + c * ry, obrot, skret: w(3) };
}

type Bryla = Pick<Odlamek, 'czesc' | 't' | 'obrys' | 'odZ' | 'doZ' | 'okruch'> & {
  /** Skąd wylatuje: z wierzchu musi zsunąć się na bok, od spodu po prostu spada. */
  skad: 'gora' | 'dol' | 'bok';
};

const srednia = (v: readonly number[]) => v.reduce((s, q) => s + q, 0) / v.length;

export function odlamki(swiat: Swiat, pekniecia: readonly Pekniecie[], kruszenie: readonly ((glebokosc: number) => number)[]): Odlamek[] {
  const bryly = pekniecia.flatMap((p, j) => (p.t === null ? [] : [
    ...zmiazdzone(swiat, p, j, kruszenie[j]!), ...otulina(swiat, p, j), ...naroze(swiat, p, j), ...okruchy(swiat, p, j),
  ]));
  const loty = bryly.map((b) => przygotujLot(swiat, b));
  rozloz(swiat, loty);
  return bryly.map((b, i) => ({ czesc: b.czesc, t: b.t, obrys: b.obrys, odZ: b.odZ, doZ: b.doZ, okruch: b.okruch, lot: odcinkiLotu(loty[i]!) }));
}

const sasiad = (czesci: readonly Czesc[], j: number, strona: 'lewa' | 'prawa'): number =>
  czesci.findIndex((c) => (strona === 'lewa' ? c.prawe : c.lewe) === j);

/** Bardzo szeroka półka pęka na większe płaty. Każdy kawałek to osobna bryła do narysowania w każdej klatce. */
const NAJWIECEJ_PASOW = 7;

function zmiazdzone({ model, czesci, los }: Swiat, p: Pekniecie, j: number, kiedy: (glebokosc: number) => number): Bryla[] {
  const { dlugosc, glebokosc } = p.zmiazdzenie;
  const h = model.geometria.h / 1000;
  if (glebokosc < 0.02 * h) return [];
  const naDole = p.strona === 'gora';
  const krawedz = naDole ? 0 : h;
  const wGlab = naDole ? 1 : -1;
  const { od: lewy, do: prawy } = odcinkiBetonu(model, krawedz)[0]!;
  const b = prawy - lewy;
  const os = srodekPekniecia(p, h, b, krawedz, 0);
  const wynik: Bryla[] = [];
  for (const strona of ['lewa', 'prawa'] as const) {
    const czesc = sasiad(czesci, j, strona);
    if (czesc < 0 || p.naPodporze === strona) continue;
    const kier = strona === 'lewa' ? -1 : 1;
    const gleb = (u: number) => glebokosc * (1 - u * u);
    const x = (u: number) => os + (kier * u * dlugosc) / 2;
    // Beton kruszy się na bryły o zbliżonych wymiarach, więc im szersza półka, tym więcej pasów w poprzek belki. Każdy pas pęka po swojemu.
    const pasow = Math.min(NAJWIECEJ_PASOW, Math.max(2, Math.round(b / Math.max(dlugosc / 3.2, 0.7 * glebokosc))));
    const miedzyPasami = Array.from({ length: pasow - 1 }, (_, m) => lewy + (b * (m + 1 + 0.7 * (los() - 0.5))) / pasow);
    [lewy, ...miedzyPasami].forEach((odZ, m) => {
      const doZ = miedzyPasami[m] ?? prawy;
      // Rysa między bryłami biegnie na skos: u góry przecina krawędź w innym miejscu niż na dnie soczewki. Obie bryły mają ją wspólną.
      const rysa = 0.32 + 0.36 * los();
      const skos = 0.36 * (los() - 0.5);
      const granice = los() < 0.2 ? [[0, 0], [1, 1]] as const : [[0, 0], [rysa, rysa + skos], [1, 1]] as const;
      for (let k = 0; k + 1 < granice.length; k++) {
        const [[u0, d0], [u1, d1]] = [granice[k]!, granice[k + 1]!];
        // Dno soczewki jest krzywe, więc obrys ma na nim kilka punktów. Inaczej w belce zostałaby dziura.
        const dno = Array.from({ length: 6 }, (_, q) => d1 - ((d1 - d0) * q) / 5).filter((u) => u < 0.995).map((u): [number, number] => [x(u), krawedz + wGlab * gleb(u)]);
        const obrys: [number, number][] = [[x(u0), krawedz], [x(u1), krawedz], ...dno];
        const srodek = gleb((d0 + d1) / 2);
        // Gruba soczewka kruszy się warstwami: najpierw wierzch, potem to, co pod nim.
        const y0 = krawedz + wGlab * Math.min(glebokosc * (0.35 + 0.3 * los()), 0.6 * srodek);
        const warstwy = srodek > 0.12 * h
          ? [{ obrys: przytnij(obrys, (y) => (y - y0) * wGlab <= 0, y0), do_: 0.5 * srodek }, { obrys: przytnij(obrys, (y) => (y - y0) * wGlab >= 0, y0), do_: 0.8 * srodek }]
          : [{ obrys, do_: 0.7 * srodek }];
        for (const w of warstwy) {
          const t = kiedy(w.do_) + 0.05 * los();
          wynik.push(...wBetonie(model, w.obrys, odZ, doZ).map((q): Bryla => ({ ...q, czesc, t, okruch: false, skad: naDole ? 'dol' : 'gora' })));
        }
      }
    });
  }
  return wynik;
}

/** Część wypukłego obrysu po jednej stronie poziomej prostej `y0`. */
function przytnij(obrys: readonly [number, number][], wSrodku: (y: number) => boolean, y0: number): [number, number][] {
  return obrys.flatMap((a, k): [number, number][] => {
    const b = obrys[(k + 1) % obrys.length]!;
    const przeciecie: [number, number][] = wSrodku(a[1]) === wSrodku(b[1]) || a[1] === b[1] ? [] : [[a[0] + ((b[0] - a[0]) * (y0 - a[1])) / (b[1] - a[1]), y0]];
    return wSrodku(a[1]) ? [a, ...przeciecie] : przeciecie;
  });
}

/** Ten sam kawałek, ale tylko tam, gdzie w przekroju jest beton: pod półką szeroki jak środnik, a w skrzynce bez otworu. */
function wBetonie({ geometria: { kawalki } }: Model, obrys: readonly [number, number][], odZ: number, doZ: number): Pick<Odlamek, 'obrys' | 'odZ' | 'doZ'>[] {
  return kawalki.flatMap((k) => {
    const [y0, y1] = [k.y0 * MM, k.y1 * MM];
    const czesc = przytnij(przytnij(obrys, (y) => y > y0 - 1e-9, y0), (y) => y < y1 + 1e-9, y1);
    const wysokosci = czesc.map((q) => q[1]);
    const u = ((Math.min(...wysokosci) + Math.max(...wysokosci)) / 2 - y0) / (y1 - y0);
    const [a, b] = [Math.max(odZ, (k.dol.od + (k.gora.od - k.dol.od) * u) * MM), Math.min(doZ, (k.dol.do + (k.gora.do - k.dol.do) * u) * MM)];
    return czesc.length > 2 && rozpietosc(wysokosci) > 0.002 && b - a > 0.01 ? [{ obrys: czesc, odZ: a, doZ: b }] : [];
  });
}

/** Otulina pod prętami, które oderwały się od betonu, spada w kilku długich kawałkach, tak jak na filmach DTU-S i CAM-SC. */
function otulina({ model, czesci, los }: Swiat, p: Pekniecie, j: number): Bryla[] {
  if (p.odspojenieDo === null) return [];
  const h = model.geometria.h / 1000;
  const [od, do_] = [Math.min(p.odX, p.odspojenieDo), Math.max(p.odX, p.odspojenieDo)];
  const czesc = sasiad(czesci, j, p.odspojenieDo < p.odX ? 'lewa' : 'prawa');
  if (czesc < 0 || do_ - od < 0.03) return [];
  const spod = odcinkiBetonu(model, 0)[0]!;
  const ile = Math.max(2, Math.round((do_ - od) / (0.55 * h)));
  const granice = Array.from({ length: ile + 1 }, (_, k) => od + ((do_ - od) * (k + (k > 0 && k < ile ? (los() - 0.5) * 0.5 : 0))) / ile);
  return granice.slice(1).flatMap((x1, k): Bryla[] => {
    const x0 = granice[k]!;
    const y = p.yPretow;
    const odRysy = Math.abs((x0 + x1) / 2 - p.odX);
    const t = p.t! + 0.006 + odRysy / 60 + 0.01 * los();
    const obrys: [number, number][] = [[x0, 0], [x1, 0], [x1 - 0.1 * y, y * (0.8 + 0.2 * los())], [(x0 + x1) / 2, y], [x0 + 0.1 * y, y * (0.8 + 0.2 * los())]];
    return wBetonie(model, obrys, spod.od, spod.do).map((q): Bryla => ({ ...q, czesc, t, okruch: false, skad: 'dol' }));
  });
}

/** Naroże między rysą spiralną a zawiasem. Po otwarciu strzemion nic go nie trzyma (UNI-16, UNI-18). */
function naroze({ model, czesci, los, dt }: Swiat, p: Pekniecie, j: number): Bryla[] {
  const o = p.odprysk;
  if (!o) return [];
  const [lewa, prawa] = [sasiad(czesci, j, 'lewa'), sasiad(czesci, j, 'prawa')];
  // Odpada, gdy rysa otworzyła się na tyle, że strzemiona się rozchyliły: ok. 2 stopni skręcenia.
  const kat = (k: number) => Math.abs((czesci[prawa]?.ruch[4 * k + 3] ?? 0) - (czesci[lewa]?.ruch[4 * k + 3] ?? 0));
  const ile = czesci[0]!.ruch.length / 4;
  let k = 0;
  while (k < ile - 1 && kat(k) < 0.035) k++;
  const czesc = czesci[lewa]?.nieruchoma ? lewa : prawa;
  if (czesc < 0) return [];
  const srodek = (o.odX + o.doX) / 2 + (los() - 0.5) * 0.2 * (o.doX - o.odX);
  const [z0, z1] = o.bok > 0 ? [o.doZ - o.bokZ, o.doZ] : [-o.doZ, -o.doZ + o.bokZ];
  const [y0, y1] = o.y < model.geometria.h / 2000 ? [o.y, o.y + o.bokY] : [o.y - o.bokY, o.y];
  return [[o.odX, srodek], [srodek, o.doX]].map(([a, b], i): Bryla => ({
    czesc, t: k * dt + 0.08 * i, odZ: z0, doZ: z1, okruch: false, skad: 'bok', obrys: [[a!, y0], [b!, y0], [b!, y1], [a!, y1]],
  }));
}

/** Drobne kawałki z brzegów otwierającej się rysy. Tylko tam, gdzie mają dokąd spaść. */
function okruchy({ model, czesci, los, dt }: Swiat, p: Pekniecie, j: number): Bryla[] {
  const h = model.geometria.h / 1000;
  const b = szerokosc(model, 0);
  if (p.strona === 'gora' || p.ksztalt === 'spiralne') return [];
  const strony = (['lewa', 'prawa'] as const).filter((s) => sasiad(czesci, j, s) >= 0);
  const ile = Math.min(9, 4 + Math.round((b * h) / 0.04));
  return Array.from({ length: ile }, (_, k): Bryla => {
    const strona = strony[k % strony.length]!;
    const a = (0.02 + 0.035 * los() ** 2) * Math.min(1, h / 0.4);
    const y = (0.05 + 0.5 * los()) * h;
    const x = srodekPekniecia(p, h, b, y, 0) + (strona === 'lewa' ? -0.5 : 0.5) * a;
    const sciany = odcinkiBetonu(model, y);
    const { od, do: do_ } = sciany[k % sciany.length]!;
    const z = (od + do_) / 2 + (los() - 0.5) * (do_ - od - a);
    return {
      czesc: sasiad(czesci, j, strona), t: p.t! + 0.05 + 0.2 * los() + 2 * dt, okruch: true, skad: 'dol', odZ: z - a / 2, doZ: z + a / 2,
      obrys: [[x - a / 2, y - a / 2], [x + a / 2, y - 0.3 * a], [x + 0.3 * a, y + a / 2], [x - a / 2, y + 0.4 * a]],
    };
  });
}

const CWIARTKA = Math.PI / 2;
/** Bryła upuszczona na beton odbija się z 0,18 prędkości: https://open.library.ubc.ca/media/stream/pdf/24/1.0167542/1 */
const ODBICIE = 0.18;

/** Lot, który ma jeszcze swobodę wyboru, gdzie kawałek spadnie. */
interface Lot {
  duzy: boolean;
  t: number;
  p: [number, number, number];
  v: [number, number, number];
  /** Wysokość środka kawałka, który leży. */
  dno: number;
  /** Czas do uderzenia i czas małego odbicia. */
  t1: number;
  t2: number;
  uderza: number;
  os: [number, number, number];
  kat: number;
  /** Strona belki, na którą wylatuje. */
  bok: number;
  /** Połowy prostokąta, który kawałek zajmuje na podłodze, jego obrót wokół pionu i wysokość. */
  lezy: { polowaX: number; polowaZ: number; obrot: number; wysokosc: number };
}

function przygotujLot({ model, czesci, dt, podloga, los }: Swiat, b: Bryla): Lot {
  const c = czesci[b.czesc]!;
  const x = srednia(b.obrys.map((q) => q[0]));
  const y = srednia(b.obrys.map((q) => q[1]));
  const z = (b.odZ + b.doZ) / 2;
  const [dx, dy, dz] = [rozpietosc(b.obrys.map((q) => q[0])), rozpietosc(b.obrys.map((q) => q[1])), b.doZ - b.odZ];
  const teraz = punktCzesci(c, dt, b.t, x, y);
  const przed = punktCzesci(c, dt, b.t - dt, x, y);
  const v: [number, number, number] = [(teraz.x - przed.x) / dt + (los() - 0.5) * 0.4, (teraz.y - przed.y) / dt, 0];
  if (b.t < dt) v[0] = v[1] = 0;
  const bok = z === 0 ? (los() < 0.5 ? -1 : 1) : Math.sign(z);
  if (b.skad === 'gora') {
    // Kawałek z wierzchu wyskakuje, bo ściskany beton go wypycha, i zsuwa się na bok, zanim opadnie poniżej wierzchu belki.
    const { szerokoscCalkowita } = model.geometria;
    const droga = Math.max(-szerokoscCalkowita.od, szerokoscCalkowita.do) * MM + dz / 2 + 0.02 - Math.abs(z);
    v[2] = bok * Math.min(2, Math.max(0.5, droga / 0.25)) * (0.9 + 0.2 * los());
    // Im szybciej opada sama belka, tym mniejszy odrzut wystarcza, żeby kawałek został nad nią.
    v[1] = Math.max(0.2, 1 + v[1]) * (0.8 + 0.4 * los());
  } else if (b.skad === 'bok') v[2] = bok * (0.4 + 0.4 * los());
  else v[2] = bok * 0.25 * los();

  // Długie kawałki obracają się wokół osi belki, małe koziołkują. Ostatnia pozycja zawsze leży na ścianie.
  const osX = b.skad !== 'dol' || dx > 2 * dy;
  const wylosowane = b.okruch ? 1 + Math.floor(3 * los()) : b.skad === 'gora' ? 1 + Math.floor(2 * los()) : Math.round(los());
  // Płaski kawałek nie staje na sztorc: przewraca się na dużą ścianę.
  const naSztorc = !b.okruch && wylosowane % 2 === 1 && (osX ? dz : dx) > 1.5 * dy;
  const cwiartki = naSztorc ? wylosowane + (b.skad === 'gora' ? 1 : -1) : wylosowane;
  const zwrot = osX ? bok : los() < 0.5 ? -1 : 1;
  const polozony = cwiartki % 2 === 1;
  const wysokosc = polozony ? (osX ? dz : dx) : dy;
  const [polowaX, polowaZ] = osX ? [dx / 2, (polozony ? dy : dz) / 2] : [(polozony ? dy : dx) / 2, dz / 2];
  // W locie kawałek obraca się też wokół pionu. Długi mniej, bo zahacza o podłogę całą długością.
  const obrot = (los() - 0.5) * Math.PI * (Math.min(polowaX, polowaZ) / Math.max(polowaX, polowaZ));
  // Złożenie przewrotu z obrotem wokół pionu to jeden obrót wokół skośnej osi, i taki właśnie robi swobodna bryła.
  const [ca, sa] = [Math.cos((zwrot * cwiartki * CWIARTKA) / 2), Math.sin((zwrot * cwiartki * CWIARTKA) / 2)];
  const [cb, sb] = [Math.cos(obrot / 2), Math.sin(obrot / 2)];
  const os: [number, number, number] = osX ? [cb * sa, sb * ca, -sb * sa] : [sb * sa, sb * ca, cb * sa];
  const dlugosc = Math.hypot(...os);
  const dno = -podloga + wysokosc / 2;
  const p: [number, number, number] = [teraz.x, Math.max(teraz.y, dno), z];
  const t1 = Math.max((v[1] + Math.sqrt(Math.max(0, v[1] * v[1] + 2 * G * (p[1] - dno)))) / G, 1e-3);
  const uderza = v[1] - G * t1;
  return {
    duzy: !b.okruch, t: b.t, p, v, dno, t1, t2: Math.max((-2 * ODBICIE * uderza) / G, 1e-3), uderza, bok, lezy: { polowaX, polowaZ, obrot, wysokosc },
    os: dlugosc > 1e-9 ? [os[0] / dlugosc, os[1] / dlugosc, os[2] / dlugosc] : [1, 0, 0], kat: 2 * Math.atan2(dlugosc, ca * cb),
  };
}

/** Po odbiciu kawałek ma w poziomie połowę prędkości, więc tyle razy prędkość daje drogę do miejsca, w którym leży. */
const czasDrogi = ({ t1, t2 }: Lot): number => t1 + 0.5 * t2;

/** Lot kawałka: odrzut, spadanie, jedno małe odbicie i spoczynek na podłodze na którejś ścianie. */
function odcinkiLotu({ t, p, v, dno, t1, t2, uderza, os, kat }: Lot): OdcinekLotu[] {
  const v2: [number, number, number] = [0.5 * v[0], -ODBICIE * uderza, 0.5 * v[2]];
  const p1: [number, number, number] = [p[0] + v[0] * t1, dno, p[2] + v[2] * t1];
  const p2: [number, number, number] = [p1[0] + v2[0] * t2, dno, p1[2] + v2[2] * t2];
  return [
    { t, p, v, a: -G, os, kat: 0, omega: (0.85 * kat) / t1 },
    { t: t + t1, p: p1, v: v2, a: -G, os, kat: 0.85 * kat, omega: (0.15 * kat) / t2 },
    { t: t + t1 + t2, p: p2, v: [0, 0, 0], a: 0, os, kat, omega: 0 },
  ];
}

// --- Gdzie kawałki leżą ---

/** Przełom jest nierówny i kawałek wystaje poza swój obrys o tyle, m. Rysunek powiększa go o to samo. */
export const nierownoscPrzelomu = (h: number, kruszywo: number): number => 0.03 * h + 0.6 * kruszywo;

/** Prostokąt na podłodze: środek, połowy boków i obrót wokół pionu. */
interface Slad { x: number; z: number; a: number; c: number; cos: number; sin: number; promien: number }

const utworzSlad = (x: number, z: number, { polowaX, polowaZ, obrot }: Lot['lezy'], zapas: number): Slad => {
  const [a, c] = [polowaX + zapas, polowaZ + zapas];
  return { x, z, a, c, cos: Math.cos(obrot), sin: Math.sin(obrot), promien: Math.hypot(a, c) };
};

/** Czy dwa obrócone prostokąty na siebie zachodzą: twierdzenie o osi rozdzielającej. */
function nachodza(p: Slad, q: Slad): boolean {
  const [dx, dz] = [q.x - p.x, q.z - p.z];
  if (dx * dx + dz * dz >= (p.promien + q.promien) ** 2) return false;
  for (const s of [p, q]) {
    // Osie obróconego prostokąta. Dodatni obrót wokół pionu prowadzi od +z do +x.
    for (const [ux, uz] of [[s.cos, -s.sin], [s.sin, s.cos]] as const) {
      const zasieg = (r: Slad) => r.a * Math.abs(r.cos * ux - r.sin * uz) + r.c * Math.abs(r.sin * ux + r.cos * uz);
      if (Math.abs(dx * ux + dz * uz) >= zasieg(p) + zasieg(q)) return false;
    }
  }
  return true;
}

const KROK_SZUKANIA = 0.05;
const NAJDALEJ = 1.6;
const KIERUNKOW = 12;

/**
 * Kawałki nie mogą leżeć w sobie, pod belką ani w podporze. W powietrzu się zderzają i rozpychają, więc każdy spada w najbliższe wolne
 * miejsce po swojej stronie belki. Zmienia się tylko jego prędkość w poziomie, i tak losowa. Kolejność jest taka, w jakiej spadają.
 */
function rozloz(swiat: Swiat, loty: readonly Lot[]): void {
  const { model, czesci, dt, podloga, los } = swiat;
  const { geometria: g, projekt } = model;
  const zapas = nierownoscPrzelomu(g.h * MM, projekt.materialy.kruszywo * MM);
  const polowaBelki = Math.max(-g.szerokoscCalkowita.od, g.szerokoscCalkowita.do) * MM;
  const spody = czesci.map((c) => [punktCzesci(c, dt, Infinity, c.odX, 0), punktCzesci(c, dt, Infinity, c.doX, 0)] as const);
  const podpory = projekt.belka.podpory.map((p) => ({ x: p.x, polowa: Math.max(oparcieWModelu(model, p).doOsiTeoretycznej_m, 0.06 * g.h * MM), sciana: zamocowana(p) ? (p.x < projekt.belka.dlugosc / 2 ? 1 : -1) : 0 }));
  const lezace: Slad[] = [];

  const wBelce = (s: Slad, wysokosc: number): boolean => {
    const [rx, rz] = [s.a * Math.abs(s.cos) + s.c * Math.abs(s.sin), s.a * Math.abs(s.sin) + s.c * Math.abs(s.cos)];
    if (Math.abs(s.z) - rz >= polowaBelki) return podpory.some((p) => p.sciana !== 0 && (s.x - p.x) * p.sciana < rx);
    return podpory.some((p) => (p.sciana === 0 ? Math.abs(s.x - p.x) < p.polowa + rx : (s.x - p.x) * p.sciana < rx)) || spody.some(([a, b]) => {
      const [od, dokad] = [Math.max(s.x - rx, a.x), Math.min(s.x + rx, b.x)];
      if (od >= dokad) return false;
      const spod = (x: number) => a.y + ((b.y - a.y) * (x - a.x)) / Math.max(b.x - a.x, 1e-9);
      return Math.min(spod(od), spod(dokad)) + podloga < wysokosc + zapas;
    });
  };

  for (const l of loty.filter((q) => q.duzy).sort((a, b) => a.t + a.t1 - b.t - b.t1)) {
    const droga = czasDrogi(l);
    const [x0, z0] = [l.p[0] + l.v[0] * droga, l.p[2] + l.v[2] * droga];
    const obrot = 2 * Math.PI * los();
    let wybrany: Slad | null = null;
    for (let r = 0; r <= NAJDALEJ && !wybrany; r += KROK_SZUKANIA) {
      for (let k = 0; k < (r === 0 ? 1 : KIERUNKOW) && !wybrany; k++) {
        const kat = obrot + (2 * Math.PI * k) / KIERUNKOW;
        const wBok = r * Math.sin(kat);
        // Nigdy bliżej belki, niż leciał, bo zahaczyłby o nią po drodze.
        if (wBok * l.bok < -1e-9) continue;
        const s = utworzSlad(x0 + r * Math.cos(kat), z0 + wBok, l.lezy, zapas);
        if (!wBelce(s, l.lezy.wysokosc) && !lezace.some((q) => nachodza(q, s))) wybrany = s;
      }
    }
    const s = wybrany ?? utworzSlad(x0, z0, l.lezy, zapas);
    lezace.push(s);
    l.v[0] = (s.x - l.p[0]) / droga;
    l.v[2] = (s.z - l.p[2]) / droga;
  }
}

const rozpietosc = (v: readonly number[]) => Math.max(...v) - Math.min(...v);

/** Położenie środka kawałka i jego obrót w chwili `t`. null = jeszcze jest częścią belki. */
export function polozenieOdlamka({ lot }: Odlamek, t: number): { p: [number, number, number]; os: [number, number, number]; kat: number } | null {
  let o: OdcinekLotu | null = null;
  for (const q of lot) if (q.t <= t) o = q;
  if (!o) return null;
  const s = t - o.t;
  return { p: [o.p[0] + o.v[0] * s, o.p[1] + o.v[1] * s + (o.a * s * s) / 2, o.p[2] + o.v[2] * s], os: o.os, kat: o.kat + o.omega * s };
}
