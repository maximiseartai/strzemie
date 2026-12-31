import { OZNACZENIA, type Oznaczenia, type Uczelnia } from '@strzemie/metody';

const KLUCZ = 'strzemie-oznaczenia';

const DOMYSLNE: Oznaczenia = { uczelnia: 'poznan', poprzeczna: OZNACZENIA.poznan.poprzeczna };

const UCZELNIE = new Map(Object.keys(OZNACZENIA).map((id) => [id, id as Uczelnia]));

const POPRZECZNE = new Map<string, Oznaczenia['poprzeczna']>([['T', 'T'], ['V', 'V']]);

export function zapamietaneOznaczenia(): Oznaczenia {
  try {
    const [id, litera] = (globalThis.localStorage?.getItem(KLUCZ) ?? '').split(' ');
    const [uczelnia, poprzeczna] = [UCZELNIE.get(id ?? ''), POPRZECZNE.get(litera ?? '')];

    return uczelnia && poprzeczna ? { uczelnia, poprzeczna } : DOMYSLNE;
  } catch {
    return DOMYSLNE;
  }
}

export function zapamietajOznaczenia({ uczelnia, poprzeczna }: Oznaczenia): boolean {
  try {
    globalThis.localStorage?.setItem(KLUCZ, `${uczelnia} ${poprzeczna}`);

    return true;
  } catch {
    return false;
  }
}
