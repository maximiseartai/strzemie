import { jestSprezyna } from './wiez.ts';
import { ID_CIEZARU_WLASNEGO, KOMBINACYJNE, osiePozaPretem, type IdOddzialywania, type Parametry, type Przekroj } from '@strzemie/silnik';
import { zKlimatem } from '@strzemie/klimat';
import { jestProfilem, przekrojProfilu, wspolnyProfil } from './profil-stalowy.ts';
import { razNa } from './raz.ts';
import {
  ciagiPretow, ciagPreta, jestZKlimatu, katyKierunku, kierunekSily, OGRANICZENIA, osiePreta, relacjaNaStart, jestPrzekrojemStali, rodzajMaterialuPreta, wiersz, wstawWezel, zRelacja, STAL, type ElementUkladu, type Material, type ObciazenieUkladu, type PodporaWezla, type Pret, type PrzekrojUkladu, type Ruch, type Uklad, type Wektor, type Wezel,
} from '@strzemie/uklady';

export type Os = 'x' | 'y' | 'z';

export const OSIE = ['x', 'y', 'z'] as const satisfies readonly Os[];

export type Punkt = Record<Os, number>;

const TEN_SAM_WEZEL_M = 1.5e-3;

const doMm = (v: number): number => Math.round(v * 1000) / 1000 + 0;

const wMm = (p: Punkt): Punkt => ({ x: doMm(p.x), y: doMm(p.y), z: doMm(p.z) });

export const odleglosc = (a: Punkt, b: Punkt): number => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);

const toSamo = (a: Punkt, b: Punkt): boolean => odleglosc(a, b) < TEN_SAM_WEZEL_M;

export const miedzy = (a: Punkt, b: Punkt, t: number): Punkt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });

const poId = <T extends { readonly id: string }>(lista: readonly T[]): ReadonlyMap<string, T> => new Map(lista.toReversed().map((q) => [q.id, q]));

const wezlyPoId = razNa((wezly: Uklad['wezly']) => poId(wezly));

const pretyPoId = razNa((prety: Uklad['prety']) => poId(prety));

const pretyWezlow = razNa((prety: Uklad['prety']): ReadonlyMap<string, readonly Pret[]> => {
  const wgWezla = new Map<string, Pret[]>();

  for (const p of prety) {
    for (const id of new Set([p.od, p.do])) {
      const swoje = wgWezla.get(id);

      if (swoje) swoje.push(p);
      else wgWezla.set(id, [p]);
    }
  }

  return wgWezla;
});

export const wezel = (u: Uklad, id: string): Wezel => wezlyPoId(u.wezly).get(id)!;

export const pret = (u: Uklad, id: string): Pret => pretyPoId(u.prety).get(id)!;

export const konce = (u: Uklad, p: Pret): [Wezel, Wezel] => [wezel(u, p.od), wezel(u, p.do)];

export const dlugosc = (u: Uklad, p: Pret): number => odleglosc(...konce(u, p));

const NIC: readonly Pret[] = [];

export const wWezle = (u: Uklad, id: string): readonly Pret[] => pretyWezlow(u.prety).get(id) ?? NIC;

export const BETON: Material = { id: 'beton', rodzaj: 'beton', beton: 'C30/37', kruszywo: 16, ciezar: 25 };

export { STAL };

const RURA: PrzekrojUkladu = { id: 'rura', rodzaj: 'wlasny', nazwa: 'Rura 80 × 80 × 4', A: 12.16, I: 117.4, Ibok: 117.4, J: 175.6, h: 80, b: 80 };

export const jestRura = (s: PrzekrojUkladu): boolean => s.id === RURA.id;

export const SLUP: Przekroj = { ksztalt: 'prostokat', b: 300, h: 300 };

export const RYGIEL: Przekroj = { ksztalt: 'prostokat', b: 300, h: 500 };

export const pustyUklad = (nazwa = 'Konstrukcja'): Uklad => ({
  rodzaj: 'uklad', wersja: 2, nazwa, ruchy: [...OGRANICZENIA.plaski], wezly: [], materialy: [], przekroje: [], prety: [], przypadki: [{ id: 'A', nazwa: '', dzialanie: 'A' }], obciazenia: [],
});

export interface UkladZId {
  readonly u: Uklad;
  readonly id: string;
}

function zPrzekrojem(u: Uklad, ksztalt: Przekroj): UkladZId {
  const jest = u.przekroje.find((p) => p.rodzaj === 'ksztalt' && JSON.stringify(p.ksztalt) === JSON.stringify(ksztalt));

  if (jest) return { u, id: jest.id };
  const id = nowyId(u.przekroje, 'typ');

  return { u: { ...u, przekroje: [...u.przekroje, { id, rodzaj: 'ksztalt', ksztalt }] }, id };
}

interface ZPrzekrojem {
  u: Uklad;
  id: string;
}

function zProfilem(u: Uklad, nazwa: string): ZPrzekrojem {
  const jest = u.przekroje.find((s) => s.rodzaj === 'wlasny' && s.nazwa === nazwa);

  if (jest) return { u, id: jest.id };

  const nowy = przekrojProfilu(nazwa);

  return { u: { ...u, przekroje: [...u.przekroje, nowy] }, id: nowy.id };
}

const zRura = (u: Uklad): Uklad => (u.przekroje.some((s) => s.id === RURA.id) ? zMaterialem(u, STAL) : zMaterialem({ ...u, przekroje: [...u.przekroje, RURA] }, STAL));

export function ustawProfil(u: Uklad, prety: ReadonlySet<string>, nazwa: string | null, zostawMaterial = false): Uklad {
  if (nazwa !== null) {
    const s = zProfilem(zMaterialem(u, STAL), nazwa);

    return uporzadkuj({ ...s.u, prety: s.u.prety.map((p) => (prety.has(p.id) ? { ...p, przekroj: s.id, ...(!zostawMaterial && { material: STAL.id }) } : p)) });
  }

  let nowy = zMaterialem(u, BETON);

  const zmienione = nowy.prety.map((p): Pret => {
    if (!prety.has(p.id)) return p;

    if (p.praca) {
      nowy = zRura(nowy);

      return { ...p, przekroj: RURA.id, material: STAL.id };
    }

    const s = zPrzekrojem(nowy, jestPionowy(...konce(nowy, p)) ? SLUP : RYGIEL);

    nowy = s.u;

    return { ...p, przekroj: s.id, material: BETON.id };
  });

  return uporzadkuj({ ...nowy, prety: zmienione });
}

function zMaterialem(u: Uklad, m: Material): Uklad {
  return u.materialy.some((q) => q.id === m.id) ? u : { ...u, materialy: [...u.materialy, m] };
}

export type MaterialBezId = { [R in Material['rodzaj']]: Omit<Extract<Material, { rodzaj: R }>, 'id'> }[Material['rodzaj']];

