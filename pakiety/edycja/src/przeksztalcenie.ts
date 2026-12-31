import type { ElementUkladu, ObciazenieUkladu, PodporaWezla, Pret, PrzekrojUkladu, Ruch, Uklad, Wektor, Wezel } from '@strzemie/uklady';
import { katyKierunku, kierunekSily, osiePodpory, osiePreta, osMomentu, wiersz } from '@strzemie/uklady';
import type { SilyStopy, ZestawSilStopy } from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/krotki';
import { dlugoscCiagu, nowyId, OSIE, pret, wezel, wMm, type Os, type Punkt } from './uklad.ts';

export type Przeksztalcenie =
  | { readonly rodzaj: 'przesuniecie'; readonly o: Punkt }
  | { readonly rodzaj: 'lustro'; readonly os: Os; readonly miejsce: number }
  | { readonly rodzaj: 'obrot'; readonly wokol: Os; readonly srodek: Punkt; readonly stopnie: number };

const ZERO_M = 1e-3;

export function powtorzone(t: Przeksztalcenie, razy: number): Przeksztalcenie[] {
  const poKolei = Array.from({ length: razy }, (_, i) => i + 1);

  switch (t.rodzaj) {
    case 'lustro': return [t];
    case 'przesuniecie': return Math.hypot(t.o.x, t.o.y, t.o.z) < ZERO_M ? [] : poKolei.map((k) => ({ ...t, o: wMm({ x: k * t.o.x, y: k * t.o.y, z: k * t.o.z }) }));
    case 'obrot': return t.stopnie % 360 === 0 ? [] : poKolei.map((k) => ({ ...t, stopnie: k * t.stopnie }));
  }
}

type Macierz = readonly [Wektor, Wektor, Wektor];

interface Izometria {
  readonly m: Macierz;
  readonly punkt: (p: Punkt) => Punkt;
  readonly wektor: (v: Wektor) => Wektor;
  readonly skretny: (v: Wektor) => Wektor;
  readonly odbija: boolean;
}

const SZUM = 1e-9;

const JEDNOSTKOWA: Macierz = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

const NUMER = { x: 0, y: 1, z: 2 } as const satisfies Record<Os, number>;

const WOKOL = { x: 'wokolX', y: 'wokolY', z: 'wokolZ' } as const satisfies Record<Os, Ruch>;

const okragle = (v: number): number => (Math.abs(v - Math.round(v)) < SZUM ? Math.round(v) + 0 : v);

const stopnie = (rad: number): number => okragle((rad * 180) / Math.PI);

const iloczyn = (a: Wektor, b: Wektor): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const przeciwny = ([x, y, z]: Wektor): Wektor => [0 - x, 0 - y, 0 - z];

function macierzObrotu(wokol: Os, kat: number): Macierz {
  const rad = (kat * Math.PI) / 180;
  const [s, c] = [okragle(Math.sin(rad)), okragle(Math.cos(rad))];

  switch (wokol) {
    case 'x': return [[1, 0, 0], [0, c, -s], [0, s, c]];
    case 'y': return [[c, 0, s], [0, 1, 0], [-s, 0, c]];
    case 'z': return [[c, -s, 0], [s, c, 0], [0, 0, 1]];
  }
}

function macierzLustra(os: Os): Macierz {
  const znak = (k: Os): number => (k === os ? -1 : 1);

  return [[znak('x'), 0, 0], [0, znak('y'), 0], [0, 0, znak('z')]];
}

function izometria(p: Przeksztalcenie): Izometria {
  const m = p.rodzaj === 'przesuniecie' ? JEDNOSTKOWA : p.rodzaj === 'lustro' ? macierzLustra(p.os) : macierzObrotu(p.wokol, p.stopnie);
  const stoi: Punkt = p.rodzaj === 'obrot' ? p.srodek : p.rodzaj === 'lustro' ? { x: 0, y: 0, z: 0, [p.os]: p.miejsce } : { x: 0, y: 0, z: 0 };
  const dokad: Punkt = p.rodzaj === 'przesuniecie' ? p.o : stoi;
  const wektor = (v: Wektor): Wektor => [iloczyn(m[0], v), iloczyn(m[1], v), iloczyn(m[2], v)];
  const odbija = p.rodzaj === 'lustro';

  return {
    m, wektor, odbija,
    skretny: (v) => (odbija ? przeciwny(wektor(v)) : wektor(v)),
    punkt: (q) => {
      const [x, y, z] = wektor([q.x - stoi.x, q.y - stoi.y, q.z - stoi.z]);

      return { x: x + dokad.x, y: y + dokad.y, z: z + dokad.z };
    },
  };
}

