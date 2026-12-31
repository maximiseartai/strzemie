import { strona } from './strona-w-pamieci.ts';

export { naEkranie, naEkraniePoObietnicach } from './strona-w-pamieci.ts';

export interface Zamontowany<Pytanie, Wynik> {
  readonly widac: () => Wynik | undefined;
  readonly zmien: (pytanie: Pytanie) => void;
  readonly zmienPoObietnicach: (pytanie: Pytanie) => Promise<void>;
  readonly odmontuj: () => void;
}

export function zamontuj<Pytanie, Wynik>(hak: (pytanie: Pytanie) => Wynik): Zamontowany<Pytanie, Wynik> {
  let widac: Wynik | undefined;

  const ekran = strona(({ pytanie }: { readonly pytanie: Pytanie }) => {
    widac = hak(pytanie);

    return null;
  });

  return {
    widac: () => widac,
    zmien: (pytanie) => ekran.pokaz({ pytanie }),
    zmienPoObietnicach: (pytanie) => ekran.pokazPoObietnicach({ pytanie }),
    odmontuj: () => {
      ekran.zamknij();
      widac = undefined;
    },
  };
}