const bezId = (m: MaterialBezId): string => JSON.stringify(Object.entries(m).filter(([k, v]) => k !== 'id' && v !== undefined).toSorted(([a], [b]) => (a < b ? -1 : 1)));

export const tenSamMaterial = (a: MaterialBezId, b: MaterialBezId): boolean => bezId(a) === bezId(b);

export function ustawMaterial(u: Uklad, prety: ReadonlySet<string>, material: MaterialBezId): Uklad {
  const jest = u.materialy.find((m) => tenSamMaterial(m, material));
  const id = jest?.id ?? nowyId(u.materialy, `${material.rodzaj}-`);

  return uporzadkuj({ ...u, materialy: jest ? u.materialy : [...u.materialy, { ...material, id }], prety: u.prety.map((p) => (prety.has(p.id) ? { ...p, material: id } : p)) });
}

export function nowyId(lista: readonly { id: string }[], przedrostek: string): string {
  let nr = 1;

  while (lista.some((q) => q.id === `${przedrostek}${nr}`)) nr++;

  return `${przedrostek}${nr}`;
}

const ALFABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function nowaLitera({ wezly }: Uklad): string {
  const zajete = new Set(wezly.map((w) => w.id));

  for (let nr = 0; ; nr++) for (const l of ALFABET) if (!zajete.has(nr ? `${l}${nr}` : l)) return nr ? `${l}${nr}` : l;
}

function nazwijPrety(u: Uklad): Uklad {
  const zajete = new Set<string>();

  const nazwy = new Map(u.prety.map((p) => {
    let id = `${p.od}${p.do}`;

    while (zajete.has(id)) id += '’';
    zajete.add(id);

    return [p.id, id];
  }));

  if ([...nazwy].every(([stara, nowa]) => stara === nowa)) return u;
  const po = (ids: string[]) => ids.map((id) => nazwy.get(id)!);

  return {
    ...u, prety: u.prety.map((p) => ({ ...p, id: nazwy.get(p.id)! })), obciazenia: u.obciazenia.map((o) => ('prety' in o ? { ...o, prety: po(o.prety) } : o)),
    ...(u.elementy && { elementy: u.elementy.map((e) => ('prety' in e ? { ...e, prety: po(e.prety) } : e)) }),
  };
}

export function jestPlaska({ wezly, obciazenia }: Pick<Uklad, 'wezly' | 'obciazenia'>): boolean {
  if (wezly.some((w) => Math.abs(w.z - wezly[0]!.z) > TEN_SAM_WEZEL_M)) return false;

  return obciazenia.every((o) => {
    switch (o.rodzaj) {
      case 'sila':
      case 'liniowe':
      case 'silaWezla': return Math.abs(kierunekSily(o)[2]) < 1e-9;
      case 'moment':
      case 'momentWezla': return (o.kat ?? 0) % 180 === 0;
      case 'skrecajacy':
      case 'skrecajace_liniowe': return false;
      case 'osiadanie':
      case 'pojazd':
      case 'temperatura': return true;
    }
  });
}

function przegubyPodpor(u: Uklad): Wezel[] {
  return u.wezly.map((w) => {
    if (!w.podpora) return w;
    const { wokolX, wokolZ } = w.podpora.wiezy;

    if ((wokolX !== 'wolny' && wokolZ !== 'wolny') || jestSprezyna(wokolX) || jestSprezyna(wokolZ)) return w;
    const [sin, cos] = [Math.sin, Math.cos].map((f) => f(((w.podpora!.obrot?.z ?? 0) * Math.PI) / 180)) as [number, number];

    const osie = new Set(wWezle(u, w.id).map((p): Os => {
      const [a, b] = konce(u, p);
      const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
      const [x, y, z] = [Math.abs(cos * dx + sin * dy), Math.abs(cos * dy - sin * dx), Math.abs(dz)];

      return y >= x && y >= z ? 'y' : x >= z ? 'x' : 'z';
    }));

    const os = osie.size === 1 ? [...osie][0]! : 'y';
    const jak = (k: Os) => (k === os ? 'zablokowany' : 'wolny');

    return { ...w, podpora: { ...w.podpora, wiezy: { ...w.podpora.wiezy, wokolX: jak('x'), wokolY: jak('y'), wokolZ: jak('z') } } };
  });
}

function jestRusztem({ wezly, obciazenia }: Pick<Uklad, 'wezly' | 'obciazenia'>): boolean {
  if (wezly.length === 0 || wezly.some((w) => Math.abs(w.y - wezly[0]!.y) > TEN_SAM_WEZEL_M)) return false;

  return obciazenia.every((o) => {
    switch (o.rodzaj) {
      case 'sila':
      case 'liniowe':
      case 'silaWezla': return Math.abs(Math.abs(kierunekSily(o)[1]) - 1) < 1e-9;
      case 'temperatura': return !o.roznicaBok;
      case 'osiadanie': return !o.ruch.x && !o.ruch.z && !o.ruch.wokolY;
      case 'moment':
      case 'momentWezla':
      case 'skrecajacy':
      case 'skrecajace_liniowe':
      case 'pojazd': return true;
    }
  });
}

function ruchy(u: Pick<Uklad, 'wezly' | 'obciazenia'>): Pick<Uklad, 'ruchy'> {
  return jestPlaska(u) ? { ruchy: [...OGRANICZENIA.plaski] } : jestRusztem(u) ? { ruchy: [...OGRANICZENIA.ruszt] } : {};
}

type Belka = Extract<ElementUkladu, { rodzaj: 'belka' }>;

export const samRygiel = (u: Uklad, id: string): Uklad => {
  const ciag = new Set(ciagPreta(u, id));
  const prety = u.prety.filter((q) => ciag.has(q.id));

  return { ...u, wezly: u.wezly.filter((w) => prety.some((q) => q.od === w.id || q.do === w.id)), prety, obciazenia: [], laczniki: [] };
};

export const dlugoscCiagu = (u: Uklad, prety: readonly string[]): number => prety.reduce((s, id) => s + dlugosc(u, pret(u, id)), 0);

function belkiNaRyglach(u: Uklad, elementy: readonly ElementUkladu[]): ElementUkladu[] {
  const pasuje = (e: Belka) => ciagPreta(u, e.prety[0]!).join() === e.prety.join();
  const belki = elementy.filter((e): e is Belka => e.rodzaj === 'belka');

  if (belki.every(pasuje)) return [...elementy];
  const wydane = new Set<string>();

  const nowe = [...new Set(ciagiPretow(u).values())].flatMap((ciag): Belka[] => {
    const wzor = belki.find((e) => e.prety.some((id) => ciag.includes(id)));

    if (!wzor || !jestZelbetowy(u, pret(u, ciag[0]!))) return [];
    const id = wydane.has(wzor.id) ? nowyId([...elementy, ...[...wydane].map((q) => ({ id: q }))], 'e') : wzor.id;
    wydane.add(id);

    return [{ ...wzor, id, prety: [...ciag], zbrojenie: skalujZbrojenie(wzor.zbrojenie, dlugoscCiagu(u, ciag) / dlugoscCiagu(u, wzor.prety)) }];
  });

  return [...elementy.filter((e) => e.rodzaj !== 'belka'), ...nowe];
}

