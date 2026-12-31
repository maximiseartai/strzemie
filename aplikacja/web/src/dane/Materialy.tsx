import { betonKlasy, betonZBadan, DOMYSLNE, stalGatunku, type BetonZBadan, type KlasaBetonu, type KlasaDodatkowa, type Projekt, zGranic } from '@strzemie/silnik';
import { useProjekt } from '../stan/projekt.ts';
import { Segmenty } from '../ui/index.tsx';
import { bez, edytuj, zmienRaz } from './edycja.ts';
import { OPCJE_BETONU, OPCJE_CEMENTU, OPCJE_EKSPOZYCJI, OPCJE_KRUSZYWA, OPCJE_STALI, opcjeDodatkowe, RODZAJE_DODATKOWE, wartoscZBadan } from './opisy.ts';
import { Pole, PoleWyboru, Wiecej } from './pola.tsx';
import css from './dane.module.css';

const Z_BADAN = 'zBadan';
const SKAD = [{ wartosc: 'klasa', etykieta: 'Z klasy' }, { wartosc: Z_BADAN, etykieta: 'Z odwiertów' }] as const;
const KTORA = [{ wartosc: 'srednia', etykieta: 'Średnia' }, { wartosc: 'charakterystyczna', etykieta: 'Charakterystyczna' }] as const;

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
      <PoleWyboru<KlasaBetonu | typeof Z_BADAN>
        nazwa="Beton" wartosc={m.betonZBadan ? Z_BADAN : m.beton} uwagi="materialy.beton"
        opcje={m.betonZBadan ? [{ wartosc: Z_BADAN, etykieta: 'Z odwiertów' }, ...OPCJE_BETONU] : OPCJE_BETONU}
        onZmiana={(v) => { if (v !== Z_BADAN) zmienRaz((p) => ({ ...p, materialy: { ...bez(p.materialy, 'betonZBadan'), beton: v } })); }}
      />
      <PoleWyboru nazwa="Stal prętów" wartosc={m.stalPodluzna} opcje={OPCJE_STALI} uwagi="materialy.stalPodluzna" onZmiana={(stalPodluzna) => zmienRaz(zMaterialami({ stalPodluzna }))} />
      <PoleWyboru nazwa="Stal strzemion" wartosc={m.stalStrzemion} opcje={OPCJE_STALI} uwagi="materialy.stalStrzemion" onZmiana={(stalStrzemion) => zmienRaz(zMaterialami({ stalStrzemion }))} />
      {stalGatunku(m.stalPodluzna).dawna || stalGatunku(m.stalStrzemion).dawna
        ? <p className={css.dopisek}>Dawny gatunek, tylko do oceny istniejących belek.</p> : null}
      <Wiecej nazwa="Środowisko i skład betonu" pola={['materialy.betonZBadan', 'srodowisko.ekspozycja', 'srodowisko.okresUzytkowania', 'srodowisko.wilgotnosc', 'srodowisko.wiekObciazenia', 'materialy.cement', 'materialy.rodzajKruszywa', 'materialy.kruszywo', 'materialy.ciezar']}>
        <BetonZOdwiertow m={m} />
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
        <Pole nazwa="Wilgotność" jednostka="%" wartosc={sr.wilgotnosc} miejsca={0} krok={5} {...zGranic('wilgotnosc')} uwagi="srodowisko.wilgotnosc" onZmiana={(wilgotnosc) => edytuj('wilgotnosc', zeSrodowiskiem({ wilgotnosc }))} />
        <Pole nazwa="Wiek przy obciążeniu" jednostka="dni" wartosc={sr.wiekObciazenia} miejsca={0} krok={1} krokDuzy={7} {...zGranic('wiek')} uwagi="srodowisko.wiekObciazenia" onZmiana={(wiekObciazenia) => edytuj('wiekObciazenia', zeSrodowiskiem({ wiekObciazenia }))} />
        <PoleWyboru nazwa="Cement" wartosc={m.cement ?? DOMYSLNE.cement} opcje={OPCJE_CEMENTU} uwagi="materialy.cement" onZmiana={(cement) => zmienRaz(zMaterialami({ cement }))} />
        <PoleWyboru nazwa="Rodzaj kruszywa" wartosc={m.rodzajKruszywa ?? DOMYSLNE.rodzajKruszywa} opcje={OPCJE_KRUSZYWA} uwagi="materialy.rodzajKruszywa" onZmiana={(rodzajKruszywa) => zmienRaz(zMaterialami({ rodzajKruszywa }))} />
        <Pole nazwa="Kruszywo do" jednostka="mm" wartosc={m.kruszywo} miejsca={0} krok={1} {...zGranic('kruszywo')} uwagi="materialy.kruszywo" onZmiana={(kruszywo) => edytuj('kruszywo', zMaterialami({ kruszywo }))} />
        <Pole nazwa="Ciężar żelbetu" jednostka="kN/m³" wartosc={m.ciezar} miejsca={1} krok={0.5} {...zGranic('ciezar')} uwagi="materialy.ciezar" onZmiana={(ciezar) => edytuj('ciezar', zMaterialami({ ciezar }))} />
      </Wiecej>
    </>
  );
}

/** Wytrzymałość z próbek wyciętych z istniejącej belki. Zastępuje klasę. */
function BetonZOdwiertow({ m }: { m: Materialy }) {
  const b = m.betonZBadan;
  const zapisz = (nowy: BetonZBadan) => zMaterialami({ betonZBadan: nowy });
  // Obie liczby opisują ten sam beton, więc zmiana rodzaju przelicza wartość i nośność belki zostaje ta sama.
  const jako = (rodzaj: (typeof KTORA)[number]['wartosc'], { fcm, fck }: { fcm: number; fck: number }): BetonZBadan =>
    (rodzaj === 'srednia' ? { srednia: fcm } : { charakterystyczna: fck });
  return (
    <>
      <PoleWyboru
        nazwa="Wytrzymałość betonu" wartosc={b ? Z_BADAN : 'klasa'} opcje={SKAD} uwagi="materialy.betonZBadan"
        onZmiana={(v) => zmienRaz(v === Z_BADAN ? zapisz(jako('srednia', betonKlasy(m.beton))) : (p) => ({ ...p, materialy: bez(p.materialy, 'betonZBadan') }))}
      />
      {b ? (
        <>
          <Pole
            nazwa="Wynik badań" jednostka="MPa" wartosc={wartoscZBadan(b)} miejsca={1} krok={1} {...zGranic('zBadan')}
            onZmiana={(v) => edytuj('betonZBadan', zapisz('srednia' in b ? { srednia: v } : { charakterystyczna: v }))}
          />
          <Segmenty nazwa="Która to wytrzymałość" wartosc={'srednia' in b ? 'srednia' : 'charakterystyczna'} opcje={KTORA} onZmiana={(rodzaj) => zmienRaz(zapisz(jako(rodzaj, betonZBadan(b))))} />
        </>
      ) : null}
    </>
  );
}
