/** Miejsce podpisów na obrazie. Czysta geometria w pikselach, bez kamery i Reacta. */
import type { Zaslonieta } from './kadr.ts';
import type { PoleEtykiety } from './most.ts';
import type { MiejsceEtykiety } from './obciazenia.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export const WYSOKOSC = 22;
/** Od rzeczy, którą podpis opisuje, i od brzegu obrazu. */
const ODSTEP = 6;

export interface Podpis {
  element: number;
  szerokosc: number;
  /** Miejsca z `obciazenia.ts` przeniesione na ekran. */
  miejsca: readonly { x: number; y: number; strona: MiejsceEtykiety['strona'] }[];
  /** Wskazany albo zaznaczony: widać go zawsze, choćby przysunięty do brzegu. */
  aktywny: boolean;
  ukryty: boolean;
  /** Miejsca, których nie wolno zasłonić, na przykład uchwyt przekroju. Pilnują ich tylko podpisy wyniku, bo mogą stanąć dalej. */
  omija?: readonly Prostokat[];
  /** Strzałki sił. Podpis woli ich nie przecinać, ale gdy nie ma gdzie stanąć, zniknięcie byłoby gorsze. */
  woliOminac?: readonly Prostokat[];
}

export type Prostokat = Pick<PoleEtykiety, 'lewa' | 'gora' | 'szerokosc' | 'wysokosc'>;

const nachodza = (a: Prostokat, b: Prostokat): boolean =>
  a.lewa < b.lewa + b.szerokosc + 2 && b.lewa < a.lewa + a.szerokosc + 2 && a.gora < b.gora + b.wysokosc + 2 && b.gora < a.gora + a.wysokosc + 2;

/** Dwa podpisy obok siebie mogą się rozsunąć najwyżej o tyle, żeby każdy nadal stał przy swojej rzeczy. */
const NAJDALEJ = 14;

/**
 * Każdy podpis dostaje pierwsze miejsce, które mieści się w niezasłoniętej części obrazu i jest wolne. Gdy podpisy obok końca belki
 * nachodzą na siebie, rozsuwają się w pionie, bo zniknięcie jednego wyglądałoby jak brak obciążenia.
 */
export function rozstawPodpisy(podpisy: readonly Podpis[], szer: number, wys: number, { lewo = 0, prawo = 0, dol = 0 }: Partial<Zaslonieta> = {}): (PoleEtykiety | null)[] {
  const [xOd, xDo, yDo] = [lewo, szer - prawo, wys - dol];
  const zajete: PoleEtykiety[] = [];
  const wynik: (PoleEtykiety | null)[] = podpisy.map(() => null);
  const kolejno = podpisy.map((_, i) => i).sort((a, b) => Number(wymagane(podpisy[b], 'podpis').aktywny) - Number(wymagane(podpisy[a], 'podpis').aktywny) || a - b);
  for (const i of kolejno) {
    const { element, szerokosc, miejsca, aktywny, ukryty, omija = [], woliOminac = [] } = wymagane(podpisy[i], 'podpis');
    if (ukryty && !aktywny) continue;
    const srodek = miejsca.reduce((s, m) => s + m.x, 0) / miejsca.length;
    const pola = miejsca.flatMap(({ x, y, strona }) => {
      const lewa = strona === 'obok' ? (x >= srodek ? x + ODSTEP : x - ODSTEP - szerokosc) : x - szerokosc / 2;
      const gora = strona === 'nad' ? y - WYSOKOSC - ODSTEP : strona === 'pod' ? y + ODSTEP : y - WYSOKOSC / 2;
      const przesuniecia = strona === 'obok' ? [0, NAJDALEJ / 2, -NAJDALEJ / 2, NAJDALEJ, -NAJDALEJ] : [0];
      return przesuniecia.map((d) => ({ element, lewa, gora: gora + d, szerokosc, wysokosc: WYSOKOSC }));
    });
    const wObrazie = (p: Prostokat) => p.lewa >= xOd + 2 && p.lewa + szerokosc <= xDo - 2 && p.gora >= 2 && p.gora + WYSOKOSC <= yDo - 2;
    const wolne = pola.filter((p) => wObrazie(p) && !zajete.some((z) => nachodza(p, z)) && !omija.some((z) => nachodza(p, z)));
    let pole = wolne.find((p) => !woliOminac.some((z) => nachodza(p, z))) ?? wolne[0];
    if (!pole && aktywny) {
      const p = wymagane(pola[0], 'pole');
      pole = { ...p, lewa: Math.min(Math.max(p.lewa, xOd + 4), xDo - szerokosc - 4), gora: Math.min(Math.max(p.gora, 4), yDo - WYSOKOSC - 4) };
    }
    if (!pole) continue;
    zajete.push(pole);
    wynik[i] = pole;
  }
  return wynik;
}
