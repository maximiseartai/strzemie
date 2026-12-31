/** Losowe projekty, które przechodzą przez schemat, choć nikt rozsądny by ich nie narysował. Do sprawdzania, że silnik nigdy nie rzuca wyjątku. */
import {
  GATUNKI_STALI, KLASY_BETONU, KLASY_CEMENTU, KLASY_DODATKOWE, KLASY_EKSPOZYCJI, KSZTALTY, nowyProjekt, ODDZIALYWANIA, POZAR_PO_WLACZENIU, RODZAJE_KRUSZYWA, zProjekt,
  type IdKsztaltu, type Obciazenie, type Projekt, type Przekroj,
} from '../src/index.ts';
import { losowe } from './pomoc.ts';

type Los = ReturnType<typeof losowe>;
/** Równomiernie w skali logarytmicznej, więc małe wymiary trafiają się tak samo często jak duże. */
const log = (r: Los, min: number, max: number): number => Math.exp(r.miedzy(Math.log(min), Math.log(max)));
const szansa = (r: Los, p: number): boolean => r.los() < p;

function przekroj(r: Los, ksztalt: IdKsztaltu, min: number, max: number): Przekroj {
  const w = () => log(r, min, max);
  const h = w();
  const cz = (a: number, b: number) => h * r.miedzy(a, b);
  switch (ksztalt) {
    case 'prostokat': return { ksztalt, b: w(), h };
    case 'teowy':
    case 'teowyOdwrocony': {
      const bw = w();
      return { ksztalt: 'teowy', bw, h, bf: bw * r.miedzy(1, 6), hf: cz(0.02, 0.98), polka: ksztalt === 'teowy' ? 'gora' : 'dol' };
    }
    case 'dwuteowy': {
      const bw = w();
      return { ksztalt, h, bw, bg: bw * r.miedzy(1, 5), hg: cz(0.02, 0.3), bd: bw * r.miedzy(1, 5), hd: cz(0.02, 0.3), skosG: r.z([0, cz(0, 0.15)]), skosD: r.z([0, cz(0, 0.15)]) };
    }
    case 'skrzynkowy': {
      const b = w();
      return { ksztalt, b, h, tw: b * r.miedzy(0.02, 0.48), tg: cz(0.02, 0.45), td: cz(0.02, 0.45), wspornik: r.z([0, b * r.los()]) };
    }
    case 'katowy': {
      const bw = w();
      return { ksztalt, bw, h, bf: bw * r.miedzy(1.05, 5), hf: cz(0.02, 0.9), polka: r.z(['gora', 'dol'] as const), strona: r.z(['lewa', 'prawa'] as const), usztywniony: szansa(r, 0.5) };
    }
    case 'trapezowy': return { ksztalt, bg: w(), bd: w(), h };
    default: return ksztalt satisfies never;
  }
}

function obciazenie(r: Los, id: string, L: number, wPionie: boolean): Obciazenie {
  const wspolne = { id, nazwa: id, dzialanie: r.z(ODDZIALYWANIA) };
  // Trochę obciążeń wystaje poza belkę, część jest ujemna, a część zerowa.
  const x = () => r.z([0, L, r.los() * L, r.los() * L, r.los() * 1.3 * L]);
  const v = (m: number) => r.z([0, -1, 1, 1, 1]) * log(r, 0.01, m);
  const bok = !wPionie && szansa(r, 0.6);
  const kierunek = {
    ...(szansa(r, 0.2) && { poziom: 'dolna_polka' as const }),
    ...(bok && { kat: r.z([90, -90, 180, r.miedzy(-180, 180)]), ...(szansa(r, 0.4) && { pochylenie: r.miedzy(-90, 90) }), ...(szansa(r, 0.4) && { wysokosc: r.miedzy(-200, 1500) }), ...(szansa(r, 0.3) && { obustronne: true }) }),
  };
  const mimosrod = r.z([0, 0, r.miedzy(-400, 400)]);
  const [a, b] = [x(), Math.max(1e-3, x())];
  switch (r.z(['sila', 'liniowe', 'liniowe', 'moment', 'skrecajacy', 'skrecajace_liniowe', 'pojazd', 'temperatura'] as const)) {
    case 'sila': return { ...wspolne, rodzaj: 'sila', x: x(), P: v(2000), mimosrod, ...kierunek };
    case 'liniowe': return { ...wspolne, rodzaj: 'liniowe', x1: a, x2: b, q1: v(300), q2: v(300), mimosrod, ...kierunek };
    case 'moment': return { ...wspolne, rodzaj: 'moment', x: x(), M: v(500), ...(bok && { kat: r.miedzy(-180, 180) }) };
    case 'skrecajacy': return { ...wspolne, rodzaj: 'skrecajacy', x: x(), T: v(200) };
    case 'skrecajace_liniowe': return { ...wspolne, rodzaj: 'skrecajace_liniowe', x1: a, x2: b, t1: v(50), t2: v(50) };
    case 'pojazd': return {
      ...wspolne, rodzaj: 'pojazd', x: r.miedzy(-0.2, 1) * L, osie: Array.from({ length: r.z([1, 2, 4]) }, (_, i) => ({ dx: i * r.miedzy(0.5, 2), P: log(r, 1, 300) })), przejazd: szansa(r, 0.5),
      ...(bok && { poziome: { H: log(r, 0.1, 50), ramie: r.miedzy(0, 200) } }),
    };
    case 'temperatura': return { ...wspolne, rodzaj: 'temperatura', roznica: r.miedzy(-60, 60), ...(bok && { roznicaBok: r.miedzy(-30, 30), rownomierna: r.miedzy(-40, 40) }) };
  }
}

