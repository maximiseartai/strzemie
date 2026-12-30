/**
 * Zdejmowanie więzi i stany jednostkowe: klocki metody sił. Zdjęta więź zostawia po sobie niewiadomą X, a `obciazenieWiezi` stawia
 * w jej miejscu X = 1. Czy układ podstawowy stoi, mówi `policzUklad`, a współczynniki δ liczy `pracaWirtualna`.
 */
import type { Wiez } from '@strzemie/silnik';
import { osiePodpory, osiePreta, wiersz, type Osie, type Wektor } from './osie.ts';
import { RUCHY, RUCHY_PRETA, type ObciazenieUkladu, type Ruch, type RuchPreta, type Uklad } from './schemat.ts';

export type WiezUkladu =
  /** X to reakcja, dodatnia w stronę dodatniej osi. */
  | { co: 'podpora'; wezel: string; ruch: Ruch }
  /** X to siła przekrojowa na końcu pręta, ze znakiem jak na wykresie: N, V, M, T, V w bok albo M w bok. */
  | { co: 'koniec'; pret: string; koniec: 'od' | 'do'; ruch: RuchPreta }
  /** X to siła działająca na węzeł `b` łącznika. */
  | { co: 'lacznik'; lacznik: string; ruch: Ruch };

export function zdejmijWiez(uklad: Uklad, w: WiezUkladu): Uklad {
  const pusc = <T extends object>(wiezy: T): T => ({ ...wiezy, [w.ruch]: 'wolny' satisfies Wiez });
  switch (w.co) {
    case 'podpora': return { ...uklad, wezly: uklad.wezly.map((q) => (q.id === w.wezel && q.podpora ? { ...q, podpora: { ...q.podpora, wiezy: pusc(q.podpora.wiezy) } } : q)) };
    case 'koniec': {
      const pole = w.koniec === 'od' ? 'koniecOd' : 'koniecDo';
      return { ...uklad, prety: uklad.prety.map((p) => (p.id === w.pret ? { ...p, [pole]: pusc(p[pole] ?? {}) } : p)) };
    }
    case 'lacznik': return { ...uklad, laczniki: (uklad.laczniki ?? []).map((l) => (l.id === w.lacznik ? { ...l, wiezy: pusc(l.wiezy) } : l)) };
    default: return w satisfies never;
  }
}

/** Kąty, które opisują dany kierunek siły. Odwrotność `kierunekSily`. */
export function katyKierunku([x, y, z]: Wektor): { kat: number; pochylenie: number } {
  const stopnie = (rad: number) => (rad * 180) / Math.PI;
  const poprzek = Math.hypot(y, z);
  // Wprost wzdłuż x kąt wokół tej osi nie ma znaczenia.
  return poprzek < 1e-12 ? { kat: 0, pochylenie: 90 * Math.sign(x) } : { kat: stopnie(Math.atan2(z, -y)), pochylenie: stopnie(Math.atan2(x, poprzek)) };
}

type Wspolne = { id: string; przypadek: string };

/** Siła albo moment o wartości `ile` w węźle, wzdłuż osi `v`, prawoskrętnie. */
const wWezle = (wspolne: Wspolne, wezel: string, v: Wektor, moment: boolean, ile: number): ObciazenieUkladu => (moment
  // Dodatni moment w dokumencie kręci zgodnie z zegarem, czyli przeciwnie do osi z i y.
  ? { ...wspolne, rodzaj: 'momentWezla', wezel, M: ile, ...katyKierunku([v[0], v[2], -v[1]]) } satisfies ObciazenieUkladu
  : { ...wspolne, rodzaj: 'silaWezla', wezel, P: ile, ...katyKierunku(v) } satisfies ObciazenieUkladu);

const osWezla = (osie: Osie | null, k: number): Wektor => (osie ? wiersz(osie, (k % 3) as 0 | 1 | 2) : [Number(k % 3 === 0), Number(k % 3 === 1), Number(k % 3 === 2)]);

/** Obciążenie, które w układzie bez tej więzi zastępuje jej siłę X = 1. */
export function obciazenieWiezi(uklad: Uklad, w: WiezUkladu, przypadek: string): ObciazenieUkladu[] {
  const wspolne = (co: string): Wspolne => ({ id: `${przypadek}-${co}`, przypadek });
  const wezel = (id: string) => uklad.wezly.find((q) => q.id === id)!;
  switch (w.co) {
    case 'podpora': {
      const k = RUCHY.indexOf(w.ruch);
      return [wWezle(wspolne('X'), w.wezel, osWezla(osiePodpory(wezel(w.wezel).podpora ?? {}), k), k > 2, 1)];
    }
    case 'lacznik': {
      const l = (uklad.laczniki ?? []).find((q) => q.id === w.lacznik)!;
      const k = RUCHY.indexOf(w.ruch);
      const os = osWezla(osiePodpory(wezel(l.b).podpora ?? {}), k);
      return [wWezle(wspolne('b'), l.b, os, k > 2, 1), wWezle(wspolne('a'), l.a, os, k > 2, -1)];
    }
    case 'koniec': {
      const p = uklad.prety.find((q) => q.id === w.pret)!;
      const { L, osie } = osiePreta(wezel(p.od), wezel(p.do), p.obrot);
      const k = RUCHY_PRETA.indexOf(w.ruch);
      const start = w.koniec === 'od';
      const s = start ? 1 : -1;
      const naPrecie = { ...wspolne('pret'), prety: [p.id], x: start ? 0 : L };
      const skupione = ((): ObciazenieUkladu => {
        switch (w.ruch) {
          case 'wzdluz': return { ...naPrecie, rodzaj: 'sila', wzgledem: 'preta', pochylenie: 90, P: -s };
          case 'pion': return { ...naPrecie, rodzaj: 'sila', wzgledem: 'preta', P: -s };
          case 'bok': return { ...naPrecie, rodzaj: 'sila', wzgledem: 'preta', kat: 90, P: -s };
          case 'skret': return { ...naPrecie, rodzaj: 'skrecajacy', T: -s };
          case 'obrot': return { ...naPrecie, rodzaj: 'moment', wzgledem: 'preta', M: s };
          case 'obrotWBok': return { ...naPrecie, rodzaj: 'moment', wzgledem: 'preta', kat: 90, M: s };
          default: return w satisfies never;
        }
      })();
      // Na przekroju dodatnim V działa przeciwnie do osi y, a pozostałe siły zgodnie z osiami.
      const naWezel = s * (w.ruch === 'pion' ? -1 : 1);
      return [skupione, wWezle(wspolne('wezel'), start ? p.od : p.do, osWezla(osie, k), k > 2, naWezel)];
    }
    default: return w satisfies never;
  }
}
