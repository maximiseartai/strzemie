/** Obciążenia na rysunku układu: strzałki, pasma i łuki, zawsze po tej stronie, z której działają. */
import { kierunekSily, type ObciazenieUkladu, type Uklad } from '@strzemie/uklady';
import { grot, luk } from '../../schemat/ksztalty.ts';
import { doPunktu, lamana, pretNaEkranie, punktPreta, type PretNaEkranie, type Punkt, type Rzut } from './geometria.ts';
import { przyPunkcie, WZDLUZ_PASMA, type Odcinek, type PodpisDoRozstawienia } from './podpisy.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export interface RysunekObciazenia {
  id: string;
  linie: string;
  groty: string;
  pole: string;
  trzon: Odcinek | null;
  podpis: PodpisDoRozstawienia | null;
}

const STRZALKA = 46;

const PASMO = 26;

const CO_ILE = 20;

const MIEJSCE_NA_PODPIS = 20;

const PIETRO = PASMO + MIEJSCE_NA_PODPIS;

const NAD_PASMAMI = 24;

/** Kierunek siły na ekranie, razem ze znakiem wartości. */
function naEkranie(o: Extract<ObciazenieUkladu, { rodzaj: 'sila' | 'liniowe' | 'silaWezla' }>, p: PretNaEkranie | null, znak: number): Punkt {
  if ('wzgledem' in o && o.wzgledem === 'preta' && p) {
    const f = ((o.pochylenie ?? 0) * Math.PI) / 180;
    const wDol = Math.cos(f) * (Math.abs(o.kat ?? 0) > 90 ? -1 : 1);

    return [znak * (p.dol[0] * wDol + p.wzdluz[0] * Math.sin(f)), znak * (p.dol[1] * wDol + p.wzdluz[1] * Math.sin(f))];
  }

  const [x, y] = kierunekSily(o);

  return [znak * x, -znak * y];
}

/** Ciąg prętów obciążenia, po którym liczy się jego `x`. */
function* kawalki(uklad: Uklad, prety: readonly string[], rzut: Rzut): Generator<{ p: PretNaEkranie; od: number }> {
  let od = 0;

  for (const id of prety) {
    const p = pretNaEkranie(uklad, uklad.prety.findIndex((q) => q.id === id), rzut);
    yield { p, od };
    od += p.L;
  }
}

/** Ile pasm leży już pod tym obciążeniem na tych samych prętach. Pasma stoją jedno na drugim, a nie jedno w drugim. */
export const pietroPasma = (o: ObciazenieUkladu, poprzednie: readonly ObciazenieUkladu[]): number => (o.rodzaj !== 'liniowe' ? 0 : poprzednie.filter((q) => q.rodzaj === 'liniowe'
  && q.prety.some((p) => o.prety.includes(p)) && q.x1 < o.x2 && o.x1 < q.x2 && (q.kat ?? 0) === (o.kat ?? 0) && (q.pochylenie ?? 0) === (o.pochylenie ?? 0)).length);

const wTymSamymKierunku = (a: { kat?: number | undefined; pochylenie?: number | undefined }, b: typeof a): boolean => (a.kat ?? 0) === (b.kat ?? 0) && (a.pochylenie ?? 0) === (b.pochylenie ?? 0);

export function ilePasmPodSila(uklad: Uklad, o: ObciazenieUkladu, wszystkie: readonly ObciazenieUkladu[]): number {
  if (o.rodzaj !== 'sila' && o.rodzaj !== 'silaWezla') return 0;
  const prety = o.rodzaj === 'sila' ? o.prety : uklad.prety.filter((p) => p.od === o.wezel || p.do === o.wezel).map((p) => p.id);

  return Math.max(0, ...wszystkie.flatMap((q, i) => (q.rodzaj === 'liniowe' && wTymSamymKierunku(q, o) && q.prety.some((p) => prety.includes(p)) && (o.rodzaj === 'silaWezla' || (q.x1 <= o.x && o.x <= q.x2))
    ? [pietroPasma(q, wszystkie.slice(0, i)) + 1] : [])));
}

