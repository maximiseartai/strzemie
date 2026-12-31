import {
  GRANICE, nachodzacePodpory, nowaPodpora, oparcieWProjekcie, przegubNadPodpora, RODZAJE_PRZEGUBOW, trzyma, rozpietosciPrzesel, ukladStatyczny, zaokraglijX, zmienUklad, type GrupaPretow, type Obciazenie, type Podpora, type Projekt, type PrzegubBelki,
  type RodzajObciazenia, type StrefaStrzemion, type Strop, type ZmianaUkladu,
} from '@strzemie/silnik';

export type CzescBelki =
  | { rodzaj: 'obciazenie'; id: string }
  | { rodzaj: 'podpora'; id: string }
  | { rodzaj: 'przegub'; id: string }
  | { rodzaj: 'prety'; id: string }
  | { rodzaj: 'strzemiona'; id: string };

export const LIMITY = { dlugosc: GRANICE.dlugoscBelki.zakres[1], podpory: 8, przeguby: 8, prety: 24, strzemiona: 12, obciazenia: 40, szerokoscPodpory: GRANICE.oparcie.zakres[1] } as const;

export const MIN_ODCINEK_M = 0.05;

const doZakresu = (v: number, min: number, max: number): number => Math.min(Math.max(v, min), max);

const doCentymetra = (v: number): number => Math.round(v * 100) / 100;

const centymetrWGore = (v: number): number => Math.ceil(v * 100 - 1e-6) / 100;

const centymetrWDol = (v: number): number => Math.floor(v * 100 + 1e-6) / 100;

const MIN_ODSTEP_PODPOR_M = 0.1;

const NAJMNIEJSZE_SWIATLO_M = 0.05;

type ZPodporami = Pick<Projekt, 'belka' | 'przekroj'>;

const DALEKO_OD_KONCOW_M = 1000;

const wSrodkuBelki = (p: ZPodporami, s: Podpora): number =>
  oparcieWProjekcie({ ...p, belka: { ...p.belka, dlugosc: 2 * DALEKO_OD_KONCOW_M } }, { ...s, x: DALEKO_OD_KONCOW_M }).doOsiTeoretycznej_m;

const doKrawedzi = (p: ZPodporami, s: Podpora, znak: 1 | -1): number => {
  const [lewa, prawa] = oparcieWProjekcie(p, s).krawedzie_m;

  return Math.max(znak > 0 ? prawa - s.x : s.x - lewa, wSrodkuBelki(p, s));
};

const odstepPodpor = (p: ZPodporami, lewa: Podpora, prawa: Podpora): number => Math.max(MIN_ODSTEP_PODPOR_M, doKrawedzi(p, lewa, 1) + doKrawedzi(p, prawa, -1) + NAJMNIEJSZE_SWIATLO_M);

const najechaly = (p: ZPodporami): boolean => nachodzacePodpory(p.belka.podpory, (s) => oparcieWProjekcie(p, s)) !== null;

const chybaZeNajada = (przed: Projekt, po: Projekt): Projekt => (najechaly(po) && !najechaly(przed) ? przed : po);

export function najkrotszaBelka(p: ZPodporami): number {
  const kolejno = p.belka.podpory.toSorted((a, b) => a.x - b.x);
  const [pierwsza, ostatnia] = [kolejno.at(0), kolejno.at(-1)];

  return pierwsza && ostatnia && pierwsza !== ostatnia ? centymetrWGore(pierwsza.x + odstepPodpor(p, pierwsza, ostatnia)) : 0;
}