interface NowyPret {
  readonly dane: Pret;
  readonly odwrocony: boolean;
  readonly osie: Macierz;
  readonly znaki: { readonly wzdluz: 1 | -1; readonly gora: 1 | -1; readonly bok: 1 | -1 };
}

const znak = (v: number): 1 | -1 => (v < 0 ? -1 : 1);

const macierz = (osie: Float64Array): Macierz => [wiersz(osie, 0), wiersz(osie, 1), wiersz(osie, 2)];

const SYMETRYCZNE = { kolo: true, wlasny: true, sztywnosc: true } as const;

const taSamaPoObrocie = (s: PrzekrojUkladu | undefined): boolean => s !== undefined && (s.rodzaj === 'ksztalt' ? s.ksztalt.ksztalt === 'prostokat' : SYMETRYCZNE[s.rodzaj]);

const OD_LEWEJ_M = 1.5e-3;

const biegnieWstecz = (a: Punkt, b: Punkt): boolean => {
  const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];

  return Math.abs(dx) > OD_LEWEJ_M ? dx < 0 : Math.abs(dy) > OD_LEWEJ_M ? dy < 0 : dz > 0;
};

function przeksztalconyPret(u: Uklad, p: Pret, { iz, po, uzbrojone }: { iz: Izometria; po: ReadonlyMap<string, Wezel>; uzbrojone: ReadonlySet<string> }): NowyPret {
  const [a, b] = [wymagane(po.get(p.od), 'początek pręta'), wymagane(po.get(p.do), 'koniec pręta')];
  const odwrocony = biegnieWstecz(a, b);
  const [od, dokad] = odwrocony ? [b, a] : [a, b];
  const { osie: stare } = osiePreta(wezel(u, p.od), wezel(u, p.do), p.obrot);
  const { osie: zwykle } = osiePreta(od, dokad);
  const gora = iz.wektor(wiersz(stare, 1));
  const kat = stopnie(Math.atan2(-iloczyn(gora, wiersz(zwykle, 2)), iloczyn(gora, wiersz(zwykle, 1))));
  const doGoryNogami = Math.abs(kat) === 180;
  const obrot = doGoryNogami && !uzbrojone.has(p.id) && taSamaPoObrocie(u.przekroje.find((s) => s.id === p.przekroj)) ? 0 : kat === -180 ? 180 : kat;
  const osie = macierz(osiePreta(od, dokad, obrot).osie);
  const { obrot: _, koniecOd, koniecDo, ...reszta } = p;
  const [naPoczatku, naKoncu] = odwrocony ? [koniecDo, koniecOd] : [koniecOd, koniecDo];

  return {
    odwrocony, osie,
    dane: { ...reszta, od: od.id, do: dokad.id, ...(obrot !== 0 && { obrot }), ...(naPoczatku && { koniecOd: naPoczatku }), ...(naKoncu && { koniecDo: naKoncu }) },
    znaki: { wzdluz: odwrocony ? -1 : 1, gora: znak(iloczyn(osie[1], gora)), bok: znak(iloczyn(osie[2], iz.wektor(wiersz(stare, 2)))) },
  };
}

interface Katy {
  readonly kat?: number;
  readonly pochylenie?: number;
}

function naKaty(v: Wektor): Katy {
  const { kat, pochylenie } = katyKierunku([okragle(v[0]), okragle(v[1]), okragle(v[2])]);
  const [k, p] = [okragle(kat), okragle(pochylenie)];

  return { ...(k !== 0 && { kat: k }), ...(p !== 0 && { pochylenie: p }) };
}

