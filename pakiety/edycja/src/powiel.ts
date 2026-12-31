import type { ObciazenieUkladu, PrzypadekUkladu, Uklad } from '@strzemie/uklady';
import { jestZKlimatu, kierunekSily } from '@strzemie/uklady';
import { wymagane } from '@strzemie/silnik/krotki';
import { przeksztalc, type Przeksztalcenie } from './przeksztalcenie.ts';
import { dodajPret, konce, naPrecie, nowaLitera, nowyId, odleglosc, podziel, sklej, TEN_SAM_WEZEL_M, uporzadkuj, usun, wezelW, wMm, zajeteTakzePrzezCzesci, type Punkt } from './uklad.ts';

export interface Zaznaczone {
  readonly co: 'wezly' | 'prety';
  readonly ids: readonly string[];
}

export function pretyZaznaczonego(u: Uklad, zaznaczone: Zaznaczone | null): string[] {
  if (zaznaczone === null) return u.prety.map((p) => p.id);
  const ids = new Set(zaznaczone.ids);

  return u.prety.filter((p) => (zaznaczone.co === 'prety' ? ids.has(p.id) : ids.has(p.od) && ids.has(p.do))).map((p) => p.id);
}

export function wytnij(u: Uklad, prety: readonly string[]): Uklad | null {
  const zostaja = new Set(prety);
  const zKlimatu = new Set(u.przypadki.filter(jestZKlimatu).map((p) => p.id));
  const { klimat: _, obwiednia: __, kombinacje: ___, ...bez } = u;
  const bezKlimatu = { ...bez, obciazenia: u.obciazenia.filter((o) => !zKlimatu.has(o.przypadek)) };
  const kawalek = usun(bezKlimatu, new Set(u.prety.flatMap((p) => (zostaja.has(p.id) ? [] : [p.id]))));

  return kawalek.prety.length === 0 ? null : kawalek;
}

const bezNumeru = (rzecz: { readonly id: string }): string => JSON.stringify(Object.entries<unknown>(rzecz).filter(([k, v]) => k !== 'id' && v !== undefined).toSorted(([a], [b]) => (a < b ? -1 : 1)));

interface Dolaczone<T> {
  readonly lista: T[];
  readonly nowe: ReadonlyMap<string, string>;
}

function dolacz<T extends { id: string }>(sa: readonly T[], dochodza: readonly T[], tenSam: (a: T, b: T) => boolean = (a, b) => bezNumeru(a) === bezNumeru(b)): Dolaczone<T> {
  const lista = [...sa];

  const nowe = new Map(dochodza.map((q) => {
    const jest = lista.find((r) => tenSam(r, q));

    if (jest) return [q.id, jest.id];
    const id = lista.some((r) => r.id === q.id) ? nowyId(lista, `${q.id}-`) : q.id;
    lista.push({ ...q, id });

    return [q.id, id];
  }));

  return { lista, nowe };
}

const tenSamSchemat = (a: PrzypadekUkladu, b: PrzypadekUkladu): boolean => (a.ciezarWlasny ?? false) === (b.ciezarWlasny ?? false) && a.dzialanie === b.dzialanie && (a.id === b.id || a.nazwa === b.nazwa);

const KROPKA = 1e-6;

function wTeSameStrone(a: ObciazenieUkladu, b: ObciazenieUkladu): boolean {
  if (a.przypadek !== b.przypadek || a.rodzaj !== b.rodzaj) return false;

  if (a.rodzaj === 'silaWezla' && b.rodzaj === 'silaWezla') {
    const [p, q] = [kierunekSily(a), kierunekSily(b)];

    return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < KROPKA;
  }

  return true;
}

const tePary = (od: string, dokad: string): string => [od, dokad].toSorted((a, b) => (a < b ? -1 : 1)).join('\n');

const ROBOCZY = '\u0001';

const roboczo = (id: string): string => `${ROBOCZY}${id}`;

