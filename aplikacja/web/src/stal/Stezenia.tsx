import { czescDlugosciZMetrow, gdzieStezenieM, KROK_STEZENIA_M, przesunStezenie, rozpietoscBelki, usunStezenie, zakresStezenia } from '@strzemie/edycja/belka-stalowa';
import type { Uklad } from '@strzemie/uklady';
import { zJednostka } from '../format.ts';
import { rzut, rzutKierunku, type Kamera } from '../kamera/rzut.ts';
import { useUklad, zmienUklad } from '../stan/uklad.ts';
import { Kolko, Uchwyt } from '../uklad/Uchwyt.tsx';
import { przekrojW, wPrzekroju, type KsztaltBelki } from './ksztalt.ts';
import css from './rysunek.module.css';

const WIDZIANA_Z_CZOLA = 0.2;

const NA_LICZBE_PX = 64;

const NAD_PASEM_PX = 16;

interface Props {
  u: Uklad;
  k: Kamera;
  ksztalt: KsztaltBelki;
  gdzieM: readonly number[];
  polowaRozstawu: number;
}

const dokument = (): Uklad => useUklad.getState().uklad!;

const przesun = (przed: Uklad, nr: number, oIleM: number, drobno: boolean): Uklad =>
  przesunStezenie(przed, nr, czescDlugosciZMetrow(gdzieStezenieM(przed, nr) + oIleM, rozpietoscBelki(przed), drobno ? KROK_STEZENIA_M.drobny : KROK_STEZENIA_M.zwykly));

export function Stezenia({ u, k, ksztalt, gdzieM, polowaRozstawu }: Props) {
  const [osX, osY] = rzutKierunku(k, { x: 1, y: 0, z: 0 });
  const pikseliNaMetr = Math.hypot(osX, osY);

  if (pikseliNaMetr < WIDZIANA_Z_CZOLA * k.s) return null;
  const E = rzut(k);
  const odstepy = gdzieM.slice(1).map((x, i) => (x - gdzieM[i]!) * pikseliNaMetr);
  const ciasno = Math.min(...odstepy) < NA_LICZBE_PX;
  const naMetry = (dx: number, dy: number): number => (dx * osX + dy * osY) / pikseliNaMetr ** 2;

  return gdzieM.map((xM, nr) => {
    const p = przekrojW(ksztalt, xM);
    const [x, y] = E(wPrzekroju(p, 0, ksztalt.h / 2));
    const [konX, konY] = E({ ...wPrzekroju(p, 0, ksztalt.h / 2), z: polowaRozstawu });
    const zakres = zakresStezenia(u, nr);
    const miejsce = zJednostka(xM, 'polozenie');

    return (
      <Uchwyt
        key={nr} klucz={`stezenie-${nr}`} nazwa={`Belka poprzeczna ${nr + 1}`} suwak={{ teraz: xM, od: zakres.od, do: zakres.do, tekst: `${miejsce} od lewej podpory` }}
        przed={dokument} ruch={(przed, dx, dy, dokladnie) => przesun(przed, nr, naMetry(dx, dy), dokladnie)}
        klawisz={(przed, prawo, gora, drobno) => przesun(przed, nr, (prawo + gora) * (drobno ? KROK_STEZENIA_M.drobny : KROK_STEZENIA_M.zwykly), drobno)} onUsun={() => zmienUklad((q) => usunStezenie(q, nr))}
      >
        <line className={css.poleBelki} x1={x} y1={y} x2={konX} y2={konY} />
        <Kolko x={x} y={y} />
        <text className={css.miejsce} data-ciasno={ciasno || undefined} x={x} y={y - NAD_PASEM_PX} textAnchor="middle">{miejsce}</text>
      </Uchwyt>
    );
  });
}