const wOsiach = (v: Wektor, osie: Macierz): Wektor => [iloczyn(v, osie[0]), iloczyn(v, osie[1]), iloczyn(v, osie[2])];

const zOsi = (v: Wektor, [x, y, z]: Macierz): Wektor => [v[0] * x[0] + v[1] * y[0] + v[2] * z[0], v[0] * x[1] + v[1] * y[1] + v[2] * z[1], v[0] * x[2] + v[1] * y[2] + v[2] * z[2]];

const osJakoKierunek = ([x, y, z]: Wektor): Wektor => [x, z, 0 - y];

interface MomentOKatach {
  readonly M: number;
  readonly katy: Katy;
}

function momentO({ os, M }: { os: Wektor; M: number }): MomentOKatach {
  const wspak = os[2] > SZUM;

  return { M: wspak ? -M : M, katy: naKaty(osJakoKierunek(wspak ? przeciwny(os) : os)) };
}

type NaPretach = Extract<ObciazenieUkladu, { prety: string[] }>;

interface Ciag {
  readonly L: number;
  readonly wzor: NowyPret;
  readonly stareOsie: Macierz;
  readonly iz: Izometria;
}

function odcinek<T extends { x1: number; x2: number }>(o: T, { L, wzor }: Ciag): Pick<T, 'x1' | 'x2'> {
  return wzor.odwrocony ? { x1: Math.max(0, L - o.x2), x2: L - o.x1 } : { x1: o.x1, x2: o.x2 };
}

const zamien = <T>(pary: readonly [T, T], odwrocony: boolean): readonly [T, T] => (odwrocony ? [pary[1], pary[0]] : pary);

function kierunekPo(o: Extract<NaPretach, { rodzaj: 'sila' | 'liniowe' }>, { wzor, stareOsie, iz }: Ciag): Katy {
  const zapisany = kierunekSily(o);

  return naKaty(o.wzgledem === 'preta' ? wOsiach(iz.wektor(zOsi(zapisany, stareOsie)), wzor.osie) : iz.wektor(zapisany));
}

function momentPreta(o: Extract<NaPretach, { rodzaj: 'moment' }>, { wzor, stareOsie, iz, L }: Ciag): NaPretach[] {
  const { kat: _, wzgledem: __, ...bez } = o;
  const zapisana = osMomentu({ kat: o.kat });
  const os = iz.skretny(o.wzgledem === 'preta' ? zOsi(zapisana, stareOsie) : zapisana);
  const x = wzor.odwrocony ? L - o.x : o.x;
  const wSwoich = wOsiach(os, wzor.osie);
  const { rodzaj: ___, M: ____, ...miejsce } = bez;

  if (Math.abs(os[0]) < SZUM) {
    const { M, katy } = momentO({ os, M: o.M });

    return [{ ...bez, x, M, ...katy }];
  }

  const { M, katy } = momentO({ os: [0, wSwoich[1], wSwoich[2]], M: o.M });
  const poprzek = Math.hypot(wSwoich[1], wSwoich[2]);

  return [
    ...(poprzek > SZUM ? [{ ...bez, x, M: M * poprzek, wzgledem: 'preta' as const, ...katy }] : []),
    ...(Math.abs(wSwoich[0]) > SZUM ? [{ ...miejsce, id: poprzek > SZUM ? `${o.id}-skret` : o.id, rodzaj: 'skrecajacy' as const, x, T: o.M * wSwoich[0] }] : []),
  ];
}

