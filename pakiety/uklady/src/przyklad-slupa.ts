import { geometriaSlupa, najkrotszyZaklad, poleKola, strzemionaNaZakladzie, type PretySlupa, type PrzekrojSlupa, type ZbrojenieSlupa } from '@strzemie/silnik';

export const SREDNICE = [12, 14, 16, 20, 25, 28, 32] as const;

export const STRZEMIONA = [6, 8, 10, 12] as const;

const wymiary = (p: PrzekrojSlupa): [h: number, b: number] => (p.ksztalt === 'kolo' ? [p.srednica, p.srednica] : [p.h, p.b]);

const srednicePretow = (p: PretySlupa): number[] => (p.uklad === 'okrag' ? [p.srednica] : [p.dol, p.gora, ...(p.przod.liczba > 0 ? [p.przod] : []), ...(p.tyl.liczba > 0 ? [p.tyl] : [])].map((q) => q.srednica));

export function strzemionaDla(przekroj: PrzekrojSlupa, prety: PretySlupa, spinki: boolean): ZbrojenieSlupa['strzemiona'] {
  const srednice = srednicePretow(prety);
  const rozstaw = Math.min(20 * Math.min(...srednice), ...wymiary(przekroj), 400);

  const srednica = Math.max(...srednice);

  const naZakladzie = strzemionaNaZakladzie({ srednica, dlugosc: najkrotszyZaklad(srednica), najcienszeStrzemie: STRZEMIONA.find((s) => s >= Math.max(8, srednica / 4)) ?? 12, rozstaw, przyKoncach: 0.6 * rozstaw });

  return { ...naZakladzie, spinki };
}

const SPINKA_POTRZEBNA_OD_MM = 150;

export function zeStrzemionami(przekroj: PrzekrojSlupa, prety: PretySlupa, otulina: number): ZbrojenieSlupa {
  const bezSpinek: ZbrojenieSlupa = { otulina, prety, strzemiona: strzemionaDla(przekroj, prety, false) };

  if (prety.uklad === 'okrag') return bezSpinek;
  const lista = geometriaSlupa({ przekroj, zbrojenie: bezSpinek }).prety;
  const naroza = lista.filter((q) => q.narozny);
  const daleko = lista.some((q) => Math.min(...naroza.map((r) => Math.hypot(q.y - r.y, q.z - r.z))) > SPINKA_POTRZEBNA_OD_MM);

  return { ...bezSpinek, strzemiona: { ...bezSpinek.strzemiona, spinki: daleko } };
}

interface PretyNaBokach {
  readonly wzdluzB: number;
  readonly wzdluzH: number;
  readonly srednica: number;
}

export const pretyNaBokach = ({ wzdluzB, wzdluzH, srednica }: PretyNaBokach): PretySlupa => {
  const w = (liczba: number) => ({ liczba, srednica });

  return { uklad: 'boki', dol: w(wzdluzB), gora: w(wzdluzB), przod: w(wzdluzH - 2), tyl: w(wzdluzH - 2) };
};

export const OTULINA_SLUPA = 30;

const pretowNaBoku = (wymiar: number): number => Math.max(2, Math.ceil((wymiar - 100) / 250) + 1);

export function przykladoweZbrojenie(przekroj: PrzekrojSlupa): ZbrojenieSlupa {
  const [h, b] = wymiary(przekroj);
  const trzeba = 0.01 * (przekroj.ksztalt === 'kolo' ? poleKola(przekroj.srednica) : h * b);
  let prety: PretySlupa;

  if (przekroj.ksztalt === 'kolo') {
    const liczba = Math.max(6, Math.ceil((Math.PI * (h - 100)) / 250));
    prety = { uklad: 'okrag', liczba, srednica: SREDNICE.find((d) => d >= 16 && liczba * poleKola(d) >= trzeba) ?? 32 };
  } else {
    const [nb, nh] = [pretowNaBoku(b), pretowNaBoku(h)];
    prety = pretyNaBokach({ wzdluzB: nb, wzdluzH: nh, srednica: SREDNICE.find((d) => d >= 16 && (2 * nb + 2 * nh - 4) * poleKola(d) >= trzeba) ?? 32 });
  }

  return zeStrzemionami(przekroj, prety, OTULINA_SLUPA);
}
