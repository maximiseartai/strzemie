import { betonKlasy, czyPozar, otulinaBelki, otulinaPlyty, otulinaSlupa, type Krok, type SkladnikiOtuliny } from '@strzemie/silnik';
import type { Teczka } from '@strzemie/strop';
import { krokiSlupaUkladu } from '@strzemie/uklady';
import { zapis, zJednostka } from '../format.ts';
import notka from '../notka/notka.module.css';
import { krokiWarunku } from '../obliczenia/kroki.ts';
import { Tekst } from '../obliczenia/Tekst.tsx';
import type { PozycjaOpisu } from './tresc.ts';

export interface WierszOtuliny {
  nazwa: string;
  symbol: string;
  mm: number;
  skad: string;
}

const NAJMNIEJSZA_OTULINA = 10;
const krokZ = (kroki: readonly Krok[], ...symbole: string[]): number | undefined => kroki.find((k) => symbole.includes(k.symbol))?.wynik;

function zeSkladnikow({ przyczepnosc, trwalosc, klasaKonstrukcji, odchylka, wymagana }: SkladnikiOtuliny, ekspozycja: string, naPrecie: boolean): WierszOtuliny[] {
  return [
    { nazwa: 'Przyczepność', symbol: 'c_min,b', mm: przyczepnosc, skad: `${naPrecie ? 'średnica pręta' : 'strzemię albo pręt bez grubości strzemienia'}, 4.4.1.2(3)` },
    { nazwa: 'Trwałość', symbol: 'c_min,dur', mm: trwalosc, skad: `${ekspozycja}, klasa konstrukcji S${klasaKonstrukcji}, tabl. 4.3N i 4.4N` },
    { nazwa: 'Odchyłka na budowie', symbol: 'Δc_dev', mm: odchylka, skad: '4.4.1.3(1)' },
    { nazwa: 'Potrzebna otulina', symbol: 'c_nom', mm: wymagana, skad: `większa z dwóch pierwszych, co najmniej ${NAJMNIEJSZA_OTULINA} mm, i odchyłka, (4.1)` },
  ];
}

function zPozaru(t: Teczka, p: PozycjaOpisu, kroki: readonly Krok[]): WierszOtuliny[] {
  const { odpornosc } = t.ustawienia;
  const tablica = p.sprawdzenia.find((s) => czyPozar(s.id) && s.nazwa === 'Tablica odporności ogniowej');
  const [os, najmniej] = [krokZ(kroki, 'a_m', 'a'), krokZ(kroki, 'a_{min}')];
  if (odpornosc === undefined || !tablica || os === undefined || najmniej === undefined) return [];
  const inaczej = tablica.status === 'nieDotyczy' ? ` ${tablica.opis}` : '';
  return [{ nazwa: 'Oś pręta w pożarze', symbol: 'a_min', mm: najmniej, skad: `REI ${odpornosc}, ${tablica.punkt.split(', ').at(-1)}. Oś leży ${zapis(os, Number.isInteger(os) ? 0 : 1)} mm od powierzchni.${inaczej}` }];
}

export function otulinaPozycji(t: Teczka, p: PozycjaOpisu): WierszOtuliny[] {
  const { element: e, rachunek: r } = p;
  const przyjeta = (mm: number, czego: string): WierszOtuliny => ({ nazwa: 'Przyjęto', symbol: 'c_nom', mm, skad: `do krawędzi ${czego}` });
  if (e.rodzaj === 'plyta' && r.rodzaj === 'plyta') {
    const { plyta } = e;
    return [
      ...zeSkladnikow(otulinaPlyty(plyta, betonKlasy(plyta.materialy.beton).fck), plyta.srodowisko.ekspozycja, true),
      ...(r.wynik.ok ? zPozaru(t, p, krokiWarunku(r.wynik, 'pozar-plyta')) : []), przyjeta(plyta.zbrojenie.otulina, 'prętów głównych'),
    ];
  }
  if (r.rodzaj === 'belka') {
    const { projekt, wynik } = r;
    if (!wynik.ok) return [];
    return [
      ...zeSkladnikow(otulinaBelki(projekt, wynik.model.beton28.fck), projekt.srodowisko.ekspozycja, false),
      ...(wynik.analiza.pozar ? zPozaru(t, p, krokiWarunku(wynik, 'pozar-tablica')) : []), przyjeta(projekt.zbrojenie.otulina, 'strzemienia'),
    ];
  }
  if (r.rodzaj === 'slup' && r.wynik?.ok) {
    const { dane, wynik } = r.wynik;
    const kroki = dane.odpornosc === undefined ? [] : krokiSlupaUkladu(r.wynik).filter((q) => q.id === 'slup-pozar').flatMap((q) => q.czesci.flatMap((c) => c.kroki));
    return [
      ...zeSkladnikow(otulinaSlupa(dane, wynik.geometria.prety.map((q) => q.srednica)), dane.srodowisko.ekspozycja, false), ...zPozaru(t, p, kroki), przyjeta(dane.zbrojenie.otulina, 'strzemienia'),
    ];
  }
  if (r.rodzaj === 'stopa' && r.wynik?.ok) {
    const naChudym = r.wynik.wynik.sprawdzenia.find((s) => s.id === 'otulinaStopy')!;
    return [
      { nazwa: 'Potrzebna otulina', symbol: 'c_nom', mm: naChudym.granica, skad: `${r.wynik.dane.stopa.zbrojenie.wprostNaGruncie ? 'beton lany wprost na grunt' : 'beton na chudym betonie'}, ${naChudym.punkt}` },
      przyjeta(naChudym.wartosc, 'dolnych prętów'),
    ];
  }
  return [];
}

export function TabelaOtuliny({ wiersze }: { wiersze: readonly WierszOtuliny[] }) {
  return (
    <div>
      <h3>Otulina</h3>
      <table className={notka.tabela}>
        <thead><tr><th scope="col">Składnik</th><th scope="col">Symbol</th><th scope="col">Wartość</th><th scope="col" className={notka.doLewej}>Skąd</th></tr></thead>
        <tbody>
          {wiersze.map((w) => <tr key={w.nazwa}><th scope="row">{w.nazwa}</th><td><Tekst>{w.symbol}</Tekst></td><td>{w.nazwa === 'Przyjęto' ? <b>{zJednostka(w.mm, 'wymiar')}</b> : zJednostka(w.mm, 'wymiar')}</td><td className={`${notka.doLewej} ${notka.lamany}`}>{w.skad}</td></tr>)}
        </tbody>
      </table>
    </div>
  );
}
