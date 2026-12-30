import { DOMYSLNE, stalGatunku, type KlasaDodatkowa, type Projekt } from '@strzemie/silnik';
import { useProjekt } from '../stan/projekt.ts';
import { edytuj, zmienRaz } from './edycja.ts';
import { OPCJE_BETONU, OPCJE_CEMENTU, OPCJE_EKSPOZYCJI, OPCJE_STALI, opcjeDodatkowe, RODZAJE_DODATKOWE } from './opisy.ts';
import { Pole, PoleWyboru, Wiecej } from './pola.tsx';
import css from './dane.module.css';

const OKRESY = [{ wartosc: '50', etykieta: '50 lat' }, { wartosc: '100', etykieta: '100 lat' }] as const;

type Materialy = Projekt['materialy'];
type Srodowisko = Projekt['srodowisko'];

const zMaterialami = (z: Partial<Materialy>) => (p: Projekt): Projekt => ({ ...p, materialy: { ...p.materialy, ...z } });
const zeSrodowiskiem = (z: Partial<Srodowisko>) => (p: Projekt): Projekt => ({ ...p, srodowisko: { ...p.srodowisko, ...z } });

export default function Materialy() {
  const m = useProjekt((s) => s.projekt.materialy);
  const sr = useProjekt((s) => s.projekt.srodowisko);
  return (
    <>
      <PoleWyboru nazwa="Beton" wartosc={m.beton} opcje={OPCJE_BETONU} uwagi="materialy.beton" onZmiana={(beton) => zmienRaz(zMaterialami({ beton }))} />
      <PoleWyboru nazwa="Stal prętów" wartosc={m.stalPodluzna} opcje={OPCJE_STALI} uwagi="materialy.stalPodluzna" onZmiana={(stalPodluzna) => zmienRaz(zMaterialami({ stalPodluzna }))} />
      <PoleWyboru nazwa="Stal strzemion" wartosc={m.stalStrzemion} opcje={OPCJE_STALI} uwagi="materialy.stalStrzemion" onZmiana={(stalStrzemion) => zmienRaz(zMaterialami({ stalStrzemion }))} />
      {stalGatunku(m.stalPodluzna).dawna || stalGatunku(m.stalStrzemion).dawna
        ? <p className={css.dopisek}>Dawny gatunek, tylko do oceny istniejących belek.</p> : null}
      <Wiecej pola={['srodowisko.ekspozycja', 'srodowisko.okresUzytkowania', 'srodowisko.wilgotnosc', 'srodowisko.wiekObciazenia', 'materialy.cement', 'materialy.kruszywo', 'materialy.ciezar']}>
        <PoleWyboru nazwa="Ekspozycja" wartosc={sr.ekspozycja} opcje={OPCJE_EKSPOZYCJI} uwagi="srodowisko.ekspozycja" onZmiana={(ekspozycja) => zmienRaz(zeSrodowiskiem({ ekspozycja }))} />
        {RODZAJE_DODATKOWE.map(({ przedrostek, nazwa }) => {
          const klasy = sr.ekspozycjaDodatkowa ?? [];
          return (
            <PoleWyboru
              // Lista z pliku może mieć dwie klasy jednego rodzaju. Decyduje wyższa, więc ją pokazujemy.
              key={przedrostek} nazwa={nazwa} wartosc={klasy.filter((k) => k.startsWith(przedrostek)).toSorted().at(-1) ?? 'brak'} opcje={opcjeDodatkowe(przedrostek)}
              onZmiana={(k) => zmienRaz(zeSrodowiskiem({ ekspozycjaDodatkowa: [...klasy.filter((q) => !q.startsWith(przedrostek)), ...(k === 'brak' ? [] : [k as KlasaDodatkowa])] }))}
            />
          );
        })}
        <PoleWyboru
          nazwa="Okres użytkowania" wartosc={String(sr.okresUzytkowania ?? DOMYSLNE.okresUzytkowania) as '50' | '100'} opcje={OKRESY} uwagi="srodowisko.okresUzytkowania"
          onZmiana={(v) => zmienRaz(zeSrodowiskiem({ okresUzytkowania: v === '100' ? 100 : 50 }))}
        />
        <Pole nazwa="Wilgotność" jednostka="%" wartosc={sr.wilgotnosc} miejsca={0} krok={5} min={20} max={100} uwagi="srodowisko.wilgotnosc" onZmiana={(wilgotnosc) => edytuj('wilgotnosc', zeSrodowiskiem({ wilgotnosc }))} />
        <Pole nazwa="Wiek przy obciążeniu" jednostka="dni" wartosc={sr.wiekObciazenia} miejsca={0} krok={1} krokDuzy={7} min={1} max={36500} uwagi="srodowisko.wiekObciazenia" onZmiana={(wiekObciazenia) => edytuj('wiekObciazenia', zeSrodowiskiem({ wiekObciazenia }))} />
        <PoleWyboru nazwa="Cement" wartosc={m.cement ?? DOMYSLNE.cement} opcje={OPCJE_CEMENTU} uwagi="materialy.cement" onZmiana={(cement) => zmienRaz(zMaterialami({ cement }))} />
        <Pole nazwa="Kruszywo do" jednostka="mm" wartosc={m.kruszywo} miejsca={0} krok={1} min={4} max={63} uwagi="materialy.kruszywo" onZmiana={(kruszywo) => edytuj('kruszywo', zMaterialami({ kruszywo }))} />
        <Pole nazwa="Ciężar żelbetu" jednostka="kN/m³" wartosc={m.ciezar} miejsca={1} krok={0.5} min={1} max={40} uwagi="materialy.ciezar" onZmiana={(ciezar) => edytuj('ciezar', zMaterialami({ ciezar }))} />
      </Wiecej>
    </>
  );
}
