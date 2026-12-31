/**
 * Charakterystyki geometryczne przekroju, takie jak w zadaniach z wytrzymałości materiałów: momenty główne i ich kierunek, promienie
 * bezwładności, wskaźniki wytrzymałości, moment statyczny. Wymiary w mm, osie jak w `geometria.ts`.
 */
import { pl, tex } from '../sgn/wspolne.ts';
import { Z_MECHANIKI, type KrokZeZrodlem as Krok } from '../normy.ts';
import type { Geometria, Kawalek, Punkt } from './geometria.ts';
import { przekrojSprezysty, rdzenPrzekroju, type PrzekrojSprezysty } from './rdzen.ts';

export interface Charakterystyki {
  /** Główne momenty bezwładności, mm⁴. Oś 1 to ta, względem której jest on największy. */
  I1: number;
  I2: number;
  /** Nachylenie osi 1 do poziomu, stopnie, dodatnie, gdy oś wznosi się ku dodatniemu z. Od -90 do 90. */
  kat: number;
  /** Promienie bezwładności, mm. To także półosie elipsy bezwładności: `i1` mierzy się w poprzek osi 1. */
  i1: number;
  i2: number;
  /** Wskaźniki wytrzymałości przy zginaniu w pionie i w bok, mm³, dla krawędzi po każdej stronie. `lewa` to strona ujemnych z. */
  W: { gora: number; dol: number; lewa: number; prawa: number };
}

export function charakterystyki({ A, yc, zc, I, Ibok, D, otoczka }: PrzekrojSprezysty): Charakterystyki {
  const srednia = (I + Ibok) / 2;
  const promien = Math.hypot((I - Ibok) / 2, D);
  const [I1, I2] = [srednia + promien, srednia - promien];
  const [ys, zs] = [otoczka.map((p) => p.y), otoczka.map((p) => p.z)];
  return {
    I1, I2,
    // Zero z minusem wyglądałoby na ekranie jak obrócona oś.
    kat: (-Math.atan2(2 * D, I - Ibok) * 90) / Math.PI || 0,
    i1: Math.sqrt(I1 / A), i2: Math.sqrt(I2 / A),
    W: { gora: I / (Math.max(...ys) - yc), dol: I / (yc - Math.min(...ys)), lewa: Ibok / (zc - Math.min(...zs)), prawa: Ibok / (Math.max(...zs) - zc) },
  };
}

/** Pole, środek ciężkości i momenty bezwładności jednego kawałka względem jego własnego środka. */
function zKawalka({ y0, y1, dol, gora }: Kawalek) {
  const h = y1 - y0;
  const calka = (f: (y: number, a: number, b: number) => number): number => {
    const w = [[0.5 - Math.sqrt(0.15), 5 / 18], [0.5, 8 / 18], [0.5 + Math.sqrt(0.15), 5 / 18]] as const;
    return h * w.reduce((s, [t, waga]) => s + waga * f(y0 + h * t, dol.od + (gora.od - dol.od) * t, dol.do + (gora.do - dol.do) * t), 0);
  };
  const A = calka((_, a, b) => b - a);
  const y = calka((v, a, b) => v * (b - a)) / A;
  const z = calka((_, a, b) => (b * b - a * a) / 2) / A;
  return {
    A, y, z,
    I: calka((v, a, b) => (v - y) ** 2 * (b - a)),
    Ibok: calka((_, a, b) => ((b - z) ** 3 - (a - z) ** 3) / 3),
    D: calka((v, a, b) => ((v - y) * ((b - z) ** 2 - (a - z) ** 2)) / 2),
  };
}

const CM2 = 1e2;
const CM3 = 1e3;
const CM4 = 1e4;
/** Liczba ze znakiem w sumie: ujemna w nawiasie. */
const wNawiasie = (v: number, miejsca = 2): string => (v < 0 ? `(${tex(v, miejsca)})` : tex(v, miejsca));

/**
 * Kroki od wymiarów do rdzenia, w centymetrach, bo w nich podają te wielkości tablice i zadania. Dotyczą samego betonu.
 * Litery są takie jak na ekranie, w normie i w programach do ram: y w prawo na rysunku przekroju, z w górę, a M_y zgina w pionie.
 */
