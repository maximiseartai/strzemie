/**
 * Droga od klocków do osi głównych i rdzenia, taka jaką oddaje się w projekcie. W centymetrach, bo w nich są tablice.
 * Litery jak na ekranie: y w prawo, z w górę, a I_y = ∫z² dA to zginanie w pionie.
 */
import { pl, texKrotko } from '../sgn/wspolne.ts';
import { Z_MECHANIKI, type KrokZeZrodlem as Krok } from '../normy.ts';
import type { XY } from './kontur.ts';
import type { Wklad, Zlozony } from './klocki.ts';
import type { PrzekrojKlockow } from './naprezenia-klockow.ts';
import { KROK_LUKU, type PunktObrysu } from './pasma-klockow.ts';
import { rdzenPrzekroju } from './rdzen.ts';
import { miejscaDlaCyfr } from '../zapis.ts';

export interface OsieGlowne {
  /** Główne momenty bezwładności, mm⁴. Oś 1 to ta z większym. */
  I1: number;
  I2: number;
  /** Kąt osi 1 od poziomu, stopnie, dodatni przeciwnie do wskazówek zegara. Od -90 do 90. */
  kat: number;
}

export function osieGlowne({ Ix, Iy, Ixy }: Pick<Zlozony, 'Ix' | 'Iy' | 'Ixy'>): OsieGlowne {
  const promien = Math.hypot((Ix - Iy) / 2, Ixy);
  return { I1: (Ix + Iy) / 2 + promien, I2: (Ix + Iy) / 2 - promien, kat: promien < 1e-9 * (Ix + Iy) ? 0 : (Math.atan2(-2 * Ixy || 0, Ix - Iy) * 90) / Math.PI };
}

const [CM, CM2, CM4] = [10, 1e2, 1e4];
/** Cztery cyfry znaczące, tyle ile na kartce, i nie więcej niż trzy miejsca po przecinku. */
const cyfry = (v: number): string => texKrotko(v, miejscaDlaCyfr(v, 4, 3));
const wNawiasie = (v: number): string => (v < 0 ? `(${cyfry(v)})` : cyfry(v));

/** Suma ze znakami: klocek odjęty stoi za minusem. */
const suma = (w: readonly Wklad[], f: (q: Wklad) => string): string =>
  w.map((q, i) => `${q.klocek.odjety ? '-' : i > 0 ? '+' : ''} ${f(q)}`).join(' ').trim();

/** Własny moment figury ze wzoru z tablic, gdy klocek nie jest obrócony. Inaczej sama wartość. */
function wlasny({ klocek: { ksztalt: k, obrot }, ...w }: Wklad, os: 'y' | 'z'): string {
  const wartosc = cyfry(Math.abs(os === 'y' ? w.wlasnyIx : w.wlasnyIy) / CM4);
  if (obrot % 90 !== 0) return wartosc;
  const lezy = Math.abs(obrot % 180) === 90;
  if (k.rodzaj === 'prostokat' || k.rodzaj === 'trojkat') {
    const [b, h] = (os === 'y') === lezy ? [k.h, k.b] : [k.b, k.h];
    if (k.rodzaj === 'prostokat') return String.raw`\frac{${cyfry(b / CM)} \cdot ${cyfry(h / CM)}^3}{12}`;
    // Wzór b·h³/36 dotyczy osi równoległej do podstawy.
    return (os === 'y') === lezy ? wartosc : String.raw`\frac{${cyfry(k.b / CM)} \cdot ${cyfry(k.h / CM)}^3}{36}`;
  }
  if (k.rodzaj === 'kolo') return String.raw`\frac{\pi \cdot ${cyfry(k.d / CM)}^4}{64}`;
  if (k.rodzaj === 'cwiercKole') return String.raw`0{,}0549 \cdot ${cyfry(k.r / CM)}^4`;
  if (k.rodzaj === 'polkole') return (os === 'y') === lezy ? String.raw`\frac{\pi \cdot ${cyfry(k.r / CM)}^4}{8}` : String.raw`0{,}1098 \cdot ${cyfry(k.r / CM)}^4`;
  return wartosc;
}