export function zmienDlugosc(p: Projekt, chciana: number): Projekt {
  const nowa = Math.max(chciana, najkrotszaBelka(p));
  const L = p.belka.dlugosc;
  const naKoncu = (x: number) => zaokraglijX(x) >= zaokraglijX(L);
  const punkt = (x: number) => (naKoncu(x) ? nowa : Math.min(x, nowa));

  const strefa = <T extends { odX: number; doX: number }>(s: T): T => {
    const doX = naKoncu(s.doX) ? nowa : Math.max(doCentymetra((s.doX / L) * nowa), MIN_ODCINEK_M);

    return { ...s, doX, odX: Math.min(doCentymetra((s.odX / L) * nowa), doX - MIN_ODCINEK_M) };
  };

  const odcinek = <T extends { x1: number; x2: number }>(o: T): T => {
    const x2 = punkt(o.x2);

    return o.x1 <= x2 - MIN_ODCINEK_M ? { ...o, x2 } : { ...o, x2, x1: Math.max(x2 - (o.x2 - o.x1), 0) };
  };

  const podpory = p.belka.podpory.map((s) => ({ ...s, x: punkt(s.x) }));
  const ostatnia = p.belka.podpory.findIndex((s) => naKoncu(s.x));
  const naNowymKoncu = podpory[ostatnia] ?? podpory.find((s) => s.x === nowa);
  const pierwsza = Math.min(...podpory.map((s) => s.x));
  const zNowa = { ...p, belka: { ...p.belka, dlugosc: nowa } };
  const zaBlisko = (s: Podpora): boolean => naNowymKoncu !== undefined && s !== naNowymKoncu && s.x !== pierwsza && naNowymKoncu.x - s.x < odstepPodpor(zNowa, s, naNowymKoncu) - 1e-9;
  const przeguby = p.belka.przeguby?.filter((g) => zaokraglijX(g.x) < zaokraglijX(nowa));

  return chybaZeNajada(p, {
    ...p,
    belka: {
      ...p.belka,
      dlugosc: nowa,
      ...(przeguby && { przeguby: zNumerami(przeguby) }),
      podpory: zLiterami(podpory.filter((s, i) => i === ostatnia
        || (podpory.findIndex((inna) => inna.x === s.x) === i && !(ostatnia >= 0 && s.x === nowa) && !zaBlisko(s)))),
    },
    zbrojenie: { ...p.zbrojenie, prety: p.zbrojenie.prety.map(strefa), strzemiona: p.zbrojenie.strzemiona.map(strefa) },
    obciazenia: p.obciazenia.map((o): Obciazenie => {
      switch (o.rodzaj) {
        case 'liniowe': return odcinek(o);
        case 'skrecajace_liniowe': return odcinek(o);
        case 'pojazd': return { ...o, x: Math.min(o.x, nowa) };
        case 'temperatura': return o;
        case 'sila':
        case 'moment':
        case 'skrecajacy': return { ...o, x: punkt(o.x) };
        default: return o satisfies never;
      }
    }),
  });
}

export function zmienSwiatlo(p: Projekt, zmiana: { przeslo: number; ln: number } | { podpora: string; szerokosc: number }): Projekt {
  const przesla = rozpietosciPrzesel(p);
  const szerokosc = (s: Podpora) => ('podpora' in zmiana && zmiana.podpora === s.id ? zmiana.szerokosc : s.szerokosc);
  const doOsi = (s: Podpora) => oparcieWProjekcie(p, { ...s, szerokosc: szerokosc(s) }).doOsiTeoretycznej_m;
  const osie = new Map<string, number>();
  let os = przesla[0]?.lewa.x ?? 0;

  if (przesla[0]) osie.set(przesla[0].lewa.id, os);

  for (const [i, { lewa, prawa, ln }] of przesla.entries()) {
    const swiatlo = 'przeslo' in zmiana && zmiana.przeslo === i ? zmiana.ln : ln;
    os += Math.max(swiatlo + doOsi(lewa) + doOsi(prawa), MIN_ODSTEP_PODPOR_M);
    osie.set(prawa.id, os);
  }

  const przed = przesla.at(-1)?.prawa.x ?? 0;
  const przesuniecie = os - przed;
  const nowa = Math.round((p.belka.dlugosc + przesuniecie) * 1e4) / 1e4;

  if (nowa > LIMITY.dlugosc) return p;

  const przesun = (x: number): number => {
    const lewa = p.belka.podpory.filter((s) => osie.has(s.id) && s.x <= x + 1e-9).toSorted((a, b) => b.x - a.x)[0];

    return Math.round((x + (lewa ? osie.get(lewa.id)! - lewa.x : 0)) * 1e4) / 1e4;
  };

  const { podpory, przeguby } = p.belka;
  const q = zmienDlugosc({ ...p, belka: { ...p.belka, podpory: [] } }, nowa);

  return chybaZeNajada(p, {
    ...q,
    belka: {
      ...q.belka,
      podpory: podpory.map((s) => ({ ...s, szerokosc: szerokosc(s), x: Math.min(przesun(s.x), nowa) })),
      ...(przeguby && { przeguby: przeguby.map((g) => ({ ...g, x: przesun(g.x) })).filter((g) => g.x < nowa) }),
    },
  });
}

