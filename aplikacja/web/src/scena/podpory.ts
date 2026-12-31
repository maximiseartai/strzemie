/**
 * Podpory i przeguby jako prawdziwe rzeczy, które robią to, co ich znak na schemacie. Nieprzesuwna to klin ze sworzniem przykręcony do
 * podstawy, przesuwna rolka na bieżni, teleskop gniazdo z luzem, łyżwa wózek w pionowych prowadnicach, a sprężysta sprężyna, która się ściska.
 * Różowe jest to, za co można chwycić, szary cokół i ściana.
 */
import { type Matrix4, Vector3 } from 'three';
import { oparcieWModelu, szczelina, trzyma, trzymaWBok, type Model, type Podpora, type PrzegubBelki } from '@strzemie/silnik';
import { useUklad } from '../stan/uklad.ts';
import { doKrawedzi, miedzy, wzdluz, type Egzemplarz, type Element } from './bryly.ts';
import { KOLUMNY } from './pola.ts';
import { wymagane } from '@strzemie/silnik/krotki';

/** Bryły, z których składają się podpory i przeguby. */
export interface CzesciPodpor {
  walce: Egzemplarz[];
  pudla: Egzemplarz[];
  kliny: Egzemplarz[];
  sprezyny: Egzemplarz[];
  spirale: Egzemplarz[];
  elementy: Element[];
}

const Z = new Vector3(0, 0, 1);
/** Odstęp blachy od betonu, m. Dwie powierzchnie w tym samym miejscu migotałyby na zmianę. */
const STYK = 0.0015;
/** Wałek w poprzek belki, o osi w (x, y). */
const walek = (x: number, y: number, dl: number, r: number): Matrix4 => wzdluz(new Vector3(x, y, -dl / 2), Z, dl, r);
/** Promień sprężyny do jej wysokości. Stały, bo od niego zależy przekrój drutu w `geometriaSprezyny`. */
export const PROMIEN_SPREZYNY = 0.36;

const naroza = (x0: number, x1: number, y0: number, y1: number, zz: number): Vector3[] =>
  [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [-zz, zz].map((z) => new Vector3(x, y, z))));

