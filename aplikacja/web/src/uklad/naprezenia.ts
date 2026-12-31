import { PROFILE, przekrojKlockow, sigmaKlockow, type Klocek, type KsztaltKlocka, type PrzekrojKlockow, type SilyKlockow } from '@strzemie/silnik';
import {
  cechyMaterialu, miejscePreta, najwiekszeNaprezenie, najwiekszeNaprezenieTu, najwiekszeNaprezenieWKombinacjach, najwiekszeNaprezenieWKombinacjachTu, ramaWKombinacjach, silyWMiejscu, skladKombinacji,
  stanKombinacjiRamy, type Material, type Pret, type PrzekrojUkladu, type SilyWMiejscu, type Uklad, type WplywSil,
} from '@strzemie/uklady';
import { MATERIALY, pokazPret, przestawPret, schowajPret, type Material as MaterialKlockow, type PretWPrzekroju } from '../klocki/stan.ts';
import { zBelki } from '../klocki/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { jestWlasny, materialPreta } from '@strzemie/edycja/material';
import { dlugosc, nazwaPreta, pret } from '@strzemie/edycja/uklad';
import { opisKombinacji, schematy } from '@strzemie/edycja/schematy';
import type { Pokaz } from './stan.ts';
import type { Obliczona } from './wynik.ts';

const klocek = (id: string, ksztalt: KsztaltKlocka, odjety = false): Klocek => ({ id, ksztalt, x: 0, y: 0, obrot: 0, odbity: false, odjety });

const ZGODNOSC_TABLIC = 0.005;

const CM2_NA_MM2 = 100;

const CM4_NA_MM4 = 1e4;

function skrzynkaZLiczb({ A, I, h, b }: Extract<PrzekrojUkladu, { rodzaj: 'wlasny' }>): Klocek[] | null {
  if (!h || !b) return null;
  const pod = (b + h) ** 2 - 4 * A * CM2_NA_MM2;

  if (pod < 0) return null;
  const t = (b + h - Math.sqrt(pod)) / 4;
  const [wewnatrzB, wewnatrzH] = [b - 2 * t, h - 2 * t];
  const zTychWymiarow = (b * h ** 3 - Math.max(wewnatrzB, 0) * Math.max(wewnatrzH, 0) ** 3) / 12;

  if (Math.abs(zTychWymiarow / (I * CM4_NA_MM4) - 1) > ZGODNOSC_TABLIC) return null;
  const zewnatrz = klocek('k1', { rodzaj: 'prostokat', b, h });

  return Math.min(wewnatrzB, wewnatrzH) < 1 ? [zewnatrz] : [zewnatrz, klocek('k2', { rodzaj: 'prostokat', b: wewnatrzB, h: wewnatrzH }, true)];
}

export function klockiPreta(u: Uklad, p: Pret): Klocek[] | null {
  const s = u.przekroje.find((q) => q.id === p.przekroj)!;

  switch (s.rodzaj) {
    case 'ksztalt': return zBelki(s.ksztalt);
    case 'kolo': return [klocek('k1', { rodzaj: 'kolo', d: s.srednica })];
    case 'wlasny': return s.nazwa && PROFILE.has(s.nazwa) ? [klocek('k1', { rodzaj: 'profil', nazwa: s.nazwa, polowa: false })] : skrzynkaZLiczb(s);
    case 'sztywnosc': return null;
    default: return s satisfies never;
  }
}

export const maNaprezenia = (u: Uklad, p: Pret): boolean => {
  const m = materialPreta(u, p);

  return m !== undefined && m.rodzaj !== 'beton' && klockiPreta(u, p) !== null;
};

const BEZ_SIL: SilyKlockow = { N: 0, M: 0, Mbok: 0, V: 0, Vbok: 0 };

export function wplywyNaBrzegu(p: PrzekrojKlockow, plaski: boolean): WplywSil[] {
  const [odN, odM, odMbok] = (['N', 'M', 'Mbok'] as const).map((sila) => sigmaKlockow(p, { ...BEZ_SIL, [sila]: 1 })) as [ReturnType<typeof sigmaKlockow>, ReturnType<typeof sigmaKlockow>, ReturnType<typeof sigmaKlockow>];
  const wszystkie = p.sprezysty.otoczka.map(({ y, z }) => ({ N: odN({ x: -z, y }), M: odM({ x: -z, y }), Mbok: odMbok({ x: -z, y }) }));

  if (!plaski) return wszystkie;

  return [wszystkie.reduce((a, b) => (b.M > a.M ? b : a)), wszystkie.reduce((a, b) => (b.M < a.M ? b : a))];
}