export function bez<T extends object, K extends keyof T>(o: T, klucz: K): Omit<T, K> {
  const { [klucz]: _, ...reszta } = o;

  return reszta;
}

export const zmienBelke = (z: Partial<Projekt['belka']>) => (p: Projekt): Projekt => ({ ...p, belka: { ...p.belka, ...z } });

export const zmienZbrojenie = (z: Partial<Projekt['zbrojenie']>) => (p: Projekt): Projekt => ({ ...p, zbrojenie: { ...p.zbrojenie, ...z } });

const podmien = <T extends { id: string }>(lista: T[], id: string, zmiana: (e: T) => T): T[] =>
  lista.map((e) => (e.id === id ? zmiana(e) : e));

export const zmienPodpore = (id: string, z: Partial<Podpora>) => (p: Projekt): Projekt => ({
  ...p, belka: { ...p.belka, podpory: podmien(p.belka.podpory, id, (s) => ({ ...s, ...z })) },
});

export const zmienPrety = (id: string, z: Partial<GrupaPretow>) => (p: Projekt): Projekt => ({
  ...p, zbrojenie: { ...p.zbrojenie, prety: podmien(p.zbrojenie.prety, id, (g) => ({ ...g, ...z })) },
});

export const zmienStrzemiona = (id: string, z: Partial<StrefaStrzemion>) => (p: Projekt): Projekt => ({
  ...p, zbrojenie: { ...p.zbrojenie, strzemiona: podmien(p.zbrojenie.strzemiona, id, (s) => ({ ...s, ...z })) },
});

export const zmienObciazenie = <T extends Obciazenie>(o: T, z: Partial<Omit<T, 'id' | 'rodzaj'>>) => (p: Projekt): Projekt => ({
  ...p, obciazenia: podmien(p.obciazenia, o.id, (e) => ({ ...e, ...z })),
});

export const stropObciazenia = (o: Obciazenie | undefined): Strop | null => (o?.rodzaj === 'liniowe' ? o.zeStropu?.strop ?? null : null);

interface OdcinekObciazenia {
  readonly x1: number;
  readonly x2: number;
  readonly q1: number;
  readonly q2: number;
}

const waznoscPodpisu = (o: OdcinekObciazenia): number => Math.min(Math.abs(o.q1), Math.abs(o.q2)) * 1e3 + Math.max(Math.abs(o.q1), Math.abs(o.q2)) + (o.x2 - o.x1) * 1e-3;

export function bezPodpisu(obciazenia: readonly Obciazenie[]): ReadonlySet<string> {
  const czesci = new Map<string, Extract<Obciazenie, { rodzaj: 'liniowe' }>[]>();

  for (const o of obciazenia) {
    if (o.rodzaj !== 'liniowe' || !o.zeStropu) continue;
    const klucz = `${o.zeStropu.strop.id}:${o.zeStropu.czesc}`;
    czesci.set(klucz, [...(czesci.get(klucz) ?? []), o]);
  }


  return new Set([...czesci.values()].flatMap((lista) => {
    const glowna = lista.reduce((a, b) => (waznoscPodpisu(b) > waznoscPodpisu(a) ? b : a));

    return lista.filter((o) => o !== glowna).map((o) => o.id);
  }));
}