export function dodajPodpore(w: CzesciPodpor, model: Model, p: Podpora, H: number): void {
  const { pion, wzdluz: wzdluzBelki, obrot } = p.wiezy;
  const h = model.geometria.h / 1000;
  const b = wymagane(model.geometria.pasma[0], 'pasmo').b / 1000;
  const bMax = Math.max(...model.geometria.pasma.map((q) => q.b)) / 1000;
  const L = model.projekt.belka.dlugosc;
  const strona = p.x === 0 ? -1 : p.x === L ? 1 : 0;
  // Podpora w środku belki, która trzyma tylko wzdłuż, niczego nie podpiera i nie ma gdzie stanąć.
  if (!trzyma(pion) && !trzyma(obrot) && (strona === 0 || !trzyma(wzdluzBelki))) return;
  const element = w.elementy.length;
  type Lista = Exclude<keyof CzesciPodpor, 'elementy'>;
  /** `idzie`: ta część przechyla się z końcem belki. Domyślnie stoi prosto, ale osiada razem z podporą. */
  const dodaj = (lista: Lista, macierz: Matrix4, z: Partial<Pick<Egzemplarz, 'neutralny' | 'sztywno' | 'sciska'>> & { idzie?: true } = {}) => {
    const { idzie, ...reszta } = z;
    w[lista].push({ kx: p.x, ky: idzie ? 0 : -1, element, neutralny: false, macierz, ...reszta });
  };
  const uchwyt = (punkty: Vector3[]) => w.elementy.push({ zaznaczenie: { rodzaj: 'podpora', id: p.id }, pelny: true, kx: p.x, punkty });
  /** Podstawa, która nie rusza się także wtedy, gdy belka ucieka w dół. */
  const STOI = { sciska: [1e6, 1e6 + 64] } as const;

  // Rygiel ramy stoi na swoich słupach, a nie na podporach.
  const slup = useUklad.getState().pret?.slupy.get(p.id);
  if (slup?.dol || slup?.gora) {
    const pol = Math.max(p.szerokosc / 2000, 0.1 * h);
    const bryla = (x0: number, x1: number, y0: number, y1: number) => dodaj('pudla', miedzy(Math.min(x0, x1), Math.max(x0, x1), y0, y1, 0, bMax * 0.99), { neutralny: true });
    if (slup.dol) bryla(p.x - pol, p.x + pol, -H, -STYK);
    if (slup.gora) bryla(p.x - pol, p.x + pol, h + STYK, h + 0.6 * H);
    // Węzeł ramy: druga połowa słupa za końcem rygla.
    if (strona !== 0) bryla(p.x + strona * STYK, p.x + strona * pol, 0, h);
    uchwyt(naroza(p.x - pol, p.x + pol, -H, 0, bMax / 2));
    return;
  }

  if (strona !== 0 && obrot === 'zablokowany') {
    // x' rośnie od belki w głąb ściany.
    const x = (d: number) => p.x + strona * d;
    const gora = 1.55 * h;
    const sciana = (od: number, z: typeof STOI | object = {}) => dodaj('pudla', miedzy(x(od), x(od + 0.6 * h), -H, gora, 0, bMax + 0.4 * h), { neutralny: true, ...z });
    if (pion !== 'zablokowany') {
      const [gr, r] = [0.06 * h, 0.075 * h];
      const lico = gr + 2 * r;
      sciana(lico, STOI);
      // Prowadnice sięgają tak nisko i wysoko, jak daleko koniec belki może odjechać na obrazie.
      for (const s of [-1, 1]) dodaj('pudla', miedzy(x(-0.02 * h), x(lico), -Math.min(0.95 * h, 0.9 * H), 1.5 * h, s * (bMax / 2 + 0.12 * h), 0.08 * h), STOI);
      dodaj('pudla', miedzy(x(STYK), x(gr), -0.05 * h, 1.05 * h, 0, bMax + 0.14 * h), { sztywno: true });
      for (const u of [0.1, 0.5, 0.9]) dodaj('walce', walek(x(gr + r), u * h, bMax + 0.14 * h, r), { sztywno: true });
      uchwyt(naroza(x(-0.02 * h), x(lico), -0.15 * h, 1.2 * h, bMax / 2 + 0.16 * h));
      return;
    }
    if (!trzyma(wzdluzBelki)) {
      const [luz, wejscie, gr] = [0.26 * h, 0.34 * h, 0.055 * h];
      sciana(luz);
      // Gniazdo trzyma belkę od góry i od dołu, a z boku widać, że między jej czołem a ścianą jest luz.
      for (const [y0, y1] of [[-gr - 0.008 * h, -0.008 * h], [1.008 * h, 1.008 * h + gr]] as const) dodaj('pudla', miedzy(x(-wejscie), x(luz), y0, y1, 0, bMax + 0.06 * h));
      uchwyt(naroza(x(-wejscie), x(luz), -gr, h + gr, bMax / 2 + 0.03 * h));
      return;
    }
    const gr = 0.05 * h;
    dodaj('pudla', miedzy(x(STYK), x(gr), -0.15 * h, 1.15 * h, 0, bMax + 0.3 * h));
    sciana(gr);
    uchwyt(naroza(p.x, x(gr), -0.15 * h, 1.15 * h, (bMax + 0.3 * h) / 2));
    return;
  }

  if (!trzyma(pion) && !trzyma(obrot)) {
    // Sam pręt wzdłuż belki, z przegubem na obu końcach.
    const [x0, x1, y] = [p.x, p.x + strona * 0.9 * h, model.geometria.yc / 1000];
    dodaj('walce', wzdluz(new Vector3(x0, y, 0), new Vector3(strona, 0, 0), 0.9 * h, 0.05 * h));
    for (const x of [x0, x1]) dodaj('walce', walek(x, y, 0.24 * h, 0.08 * h));
    dodaj('pudla', miedzy(x1 + strona * 0.08 * h, x1 + strona * 0.5 * h, -H, y + 0.35 * h, 0, 0.6 * b), { neutralny: true });
    uchwyt(naroza(Math.min(x0, x1), Math.max(x0, x1), y - 0.1 * h, y + 0.1 * h, 0.12 * h));
    return;
  }

  const sprezysta = typeof pion === 'object' || typeof obrot === 'object';
  /** Wysokość łożyska. Sprężyna potrzebuje więcej miejsca, żeby było widać zwoje. */
  const S = sprezysta ? Math.min(0.66 * H, 1.1 * h) : Math.min(0.44 * H, 0.8 * h);
  const gr = Math.min(0.11 * S, 0.05 * h);
  const szer = Math.max(p.szerokosc / 1000, 0.12 * h);
  const { krawedzie_m: [lewa, prawa] } = oparcieWModelu(model, p);
  // Podpora na końcu belki ma oś na jej krawędzi. Płytę ucinamy tuż za betonem, bo dalej niczego nie podpiera.
  const [plytaOd, plytaDo] = [Math.max(Math.min(lewa, p.x - 0.06 * h), -0.12 * h), Math.min(Math.max(prawa, p.x + 0.06 * h), L + 0.12 * h)];
  const plyta = () => dodaj('pudla', miedzy(plytaOd, plytaDo, -gr, -STYK, 0, b * 0.98), { idzie: true });
  /** Podstawa pod łożyskiem i cokół do podłogi. `z` mówi, czy stoją także wtedy, gdy podpora ustępuje. */
  const podstawa = (pol: number, z: typeof STOI | object = {}) => {
    dodaj('pudla', miedzy(p.x - pol, p.x + pol, -S, -S + gr, 0, b * 1.02), z);
    dodaj('pudla', miedzy(p.x - 1.12 * pol, p.x + 1.12 * pol, -H, -S, 0, b * 1.1), { neutralny: true, ...z });
  };
  const boki = () => {
    // Dwie blachy, między którymi belka nie ma dokąd uciec. Pytanie, czy podpora trzyma w bok, ma tylko belka, która się w bok wygina.
    if (!model.przestrzen?.bok || !trzymaWBok(p)) return;
    const wysokosc = 0.16 * h;
    for (const s of [-1, 1]) {
      const z = doKrawedzi(model.geometria, wysokosc / 2, 0, 0, s);
      dodaj('pudla', miedzy(plytaOd, plytaDo, -gr, wysokosc, s * (z + gr / 2), gr), { idzie: true });
    }
  };
  const chwyt = (pol: number, yGora = 0) => uchwyt(naroza(p.x - pol, p.x + pol, -S, yGora, b * 0.51));

  if (obrot === 'zablokowany') {
    if (!trzyma(pion)) {
      // Trzpień przykręcony do belki jeździ między dwoma słupkami. Są niskie, bo opadająca belka nie może na nich usiąść.
      const [pol, luz] = [Math.max(0.14 * h, 0.4 * szer), 0.03 * h];
      dodaj('pudla', miedzy(p.x - 1.7 * pol, p.x + 1.7 * pol, -gr, -STYK, 0, b * 0.98), { sztywno: true });
      dodaj('pudla', miedzy(p.x - pol, p.x + pol, -0.62 * H, -gr, 0, b * 0.8), { sztywno: true });
      for (const s of [-1, 1]) {
        dodaj('pudla', miedzy(p.x + s * (pol + luz), p.x + s * (pol + luz + 0.07 * h), -0.94 * H, -0.5 * H, 0, b * 0.96), STOI);
        dodaj('pudla', miedzy(p.x + s * (pol + luz + 0.07 * h), p.x + s * (pol + luz + 0.36 * h), -H, -0.5 * H, 0, b * 1.1), { neutralny: true, ...STOI });
      }
      uchwyt(naroza(p.x - 1.7 * pol, p.x + 1.7 * pol, -0.62 * H, 0, b * 0.51));
      return;
    }
    // Belka przykręcona z dwóch stron do bloku. Blok stoi na cokole albo na rolkach.
    dodaj('pudla', miedzy(plytaOd, plytaDo, h + STYK, h + gr, 0, b * 0.98));
    boki();
    if (trzyma(wzdluzBelki)) {
      dodaj('pudla', miedzy(plytaOd, plytaDo, -gr, -STYK, 0, b * 0.98));
      dodaj('pudla', miedzy(p.x - 0.45 * szer, p.x + 0.45 * szer, -H, -gr, 0, b * 0.9), { neutralny: true });
      uchwyt(naroza(plytaOd, plytaDo, -0.25 * h, 0, b * 0.51));
      return;
    }
    const pol = Math.max(0.55 * szer, 0.3 * h);
    const r = 0.17 * S;
    dodaj('pudla', miedzy(p.x - pol, p.x + pol, -S + gr + 2 * r, -STYK, 0, b * 0.96));
    for (const s of [-1, 1]) dodaj('walce', walek(p.x + s * 0.62 * pol, -S + gr + r, b * 1.02, r));
    podstawa(1.35 * pol);
    chwyt(pol);
    return;
  }

  plyta();
  boki();
  if (typeof pion === 'object') {
    const dl = S - 2 * gr;
    dodaj('sprezyny', wzdluz(new Vector3(p.x, -S + gr, 0), new Vector3(0, 1, 0), dl, PROMIEN_SPREZYNY * dl), { sciska: [-S + gr, -gr] });
    podstawa(Math.max(PROMIEN_SPREZYNY * dl * 1.35, 0.4 * szer), STOI);
    chwyt(PROMIEN_SPREZYNY * dl * 1.2);
    return;
  }
  if (trzyma(wzdluzBelki) || typeof obrot === 'object') {
    // Sworzeń leży w wierzchołku klina, a klin jest przykręcony, więc belka może się na nim tylko obrócić.
    const r = 0.13 * S;
    const os = -gr - r;
    const pol = 0.42 * S;
    dodaj('kliny', miedzy(p.x - pol, p.x + pol, -S + gr, os, 0, b * 0.86));
    dodaj('walce', walek(p.x, os, b * 1.04, r));
    if (trzyma(wzdluzBelki)) {
      podstawa(1.5 * pol);
      for (const s of [-1, 1]) for (const z of [-1, 1]) dodaj('walce', wzdluz(new Vector3(p.x + s * 1.22 * pol, -S + gr, z * 0.36 * b), new Vector3(0, 1, 0), 0.6 * gr, 0.07 * S));
    } else {
      const rolka = 0.09 * S;
      for (const s of [-1, 1]) dodaj('walce', walek(p.x + s * 0.6 * pol, -S + gr + rolka, b * 0.9, rolka));
      podstawa(1.5 * pol);
    }
    if (typeof obrot === 'object') {
      // Płaska sprężyna na końcach sworznia: jej środek obraca się z belką, a koniec trzyma się podstawy.
      const R = 0.62 * S;
      for (const s of [-1, 1]) dodaj('spirale', wzdluz(new Vector3(p.x, os, s * (b * 0.52 + 0.05 * S)), Z, R, R));
      uchwyt(naroza(p.x - R, p.x + R, Math.max(-S, os - R), os + R, b * 0.52 + 0.1 * S));
      return;
    }
    chwyt(1.4 * pol);
    return;
  }
  const r = (S - 2 * gr) / 2;
  dodaj('walce', walek(p.x, -gr - r, b * 0.96, r), { idzie: true });
  podstawa(Math.max(1.7 * r, 0.45 * szer));
  chwyt(1.6 * r);
}

