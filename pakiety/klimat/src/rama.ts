/** Połączenie z ramą: wymiary hali odczytane z układu i schematy położone na jego prętach. */
import type { ObciazenieUkladu, Pret, PrzypadekUkladu, Uklad, Wezel } from '@strzemie/uklady';
import type { Dach, DaneHali } from './dane.ts';
import type { Grupa, Pasmo, Schemat } from './wynik.ts';
import { pl } from './zapis.ts';

/** Tyle mogą się różnić wymiary, m. */
const TOLERANCJA = 0.01;
const ZERO = 1e-6;

/** Pręt na obrysie hali. `od` i `do` to położenia jego początku i końca: na ścianie wysokość nad ziemią, na dachu odległość od lewego okapu. */
interface PretObrysu {
  id: string;
  od: number;
  do: number;
  L: number;
}

export interface HalaZRamy {
  hala: Pick<DaneHali['hala'], 'rozpietosc' | 'okap'> & { dach: Dach };
  prety: Record<Pasmo['powierzchnia'], PretObrysu[]>;
}

export type Odpowiedz<T> = ({ ok: true } & T) | { ok: false; powod: string };

/**
 * Wymiary hali z ramy. Ziemia jest na poziomie podstaw słupów. Skrajne słupy są pionowe, a dach to najwyższy ciąg prętów między ich głowicami,
 * więc rama może mieć też słupy w środku i stropy.
 */
export function halaZRamy(uklad: Pick<Uklad, 'wezly' | 'prety'>): Odpowiedz<HalaZRamy> {
  const nie = (powod: string) => ({ ok: false, powod }) as const;
  const wezel = new Map(uklad.wezly.map((w) => [w.id, w]));
  if (uklad.wezly.some((w) => Math.abs(w.z - uklad.wezly[0]!.z) > TOLERANCJA)) return nie('Śnieg i wiatr kładziemy na ramę płaską, a ta jest przestrzenna.');
  const [x0, xd] = [Math.min(...uklad.wezly.map((w) => w.x)), Math.max(...uklad.wezly.map((w) => w.x))];
  const y0 = Math.min(...uklad.wezly.map((w) => w.y));
  const konce = (p: Pret): [Wezel, Wezel] => [wezel.get(p.od)!, wezel.get(p.do)!];
  const drugi = (p: Pret, w: Wezel): Wezel | null => { const [a, b] = konce(p); return a.id === w.id ? b : b.id === w.id ? a : null; };

  const slup = (x: number): { prety: PretObrysu[]; glowica: Wezel } | null => {
    const start = uklad.wezly.find((w) => Math.abs(w.x - x) < TOLERANCJA && Math.abs(w.y - y0) < TOLERANCJA);
    if (!start) return null;
    const prety: PretObrysu[] = [];
    let glowica = start;
    for (;;) {
      const p = uklad.prety.find((q) => { const g = drugi(q, glowica); return g !== null && Math.abs(g.x - glowica.x) < TOLERANCJA && g.y > glowica.y; });
      if (!p) return prety.length > 0 ? { prety, glowica } : null;
      const [a, b] = konce(p);
      prety.push({ id: p.id, od: a.y - y0, do: b.y - y0, L: Math.hypot(b.x - a.x, b.y - a.y) });
      glowica = drugi(p, glowica)!;
    }
  };
  const [lewy, prawy] = [slup(x0), slup(xd)];
  if (!lewy || !prawy) return nie('Rama musi mieć z obu stron pionowy słup stojący na ziemi.');

  const dach: PretObrysu[] = [];
  const szczyty: { x: number; y: number }[] = [{ x: 0, y: lewy.glowica.y - y0 }];
  let tu = lewy.glowica;
  while (tu.id !== prawy.glowica.id) {
    const dalej = uklad.prety.flatMap((p) => { const w = drugi(p, tu); return w && w.x > tu.x + TOLERANCJA ? [{ p, w, nachylenie: (w.y - tu.y) / (w.x - tu.x) }] : []; });
    const najwyzszy = dalej.sort((a, b) => b.nachylenie - a.nachylenie)[0];
    if (!najwyzszy) return nie('Między głowicami skrajnych słupów nie ma ciągłego dachu.');
    const [a, b] = konce(najwyzszy.p);
    dach.push({ id: najwyzszy.p.id, od: a.x - x0, do: b.x - x0, L: Math.hypot(b.x - a.x, b.y - a.y) });
    tu = najwyzszy.w;
    szczyty.push({ x: tu.x - x0, y: tu.y - y0 });
  }

  const d = xd - x0;
  const [yL, yP] = [szczyty[0]!.y, szczyty.at(-1)!.y];
  const kalenica = szczyty.reduce((m, s) => (s.y > m.y ? s : m));
  const pasuje = (profil: (x: number) => number) => szczyty.every((s) => Math.abs(s.y - profil(s.x)) < TOLERANCJA);
  const kat = (wzrost: number, dlugosc: number) => (Math.atan2(wzrost, dlugosc) * 180) / Math.PI;
  const wynik = (okap: number, ksztalt: Dach) => ({ ok: true, hala: { rozpietosc: d, okap, dach: ksztalt }, prety: { scianaLewa: lewy.prety, scianaPrawa: prawy.prety, dach } }) as const;
  if (pasuje(() => yL)) return wynik(yL, { rodzaj: 'plaski' });
  if (pasuje((x) => yL + ((yP - yL) * x) / d)) return wynik(Math.min(yL, yP), { rodzaj: 'jednospadowy', spadek: kat(Math.abs(yP - yL), d), wyzej: yL > yP ? 'lewa' : 'prawa' });
  if (pasuje((x) => yL + ((kalenica.y - yL) * Math.min(x, d - x)) / (d / 2))) return wynik(yL, { rodzaj: 'dwuspadowy', spadek: kat(kalenica.y - yL, d / 2) });
  return nie('Dach tej ramy nie jest ani płaski, ani jednospadowy, ani dwuspadowy z kalenicą w środku. Innych kształtów program nie liczy.');
}