/** Wzór na pole figury, a przy profilu i wielokącie sama wartość. */
function pole({ klocek: { ksztalt: k }, A }: Wklad): string {
  switch (k.rodzaj) {
    case 'prostokat': return String.raw`${cyfry(k.b / CM)} \cdot ${cyfry(k.h / CM)}`;
    case 'trojkat': return String.raw`\frac{${cyfry(k.b / CM)} \cdot ${cyfry(k.h / CM)}}{2}`;
    case 'kolo': return String.raw`\frac{\pi \cdot ${cyfry(k.d / CM)}^2}{4}`;
    case 'polkole': return String.raw`\frac{\pi \cdot ${cyfry(k.r / CM)}^2}{2}`;
    case 'cwiercKole': return String.raw`\frac{\pi \cdot ${cyfry(k.r / CM)}^2}{4}`;
    default: return cyfry(Math.abs(A) / CM2);
  }
}

/** Kroki od pola do osi głównych i sprawdzenia niezmiennikami. */
export function sladKlockow(p: PrzekrojKlockow): Krok[] {
  const { wklady: w } = p;
  const { I1, I2, kat } = osieGlowne(p);
  const A = p.A / CM2;
  const [yc, zc] = [p.x / CM, p.y / CM];
  const [Iy, Iz, Iyz] = [p.Ix / CM4, p.Iy / CM4, p.Ixy / CM4];
  const kroki: Krok[] = [];
  const dodaj = (symbol: string, nazwa: string, wynik: number, jednostka: string, opis: string, wzor: string, podstawienie: string) =>
    kroki.push({ symbol, nazwa, wynik, jednostka, opis, wzor, podstawienie, ...Z_MECHANIKI });
  const [ai, sam] = [(q: Wklad) => cyfry(Math.abs(q.A) / CM2), w.length === 1];
  dodaj('A', 'Pole', A, 'cm²', 'Suma pól klocków. Wycięcie ma minus.', String.raw`A = \sum A_i`, suma(w, pole));
  dodaj('y_c', 'Środek ciężkości w poziomie', yc, 'cm', 'Moment statyczny całości podzielony przez pole. Mierzony od osi początkowej.', String.raw`y_c = \frac{\sum A_i \cdot y_i}{A}`,
    String.raw`\frac{${suma(w, (q) => String.raw`${ai(q)} \cdot ${wNawiasie(q.x / CM)}`)}}{${cyfry(A)}}`);
  dodaj('z_c', 'Środek ciężkości w pionie', zc, 'cm', 'Moment statyczny całości podzielony przez pole. Mierzony od osi początkowej.', String.raw`z_c = \frac{\sum A_i \cdot z_i}{A}`,
    String.raw`\frac{${suma(w, (q) => String.raw`${ai(q)} \cdot ${wNawiasie(q.y / CM)}`)}}{${cyfry(A)}}`);
  const zeSteinerem = (wl: (q: Wklad) => string, odleglosci: (q: Wklad) => string) =>
    suma(w, (q) => (sam ? wl(q) : String.raw`\left(${wl(q)} + ${ai(q)} \cdot ${odleglosci(q)}\right)`));
  const steiner = 'Własny moment każdego klocka i jego pole razy kwadrat odległości od wspólnego środka, czyli twierdzenie Steinera.';
  dodaj('I_y', 'Moment bezwładności w pionie', Iy, 'cm⁴', steiner, String.raw`I_y = \sum \left(I_{y,i} + A_i \cdot (z_i - z_c)^2\right)`,
    zeSteinerem((q) => wlasny(q, 'y'), (q) => `${wNawiasie(q.dy / CM)}^2`));
  dodaj('I_z', 'Moment bezwładności w bok', Iz, 'cm⁴', steiner, String.raw`I_z = \sum \left(I_{z,i} + A_i \cdot (y_i - y_c)^2\right)`,
    zeSteinerem((q) => wlasny(q, 'z'), (q) => `${wNawiasie(q.dx / CM)}^2`));
  dodaj('I_{yz}', 'Moment dewiacji', Iyz, 'cm⁴', 'Zero oznacza, że osie y i z są już głównymi. Tak jest zawsze, gdy przekrój ma oś symetrii.', String.raw`I_{yz} = \sum \left(I_{yz,i} + A_i \cdot (y_i - y_c)(z_i - z_c)\right)`,
    zeSteinerem((q) => wNawiasie((q.klocek.odjety ? -q.wlasnyIxy : q.wlasnyIxy) / CM4 || 0), (q) => String.raw`${wNawiasie(q.dx / CM)} \cdot ${wNawiasie(q.dy / CM)}`));
  if (p.Ixy !== 0) {
    const [y4, z4, yz4] = [cyfry(Iy), cyfry(Iz), wNawiasie(Iyz)];
    dodaj(String.raw`\varphi`, 'Kąt osi głównych', kat, '°', `Oś 1 jest obrócona o ten kąt od poziomu, ${kat < 0 ? 'zgodnie z ruchem' : 'przeciwnie do ruchu'} wskazówek zegara.`,
      String.raw`\operatorname{tg} 2\varphi = -\frac{2 I_{yz}}{I_y - I_z}`, String.raw`-\frac{2 \cdot ${yz4}}{${y4} - ${z4}}`);
    dodaj('I_1', 'Największy moment główny', I1 / CM4, 'cm⁴', 'Względem osi 1 przekrój najtrudniej wygiąć.', String.raw`I_1 = \frac{I_y + I_z}{2} + \sqrt{\left(\frac{I_y - I_z}{2}\right)^2 + I_{yz}^2}`,
      String.raw`\frac{${y4} + ${z4}}{2} + \sqrt{\left(\frac{${y4} - ${z4}}{2}\right)^2 + ${yz4}^2}`);
    dodaj('I_2', 'Najmniejszy moment główny', I2 / CM4, 'cm⁴', 'Względem osi 2 przekrój najłatwiej wygiąć.', String.raw`I_2 = \frac{I_y + I_z}{2} - \sqrt{\left(\frac{I_y - I_z}{2}\right)^2 + I_{yz}^2}`,
      String.raw`\frac{${y4} + ${z4}}{2} - \sqrt{\left(\frac{${y4} - ${z4}}{2}\right)^2 + ${yz4}^2}`);
    dodaj('I_1 + I_2', 'Sprawdzenie sumą', (I1 + I2) / CM4, 'cm⁴', `Obrót osi nie zmienia sumy momentów, więc ma wyjść tyle samo co I_y + I_z = ${pl(Iy + Iz, 1)} cm⁴.`, 'I_1 + I_2 = I_y + I_z', `${cyfry(I1 / CM4)} + ${cyfry(I2 / CM4)}`);
    dodaj(String.raw`I_1 \cdot I_2`, 'Sprawdzenie iloczynem', (I1 * I2) / CM4 ** 2, 'cm⁸', `Drugi niezmiennik. Ma wyjść tyle samo co I_y · I_z - I_yz² = ${pl(Iy * Iz - Iyz * Iyz, 0)} cm⁸.`,
      String.raw`I_1 \cdot I_2 = I_y \cdot I_z - I_{yz}^2`, String.raw`${cyfry(I1 / CM4)} \cdot ${cyfry(I2 / CM4)}`);
  }
  dodaj('i_1', 'Największy promień bezwładności', Math.sqrt(I1 / p.A) / CM, 'cm', 'Półoś elipsy bezwładności, mierzona w poprzek osi 1.', String.raw`i_1 = \sqrt{\frac{I_1}{A}}`, String.raw`\sqrt{\frac{${cyfry(I1 / CM4)}}{${cyfry(A)}}}`);
  dodaj('i_2', 'Najmniejszy promień bezwładności', Math.sqrt(I2 / p.A) / CM, 'cm', 'Druga półoś elipsy. Od niej zależy smukłość słupa.', String.raw`i_2 = \sqrt{\frac{I_2}{A}}`, String.raw`\sqrt{\frac{${cyfry(I2 / CM4)}}{${cyfry(A)}}}`);
  const ys = p.sprezysty.otoczka.map((q) => q.y);
  const [doGory, doDolu] = [(Math.max(...ys) - p.y) / CM, (p.y - Math.min(...ys)) / CM];
  dodaj('W_g', 'Wskaźnik dla górnej krawędzi', Iy / doGory, 'cm³', 'Moment w pionie podzielony przez niego daje naprężenie na górnej krawędzi.', String.raw`W_g = \frac{I_y}{z_g}`, String.raw`\frac{${cyfry(Iy)}}{${cyfry(doGory)}}`);
  dodaj('W_d', 'Wskaźnik dla dolnej krawędzi', Iy / doDolu, 'cm³', 'Moment w pionie podzielony przez niego daje naprężenie na dolnej krawędzi.', String.raw`W_d = \frac{I_y}{z_d}`, String.raw`\frac{${cyfry(Iy)}}{${cyfry(doDolu)}}`);
  return kroki;
}

