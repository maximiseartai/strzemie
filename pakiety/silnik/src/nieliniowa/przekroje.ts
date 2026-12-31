/** Zachowanie przekrojów belki w próbie: moment, krzywizna i rozlewanie się płynięcia wzdłuż prętów. */
import type { Model } from '../model.ts';
import { wysokoscUzyteczna, type Strona } from '../sgn/wspolne.ts';
import { odpowiedz, type Odpowiedz } from '../sgu/odpowiedz.ts';
import { PracaTarcz } from '../tarcza/tarcze.ts';
import { mnoznikNosnosci, mnoznikPonadRozpietosc } from '../tarcza/zastepcze.ts';
import type { Tablica } from '../wyniki.ts';
import { galazZarysowana, type Materialy } from './krzywa-mk.ts';
import { noweKrzywizny, type Krzywizny } from './zgodnosc.ts';

/** Punkt prawa przekroju: moment w kNm, krzywizna średnia w 1/m, w rysie w 1/mm. */
interface Wezel {
  M: number;
  srednia: number;
  wRysie: number;
}

/** Zachowanie przekroju przy jednym znaku momentu. Momenty w kNm, bez znaku. */
export interface Przekroj {
  o: Odpowiedz;
  Mcr: number;
  /** Początek płynięcia prętów, nieskończoność gdy nie płyną. */
  My: number;
  /** Największy moment, jaki przekrój uniesie: w rysie albo, gdy jest kruchy, tuż przed nią. */
  nosnosc: number;
  krucha: boolean;
  zbrojonyPoRozciaganej: boolean;
  /** Łamana rosnąca z momentem. Między węzłami interpolujemy liniowo. */
  wezly: Wezel[];
  /** Węzeł w chwili płynięcia. Przyrost krzywizny ponad niego to część plastyczna. */
  plyniecie: Wezel | null;
  /** Zasięg płynięcia prętów w każdą stronę od przekroju, m. */
  zasieg: number;
}

/** Przyrost momentu na odcinku za szczytem, względem nośności. Prawo stacji musi rosnąć, żeby rozwiązanie było jedno. */
const WZROST_ZA_SZCZYTEM = 1e-4;

function przygotujPrzekroj(o: Odpowiedz, d: number): Przekroj {
  const Mcr = o.Mcr / 1e6;
  const zbrojonyPoRozciaganej = o.przekroj.prety.some(({ y }) => y <= o.przekroj.h / 2);
  const krucha = !zbrojonyPoRozciaganej || o.Mu < o.Mcr;
  const kappaCr = o.Mcr / (o.Ec * o.fazaI.I);
  const wezly: Wezel[] = [{ M: 0, srednia: 0, wRysie: 0 }, { M: Mcr, srednia: kappaCr * 1000, wRysie: kappaCr }];
  let plyniecie: Wezel | null = null;
  if (!krucha) {
    const { szczyt } = o.granica!;
    for (const p of galazZarysowana(o)) {
      const M = p.kappa > szczyt.kappa ? szczyt.M * (1 + WZROST_ZA_SZCZYTEM * (p.kappa / szczyt.kappa - 1)) : p.M;
      const wezel = { M: Math.max(M / 1e6, wezly[wezly.length - 1]!.M * (1 + 1e-7)), srednia: p.srednia * 1000, wRysie: p.kappa };
      wezly.push(wezel);
      if (o.plyniecie && !plyniecie && p.kappa >= o.plyniecie.kappa) plyniecie = wezel;
    }
  }
  const ostatni = wezly[wezly.length - 1]!;
  // Dalej przekrój już nie istnieje. Strome prawo tylko trzyma rozwiązanie w ryzach i ujawnia, że nośność jest przekroczona.
  wezly.push({ M: ostatni.M * 1.001, srednia: ostatni.srednia * 2, wRysie: ostatni.wRysie });
  // Przegub plastyczny ma długość 0,5·d + 0,05·z z każdej strony (Mattock 1967, dla obciążenia, które tylko rośnie). Drugi składnik
  // to odcinek, na którym moment przekracza My, i ten wynika już z wykresu momentów. Zestawienie wzorów:
  // Y. Sümer, Acta Physica Polonica A 135 (2019), https://przyrbwn.icm.edu.pl/APP/PDF/135/app135z5p27.pdf
  return { o, Mcr, nosnosc: ostatni.M, krucha, zbrojonyPoRozciaganej, wezly, plyniecie, My: plyniecie?.M ?? Infinity, zasieg: (0.5 * d) / 1000 };
}

function naKrotszymRamieniu(p: Przekroj, razy: number): Przekroj {
  const krocej = (w: Wezel): Wezel => ({ ...w, M: w.M / razy });
  const wezly = p.wezly.map(krocej);

  return { ...p, Mcr: p.Mcr / razy, My: p.My / razy, nosnosc: p.nosnosc / razy, wezly, plyniecie: p.plyniecie && (wezly[p.wezly.indexOf(p.plyniecie)] ?? krocej(p.plyniecie)) };
}