function naPodporze(o: Extract<ObciazenieUkladu, { rodzaj: 'osiadanie' }>, podpora: PodporaWezla | undefined): ObciazenieUkladu[] {
  const ruch = Object.entries(o.ruch).filter(([r]) => podpora && podpora.wiezy[r as Ruch] !== 'wolny');

  if (ruch.length === Object.keys(o.ruch).length && podpora) return [o];

  return ruch.length === 0 ? [] : [{ ...o, ruch: Object.fromEntries(ruch) }];
}

function zOsiaNaPrecie(u: Uklad, o: ObciazenieUkladu): ObciazenieUkladu {
  if (o.rodzaj !== 'pojazd' || o.przejazd) return o;

  const L = dlugoscCiagu(u, o.prety);

  if (osiePozaPretem(o, L).length < o.osie.length) return o;

  const doPreta = o.osie.map(({ dx }) => Math.min(Math.max(o.x + dx, 0), L) - (o.x + dx));

  return { ...o, x: o.x + doPreta.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a)) };
}

export function uporzadkuj(u: Uklad): Uklad {
  const uzyte = new Set(u.prety.flatMap((p) => [p.od, p.do]));
  const wezly = u.wezly.filter((w) => uzyte.has(w.id));
  const sa = new Set(wezly.map((w) => w.id));
  const prety = new Map(u.prety.map((p) => [p.id, p]));
  const podpory = new Map(wezly.map((w) => [w.id, w.podpora]));
  const obciazenia = u.obciazenia.filter((o) => ('prety' in o ? o.prety.every((p) => prety.has(p)) : sa.has(o.wezel))).flatMap((o) => (o.rodzaj === 'osiadanie' ? naPodporze(o, podpory.get(o.wezel)) : [zOsiaNaPrecie(u, o)]));
  const zajete = new Set(obciazenia.map((o) => o.przypadek));
  const przypadki = u.przypadki.filter((p) => p.ciezarWlasny || zajete.has(p.id) || u.obwiednia);
  const [przekroje, materialy] = [new Set(u.prety.map((p) => p.przekroj)), new Set(u.prety.map((p) => p.material))];
  const laczniki = u.laczniki?.filter((l) => sa.has(l.a) && sa.has(l.b));

  const elementy = u.elementy?.filter((e) => {
    if (e.rodzaj === 'stopa') return sa.has(e.wezel);
    const [p, ...dalsze] = e.prety.map((id) => prety.get(id));

    if (!p) return false;
    const jednakowe = dalsze.every((q) => q && q.przekroj === p.przekroj && q.material === p.material && q.obrot === p.obrot);

    switch (e.rodzaj) {
      case 'belka': return jestZelbetowy(u, p) && dalsze.every((q) => q);
      case 'slup': return pasujeDoSlupa(u, e, p) && jednakowe;
      case 'belkaStalowa': return rodzajMaterialuPreta(u, p) === 'stal' && jestPrzekrojemStali(u.przekroje.find((s) => s.id === p.przekroj)) && jednakowe;
      default: return e satisfies never;
    }
  });

  const { ruchy: _, laczniki: __, elementy: ___, ...reszta } = u;
  const zostajace = new Set(przypadki.map((p) => p.id));

  const czysty = nazwijPrety({
    ...reszta, wezly: przegubyPodpor({ ...u, wezly }), obciazenia, przypadki: przypadki.length > 0 ? przypadki : pustyUklad().przypadki,
    przekroje: u.przekroje.filter((p) => przekroje.has(p.id)), materialy: u.materialy.filter((m) => materialy.has(m.id)),
    ...ruchy({ wezly, obciazenia }), ...(laczniki?.length && { laczniki }), ...(elementy?.length && { elementy }),
    ...(u.kombinacje && { kombinacje: u.kombinacje.map((k) => ({ ...k, mnozniki: Object.fromEntries(Object.entries(k.mnozniki).filter(([id]) => zostajace.has(id))) })) }),
  });

  return zKlimatem(czysty.elementy ? { ...czysty, elementy: belkiNaRyglach(czysty, czysty.elementy) } : czysty);
}

export interface Gabaryt {
  readonly h: number;
  readonly b: number;
}

export function gabaryt(s: PrzekrojUkladu): Gabaryt {
  if (s.rodzaj === 'ksztalt') return { h: s.ksztalt.h, b: 'b' in s.ksztalt ? s.ksztalt.b : 'bw' in s.ksztalt ? s.ksztalt.bw : s.ksztalt.h };

  if (s.rodzaj === 'kolo') return { h: s.srednica, b: s.srednica };

  return { h: s.h ?? 100, b: s.b ?? s.h ?? 100 };
}

export const jestZelbetowy = (u: Uklad, p: Pret): boolean =>
  !p.praca && u.przekroje.find((s) => s.id === p.przekroj)?.rodzaj === 'ksztalt' && u.materialy.find((m) => m.id === p.material)?.rodzaj === 'beton';

function pasujeDoSlupa(u: Uklad, { zbrojenie }: Extract<ElementUkladu, { rodzaj: 'slup' }>, p: Pret): boolean {
  const s = u.przekroje.find((q) => q.id === p.przekroj)!;
  const pasuje = zbrojenie.prety.uklad === 'okrag' ? s.rodzaj === 'kolo' : s.rodzaj === 'ksztalt' && s.ksztalt.ksztalt === 'prostokat';

  return pasuje && !p.praca && u.materialy.find((m) => m.id === p.material)?.rodzaj === 'beton';
}

export function naPrecie(a: Punkt, b: Punkt, p: Punkt): number | null {
  const L = odleglosc(a, b);

  if (L < TEN_SAM_WEZEL_M) return null;
  const t = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y) + (p.z - a.z) * (b.z - a.z)) / L ** 2;

  return t * L < TEN_SAM_WEZEL_M || (1 - t) * L < TEN_SAM_WEZEL_M || odleglosc(miedzy(a, b, t), p) > TEN_SAM_WEZEL_M ? null : t;
}

function podziel(u: Uklad, p: Pret, t: number, id: string): Uklad {
  const po = wstawWezel(u, p.id, dlugosc(u, p) * t, id);

  return { ...po, wezly: po.wezly.map((w) => (w.id === id ? { ...w, ...wMm(w) } : w)) };
}

export function skalujZbrojenie<T extends { prety: { odX: number; doX: number }[]; strzemiona: { odX: number; doX: number }[] }>(z: T, k: number): T {
  const razy = <G extends { odX: number; doX: number }>(g: G): G => ({ ...g, odX: g.odX * k, doX: g.doX * k });

  return { ...z, prety: z.prety.map(razy), strzemiona: z.strzemiona.map(razy) };
}