function naPretach(o: NaPretach, c: Ciag): NaPretach[] {
  const { odwrocony, znaki } = c.wzor;
  const x = (v: number): number => (odwrocony ? c.L - v : v);
  const skret = znaki.wzdluz * (c.iz.odbija ? -1 : 1);

  switch (o.rodzaj) {
    case 'sila':
    case 'liniowe': {
      const { kat: _, pochylenie: __, ...bez } = o;
      const wspolne = { ...kierunekPo(o, c), ...(o.mimosrod !== undefined && { mimosrod: o.mimosrod * znaki.bok + 0 }) };

      if (bez.rodzaj === 'sila') return [{ ...bez, x: x(bez.x), ...wspolne }];
      const [q1, q2] = zamien([bez.q1, bez.q2], odwrocony);

      return [{ ...bez, ...odcinek(bez, c), q1, q2, ...wspolne }];
    }

    case 'moment': return momentPreta(o, c);
    case 'skrecajacy': return [{ ...o, x: x(o.x), T: o.T * skret + 0 }];
    case 'skrecajace_liniowe': {
      const [t1, t2] = zamien([o.t1, o.t2], odwrocony);

      return [{ ...o, ...odcinek(o, c), t1: t1 * skret + 0, t2: t2 * skret + 0 }];
    }

    case 'pojazd': {
      const ostatnia = Math.max(...o.osie.map((q) => q.dx));

      return [odwrocony ? { ...o, x: c.L - o.x - ostatnia, osie: o.osie.map((q) => ({ ...q, dx: ostatnia - q.dx })).toReversed() } : o];
    }

    case 'temperatura': return [{ ...o, roznica: o.roznica * znaki.gora + 0, ...(o.roznicaBok !== undefined && { roznicaBok: o.roznicaBok * znaki.bok + 0 }) }];
  }
}

interface RuchWStarych {
  readonly ruch: Ruch;
  readonly znak: 1 | -1;
}

interface NowaPodpora {
  readonly podpora: PodporaWezla;
  readonly skad: ReadonlyMap<Ruch, RuchWStarych>;
}

function przeksztalconaPodpora(p: PodporaWezla, { wektor, odbija }: Izometria): NowaPodpora {
  const stare = osiePodpory(p);
  const wlasne = stare ? macierz(stare) : JEDNOSTKOWA;
  const nowe: Macierz = [wektor(wlasne[0]), wektor(wlasne[1]), wektor(wlasne[2])];
  const { obrot: _, ...bez } = p;
  const prosto = OSIE.map((g) => ({ g, k: OSIE.find((k) => Math.abs(nowe[NUMER[k]][NUMER[g]]) > 1 - SZUM) }));
  const zgodne = prosto.every(({ k }) => k !== undefined);
  const [x, y, z]: Macierz = [odbija ? przeciwny(nowe[0]) : nowe[0], nowe[1], nowe[2]];

  const skad = new Map(OSIE.flatMap((g): [Ruch, RuchWStarych][] => {
    const k = zgodne ? wymagane(prosto.find((q) => q.g === g)?.k, 'oś podpory') : g;
    const w: 1 | -1 = zgodne ? znak(nowe[NUMER[k]][NUMER[g]]) : odbija && g === 'x' ? -1 : 1;
    const obrotu: 1 | -1 = odbija ? (w === 1 ? -1 : 1) : w;

    return [[g, { ruch: k, znak: w }], [WOKOL[g], { ruch: WOKOL[k], znak: obrotu }]];
  }));

  const wiez = (r: Ruch) => p.wiezy[wymagane(skad.get(r), 'ruch podpory').ruch];
  const wiezy = { x: wiez('x'), y: wiez('y'), z: wiez('z'), wokolX: wiez('wokolX'), wokolY: wiez('wokolY'), wokolZ: wiez('wokolZ') };

  if (zgodne) return { podpora: { ...bez, wiezy }, skad };
  const katy = { x: stopnie(Math.atan2(y[2], z[2])), y: stopnie(Math.asin(Math.min(Math.max(-x[2], -1), 1))), z: stopnie(Math.atan2(x[1], x[0])) };
  const obrot = Object.fromEntries(Object.entries(katy).filter(([, v]) => v !== 0));

  return { podpora: { ...bez, wiezy, obrot }, skad };
}