export function sladPrzekroju(g: Geometria): Krok[] {
  const p = przekrojSprezysty(g);
  const c = charakterystyki(p);
  const czesci = g.kawalki.map((k) => {
    const q = zKawalka(k);
    const [b, h] = [(k.dol.do - k.dol.od) / 10, (k.y1 - k.y0) / 10];
    const prostokat = k.dol.od === k.gora.od && k.dol.do === k.gora.do;
    /** Prostokąt ma wzór z tablic, a część z pochyłym bokiem samą wartość. */
    const wlasny = (a: number, c: number, wartosc: number) => (prostokat ? String.raw`\frac{${tex(a)} \cdot ${tex(c)}^3}{12}` : tex(wartosc / CM4, 0));
    return {
      A: q.A / CM2, y: -q.z / 10, z: q.y / 10, pole: prostokat ? String.raw`${tex(b)} \cdot ${tex(h)}` : tex(q.A / CM2),
      Iy: wlasny(b, h, q.I), Iz: wlasny(h, b, q.Ibok), Iyz: wNawiasie(-q.D / CM4, 0),
    };
  });
  const [A, yc, zc, Iy, Iz, Iyz] = [p.A / CM2, -p.zc / 10, p.yc / 10, p.I / CM4, p.Ibok / CM4, -p.D / CM4];
  const kroki: Krok[] = [];
  const dodaj = (symbol: string, wynik: number, jednostka: string, opis: string, wzor: string, podstawienie: string) =>
    // To nie są warunki z normy, więc nie ma punktu, na który można by wskazać.
    kroki.push({ symbol, wynik, jednostka, opis, wzor, podstawienie, ...Z_MECHANIKI });
  type Czesc = (typeof czesci)[number];
  const suma = (f: (q: Czesc) => string) => czesci.map(f).join(' + ');
  /** Własny moment części i jej pole razy odległości od wspólnego środka. */
  const steiner = (wlasny: (q: Czesc) => string, odleglosci: (q: Czesc) => string) =>
    suma((q) => `${wlasny(q)}${czesci.length > 1 ? String.raw` + ${tex(q.A)} \cdot ${odleglosci(q)}` : ''}`);

  dodaj('A', A, 'cm²', czesci.length > 1 ? 'Pole przekroju, suma pól części od dołu do góry.' : 'Pole przekroju.', String.raw`A = \sum A_i`, suma((q) => q.pole));
  dodaj('z_c', zc, 'cm', 'Wysokość środka ciężkości nad spodem.', String.raw`z_c = \frac{\sum A_i \cdot z_i}{A}`,
    String.raw`\frac{${suma((q) => String.raw`${tex(q.A)} \cdot ${tex(q.z)}`)}}{${tex(A)}}`);
  if (p.zc !== 0) {
    dodaj('y_c', yc, 'cm', 'Odległość środka ciężkości od osi środnika, dodatnia w prawo.', String.raw`y_c = \frac{\sum A_i \cdot y_i}{A}`,
      String.raw`\frac{${suma((q) => String.raw`${tex(q.A)} \cdot ${wNawiasie(q.y)}`)}}{${tex(A)}}`);
  }
  dodaj('I_y', Iy, 'cm⁴', czesci.length > 1
    ? 'Moment bezwładności przy zginaniu w pionie: własny każdej części i jej pole razy kwadrat odległości od wspólnego środka (twierdzenie Steinera).'
    : 'Moment bezwładności przy zginaniu w pionie.',
  String.raw`I_y = \sum \left(I_{y,i} + A_i \cdot (z_i - z_c)^2\right)`, steiner((q) => q.Iy, (q) => `${wNawiasie(q.z - zc)}^2`));
  dodaj('I_z', Iz, 'cm⁴', 'Moment bezwładności przy zginaniu w bok.',
    String.raw`I_z = \sum \left(I_{z,i} + A_i \cdot (y_i - y_c)^2\right)`, steiner((q) => q.Iz, (q) => `${wNawiasie(q.y - yc)}^2`));
  const [iy2, iz2] = [`${tex(Iy, 0)}`, `${tex(Iz, 0)}`];
  if (p.D !== 0) {
    dodaj('I_{yz}', Iyz, 'cm⁴', 'Moment dewiacji. Różny od zera, bo przekrój nie ma osi symetrii.',
      String.raw`I_{yz} = \sum \left(I_{yz,i} + A_i \cdot (y_i - y_c)(z_i - z_c)\right)`,
      steiner((q) => q.Iyz, (q) => String.raw`${wNawiasie(q.y - yc)} \cdot ${wNawiasie(q.z - zc)}`));
    dodaj('I_1', c.I1 / CM4, 'cm⁴', `Największy główny moment bezwładności. Oś 1 jest obrócona o ${pl(Math.abs(c.kat), 1)}° od poziomu.`,
      String.raw`I_1 = \frac{I_y + I_z}{2} + \sqrt{\left(\frac{I_y - I_z}{2}\right)^2 + I_{yz}^2}`,
      String.raw`\frac{${iy2} + ${iz2}}{2} + \sqrt{\left(\frac{${iy2} - ${iz2}}{2}\right)^2 + ${wNawiasie(Iyz, 0)}^2}`);
    dodaj('I_2', c.I2 / CM4, 'cm⁴', 'Najmniejszy główny moment bezwładności. Obrót osi nie zmienia sumy obu momentów.', 'I_2 = I_y + I_z - I_1',
      `${iy2} + ${iz2} - ${tex(c.I1 / CM4, 0)}`);
  }
  dodaj('i_y', Math.sqrt(Iy / A), 'cm', 'Promień bezwładności przy zginaniu w pionie.', String.raw`i_y = \sqrt{\frac{I_y}{A}}`, String.raw`\sqrt{\frac{${iy2}}{${tex(A)}}}`);
  dodaj('i_z', Math.sqrt(Iz / A), 'cm', 'Promień bezwładności przy zginaniu w bok.', String.raw`i_z = \sqrt{\frac{I_z}{A}}`, String.raw`\sqrt{\frac{${iz2}}{${tex(A)}}}`);
  dodaj('W_d', c.W.dol / CM3, 'cm³', 'Wskaźnik wytrzymałości dla dolnej krawędzi. Moment podzielony przez niego daje naprężenie w niezarysowanym betonie.',
    String.raw`W_d = \frac{I_y}{z_c}`, String.raw`\frac{${iy2}}{${tex(zc, 2)}}`);
  if (Math.abs(c.W.gora - c.W.dol) > 1e-6 * c.W.dol) {
    dodaj('W_g', c.W.gora / CM3, 'cm³', 'Wskaźnik wytrzymałości dla górnej krawędzi.', String.raw`W_g = \frac{I_y}{h - z_c}`, String.raw`\frac{${iy2}}{${tex(g.h / 10 - zc, 2)}}`);
  }
  const nad = g.nad(p.yc);
  dodaj('S_y', g.S(p.yc) / CM3, 'cm³', 'Moment statyczny części nad środkiem ciężkości. Od niego zależy naprężenie styczne.', String.raw`S_y = A_g \cdot (z_g - z_c)`,
    String.raw`${tex(nad.A / CM2)} \cdot (${tex(nad.S / nad.A / 10, 2)} - ${tex(zc, 2)})`);
  return [...kroki, ...sladRdzenia(p)];
}