// ---------------------------------------------------------------- przeguby

/** Szczelina w belce, m. */
export interface Przerwa {
  g: PrzegubBelki;
  od: number;
  do: number;
}

/**
 * Szczeliny we wszystkich przegubach, te same, w których krawędzie części spotykają się po pęknięciu. Każda jest szersza niż dwie kolumny
 * tablicy pól, więc załamanie i uskok, które tablica rozmywa między sąsiednimi kolumnami, wypadają w pustce, a nie na betonie.
 */
export const przerwyBelki = (model: Model): Przerwa[] => {
  const { dlugosc: L, przeguby = [] } = model.projekt.belka;
  return [...przeguby].filter((g) => g.x > 0 && g.x < L).sort((a, b) => a.x - b.x).map((g) => ({ g, ...szczelina(model, g) }));
};

/** To, co zostaje z odcinka po wycięciu szczelin. Bez przegubów to ten sam odcinek. */
export function pozaPrzerwami(od: number, doo: number, przerwy: readonly Przerwa[]): [number, number][] {
  const wynik: [number, number][] = [];
  let poczatek = od;
  for (const p of przerwy) {
    if (p.do <= poczatek || p.od >= doo) continue;
    if (p.od > poczatek) wynik.push([poczatek, p.od]);
    poczatek = p.do;
  }
  if (poczatek < doo) wynik.push([poczatek, doo]);
  return wynik;
}

