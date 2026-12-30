/**
 * Metoda przemieszczeń: ruchy węzłów z równowagi węzłów, a potem pole w każdym pręcie od jego początku do końca.
 * Wszystko w kN, m i radianach.
 */
import type { Model, PretModelu } from '../model.ts';
import type { Osie } from '../osie.ts';
import { rozloz, rozwiaz, type Rozklad } from './macierz.ts';
import type { RozlozoneObciazenia } from './obciazenia.ts';
import {
  kondensujSily, kondensuj, macierzPreta, NA_PRZEDZIAL, przejdz, ruchKoncow, silyWyjsciowe, STAN, stanPoczatku, type Kondensacja, type ObciazeniePreta,
} from './pret.ts';
import { doPreta, obrocMacierz, wOsiachWezla, zbudujSiatke, zlozMacierz, zPreta, type JalowyObrot, type Siatka } from './siatka.ts';

const R = 12;

/** Pręt gotowy do obliczeń. */
export interface PretSiatki {
  /** Osie pręta widziane z osi jego początku i końca. */
  A: Osie;
  B: Osie;
  pelna: Float64Array;
  kondensacja: Kondensacja;
  /** Macierz po kondensacji w osiach węzłów. */
  globalna: Float64Array;
}

export interface Przygotowany {
  model: Model;
  siatka: Siatka;
  prety: PretSiatki[];
  rozklad: Rozklad;
  jalowe: JalowyObrot[];
  /** Sztywność, jakiej można się spodziewać w każdym równaniu. */
  wzorce: Float64Array;
  /** Macierz sprzed rozkładu, złożona od nowa. */
  macierz: () => Float64Array;
}

/** Największy z trzech kolejnych wyrazów przekątnej. */
const najsztywniej = (k: Float64Array, od: number): number => Math.max(k[od * (R + 1)]!, k[(od + 1) * (R + 1)]!, k[(od + 2) * (R + 1)]!);

/** Macierz całego układu przed rozkładem. */
interface Zlozony extends Omit<Przygotowany, 'rozklad'> {
  K: Float64Array;
}

/**
 * @param macierz sztywność pręta połączonego na sztywno, @param koniec i @param podpora co w tym rachunku znaczy sztywność połączenia i podpory
 * @param znaneJalowe obroty bez oporu z innego rachunku tego samego układu. Brak = znajdź je z tej macierzy
 */
export function zlozUklad(
  model: Model, siatka: Siatka, macierz: (nr: number) => Float64Array, koniec: (sztywnosc: number) => number, podpora: (sztywnosc: number) => number, znaneJalowe?: readonly JalowyObrot[],
): Zlozony {
  const n = model.wezly.length;
  /** Jak sztywny jest najsztywniejszy pręt w węźle, zanim przeguby coś z niego zdejmą: na przesunięcie i na obrót. */
  const [przesuniecia, obroty] = [new Float64Array(n), new Float64Array(n)];
  const prety = model.prety.map((p): PretSiatki => {
    const pelna = macierz(p.nr);
    for (const [w, k] of [[p.od, 0], [p.do, 6]] as const) {
      przesuniecia[w] = Math.max(przesuniecia[w]!, najsztywniej(pelna, k));
      obroty[w] = Math.max(obroty[w]!, najsztywniej(pelna, k + 3));
    }
    const kondensacja = p.konce.every((s) => s === Infinity) ? { k: pelna, usuniete: [], luzne: [] } : kondensuj(pelna, p.konce.map(koniec));
    const [A, B] = [wOsiachWezla(p.osie, model.osieWezlow[p.od]!), wOsiachWezla(p.osie, model.osieWezlow[p.do]!)];
    return { A, B, pelna, kondensacja, globalna: obrocMacierz(kondensacja.k, A, B) };
  });
  const zloz = () => zlozMacierz(siatka, prety.map((p) => p.globalna), obroty, model.laczniki, podpora, znaneJalowe);
  const { K, jalowe } = zloz();
  const wzorce = new Float64Array(siatka.profil.n);
  siatka.rownanie.forEach((r, i) => {
    if (r >= 0) wzorce[r] = Math.max(wzorce[r]!, (i % 6 < 3 ? przesuniecia : obroty)[Math.floor(i / 6)]!);
  });
  return { model, siatka, prety, jalowe, wzorce, K, macierz: () => zloz().K };
}

