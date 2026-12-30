/**
 * Cztery modele ścinania na tych samych belkach, wzór na wzór, bez reszty próby. Z tego porównania wynika wybór w
 * pakiety/silnik/src/nieliniowa/scinanie.ts. Żadna stała nie jest dopasowana do tych danych.
 *
 * Te belki posłużyły do wyboru, więc ich statystyki nie są niezależnym potwierdzeniem. Dlatego wybór jest powtórzony na połowach:
 * serie podzielone na dwie części, model wybrany na jednej i oceniony na drugiej.
 */
import { modelSredni } from '../../pakiety/silnik/src/sgu/kratownica.ts';
import { nosnoscScinania } from '../../pakiety/silnik/src/sgn/scinanie.ts';
import { nosnoscBetonu, poleSciskane, type PrzekrojScinany } from '../../pakiety/silnik/src/nieliniowa/scinanie.ts';
import { belkaZginana, kruszywo, wysokosc, type Badanie } from './belki.ts';
import { statystyka, type Statystyka } from './statystyka.ts';

const przekroj = (w: Badanie): PrzekrojScinany => ({
  bw: w.b, h: wysokosc(w), d: w.d!, As: w.As, fy: w.fy, Es: 200_000, fcm: w.fc_walec, kruszywo: kruszywo(w),
  strzemiona: w.Asw && w.s && w.fyw ? (w.Asw / w.s) * w.fyw : 0, rozstaw: w.s ?? Infinity,
});

/** Największe V, przy którym siła nie przekracza nośności liczonej dla tej samej siły. */
function rozwiaz(nosnosc: (V: number) => number): number {
  let [a, b] = [0, 1e8];
  for (let i = 0; i < 80; i++) {
    const srodek = (a + b) / 2;
    if (nosnosc(srodek) > srodek) a = srodek;
    else b = srodek;
  }
  return a;
}

/** Ramię momentu w przekroju krytycznym, w odległości d od siły. */
const ramieMomentu = (w: Badanie): number => Math.max(w.schemat.a_mm! - w.d!, w.d!);

function ec2(w: Badanie): number {
  const model = modelSredni(belkaZginana(w));
  return nosnoscScinania(model, model.sekcje[0]!, { VEd: 0, MEd: 1, TEd: 0 }).VRd * 1e3;
}

function smcft(w: Badanie): number {
  const p = przekroj(w);
  return rozwiaz((V) => {
    const { Vc, Vs, Vmax } = poleSciskane(p, V, V * ramieMomentu(w));
    return Math.min(Vc + Vs, Vmax);
  });
}

/** EN 1992-1-1:2023, (8.20) i (8.27) do (8.30), bez strzemion. */
function beton2023({ bw, d, As, fy, fcm, kruszywo: ziarno }: PrzekrojScinany, acs: number): number {
  const ddg = Math.min(40, 16 + ziarno * Math.min(1, 60 / fcm) ** 2);
  const av = acs < 4 * d ? Math.sqrt((acs / 4) * d) : d;
  return Math.max(0.66 * Math.cbrt(((100 * As) / (bw * d)) * fcm * (ddg / av)), 11 * Math.sqrt((fcm / fy) * (ddg / d))) * bw * 0.9 * d;
}

/** Model z programu: średnia trzech wzorów bez strzemion, a ze strzemionami SMCFT, ale nie mniej niż bez nich. */
function zProgramu(w: Badanie): number {
  const p = przekroj(w);
  const beton = rozwiaz((V) => nosnoscBetonu(p, V, V * ramieMomentu(w)));
  return p.strzemiona === 0 ? beton : Math.max(beton, smcft(w));
}

/** EN 1992-1-1:2023: (8.27) bez strzemion, a ze strzemionami (8.42), (8.44) i (8.45) z najlepszym cot θ od 1 do 2,5. */
function ec2023(w: Badanie): number {
  const p = przekroj(w);
  const beton = beton2023(p, ramieMomentu(w));
  if (p.strzemiona === 0) return beton;
  const z = 0.9 * p.d;
  let najlepsza = beton;
  for (let cot = 1; cot <= 2.5; cot += 0.02) {
    const pasma = rozwiaz((V) => {
      const epsX = ((V * ramieMomentu(w)) / z + (V * cot) / 2) / (2 * p.Es * p.As);
      const nu = Math.min(1, 1 / (1 + 110 * (epsX + (epsX + 0.001) * cot * cot)));
      return (nu * p.fcm * p.bw * z) / (cot + 1 / cot);
    });
    najlepsza = Math.max(najlepsza, Math.min(p.strzemiona * z * cot, pasma));
  }
  return najlepsza;
}

const MODELE = [
  { id: 'ec2', nazwa: 'EN 1992-1-1:2004 ze współczynnikami 1', policz: ec2 },
  { id: 'smcft', nazwa: 'SMCFT, Bentz, Vecchio, Collins 2006', policz: smcft },
  { id: 'ec2023', nazwa: 'EN 1992-1-1:2023 ze współczynnikami 1', policz: ec2023 },
  { id: 'program', nazwa: 'Model z programu: średnia trzech wzorów, a ze strzemionami SMCFT', policz: zProgramu },
] as const;
type IdModelu = (typeof MODELE)[number]['id'];

export interface PorownanieModeli {
  grupa: string;
  wybrany: IdModelu;
  modele: { id: IdModelu; nazwa: string; wszystkie: Statystyka; polowaA: Statystyka; polowaB: Statystyka }[];
  /** Model wybrany na jednej połowie serii i jego wynik na drugiej, której wybór nie widział. */
  sprawdzenieKrzyzowe: { wybranyNa: 'A' | 'B'; model: IdModelu; naDrugiej: Statystyka }[];
}

/** Średni błąd kwadratowy względem 1: karze i przesunięcie średniej, i rozrzut. */
const blad = (s: Statystyka): number => (s.srednia - 1) ** 2 + (s.srednia * s.zmiennosc) ** 2;

export function porownajModele(grupa: string, belki: readonly Badanie[]): PorownanieModeli {
  // Belki jednej serii są prawie bliźniacze, więc na połowy dzielimy serie, nie belki.
  const serie = [...new Set(belki.map((w) => w.seria))].sort();
  const wA = belki.map((w) => serie.indexOf(w.seria) % 2 === 0);
  const modele = MODELE.map(({ id, nazwa, policz }) => {
    const stosunki = belki.map((w) => (w.Vu! * 1e3) / policz(w));
    return {
      id, nazwa, wszystkie: statystyka(stosunki),
      polowaA: statystyka(stosunki.filter((_, i) => wA[i])), polowaB: statystyka(stosunki.filter((_, i) => !wA[i])),
    };
  });
  type Pole = 'wszystkie' | 'polowaA' | 'polowaB';
  const najlepszy = (pole: Pole) => modele.reduce((m, k) => (blad(k[pole]) < blad(m[pole]) ? k : m));
  return {
    grupa, wybrany: najlepszy('wszystkie').id, modele,
    sprawdzenieKrzyzowe: [
      { wybranyNa: 'A', model: najlepszy('polowaA').id, naDrugiej: najlepszy('polowaA').polowaB },
      { wybranyNa: 'B', model: najlepszy('polowaB').id, naDrugiej: najlepszy('polowaB').polowaA },
    ],
  };
}