/** Po jednym kroku na wierzchołek. Z pary symetrycznych zostaje ten po prawej. */
function sladRdzenia(p: PrzekrojSprezysty): Krok[] {
  const odSrodka = (q: Punkt) => ({ y: (p.zc - q.z) / 10, z: (q.y - p.yc) / 10 });
  const blad = 1e-9 * Math.sqrt(p.I / p.A);
  const ukosny = p.D !== 0;
  return rdzenPrzekroju(p).map((w, i) => ({ e: odSrodka(w), a: odSrodka(p.otoczka[i]!), b: odSrodka(p.otoczka[(i + 1) % p.otoczka.length]!) }))
    .filter(({ e }) => ukosny || e.y > -blad)
    .map(({ e, a, b }, i): Krok => {
      const [ny, nz] = [b.z - a.z, a.y - b.y];
      // Odcinek, który bok odcina na osi. Równoległy do osi nigdy jej nie przecina.
      const odcinek = (n: number) => (Math.abs(n) < 1e-9 * Math.hypot(ny, nz) ? String.raw`\infty` : tex((ny * a.y + nz * a.z) / n, 2));
      const zKropka = (v: number) => tex(Math.abs(v) < blad ? 0 : v, 2);
      return {
        symbol: `e_{${i + 1}}`, jednostka: 'cm', wynik: Math.hypot(e.y, e.z), ...Z_MECHANIKI,
        opis: `Wierzchołek rdzenia, gdy oś obojętna leży wzdłuż boku od (${pl(a.y, 1)}; ${pl(a.z, 1)}) do (${pl(b.y, 1)}; ${pl(b.z, 1)}). Wynik to jego odległość od środka ciężkości.`,
        wzor: ukosny
          ? String.raw`e_y = -\frac{1}{A}\left(\frac{I_z}{a_y} + \frac{I_{yz}}{a_z}\right),\quad e_z = -\frac{1}{A}\left(\frac{I_{yz}}{a_y} + \frac{I_y}{a_z}\right)`
          : String.raw`e_y = -\frac{i_z^2}{a_y},\quad e_z = -\frac{i_y^2}{a_z}`,
        podstawienie: String.raw`a_y = ${odcinek(ny)},\ a_z = ${odcinek(nz)}\ \Rightarrow\ (${zKropka(e.y)};\ ${zKropka(e.z)})`,
      };
    });
}