export function przygotujUklad(
  model: Model, siatka: Siatka, macierz: (nr: number) => Float64Array, koniec: (sztywnosc: number) => number, podpora: (sztywnosc: number) => number, prog: number, znaneJalowe?: readonly JalowyObrot[],
): Przygotowany {
  const { K, ...zlozony } = zlozUklad(model, siatka, macierz, koniec, podpora, znaneJalowe);
  return { ...zlozony, rozklad: rozloz(K, siatka.profil, zlozony.wzorce, prog) };
}

/** Układ z prawdziwymi sztywnościami. */
export const przygotuj = (model: Model, siatka = zbudujSiatke(model)): Przygotowany => przygotujUklad(model, siatka, (nr) => {
  const { L, cechy, podatnosc, dziala } = model.prety[nr]!;
  return macierzPreta(L, cechy.EA, cechy.GJ, podatnosc, dziala);
}, (s) => s, (s) => s, 0);

/** Wynik jednego przypadku albo kombinacji. Wszystko tu jest liniowe, więc takie stany wolno dodawać i mnożyć. */
export interface Stan {
  /** Ruchy węzłów w osiach globalnych, po sześć. */
  ruch: Float64Array;
  /** Siły i momenty, którymi podpory działają na układ, w osiach globalnych, po sześć na węzeł. Poza podporami zero. */
  reakcje: Float64Array;
  /** Siły, którymi węzły działają na końce prętów, w osiach pręta, po dwanaście. */
  konce: Float64Array;
  /** Siły i momenty, którymi łączniki działają na swój węzeł `b`, w osiach globalnych, po sześć na łącznik. */
  laczniki: Float64Array;
  /** Wielomiany: przedział po przedziale, po `NA_PRZEDZIAL` liczb. */
  W: Float64Array;
}

/** Siła, której nic nie może przejąć, choć układ stoi. */
export type Nieprzejete = { co: 'momentWezla'; wezel: number } | { co: 'skrecaniePreta'; pret: number };

export interface Rozwiazanie {
  stany: Stan[];
  /** Numer pierwszego przedziału każdego pręta i liczba wszystkich na końcu. */
  przedzialy: Int32Array;
  nieprzejete: Nieprzejete[];
  /** Największa siła, której zabrakło do równowagi w węzłach, względem największej siły w układzie. Miara zaokrągleń. */
  niedokladnosc: number;
}

/** Przejście stanu przekroju od początku pręta do końca. W drugim rzędzie pręt zachowuje się inaczej, a reszta rachunku zostaje. */
export type PrzejsciePreta = (p: PretModelu, granice: Float64Array, o: ObciazeniePreta | null, stan: Float64Array, W: Float64Array | null, gdzie: number) => void;

const pierwszyRzad: PrzejsciePreta = (p, granice, o, stan, W, gdzie) => przejdz(p.cechy, p.podatnosc, granice, o, stan, W, gdzie);

/** Siła mniejsza od tej części swoich składników jest zerem. */
const ZAOKRAGLENIE = 1e-9;