const bezResztek = (v: number): number => Math.round(v * 1e6) / 1e6 + 0;

const doKlockow = ({ N, M, Mbok, V, Vbok, T }: SilyWMiejscu): SilyKlockow => ({
  N: bezResztek(N), M: bezResztek(M), Mbok: bezResztek(Mbok), V: bezResztek(V), Vbok: bezResztek(Vbok), ...(bezResztek(T) !== 0 && { Ms: bezResztek(T) }),
});

export interface NaprezeniePreta {
  x: number;
  mpa: number;
  sily: SilyKlockow;
  skad: string;
}

export interface Ogladane {
  u: Uklad;
  w: Obliczona;
  co: Pokaz;
}

function skadSily(u: Uklad, co: Pokaz): string {
  if (co === 'razem' || co === 'obwiednia') return 'Wszystkie obciążenia naraz, bez współczynników.';
  const s = schematy(u).find((q) => q.p.id === co.schemat)!;

  return `Sam schemat ${s.symbol}, bez współczynników.`;
}

export function naprezeniePreta({ u, w, co }: Ogladane, id: string, x: number | null): NaprezeniePreta | null {
  const klocki = klockiPreta(u, pret(u, id));
  const przekroj = klocki && przekrojKlockow(klocki);

  if (!przekroj) return null;
  const punkty = wplywyNaBrzegu(przekroj, u.ruchy !== undefined && !u.ruchy.includes('wokolY'));
  const nr = w.policzony.model.numerPreta.get(id)!;
  const r = ramaWKombinacjach(u);

  if (!r.ok) return null;

  if (w.obwiednia) {
    const { stan } = w.obwiednia;
    const naj = x === null ? najwiekszeNaprezenieWKombinacjach(r, stan, nr, punkty) : najwiekszeNaprezenieWKombinacjachTu(r, stan, miejscePreta(r, nr, x), punkty);

    return {
      x: naj.x, mpa: naj.mpa, sily: doKlockow(silyWMiejscu(r.rama, stanKombinacjiRamy(r, naj.kombinacja), naj)),
      skad: `Kombinacja ${opisKombinacji(u, skladKombinacji(r, naj.kombinacja), naj.kombinacja.strona)}.`,
    };
  }

  const miejsce = x === null ? null : miejsceWStanie(w, nr, x);
  const naj = miejsce ? najwiekszeNaprezenieTu(w.policzony, w.teraz, miejsce, punkty) : najwiekszeNaprezenie(w.policzony, w.teraz, nr, punkty);

  return { x: naj.x, mpa: naj.mpa, sily: doKlockow(silyWMiejscu(w.policzony, w.teraz, naj)), skad: skadSily(u, co) };
}

const miejsceWStanie = ({ policzony: { obciazenia: { granice } } }: Obliczona, nr: number, x: number) => {
  const g = granice[nr]!;
  const przedzial = Math.max(0, g.findLastIndex((v, i) => i < g.length - 1 && v <= x));

  return { nr, x: Math.min(Math.max(x, 0), g.at(-1)!), przedzial };
};

const GPA = 1000;

function materialKlockow(m: Material): MaterialKlockow {
  if (!jestWlasny(m)) return MATERIALY.stal;
  const { eMPa, gMPa } = cechyMaterialu(m);

  return { rodzaj: 'wlasny', E: eMPa / GPA, nu: Math.min(Math.max(eMPa / (2 * gMPa) - 1, 0), 0.5), f: MATERIALY.stal.f };
}

export function otworzNaprezenia(o: Ogladane, id: string): void {
  const p = pret(o.u, id);
  const material = materialPreta(o.u, p)!;
  const klocki = klockiPreta(o.u, p);
  const najgorsze = naprezeniePreta(o, id, null);

  if (!klocki || !najgorsze) return;

  const opis = ({ x, sily, skad }: NaprezeniePreta, jestNajgorsze: boolean): PretWPrzekroju => ({
    nazwa: nazwaPreta(o.u, p), od: p.od, dlugoscM: dlugosc(o.u, p), xM: x, sily, skad, jestNajgorsze, nieznanaWytrzymalosc: jestWlasny(material),
    wMiejscu: (nowe) => {
      const tu = nowe === null ? najgorsze : naprezeniePreta(o, id, nowe);

      if (tu) przestawPret(opis(tu, nowe === null));
    },
  });

  pokazPret(opis(najgorsze, true), { klocki, sily: najgorsze.sily, material: materialKlockow(material), punkty: null, proba: null });
  useWidok.setState({ strona: 'klocki' });

  const koniec = useWidok.subscribe(({ strona }) => {
    if (strona === 'klocki') return;
    koniec();
    schowajPret();
  });
}
