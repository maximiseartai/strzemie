import { betonKlasy, stalGatunku, type Projekt } from '@strzemie/silnik';
import { liczba } from '../format.ts';
import { useProjekt } from '../stan/projekt.ts';
import { edytuj, zmienRaz } from './edycja.ts';
import { OPCJE_BETONU, OPCJE_EKSPOZYCJI, OPCJE_STALI } from './opisy.ts';
import { Pole, PoleWyboru } from './pola.tsx';
import css from './dane.module.css';

type Materialy = Projekt['materialy'];
type Srodowisko = Projekt['srodowisko'];

const zMaterialami = (z: Partial<Materialy>) => (p: Projekt): Projekt => ({ ...p, materialy: { ...p.materialy, ...z } });
const zeSrodowiskiem = (z: Partial<Srodowisko>) => (p: Projekt): Projekt => ({ ...p, srodowisko: { ...p.srodowisko, ...z } });

export default function Materialy() {
  const m = useProjekt((s) => s.projekt.materialy);
  const sr = useProjekt((s) => s.projekt.srodowisko);
  const fcd = useProjekt((s) => (s.projekt.parametry.alfaCC * betonKlasy(s.projekt.materialy.beton).fck) / s.projekt.parametry.gammaC);
  const fyd = useProjekt((s) => stalGatunku(s.projekt.materialy.stalPodluzna).fyk / s.projekt.parametry.gammaS);
  return (
    <>
      <PoleWyboru nazwa="Beton" wartosc={m.beton} opcje={OPCJE_BETONU} uwagi="materialy.beton" onZmiana={(beton) => zmienRaz(zMaterialami({ beton }))} />
      <PoleWyboru nazwa="Stal prętów" wartosc={m.stalPodluzna} opcje={OPCJE_STALI} uwagi="materialy.stalPodluzna" onZmiana={(stalPodluzna) => zmienRaz(zMaterialami({ stalPodluzna }))} />
      <PoleWyboru nazwa="Stal strzemion" wartosc={m.stalStrzemion} opcje={OPCJE_STALI} uwagi="materialy.stalStrzemion" onZmiana={(stalStrzemion) => zmienRaz(zMaterialami({ stalStrzemion }))} />
      <p className={css.dopisek}>
        Do obliczeń: <i>f</i><sub>cd</sub> = {liczba(fcd, 'sigmaBetonu')} MPa, <i>f</i><sub>yd</sub> = {liczba(fyd, 'sigmaStali')} MPa.
        {stalGatunku(m.stalPodluzna).dawna || stalGatunku(m.stalStrzemion).dawna
          ? ' Wybrano dawny gatunek stali. Używaj go tylko do oceny istniejących belek.' : null}
      </p>
      <PoleWyboru nazwa="Ekspozycja" wartosc={sr.ekspozycja} opcje={OPCJE_EKSPOZYCJI} uwagi="srodowisko.ekspozycja" onZmiana={(ekspozycja) => zmienRaz(zeSrodowiskiem({ ekspozycja }))} />
      <Pole nazwa="Wilgotność" jednostka="%" wartosc={sr.wilgotnosc} miejsca={0} krok={5} min={20} max={100} uwagi="srodowisko.wilgotnosc" onZmiana={(wilgotnosc) => edytuj('wilgotnosc', zeSrodowiskiem({ wilgotnosc }))} />
      <Pole nazwa="Wiek przy obciążeniu" jednostka="dni" wartosc={sr.wiekObciazenia} miejsca={0} krok={1} krokDuzy={7} min={1} max={36500} uwagi="srodowisko.wiekObciazenia" onZmiana={(wiekObciazenia) => edytuj('wiekObciazenia', zeSrodowiskiem({ wiekObciazenia }))} />
      <Pole nazwa="Kruszywo do" jednostka="mm" wartosc={m.kruszywo} miejsca={0} krok={1} min={4} max={63} uwagi="materialy.kruszywo" onZmiana={(kruszywo) => edytuj('kruszywo', zMaterialami({ kruszywo }))} />
      <Pole nazwa="Ciężar żelbetu" jednostka="kN/m³" wartosc={m.ciezar} miejsca={1} krok={0.5} min={1} max={40} uwagi="materialy.ciezar" onZmiana={(ciezar) => edytuj('ciezar', zMaterialami({ ciezar }))} />
    </>
  );
}