export interface WolneId {
  readonly id: string;
  readonly nr: number;
}

export interface ZmianaBelki {
  readonly projekt: Projekt;
  readonly id: string;
}

export function wolnyId(zajete: readonly { id: string }[], przedrostek: string): WolneId {
  const uzyte = new Set(zajete.map((e) => e.id));
  let nr = 1;

  while (uzyte.has(`${przedrostek}-${nr}`)) nr++;

  return { id: `${przedrostek}-${nr}`, nr };
}

export const NAZWA_RODZAJU: Record<RodzajObciazenia, string> = {
  sila: 'Siła',
  liniowe: 'Obciążenie rozłożone',
  moment: 'Moment zginający',
  skrecajacy: 'Moment skręcający',
  skrecajace_liniowe: 'Skręcanie rozłożone',
  pojazd: 'Pojazd',
  temperatura: 'Różnica temperatur',
};

export function dodajObciazenie(p: Projekt, rodzaj: RodzajObciazenia, x: number): ZmianaBelki {
  const L = p.belka.dlugosc;
  const { id, nr } = wolnyId(p.obciazenia, rodzaj);
  const wspolne = { id, nazwa: `${NAZWA_RODZAJU[rodzaj]} ${nr}`, dzialanie: 'A' } as const;
  const miejsce = doZakresu(doCentymetra(x), 0, L);

  const nowe = ((): Obciazenie => {
    switch (rodzaj) {
      case 'sila': return { ...wspolne, rodzaj, x: miejsce, P: 10, mimosrod: 0 };
      case 'liniowe': return { ...wspolne, rodzaj, x1: 0, x2: L, q1: 5, q2: 5, mimosrod: 0 };
      case 'moment': return { ...wspolne, rodzaj, x: miejsce, M: 10 };
      case 'skrecajacy': return { ...wspolne, rodzaj, x: miejsce, T: 5 };
      case 'skrecajace_liniowe': return { ...wspolne, rodzaj, x1: 0, x2: L, t1: 1, t2: 1 };
      case 'pojazd':
        return { ...wspolne, rodzaj, dzialanie: 'F', x: 0, osie: [{ dx: 0, P: 10 }, { dx: 2.5, P: 20 }], przejazd: true };
      case 'temperatura': return { ...wspolne, rodzaj, dzialanie: 'temperatura', roznica: 10 };
      default: return rodzaj satisfies never;
    }
  })();

  return { projekt: { ...p, obciazenia: [...p.obciazenia, nowe] }, id };
}

export function dodajPrety(p: Projekt): ZmianaBelki {
  const { prety } = p.zbrojenie;
  const { id } = wolnyId(prety, 'prety');
  const srednica = prety.find((g) => g.polozenie === 'dol')?.srednica ?? 16;
  const nowa: GrupaPretow = { id, polozenie: 'dol', warstwa: 1, liczba: 2, srednica, odX: 0, doX: p.belka.dlugosc };

  return { projekt: { ...p, zbrojenie: { ...p.zbrojenie, prety: [...prety, nowa] } }, id };
}

