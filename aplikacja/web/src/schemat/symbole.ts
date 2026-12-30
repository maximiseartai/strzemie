/**
 * Znaki podpór i przegubów z wykładów, jeden zestaw dla schematu, wyboru w danych, galerii i notki. Rysunek zależy od ruchów, które podpora
 * zabiera, a nie od jej nazwy, więc własny zestaw więzi też ma swój znak. Nazwy i źródła: research/19, część 1 i 2.
 */
import { trzyma, type Podpora, type PrzegubBelki } from '@strzemie/silnik';
import { kreskowanie, kreskowanieSciany } from './ksztalty.ts';

/** Części znaku, każda z własnym stylem u tego, kto rysuje. */
export interface Znak {
  /** Bryły i łączniki: obrys, który zasłania to, co za nim. */
  bryly: string;
  /** Mocne kreski: ściana, prowadnica, podłoże. */
  kreski: string;
  /** Mocne kreski przymocowane do belki. Poruszają się razem z nią. */
  naBelce: string;
  /** Cienkie ukośne kreski nieruchomego podłoża. */
  podloze: string;
}

interface Miejsce {
  x: number;
  /** Górna i dolna krawędź belki. */
  yGora: number;
  yDol: number;
  /** Który koniec belki: -1 lewy, 1 prawy, 0 = podpora stoi pod belką w środku. */
  strona: -1 | 0 | 1;
  /** Powiększenie znaku. Belka ma swoje wymiary osobno. */
  skala?: number;
}