export function wezelW(u: Uklad, gdzie: Punkt): UkladZId {
  const p = wMm(gdzie);
  const stoi = u.wezly.find((w) => toSamo(w, p));

  if (stoi) return { u, id: stoi.id };
  const id = nowaLitera(u);

  const pod = u.prety.flatMap((q) => {
    const t = naPrecie(...konce(u, q), p);

    return t === null ? [] : [{ q, t }];
  });

  if (pod.length === 0) return { u: { ...u, wezly: [...u.wezly, { id, ...p }] }, id };
  let nowy = podziel(u, pod[0]!.q, pod[0]!.t, id);

  for (const { q, t } of pod.slice(1)) nowy = sklej(podziel(nowy, q, t, '\0'), '\0', id);

  return { u: nowy, id };
}

const naZywychPretach = (u: Uklad, zywe: ReadonlySet<string>) => (e: ElementUkladu): ElementUkladu[] => {
  if (!('prety' in e) || e.prety.every((id) => zywe.has(id))) return [e];
  const od = e.prety.findIndex((id) => zywe.has(id));

  if (e.rodzaj !== 'belka' || od < 0) return [];
  const dokad = e.prety.findIndex((id, i) => i > od && !zywe.has(id));
  const prety = e.prety.slice(od, dokad < 0 ? undefined : dokad);

  return [{ ...e, prety, zbrojenie: skalujZbrojenie(e.zbrojenie, dlugoscCiagu(u, prety) / dlugoscCiagu(u, e.prety)) }];
};

function sklej(u: Uklad, z: string, na: string): Uklad {
  const jak = (id: string) => (id === z ? na : id);
  const [stary, cel] = [wezel(u, z), wezel(u, na)];
  const zostaja = new Set<string>();

  const prety = u.prety.map((p) => ({ ...p, od: jak(p.od), do: jak(p.do) })).filter((p) => {
    const klucz = [p.od, p.do].toSorted().join('\n');

    if (p.od === p.do || zostaja.has(klucz)) return false;
    zostaja.add(klucz);

    return true;
  });

  const sa = new Set(prety.map((p) => p.id));

  return {
    ...u, prety,
    wezly: u.wezly.filter((w) => w.id !== z).map((w) => (w.id === na && !cel.podpora && stary.podpora ? { ...w, podpora: stary.podpora } : w)),
    obciazenia: u.obciazenia.flatMap((o): ObciazenieUkladu[] => (!('prety' in o) ? [{ ...o, wezel: jak(o.wezel) }] : o.prety.every((p) => sa.has(p)) ? [o] : czesciObciazenia(u, o).filter((c) => sa.has(c.prety[0]!)))),
    ...(u.laczniki && { laczniki: u.laczniki.map((l) => ({ ...l, a: jak(l.a), b: jak(l.b) })).filter((l) => l.a !== l.b) }),
    ...(u.elementy && { elementy: u.elementy.flatMap(naZywychPretach(u, sa)).map((e) => (e.rodzaj === 'stopa' ? { ...e, wezel: jak(e.wezel) } : e)) }),
  };
}

export const jestPionowy = (a: Punkt, b: Punkt): boolean => Math.hypot(b.x - a.x, b.z - a.z) < TEN_SAM_WEZEL_M;

export interface NowyPret {
  u: Uklad;
  koniec: string;
  pret: string | null;
}

export const jestWlasnymMaterialem = (m: Material): boolean => m.rodzaj === 'wlasny' && !tenSamMaterial(m, STAL);

export function materialNowego(u: Uklad, kratownica: boolean, profil: string | null): string | undefined {
  const [pierwszy, ...inne] = new Set(u.prety.map((p) => p.material));
  const stalowy = kratownica || profil !== null;
  const tegoSamegoRodzaju = u.prety.every((p) => zKsztaltemBetonu(u, p) !== stalowy);

  return inne.length === 0 && tegoSamegoRodzaju && jestKratownica(u) === kratownica ? pierwszy : undefined;
}

const zKsztaltemBetonu = (u: Uklad, p: Pret): boolean => ['ksztalt', 'kolo'].includes(u.przekroje.find((s) => s.id === p.przekroj)!.rodzaj);

export function dodajPret(u0: Uklad, od: Punkt, dokad: Punkt, kratownica = jestKratownica(u0), profil = wspolnyProfil(u0), jakRama = true): NowyPret {
  const a = wezelW(u0, od);
  const b = wezelW(a.u, dokad);
  const zwykly = kratownica || profil !== null ? STAL : BETON;
  const wspolny = b.u.materialy.find((m) => m.id === materialNowego(u0, kratownica, profil));
  const material = wspolny && (jakRama || !jestWlasnymMaterialem(wspolny)) ? wspolny.id : zwykly.id;
  let u = zMaterialem(b.u, zwykly);
  const [A, B] = [wezel(u, a.id), wezel(u, b.id)];

  if (A === B) return { u: uporzadkuj(u), koniec: b.id, pret: null };
  const przod = Math.abs(B.x - A.x) > TEN_SAM_WEZEL_M ? B.x > A.x : Math.abs(B.y - A.y) > TEN_SAM_WEZEL_M ? B.y > A.y : B.z < A.z;

  const po = u.wezly.flatMap((w) => {
    const t = naPrecie(A, B, w);

    return t === null ? [] : [{ w, t }];
  }).toSorted((x, y) => x.t - y.t).map(({ w }) => w);

  const ciag = [A, ...po, B];
  let ostatni: string | null = null;

  for (let i = 1; i < ciag.length; i++) {
    const [p, q] = przod ? [ciag[i - 1]!, ciag[i]!] : [ciag[i]!, ciag[i - 1]!];

    if (toSamo(p, q) || u.prety.some((s) => (s.od === p.id && s.do === q.id) || (s.od === q.id && s.do === p.id))) continue;
    const id = nowyId(u.prety, '\0p');
    let przekroj = RURA.id;

    if (profil !== null) ({ u, id: przekroj } = zProfilem(u, profil));
    else if (kratownica) u = u.przekroje.some((s) => s.id === RURA.id) ? u : { ...u, przekroje: [...u.przekroje, RURA] };
    else ({ u, id: przekroj } = zPrzekrojem(u, jestPionowy(p, q) ? SLUP : RYGIEL));
    u = { ...u, prety: [...u.prety, { id, od: p.id, do: q.id, przekroj, material, ...(kratownica && { praca: 'osiowa' }) }] };
    ostatni = `${p.id}${q.id}`;
  }

  return { u: uporzadkuj(kratownica && (u0.prety.length === 0 || jestKratownica(u0)) ? zPodzielonymiOsiowo(u) : u), koniec: b.id, pret: ostatni };
}

const zPodzielonymiOsiowo = (u: Uklad): Uklad => ({
  ...u,
  prety: u.prety.map((p) => {
    if (p.praca) return p;

    const { koniecOd: _, koniecDo: __, ...reszta } = p;

    return { ...reszta, praca: 'osiowa' };
  }),
});