const dlugoscSily = (pasm: number): number => (pasm === 0 ? STRZALKA : pasm * PIETRO + NAD_PASMAMI);

export const wysokoscPieter = (uklad: Uklad): number => Math.max(0, ...uklad.obciazenia.map((o, i) =>
  Math.max(PIETRO * pietroPasma(o, uklad.obciazenia.slice(0, i)), dlugoscSily(ilePasmPodSila(uklad, o, uklad.obciazenia)) - STRZALKA)));

export function rysunekObciazenia(uklad: Uklad, o: ObciazenieUkladu, rzut: Rzut, zapis: (v: number, jednostka: string) => string, pasmPodSpodem = 0): RysunekObciazenia | null {
  const wynik: RysunekObciazenia = { id: o.id, linie: '', groty: '', pole: '', trzon: null, podpis: null };

  const strzalka = ([x, y]: Punkt, [dx, dy]: Punkt, dl: number, tekst: string) => {
    const koniec: Punkt = [x - dx * 4, y - dy * 4];
    const start: Punkt = [x - dx * dl, y - dy * dl];
    wynik.linie += lamana([start, [koniec[0] - dx * 7, koniec[1] - dy * 7]]);
    wynik.groty += grot(koniec[0], koniec[1], dx, dy, 10);
    wynik.trzon = [start, koniec];
    // Napis stoi obok pionowej strzałki albo nad poziomą, więc rysunek nie rośnie przez niego na boki.
    const pionowa = Math.abs(dy) > 0.7;
    wynik.podpis = { podpis: pionowa ? { x: start[0] + 7, y: start[1] + (dy > 0 ? 10 : -2), tekst, kotwica: 'start' } : { x: start[0] - 12 * dx, y: start[1] - 7, tekst, kotwica: dx > 0 ? 'start' : 'end' }, kierunek: [-dx, -dy] };
  };

  const moment = ([x, y]: Punkt, M: number) => {
    const zegar = M > 0;
    const l = zegar ? luk(x, y, 17, 17, 150, 390, 9) : luk(x, y, 17, 17, 30, -210, 9);
    wynik.linie += l.linia;
    wynik.groty += l.grot;
    wynik.podpis = { podpis: { x: x + 20, y: y - 16, tekst: zapis(Math.abs(M), 'kNm'), kotwica: 'start' }, kierunek: [1, -1] };
  };

  switch (o.rodzaj) {
    case 'silaWezla': {
      const w = wymagane(uklad.wezly.find((q) => q.id === o.wezel), 'węzeł');
      strzalka(rzut.px(w.x, w.y), naEkranie(o, null, Math.sign(o.P) || 1), dlugoscSily(pasmPodSpodem), zapis(Math.abs(o.P), 'kN'));

      return wynik;
    }

    case 'momentWezla': {
      const w = wymagane(uklad.wezly.find((q) => q.id === o.wezel), 'węzeł');
      moment(rzut.px(w.x, w.y), o.M);

      return wynik;
    }

    case 'sila':
    case 'moment': {
      const k = [...kawalki(uklad, o.prety, rzut)].findLast((q) => o.x >= q.od - 1e-9);

      if (!k) return null;
      const punkt = punktPreta(k.p, Math.min(o.x - k.od, k.p.L));

      if (o.rodzaj === 'moment') moment(punkt, o.M);
      else strzalka(punkt, naEkranie(o, k.p, Math.sign(o.P) || 1), dlugoscSily(pasmPodSpodem), zapis(Math.abs(o.P), 'kN'));

      return wynik;
    }

    case 'liniowe': {
      const naj = Math.max(Math.abs(o.q1), Math.abs(o.q2));

      if (naj === 0) return null;
      const q = (x: number) => (o.x2 === o.x1 ? o.q1 : o.q1 + ((o.q2 - o.q1) * (x - o.x1)) / (o.x2 - o.x1));

      for (const { p, od } of kawalki(uklad, o.prety, rzut)) {
        const [a, b] = [Math.max(o.x1, od), Math.min(o.x2, od + p.L)];

        if (b - a < 1e-6) continue;
        const d = naEkranie(o, p, Math.sign(o.q1 + o.q2) || 1);
        const wzdluz = Math.abs(d[0] * p.wzdluz[0] + d[1] * p.wzdluz[1]) > 0.98;
        const wys = (x: number) => (PASMO * q(x)) / naj * (Math.sign(o.q1 + o.q2) || 1);

        const brzeg = (x: number, h: number): Punkt => {
          // Obciążenie wzdłuż pręta rysuje się obok niego, bo na nim nie byłoby go widać.
          const [x0, y0] = punktPreta(p, x - od, wzdluz ? -8 : 0);
          const od0 = 4 + pasmPodSpodem * PIETRO + h;

          return wzdluz ? [x0, y0] : [x0 - d[0] * od0, y0 - d[1] * od0];
        };

        const ile = Math.max(1, Math.round(((b - a) * rzut.skala) / CO_ILE));

        if (!wzdluz) wynik.pole += `M${[brzeg(a, 0), brzeg(a, wys(a)), brzeg(b, wys(b)), brzeg(b, 0)].map(doPunktu).join('L')}Z`;

        for (let i = 0; i <= ile; i++) {
          const x = a + ((b - a) * i) / ile;
          const h = wys(x);

          if (Math.abs(h) < 7) continue;
          const k = brzeg(x, 0);

          if (!wzdluz) wynik.linie += lamana([brzeg(x, h), [k[0] - d[0] * 4, k[1] - d[1] * 4]]);
          wynik.groty += grot(k[0], k[1], d[0] * Math.sign(h), d[1] * Math.sign(h), 6);
        }

        if (!wynik.podpis) {
          const s = (a + b) / 2;
          const rowne = Math.abs(o.q1 - o.q2) < 1e-9;
          wynik.podpis = {
            podpis: przyPunkcie(brzeg(s, wys(s)), [-d[0], -d[1]], rowne ? zapis(Math.abs(o.q1), 'kN/m') : `${zapis(Math.abs(o.q1), '').trim()} do ${zapis(Math.abs(o.q2), 'kN/m')}`, 5), kierunek: [-d[0], -d[1]], przesuniecia: wzdluz ? undefined : WZDLUZ_PASMA,
          };
        }
      }

      return wynik;
    }

    case 'osiadanie': {
      const w = wymagane(uklad.wezly.find((q) => q.id === o.wezel), 'węzeł');
      const [x, y] = rzut.px(w.x, w.y);
      const [dx, dy] = [o.ruch.x ?? 0, -(o.ruch.y ?? 0)];
      const d = Math.hypot(dx, dy);
      const teksty = [...(d > 0 ? [zapis(d, 'mm')] : []), ...(o.ruch.wokolZ ? [zapis(Math.abs(o.ruch.wokolZ), 'mrad')] : [])];

      if (teksty.length === 0) return null;
      const [ux, uy] = d > 0 ? [dx / d, dy / d] : [0, 1];
      // Pod znakiem podpory, żeby strzałka nie zniknęła w kreskowaniu.
      const start: Punkt = [x + 26 + ux * 4, y + 6 + uy * 4];

      if (d > 0) {
        const koniec: Punkt = [start[0] + ux * 26, start[1] + uy * 26];
        wynik.linie += lamana([start, [koniec[0] - ux * 7, koniec[1] - uy * 7]]);
        wynik.groty += grot(koniec[0], koniec[1], ux, uy, 9);
      }

      wynik.podpis = { podpis: { x: start[0] + (ux > 0.5 ? 0 : 7), y: start[1] + (ux > 0.5 ? -6 : 16), tekst: teksty.join(' i '), kotwica: 'start' }, kierunek: [1, 0] };

      return wynik;
    }

    case 'temperatura':
    case 'skrecajacy':
    case 'skrecajace_liniowe':
    case 'pojazd':
      return null;
    default:
      return o satisfies never;
  }
}

export const nakladyPojazdu = (o: ObciazenieUkladu): ObciazenieUkladu[] =>
  (o.rodzaj === 'pojazd' ? o.osie.map(({ dx, P }, i) => ({ id: `${o.id}-os-${i}`, przypadek: o.przypadek, rodzaj: 'sila', prety: o.prety, x: o.x + dx, P })) : [o]);