const f = (v: number): string => String(Math.round(v * 100) / 100);
const kolo = (x: number, y: number, r: number): string => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0`;
const pion = (x: number, y1: number, y2: number): string => `M${f(x)} ${f(y1)}V${f(y2)}`;
const poziom = (y: number, x1: number, x2: number): string => `M${f(x1)} ${f(y)}H${f(x2)}`;

/** Spirala: podpora hamuje obrót tym mocniej, im większy jest obrót. */
function spirala(x: number, y: number, r: number): string {
  // W małym znaku gęste zwoje zlałyby się w kropkę.
  const zwoje = r < 7 ? 1.25 : 2.25;
  const punkty = Array.from({ length: 41 }, (_, i) => {
    const [kat, promien] = [(i / 40) * zwoje * 2 * Math.PI, r * (0.12 + (0.88 * i) / 40)];
    return `${f(x + promien * Math.cos(kat))} ${f(y + promien * Math.sin(kat))}`;
  });
  return `M${punkty.join('L')}`;
}

/** Na którym końcu belki stoi podpora. */
export const stronaPodpory = (x: number, L: number): -1 | 0 | 1 => (x <= 0 ? -1 : x >= L ? 1 : 0);

export function znakPodpory({ wiezy: w }: Pick<Podpora, 'wiezy'>, { x, yGora, yDol, strona, skala: s = 1 }: Miejsce): Znak {
  const z: Znak = { bryly: '', kreski: '', naBelce: '', podloze: '' };
  const srodek = (yGora + yDol) / 2;
  const ziemia = (y: number, pol: number) => {
    z.kreski += poziom(y, x - pol, x + pol);
    z.podloze += kreskowanie(x - pol + 1 * s, x + pol + 2 * s, y + 0.5, 4 * s, 4 * s);
  };
  const sciana = (xs: number, y1: number, y2: number, dokad: -1 | 1) => {
    z.kreski += pion(xs, y1, y2);
    z.podloze += kreskowanieSciany(xs + dokad, y1 + 1, y2, dokad, 5 * s, 6 * s);
  };

  if (w.obrot === 'zablokowany' && strona !== 0) {
    if (!trzyma(w.wzdluz)) {
      // Koniec belki siedzi w gnieździe i ma w nim luz, więc może się wysunąć.
      const xs = x + strona * 7 * s;
      sciana(xs, yGora - 7 * s, yDol + 7 * s, strona);
      z.kreski += poziom(yGora - 2.5 * s, xs, x - strona * 12 * s) + poziom(yDol + 2.5 * s, xs, x - strona * 12 * s);
    } else if (w.pion !== 'zablokowany') {
      // Dwie równoległe kreski, a między nimi rolki: koniec jeździ w górę i w dół.
      const xs = x + strona * 6 * s;
      z.naBelce += pion(x, yGora - 3 * s, yDol + 3 * s);
      sciana(xs, yGora - 8 * s, yDol + 8 * s, strona);
      const wys = yDol - yGora;
      z.bryly += rolki(wys, s).map((u) => kolo(x + strona * 3 * s, yGora + u * wys, 1.9 * s)).join('');
    } else sciana(x, yGora - 6 * s, yDol + 6 * s, strona);
    if (typeof w.pion === 'object') z.kreski += sprezyna(x, yDol, 13 * s, s);
    return z;
  }
  if (w.obrot === 'zablokowany') {
    if (w.pion === 'wolny') {
      // Trzpień w pionowych prowadnicach.
      z.bryly += `M${f(x - 3.5 * s)} ${f(yDol)}V${f(yDol + 14 * s)}H${f(x + 3.5 * s)}V${f(yDol)}`;
      sciana(x - 6.5 * s, yDol + 4 * s, yDol + 15 * s, -1);
      sciana(x + 6.5 * s, yDol + 4 * s, yDol + 15 * s, 1);
      return z;
    }
    const dol = trzyma(w.wzdluz) ? yDol + 11 * s : yDol + 8 * s;
    z.bryly += `M${f(x - 8 * s)} ${f(yDol)}H${f(x + 8 * s)}V${f(dol)}H${f(x - 8 * s)}Z`;
    if (trzyma(w.wzdluz)) ziemia(dol, 10 * s);
    else {
      z.bryly += kolo(x - 5 * s, dol + 2.4 * s, 2 * s) + kolo(x + 5 * s, dol + 2.4 * s, 2 * s);
      z.kreski += poziom(dol + 5.4 * s, x - 11 * s, x + 11 * s);
    }
    return z;
  }

  if (w.pion === 'zablokowany') {
    z.bryly += `M${f(x)} ${f(yDol + 3.5 * s)}L${f(x + 7 * s)} ${f(yDol + 12.5 * s)}H${f(x - 7 * s)}Z${kolo(x, yDol + 2.2 * s, 2.2 * s)}`;
    if (trzyma(w.wzdluz)) ziemia(yDol + 12.5 * s, 10 * s);
    else z.kreski += poziom(yDol + 16 * s, x - 10 * s, x + 10 * s);
  } else if (typeof w.pion === 'object') {
    z.kreski += sprezyna(x, yDol, 13 * s, s);
    if (trzyma(w.wzdluz)) ziemia(yDol + 13 * s, 10 * s);
    else z.kreski += poziom(yDol + 13 * s, x - 10 * s, x + 10 * s);
  } else if (trzyma(w.wzdluz)) {
    // Sam pręt wzdłuż belki: ani nie podpiera, ani nie hamuje obrotu.
    const k = strona || 1;
    z.kreski += poziom(srodek, x, x + k * 11 * s);
    z.bryly += kolo(x, srodek, 2 * s) + kolo(x + k * 11 * s, srodek, 2 * s);
    z.podloze += kreskowanieSciany(x + k * 14 * s, srodek - 6 * s, srodek + 8 * s, k, 5 * s, 6 * s);
  }
  if (typeof w.obrot === 'object') z.kreski += spirala(x, srodek, Math.min(0.42 * (yDol - yGora), 9 * s));
  return z;
}

/** Miejsca rolek między prowadnicami, jako część wysokości. Na niskiej belce mieszczą się dwie. */
const rolki = (wys: number, s: number): number[] => (wys < 15 * s ? [0.2, 0.8] : [0.12, 0.5, 0.88]);

function sprezyna(x: number, y: number, dl: number, s: number): string {
  const [pol, krok] = [5 * s, (dl - 3 * s) / 6];
  let d = `M${f(x)} ${f(y)}v${f(1.5 * s)}l${f(pol)} ${f(krok / 2)}`;
  for (let i = 0; i < 5; i++) d += `l${f((i % 2 === 0 ? -2 : 2) * pol)} ${f(krok)}`;
  return `${d}l${f(pol)} ${f(krok / 2)}v${f(1.5 * s)}`;
}

/** Przegub na belce. `przerwa` to szczelina między częściami, którą rysuje się w kolorze tła. */
export function znakPrzegubu({ zwalnia: z }: Pick<PrzegubBelki, 'zwalnia'>, { x, yGora, yDol, skala: s = 1 }: Omit<Miejsce, 'strona'>): { przerwa: string; krawedzie: string; bryly: string; kreski: string } {
  const y = (yGora + yDol) / 2;
  const pol = 3 * s;
  const szczelina = {
    przerwa: `M${f(x - pol)} ${f(yGora - 1)}H${f(x + pol)}V${f(yDol + 1)}H${f(x - pol)}Z`,
    krawedzie: pion(x - pol, yGora, yDol) + pion(x + pol, yGora, yDol),
  };
  // Części mijają się w poprzek: dwie równoległe kreski z rolkami.
  if (z.pion) {
    const wys = yDol - yGora;
    return { ...szczelina, krawedzie: '', bryly: rolki(wys, s).map((u) => kolo(x, yGora + u * wys, 1.9 * s)).join(''), kreski: pion(x - pol, yGora - 4 * s, yDol + 4 * s) + pion(x + pol, yGora - 4 * s, yDol + 4 * s) };
  }
  // Prowadnice wzdłuż belki.
  const wzdluz = (dy: number, pol2: number) => poziom(y - dy * s, x - pol2 * s, x + pol2 * s) + poziom(y + dy * s, x - pol2 * s, x + pol2 * s);
  if (!z.obrot) return { ...szczelina, bryly: '', kreski: wzdluz(4, 11) };
  return { ...szczelina, bryly: kolo(x, y, 4 * s), kreski: z.wzdluz ? wzdluz(6.8, 8) : '' };
}
