import { domyslnaGrupa, GRUNTY, maTablice, odczytajZTablic, type Grunt, type ProfilGruntu, type PrzyjetaWarstwa, type RodzajGruntu, type WarstwaGruntu } from '@strzemie/silnik';

const DO_SETNYCH = 100;

const TEN_SAM_STROP = 1e-6;

export const doCentymetra = (v: number): number => Math.round(v * DO_SETNYCH) / DO_SETNYCH;

type Cechy = Pick<WarstwaGruntu, 'ciezar' | 'fi' | 'c' | 'M0' | 'M'>;

const BEZ_TABLIC = {
  nasyp: { ciezar: 17, fi: 25, c: 0, M0: 20, M: 25 },
  torf: { ciezar: 11, fi: 8, c: 8, M0: 0.5, M: 1 },
  namul: { ciezar: 15, fi: 8, c: 8, M0: 1, M: 2 },
} as const satisfies Partial<Record<RodzajGruntu, Cechy>>;

const DO_ZASTAPIENIA: Cechy = { ciezar: 18, fi: 20, c: 0 };

const STAN_NA_POCZATEK = { sypki: 0.5, spoisty: 0.3 } as const;

export function nowaWarstwa(rodzaj: RodzajGruntu, strop: number): WarstwaGruntu {
  if (!maTablice(rodzaj)) return { rodzaj, strop, ...(rodzaj in BEZ_TABLIC ? BEZ_TABLIC[rodzaj as keyof typeof BEZ_TABLIC] : DO_ZASTAPIENIA) };

  const cecha = GRUNTY[rodzaj].spoisty ? { stan: STAN_NA_POCZATEK.spoisty, konsolidacja: domyslnaGrupa(rodzaj) } : { stan: STAN_NA_POCZATEK.sypki, wilgotnosc: 'wilgotny' as const };

  return odczytajZTablic({ rodzaj, strop, ...DO_ZASTAPIENIA, ...cecha });
}

interface DoProfilu {
  readonly grunt: Grunt;
  readonly glebokosc: number;
  readonly przyjete: readonly PrzyjetaWarstwa[];
}

function zTablicy({ rodzaj, stan, konsolidacja, wilgotnosc }: PrzyjetaWarstwa['grunt'], strop: number): WarstwaGruntu {
  return odczytajZTablic({ rodzaj, strop, ...DO_ZASTAPIENIA, stan, ...(konsolidacja && { konsolidacja }), ...(wilgotnosc && { wilgotnosc }) });
}

function zModulem(przyjeta: PrzyjetaWarstwa | undefined, domyslny: RodzajGruntu): Pick<WarstwaGruntu, 'rodzaj' | 'M0' | 'M'> {
  if (przyjeta === undefined) return { rodzaj: domyslny };
  const { rodzaj, parametry: { M0, M } } = przyjeta.grunt;

  return { rodzaj, M0, M };
}

export function naProfil({ grunt, glebokosc, przyjete }: DoProfilu): ProfilGruntu {
  if (grunt.rodzaj === 'profil') return grunt;

  if (grunt.rodzaj === 'opor') return { rodzaj: 'profil', warstwy: [przyjete[0] ? zTablicy(przyjete[0].grunt, 0) : nowaWarstwa('piasekSredni', 0)] };

  const { ciezar, ciezarPod = ciezar, fi, c, cu, woda, tarcie, slabsza } = grunt;
  const wSpodzie = slabsza !== undefined && slabsza.strop <= glebokosc + TEN_SAM_STROP;
  const podStopa = wSpodzie ? undefined : przyjete.find(({ warstwa }) => warstwa === 1);
  const glebiej = przyjete.find(({ warstwa }) => warstwa === (wSpodzie ? 1 : 2));
  const nosna = { ...zModulem(podStopa, c > 0 ? 'glinaPiaszczysta' : 'piasekSredni'), fi, c, ...(cu === undefined ? null : { cu }) };

  return {
    rodzaj: 'profil', ...(woda === undefined ? null : { woda }), ...(tarcie === undefined ? null : { tarcie }),
    warstwy: [
      { ...nosna, strop: 0, ciezar }, ...(ciezarPod === ciezar ? [] : [{ ...nosna, strop: glebokosc, ciezar: ciezarPod }]), ...(slabsza === undefined ? [] : [{ ...zModulem(glebiej, 'glina'), ...slabsza }]),
    ],
  };
}

export function naRodzaj(warstwa: WarstwaGruntu, rodzaj: RodzajGruntu): WarstwaGruntu {
  const nowa = nowaWarstwa(rodzaj, warstwa.strop);
  const tenSamStan = GRUNTY[rodzaj].spoisty === GRUNTY[warstwa.rodzaj].spoisty && maTablice(rodzaj) && warstwa.stan !== undefined;
  const { wodaUstabilizowana } = warstwa;

  return { ...(tenSamStan ? odczytajZTablic({ ...nowa, stan: warstwa.stan }) : nowa), ...(wodaUstabilizowana === undefined ? null : { wodaUstabilizowana }) };
}

export const bezWarstwy = (warstwy: readonly WarstwaGruntu[], nr: number): WarstwaGruntu[] => warstwy.toSpliced(nr, 1).map((warstwa, i) => (i === 0 ? { ...warstwa, strop: 0 } : warstwa));

export const zWarstwa = (warstwy: readonly WarstwaGruntu[], nowa: WarstwaGruntu): WarstwaGruntu[] => [...warstwy.filter(({ strop }) => Math.abs(strop - nowa.strop) > TEN_SAM_STROP), nowa].toSorted((a, b) => a.strop - b.strop);
