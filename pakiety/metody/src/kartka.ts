/**
 * Umowa znaków z kartki: x w prawo, y w dół, obroty i momenty zgodnie z zegarem. Silnik ma y w górę i liczy prawoskrętnie, więc całe
 * przeliczenie jest tutaj, a metoda przemieszczeń pracuje już tylko na tym, co student ma na rysunku.
 */
import { macierzPreta, osiePodpory, przejdz, silyWyjsciowe, wiersz, type Model, type ObciazeniePreta, type Policzony, type PretModelu, type Uklad } from '@strzemie/uklady';

export type Plaski = readonly [x: number, y: number];
/** Dwie siły i moment, na przykład to, czym węzeł działa na koniec pręta. */
export type Sily = readonly [X: number, Y: number, M: number];

export const iloczyn2 = (a: Plaski, b: Plaski): number => a[0] * b[0] + a[1] * b[1];
export const suma2 = (a: Plaski, b: Plaski): Plaski => [a[0] + b[0], a[1] + b[1]];
export const razy2 = (a: Plaski, k: number): Plaski => [a[0] * k, a[1] * k];
export const dodajSily = (a: Sily, b: Sily): Sily => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** Kierunek wzdłuż pręta i poprzek, obrócony o 90° zgodnie z zegarem. W ryglu narysowanym w prawo poprzek jest w dół. */
export interface OsieKartki { wzdluz: Plaski; poprzek: Plaski }
export function osiePretaKartki({ osie }: Pick<PretModelu, 'osie'>): OsieKartki {
  const wzdluz: Plaski = [osie[0]!, -osie[1]!];
  return { wzdluz, poprzek: [-wzdluz[1], wzdluz[0]] };
}

export const miejsce = ({ wezly }: Pick<Model, 'wezly'>, w: number): Plaski => [wezly[w]!.x, -wezly[w]!.y];

/** Ruchy, które może trzymać podpora: w prawo, w dół i obrót, a przy podporze pod kątem wzdłuż jej własnych osi. */
export const RUCHY_KARTKI = ['x', 'y', 'wokolZ'] as const;
export type RuchKartki = (typeof RUCHY_KARTKI)[number];
/** Znak, z którym ruch z dokumentu wchodzi na kartkę. */
export const ZNAK_RUCHU: Record<RuchKartki, 1 | -1> = { x: 1, y: -1, wokolZ: -1 };

/** Kierunek przesunięcia, które trzyma podpora w tym węźle. */
export function kierunekPodpory(uklad: Uklad, w: number, ruch: 'x' | 'y'): Plaski {
  const osie = osiePodpory(uklad.wezly[w]!.podpora ?? {});
  if (!osie) return ruch === 'x' ? [1, 0] : [0, 1];
  const [x, y] = wiersz(osie, ruch === 'x' ? 0 : 1);
  return ruch === 'x' ? [x, -y] : [-x, y];
}

/** Osiem liczb silnika dla obu końców pręta zamienione na dwa zestawy sił z kartki. */
function naKartke({ osie }: PretModelu, f: Float64Array): { od: Sily; do: Sily } {
  const koniec = (i: number): Sily => {
    const os = (k: number, od: number) => osie[k]! * f[od]! + osie[3 + k]! * f[od + 1]! + osie[6 + k]! * f[od + 2]!;
    return [os(0, i), -os(1, i), -os(2, i + 3)];
  };
  return { od: koniec(0), do: koniec(6) };
}

/** Siły, którymi oba węzły trzymają pręt utwierdzony na końcach pod tym, co na nim leży. */
export function silyUtwierdzonego(p: PretModelu, granice: Float64Array, o: ObciazeniePreta | null): { od: Sily; do: Sily } {
  if (!o) return { od: [0, 0, 0], do: [0, 0, 0] };
  const { L, cechy, podatnosc, dziala } = p;
  return naKartke(p, silyWyjsciowe(dziala, macierzPreta(L, cechy.EA, cechy.GJ, podatnosc, dziala), (stan) => przejdz(cechy, podatnosc, granice, o, stan, null, 0)));
}

/** Siły w węźle od przypadku `c`, w osiach kartki. */
export function silyWezla({ model, obciazenia }: Policzony, c: number, w: number): Sily {
  const t = obciazenia.przypadki[c]!.wezly;
  const osie = model.osieWezlow[w];
  const os = (k: number, od: number): number => (osie ? osie[k]! * t[od]! + osie[3 + k]! * t[od + 1]! + osie[6 + k]! * t[od + 2]! : t[od + k]!);
  return [os(0, 6 * w), -os(1, 6 * w), -os(2, 6 * w + 3)];
}

/** Wypadkowa kawałka obciążenia na pręcie: skupiona albo rozłożona, zebrana w swoim środku. */
export interface Wypadkowa { x: number; sila: Plaski; moment: number; rozlozone: boolean }

export function wypadkowePreta(p: PretModelu, granice: Float64Array, o: ObciazeniePreta | null): Wypadkowa[] {
  if (!o) return [];
  const { osie } = p;
  const wektor = (s: ArrayLike<number>, i: number): Sily => {
    const os = (k: number, a: number, b: number, c: number) => osie[k]! * a + osie[3 + k]! * b + osie[6 + k]! * c;
    return [os(0, s[i]!, -s[i + 1]!, s[i + 2]!), -os(1, s[i]!, -s[i + 1]!, s[i + 2]!), -os(2, s[i + 3]!, -s[i + 4]!, -s[i + 5]!)];
  };
  const wynik: Wypadkowa[] = [];
  const { skoki, ciagle } = o;
  if (skoki) granice.forEach((x, j) => { const [X, Y, M] = wektor(skoki, 6 * j); if (X !== 0 || Y !== 0 || M !== 0) wynik.push({ x, sila: [X, Y], moment: M, rozlozone: false }); });
  if (ciagle) {
    // Położenie wypadkowej wyznacza część poprzeczna, bo podłużna działa wzdłuż tej samej prostej.
    const { poprzek } = osiePretaKartki(p);
    let [F, S, M, bezwzglednie]: [Plaski, number, number, number] = [[0, 0], 0, 0, 0];
    for (let j = 0; j < granice.length - 1; j++) {
      const [x, h] = [granice[j]!, granice[j + 1]! - granice[j]!];
      // Na początku przedziału stoi wartość, a dalej jej przyrost na metr.
      const [a, b] = [wektor(ciagle, 12 * j), wektor(ciagle, 12 * j + 6)];
      const [q, dq] = [iloczyn2([a[0], a[1]], poprzek), iloczyn2([b[0], b[1]], poprzek)];
      F = [F[0] + h * (a[0] + (b[0] * h) / 2), F[1] + h * (a[1] + (b[1] * h) / 2)];
      S += h * (x * q + ((x * dq + q) * h) / 2 + (dq * h * h) / 3);
      M += h * (a[2] + (b[2] * h) / 2);
      bezwzglednie += h * (Math.abs(q) + (Math.abs(dq) * h) / 2);
    }
    const Q = iloczyn2(F, poprzek);
    // Obciążenia przeciwne, które się znoszą, to sama para sił.
    const para = Math.abs(Q) <= 1e-9 * bezwzglednie;
    if (F[0] !== 0 || F[1] !== 0 || M !== 0 || S !== 0) wynik.push({ x: para ? p.L / 2 : S / Q, sila: F, moment: para ? M + S : M, rozlozone: true });
  }
  return wynik;
}