function przemianowany(k: Uklad): Uklad {
  const n = roboczo;

  return {
    ...k, wezly: k.wezly.map((w) => ({ ...w, id: n(w.id) })), prety: k.prety.map((p) => ({ ...p, id: n(p.id), od: n(p.od), do: n(p.do) })),
    obciazenia: k.obciazenia.map((o) => ('prety' in o ? { ...o, prety: o.prety.map(n) } : { ...o, wezel: n(o.wezel) })),
    ...(k.laczniki && { laczniki: k.laczniki.map((l) => ({ ...l, id: n(l.id), a: n(l.a), b: n(l.b) })) }),
    ...(k.elementy && { elementy: k.elementy.map((e) => (e.rodzaj === 'stopa' ? { ...e, wezel: n(e.wezel) } : { ...e, prety: e.prety.map(n) })) }),
  };
}

function bezPowtorzonych(k: Uklad, u: Uklad): Uklad {
  const w = new Map(k.wezly.map((q) => [q.id, u.wezly.find((r) => odleglosc(q, r) < TEN_SAM_WEZEL_M)?.id]));
  const stoja = new Set(u.prety.map((p) => tePary(p.od, p.do)));

  const powtorzone = k.prety.filter((p) => {
    const [a, b] = [w.get(p.od), w.get(p.do)];

    return a !== undefined && b !== undefined && stoja.has(tePary(a, b));
  });

  return powtorzone.length === 0 ? k : usun(k, new Set(powtorzone.map((p) => p.id)));
}

export interface Wklejone {
  readonly u: Uklad;
  readonly prety: readonly string[];
}

function wklej(cel: Uklad, kawalek: Uklad): Wklejone {
  let u = cel;

  for (const w of kawalek.wezly) if (u.prety.some((p) => naPrecie(...konce(u, p), w) !== null)) ({ u } = wezelW(u, w));
  const k = przemianowany(bezPowtorzonych(kawalek, u));
  const materialy = dolacz(u.materialy, k.materialy);
  const przekroje = dolacz(u.przekroje, k.przekroje);
  const przypadki = dolacz(u.przypadki, k.przypadki.filter((p) => k.obciazenia.some((o) => o.przypadek === p.id)), tenSamSchemat);

  const wspolne = new Map(k.wezly.flatMap((w) => {
    const stoi = u.wezly.find((q) => odleglosc(q, w) < TEN_SAM_WEZEL_M);

    return stoi ? [[w.id, stoi] as const] : [];
  }));

  const wW = (id: string): string => wspolne.get(id)?.id ?? id;
  const obciazenia = [...u.obciazenia];

  for (const o of k.obciazenia) {
    const id = zajeteTakzePrzezCzesci(obciazenia, o.id) ? nowyId(obciazenia, `${o.id}-`) : o.id;
    const przypadek = wymagane(przypadki.nowe.get(o.przypadek), 'schemat obciążenia');
    const nowe: ObciazenieUkladu = 'prety' in o ? { ...o, id, przypadek } : { ...o, id, przypadek, wezel: wW(o.wezel) };

    if ('wezel' in nowe && wspolne.has('wezel' in o ? o.wezel : '') && obciazenia.some((q) => 'wezel' in q && q.wezel === nowe.wezel && wTeSameStrone(q, nowe))) continue;
    obciazenia.push(nowe);
  }

  const zajete = [...(u.elementy ?? [])];

  for (const e of k.elementy ?? []) {
    if (e.rodzaj === 'stopa' && zajete.some((q) => q.rodzaj === 'stopa' && q.wezel === wW(e.wezel))) continue;
    const id = nowyId(zajete, 'e');
    zajete.push(e.rodzaj === 'stopa' ? { ...e, id, wezel: wW(e.wezel) } : { ...e, id });
  }

  const dochodzace = new Set(k.prety.map((p) => p.id));

  let nowy: Uklad = {
    ...u, materialy: materialy.lista, przekroje: przekroje.lista, przypadki: przypadki.lista, obciazenia,
    wezly: [...u.wezly, ...k.wezly.filter((w) => !wspolne.has(w.id))],
    prety: [...u.prety, ...k.prety.map((p) => ({ ...p, od: wW(p.od), do: wW(p.do), przekroj: wymagane(przekroje.nowe.get(p.przekroj), 'przekrój'), ...(p.material !== undefined && { material: wymagane(materialy.nowe.get(p.material), 'materiał') }) }))],
    ...(k.laczniki && { laczniki: [...(u.laczniki ?? []), ...k.laczniki.map((l) => ({ ...l, a: wW(l.a), b: wW(l.b) }))] }),
    ...(zajete.length > 0 && { elementy: zajete }),
  };

  for (const w of u.wezly) {
    for (const p of nowy.prety.filter((q) => dochodzace.has(q.id) && q.od !== w.id && q.do !== w.id)) {
      const t = naPrecie(...konce(nowy, p), w);

      if (t === null) continue;
      const przed = new Set(nowy.prety.map((q) => q.id));
      nowy = sklej(podziel(nowy, p, t, ROBOCZY), ROBOCZY, w.id);

      for (const q of nowy.prety) if (!przed.has(q.id)) dochodzace.add(q.id);
    }
  }

  return { u: nowy, prety: [...dochodzace] };
}

