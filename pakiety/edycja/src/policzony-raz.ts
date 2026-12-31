import { policzKonstrukcjeBezOstrzezen, type Uklad } from '@strzemie/uklady';

export function razNaDokument<D extends WeakKey, W>(licz: (dokument: D) => W): (dokument: D) => W {
  const policzone = new WeakMap<D, { readonly wynik: W }>();

  return (dokument) => {
    const jest = policzone.get(dokument) ?? { wynik: licz(dokument) };

    policzone.set(dokument, jest);

    return jest.wynik;
  };
}

export const policzonyRaz = razNaDokument((u: Uklad) => policzKonstrukcjeBezOstrzezen(u));
