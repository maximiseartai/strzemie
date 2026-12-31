import type { Model } from '../model.ts';
import type { Strona } from '../sgn/wspolne.ts';
import { miejscaWymiarowania } from '../sgn/wymiarowanie.ts';
import { przypadkiPodstawowe, type Przypadek } from '../statyka/belka.ts';
import { obwiedniaSgn } from '../statyka/kombinacje.ts';
import { zmniejszNadPodporami } from '../statyka/moment-podporowy.ts';
import type { Obwiednia, Tablica } from '../wyniki.ts';
import { modelSprezysty } from './model.ts';
import type { Plyta } from './schemat.ts';
import { metodaDozwolona, momentyWyrownane, sprawdzMetode, zWyrownaniem } from './wyrownanie.ts';

export interface MomentObiemaMetodami {
  nazwa: string;
  rodzaj: 'przeslo' | 'podpora' | 'goraPrzesla';
  strona: Strona;
  x: number;
  sprezysty: number;
  wyrownany: number;
}

const najblizej = (x: Tablica, cel: number): number => x.reduce((naj, v, i) => (Math.abs(v - cel) < Math.abs(x[naj]! - cel) ? i : naj), 0);

export function porownajMomenty(model: Model, przypadki: readonly Przypadek[]): MomentObiemaMetodami[] {
  const w = momentyWyrownane(model);
  if (!w) return [];
  const sprezysta = zmniejszNadPodporami(model, przypadki, obwiedniaSgn(model, przypadki));
  const wyrownana = zWyrownaniem(model, sprezysta);
  const najwiekszy = (o: Obwiednia, strona: Strona, od: number, dokad: number): { M: number; x: number } => {
    let naj = { M: 0, x: od };
    model.x.forEach((x, i) => {
      const M = strona === 'dol' ? o.Mmax[i]! : -o.Mmin[i]!;
      if (x >= od - 1e-9 && x <= dokad + 1e-9 && M > naj.M) naj = { M, x };
    });
    return naj;
  };
  const wMiejscach = miejscaWymiarowania(model).map(({ nazwa, rodzaj, strona, od, do: dokad }): MomentObiemaMetodami => {
    const s = najwiekszy(sprezysta, strona, od, dokad);
    const zTablicy = rodzaj === 'przeslo' ? w.przesla.find((q) => (q.od + q.do) / 2 > od && (q.od + q.do) / 2 < dokad) : w.podpory.find((q) => q.x >= od - 1e-9 && q.x <= dokad + 1e-9);
    return { nazwa, rodzaj, strona, x: s.x, sprezysty: s.M, wyrownany: zTablicy?.M ?? najwiekszy(wyrownana, strona, od, dokad).M };
  });
  const gorneWPrzesle = w.przesla.flatMap((s): MomentObiemaMetodami[] => {
    if (s.Mmin === null) return [];
    const x = (s.od + s.do) / 2;
    return [{ nazwa: `Przęsło ${s.nr}, góra`, rodzaj: 'goraPrzesla', strona: 'gora', x, sprezysty: Math.max(0, -sprezysta.Mmin[najblizej(model.x, x)]!), wyrownany: Math.max(0, -s.Mmin) }];
  });
  return [...wMiejscach, ...gorneWPrzesle].filter((m) => Math.max(m.sprezysty, m.wyrownany) > 1e-6);
}

export const oIleWyrownano = (miejsca: readonly MomentObiemaMetodami[]): number =>
  Math.max(0, ...miejsca.filter((m) => m.rodzaj === 'podpora' && m.sprezysty > 0).map((m) => 1 - m.wyrownany / m.sprezysty));

export interface ObieMetody {
  dozwolona: boolean;
  powod: string;
  wyrownanie: number;
  miejsca: MomentObiemaMetodami[];
}

export function obieMetody(plyta: Plyta): ObieMetody | null {
  const model = modelSprezysty(plyta);
  const statyka = przypadkiPodstawowe(model);
  if (!statyka.ok) return null;
  const miejsca = porownajMomenty(model, statyka.wartosc);
  return { dozwolona: metodaDozwolona(model), powod: sprawdzMetode(model).opis, wyrownanie: oIleWyrownano(miejsca), miejsca };
}