function wWezle(o: Exclude<ObciazenieUkladu, NaPretach>, iz: Izometria, podpory: ReadonlyMap<string, NowaPodpora>): ObciazenieUkladu {
  switch (o.rodzaj) {
    case 'silaWezla': {
      const { kat: _, pochylenie: __, ...bez } = o;

      return { ...bez, ...naKaty(iz.wektor(kierunekSily(o))) };
    }

    case 'momentWezla': {
      const { kat: _, pochylenie: __, ...bez } = o;
      const { M, katy } = momentO({ os: iz.skretny(osMomentu(o)), M: o.M });

      return { ...bez, M, ...katy };
    }

    case 'osiadanie': {
      const skad = podpory.get(o.wezel)?.skad;

      if (!skad) return o;

      const ruch = Object.fromEntries([...skad].flatMap(([dokad, { ruch: stary, znak: w }]) => {
        const v = o.ruch[stary];

        return v === undefined ? [] : [[dokad, v * w + 0]];
      }));

      return { ...o, ruch };
    }
  }
}

function element(u: Uklad, e: ElementUkladu, { prety, iz }: { prety: ReadonlyMap<string, NowyPret>; iz: Izometria }): ElementUkladu {
  if (e.rodzaj === 'stopa') return stopa(e, iz);
  const pierwszy = wymagane(prety.get(wymagane(e.prety[0], 'pręt elementu')), 'pręt elementu');

  if (!pierwszy.odwrocony) return e;
  const wspak = { ...e, prety: e.prety.toReversed() };

  if (wspak.rodzaj === 'belkaStalowa' && wspak.gornyPas.trzyma === 'belki') return { ...wspak, gornyPas: { ...wspak.gornyPas, czescDlugosci: wspak.gornyPas.czescDlugosci.map((t) => 1 - t).toReversed() } };

  if (wspak.rodzaj !== 'belka') return wspak;
  const L = dlugoscCiagu(u, e.prety);
  const odTylu = <T extends { odX: number; doX: number }>(q: T): T => ({ ...q, odX: L - q.doX, doX: L - q.odX });

  return { ...wspak, zbrojenie: { ...wspak.zbrojenie, prety: wspak.zbrojenie.prety.map(odTylu), strzemiona: wspak.zbrojenie.strzemiona.map(odTylu).toReversed() } };
}

type Stopa = Extract<ElementUkladu, { rodzaj: 'stopa' }>;

function silyStopy({ wektor, skretny }: Izometria): (s: SilyStopy) => SilyStopy {
  return ({ V, H, M, T }) => {
    const [poziomaX, , poziomaZ] = wektor([H.L, 0, H.B]);
    const [wokolX, wokolY, wokolZ] = skretny([0 - M.B, 0 - (T ?? 0), M.L]);

    return { V, H: { L: poziomaX + 0, B: poziomaZ + 0 }, M: { L: wokolZ + 0, B: 0 - wokolX }, ...(T !== undefined && { T: 0 - wokolY }) };
  };
}

function zestawStopy(z: ZestawSilStopy, na: (s: SilyStopy) => SilyStopy): ZestawSilStopy {
  const { sily } = z;

  if (sily.rodzaj === 'obliczeniowe') return { ...z, sily: { ...sily, razem: na(sily.razem) } };

  return { ...z, sily: { ...sily, stale: na(sily.stale), zmienne: na(sily.zmienne), ...(sily.zRamy && { zRamy: { ...sily.zRamy, razem: na(sily.zRamy.razem) } }) } };
}

function stopa(e: Stopa, iz: Izometria): Stopa {
  const { przesuniecie, stopnie: stopnieStopy, zbrojenie } = e.stopa;
  const [x, , z] = iz.wektor([przesuniecie.L, 0, przesuniecie.B]);
  const zamieniaBoki = Math.abs(iz.wektor([1, 0, 0])[0]) < 0.5;
  const boki = zamieniaBoki ? { stopnie: stopnieStopy.map((s) => ({ ...s, L: s.B, B: s.L })), zbrojenie: { ...zbrojenie, L: zbrojenie.B, B: zbrojenie.L, dolem: zbrojenie.dolem === 'L' ? 'B' as const : 'L' as const } } : {};
  const na = silyStopy(iz);

  return { ...e, stopa: { ...e.stopa, ...boki, przesuniecie: { L: x + 0, B: z + 0 } }, ...(e.sily && { sily: e.sily.map((q) => zestawStopy(q, na)) }) };
}