export function dodajStrzemiona(p: Projekt): ZmianaBelki {
  const L = p.belka.dlugosc;
  const { strzemiona } = p.zbrojenie;
  const { id } = wolnyId(strzemiona, 'strefa');
  const kolejno = strzemiona.toSorted((a, b) => a.odX - b.odX);
  const zZestawu = (nowe: StrefaStrzemion[]) => ({ projekt: { ...p, zbrojenie: { ...p.zbrojenie, strzemiona: nowe } }, id });
  const wzor = kolejno[0] ?? { srednica: 8, ramiona: 2, rozstaw: 200 };

  let koniec = 0;

  for (const nastepna of [...kolejno.map((s) => ({ od: s.odX, do: s.doX })), { od: L, do: L }]) {
    if (nastepna.od - koniec >= MIN_ODCINEK_M) {
      const { srednica, ramiona, rozstaw } = wzor;

      return zZestawu([...strzemiona, { id, odX: koniec, doX: nastepna.od, srednica, ramiona, rozstaw }]);
    }

    koniec = Math.max(koniec, nastepna.do);
  }

  const dzielona = kolejno.reduce((a, b) => (b.doX - b.odX > a.doX - a.odX ? b : a));
  const srodek = doCentymetra((dzielona.odX + dzielona.doX) / 2);

  return zZestawu(strzemiona.flatMap((s) =>
    (s.id === dzielona.id ? [{ ...s, doX: srodek }, { ...s, id, odX: srodek }] : [s])));
}

export interface Zakres {
  readonly min: number;
  readonly max: number;
}

export function najszerszaPodpora(p: ZPodporami, id: string): number {
  const { podpory } = p.belka;
  const s = podpory.find((q) => q.id === id);
  const miejsca = podpory.flatMap((q) => (s && q.id !== id ? [2000 * (Math.abs(q.x - s.x) - NAJMNIEJSZE_SWIATLO_M - doKrawedzi(p, q, q.x < s.x ? 1 : -1))] : []));

  return Math.max(0, Math.min(LIMITY.szerokoscPodpory, ...miejsca.map((v) => Math.floor(v / 10 + 1e-9) * 10)));
}

export const poszerzPodpore = (p: Projekt, id: string, szerokosc: number): Projekt => chybaZeNajada(p, zmienPodpore(id, { szerokosc: Math.min(szerokosc, najszerszaPodpora(p, id)) })(p));

export function zakresPodpory(p: ZPodporami, id: string): Zakres {
  const s = p.belka.podpory.find((q) => q.id === id);

  if (!s) return { min: 0, max: p.belka.dlugosc };
  const { x } = s;
  const inne = p.belka.podpory.filter((q) => q.id !== id);

  const min = Math.max(0, ...inne.filter((q) => q.x < x).map((q) => centymetrWGore(q.x + odstepPodpor(p, q, s))));
  const max = Math.min(p.belka.dlugosc, ...inne.filter((q) => q.x > x).map((q) => centymetrWDol(q.x - odstepPodpor(p, s, q))));

  return min <= max ? { min, max } : { min: x, max: x };
}

export const zLiterami = (podpory: readonly Podpora[]): Podpora[] =>
  podpory.toSorted((a, b) => a.x - b.x).map((s, i) => ({ ...s, id: String.fromCharCode(65 + i) }));

export function dodajPodpore(p: Projekt): ZmianaBelki {
  const L = p.belka.dlugosc;
  const { podpory } = p.belka;
  const miejsca = podpory.map((s) => s.x).toSorted((a, b) => a - b);
  const odcinki: { x: number; dl: number }[] = miejsca.slice(1).map((b, i) => ({ x: (miejsca[i]! + b) / 2, dl: b - miejsca[i]! }));
  odcinki.push({ x: 0, dl: miejsca[0]! * 2 }, { x: L, dl: (L - miejsca.at(-1)!) * 2 });
  const { x } = odcinki.reduce((a, b) => (b.dl > a.dl ? b : a));
  const nowa = nowaPodpora('nowa', doCentymetra(x));
  const zNowa = { ...p, belka: { ...p.belka, podpory: [...podpory, nowa] } };
  const nowe = zLiterami([...podpory, { ...nowa, szerokosc: Math.min(nowa.szerokosc, najszerszaPodpora(zNowa, nowa.id)) }]);

  const projekt = chybaZeNajada(p, { ...p, belka: { ...p.belka, podpory: nowe } });

  return { projekt, id: projekt.belka.podpory.find((s) => s.x === nowa.x)?.id ?? projekt.belka.podpory[0]?.id ?? nowa.id };
}