/** Odcinek łamanej, na którym leży `M`. */
function odcinekPrawa({ wezly }: Przekroj, M: number): [Wezel, Wezel] {
  let a = 0;
  let b = wezly.length - 1;
  while (b - a > 1) {
    const s = (a + b) >> 1;
    if (wezly[s]!.M <= M) a = s;
    else b = s;
  }
  return [wezly[a]!, wezly[b]!];
}

export function przygotujPrzekroje(model: Model, materialy: Materialy) {
  const { x, sekcje, sekcjaStacji } = model;
  const n = x.length;
  const gotowe = sekcje.map((): Partial<Record<Strona, Przekroj>> => ({}));
  const praca = PracaTarcz.belki(model);
  const mnoznik = praca && (materialy === 'obliczeniowe' ? mnoznikNosnosci : mnoznikPonadRozpietosc)(model, praca);
  const wTarczach = new Map<string, Przekroj>();

  const w = (stacja: number, M: number): Przekroj => {
    const s = sekcjaStacji[stacja]!;
    const strona: Strona = M < 0 ? 'gora' : 'dol';
    const wBelce = (gotowe[s]![strona] ??= przygotujPrzekroj(
      odpowiedz(model, sekcje[s]!, strona, { rodzaj: materialy }), wysokoscUzyteczna(model, sekcje[s]!, strona),
    ));
    const razy = mnoznik ? mnoznik(stacja, strona) : 1;

    if (razy === 1) return wBelce;
    const klucz = `${s}/${strona}/${razy}`;
    const gotowy = wTarczach.get(klucz) ?? naKrotszymRamieniu(wBelce, razy);
    wTarczach.set(klucz, gotowy);

    return gotowy;
  };
  /**
   * Krzywizna w każdej stacji: część do płynięcia z własnego momentu, a część plastyczna największa z sąsiedztwa,
   * bo płynięcie rozchodzi się wzdłuż prętów na `zasieg`. Bez tego przegub plastyczny miałby długość jednej stacji
   * i belka ciągła łamałaby się, zanim zdąży przekazać moment dalej. Dolne i górne pręty rozlewają płynięcie osobno,
   * więc krzywizna zmienia się z momentem w sposób ciągły także tam, gdzie moment przechodzi przez zero.
   */
  const krzywizny = (M: Tablica, pole: 'srednia' | 'wRysie', { krzywizna, pochodna, dol, gora }: Krzywizny): void => {
    for (const { krzywizna: k, pochodna: d } of [dol, gora]) {
      k.fill(0);
      d.fill(0);
    }
    for (let i = 0; i < n; i++) {
      const p = w(i, M[i]!);
      const modul = Math.abs(M[i]!);
      const [a, b] = odcinekPrawa(p, modul);
      const nachylenie = (b[pole] - a[pole]) / (b.M - a.M);
      // Za końcem prawa krzywizna w rysie już nie rośnie, a średnia rośnie bez końca.
      const kappa = a[pole] + nachylenie * (modul - a.M);
      const plynie = p.plyniecie !== null && modul > p.My;
      krzywizna[i] = (M[i]! < 0 ? -1 : 1) * (plynie ? p.plyniecie![pole] : kappa);
      pochodna[i] = plynie ? 0 : nachylenie;
      if (!plynie) continue;
      const cel = M[i]! < 0 ? gora : dol;
      const nadwyzka = kappa - p.plyniecie![pole];
      for (const krok of [-1, 1]) {
        for (let j = krok < 0 ? i : i + 1; j >= 0 && j < n && Math.abs(x[j]! - x[i]!) <= p.zasieg; j += krok) {
          if (nadwyzka <= cel.krzywizna[j]!) continue;
          cel.krzywizna[j] = nadwyzka;
          cel.pochodna[j] = nachylenie;
          cel.skad[j] = i;
        }
      }
    }
  };
  const bufor = noweKrzywizny(n);
  return {
    w,
    wPrzekroju: (M: Tablica): Tablica => (mnoznik ? M.map((v, i) => v * mnoznik(i, v < 0 ? 'gora' : 'dol')) : M),
    srednie(M: Tablica, wynik: Krzywizny): void {
      krzywizny(M, 'srednia', wynik);
      for (let i = 0; i < n; i++) wynik.krzywizna[i]! += wynik.dol.krzywizna[i]! - wynik.gora.krzywizna[i]!;
    },
    /** Krzywizna w rysie, 1/mm, bez znaku: część do płynięcia i osobno to, co dołożyły płynące pręty. */
    rozdzielone(M: Tablica): { sprezysta: Tablica; wRysie: Record<Strona, Tablica> } {
      krzywizny(M, 'wRysie', bufor);
      return { sprezysta: bufor.krzywizna.map(Math.abs), wRysie: { dol: bufor.dol.krzywizna.slice(), gora: bufor.gora.krzywizna.slice() } };
    },
    /** Krzywizna średnia, która powstała po uplastycznieniu, 1/m, osobno dla prętów dolnych i górnych. */
    plastyczne(M: Tablica): Record<Strona, Tablica> {
      krzywizny(M, 'srednia', bufor);
      return { dol: bufor.dol.krzywizna.slice(), gora: bufor.gora.krzywizna.slice() };
    },
  };
}

export type Przekroje = ReturnType<typeof przygotujPrzekroje>;