type Lacznik = NonNullable<Uklad['laczniki']>[number];

function lacznik(l: Lacznik, { m }: Izometria): Lacznik {
  const skad = (g: Os): Os => OSIE.reduce((naj, k) => (Math.abs(m[NUMER[g]][NUMER[k]]) > Math.abs(m[NUMER[g]][NUMER[naj]]) + SZUM ? k : naj));

  return { ...l, wiezy: Object.fromEntries(OSIE.flatMap((g) => [[g, l.wiezy[skad(g)]] as const, [WOKOL[g], l.wiezy[WOKOL[skad(g)]]] as const]).filter(([, w]) => w !== undefined)) };
}

const DRUGA_STRONA = { lewa: 'prawa', prawa: 'lewa' } as const;

function zPolkaPoDrugiejStronie(u: Uklad, prety: readonly NowyPret[]): Pick<Uklad, 'przekroje' | 'prety'> {
  const przekroje = [...u.przekroje];
  const odbite = new Map<string, string>();

  for (const id of new Set(prety.flatMap((q) => (q.znaki.bok === -1 ? [q.dane.przekroj] : [])))) {
    const s = u.przekroje.find((q) => q.id === id);

    if (s?.rodzaj !== 'ksztalt' || s.ksztalt.ksztalt !== 'katowy') continue;
    const nowy = nowyId(przekroje, `${id}-`);
    przekroje.push({ ...s, id: nowy, ksztalt: { ...s.ksztalt, strona: DRUGA_STRONA[s.ksztalt.strona] } });
    odbite.set(id, nowy);
  }

  const wszystkie = prety.map(({ dane, znaki }) => ({ ...dane, przekroj: (znaki.bok === -1 ? odbite.get(dane.przekroj) : undefined) ?? dane.przekroj }));
  const uzyte = new Set(wszystkie.map((q) => q.przekroj));

  return { przekroje: przekroje.filter((s) => uzyte.has(s.id) || !odbite.has(s.id)), prety: wszystkie };
}

export function przeksztalc(u: Uklad, p: Przeksztalcenie): Uklad {
  const iz = izometria(p);
  const podpory = new Map(u.wezly.flatMap((w) => (w.podpora ? [[w.id, przeksztalconaPodpora(w.podpora, iz)] as const] : [])));

  const wezly = u.wezly.map((w): Wezel => {
    const { podpora: _, ...bez } = w;
    const podpora = podpory.get(w.id)?.podpora;

    return { ...bez, ...iz.punkt(w), ...(podpora && { podpora }) };
  });

  const po = new Map(wezly.map((w) => [w.id, w]));
  const uzbrojone = new Set((u.elementy ?? []).flatMap((e) => (e.rodzaj === 'belka' || e.rodzaj === 'belkaStalowa' ? e.prety : [])));
  const prety = new Map(u.prety.map((q) => [q.id, przeksztalconyPret(u, q, { iz, po, uzbrojone })]));

  const obciazenia = u.obciazenia.flatMap((o): ObciazenieUkladu[] => {
    if (!('prety' in o)) return [wWezle(o, iz, podpory)];
    const pierwszy = wymagane(o.prety[0], 'pręt pod obciążeniem');
    const wzor = wymagane(prety.get(pierwszy), 'pręt pod obciążeniem');
    const q = pret(u, pierwszy);
    const stareOsie = macierz(osiePreta(wezel(u, q.od), wezel(u, q.do), q.obrot).osie);

    return naPretach(o, { L: dlugoscCiagu(u, o.prety), wzor, stareOsie, iz }).map((n) => ({ ...n, prety: wzor.odwrocony ? n.prety.toReversed() : n.prety }));
  });

  return {
    ...u, wezly, ...zPolkaPoDrugiejStronie(u, [...prety.values()]), obciazenia,
    ...(u.laczniki && { laczniki: u.laczniki.map((l) => lacznik(l, iz)) }),
    ...(u.elementy && { elementy: u.elementy.map((e) => element(u, e, { prety, iz })) }),
  };
}
