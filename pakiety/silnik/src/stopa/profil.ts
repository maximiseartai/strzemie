import { wGranicach } from '../dane/granice.ts';
import { z } from 'zod';



type GrupaGruntu = 'zwirowy' | 'piaszczysty' | 'pylasty' | 'gliniasty' | 'ilasty' | 'nasyp' | 'organiczny';

interface OpisGruntu {
  readonly nazwa: string;
  readonly skrot: string;
  readonly grupa: GrupaGruntu;
  readonly spoisty: boolean;
}

const grunt = (nazwa: string, skrot: string, grupa: GrupaGruntu, spoisty: boolean): OpisGruntu => ({ nazwa, skrot, grupa, spoisty });

export const GRUNTY = {
  zwir: grunt('Żwir', 'Ż', 'zwirowy', false),
  pospolka: grunt('Pospółka', 'Po', 'zwirowy', false),
  piasekGruby: grunt('Piasek gruby', 'Pr', 'piaszczysty', false),
  piasekSredni: grunt('Piasek średni', 'Ps', 'piaszczysty', false),
  piasekDrobny: grunt('Piasek drobny', 'Pd', 'piaszczysty', false),
  piasekPylasty: grunt('Piasek pylasty', 'Pπ', 'piaszczysty', false),
  zwirGliniasty: grunt('Żwir gliniasty', 'Żg', 'zwirowy', true),
  pospolkaGliniasta: grunt('Pospółka gliniasta', 'Pog', 'zwirowy', true),
  piasekGliniasty: grunt('Piasek gliniasty', 'Pg', 'gliniasty', true),
  pylPiaszczysty: grunt('Pył piaszczysty', 'πp', 'pylasty', true),
  pyl: grunt('Pył', 'π', 'pylasty', true),
  glinaPiaszczysta: grunt('Glina piaszczysta', 'Gp', 'gliniasty', true),
  glina: grunt('Glina', 'G', 'gliniasty', true),
  glinaPylasta: grunt('Glina pylasta', 'Gπ', 'gliniasty', true),
  glinaPiaszczystaZwiezla: grunt('Glina piaszczysta zwięzła', 'Gpz', 'gliniasty', true),
  glinaZwiezla: grunt('Glina zwięzła', 'Gz', 'gliniasty', true),
  glinaPylastaZwiezla: grunt('Glina pylasta zwięzła', 'Gπz', 'gliniasty', true),
  ilPiaszczysty: grunt('Ił piaszczysty', 'Ip', 'ilasty', true),
  il: grunt('Ił', 'I', 'ilasty', true),
  ilPylasty: grunt('Ił pylasty', 'Iπ', 'ilasty', true),
  nasyp: grunt('Nasyp', 'NN', 'nasyp', false),
  torf: grunt('Torf', 'T', 'organiczny', true),
  namul: grunt('Namuł', 'Nm', 'organiczny', true),
} as const satisfies Readonly<Record<string, OpisGruntu>>;

export type RodzajGruntu = keyof typeof GRUNTY;

export const RODZAJE_GRUNTU = Object.keys(GRUNTY) as [RodzajGruntu, ...RodzajGruntu[]];

export const zWarstwaGruntu = z.object({
  rodzaj: z.enum(RODZAJE_GRUNTU),
  strop: wGranicach('odTerenu'),
  ciezar: wGranicach('ciezarGruntu'),
  ciezarPodWoda: wGranicach('ciezarGruntu').optional(),
  fi: wGranicach('katTarcia'),
  c: wGranicach('spojnosc'),
  cu: wGranicach('bezOdplywu').optional(),
  M0: wGranicach('modulGruntu').optional(),
  M: wGranicach('modulGruntu').optional(),
  wodaUstabilizowana: wGranicach('zwierciadlo').optional(),
  stan: z.number().min(-1).max(1.5).optional(),
  konsolidacja: z.enum(['A', 'B', 'C', 'D']).optional(),
  wilgotnosc: z.enum(['maloWilgotny', 'wilgotny', 'mokry']).optional(),
});

export type WarstwaGruntu = z.infer<typeof zWarstwaGruntu>;

const ROZNE = 1e-9;

export const zProfilGruntu = z.object({
  rodzaj: z.literal('profil'),
  warstwy: z.array(zWarstwaGruntu).min(1).max(12),
  woda: wGranicach('odTerenu').optional(),
  tarcie: wGranicach('tarciePodStopa').optional(),
}).superRefine(({ warstwy }, ctx) => {
  const zle = (nr: number, message: string): void => {
    ctx.addIssue({ code: 'custom', path: ['warstwy', nr, 'strop'], message });
  };

  for (const [nr, { strop }] of warstwy.entries()) {
    const wyzsza = warstwy[nr - 1];

    if (wyzsza === undefined && strop > ROZNE) zle(nr, 'Pierwsza warstwa zaczyna się od terenu.');

    if (wyzsza !== undefined && strop <= wyzsza.strop + ROZNE) zle(nr, 'Warstwy muszą iść po kolei w głąb.');
  }
});

export type ProfilGruntu = z.infer<typeof zProfilGruntu>;