export function usun(u: Uklad, ids: ReadonlySet<string>): Uklad {
  const prety = u.prety.filter((p) => !ids.has(p.id) && !ids.has(p.od) && !ids.has(p.do));
  const sa = new Set(prety.map((p) => p.id));
  const bezCzesci = u.obciazenia.flatMap((o) => (ids.has(o.id) ? [o.przypadek] : []));

  return uporzadkuj({
    ...jakoWlasne(u, new Set(bezCzesci)), prety, ...(u.elementy && { elementy: u.elementy.flatMap(naZywychPretach(u, sa)) }),
    obciazenia: u.obciazenia.flatMap((o) => (ids.has(o.id) ? [] : !('prety' in o) || o.prety.every((p) => sa.has(p)) ? [o] : czesciObciazenia(u, o).filter((c) => sa.has(c.prety[0]!)))),
  });
}

type NaPretach = Extract<ObciazenieUkladu, { prety: string[] }>;

export function czesciObciazenia(u: Uklad, o: NaPretach): NaPretach[] {
  if (o.prety.length === 1) return [o];
  let od = 0;

  return o.prety.flatMap((id, i): NaPretach[] => {
    const L = dlugosc(u, pret(u, id));
    const [a, b] = [od, od + L];
    od = b;
    const wspolne = { id: i === 0 ? o.id : `${o.id}/${i}`, prety: [id] };

    if ('x1' in o) {
      const [p, k] = [Math.max(o.x1, a), Math.min(o.x2, b)];

      if (k - p < TEN_SAM_WEZEL_M) return [];
      const w = (x: number, w1: number, w2: number) => w1 + ((w2 - w1) * (x - o.x1)) / (o.x2 - o.x1);

      return o.rodzaj === 'liniowe' ? [{ ...o, ...wspolne, x1: p - a, x2: k - a, q1: w(p, o.q1, o.q2), q2: w(k, o.q1, o.q2) }]
        : [{ ...o, ...wspolne, x1: p - a, x2: k - a, t1: w(p, o.t1, o.t2), t2: w(k, o.t1, o.t2) }];
    }

    if ('x' in o) return o.x >= a - 1e-9 && (o.x < b - 1e-9 || i === o.prety.length - 1) ? [{ ...o, ...wspolne, x: Math.max(0, o.x - a) }] : [];

    return [{ ...o, ...wspolne }];
  });
}

export function zWezlami(u: Uklad, polozenia: ReadonlyMap<string, Punkt>): Uklad {
  if ([...polozenia].every(([id, p]) => {
    const w = wezel(u, id);

    return w.x === p.x && w.y === p.y && w.z === p.z;
  })) return u;
  const nowy: Uklad = { ...u, wezly: u.wezly.map((w) => ({ ...w, ...polozenia.get(w.id) })) };

  return zKlimatem({
    ...nowy,
    obciazenia: u.obciazenia.map((o) => {
      if (!('prety' in o) || !('x' in o || 'x1' in o)) return o;
      const granice = o.prety.map((id) => [dlugosc(u, pret(u, id)), dlugosc(nowy, pret(nowy, id))] as const);

      const przenies = (x: number): number => {
        let [bylo, jest] = [0, 0];

        for (const [i, [L0, L1]] of granice.entries()) {
          if (x <= bylo + L0 + 1e-9 || i === granice.length - 1) return jest + ((x - bylo) * L1) / L0;
          bylo += L0;
          jest += L1;
        }

        return x;
      };

      return 'x1' in o ? { ...o, x1: przenies(o.x1), x2: przenies(o.x2) } : zOsiaNaPrecie(nowy, { ...o, x: przenies(o.x) });
    }),
    ...(u.elementy && { elementy: u.elementy.map((e) => (e.rodzaj === 'belka' ? { ...e, zbrojenie: skalujZbrojenie(e.zbrojenie, dlugoscCiagu(nowy, e.prety) / dlugoscCiagu(u, e.prety)) } : e)) }),
  });
}

const zPartnerem = (u: Uklad, id: string): string[] => [id, ...(u.laczniki ?? []).flatMap((l) => (l.a === id ? [l.b] : l.b === id ? [l.a] : []))];

export function przesunWezel(u: Uklad, id: string, dokad: Punkt): Uklad {
  const p = wMm(dokad);

  if (zPartnerem(u, id).some((w) => wWezle(u, w).some((q) => toSamo(wezel(u, q.od === w ? q.do : q.od), p)))) return u;
  const nowy = zWezlami(u, new Map(zPartnerem(u, id).map((w) => [w, p])));

  if (nowy === u) return u;
  const { ruchy: _, ...bez } = nowy;

  return { ...bez, ...ruchy(nowy) };
}

export function osadzWezel(u: Uklad, id: string): Uklad {
  const w = wezel(u, id);
  const razem = new Set(zPartnerem(u, id));
  const inny = u.wezly.find((q) => !razem.has(q.id) && toSamo(q, w));

  if (inny) return uporzadkuj(sklej(u, id, inny.id));

  const pod = u.prety.flatMap((q) => {
    const t = q.od === id || q.do === id ? null : naPrecie(...konce(u, q), w);

    return t === null ? [] : [{ q, t }];
  });

  return uporzadkuj(pod.reduce((s, { q, t }) => sklej(podziel(s, q, t, '\0'), '\0', id), u));
}

export function linie({ wezly }: Pick<Uklad, 'wezly'>, os: Os): number[] {
  const wynik: number[] = [];

  for (const v of wezly.map((w) => w[os]).toSorted((a, b) => a - b)) if (wynik.length === 0 || v - wynik.at(-1)! > 5e-3) wynik.push(v);

  return wynik;
}

export function rozsun(u: Uklad, os: Os, odcinek: number, nowy: number): Uklad {
  const l = linie(u, os);
  const d = nowy - (l[odcinek + 1]! - l[odcinek]!);
  const zaLinia = (w: Punkt) => (os === 'z' ? w.z < l[odcinek]! + 5e-3 : w[os] > l[odcinek + 1]! - 5e-3);

  return uporzadkuj(zWezlami(u, new Map(u.wezly.filter(zaLinia).map((w) => [w.id, { x: w.x, y: w.y, z: w.z, [os]: doMm(w[os] + (os === 'z' ? -d : d)) }]))));
}

export function ustawDlugosc(u: Uklad, id: string, nowa: number, wolny?: string): Uklad {
  const p = pret(u, id);
  const [a, b] = konce(u, p);
  const L = odleglosc(a, b);
  const os = OSIE.find((k) => Math.abs(Math.abs(b[k] - a[k]) - L) < TEN_SAM_WEZEL_M);
  const swobodny = wolny !== undefined && wWezle(u, wolny).length === 1;

  if (os && !swobodny) {
    const l = linie(u, os);
    const [od, dokad] = [Math.min(a[os], b[os]), Math.max(a[os], b[os])];
    const w = (v: number) => l.findIndex((q) => Math.abs(q - v) < 5e-3);
    const i = os === 'z' ? w(od) : w(dokad) - 1;

    return rozsun(u, os, i, l[i + 1]! - l[i]! + nowa - L);
  }

  const [stoi, idzie] = wolny === p.od ? [b, a] : [a, b];

  return osadzWezel(przesunWezel(u, idzie.id, miedzy(stoi, idzie, nowa / L)), idzie.id);
}

