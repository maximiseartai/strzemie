/** Krótkie zapisy słupów do testów. */
import {
  betonKlasy, nowyProjekt, OPCJE_SLUPA, PARAMETRY_PL, stalGatunku, type DaneSlupa, type KlasaBetonu, type PretySlupa, type PrzekrojSlupa, type ZbrojenieSlupa, type ZestawSil,
} from '../src/index.ts';

/** Współczynniki brytyjskie, z którymi liczą przykłady Concrete Centre. */
export const UK = { ...PARAMETRY_PL, gammaC: 1.5, alfaCC: 0.85 };

export const boki = (dol: number, srednica: number, bok = 0, gora = dol): PretySlupa =>
  ({ uklad: 'boki', dol: { liczba: dol, srednica }, gora: { liczba: gora, srednica }, przod: { liczba: bok, srednica }, tyl: { liczba: bok, srednica } });

export const zbrojenie = (prety: PretySlupa, otulina: number, srednica = 8): ZbrojenieSlupa => ({ otulina, prety, strzemiona: { srednica, rozstaw: 175, rozstawPrzyKoncach: 175, spinki: true } });

export const zestaw = (N: number, pion: readonly [number, number] = [0, 0], bok: readonly [number, number] = [0, 0], reszta: Partial<ZestawSil> = {}): ZestawSil => ({
  id: 'z', nazwa: 'Zestaw', sytuacja: 'trwala', N, T: 0, pion: { poczatek: pion[0], koniec: pion[1], miedzy: null }, bok: { poczatek: bok[0], koniec: bok[1], miedzy: null }, prawieStale: null, ...reszta,
});

interface Skrot {
  przekroj: PrzekrojSlupa;
  prety: ZbrojenieSlupa;
  zestawy: ZestawSil[];
  beton?: KlasaBetonu;
  l?: number;
  l0?: number | readonly [number, number];
  stezony?: boolean;
  opcje?: Partial<DaneSlupa['opcje']>;
  reszta?: Partial<DaneSlupa>;
}

export function slup({ przekroj, prety, zestawy, beton = 'C30/37', l = 4, l0 = 4, stezony = true, opcje = {}, reszta = {} }: Skrot): DaneSlupa {
  const [pion, bok] = typeof l0 === 'number' ? [l0, l0] : l0;
  return {
    przekroj, zbrojenie: prety, beton: betonKlasy(beton), beton28: betonKlasy(beton), stal: stalGatunku('B500B'), stalStrzemion: stalGatunku('B500B'), kruszywo: 16, cement: 'N', srodowisko: nowyProjekt().srodowisko,
    parametry: PARAMETRY_PL, l, kierunki: { pion: { l0: pion, stezony, nazwa: 'wokół osi y' }, bok: { l0: bok, stezony, nazwa: 'wokół osi z' } }, zestawy, opcje: { ...OPCJE_SLUPA, ...opcje }, ...reszta,
  };
}
