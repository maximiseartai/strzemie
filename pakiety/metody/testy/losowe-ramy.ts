import type { KoniecPreta, Uklad } from '@strzemie/uklady';
import { losowyUklad } from '../../uklady/testy/losowy-uklad.ts';
import type { MetodaPrzemieszczen } from '../src/index.ts';

const WYDLUZENIE_RZADZI_OD = 15;

const przegub = (k: KoniecPreta | undefined): KoniecPreta | undefined => (k?.obrot === 'wolny' || k?.obrotWBok === 'wolny' ? { obrot: 'wolny' } : undefined);

export function ramaZZajec(ziarno: number): Uklad {
  const u = losowyUklad(ziarno, { przestrzen: false });

  return {
    ...u, prety: u.prety.map(({ koniecOd, koniecDo, obrot: _obrot, ...pret }) => {
      const [od, dokad] = [przegub(koniecOd), przegub(koniecDo)];

      return { ...pret, ...(od && { koniecOd: od }), ...(dokad && { koniecDo: dokad }) };
    }),
  };
}

const najwiekszaCo6 = (konce: Float64Array, od: number): number => konce.reduce((s, v, i) => (i % 6 === od ? Math.max(s, Math.abs(v)) : s), 0);

export const prawieRuchomy = (m: MetodaPrzemieszczen): boolean => m.podstawowy.stany.some(({ konce }) => {
  const [N, M] = [najwiekszaCo6(konce, 0), najwiekszaCo6(konce, 5)];

  return N > 1e-3 && N > WYDLUZENIE_RZADZI_OD * M;
});
