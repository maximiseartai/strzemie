import { writeFileSync } from 'node:fs';
import { zbudujModel } from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/wspolne';
import { belkaZPreta, daSieOtworzyc } from '@strzemie/edycja/rygiel';
import { zSlupem } from '@strzemie/edycja/slup';
import { osiePreta, type ObciazenieUkladu, type Pret, type Uklad } from '@strzemie/uklady';
import { ramaPodStalym } from '../../pakiety/narzedzia/testy/ramy-stale.ts';

const MM = 1000;

const MM2_W_M2 = 1e6;

const CIEZAR_KNM3 = 25;

const pole = (liczba: number, srednica: number): number => (liczba * Math.PI * srednica ** 2) / 4 / MM2_W_M2;

interface PretyPrzekroju {
  readonly Ad: number;
  readonly Ag: number;
  readonly c: number;
}

function pretyPrzekroju(u: Uklad, p: Pret, hMm: number): PretyPrzekroju {
  if (daSieOtworzyc(u, p)) {
    const { prety } = wymagane(zbudujModel(belkaZPreta(u, p.id)).sekcje[0], 'sekcja');
    const suma = (dol: boolean): number => prety.reduce((s, q) => s + (q.y < hMm / 2 === dol ? q.As : 0), 0) / MM2_W_M2;

    return { Ad: suma(true), Ag: suma(false), c: Math.min(...prety.map((q) => q.y)) / MM };
  }

  const { zbrojenie: { otulina, prety, strzemiona } } = zSlupem(u, p.id).e;

  if (prety.uklad !== 'boki') throw new Error('Słup w tym porównaniu jest prostokątny.');

  return { Ad: pole(prety.dol.liczba, prety.dol.srednica), Ag: pole(prety.gora.liczba, prety.gora.srednica), c: (otulina + strzemiona.srednica + prety.dol.srednica / 2) / MM };
}

type NaPrecie = readonly ['q', number, number, number, number] | readonly ['P', number, number, number];

function dane(ziarno: number) {
  const u = ramaPodStalym(ziarno);
  const wezel = (id: string) => wymagane(u.wezly.find((w) => w.id === id), `węzeł ${id}`);

  const prety = u.prety.map((p) => {
    const przekroj = wymagane(u.przekroje.find((s) => s.id === p.przekroj), 'przekrój');

    if (przekroj.rodzaj !== 'ksztalt' || przekroj.ksztalt.ksztalt !== 'prostokat') throw new Error('Pręt w tym porównaniu jest prostokątny.');

    const { b, h } = przekroj.ksztalt;

    return { id: p.id, od: p.od, do: p.do, b: b / MM, h: h / MM, ...pretyPrzekroju(u, p, h) };
  });

  const obciazenia = Object.fromEntries(prety.map((q) => {
    const { osie: [c = 0, s = 0] } = osiePreta(wezel(q.od), wezel(q.do));
    const g = CIEZAR_KNM3 * q.b * q.h;

    const naPrecie = u.obciazenia.flatMap((o: ObciazenieUkladu): NaPrecie[] => {
      if (!('prety' in o) || !o.prety.includes(q.id)) return [];

      if (o.rodzaj === 'liniowe') return [['q', o.q1 * c, o.q2 * c, -o.q1 * s, -o.q2 * s]];

      return o.rodzaj === 'sila' ? [['P', o.x, o.P * c, -o.P * s]] : [];
    });

    return [q.id, [['q', g * c, g * c, -g * s, -g * s], ...naPrecie]];
  }));

  return {
    ziarno, fck: 30, prety, obciazenia, wezly: Object.fromEntries(u.wezly.map((w) => [w.id, [w.x, w.y]])),
    podpory: Object.fromEntries(u.wezly.flatMap((w) => (w.podpora ? [[w.id, [1, 1, Number(w.podpora.wiezy.wokolZ === 'zablokowany')]]] : []))),
  };
}

const [wyjscie = 'ramy.json', ile = '24'] = process.argv.slice(2);

writeFileSync(wyjscie, JSON.stringify(Array.from({ length: Number(ile) }, (_, i) => dane(i + 1))));