export const zNumerami = (przeguby: readonly PrzegubBelki[]): PrzegubBelki[] =>
  przeguby.toSorted((a, b) => a.x - b.x).map((g, i) => ({ ...g, id: String(i + 1) }));

const zPrzegubami = (p: Projekt, przeguby: readonly PrzegubBelki[]): Projekt =>
  ({ ...p, belka: { ...bez(p.belka, 'przeguby'), ...(przeguby.length > 0 && { przeguby: zNumerami(przeguby) }) } });

export const zmienPrzegub = (id: string, z: Partial<PrzegubBelki>) => (p: Projekt): Projekt =>
  ({ ...p, belka: { ...p.belka, przeguby: podmien(p.belka.przeguby ?? [], id, (g) => ({ ...g, ...z })) } });

export function zakresPrzegubu({ belka: { dlugosc, przeguby = [] } }: Pick<Projekt, 'belka'>, id: string): Zakres {
  const x = przeguby.find((g) => g.id === id)?.x ?? 0;
  const inne = przeguby.filter((g) => g.id !== id).map((g) => g.x);

  return {
    min: Math.max(MIN_ODSTEP_PODPOR_M, ...inne.filter((v) => v < x).map((v) => doCentymetra(v + MIN_ODSTEP_PODPOR_M))),
    max: Math.min(doCentymetra(dlugosc - MIN_ODSTEP_PODPOR_M), ...inne.filter((v) => v > x).map((v) => doCentymetra(v - MIN_ODSTEP_PODPOR_M))),
  };
}

const OBOK_PODPORY_M = 0.05;

const wTymMiejscu = (a: number, b: number): boolean => Math.abs(a - b) < OBOK_PODPORY_M - 1e-9;

export function ustawPrzegub(p: Projekt, id: string, x: number): Projekt {
  const g = p.belka.przeguby?.find((q) => q.id === id);

  if (!g) return p;
  const { min, max } = zakresPrzegubu(p, id);
  const chciane = doZakresu(x, min, max);
  const podpora = p.belka.podpory.find((s) => wTymMiejscu(s.x, chciane) && !przegubNadPodpora(g, s));
  const strony = podpora ? [podpora.x - OBOK_PODPORY_M, podpora.x + OBOK_PODPORY_M].toSorted((a, b) => Math.abs(a - g.x) - Math.abs(b - g.x)) : [chciane];
  const nowe = strony.find((v) => v >= min - 1e-9 && v <= max + 1e-9);

  return nowe === undefined || nowe === g.x ? p : zmienPrzegub(id, { x: Math.round(nowe * 1e4) / 1e4 })(p);
}

export function ustawPodpore(p: Projekt, id: string, x: number): Projekt {
  const s = p.belka.podpory.find((q) => q.id === id);

  if (!s) return p;
  const { min, max } = zakresPodpory(p, id);
  const chciane = doZakresu(x, min, max);
  const przegub = p.belka.przeguby?.find((g) => wTymMiejscu(g.x, chciane) && !przegubNadPodpora(g, s));
  const strony = przegub ? [przegub.x - OBOK_PODPORY_M, przegub.x + OBOK_PODPORY_M].toSorted((a, b) => Math.abs(a - s.x) - Math.abs(b - s.x)) : [chciane];
  const nowe = strony.find((v) => v >= min - 1e-9 && v <= max + 1e-9);

  return nowe === undefined || nowe === s.x ? p : chybaZeNajada(p, zmienPodpore(id, { x: Math.round(nowe * 1e4) / 1e4 })(p));
}

