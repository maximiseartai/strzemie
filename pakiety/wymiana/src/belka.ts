/** Ostatni krok po wczytaniu cudzego układu: wskazane pręty stają się belką żelbetową, którą Strzemię umie zbroić i sprawdzać. */
import { nowyProjekt } from '@strzemie/silnik';
import { jestCiagiem, zUklad, type ElementBelka, type Uklad } from '@strzemie/uklady';
import { nieudane, zbierajUwagi, type Wczytane } from './wynik.ts';

/**
 * Dokłada do układu element belki. Cudzy plik nie ma zbrojenia ani środowiska, więc wchodzą wartości nowej belki, a uwaga o tym mówi.
 * @param prety po kolei, na przykład `czesci.get('B1')` z wczytanego pliku
 * @returns układ z elementem o nazwie `belka` albo podobnej, gdy ta jest zajęta. Element jest ostatni na liście.
 */
export function dodajBelke(uklad: Uklad, prety: readonly string[]): Wczytane<Uklad> {
  const ciag = prety.flatMap((id) => uklad.prety.find((p) => p.id === id) ?? []);
  const [pierwszy] = ciag;
  if (!pierwszy || ciag.length !== prety.length || !jestCiagiem(ciag)) return nieudane('Wskazane pręty nie łączą się po kolei w jedną belkę.');
  if (uklad.materialy.find((m) => m.id === pierwszy.material)?.rodzaj !== 'beton') return nieudane('Ten pręt nie ma klasy betonu, więc nie jest żelbetowy. Wybierz klasę betonu.');
  if (uklad.przekroje.find((p) => p.id === pierwszy.przekroj)?.rodzaj !== 'ksztalt') return nieudane('Plik podaje pole i momenty bezwładności przekroju, ale nie jego kształt. Wybierz kształt i wymiary.');
  const wezel = new Map(uklad.wezly.map((w) => [w.id, w]));
  const L = ciag.reduce((s, p) => { const [a, b] = [wezel.get(p.od)!, wezel.get(p.do)!]; return s + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); }, 0);
  const wzor = nowyProjekt();
  const { ekspozycja, wilgotnosc } = wzor.srodowisko;
  const zajete = new Set(uklad.elementy?.map((e) => e.id));
  let id = 'belka';
  for (let nr = 2; zajete.has(id); nr++) id = `belka-${nr}`;
  const element: ElementBelka = {
    id, rodzaj: 'belka', prety: [...prety], stalPodluzna: wzor.materialy.stalPodluzna, stalStrzemion: wzor.materialy.stalStrzemion, srodowisko: { ekspozycja, wilgotnosc }, parametry: wzor.parametry,
    zbrojenie: { ...wzor.zbrojenie, prety: wzor.zbrojenie.prety.map((g) => ({ ...g, odX: 0, doX: L })), strzemiona: wzor.zbrojenie.strzemiona.slice(0, 1).map((s) => ({ ...s, odX: 0, doX: L })) },
  };
  const wynik = zUklad.safeParse({ ...uklad, elementy: [...(uklad.elementy ?? []), element] } satisfies Uklad);
  if (!wynik.success) return nieudane(wynik.error.issues[0]!.message);
  const uwagi = zbierajUwagi();
  uwagi.dodaj('informacja', 'Zbrojenie, otulina i środowisko są przykładowe, bo plik z innego programu ich nie ma. Zmień je na swoje.');
  return { ok: true, wartosc: wynik.data, uwagi: uwagi.lista() };
}
