import type { PrzekrojStalowy } from './przekroj-stalowy.ts';
import type { PrzekrojDwuteowy } from './przekroj.ts';

export type Klasa = 1 | 2 | 3 | 4;

export interface KlasaScianki {
  c: number;
  t: number;
  smuklosc: number;
  granice: readonly [number, number, number];
  klasa: Klasa;
}

export interface KlasaPrzekroju {
  epsilon: number;
  pas: KlasaScianki;
  srodnik: KlasaScianki;
  klasa: Klasa;
}

const PAS_WSPORNIKOWY_SCISKANY = [9, 10, 14] as const;

const SRODNIK_ZGINANY = [72, 83, 124] as const;

const KLASY = [1, 2, 3] as const;

function scianka(c: number, t: number, wielokrotnosci: readonly [number, number, number], epsilon: number): KlasaScianki {
  const smuklosc = c / t;
  const [g1, g2, g3] = wielokrotnosci;
  const granice = [g1 * epsilon, g2 * epsilon, g3 * epsilon] as const;

  return { c, t, smuklosc, granice, klasa: KLASY.find((_, i) => smuklosc <= granice[i]!) ?? 4 };
}

export function klasaPrzyZginaniu({ h, b, tw, tf, r }: PrzekrojDwuteowy, fy: number): KlasaPrzekroju {
  const epsilon = Math.sqrt(235 / fy);
  const pas = scianka((b - tw - 2 * r) / 2, tf, PAS_WSPORNIKOWY_SCISKANY, epsilon);
  const srodnik = scianka(h - 2 * tf - 2 * r, tw, SRODNIK_ZGINANY, epsilon);

  return { epsilon, pas, srodnik, klasa: pas.klasa > srodnik.klasa ? pas.klasa : srodnik.klasa };
}

const naRozdzialNaprezen = (alfa: number): readonly [number, number] => (alfa > 0.5 ? [396 / (13 * alfa - 1), 456 / (13 * alfa - 1)] : [36 / alfa, 41.5 / alfa]);

const naStosunekNaprezen = (psi: number): number => (psi > -1 ? 42 / (0.67 + 0.33 * psi) : 62 * (1 - psi) * Math.sqrt(-psi));

export interface KlasaZSila extends KlasaPrzekroju {
  alfa: number;
  psi: number;
}

export interface UkladNaprezen {
  sciskajacaN: number;
  zginaWPionie: boolean;
  zginaWBok: boolean;
}

const NIC_NIE_SCISKA = [Infinity, Infinity, Infinity] as const;

export const SAMO_SCISKANIE = { zginaWPionie: false, zginaWBok: false } as const;

const SCIANKA_SCISKANA = [33, 38, 42] as const;

const RURA_OKRAGLA = [50, 70, 90] as const;

const RAMIE_KATOWNIKA = [0, 0, 15] as const;

const OBA_RAMIONA = [0, 0, 11.5] as const;

const wieksza = (a: KlasaScianki, b: KlasaScianki): Klasa => (a.klasa > b.klasa ? a.klasa : b.klasa);

const conajmniejTrzecia = (klasa: Klasa): Klasa => (klasa === 4 ? 4 : 3);

const GRUBA = { c: 0, t: 1, smuklosc: 0, granice: NIC_NIE_SCISKA, klasa: 1 } as const satisfies KlasaScianki;

interface Srodnik {
  c: number;
  t: number;
  srodnikow: number;
}

function srodnikPrzySile({ c, t, srodnikow }: Srodnik, { A, fy }: { A: number; fy: number }, { sciskajacaN, zginaWPionie }: UkladNaprezen): Pick<KlasaZSila, 'srodnik' | 'alfa' | 'psi'> {
  const alfa = zginaWPionie ? Math.min(1, Math.max(0, 0.5 * (1 + sciskajacaN / (srodnikow * c * t * fy)))) : 1;
  const psi = zginaWPionie ? Math.min(1, (2 * sciskajacaN) / (A * fy) - 1) : 1;
  const nicNieSciska = sciskajacaN <= 0 && !zginaWPionie;

  return { alfa, psi, srodnik: scianka(c, t, nicNieSciska ? NIC_NIE_SCISKA : [...naRozdzialNaprezen(alfa), naStosunekNaprezen(psi)], Math.sqrt(235 / fy)) };
}

export function klasaPrzySile(p: PrzekrojStalowy, fy: number, u: UkladNaprezen): KlasaZSila {
  const epsilon = Math.sqrt(235 / fy);
  const nicNieSciska = u.sciskajacaN <= 0 && !u.zginaWPionie && !u.zginaWBok;

  switch (p.rodzaj) {
    case 'dwuteownik': {
      const s = srodnikPrzySile({ c: p.h - 2 * p.tf - 2 * p.r, t: p.tw, srodnikow: 1 }, { A: p.A, fy }, u);
      const pas = scianka((p.b - p.tw - 2 * p.r) / 2, p.tf, nicNieSciska ? NIC_NIE_SCISKA : PAS_WSPORNIKOWY_SCISKANY, epsilon);

      return { epsilon, pas, ...s, klasa: wieksza(pas, s.srodnik) };
    }

    case 'ceownik': {
      const s = srodnikPrzySile({ c: p.h - 2 * p.tf - 2 * p.r, t: p.tw, srodnikow: 1 }, { A: p.A, fy }, { ...u, zginaWPionie: u.zginaWPionie && !u.zginaWBok, sciskajacaN: u.zginaWBok ? p.A * fy : u.sciskajacaN });
      const pas = scianka(p.b - p.tw - p.r, p.tf, nicNieSciska ? NIC_NIE_SCISKA : PAS_WSPORNIKOWY_SCISKANY, epsilon);

      return { epsilon, pas, ...s, klasa: conajmniejTrzecia(wieksza(pas, s.srodnik)) };
    }

    case 'ruraProstokatna': {
      const s = srodnikPrzySile({ c: p.h - 3 * p.t, t: p.t, srodnikow: 2 }, { A: p.A, fy }, { ...u, zginaWPionie: u.zginaWPionie && !u.zginaWBok, sciskajacaN: u.zginaWBok ? p.A * fy : u.sciskajacaN });
      const pas = scianka(p.b - 3 * p.t, p.t, nicNieSciska ? NIC_NIE_SCISKA : SCIANKA_SCISKANA, epsilon);

      return { epsilon, pas, ...s, klasa: wieksza(pas, s.srodnik) };
    }

    case 'ruraOkragla': {
      const s = scianka(p.h, p.t, nicNieSciska ? NIC_NIE_SCISKA : RURA_OKRAGLA, epsilon ** 2);

      return { epsilon, pas: GRUBA, srodnik: s, alfa: 1, psi: 1, klasa: s.klasa };
    }

    case 'katownik': {
      const ramie = scianka(Math.max(p.h, p.b), p.t, nicNieSciska ? NIC_NIE_SCISKA : RAMIE_KATOWNIKA, epsilon);
      const oba = scianka((p.h + p.b) / 2, p.t, nicNieSciska ? NIC_NIE_SCISKA : OBA_RAMIONA, epsilon);

      return { epsilon, pas: oba, srodnik: ramie, alfa: 1, psi: 1, klasa: conajmniejTrzecia(wieksza(oba, ramie)) };
    }

    case 'pelny':
    case 'podany': return { epsilon, pas: GRUBA, srodnik: GRUBA, alfa: 1, psi: 1, klasa: 3 };
    default: return p satisfies never;
  }
}
