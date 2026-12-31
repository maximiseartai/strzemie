export interface Jadro {
  readonly plik: string;
  readonly petla: string;
  readonly pomiar: string;
}

export const JADRA: readonly Jadro[] = [
  { plik: 'aplikacja/web/src/ui/sasiedztwo.ts', petla: 'odcinki wykresów w oczkach siatki, w każdej klatce ruchu kamery', pomiar: 'obwiednia ramy z 204 prętów: przez element() wolniej o 16%, w 13 z 14 par procesów' },
  { plik: 'aplikacja/web/src/ui/obok-linii.ts', petla: 'odległość każdej liczby od każdego odcinka wykresu, w każdej klatce ruchu kamery', pomiar: 'obwiednia ramy z 204 prętów, razem z sasiedztwo.ts: wolniej o 16%, w 13 z 14 par procesów' },
  { plik: 'aplikacja/web/src/scena/pola.ts', petla: '512 kolumn tablicy dla shadera, przy każdej zmianie obciążenia', pomiar: 'pola belki startowej: 0,143 ms przez element() i 0,060 ms wprost, w każdej z 14 par procesów' },
];

const ELEMENT_TABLICY = /\]!$/u;

export const wolnoWJadrze = (jadra: readonly Jadro[], plik: string, fragment: string): boolean => ELEMENT_TABLICY.test(fragment) && jadra.some((jadro) => jadro.plik === plik);