// ---------------------------------------------------------------- rdzeń na dwa sposoby

/** Jeden krok wyznaczania rdzenia. Wszystkie punkty względem środka ciężkości, mm, w prawo i w górę. */
export interface KrokRdzenia {
  /** Naroże, w którym stoi siła, albo oba końce boku, wzdłuż którego leży oś obojętna. */
  punkty: readonly XY[];
  /** Miejsca, w których oś obojętna przecina oś y i oś z. Nieskończoność = jest do niej równoległa. */
  odcinki: { y: number; z: number };
  /** Wierzchołek rdzenia, gdy oś leży wzdłuż boku. Gdy siła stoi w narożu, oś jest całym bokiem rdzenia. */
  wierzcholek: XY | null;
  /** Naroży albo boków jest nieskończenie wiele, bo to łuk. W kroku stoi jego środek. */
  luk: boolean;
}

/** Naroże to miejsce, w którym otoczka skręca bardziej niż na łuku podzielonym co 1°. */
const SKRET = 1.2 * KROK_LUKU;

/**
 * @param sposob `naroza`: siła w kolejnych narożach, każda oś obojętna zawiera bok rdzenia, jak w Poznaniu.
 *               `boki`: oś obojętna wzdłuż kolejnych boków, każda daje wierzchołek rdzenia, jak w Krakowie i Gdańsku.
 */