/** @param male prawda = przekroje od 20 do 250 mm, w których pręty i otulina zwykle się nie mieszczą */
export function losowyProjekt(ziarno: number, male: boolean): Projekt {
  const r = losowe(ziarno);
  const L = szansa(r, 0.15) ? log(r, 0.5, 1) : r.miedzy(0.5, szansa(r, 0.1) ? 60 : 12);
  const [min, max] = male ? [20, 250] : [100, 2500];
  const wPionie = szansa(r, 0.7);
  const fi = () => r.z([4, 6, 8, 10, 12, 16, 20, 25, 32, 40]);
  const zakres = (): { odX: number; doX: number } => {
    if (szansa(r, 0.6)) return { odX: 0, doX: L };
    const [a, b] = [r.los() * L, r.los() * L * 1.1];
    return szansa(r, 0.05) ? { odX: a, doX: Math.max(b, 1e-3) } : { odX: Math.min(a, b), doX: Math.max(a, b, 1e-3) };
  };
  const p = nowyProjekt();
  p.nazwa = `Losowy ${ziarno}`;
  const osie = szansa(r, 0.5) ? [0, L] : Array.from({ length: r.z([1, 1, 2, 3, 4]) }, () => r.z([0, L, r.los() * L, r.los() * L, r.los() * 1.1 * L]));
  // Zapis sprzed zestawów więzi. Migruje go schemat, więc każdy losowy projekt sprawdza też wczytanie starego pliku.
  const belka = {
    dlugosc: L,
    podpory: osie.map((x, i) => ({
      id: 'ABCDEFGH'[i]!, x, rodzaj: r.z(['przegubowa', 'przegubowa', 'utwierdzenie'] as const), blokujeSkrecanie: szansa(r, 0.8), szerokosc: r.z([0, 100, 250, 600]),
      osiadanie: r.z([0, 0, 0, r.miedzy(-10, 20)]), ...(szansa(r, 0.2) && { zakotwienie: r.miedzy(0, 1500) }), ...(szansa(r, 0.1) && { kotwa: r.miedzy(0, 200) }),
      ...(!wPionie && szansa(r, 0.3) && { wBok: r.z(['przegubowa', 'utwierdzenie', 'wolna'] as const) }), ...(!wPionie && szansa(r, 0.3) && { wzdluz: szansa(r, 0.5) }),
    })),
    ...(szansa(r, 0.3) && { stezonaZBoku: szansa(r, 0.5) }), ...(szansa(r, 0.2) && { strzalkaOdwrotna: r.miedzy(0, 60) }),
    ...(szansa(r, 0.4) && { przyrostGraniczny: r.z([null, 500, 350]) }), ...(!wPionie && szansa(r, 0.3) && { obrot: r.miedzy(-90, 90) }),
  };
  p.przekroj = przekroj(r, r.z(KSZTALTY), min, max);
  p.materialy = {
    beton: r.z(KLASY_BETONU), stalPodluzna: r.z(GATUNKI_STALI), stalStrzemion: r.z(GATUNKI_STALI), kruszywo: r.z([4, 8, 16, 32]), ciezar: r.miedzy(18, 30),
    ...(szansa(r, 0.3) && { cement: r.z(KLASY_CEMENTU) }), ...(szansa(r, 0.3) && { rodzajKruszywa: r.z(RODZAJE_KRUSZYWA) }), ...(szansa(r, 0.2) && { betonZBadan: r.z([{ srednia: log(r, 1, 100) }, { charakterystyczna: log(r, 1, 90) }]) }),
  };
  p.srodowisko = {
    ekspozycja: r.z(KLASY_EKSPOZYCJI), wilgotnosc: r.miedzy(20, 100), wiekObciazenia: Math.max(1, log(r, 0.5, 2000)),
    ...(szansa(r, 0.2) && { ekspozycjaDodatkowa: [r.z(KLASY_DODATKOWE)] }), ...(szansa(r, 0.2) && { okresUzytkowania: 100 as const }),
  };
  p.zbrojenie = {
    otulina: r.z([5, 15, 25, 45, 80]), ...(szansa(r, 0.2) && { odchylkaOtuliny: r.miedzy(0, 20) }),
    prety: Array.from({ length: r.z([0, 1, 2, 2, 3, 5]) }, (_, i) => ({
      id: `p${i}`, polozenie: r.z(['dol', 'dol', 'gora', 'gora', 'bok'] as const), warstwa: r.z([1, 1, 1, 2, 3, 4]), liczba: r.z([1, 2, 3, 4, 7, 12]), srednica: fi(), ...zakres(),
      ...(szansa(r, 0.3) && { zasieg: r.z(['srodnik', 'polka'] as const) }),
    })),
    strzemiona: Array.from({ length: r.z([0, 1, 1, 2, 3]) }, (_, i) => ({ id: `s${i}`, ...zakres(), srednica: r.z([6, 8, 10, 12]), ramiona: r.z([2, 2, 3, 4, 6]), rozstaw: r.z([40, 100, 200, 400, 900]) })),
    polki: szansa(r, 0.3) ? { srednica: r.z([6, 8, 12]), rozstaw: r.z([80, 150, 300]), zamkniete: szansa(r, 0.5) } : null,
  };
  p.ciezarWlasny = szansa(r, 0.7);
  p.obciazenia = Array.from({ length: r.z([0, 1, 1, 2, 3, 4]) }, (_, i) => obciazenie(r, `o${i}`, L, wPionie));
  p.parametry = { ...p.parametry, kombinacja: r.z(['6.10', '6.10ab'] as const), szachownica: szansa(r, 0.7), ...(szansa(r, 0.1) && { cotTheta: r.miedzy(1, 2.5) }) };
  if (szansa(r, 0.15)) p.pozar = { ...POZAR_PO_WLACZENIU };
  return zProjekt.parse({ ...p, belka });
}