export const wzgledem = (od: Punkt, [prawo, gora, glab = 0]: readonly number[]): Punkt => wMm({ x: od.x + prawo!, y: od.y + (gora ?? 0), z: od.z - glab });

const nazwaKopii = (id: string): string => `\0${id}`;

export function powielWGlab(u: Uklad, odstep: number): Uklad {
  const tyl = Math.min(...u.wezly.map((w) => w.z));
  const rzad = u.wezly.filter((w) => Math.abs(w.z - tyl) < TEN_SAM_WEZEL_M);
  const kopia = new Map<string, string>();
  const wezly = [...u.wezly];

  for (const w of rzad) {
    const id = nowaLitera({ ...u, wezly });
    kopia.set(w.id, id);
    wezly.push({ ...w, id, z: doMm(w.z - odstep) });
  }

  const wTyle = u.prety.filter((p) => kopia.has(p.od) && kopia.has(p.do));
  const skopiowane = new Set(wTyle.map((p) => p.id));

  const nowy = {
    ...u, wezly, prety: [...u.prety, ...wTyle.map((p) => ({ ...p, id: nazwaKopii(p.id), od: kopia.get(p.od)!, do: kopia.get(p.do)! }))],
    obciazenia: u.obciazenia.flatMap((o) => {
      const jest = 'prety' in o ? o.prety.every((p) => skopiowane.has(p)) : kopia.has(o.wezel);

      if (!jest) return [o];
      const id = nowyId([...u.obciazenia, { id: '' }], `${o.id}-`);

      return [o, 'prety' in o ? { ...o, id, prety: o.prety.map(nazwaKopii) } : { ...o, id, wezel: kopia.get(o.wezel)! }];
    }),
    ...(u.elementy && { elementy: u.elementy.flatMap((e) => ('prety' in e && skopiowane.has(e.prety[0]!) ? [e, { ...e, id: nazwaKopii(e.id), prety: e.prety.map(nazwaKopii) }] : [e])) }),
  };

  const laczone = rzad.filter((w) => !w.podpora);

  return laczone.reduce((s, w) => dodajPret(s, w, { ...w, z: w.z - odstep }).u, uporzadkuj(nowy));
}

export interface Skrzyzowanie {
  miejsce: Punkt;
  prety: [string, string];
}

const iloczyn = (m: readonly number[], n: readonly number[]): number => m[0]! * n[0]! + m[1]! * n[1]! + m[2]! * n[2]!;

function znajdzSkrzyzowania(wezly: Uklad['wezly'], prety: Uklad['prety']): Skrzyzowanie[] {
  const wynik: Skrzyzowanie[] = [];
  const w = wezlyPoId(wezly);

  for (const [i, p] of prety.entries()) {
    for (const q of prety.slice(i + 1)) {
      if (p.od === q.od || p.od === q.do || p.do === q.od || p.do === q.do) continue;
      const [A, B, C, D] = [w.get(p.od)!, w.get(p.do)!, w.get(q.od)!, w.get(q.do)!];
      const roznica = (m: Punkt, n: Punkt) => [m.x - n.x, m.y - n.y, m.z - n.z] as const;
      const [d, e, r] = [roznica(B, A), roznica(D, C), roznica(A, C)];
      const [a, b, c, f, g] = [iloczyn(d, d), iloczyn(d, e), iloczyn(e, e), iloczyn(d, r), iloczyn(e, r)];
      const wyznacznik = a * c - b * b;

      if (wyznacznik < 1e-9 * a * c) continue;
      const [t, s] = [(b * g - c * f) / wyznacznik, (a * g - b * f) / wyznacznik];
      const P = miedzy(A, B, t);

      if (Math.min(t, 1 - t) * Math.sqrt(a) < TEN_SAM_WEZEL_M || Math.min(s, 1 - s) * Math.sqrt(c) < TEN_SAM_WEZEL_M || odleglosc(P, miedzy(C, D, s)) > TEN_SAM_WEZEL_M) continue;
      wynik.push({ miejsce: wMm(P), prety: [p.id, q.id] });
    }
  }

  return wynik;
}

const skrzyzowaniaPretow = razNa((wezly: Uklad['wezly'], prety: Uklad['prety']): readonly Skrzyzowanie[] => znajdzSkrzyzowania(wezly, prety));

export const skrzyzowania = (u: Uklad): readonly Skrzyzowanie[] => skrzyzowaniaPretow(u.wezly, u.prety);

export function poloz(u: Uklad, { miejsce, prety: [p, q] }: Skrzyzowanie): Uklad {
  let nowy = u;

  const ids = [p, q].map((id) => {
    const s = pret(nowy, id);
    const litera = nowaLitera(nowy);
    nowy = podziel(nowy, s, naPrecie(...konce(nowy, s), miejsce)!, litera);

    return litera;
  }) as [string, string];

  return uporzadkuj({ ...nowy, laczniki: [...(nowy.laczniki ?? []), { id: `${ids[0]} na ${ids[1]}`, a: ids[0], b: ids[1], wiezy: { y: 'zablokowany' } }] });
}

export const polacz = (u: Uklad, { miejsce }: Pick<Skrzyzowanie, 'miejsce'>): Uklad => uporzadkuj(wezelW(u, miejsce).u);

export const zespol = (u: Uklad, idLacznika: string): Uklad => {
  const l = u.laczniki!.find((q) => q.id === idLacznika)!;

  return uporzadkuj(sklej(u, l.b, l.a));
};

export type Koniec = 'od' | 'do';

const pole = (k: Koniec) => (k === 'od' ? 'koniecOd' : 'koniecDo');

export const maPrzegub = (p: Pret, k: Koniec): boolean => p.praca === 'osiowa' || p[pole(k)]?.obrot === 'wolny';

function zPrzegubem(p: Pret, k: Koniec, tak: boolean): Pret {
  const { [pole(k)]: stary, ...reszta } = p;
  const { obrot: _, obrotWBok: __, ...inne } = stary ?? {};
  const koniec = tak ? { ...inne, obrot: 'wolny', obrotWBok: 'wolny' } as const : inne;

  return Object.keys(koniec).length > 0 ? { ...reszta, [pole(k)]: koniec } : reszta;
}

export const przelaczPrzegub = (u: Uklad, id: string, k: Koniec): Uklad => uporzadkuj({ ...u, prety: u.prety.map((p) => (p.id === id && !p.praca ? zPrzegubem(p, k, !maPrzegub(p, k)) : p)) });