function zLiterami(u: Uklad, prety: readonly string[]): Wklejone {
  let nazwany = u;

  for (const w of u.wezly.filter((q) => q.id.startsWith(ROBOCZY))) {
    nazwany = nazwijWezel(nazwany, { stary: w.id, nowy: nowaLitera(nazwany) });
  }

  const pary = new Set(nazwany.prety.filter((p) => prety.includes(p.id)).map((p) => tePary(p.od, p.do)));
  const gotowy = uporzadkuj(nazwany);

  return { u: gotowy, prety: gotowy.prety.filter((p) => pary.has(tePary(p.od, p.do))).map((p) => p.id) };
}

function nazwijWezel(u: Uklad, { stary, nowy }: { stary: string; nowy: string }): Uklad {
  const n = (id: string): string => (id === stary ? nowy : id);

  return {
    ...u, wezly: u.wezly.map((w) => (w.id === stary ? { ...w, id: nowy } : w)), prety: u.prety.map((p) => (p.od === stary || p.do === stary ? { ...p, od: n(p.od), do: n(p.do) } : p)),
    obciazenia: u.obciazenia.map((o) => ('wezel' in o ? { ...o, wezel: n(o.wezel) } : o)),
    ...(u.laczniki && { laczniki: u.laczniki.map((l) => ({ ...l, a: n(l.a), b: n(l.b) })) }),
    ...(u.elementy && { elementy: u.elementy.map((e) => (e.rodzaj === 'stopa' ? { ...e, wezel: n(e.wezel) } : e)) }),
  };
}

const W_BOK_M = 1e-3;

export const laczySame = (jak: readonly Przeksztalcenie[]): boolean => jak.length > 0 && jak.every((t) => t.rodzaj === 'przesuniecie' && Math.hypot(t.o.x, t.o.y) < W_BOK_M);

export interface Powielenie {
  readonly kawalek: Uklad;
  readonly jak: readonly Przeksztalcenie[];
  readonly polacz: boolean;
}

const naMilimetry = (k: Uklad): Uklad => ({ ...k, wezly: k.wezly.map((w) => ({ ...w, ...wMm(w) })) });

export function powiel(u: Uklad, { kawalek, jak, polacz }: Powielenie): Wklejone {
  const kopie = jak.map((t) => (t.rodzaj === 'obrot' ? naMilimetry(przeksztalc(kawalek, t)) : przeksztalc(kawalek, t)));

  const wklejone = kopie.reduce<Wklejone>((r, k) => {
    const s = wklej(r.u, k);

    return zLiterami(s.u, [...r.prety, ...s.prety]);
  }, { u, prety: [] });

  if (!polacz) return wklejone;
  const rzedy = [kawalek, ...kopie];

  const laczone = kawalek.wezly.flatMap((w, i) => (w.podpora ? [] : kopie.map((k, nr): readonly [Punkt, Punkt] => [wymagane(rzedy[nr]?.wezly[i], 'węzeł wzoru'), wymagane(k.wezly[i], 'węzeł kopii')])));

  return { u: laczone.reduce((s, [a, b]) => dodajPret(s, a, b).u, wklejone.u), prety: wklejone.prety };
}
