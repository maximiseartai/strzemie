/**
 * Pełzanie mocno ściśniętego betonu, 3.1.4(4). Powyżej 0,45·f_ck(t₀) w betonie powstają mikrorysy i odkształcenie rośnie
 * szybciej niż naprężenie. Norma tego nie zabrania, tylko każe policzyć z większym współczynnikiem pełzania (3.7).
 * Bierzemy naprężenie z krawędzi dla całego przekroju, co jest po bezpiecznej stronie.
 */
import type { Model, Sekcja } from '../model.ts';
import type { Strona } from '../sgn/wspolne.ts';
import { odpowiedz, plaszczyznaFazyI, type Odpowiedz } from './odpowiedz.ts';
import { GRANICA_PELZANIA, mnoznikPelzania } from './reologia.ts';
import type { PunktRownowagi } from './rownowaga.ts';

/** Naprężenie zaokrąglamy w górę do tej części f_ck, żeby nie liczyć osobnego przekroju w każdej stacji. */
const KROK = 0.005;

/** Ściskanie na krawędzi od momentu 1 Nmm zaraz po obciążeniu, 1/mm³. Wtedy jest największe, bo potem część siły przejmują pręty. */
const naJednostke = ({ fazaI, fazaII, przekroj: { h } }: Odpowiedz, zarysowany: boolean): number =>
  (zarysowany && fazaII ? (h - fazaII.yOsi) / fazaII.I : (h - fazaI.yc) / fazaI.I);

type Pelzajacy = (sekcja: Sekcja, o: Pick<Odpowiedz, 'strona'>, M: number, zarysowany: boolean) => { o: Odpowiedz; punkt: PunktRownowagi } | null;

/** Oddaje funkcję, która dla mocno ściśniętego przekroju podaje jego odpowiedź z pełzaniem nieliniowym. null = pełzanie jest proporcjonalne. */
export function przekrojPelzajacy(model: Model, phi: number): Pelzajacy {
  const { stal: { Es }, beton: { fck, Ecm }, beton28 } = model;
  const doraznie = new Map<string, Odpowiedz>();
  const pelzajace = new Map<string, Odpowiedz>();
  const z = (pamiec: Map<string, Odpowiedz>, klucz: string, sekcja: Sekcja, strona: Strona, alfaE: number): Odpowiedz => {
    let o = pamiec.get(klucz);
    if (!o) pamiec.set(klucz, (o = odpowiedz(model, sekcja, strona, { rodzaj: 'liniowe', alfaE })));
    return o;
  };
  return (sekcja, { strona }, M, zarysowany) => {
    const klucz = `${sekcja.indeks}/${strona}`;
    const kSigma = (M * naJednostke(z(doraznie, klucz, sekcja, strona, Es / Ecm), zarysowany)) / fck;
    if (kSigma <= GRANICA_PELZANIA) return null;
    const k = Math.min(1, Math.ceil(kSigma / KROK) * KROK);
    const o = z(pelzajace, `${klucz}/${k.toFixed(3)}`, sekcja, strona, (Es * (1 + phi * mnoznikPelzania(k))) / beton28.Ecm);
    return { o, punkt: zarysowany ? o.wRysie(M) : { ...plaszczyznaFazyI(o, M), M } };
  };
}
