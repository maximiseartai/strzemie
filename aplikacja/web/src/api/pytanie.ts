export type OdpowiedzCzlowieka = 'tak' | 'nie' | 'po czasie';

export interface Przyciski {
  tak(): void;
  nie(): void;
}

export function pytanieZTerminem(doKiedy: number, pokaz: (p: Przyciski) => () => void): Promise<OdpowiedzCzlowieka> {
  const minelo = (): boolean => Date.now() >= doKiedy;

  if (minelo()) return Promise.resolve('po czasie');

  return new Promise((gotowe) => {
    const koniec = (o: OdpowiedzCzlowieka): void => {
      clearTimeout(zegar);
      gotowe(minelo() ? 'po czasie' : o);
    };

    const schowaj = pokaz({ tak: () => koniec('tak'), nie: () => koniec('nie') });
    const zegar = setTimeout(schowaj, doKiedy - Date.now());
  });
}