export function krokiRdzenia({ sprezysty: s }: PrzekrojKlockow, sposob: 'naroza' | 'boki'): KrokRdzenia[] {
  const otoczka = s.otoczka as readonly PunktObrysu[];
  const n = otoczka.length;
  const odSrodka = (q: { y: number; z: number }): XY => ({ x: s.zc - q.z || 0, y: q.y - s.yc || 0 });
  const blisko0 = 1e-9 * Math.sqrt(s.I / s.A);
  const odcinki = (gx: number, gy: number, c: number) => ({ y: Math.abs(gx) < 1e-9 * Math.hypot(gx, gy) ? Infinity : -c / gx, z: Math.abs(gy) < 1e-9 * Math.hypot(gx, gy) ? Infinity : -c / gy });
  /** Punkty łuku łączą się w jeden krok, w jego środku. */
  const zwin = (lista: { krok: KrokRdzenia; naLuku: boolean }[]): KrokRdzenia[] => {
    const start = Math.max(lista.findIndex((q) => !q.naLuku), 0);
    const wynik: KrokRdzenia[] = [];
    let ciag: KrokRdzenia[] = [];
    const zamknij = () => {
      if (ciag.length > 0) wynik.push({ ...ciag[ciag.length >> 1]!, luk: true });
      ciag = [];
    };
    for (let i = 0; i < lista.length; i++) {
      const q = lista[(start + i) % lista.length]!;
      if (q.naLuku) ciag.push(q.krok);
      else {
        zamknij();
        wynik.push(q.krok);
      }
    }
    zamknij();
    return wynik;
  };
  if (sposob === 'naroza') {
    const w = s.I * s.Ibok - s.D * s.D;
    return zwin(otoczka.map((q, i) => {
      const [przed, po] = [otoczka[(i + n - 1) % n]!, otoczka[(i + 1) % n]!];
      const skret = Math.abs(Math.sin(Math.atan2(po.y - q.y, po.z - q.z) - Math.atan2(q.y - przed.y, q.z - przed.z)));
      const [ey, ez] = [q.y - s.yc, q.z - s.zc];
      const [gy, gz] = [(s.A * (s.Ibok * ey - s.D * ez)) / w, (s.A * (s.I * ez - s.D * ey)) / w];
      return { krok: { punkty: [odSrodka(q)], odcinki: odcinki(-gz, gy, 1), wierzcholek: null, luk: false }, naLuku: q.luk !== undefined || skret < Math.sin(SKRET) };
    }));
  }
  return zwin(rdzenPrzekroju(s).map((r, i) => {
    const [a, b] = [otoczka[i]!, otoczka[(i + 1) % n]!];
    const promien = a.luk ?? b.luk;
    const [p, q] = [odSrodka(a), odSrodka(b)];
    const [nx, ny] = [q.y - p.y, p.x - q.x];
    const { x, y } = odSrodka(r);
    return {
      krok: { punkty: [p, q], odcinki: odcinki(nx, ny, -(nx * p.x + ny * p.y)), wierzcholek: { x: Math.abs(x) < blisko0 ? 0 : x, y: Math.abs(y) < blisko0 ? 0 : y }, luk: false },
      naLuku: promien !== undefined && Math.hypot(q.x - p.x, q.y - p.y) <= 1.1 * promien * KROK_LUKU,
    };
  }));
}

