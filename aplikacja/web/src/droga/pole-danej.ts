import { poleSciezki } from '@strzemie/narzedzia/pola';

const NUMER_NA_LISCIE = /^\d+$/u;

export const poleDanej = (sciezka: readonly string[]) => poleSciezki(sciezka.filter((k) => !NUMER_NA_LISCIE.test(k)).join('.'));
