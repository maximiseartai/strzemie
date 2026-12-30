/**
 * Klik w pole zaznacza całą jego treść, więc nowa liczba zastępuje starą.
 *
 * Safari zdejmuje to zaznaczenie, gdy przycisk myszy się podnosi, i kto kliknął 30 i wpisał 12, dostawał 1230.
 * Drugi klik w to samo pole stawia kursor tam, gdzie padł, a kto od razu przeciągnął po fragmencie, zaznacza fragment.
 */
import type { FocusEvent, MouseEvent } from 'react';

let kliknietePierwszyRaz: HTMLInputElement | null = null;

export const zaznaczPoKliku = {
  onFocus: (e: FocusEvent<HTMLInputElement>) => e.currentTarget.select(),
  onMouseDown: ({ currentTarget }: MouseEvent<HTMLInputElement>) => {
    kliknietePierwszyRaz = document.activeElement === currentTarget ? null : currentTarget;
  },
  onMouseUp: (e: MouseEvent<HTMLInputElement>) => {
    const pole = e.currentTarget;
    const { selectionStart: od, selectionEnd: do_ } = pole;
    const fragment = od !== do_ && !(od === 0 && do_ === pole.value.length);
    if (kliknietePierwszyRaz !== pole || fragment) return;
    e.preventDefault();
    pole.select();
  },
};