export function dodajPrzegub(w: CzesciPodpor, model: Model, { g, od, do: doo }: Przerwa): void {
  const h = model.geometria.h / 1000;
  const L = model.projekt.belka.dlugosc;
  const bMax = Math.max(...model.geometria.pasma.map((q) => q.b)) / 1000;
  const bDol = wymagane(model.geometria.pasma[0], 'pasmo').b / 1000;
  const zLica = doKrawedzi(model.geometria, h / 2, 0, 0, 1);
  const element = w.elementy.length;
  const kolumna = (1.5 * L) / (KOLUMNY - 1);
  /** Część przykręcona do lewej (-1) albo prawej (1) części belki. */
  const dodaj = (lista: 'walce' | 'pudla', strona: -1 | 1, macierz: Matrix4) =>
    w[lista].push({ kx: strona < 0 ? Math.max(od - kolumna, 0) : Math.min(doo + kolumna, L), ky: h / 2, element, neutralny: false, sztywno: true, macierz });
  const { pion, wzdluz: wzdluzBelki, obrot } = g.zwalnia;
  const gr = 0.045 * h;
  let zUchwytu = zLica;

  if (pion) {
    // Dwie płyty na czołach i rolki między nimi: części mijają się, ale zostają równoległe.
    const r = (doo - od) / 2 - gr;
    dodaj('pudla', -1, miedzy(od + STYK, od + gr, -0.06 * h, 1.06 * h, 0, bMax + 0.1 * h));
    dodaj('pudla', 1, miedzy(doo - gr, doo - STYK, -0.06 * h, 1.06 * h, 0, bMax + 0.1 * h));
    for (const u of [0.14, 0.5, 0.86]) dodaj('walce', -1, walek(g.x, u * h, bMax + 0.1 * h, r));
    zUchwytu = bMax / 2 + 0.05 * h;
  } else if (!obrot) {
    // Dwie szyny przykręcone do lewej części wchodzą w prowadnice na prawej.
    for (const s of [-1, 1]) for (const y of [0.27 * h, 0.73 * h]) {
      dodaj('pudla', -1, miedzy(od - 0.38 * h, doo + 0.46 * h, y - 0.045 * h, y + 0.045 * h, s * (zLica + gr), 1.6 * gr));
      dodaj('pudla', 1, miedzy(doo + 0.14 * h, doo + 0.32 * h, y - 0.085 * h, y + 0.085 * h, s * (zLica + 1.1 * gr), 2.2 * gr));
    }
    zUchwytu = zLica + 2.2 * gr;
  } else if (wzdluzBelki) {
    // Lewa część ma na dole półkę, a prawa leży na niej na rolce.
    const [polka, r] = [-0.26 * h, 0.13 * h - STYK];
    dodaj('pudla', -1, miedzy(od - 0.42 * h, doo + 0.46 * h, polka - gr, polka, 0, bDol * 1.04));
    dodaj('pudla', -1, miedzy(od - 0.42 * h, od - 0.2 * h, polka, -STYK, 0, bDol * 0.96));
    dodaj('walce', -1, walek(doo + 0.22 * h, polka + r, bDol * 1.04, r));
    zUchwytu = zLica;
  } else {
    // Dwie blachy z okrągłymi uchami na wspólnym sworzniu, na obu ścianach belki.
    for (const s of [-1, 1]) {
      const [z1, z2] = [s * (zLica + 0.6 * gr), s * (zLica + 1.7 * gr)];
      dodaj('pudla', -1, miedzy(g.x - 0.5 * h, g.x, 0.39 * h, 0.61 * h, z1, gr));
      dodaj('walce', -1, wzdluz(new Vector3(g.x, h / 2, z1 - gr / 2), Z, gr, 0.17 * h));
      dodaj('pudla', 1, miedzy(g.x, g.x + 0.5 * h, 0.39 * h, 0.61 * h, z2, gr));
      dodaj('walce', 1, wzdluz(new Vector3(g.x, h / 2, z2 - gr / 2), Z, gr, 0.17 * h));
    }
    dodaj('walce', -1, walek(g.x, h / 2, 2 * (zLica + 3 * gr), 0.07 * h));
    zUchwytu = zLica + 2.4 * gr;
  }
  // Połączenie leży na belce, więc trafia się w nie jak w strzałkę, zanim klik uzna, że chodziło o beton.
  const yUchwytu = obrot && wzdluzBelki ? [-0.28 * h, 0.4 * h] : [0.15 * h, 0.85 * h];
  w.elementy.push({ zaznaczenie: { rodzaj: 'przegub', id: g.id }, pelny: false, kx: g.x, punkty: yUchwytu.map((y) => new Vector3(g.x, y, zUchwytu)) });
}