export const jestPrzegubem = (u: Uklad, id: string): boolean => {
  const l = wWezle(u, id);

  return l.length > 1 && l.every((p) => maPrzegub(p, p.od === id ? 'od' : 'do'));
};

export function przelaczPrzegubWezla(u: Uklad, id: string): Uklad {
  const tak = !wWezle(u, id).every((p) => maPrzegub(p, p.od === id ? 'od' : 'do'));

  return uporzadkuj({ ...u, prety: u.prety.map((p) => (p.praca || (p.od !== id && p.do !== id) ? p : zPrzegubem(p, p.od === id ? 'od' : 'do', tak))) });
}

export const jestKratownica = ({ prety }: Uklad): boolean => prety.length > 0 && prety.every((p) => p.praca === 'osiowa');

export function ustawKratownice(u: Uklad, tak: boolean): Uklad {
  let nowy = zMaterialem(u, tak ? STAL : BETON);

  if (tak && !nowy.przekroje.some((s) => s.id === RURA.id)) nowy = { ...nowy, przekroje: [...nowy.przekroje, RURA] };

  const prety = nowy.prety.map((p): Pret => {
    if (tak === (p.praca === 'osiowa')) return p;
    const { praca: _, koniecOd: __, koniecDo: ___, ...reszta } = p;
    const stalowy = jestProfilem(nowy.przekroje.find((q) => q.id === p.przekroj));

    if (stalowy) return tak ? { ...reszta, praca: 'osiowa' } : reszta;

    if (tak) return { ...reszta, praca: 'osiowa', przekroj: RURA.id, material: STAL.id };
    const s = zPrzekrojem(nowy, jestPionowy(...konce(nowy, p)) ? SLUP : RYGIEL);
    nowy = s.u;

    return { ...reszta, przekroj: s.id, material: BETON.id };
  });

  return uporzadkuj({ ...nowy, prety });
}

export const typyPretow = (u: Uklad): PrzekrojUkladu[] => u.przekroje.filter((s) => u.prety.some((p) => p.przekroj === s.id));

export function ustawKsztalt(u: Uklad, prety: ReadonlySet<string>, ksztalt: Przekroj): Uklad {
  const s = zPrzekrojem(u, ksztalt);

  return uporzadkuj({ ...s.u, prety: s.u.prety.map((p) => (prety.has(p.id) ? { ...p, przekroj: s.id } : p)) });
}

export const zmienTyp = (u: Uklad, id: string, ksztalt: Przekroj): Uklad => ({ ...u, przekroje: u.przekroje.map((s) => (s.id === id && s.rodzaj === 'ksztalt' ? { ...s, ksztalt } : s)) });

export function nastepnyTyp(u: Uklad, id: string): Uklad {
  const typy = typyPretow(u).filter((t) => t.rodzaj === 'ksztalt');
  const p = pret(u, id);
  const i = typy.findIndex((t) => t.id === p.przekroj);

  if (i < 0) return u;

  if (typy.length > 1) return uporzadkuj({ ...u, prety: u.prety.map((q) => (q === p ? { ...p, przekroj: typy[(i + 1) % typy.length]!.id } : q)) });

  return ustawKsztalt(u, new Set([id]), JSON.stringify(typy[i]!.ksztalt) === JSON.stringify(SLUP) ? RYGIEL : SLUP);
}

export const KIERUNKI = { dol: [0, -1, 0], gora: [0, 1, 0], prawo: [1, 0, 0], lewo: [-1, 0, 0], glab: [0, 0, -1], przod: [0, 0, 1] } as const satisfies Record<string, Wektor>;

export type IdKierunku = keyof typeof KIERUNKI;

export type SilaRamy = Extract<ObciazenieUkladu, { rodzaj: 'silaWezla' | 'sila' | 'liniowe' }>;

export const maKierunek = (o: ObciazenieUkladu): o is SilaRamy => o.rodzaj === 'silaWezla' || o.rodzaj === 'sila' || o.rodzaj === 'liniowe';

export function kierunekObciazenia(u: Uklad, o: SilaRamy, idPreta: string | undefined = ('prety' in o ? o.prety[0] : undefined)): Wektor {
  const k = kierunekSily(o);

  if (o.rodzaj === 'silaWezla' || o.wzgledem !== 'preta' || idPreta === undefined) return k;
  const p = pret(u, idPreta);
  const { osie } = osiePreta(...konce(u, p), p.obrot);
  const [x, y, z] = [wiersz(osie, 0), wiersz(osie, 1), wiersz(osie, 2)];
  const w = (i: 0 | 1 | 2) => k[0] * x[i] + k[1] * y[i] + k[2] * z[i];

  return [w(0), w(1), w(2)];
}

export const ktoryKierunek = (u: Uklad, o: SilaRamy): IdKierunku | null => {
  const k = kierunekObciazenia(u, o);

  return (Object.keys(KIERUNKI) as IdKierunku[]).find((id) => KIERUNKI[id].every((v, i) => Math.abs(v - k[i]!) < 1e-6)) ?? null;
};

interface KatyKierunku {
  readonly kat?: number;
  readonly pochylenie?: number;
}

const katy = (k: IdKierunku): KatyKierunku => {
  const { kat, pochylenie } = katyKierunku(KIERUNKI[k]);

  return { ...(kat !== 0 && { kat }), ...(pochylenie !== 0 && { pochylenie }) };
};

export const wartoscObciazenia = (o: ObciazenieUkladu): number => ('P' in o ? o.P : 'q1' in o ? o.q1 : 'M' in o ? o.M : 'T' in o ? o.T : 0);

export const zWartoscia = <T extends ObciazenieUkladu>(o: T, v: number): T => ('P' in o ? { ...o, P: v } : 'q1' in o ? { ...o, q1: v, q2: v } : 'M' in o ? { ...o, M: v } : o);

export function jakoWlasne(u: Uklad, przypadki: ReadonlySet<string | undefined>): Uklad {
  if (!u.przypadki.some((p) => jestZKlimatu(p) && przypadki.has(p.id))) return u;

  return { ...u, przypadki: u.przypadki.map((p) => {
    if (!przypadki.has(p.id) || !('zKlimatu' in p)) return p;
    const { zKlimatu: _, ...wlasny } = p;

    return wlasny;
  }) };
}

export function zmienObciazenie(u: Uklad, id: string, f: (o: ObciazenieUkladu) => ObciazenieUkladu): Uklad {
  const zmieniane = u.obciazenia.find((o) => o.id === id);

  if (!zmieniane) return u;
  const nowe = f(zmieniane);

  return uporzadkuj({ ...jakoWlasne(u, new Set([zmieniane.przypadek, nowe.przypadek])), obciazenia: u.obciazenia.map((o) => (o === zmieniane ? nowe : o)) });
}

export const pochyly = (u: Uklad, p: Pret): boolean => {
  const [a, b] = konce(u, p);

  return !jestPionowy(a, b) && Math.abs(b.y - a.y) > TEN_SAM_WEZEL_M;
};

