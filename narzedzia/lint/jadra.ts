export interface Jadro {
  readonly plik: string;
  readonly petla: string;
  readonly pomiar: string;
}

export const JADRA: readonly Jadro[] = [];

const ELEMENT_TABLICY = /\]!$/u;

export const wolnoWJadrze = (jadra: readonly Jadro[], plik: string, fragment: string): boolean => ELEMENT_TABLICY.test(fragment) && jadra.some((jadro) => jadro.plik === plik);