export interface KlimatRamy {
  przypadki: PrzypadekUkladu[];
  obciazenia: ObciazenieUkladu[];
  /** Do której grupy należy każdy przypadek. Z grupy działa najwyżej jeden naraz. */
  grupy: Record<string, Grupa>;
}

/** Schematy jako przypadki i obciążenia prętów. Każde pasmo jest osobnym obciążeniem na każdym pręcie, na którym leży. */
export function naRame(schematy: readonly Schemat[], hala: DaneHali['hala'], uklad: Pick<Uklad, 'wezly' | 'prety'>): Odpowiedz<KlimatRamy> {
  const rama = halaZRamy(uklad);
  if (!rama.ok) return rama;
  const inne = (co: string, ramy: number, zDanych: number, jednostka: string, ile = TOLERANCJA) =>
    (Math.abs(ramy - zDanych) > ile ? ({ ok: false, powod: `Rama ma ${co} ${pl(ramy)} ${jednostka}, a w danych hali jest ${pl(zDanych)} ${jednostka}.` } as const) : null);
  const { rozpietosc, okap, dach } = rama.hala;
  const spadek = (q: Dach) => (q.rodzaj === 'plaski' ? 0 : q.spadek);
  const roznica = inne('rozpiętość', rozpietosc, hala.rozpietosc, 'm') ?? inne('okap na wysokości', okap, hala.okap, 'm') ?? inne('spadek dachu', spadek(dach), spadek(hala.dach), '°', 0.1);
  if (roznica) return roznica;
  if (dach.rodzaj !== hala.dach.rodzaj || (dach.rodzaj === 'jednospadowy' && hala.dach.rodzaj === 'jednospadowy' && dach.wyzej !== hala.dach.wyzej)) {
    return { ok: false, powod: 'Dach ramy ma inny kształt niż dach w danych hali.' };
  }

  const obciazenia = schematy.flatMap((s) => {
    let nr = 0;
    return s.pasma.flatMap((p) => rama.prety[p.powierzchnia].flatMap((pret): ObciazenieUkladu[] => {
      const [a, b] = [Math.max(p.od, Math.min(pret.od, pret.do)), Math.min(p.do, Math.max(pret.od, pret.do))];
      const [qa, qb] = [a, b].map((v) => p.q1 + ((p.q2 - p.q1) * (v - p.od)) / (p.do - p.od)) as [number, number];
      if (b - a <= ZERO || Math.max(Math.abs(qa), Math.abs(qb)) < 1e-9) return [];
      const naPrecie = (v: number) => Math.min(pret.L, Math.max(0, ((v - pret.od) / (pret.do - pret.od)) * pret.L));
      const [[x1, q1], [x2, q2]] = pret.od < pret.do ? [[naPrecie(a), qa], [naPrecie(b), qb]] : [[naPrecie(b), qb], [naPrecie(a), qa]];
      const wspolne = { id: `${s.id}-${++nr}`, nazwa: `${s.id}, ${p.pole}`, przypadek: s.id, rodzaj: 'liniowe' as const, prety: [pret.id], x1, x2 };
      if (s.grupa === 'snieg') return [{ ...wspolne, q1, q2, naRzut: true }];
      const [w1, w2] = [Math.abs(q1), Math.abs(q2)];
      if (p.powierzchnia === 'dach') return [{ ...wspolne, q1: w1, q2: w2, wzgledem: 'preta', ...(q1 < 0 && { kat: 180 }) }];
      const wPrawo = (p.powierzchnia === 'scianaLewa') === (q1 > 0);
      return [{ ...wspolne, q1: w1, q2: w2, pochylenie: wPrawo ? 90 : -90 }];
    }));
  });
  return {
    ok: true, obciazenia,
    przypadki: schematy.map(({ id, nazwa, dzialanie }) => ({ id, nazwa, dzialanie })),
    grupy: Object.fromEntries(schematy.map((s) => [s.id, s.grupa])),
  };
}