export function dodajPrzegub(p: Projekt, x?: number): ZmianaBelki {
  const { dlugosc: L, podpory, przeguby = [] } = p.belka;
  const wezly = [...new Set([0, ...podpory.map((s) => s.x), L])].toSorted((a, b) => a - b);
  const przesla = wezly.slice(1).map((b, i) => ({ a: wezly[i]!, dl: b - wezly[i]! })).toSorted((q, r) => r.dl - q.dl);
  const wolne = (v: number) => v >= MIN_ODSTEP_PODPOR_M && v <= L - MIN_ODSTEP_PODPOR_M && przeguby.every((g) => Math.abs(g.x - v) >= MIN_ODSTEP_PODPOR_M - 1e-9);
  const z = (v: number): Projekt => zPrzegubami(p, [...przeguby, { id: 'nowy', x: v, zwalnia: { ...RODZAJE_PRZEGUBOW.przegub.zwalnia } }]);
  const stoi = (v: number) => ukladStatyczny(z(v)).wolneRuchy <= ukladStatyczny(p).wolneRuchy;
  const zmieniaZnak = (gdzie: number) => (gdzie > 0 && gdzie < L) || podpory.some((s) => s.x === gdzie && trzyma(s.wiezy.obrot));
  const udzialy = (a: number, b: number) => [...(zmieniaZnak(a) ? [0.2] : []), ...(zmieniaZnak(b) ? [0.8] : []), 0.5];
  const kandydaci = przesla.flatMap(({ a, dl }) => udzialy(a, a + dl).map((u) => Math.round((a + u * dl) * 20) / 20)).filter(wolne);
  const miejsce = x === undefined ? kandydaci.find(stoi) ?? doCentymetra(przesla[0]!.a + przesla[0]!.dl / 2) : doZakresu(doCentymetra(x), MIN_ODSTEP_PODPOR_M, L - MIN_ODSTEP_PODPOR_M);
  const projekt = z(miejsce);
  const { id } = projekt.belka.przeguby!.find((g) => g.x === miejsce)!;

  return { projekt: ustawPrzegub(projekt, id, miejsce), id };
}

export function popraw(p: Projekt, zmiany: readonly ZmianaUkladu[]): Projekt {
  const belka = zmienUklad(p.belka, zmiany);

  return zPrzegubami({ ...p, belka: { ...belka, podpory: zLiterami(belka.podpory) } }, belka.przeguby ?? []);
}

const ileCzesci = (q: Projekt): number => q.obciazenia.length + q.zbrojenie.prety.length + q.zbrojenie.strzemiona.length + q.belka.podpory.length + (q.belka.przeguby?.length ?? 0);

export function usun(p: Projekt, z: CzescBelki): Projekt {
  const pozostale = <T extends { id: string }>(lista: T[]): T[] => lista.filter((e) => e.id !== z.id);

  const zmieniony = ((): Projekt => {
    switch (z.rodzaj) {
      case 'obciazenie': {
        const strop = stropObciazenia(p.obciazenia.find((o) => o.id === z.id));

        return { ...p, obciazenia: strop ? p.obciazenia.filter((o) => stropObciazenia(o)?.id !== strop.id) : pozostale(p.obciazenia) };
      }

      case 'prety': return { ...p, zbrojenie: { ...p.zbrojenie, prety: pozostale(p.zbrojenie.prety) } };
      case 'strzemiona': return { ...p, zbrojenie: { ...p.zbrojenie, strzemiona: pozostale(p.zbrojenie.strzemiona) } };
      case 'podpora': return p.belka.podpory.length > 1 ? { ...p, belka: { ...p.belka, podpory: zLiterami(pozostale(p.belka.podpory)) } } : p;
      case 'przegub': return zPrzegubami(p, pozostale(p.belka.przeguby ?? []));
      default: return z satisfies never;
    }
  })();

  return ileCzesci(zmieniony) === ileCzesci(p) ? p : zmieniony;
}