export function wKierunku(u: Uklad, o: SilaRamy, k: IdKierunku): SilaRamy {
  const { kat: _, pochylenie: __, ...bez } = o;
  const nowe = { ...bez, ...katy(k) } as SilaRamy;

  if (nowe.rodzaj !== 'liniowe') return nowe;
  const { naRzut: ___, wzgledem: ____, ...liniowe } = nowe;

  return { ...liniowe, ...((k === 'dol' || k === 'gora') && liniowe.prety.some((p) => pochyly(u, pret(u, p))) && { naRzut: true }) };
}

export function zPrzypadkiem(u: Uklad, dzialanie: IdOddzialywania, obustronny = false): UkladZId {
  const jest = u.przypadki.find((p) => p.dzialanie === dzialanie && !p.ciezarWlasny && (p.obustronny ?? false) === obustronny);

  return jest ? { u, id: jest.id } : nowyPrzypadek(u, dzialanie, obustronny);
}

export function nowyPrzypadek(u: Uklad, dzialanie: IdOddzialywania, obustronny = false): UkladZId {
  const id = u.przypadki.some((p) => p.id === dzialanie) ? nowyId(u.przypadki, `${dzialanie}-`) : dzialanie;

  return { u: { ...u, przypadki: [...u.przypadki, zRelacja({ id, nazwa: '', ...(obustronny && { obustronny }) }, dzialanie, relacjaNaStart(dzialanie))] }, id };
}

const naSchemat = (u: Uklad, schemat: string | undefined): UkladZId => (schemat !== undefined && u.przypadki.some((p) => p.id === schemat) ? { u: jakoWlasne(u, new Set([schemat])), id: schemat } : zPrzypadkiem(u, 'A'));

export function ustawPochodzenie(u: Uklad, id: string, dzialanie: IdOddzialywania): Uklad {
  const o = u.obciazenia.find((q) => q.id === id)!;
  const s = zPrzypadkiem(u, dzialanie, u.przypadki.find((p) => p.id === o.przypadek)!.obustronny);

  return zmienObciazenie(s.u, id, (jest) => ({ ...jest, przypadek: s.id }));
}

export function zParametrami(u: Uklad, przed: Parametry, po: Parametry): Uklad {
  if (!u.obwiednia) return u;
  const zmienione = KOMBINACYJNE.filter((k) => przed[k] !== po[k]);

  return zmienione.length === 0 ? u : { ...u, obwiednia: { ...u.obwiednia, ...Object.fromEntries(zmienione.map((k) => [k, po[k]])) } };
}

export const pochodzenie = (u: Uklad, o: ObciazenieUkladu): IdOddzialywania => u.przypadki.find((p) => p.id === o.przypadek)!.dzialanie;

export const maCiezar = (u: Uklad): boolean => u.przypadki.some((p) => p.ciezarWlasny);

export const zCiezarem = (u: Uklad, tak: boolean): Uklad => uporzadkuj({
  ...u, przypadki: [...(tak ? [{ id: ID_CIEZARU_WLASNEGO, nazwa: 'Ciężar własny', dzialanie: 'G', ciezarWlasny: true } as const] : []), ...u.przypadki.filter((p) => !p.ciezarWlasny)],
});

export type Miejsce = { wezel: string } | { pret: string; t: number };

export function dodajSile(u0: Uklad, m: Miejsce, P: number, k: IdKierunku, schemat?: string): UkladZId {
  const { u, id: przypadek } = naSchemat(u0, schemat);
  const id = nowyId(u.obciazenia, 's');

  const o: ObciazenieUkladu = 'wezel' in m ? { id, przypadek, rodzaj: 'silaWezla', wezel: m.wezel, P, ...katy(k) }
    : { id, przypadek, rodzaj: 'sila', prety: [m.pret], x: doMm(m.t * dlugosc(u, pret(u, m.pret))), P, ...katy(k) };

  return { u: uporzadkuj({ ...u, obciazenia: [...u.obciazenia, o] }), id };
}

export function dodajRozlozone(u0: Uklad, idPreta: string, q: number, k: IdKierunku, schemat?: string): UkladZId {
  const { u, id: przypadek } = naSchemat(u0, schemat);
  const id = nowyId(u.obciazenia, 'q');
  const o = wKierunku(u, { id, przypadek, rodzaj: 'liniowe', prety: [idPreta], x1: 0, x2: dlugosc(u, pret(u, idPreta)), q1: q, q2: q }, k);

  return { u: uporzadkuj({ ...u, obciazenia: [...u.obciazenia, o] }), id };
}

export function dodajMoment(u0: Uklad, m: Miejsce, M: number, schemat?: string): UkladZId {
  const { u, id: przypadek } = naSchemat(u0, schemat);
  const id = nowyId(u.obciazenia, 'm');
  const o: ObciazenieUkladu = 'wezel' in m ? { id, przypadek, rodzaj: 'momentWezla', wezel: m.wezel, M } : { id, przypadek, rodzaj: 'moment', prety: [m.pret], x: doMm(m.t * dlugosc(u, pret(u, m.pret))), M };

  return { u: uporzadkuj({ ...u, obciazenia: [...u.obciazenia, o] }), id };
}

export type Rola = 'slup' | 'rygiel' | 'pret';

export function rola(u: Uklad, p: Pret): Rola {
  if (p.praca === 'osiowa') return 'pret';
  const [a, b] = konce(u, p);
  const [poziomo, pionowo] = [Math.hypot(b.x - a.x, b.z - a.z), Math.abs(b.y - a.y)];

  return pionowo > 5 * poziomo ? 'slup' : pionowo <= poziomo ? 'rygiel' : 'pret';
}

const NAZWA_ROLI: Record<Rola, string> = { slup: 'Słup', rygiel: 'Rygiel', pret: 'Pręt' };

export const oznaczenieCiagu = (u: Uklad, p: Pret): string => {
  const ciag = ciagPreta(u, p.id);

  return ciag.length === 1 ? p.id : `${pret(u, ciag[0]!).od}${pret(u, ciag.at(-1)!).do}`;
};

export const nazwaPreta = (u: Uklad, p: Pret): string => `${NAZWA_ROLI[rola(u, p)]} ${p.id}`;

export const nazwaRygla = (u: Uklad, p: Pret): string => `${NAZWA_ROLI[rola(u, p)]} ${oznaczenieCiagu(u, p)}`;

export const nazwaPoRoli = (u: Uklad, p: Pret): string => (rola(u, p) === 'slup' ? nazwaPreta(u, p) : nazwaRygla(u, p));

export const wPrecie = (u: Uklad, p: Pret): string => `w ${{ slup: 'słupie', rygiel: 'ryglu', pret: 'pręcie' }[rola(u, p)]} ${oznaczenieCiagu(u, p)}`;

export const nazwaStopy = (idWezla: string): string => `Stopa ${idWezla}`;

export const podSlupem = (idWezla: string): string => `Pod słupem ${idWezla}`;