export function rozwiazUklad({ model, siatka, prety, rozklad, jalowe }: Przygotowany, { przypadki, granice }: RozlozoneObciazenia, przejscie: PrzejsciePreta = pierwszyRzad): Rozwiazanie {
  const { rownanie, podparcie, trzymany, ruchyPretow, przekazania, profil: { n } } = siatka;
  const w6 = 6 * model.wezly.length;
  const przedzialy = new Int32Array(prety.length + 1);
  granice.forEach((g, i) => { przedzialy[i + 1] = przedzialy[i]! + g.length - 1; });
  const nieprzejete: Nieprzejete[] = [];
  const zglos = (x: Nieprzejete) => { if (!nieprzejete.some((y) => JSON.stringify(x) === JSON.stringify(y))) nieprzejete.push(x); };
  let niedokladnosc = 0;

  const [dW, d, q, f, stan] = [new Float64Array(R), new Float64Array(R), new Float64Array(R), new Float64Array(R), new Float64Array(STAN)];
  const bezSil = new Float64Array(R);
  const stany = przypadki.map(({ prety: obciazenia, wezly, ruchPodpor }): Stan => {
    const b = new Float64Array(n);
    for (let i = 0; i < w6; i++) {
      const r = rownanie[i]!;
      if (r < 0) continue;
      b[r]! += wezly[i]!;
      // Sprężyna ciągnie węzeł za swoją podstawą.
      if (ruchPodpor && ruchPodpor[i] !== 0 && podparcie[i] !== Infinity) b[r]! += podparcie[i]! * ruchPodpor[i]!;
    }
    /** Ruch, który narzuca podpora, także przez łącznik. */
    const narzucony = (i: number): number => (ruchPodpor && trzymany[i]! >= 0 ? ruchPodpor[trzymany[i]!]! : 0);
    if (ruchPodpor) {
      for (const { a, b: drugi, sztywnosci } of model.laczniki) {
        for (let k = 0; k < 6; k++) {
          const s = sztywnosci[k]!;
          if (s === 0 || s === Infinity) continue;
          for (const [i, j] of [[6 * a + k, 6 * drugi + k], [6 * drugi + k, 6 * a + k]] as const) if (rownanie[i]! >= 0) b[rownanie[i]!]! += s * narzucony(j);
        }
      }
    }
    const wyjsciowe: (Float64Array | null)[] = [];
    const zapisy: Float64Array[] = [];
    prety.forEach(({ A, B, pelna, kondensacja, globalna }, nr) => {
      const p = model.prety[nr]!;
      const o = obciazenia[nr];
      if (o) {
        const pelne = silyWyjsciowe(p.dziala, pelna, (od) => przejscie(p, granice[nr]!, o, od, null, 0));
        const zapis = new Float64Array(kondensacja.usuniete.length);
        f.set(pelne);
        kondensujSily(kondensacja.usuniete, f, zapis);
        if (kondensacja.luzne.length > 0) {
          const skala = pelne.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
          kondensacja.usuniete.forEach((u, i) => { if (u.przekatna === 0 && Math.abs(zapis[i]!) > 1e-7 * skala) zglos({ co: 'skrecaniePreta', pret: nr }); });
        }
        zPreta(f, A, B, q);
        for (let k = 0; k < R; k++) {
          const r = ruchyPretow[R * nr + k]!;
          if (r >= 0) b[r]! -= q[k]!;
        }
        wyjsciowe[nr] = pelne;
        zapisy[nr] = zapis;
      } else wyjsciowe[nr] = null;
      if (ruchPodpor) {
        for (let k = 0; k < R; k++) {
          const i = 6 * (k < 6 ? p.od : p.do) + (k % 6);
          const v = narzucony(i);
          if (v === 0) continue;
          for (let j = 0; j < R; j++) {
            const r = ruchyPretow[R * nr + j]!;
            if (r >= 0) b[r]! -= globalna[j * R + k]! * v;
          }
        }
      }
    });
    rozwiaz(rozklad, b);

    // Ruchy w osiach węzłów.
    const ruch = new Float64Array(w6);
    for (let i = 0; i < w6; i++) {
      const r = rownanie[i]!;
      ruch[i] = r >= 0 ? b[r]! : narzucony(i);
    }
    const konce = new Float64Array(R * prety.length);
    const W = new Float64Array(przedzialy[prety.length]! * NA_PRZEDZIAL);
    const reszta = wezly.map((v) => -v);
    let najwieksza = wezly.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    /** Największa suma, z której powstała siła. Gdy nic nie obciąża układu i same siły są zerem, to ona mówi, jak duże może być zaokrąglenie. */
    let skladniki = 0;
    prety.forEach(({ A, B, pelna, kondensacja: { usuniete } }, nr) => {
      const p = model.prety[nr]!;
      for (let k = 0; k < 6; k++) {
        dW[k] = ruch[6 * p.od + k]!;
        dW[6 + k] = ruch[6 * p.do + k]!;
      }
      doPreta(dW, A, B, d);
      ruchKoncow(usuniete, d, zapisy[nr] ?? bezSil);
      const pelne = wyjsciowe[nr];
      for (let i = 0; i < R; i++) {
        let s = pelne ? pelne[i]! : 0;
        let modul = Math.abs(s);
        for (let j = 0; j < R; j++) {
          const v = pelna[i * R + j]! * d[j]!;
          s += v;
          modul += Math.abs(v);
        }
        q[i] = s;
        if (modul > skladniki) skladniki = modul;
      }
      // W przegubie siła jest zerem dokładnie, a nie do zaokrąglenia.
      for (const u of usuniete) if (u.sprezyna === 0) q[u.r] = 0;
      konce.set(q, R * nr);
      stanPoczatku(d, q, stan);
      przejscie(p, granice[nr]!, obciazenia[nr] ?? null, stan, W, przedzialy[nr]! * NA_PRZEDZIAL);
      zPreta(q, A, B, f);
      for (let k = 0; k < 6; k++) {
        reszta[6 * p.od + k]! += f[k]!;
        reszta[6 * p.do + k]! += f[6 + k]!;
        najwieksza = Math.max(najwieksza, Math.abs(f[k]!), Math.abs(f[6 + k]!));
      }
    });
    // Przy prawdziwym obciążeniu miarą są siły. Składniki rosną razem ze sztywnością, więc zasłoniłyby właśnie tę utratę dokładności, o którą pytamy.
    if (!wezly.some((v) => v !== 0) && !obciazenia.some((o) => o?.skoki || o?.ciagle)) najwieksza = Math.max(najwieksza, ZAOKRAGLENIE * skladniki);
    for (const { wezel, os, sztywnosc } of jalowe) {
      const moment = sztywnosc * (os[0] * ruch[6 * wezel + 3]! + os[1] * ruch[6 * wezel + 4]! + os[2] * ruch[6 * wezel + 5]!);
      if (Math.abs(moment) > 1e-7 * najwieksza) zglos({ co: 'momentWezla', wezel });
    }
    const wLacznikach = new Float64Array(6 * model.laczniki.length);
    model.laczniki.forEach(({ a, b: drugi, sztywnosci }, l) => {
      for (let k = 0; k < 6; k++) {
        if (sztywnosci[k] === 0 || sztywnosci[k] === Infinity) continue;
        const F = sztywnosci[k]! * (ruch[6 * a + k]! - ruch[6 * drugi + k]!);
        wLacznikach[6 * l + k] = F;
        reszta[6 * drugi + k]! -= F;
        reszta[6 * a + k]! += F;
      }
    });
    for (const { lacznik, k, z, na } of przekazania) {
      wLacznikach[6 * lacznik + k] = z === 6 * model.laczniki[lacznik]!.b + k ? reszta[z]! : -reszta[z]!;
      reszta[na]! += reszta[z]!;
      reszta[z] = 0;
    }
    // Czego brakuje do równowagi węzła, daje podpora. Tam, gdzie jej nie ma, zostaje samo zaokrąglenie.
    for (let i = 0; i < w6; i++) {
      if (podparcie[i]! > 0) continue;
      if (rownanie[i]! >= 0 && najwieksza > 0) niedokladnosc = Math.max(niedokladnosc, Math.abs(reszta[i]!) / najwieksza);
      reszta[i] = 0;
    }
    return {
      ruch: doGlobalnych(model.osieWezlow, ruch), reakcje: doGlobalnych(model.osieWezlow, reszta), konce,
      laczniki: doGlobalnych(model.laczniki.map((l) => model.osieWezlow[l.b]!), wLacznikach), W,
    };
  });
  return { stany, przedzialy, nieprzejete, niedokladnosc };
}

/** Z osi węzłów do globalnych, w miejscu. */
export function doGlobalnych(osie: readonly (Osie | null)[], v: Float64Array): Float64Array {
  osie.forEach((o, w) => {
    if (!o) return;
    for (const p of [6 * w, 6 * w + 3]) {
      const [a, b, c] = [v[p]!, v[p + 1]!, v[p + 2]!];
      for (let j = 0; j < 3; j++) v[p + j] = o[j]! * a + o[3 + j]! * b + o[6 + j]! * c;
    }
  });
  return v;
}
